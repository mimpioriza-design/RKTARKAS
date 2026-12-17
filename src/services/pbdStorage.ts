import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { createDefaultRaporScores, createDefaultState } from '../data/pbdBreakdown';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ArkasItem,
  PortalState,
  RegistrationRequest,
  RktItem,
  SchoolData,
  SessionState,
  UploadedRaporReport,
} from '../types/pbd';
import {
  BLUEPRINT_LIMITS,
  KODE_ARKAS_REGEX,
  computeSchoolCredentialHash,
  mergePortalStates,
  raporScoresListToMap,
  raporScoresMapToList,
  sanitizeDocId,
  sanitizeLogoUrl,
  sanitizePaguBos,
  sanitizeRequestedUsername,
  sanitizeString,
  sortRegistrationRequests,
  suggestUsernameFromSchoolName,
  validateAndSanitizeBackup,
} from '../utils/pbdLogic';
import { sanitizeUploadedRapor } from '../utils/raporParser';

const LOCAL_STORAGE_KEY = 'rapor_pbd_rkt_arkas_state_v1';
const SESSION_STORAGE_KEY = 'rapor_pbd_session_v1';
const DIRTY_STORAGE_KEY = 'rapor_pbd_unsynced_local_v1';
const BATCH_CHUNK_LIMIT = 350;

export function loadLocalState(): PortalState {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = validateAndSanitizeBackup(JSON.parse(raw));
    return parsed ?? createDefaultState();
  } catch {
    return createDefaultState();
  }
}

export function saveLocalState(state: PortalState): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted iframe storage
  }
}

export function loadLocalSession(schools: SchoolData[]): SessionState {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return { role: null, schoolId: null, inspectingFromAdmin: false };
    const parsed = JSON.parse(raw) as Partial<SessionState>;
    if (parsed.role === 'admin') {
      return { role: 'admin', schoolId: null, inspectingFromAdmin: false };
    }
    if (parsed.role === 'school' && typeof parsed.schoolId === 'string') {
      const exists = schools.some((s) => s.id === parsed.schoolId);
      if (exists) {
        return {
          role: 'school',
          schoolId: parsed.schoolId,
          inspectingFromAdmin: Boolean(parsed.inspectingFromAdmin),
        };
      }
    }
    return { role: null, schoolId: null, inspectingFromAdmin: false };
  } catch {
    return { role: null, schoolId: null, inspectingFromAdmin: false };
  }
}

export function saveLocalSession(session: SessionState): void {
  try {
    if (session.role === null) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore restricted storage errors
  }
}

export function clearLocalSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore restricted storage errors
  }
}

export function hasLocalUnsyncedChanges(): boolean {
  try {
    return window.localStorage.getItem(DIRTY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalUnsyncedChanges(dirty: boolean): void {
  try {
    if (dirty) {
      window.localStorage.setItem(DIRTY_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(DIRTY_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage errors
  }
}

function isNotFoundFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return code === 'not-found' || msg.includes('no document to update') || msg.includes('not-found');
}

function toSchoolMetadataUpdateFields(school: SchoolData) {
  return {
    namaSekolah:
      sanitizeString(school.identity.namaSekolah, BLUEPRINT_LIMITS.namaSekolah) ||
      'Satuan Pendidikan',
    npsn: sanitizeString(school.identity.npsn, BLUEPRINT_LIMITS.npsn),
    tahun: sanitizeString(school.identity.tahun, BLUEPRINT_LIMITS.tahun) || '2026',
    kabKota: sanitizeString(school.identity.kabKota, BLUEPRINT_LIMITS.kabKota),
    sumberDana: sanitizeString(school.identity.sumberDana, BLUEPRINT_LIMITS.sumberDana),
    tanggal: sanitizeString(school.identity.tanggal, BLUEPRINT_LIMITS.tanggal),
    kepsek: sanitizeString(school.identity.kepsek, BLUEPRINT_LIMITS.kepsek),
    nipKepsek: sanitizeString(school.identity.nipKepsek, BLUEPRINT_LIMITS.nipKepsek),
    bendahara: sanitizeString(school.identity.bendahara, BLUEPRINT_LIMITS.bendahara),
    paguBos: sanitizePaguBos(school.identity.paguBos),
    logoUrl: sanitizeLogoUrl(school.identity.logoUrl),
    raporScores: raporScoresListToMap(school.raporScores),
    updatedAt: serverTimestamp(),
  };
}

function toSharedSchoolAdminUpdateFields(school: SchoolData, credHash: string) {
  return {
    username: sanitizeString(school.username, BLUEPRINT_LIMITS.username) || 'sekolah',
    credHash,
    ...toSchoolMetadataUpdateFields(school),
  };
}

function toSharedSchoolCreatePayload(schoolId: string, school: SchoolData, credHash: string) {
  return {
    schoolId,
    ...toSharedSchoolAdminUpdateFields(school, credHash),
    createdAt: serverTimestamp(),
  };
}

function toSharedRktUpdateFields(item: RktItem) {
  return {
    identifikasi:
      sanitizeString(item.identifikasi, BLUEPRINT_LIMITS.identifikasi) ||
      'A.1 Kemampuan Literasi',
    akarMasalah: sanitizeString(item.akarMasalah, BLUEPRINT_LIMITS.akarMasalah) || '-',
    kegiatanBenahi: sanitizeString(item.kegiatanBenahi, BLUEPRINT_LIMITS.kegiatanBenahi) || '-',
    implementasi: sanitizeString(item.implementasi, BLUEPRINT_LIMITS.implementasi) || '-',
    butuhBiaya: item.butuhBiaya === 'Tidak' ? 'Tidak' : 'Ya',
    updatedAt: serverTimestamp(),
  };
}

function toSharedRktCreatePayload(schoolId: string, item: RktItem) {
  return {
    schoolId,
    ...toSharedRktUpdateFields(item),
    createdAt: serverTimestamp(),
  };
}

function toSharedArkasUpdateFields(item: ArkasItem) {
  const rawKode = sanitizeString(item.kodeArkas, BLUEPRINT_LIMITS.kodeArkas);
  return {
    kegiatanBenahi: sanitizeString(item.kegiatanBenahi, BLUEPRINT_LIMITS.kegiatanBenahi) || '-',
    kodeArkas: KODE_ARKAS_REGEX.test(rawKode) ? rawKode : '03.03.02',
    kegiatanArkas:
      sanitizeString(item.kegiatanArkas, BLUEPRINT_LIMITS.kegiatanArkas) ||
      'Pengembangan Kegiatan Literasi dan Numerasi',
    uraian: sanitizeString(item.uraian, BLUEPRINT_LIMITS.uraian) || '-',
    bulan: sanitizeString(item.bulan, BLUEPRINT_LIMITS.bulan) || 'Januari',
    jumlah: Math.max(1, Math.min(1000000, Number(item.jumlah) || 1)),
    satuan: sanitizeString(item.satuan, BLUEPRINT_LIMITS.satuan) || 'Paket',
    hargaSatuan: Math.max(0, Math.min(10000000000, Number(item.hargaSatuan) || 0)),
    updatedAt: serverTimestamp(),
  };
}

function toSharedArkasCreatePayload(schoolId: string, item: ArkasItem) {
  return {
    schoolId,
    ...toSharedArkasUpdateFields(item),
    createdAt: serverTimestamp(),
  };
}

function toSharedRaporUploadUpdateFields(report: UploadedRaporReport) {
  const safe = sanitizeUploadedRapor(report);
  if (!safe) return null;
  return {
    fileName: safe.fileName,
    tahunRapor: safe.tahunRapor,
    uploadedAtMs: safe.uploadedAtMs,
    entries: safe.entries,
    updatedAt: serverTimestamp(),
  };
}

function toSharedRaporUploadCreatePayload(schoolId: string, report: UploadedRaporReport) {
  const fields = toSharedRaporUploadUpdateFields(report);
  if (!fields) return null;
  return {
    schoolId,
    ...fields,
    createdAt: serverTimestamp(),
  };
}

type BatchOp =
  | { type: 'set'; ref: DocumentReference; data: Record<string, unknown> }
  | { type: 'update'; ref: DocumentReference; data: Record<string, unknown> }
  | { type: 'delete'; ref: DocumentReference };

async function commitBatchOps(ops: BatchOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_LIMIT) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_LIMIT);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

async function readLegacyPortalIfAny(uid: string): Promise<PortalState | null> {
  try {
    const portalSnap = await getDoc(doc(db, 'portals', uid));
    if (!portalSnap.exists()) return null;

    const schoolsSnap = await getDocs(
      query(collection(db, 'portals', uid, 'schools'), where('ownerId', '==', uid), limit(100))
    );
    if (schoolsSnap.empty) return null;

    const schools: SchoolData[] = [];
    for (const sDoc of schoolsSnap.docs) {
      const d = sDoc.data();
      const schoolId = sDoc.id;
      const [rktSnap, arkasSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'portals', uid, 'schools', schoolId, 'rkt'),
            where('ownerId', '==', uid),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'portals', uid, 'schools', schoolId, 'arkas'),
            where('ownerId', '==', uid),
            limit(500)
          )
        ),
      ]);

      schools.push({
        id: schoolId,
        username: String(d.username ?? ''),
        password: String(d.password ?? ''),
        identity: {
          namaSekolah: String(d.namaSekolah ?? ''),
          npsn: String(d.npsn ?? ''),
          tahun: String(d.tahun ?? '2026'),
          kabKota: String(d.kabKota ?? ''),
          sumberDana: String(d.sumberDana ?? ''),
          tanggal: String(d.tanggal ?? ''),
          kepsek: String(d.kepsek ?? ''),
          nipKepsek: String(d.nipKepsek ?? ''),
          bendahara: String(d.bendahara ?? ''),
          paguBos: sanitizePaguBos(d.paguBos),
          logoUrl: sanitizeLogoUrl(d.logoUrl),
        },
        raporScores: raporScoresMapToList(d.raporScores),
        rktList: rktSnap.docs.map((rDoc) => {
          const r = rDoc.data();
          return {
            id: rDoc.id,
            identifikasi: String(r.identifikasi ?? ''),
            akarMasalah: String(r.akarMasalah ?? ''),
            kegiatanBenahi: String(r.kegiatanBenahi ?? ''),
            implementasi: String(r.implementasi ?? ''),
            butuhBiaya: r.butuhBiaya === 'Tidak' ? 'Tidak' : 'Ya',
          };
        }),
        arkasList: arkasSnap.docs.map((aDoc) => {
          const a = aDoc.data();
          return {
            id: aDoc.id,
            kegiatanBenahi: String(a.kegiatanBenahi ?? ''),
            kodeArkas: String(a.kodeArkas ?? '03.03.02'),
            kegiatanArkas: String(a.kegiatanArkas ?? ''),
            uraian: String(a.uraian ?? ''),
            bulan: String(a.bulan ?? 'Januari'),
            jumlah: Number(a.jumlah) || 1,
            satuan: String(a.satuan ?? 'Paket'),
            hargaSatuan: Number(a.hargaSatuan) || 0,
          };
        }),
      });
    }
    return { schools };
  } catch {
    return null;
  }
}

async function readSharedSchoolSubcollections(
  schoolId: string
): Promise<{
  rktList: RktItem[];
  arkasList: ArkasItem[];
  uploadedRapor: UploadedRaporReport | null;
}> {
  const rktPath = `schools/${schoolId}/rkt`;
  const arkasPath = `schools/${schoolId}/arkas`;

  let rktSnap;
  try {
    rktSnap = await getDocs(
      query(
        collection(db, 'schools', schoolId, 'rkt'),
        where('schoolId', '==', schoolId),
        limit(200)
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, rktPath);
  }

  let arkasSnap;
  try {
    arkasSnap = await getDocs(
      query(
        collection(db, 'schools', schoolId, 'arkas'),
        where('schoolId', '==', schoolId),
        limit(500)
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, arkasPath);
  }

  let uploadedRapor: UploadedRaporReport | null = null;
  try {
    const raporSnap = await getDoc(doc(db, 'schools', schoolId, 'rapor_uploads', 'latest'));
    if (raporSnap.exists()) {
      uploadedRapor = sanitizeUploadedRapor(raporSnap.data());
    }
  } catch {
    uploadedRapor = null;
  }

  const rktList: RktItem[] = rktSnap.docs.map((rDoc) => {
    const r = rDoc.data();
    return {
      id: rDoc.id,
      identifikasi: String(r.identifikasi ?? ''),
      akarMasalah: String(r.akarMasalah ?? ''),
      kegiatanBenahi: String(r.kegiatanBenahi ?? ''),
      implementasi: String(r.implementasi ?? ''),
      butuhBiaya: r.butuhBiaya === 'Tidak' ? 'Tidak' : 'Ya',
    };
  });

  const arkasList: ArkasItem[] = arkasSnap.docs.map((aDoc) => {
    const a = aDoc.data();
    return {
      id: aDoc.id,
      kegiatanBenahi: String(a.kegiatanBenahi ?? ''),
      kodeArkas: String(a.kodeArkas ?? '03.03.02'),
      kegiatanArkas: String(a.kegiatanArkas ?? ''),
      uraian: String(a.uraian ?? ''),
      bulan: String(a.bulan ?? 'Januari'),
      jumlah: Number(a.jumlah) || 1,
      satuan: String(a.satuan ?? 'Paket'),
      hargaSatuan: Number(a.hargaSatuan) || 0,
    };
  });

  return { rktList, arkasList, uploadedRapor };
}

/**
 * Syncs all schools, admin credential metadata, non-enumerable login hashes,
 * and RKT/ARKAS items to the central shared Firestore database (Admin only).
 */
export async function syncSharedPortalAsAdmin(state: PortalState): Promise<void> {
  const path = 'schools';
  try {
    const existingSchoolsSnap = await getDocs(query(collection(db, 'schools'), limit(100)));
    const existingSchoolMap = new Map(existingSchoolsSnap.docs.map((d) => [d.id, d.data()]));

    const ops: BatchOp[] = [];

    for (const sch of state.schools) {
      const schoolId = sanitizeDocId(sch.id, 'sch');
      const username = sanitizeString(sch.username, BLUEPRINT_LIMITS.username) || 'sekolah';
      const password = sanitizeString(sch.password, BLUEPRINT_LIMITS.password) || '123456';
      const credHash = await computeSchoolCredentialHash(username, password);

      const schoolRef = doc(db, 'schools', schoolId);
      const existingData = existingSchoolMap.get(schoolId);
      const schoolExists = Boolean(existingData);

      if (schoolExists) {
        ops.push({
          type: 'update',
          ref: schoolRef,
          data: toSharedSchoolAdminUpdateFields(sch, credHash),
        });
      } else {
        ops.push({
          type: 'set',
          ref: schoolRef,
          data: toSharedSchoolCreatePayload(schoolId, sch, credHash),
        });
      }

      // Admin-only split collection for plaintext password management
      const metaRef = doc(db, 'schools', schoolId, 'admin_meta', 'credentials');
      const metaSnap = schoolExists ? await getDoc(metaRef) : null;
      if (metaSnap?.exists()) {
        ops.push({
          type: 'update',
          ref: metaRef,
          data: { username, password, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          type: 'set',
          ref: metaRef,
          data: {
            schoolId,
            username,
            password,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }

      // Non-enumerable SHA-256 credential lookup for cross-device school login
      const oldCredHash =
        existingData && typeof existingData.credHash === 'string' ? existingData.credHash : null;
      if (oldCredHash && oldCredHash !== credHash) {
        ops.push({ type: 'delete', ref: doc(db, 'school_credentials', oldCredHash) });
      }
      const credRef = doc(db, 'school_credentials', credHash);
      const credSnap = await getDoc(credRef);
      if (credSnap.exists()) {
        ops.push({
          type: 'update',
          ref: credRef,
          data: { schoolId, username, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          type: 'set',
          ref: credRef,
          data: {
            schoolId,
            username,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }

      // Sync RKT & ARKAS subcollections
      const existingRktIds = new Set<string>();
      const existingArkasIds = new Set<string>();
      if (schoolExists) {
        const [rktSnap, arkasSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'schools', schoolId, 'rkt'),
              where('schoolId', '==', schoolId),
              limit(200)
            )
          ),
          getDocs(
            query(
              collection(db, 'schools', schoolId, 'arkas'),
              where('schoolId', '==', schoolId),
              limit(500)
            )
          ),
        ]);
        rktSnap.docs.forEach((d) => existingRktIds.add(d.id));
        arkasSnap.docs.forEach((d) => existingArkasIds.add(d.id));
      }

      for (const rkt of sch.rktList) {
        const rktId = sanitizeDocId(rkt.id, 'rkt');
        const rktRef = doc(db, 'schools', schoolId, 'rkt', rktId);
        if (existingRktIds.has(rktId)) {
          ops.push({ type: 'update', ref: rktRef, data: toSharedRktUpdateFields(rkt) });
        } else {
          ops.push({ type: 'set', ref: rktRef, data: toSharedRktCreatePayload(schoolId, rkt) });
        }
      }

      for (const arkas of sch.arkasList) {
        const arkasId = sanitizeDocId(arkas.id, 'arkas');
        const arkasRef = doc(db, 'schools', schoolId, 'arkas', arkasId);
        if (existingArkasIds.has(arkasId)) {
          ops.push({ type: 'update', ref: arkasRef, data: toSharedArkasUpdateFields(arkas) });
        } else {
          ops.push({
            type: 'set',
            ref: arkasRef,
            data: toSharedArkasCreatePayload(schoolId, arkas),
          });
        }
      }

      if (sch.uploadedRapor) {
        const raporRef = doc(db, 'schools', schoolId, 'rapor_uploads', 'latest');
        const raporSnap = schoolExists ? await getDoc(raporRef) : null;
        if (raporSnap?.exists()) {
          const updateData = toSharedRaporUploadUpdateFields(sch.uploadedRapor);
          if (updateData) ops.push({ type: 'update', ref: raporRef, data: updateData });
        } else {
          const createData = toSharedRaporUploadCreatePayload(schoolId, sch.uploadedRapor);
          if (createData) ops.push({ type: 'set', ref: raporRef, data: createData });
        }
      }
    }

    await commitBatchOps(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Loads the complete shared multi-school portal for the Cloud Admin.
 * Automatically migrates any legacy /portals/{uid} data or unsynced local schools
 * into the shared central /schools collection so nothing is ever lost.
 */
export async function loadSharedPortalAsAdmin(
  uid: string,
  localFallbackState: PortalState,
  hasUnsyncedLocal: boolean
): Promise<PortalState> {
  let schoolsSnap;
  try {
    schoolsSnap = await getDocs(query(collection(db, 'schools'), limit(100)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schools');
  }

  if (schoolsSnap.empty) {
    // One-time migration from legacy /portals/{uid} if present, merged with any unsynced local edits
    const legacy = await readLegacyPortalIfAny(uid);
    let initialState =
      legacy && legacy.schools.length > 0
        ? legacy
        : localFallbackState.schools.length > 0
          ? localFallbackState
          : createDefaultState();

    if (legacy && hasUnsyncedLocal && localFallbackState.schools.length > 0) {
      initialState = mergePortalStates(legacy, localFallbackState);
    }

    await syncSharedPortalAsAdmin(initialState);
    return initialState;
  }

  const schools: SchoolData[] = [];
  for (const sDoc of schoolsSnap.docs) {
    const d = sDoc.data();
    const schoolId = sDoc.id;

    let password = '';
    try {
      const metaSnap = await getDoc(doc(db, 'schools', schoolId, 'admin_meta', 'credentials'));
      if (metaSnap.exists()) {
        password = String(metaSnap.data().password ?? '');
      }
    } catch {
      // Fallback empty if meta doc missing
    }

    const { rktList, arkasList, uploadedRapor } = await readSharedSchoolSubcollections(schoolId);

    schools.push({
      id: schoolId,
      username: String(d.username ?? ''),
      password,
      identity: {
        namaSekolah: String(d.namaSekolah ?? ''),
        npsn: String(d.npsn ?? ''),
        tahun: String(d.tahun ?? '2026'),
        kabKota: String(d.kabKota ?? ''),
        sumberDana: String(d.sumberDana ?? ''),
        tanggal: String(d.tanggal ?? ''),
        kepsek: String(d.kepsek ?? ''),
        nipKepsek: String(d.nipKepsek ?? ''),
        bendahara: String(d.bendahara ?? ''),
        paguBos: sanitizePaguBos(d.paguBos),
        logoUrl: sanitizeLogoUrl(d.logoUrl),
      },
      raporScores: raporScoresMapToList(d.raporScores),
      uploadedRapor,
      rktList,
      arkasList,
    });
  }

  const cloudState: PortalState = { schools };

  if (hasUnsyncedLocal && localFallbackState.schools.length > 0) {
    const merged = mergePortalStates(cloudState, localFallbackState);
    await syncSharedPortalAsAdmin(merged);
    return merged;
  }

  return cloudState;
}

/**
 * Loads a single shared school (for an authorized school operator or Admin).
 */
export async function loadSingleSharedSchool(
  schoolIdRaw: string,
  knownPassword = ''
): Promise<SchoolData | null> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const schoolPath = `schools/${schoolId}`;
  let sSnap;
  try {
    sSnap = await getDoc(doc(db, 'schools', schoolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, schoolPath);
  }

  if (!sSnap.exists()) return null;
  const d = sSnap.data();
  const { rktList, arkasList, uploadedRapor } = await readSharedSchoolSubcollections(schoolId);

  return {
    id: schoolId,
    username: String(d.username ?? ''),
    password: knownPassword,
    identity: {
      namaSekolah: String(d.namaSekolah ?? ''),
      npsn: String(d.npsn ?? ''),
      tahun: String(d.tahun ?? '2026'),
      kabKota: String(d.kabKota ?? ''),
      sumberDana: String(d.sumberDana ?? ''),
      tanggal: String(d.tanggal ?? ''),
      kepsek: String(d.kepsek ?? ''),
      nipKepsek: String(d.nipKepsek ?? ''),
      bendahara: String(d.bendahara ?? ''),
      paguBos: sanitizePaguBos(d.paguBos),
      logoUrl: sanitizeLogoUrl(d.logoUrl),
    },
    raporScores: raporScoresMapToList(d.raporScores),
    uploadedRapor,
    rktList,
    arkasList,
  };
}

/**
 * Authenticates a school operator on ANY device using username + password against
 * the shared /school_credentials/{sha256(username:password)} lookup, enrolls their
 * verified Firebase UID into /schools/{schoolId}/members/{uid}, and returns the live school data.
 */
export async function authenticateSharedSchool(
  uid: string,
  username: string,
  password: string
): Promise<SchoolData | null> {
  const credHash = await computeSchoolCredentialHash(username, password);
  const credPath = `school_credentials/${credHash}`;

  let credSnap;
  try {
    credSnap = await getDoc(doc(db, 'school_credentials', credHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, credPath);
  }

  if (!credSnap.exists()) {
    return null;
  }

  const schoolId = sanitizeDocId(credSnap.data().schoolId, 'sch');
  const memberPath = `schools/${schoolId}/members/${uid}`;
  const memberRef = doc(db, 'schools', schoolId, 'members', uid);

  try {
    const existingMember = await getDoc(memberRef);
    if (existingMember.exists()) {
      if (existingMember.data().credHash !== credHash) {
        await updateDoc(memberRef, {
          credHash,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(memberRef, {
        uid,
        schoolId,
        credHash,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }

  return loadSingleSharedSchool(schoolId, password);
}

/**
 * Updates school identity metadata & Rapor Pendidikan scores (allowed for both Admin and unlocked School members).
 */
export async function updateSharedSchoolMetadata(school: SchoolData): Promise<void> {
  const schoolId = sanitizeDocId(school.id, 'sch');
  const path = `schools/${schoolId}`;
  try {
    await updateDoc(doc(db, 'schools', schoolId), toSchoolMetadataUpdateFields(school));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertSharedSchoolRaporUpload(
  schoolIdRaw: string,
  report: UploadedRaporReport
): Promise<void> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const path = `schools/${schoolId}/rapor_uploads/latest`;
  const ref = doc(db, 'schools', schoolId, 'rapor_uploads', 'latest');
  const updateData = toSharedRaporUploadUpdateFields(report);
  const createData = toSharedRaporUploadCreatePayload(schoolId, report);
  if (!updateData || !createData) return;

  try {
    try {
      await updateDoc(ref, updateData);
    } catch (err) {
      if (isNotFoundFirestoreError(err)) {
        await setDoc(ref, createData);
      } else {
        throw err;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSharedSchoolRaporUpload(schoolIdRaw: string): Promise<void> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const path = `schools/${schoolId}/rapor_uploads/latest`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'rapor_uploads', 'latest'));
  } catch (error) {
    if (!isNotFoundFirestoreError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}

/**
 * Creates or updates a school account (name, NPSN, username, password) in the shared central database (Admin only).
 * Automatically rotates /school_credentials/{credHash} so new credentials work immediately on all devices.
 */
export async function upsertSharedSchoolAccountAsAdmin(
  school: SchoolData,
  isNew: boolean,
  previousCredentials?: { username: string; password: string }
): Promise<void> {
  const schoolId = sanitizeDocId(school.id, 'sch');
  const username = sanitizeString(school.username, BLUEPRINT_LIMITS.username) || 'sekolah';
  const password = sanitizeString(school.password, BLUEPRINT_LIMITS.password) || '123456';
  const newCredHash = await computeSchoolCredentialHash(username, password);
  const path = `schools/${schoolId}`;

  try {
    const ops: BatchOp[] = [];
    const schoolRef = doc(db, 'schools', schoolId);
    const metaRef = doc(db, 'schools', schoolId, 'admin_meta', 'credentials');
    const newCredRef = doc(db, 'school_credentials', newCredHash);

    const schoolSnap = isNew ? null : await getDoc(schoolRef);
    if (isNew || !schoolSnap?.exists()) {
      ops.push({
        type: 'set',
        ref: schoolRef,
        data: toSharedSchoolCreatePayload(schoolId, school, newCredHash),
      });
    } else {
      ops.push({
        type: 'update',
        ref: schoolRef,
        data: toSharedSchoolAdminUpdateFields(school, newCredHash),
      });
    }

    const metaSnap = isNew ? null : await getDoc(metaRef);
    if (metaSnap?.exists()) {
      ops.push({
        type: 'update',
        ref: metaRef,
        data: { username, password, updatedAt: serverTimestamp() },
      });
    } else {
      ops.push({
        type: 'set',
        ref: metaRef,
        data: {
          schoolId,
          username,
          password,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    // Rotate old credential lookup if username or password changed
    let oldCredHash: string | null = null;
    if (schoolSnap?.exists() && typeof schoolSnap.data().credHash === 'string') {
      oldCredHash = schoolSnap.data().credHash;
    } else if (previousCredentials?.username && previousCredentials?.password) {
      oldCredHash = await computeSchoolCredentialHash(
        previousCredentials.username,
        previousCredentials.password
      );
    }

    if (oldCredHash && oldCredHash !== newCredHash) {
      ops.push({ type: 'delete', ref: doc(db, 'school_credentials', oldCredHash) });
    }

    const existingCredSnap = await getDoc(newCredRef);
    if (existingCredSnap.exists()) {
      ops.push({
        type: 'update',
        ref: newCredRef,
        data: { schoolId, username, updatedAt: serverTimestamp() },
      });
    } else {
      ops.push({
        type: 'set',
        ref: newCredRef,
        data: {
          schoolId,
          username,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    await commitBatchOps(ops);
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSharedSchoolAsAdmin(school: SchoolData): Promise<void> {
  const schoolId = sanitizeDocId(school.id, 'sch');
  const path = `schools/${schoolId}`;
  try {
    const ops: BatchOp[] = [];
    const schoolSnap = await getDoc(doc(db, 'schools', schoolId));
    if (schoolSnap.exists() && typeof schoolSnap.data().credHash === 'string') {
      ops.push({
        type: 'delete',
        ref: doc(db, 'school_credentials', schoolSnap.data().credHash),
      });
    } else if (school.username && school.password) {
      const credHash = await computeSchoolCredentialHash(school.username, school.password);
      ops.push({ type: 'delete', ref: doc(db, 'school_credentials', credHash) });
    }

    ops.push({
      type: 'delete',
      ref: doc(db, 'schools', schoolId, 'admin_meta', 'credentials'),
    });
    ops.push({
      type: 'delete',
      ref: doc(db, 'schools', schoolId, 'rapor_uploads', 'latest'),
    });

    for (const r of school.rktList) {
      const rktId = sanitizeDocId(r.id, 'rkt');
      ops.push({ type: 'delete', ref: doc(db, 'schools', schoolId, 'rkt', rktId) });
    }
    for (const a of school.arkasList) {
      const arkasId = sanitizeDocId(a.id, 'arkas');
      ops.push({ type: 'delete', ref: doc(db, 'schools', schoolId, 'arkas', arkasId) });
    }
    ops.push({ type: 'delete', ref: doc(db, 'schools', schoolId) });
    await commitBatchOps(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertSharedRkt(
  schoolIdRaw: string,
  item: RktItem,
  isNew: boolean
): Promise<void> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const rktId = sanitizeDocId(item.id, 'rkt');
  const path = `schools/${schoolId}/rkt/${rktId}`;
  const ref = doc(db, 'schools', schoolId, 'rkt', rktId);
  try {
    if (isNew) {
      await setDoc(ref, toSharedRktCreatePayload(schoolId, item));
    } else {
      try {
        await updateDoc(ref, toSharedRktUpdateFields(item));
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, toSharedRktCreatePayload(schoolId, item));
        } else {
          throw err;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSharedRkt(schoolIdRaw: string, rktIdRaw: string): Promise<void> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const rktId = sanitizeDocId(rktIdRaw, 'rkt');
  const path = `schools/${schoolId}/rkt/${rktId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'rkt', rktId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertSharedArkas(
  schoolIdRaw: string,
  item: ArkasItem,
  isNew: boolean
): Promise<void> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const arkasId = sanitizeDocId(item.id, 'arkas');
  const path = `schools/${schoolId}/arkas/${arkasId}`;
  const ref = doc(db, 'schools', schoolId, 'arkas', arkasId);
  try {
    if (isNew) {
      await setDoc(ref, toSharedArkasCreatePayload(schoolId, item));
    } else {
      try {
        await updateDoc(ref, toSharedArkasUpdateFields(item));
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, toSharedArkasCreatePayload(schoolId, item));
        } else {
          throw err;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function upsertSharedArkasBatch(
  schoolIdRaw: string,
  entries: Array<{ item: ArkasItem; isNew: boolean }>
): Promise<void> {
  if (entries.length === 0) return;
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const path = `schools/${schoolId}/arkas`;
  try {
    const ops: BatchOp[] = [];
    for (const { item, isNew } of entries) {
      const arkasId = sanitizeDocId(item.id, 'arkas');
      const ref = doc(db, 'schools', schoolId, 'arkas', arkasId);
      if (isNew) {
        ops.push({ type: 'set', ref, data: toSharedArkasCreatePayload(schoolId, item) });
      } else {
        await upsertSharedArkas(schoolId, item, false);
      }
    }
    if (ops.length > 0) {
      await commitBatchOps(ops);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSharedArkas(schoolIdRaw: string, arkasIdRaw: string): Promise<void> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const arkasId = sanitizeDocId(arkasIdRaw, 'arkas');
  const path = `schools/${schoolId}/arkas/${arkasId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'arkas', arkasId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replaceSharedSchoolSample(
  schoolIdRaw: string,
  oldRkt: RktItem[],
  oldArkas: ArkasItem[],
  newRkt: RktItem[],
  newArkas: ArkasItem[]
): Promise<void> {
  const schoolId = sanitizeDocId(schoolIdRaw, 'sch');
  const path = `schools/${schoolId}`;
  try {
    const ops: BatchOp[] = [];
    for (const r of oldRkt) {
      ops.push({
        type: 'delete',
        ref: doc(db, 'schools', schoolId, 'rkt', sanitizeDocId(r.id, 'rkt')),
      });
    }
    for (const a of oldArkas) {
      ops.push({
        type: 'delete',
        ref: doc(db, 'schools', schoolId, 'arkas', sanitizeDocId(a.id, 'arkas')),
      });
    }
    for (const r of newRkt) {
      const rktId = sanitizeDocId(r.id, 'rkt');
      ops.push({
        type: 'set',
        ref: doc(db, 'schools', schoolId, 'rkt', rktId),
        data: toSharedRktCreatePayload(schoolId, r),
      });
    }
    for (const a of newArkas) {
      const arkasId = sanitizeDocId(a.id, 'arkas');
      ops.push({
        type: 'set',
        ref: doc(db, 'schools', schoolId, 'arkas', arkasId),
        data: toSharedArkasCreatePayload(schoolId, a),
      });
    }
    await commitBatchOps(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function restoreSharedPortalAsAdmin(
  previousState: PortalState,
  nextState: PortalState
): Promise<void> {
  const path = 'schools';
  try {
    for (const oldSch of previousState.schools) {
      await deleteSharedSchoolAsAdmin(oldSch);
    }
    await syncSharedPortalAsAdmin(nextState);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function timestampToMs(val: unknown): number | undefined {
  if (!val || typeof val !== 'object') return undefined;
  const candidate = val as { toMillis?: () => number; seconds?: number };
  if (typeof candidate.toMillis === 'function') return candidate.toMillis();
  if (typeof candidate.seconds === 'number') return candidate.seconds * 1000;
  return undefined;
}

function mapRegistrationDoc(id: string, d: Record<string, unknown>): RegistrationRequest {
  const rawStatus = String(d.status ?? 'pending');
  const status: RegistrationRequest['status'] =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  return {
    uid: String(d.uid ?? id),
    email: String(d.email ?? ''),
    namaSekolah: String(d.namaSekolah ?? ''),
    npsn: String(d.npsn ?? ''),
    namaOperator: String(d.namaOperator ?? ''),
    requestedUsername: String(d.requestedUsername ?? ''),
    status,
    approvedSchoolId: String(d.approvedSchoolId ?? ''),
    approvedUsername: String(d.approvedUsername ?? ''),
    adminNote: String(d.adminNote ?? ''),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
}

/**
 * Fetches the current signed-in user's own school registration request (if any).
 */
export async function fetchMyRegistrationRequest(
  uidRaw: string
): Promise<RegistrationRequest | null> {
  const uid = sanitizeDocId(uidRaw, 'uid');
  const path = `registration_requests/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'registration_requests', uid));
    if (!snap.exists()) return null;
    return mapRegistrationDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Submits (or resubmits after rejection) a school access request for the signed-in Google user.
 */
export async function submitSchoolRegistrationRequest(params: {
  uid: string;
  email: string;
  namaSekolah: string;
  npsn: string;
  namaOperator: string;
  requestedUsername: string;
}): Promise<RegistrationRequest> {
  const uid = sanitizeDocId(params.uid, 'uid');
  const path = `registration_requests/${uid}`;
  const ref = doc(db, 'registration_requests', uid);

  const email = sanitizeString(params.email, BLUEPRINT_LIMITS.email);
  const namaSekolah = sanitizeString(params.namaSekolah, BLUEPRINT_LIMITS.namaSekolah);
  const npsn = sanitizeString(params.npsn, BLUEPRINT_LIMITS.npsn);
  const namaOperator = sanitizeString(params.namaOperator, BLUEPRINT_LIMITS.namaOperator);
  const requestedUsername =
    sanitizeRequestedUsername(params.requestedUsername) ||
    suggestUsernameFromSchoolName(namaSekolah);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingReq = mapRegistrationDoc(
        existingSnap.id,
        existingSnap.data() as Record<string, unknown>
      );
      if (existingReq.status === 'rejected') {
        await updateDoc(ref, {
          namaSekolah,
          npsn,
          namaOperator,
          requestedUsername,
          status: 'pending',
          adminNote: '',
          updatedAt: serverTimestamp(),
        });
        return {
          ...existingReq,
          namaSekolah,
          npsn,
          namaOperator,
          requestedUsername,
          status: 'pending',
          adminNote: '',
          updatedAtMs: Date.now(),
        };
      }
      return existingReq;
    }

    await setDoc(ref, {
      uid,
      email,
      namaSekolah,
      npsn,
      namaOperator,
      requestedUsername,
      status: 'pending',
      approvedSchoolId: '',
      approvedUsername: '',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid,
      email,
      namaSekolah,
      npsn,
      namaOperator,
      requestedUsername,
      status: 'pending',
      approvedSchoolId: '',
      approvedUsername: '',
      adminNote: '',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Lists all school registration requests for the Cloud Admin dashboard (pending first).
 */
export async function loadAllRegistrationRequestsAsAdmin(): Promise<RegistrationRequest[]> {
  const path = 'registration_requests';
  try {
    const snap = await getDocs(query(collection(db, 'registration_requests'), limit(200)));
    const list = snap.docs.map((d) =>
      mapRegistrationDoc(d.id, d.data() as Record<string, unknown>)
    );
    return sortRegistrationRequests(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Atomically approves a school registration request:
 * creates /schools/{schoolId}, /admin_meta/credentials, /school_credentials/{credHash},
 * enrolls the applicant's verified UID into /schools/{schoolId}/members/{applicantUid},
 * and marks /registration_requests/{applicantUid} as approved in one Firestore batch.
 */
export async function approveRegistrationRequestAsAdmin(
  request: RegistrationRequest,
  approval: {
    namaSekolah: string;
    npsn: string;
    username: string;
    password: string;
    paguBos?: number;
  }
): Promise<{ school: SchoolData; updatedRequest: RegistrationRequest }> {
  const applicantUid = sanitizeDocId(request.uid, 'uid');
  const schoolId = sanitizeDocId(`sch-${Date.now()}`, 'sch');
  const namaSekolah =
    sanitizeString(approval.namaSekolah, BLUEPRINT_LIMITS.namaSekolah) || request.namaSekolah;
  const npsn = sanitizeString(approval.npsn, BLUEPRINT_LIMITS.npsn) || request.npsn;
  const username =
    sanitizeRequestedUsername(approval.username) || suggestUsernameFromSchoolName(namaSekolah);
  const password = sanitizeString(approval.password, BLUEPRINT_LIMITS.password) || `${username}2026`;
  const paguBos = sanitizePaguBos(approval.paguBos ?? 0);
  const credHash = await computeSchoolCredentialHash(username, password);

  const newSchool: SchoolData = {
    id: schoolId,
    username,
    password,
    identity: {
      namaSekolah,
      npsn,
      tahun: '2026',
      kabKota: 'Kota Bogor',
      sumberDana: 'BOSP Reguler',
      tanggal: '20 Januari 2026',
      kepsek: 'Nama Kepala Sekolah',
      nipKepsek: '-',
      bendahara: request.namaOperator || 'Nama Bendahara BOS',
      paguBos,
      logoUrl: '',
    },
    raporScores: createDefaultRaporScores(),
    rktList: [],
    arkasList: [],
  };

  const path = `registration_requests/${applicantUid}`;
  try {
    const ops: BatchOp[] = [
      {
        type: 'set',
        ref: doc(db, 'schools', schoolId),
        data: toSharedSchoolCreatePayload(schoolId, newSchool, credHash),
      },
      {
        type: 'set',
        ref: doc(db, 'schools', schoolId, 'admin_meta', 'credentials'),
        data: {
          schoolId,
          username,
          password,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      },
      {
        type: 'set',
        ref: doc(db, 'schools', schoolId, 'members', applicantUid),
        data: {
          uid: applicantUid,
          schoolId,
          credHash,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      },
    ];

    const credRef = doc(db, 'school_credentials', credHash);
    const credSnap = await getDoc(credRef);
    if (credSnap.exists()) {
      ops.push({
        type: 'update',
        ref: credRef,
        data: { schoolId, username, updatedAt: serverTimestamp() },
      });
    } else {
      ops.push({
        type: 'set',
        ref: credRef,
        data: {
          schoolId,
          username,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }

    ops.push({
      type: 'update',
      ref: doc(db, 'registration_requests', applicantUid),
      data: {
        namaSekolah,
        npsn,
        status: 'approved',
        approvedSchoolId: schoolId,
        approvedUsername: username,
        adminNote: 'Disetujui oleh Admin',
        updatedAt: serverTimestamp(),
      },
    });

    await commitBatchOps(ops);

    return {
      school: newSchool,
      updatedRequest: {
        ...request,
        namaSekolah,
        npsn,
        status: 'approved',
        approvedSchoolId: schoolId,
        approvedUsername: username,
        adminNote: 'Disetujui oleh Admin',
        updatedAtMs: Date.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectRegistrationRequestAsAdmin(
  applicantUidRaw: string,
  adminNote: string
): Promise<void> {
  const applicantUid = sanitizeDocId(applicantUidRaw, 'uid');
  const path = `registration_requests/${applicantUid}`;
  try {
    await updateDoc(doc(db, 'registration_requests', applicantUid), {
      status: 'rejected',
      approvedSchoolId: '',
      approvedUsername: '',
      adminNote:
        sanitizeString(adminNote, BLUEPRINT_LIMITS.adminNote) ||
        'Permintaan ditolak oleh Admin. Silakan periksa kembali data sekolah Anda.',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRegistrationRequest(applicantUidRaw: string): Promise<void> {
  const applicantUid = sanitizeDocId(applicantUidRaw, 'uid');
  const path = `registration_requests/${applicantUid}`;
  try {
    await deleteDoc(doc(db, 'registration_requests', applicantUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
