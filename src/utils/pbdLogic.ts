import { PBD_BREAKDOWN_DB, createDefaultRaporScores } from '../data/pbdBreakdown';
import { sanitizeUploadedRapor } from './raporParser';
import type {
  ArkasCatalogItem,
  ArkasItem,
  PortalState,
  RaporScoreItem,
  RaporScoresMap,
  RegistrationRequest,
  RktItem,
  SchoolData,
  SchoolSummary,
  SnpCategory,
} from '../types/pbd';

export const BLUEPRINT_LIMITS = {
  username: 64,
  password: 128,
  namaSekolah: 160,
  npsn: 32,
  tahun: 16,
  kabKota: 120,
  sumberDana: 120,
  tanggal: 64,
  kepsek: 120,
  nipKepsek: 40,
  bendahara: 120,
  identifikasi: 200,
  akarMasalah: 500,
  kegiatanBenahi: 500,
  implementasi: 2000,
  kodeArkas: 16,
  kegiatanArkas: 500,
  uraian: 500,
  bulan: 120,
  satuan: 64,
  email: 160,
  namaOperator: 120,
  adminNote: 300,
  logoUrl: 65536,
  paguBosMax: 100000000000,
} as const;

export const KODE_ARKAS_REGEX = /^[0-9]{2}\.[0-9]{2}\.[0-9]{2}$/;
export const VALID_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const REQUESTED_USERNAME_REGEX = /^[a-zA-Z0-9_.-]+$/;

export function sanitizeString(value: unknown, maxLength: number): string {
  const str = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  return str.slice(0, maxLength);
}

export function clampScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(Math.max(0, Math.min(100, num)) * 100) / 100;
}

export function sanitizePaguBos(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(BLUEPRINT_LIMITS.paguBosMax, Math.round(num));
}

export function sanitizeLogoUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.logoUrl) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function formatRupiah(num: number): string {
  const val = Number.isFinite(Number(num)) ? Number(num) : 0;
  return 'Rp ' + val.toLocaleString('id-ID');
}

export interface CapaianInfo {
  label: 'Baik' | 'Sedang' | 'Kurang';
  tone: 'emerald' | 'amber' | 'rose';
}

export function getCapaianInfo(skor: number): CapaianInfo {
  const val = Number(skor) || 0;
  if (val >= 70) return { label: 'Baik', tone: 'emerald' };
  if (val >= 55) return { label: 'Sedang', tone: 'amber' };
  return { label: 'Kurang', tone: 'rose' };
}

export function calculateArkasSubtotal(jumlah: number, hargaSatuan: number): number {
  const qty = Math.max(0, Number(jumlah) || 0);
  const price = Math.max(0, Number(hargaSatuan) || 0);
  return qty * price;
}

export function calculateSchoolBudget(arkasList: ArkasItem[]): number {
  return arkasList.reduce(
    (sum, item) => sum + calculateArkasSubtotal(item.jumlah, item.hargaSatuan),
    0
  );
}

export type PaguStatus = 'unset' | 'aman' | 'hampir_habis' | 'pas' | 'melebihi';

export interface PaguSummary {
  paguBos: number;
  totalAnggaran: number;
  sisaPagu: number;
  kelebihanPagu: number;
  persenSerapan: number;
  status: PaguStatus;
}

export function calculatePaguSummary(paguBosRaw: number, totalAnggaranRaw: number): PaguSummary {
  const paguBos = sanitizePaguBos(paguBosRaw);
  const totalAnggaran = Math.max(0, Number(totalAnggaranRaw) || 0);
  if (paguBos <= 0) {
    return {
      paguBos: 0,
      totalAnggaran,
      sisaPagu: 0,
      kelebihanPagu: 0,
      persenSerapan: 0,
      status: 'unset',
    };
  }

  const sisaPagu = paguBos - totalAnggaran;
  const kelebihanPagu = Math.max(0, totalAnggaran - paguBos);
  const persenSerapan = Number(((totalAnggaran / paguBos) * 100).toFixed(1));

  let status: PaguStatus = 'aman';
  if (totalAnggaran > paguBos) status = 'melebihi';
  else if (totalAnggaran === paguBos) status = 'pas';
  else if (persenSerapan >= 85) status = 'hampir_habis';

  return {
    paguBos,
    totalAnggaran,
    sisaPagu,
    kelebihanPagu,
    persenSerapan,
    status,
  };
}

export interface ArkasPaguCheck {
  paguBos: number;
  usedExcludingEdited: number;
  availableForThisInput: number;
  draftTotal: number;
  projectedTotal: number;
  projectedSisa: number;
  projectedPercent: number;
  exceedsPagu: boolean;
  exceedsBy: number;
}

export function evaluateArkasDraftAgainstPagu(
  paguBosRaw: number,
  existingArkasList: ArkasItem[],
  draftTotalRaw: number,
  editingItemId: string | null
): ArkasPaguCheck {
  const paguBos = sanitizePaguBos(paguBosRaw);
  const draftTotal = Math.max(0, Number(draftTotalRaw) || 0);
  const usedExcludingEdited = existingArkasList.reduce((sum, item) => {
    if (editingItemId && item.id === editingItemId) return sum;
    return sum + calculateArkasSubtotal(item.jumlah, item.hargaSatuan);
  }, 0);

  const projectedTotal = usedExcludingEdited + draftTotal;
  if (paguBos <= 0) {
    return {
      paguBos: 0,
      usedExcludingEdited,
      availableForThisInput: 0,
      draftTotal,
      projectedTotal,
      projectedSisa: 0,
      projectedPercent: 0,
      exceedsPagu: false,
      exceedsBy: 0,
    };
  }

  const availableForThisInput = paguBos - usedExcludingEdited;
  const projectedSisa = paguBos - projectedTotal;
  const projectedPercent = Number(((projectedTotal / paguBos) * 100).toFixed(1));
  const exceedsPagu = projectedTotal > paguBos;
  const exceedsBy = exceedsPagu ? projectedTotal - paguBos : 0;

  return {
    paguBos,
    usedExcludingEdited,
    availableForThisInput,
    draftTotal,
    projectedTotal,
    projectedSisa,
    projectedPercent,
    exceedsPagu,
    exceedsBy,
  };
}

export function calculateDocumentReadiness(school: SchoolData): {
  score: number;
  label: string;
  isComplete: boolean;
} {
  let score = 0;
  if (school.identity.namaSekolah.trim() && school.identity.npsn.trim()) score += 25;
  if (school.identity.kepsek.trim() && school.identity.bendahara.trim()) score += 25;
  if (school.rktList.length > 0) score += 25;
  if (school.arkasList.length > 0) score += 25;
  return {
    score,
    label: score === 100 ? 'Siap Cetak / Ekspor' : 'Melengkapi',
    isComplete: score === 100,
  };
}

export function suggestArkasCodeFromBenahi(benahiText: string): string {
  const text = (benahiText || '').toLowerCase();
  if (!text.trim()) return '03.03.02';

  if (text.includes('buku') || text.includes('perpustakaan') || text.includes('baca')) {
    return '05.02.05';
  }
  if (text.includes('numerasi')) {
    return '03.03.02';
  }
  if (
    text.includes('komunitas') ||
    text.includes('kkg') ||
    text.includes('guru') ||
    text.includes('kompetensi')
  ) {
    return '04.06.01';
  }
  if (text.includes('perundungan') || text.includes('kekerasan') || text.includes('roots')) {
    return '03.03.11';
  }
  if (
    text.includes('tik') ||
    text.includes('laptop') ||
    text.includes('proyektor') ||
    text.includes('multimedia')
  ) {
    return '05.09.05';
  }
  if (text.includes('asesmen') || text.includes('ujian') || text.includes('penilaian')) {
    return '08.04.06';
  }
  if (text.includes('media')) {
    return '05.05.01';
  }
  if (text.includes('atk') || text.includes('administrasi')) {
    return '06.05.08';
  }
  return '03.03.02';
}

export function filterArkasCatalog(
  catalog: ArkasCatalogItem[],
  snpFilter: 'ALL' | SnpCategory,
  query: string
): ArkasCatalogItem[] {
  const normalizedQuery = query.toLowerCase().trim();
  return catalog.filter((item) => {
    if (snpFilter !== 'ALL' && item.snp !== snpFilter) return false;
    if (normalizedQuery) {
      const hay = `${item.kode} ${item.snp} ${item.komponen} ${item.uraian}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) return false;
    }
    return true;
  });
}

export function buildSchoolSummaries(schools: SchoolData[]): {
  summaries: SchoolSummary[];
  totalSchools: number;
  totalRkt: number;
  totalItems: number;
  grandTotalBudget: number;
  grandTotalPagu: number;
} {
  let totalRkt = 0;
  let totalItems = 0;
  let grandTotalBudget = 0;
  let grandTotalPagu = 0;

  const raw = schools.map((sch) => {
    const budget = calculateSchoolBudget(sch.arkasList);
    const paguBos = sanitizePaguBos(sch.identity.paguBos);
    const paguInfo = calculatePaguSummary(paguBos, budget);
    totalRkt += sch.rktList.length;
    totalItems += sch.arkasList.length;
    grandTotalBudget += budget;
    grandTotalPagu += paguBos;
    return {
      id: sch.id,
      nama: sch.identity.namaSekolah,
      npsn: sch.identity.npsn,
      username: sch.username,
      logoUrl: sanitizeLogoUrl(sch.identity.logoUrl),
      paguBos,
      sisaPagu: paguInfo.sisaPagu,
      serapanPersen: paguInfo.persenSerapan,
      rktCount: sch.rktList.length,
      itemCount: sch.arkasList.length,
      budget,
    };
  });

  const summaries: SchoolSummary[] = raw.map((item) => ({
    ...item,
    percentage:
      grandTotalBudget > 0
        ? Number(((item.budget / grandTotalBudget) * 100).toFixed(1))
        : 0,
  }));

  return {
    summaries,
    totalSchools: schools.length,
    totalRkt,
    totalItems,
    grandTotalBudget,
    grandTotalPagu,
  };
}

export function isRaporIndicatorInRkt(
  kode: string,
  indikator: string,
  rktList: RktItem[]
): boolean {
  const kodeLower = kode.toLowerCase();
  return rktList.some(
    (r) =>
      r.identifikasi.toLowerCase().includes(kodeLower) || r.identifikasi === indikator
  );
}

export function raporScoresListToMap(scores: RaporScoreItem[]): RaporScoresMap {
  const byCode = new Map(scores.map((s) => [s.kode.replace('.', ''), clampScore(s.skor)]));
  return {
    A1: byCode.get('A1') ?? 58.0,
    A2: byCode.get('A2') ?? 55.0,
    A3: byCode.get('A3') ?? 68.0,
    D1: byCode.get('D1') ?? 60.0,
    D4: byCode.get('D4') ?? 64.5,
    D8: byCode.get('D8') ?? 71.0,
  };
}

export function raporScoresMapToList(map: Partial<RaporScoresMap> | undefined): RaporScoreItem[] {
  return PBD_BREAKDOWN_DB.map((entry) => ({
    kode: entry.kodeIndikator,
    indikator: entry.indikator,
    skor: clampScore(map?.[entry.firestoreKey] ?? entry.defaultSkor),
  }));
}

export function sanitizeDocId(raw: unknown, prefix: string): string {
  const str = String(raw ?? '').replace(/[^a-zA-Z0-9_-]/g, '-');
  if (VALID_DOC_ID_REGEX.test(str)) return str;
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export function validateAndSanitizeBackup(parsed: unknown): PortalState | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const candidate = parsed as { schools?: unknown };
  if (!Array.isArray(candidate.schools) || candidate.schools.length === 0) return null;

  const defaultRapor = createDefaultRaporScores();
  const schools: SchoolData[] = [];

  for (let i = 0; i < candidate.schools.length; i++) {
    const rawSch = candidate.schools[i] as Record<string, unknown>;
    if (!rawSch || typeof rawSch !== 'object') return null;
    const rawId = (rawSch.identity ?? {}) as Record<string, unknown>;

    const username = sanitizeString(rawSch.username, BLUEPRINT_LIMITS.username);
    const password = sanitizeString(rawSch.password, BLUEPRINT_LIMITS.password);
    const namaSekolah = sanitizeString(
      rawId.namaSekolah || rawSch.namaSekolah,
      BLUEPRINT_LIMITS.namaSekolah
    );
    if (!username || !password || !namaSekolah) return null;

    const rawRapor = Array.isArray(rawSch.raporScores) ? rawSch.raporScores : defaultRapor;
    const raporScores: RaporScoreItem[] = PBD_BREAKDOWN_DB.map((defItem) => {
      const found = (rawRapor as Array<Record<string, unknown>>).find(
        (r) => String(r?.kode || '') === defItem.kodeIndikator
      );
      return {
        kode: defItem.kodeIndikator,
        indikator: defItem.indikator,
        skor: clampScore(found ? found.skor : defItem.defaultSkor),
      };
    });

    const rawRktList = Array.isArray(rawSch.rktList) ? rawSch.rktList : [];
    const rktList: RktItem[] = (rawRktList as Array<Record<string, unknown>>).map((r, idx) => ({
      id: sanitizeDocId(r.id ?? `rkt-${idx + 1}`, 'rkt'),
      identifikasi:
        sanitizeString(r.identifikasi, BLUEPRINT_LIMITS.identifikasi) || 'A.1 Kemampuan Literasi',
      akarMasalah: sanitizeString(r.akarMasalah, BLUEPRINT_LIMITS.akarMasalah) || '-',
      kegiatanBenahi: sanitizeString(r.kegiatanBenahi, BLUEPRINT_LIMITS.kegiatanBenahi) || '-',
      implementasi: sanitizeString(r.implementasi, BLUEPRINT_LIMITS.implementasi) || '-',
      butuhBiaya: r.butuhBiaya === 'Tidak' ? 'Tidak' : 'Ya',
    }));

    const rawArkasList = Array.isArray(rawSch.arkasList) ? rawSch.arkasList : [];
    const arkasList: ArkasItem[] = (rawArkasList as Array<Record<string, unknown>>).map(
      (a, idx) => {
        const rawKode = sanitizeString(a.kodeArkas, BLUEPRINT_LIMITS.kodeArkas);
        return {
          id: sanitizeDocId(a.id ?? `arkas-${idx + 1}`, 'arkas'),
          kegiatanBenahi: sanitizeString(a.kegiatanBenahi, BLUEPRINT_LIMITS.kegiatanBenahi) || '-',
          kodeArkas: KODE_ARKAS_REGEX.test(rawKode) ? rawKode : '03.03.02',
          kegiatanArkas:
            sanitizeString(a.kegiatanArkas, BLUEPRINT_LIMITS.kegiatanArkas) ||
            'Pengembangan Kegiatan Literasi dan Numerasi',
          uraian: sanitizeString(a.uraian, BLUEPRINT_LIMITS.uraian) || '-',
          bulan: sanitizeString(a.bulan, BLUEPRINT_LIMITS.bulan) || 'Januari',
          jumlah: Math.max(1, Math.min(1000000, Number(a.jumlah) || 1)),
          satuan: sanitizeString(a.satuan, BLUEPRINT_LIMITS.satuan) || 'Paket',
          hargaSatuan: Math.max(0, Math.min(10000000000, Number(a.hargaSatuan) || 0)),
        };
      }
    );

    schools.push({
      id: sanitizeDocId(rawSch.id ?? `sch-${i + 1}`, 'sch'),
      username,
      password,
      identity: {
        namaSekolah,
        npsn: sanitizeString(rawId.npsn, BLUEPRINT_LIMITS.npsn),
        tahun: sanitizeString(rawId.tahun, BLUEPRINT_LIMITS.tahun) || '2026',
        kabKota: sanitizeString(rawId.kabKota, BLUEPRINT_LIMITS.kabKota),
        sumberDana: sanitizeString(rawId.sumberDana, BLUEPRINT_LIMITS.sumberDana),
        tanggal: sanitizeString(rawId.tanggal, BLUEPRINT_LIMITS.tanggal),
        kepsek: sanitizeString(rawId.kepsek, BLUEPRINT_LIMITS.kepsek),
        nipKepsek: sanitizeString(rawId.nipKepsek, BLUEPRINT_LIMITS.nipKepsek),
        bendahara: sanitizeString(rawId.bendahara, BLUEPRINT_LIMITS.bendahara),
        paguBos: sanitizePaguBos(rawId.paguBos ?? rawSch.paguBos),
        logoUrl: sanitizeLogoUrl(rawId.logoUrl ?? rawSch.logoUrl),
      },
      raporScores,
      uploadedRapor: sanitizeUploadedRapor(rawSch.uploadedRapor),
      rktList,
      arkasList,
    });
  }

  return { schools };
}

/**
 * Lossless merge between existing cloud portal state and unsynced local edits.
 * Preserves all cloud schools/items while incorporating local edits and newly added
 * schools, RKT items, and ARKAS items so user input is never overwritten on sign-in.
 */
export function mergePortalStates(
  cloudState: PortalState,
  localState: PortalState
): PortalState {
  const matchedLocalIds = new Set<string>();

  const mergedSchools: SchoolData[] = cloudState.schools.map((cloudSch) => {
    const localSch = localState.schools.find(
      (ls) =>
        ls.id === cloudSch.id ||
        ls.username.toLowerCase() === cloudSch.username.toLowerCase()
    );
    if (!localSch) return cloudSch;

    matchedLocalIds.add(localSch.id);

    const rktById = new Map<string, RktItem>();
    for (const item of cloudSch.rktList) rktById.set(item.id, item);
    for (const item of localSch.rktList) rktById.set(item.id, item);

    const arkasById = new Map<string, ArkasItem>();
    for (const item of cloudSch.arkasList) arkasById.set(item.id, item);
    for (const item of localSch.arkasList) arkasById.set(item.id, item);

    return {
      ...cloudSch,
      username: localSch.username || cloudSch.username,
      password: localSch.password || cloudSch.password,
      identity: {
        ...cloudSch.identity,
        ...localSch.identity,
      },
      raporScores:
        localSch.raporScores.length > 0 ? localSch.raporScores : cloudSch.raporScores,
      uploadedRapor:
        localSch.uploadedRapor && cloudSch.uploadedRapor
          ? localSch.uploadedRapor.uploadedAtMs >= cloudSch.uploadedRapor.uploadedAtMs
            ? localSch.uploadedRapor
            : cloudSch.uploadedRapor
          : localSch.uploadedRapor ?? cloudSch.uploadedRapor ?? null,
      rktList: Array.from(rktById.values()),
      arkasList: Array.from(arkasById.values()),
    };
  });

  for (const localSch of localState.schools) {
    if (!matchedLocalIds.has(localSch.id)) {
      mergedSchools.push(localSch);
    }
  }

  return { schools: mergedSchools };
}

export const CLOUD_ADMIN_EMAIL = 'mimpioriza@gmail.com';

export function isCloudAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === CLOUD_ADMIN_EMAIL;
}

/**
 * Computes a 64-character lowercase hex SHA-256 digest of normalized username + password
 * used for non-enumerable point-lookup in /school_credentials/{credHash}.
 */
export async function computeSchoolCredentialHash(
  username: string,
  password: string
): Promise<string> {
  const normalized = `${username.trim().toLowerCase()}:${password}`;
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function buildShareAccessText(school: SchoolData, appUrl: string): string {
  return [
    `Akses Portal Rapor PBD — RKT & ARKAS`,
    `Sekolah: ${school.identity.namaSekolah}${school.identity.npsn ? ` (NPSN: ${school.identity.npsn})` : ''}`,
    `Link Aplikasi: ${appUrl}`,
    `Username: ${school.username}`,
    `Password: ${school.password}`,
    ``,
    `Cara masuk: Buka link di atas, pilih tab Sekolah, masukkan Username & Password, lalu klik "Masuk ke Aplikasi". Data otomatis tersimpan ke Cloud tanpa perlu login Gmail Admin.`,
  ].join('\n');
}

export type FirebaseAuthErrorKind =
  | 'anonymous_disabled'
  | 'popup_blocked'
  | 'popup_cancelled'
  | 'unauthorized_domain'
  | 'network_error'
  | 'unknown';

export function extractFirebaseErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const maybeCode = (err as { code?: unknown }).code;
  return typeof maybeCode === 'string' ? maybeCode : '';
}

export function classifyFirebaseAuthError(code: string): FirebaseAuthErrorKind {
  switch (code) {
    case 'auth/admin-restricted-operation':
    case 'auth/operation-not-allowed':
      return 'anonymous_disabled';
    case 'auth/popup-blocked':
      return 'popup_blocked';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'popup_cancelled';
    case 'auth/unauthorized-domain':
      return 'unauthorized_domain';
    case 'auth/network-request-failed':
      return 'network_error';
    default:
      return 'unknown';
  }
}

export function getGoogleSignInErrorMessage(code: string): string {
  const kind = classifyFirebaseAuthError(code);
  switch (kind) {
    case 'popup_blocked':
      return 'Jendela login Google diblokir browser. Izinkan pop-up pada browser Anda lalu coba lagi.';
    case 'popup_cancelled':
      return 'Login Google dibatalkan sebelum selesai.';
    case 'unauthorized_domain':
      return 'Domain aplikasi ini belum diizinkan di Firebase Console (Authentication → Settings → Authorized domains).';
    case 'network_error':
      return 'Koneksi internet terganggu saat menghubungi layanan Google. Periksa jaringan lalu coba lagi.';
    default:
      return 'Gagal masuk dengan akun Google. Pastikan pop-up diizinkan lalu coba lagi.';
  }
}

export function sanitizeRequestedUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, BLUEPRINT_LIMITS.username);
}

export function suggestUsernameFromSchoolName(namaSekolah: string): string {
  const cleaned = namaSekolah
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 32);
  return cleaned || 'sekolahbaru';
}

const REQUEST_STATUS_RANK: Record<RegistrationRequest['status'], number> = {
  pending: 0,
  approved: 1,
  rejected: 2,
};

export function sortRegistrationRequests(
  requests: RegistrationRequest[]
): RegistrationRequest[] {
  return [...requests].sort((a, b) => {
    const rankDiff = REQUEST_STATUS_RANK[a.status] - REQUEST_STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    return (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
  });
}

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const ALL_MONTHS_LABEL = 'Semua Bulan (Jan–Des)';

function matchMonthIndex(token: string): number {
  const cleaned = token.trim().toLowerCase();
  if (!cleaned) return -1;
  for (let i = 0; i < MONTH_NAMES_ID.length; i++) {
    const full = MONTH_NAMES_ID[i].toLowerCase();
    const short = MONTH_SHORT_ID[i].toLowerCase();
    if (cleaned === full || cleaned === short || (cleaned === 'agt' && i === 7)) {
      return i;
    }
  }
  return -1;
}

/**
 * Parses a stored ARKAS `bulan` label into canonical Indonesian month names
 * (in calendar order). Handles single month ("Maret"), multi-month short lists
 * ("Jan, Feb, Mar"), month ranges ("Januari - Juni"), and all-year labels
 * ("Semua Bulan (Jan–Des)" or "Januari - Desember").
 */
export function parseMonthsFromBulan(bulan: string): string[] {
  const raw = (bulan || '').trim();
  if (!raw) return [];
  const lower = raw.toLowerCase();

  if (
    lower.includes('semua bulan') ||
    lower.includes('seluruh bulan') ||
    lower === 'januari - desember' ||
    lower === 'januari-desember' ||
    lower === 'jan - des' ||
    lower === 'jan–des' ||
    lower === 'jan-des'
  ) {
    return [...MONTH_NAMES_ID];
  }

  const found = new Set<number>();
  const parts = raw.split(/[,;/&]+/);

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    const rangeMatch = trimmed.split(/\s*[-–—]\s*/);
    if (rangeMatch.length === 2) {
      const startIdx = matchMonthIndex(rangeMatch[0]);
      const endIdx = matchMonthIndex(rangeMatch[1]);
      if (startIdx >= 0 && endIdx >= 0) {
        const lo = Math.min(startIdx, endIdx);
        const hi = Math.max(startIdx, endIdx);
        for (let idx = lo; idx <= hi; idx++) found.add(idx);
        continue;
      }
    }

    const idx = matchMonthIndex(trimmed);
    if (idx >= 0) found.add(idx);
  }

  return MONTH_NAMES_ID.filter((_, idx) => found.has(idx));
}

/**
 * Formats an array of selected Indonesian month names into a compact, readable
 * `bulan` string stored in Firestore (always <= 120 chars).
 */
export function formatMonthsToBulan(selectedMonths: string[]): string {
  const indexSet = new Set<number>();
  for (const m of selectedMonths) {
    const idx = matchMonthIndex(m);
    if (idx >= 0) indexSet.add(idx);
  }
  if (indexSet.size === 0) return '';
  if (indexSet.size === MONTH_NAMES_ID.length) return ALL_MONTHS_LABEL;

  const sortedIndices = Array.from(indexSet).sort((a, b) => a - b);
  if (sortedIndices.length === 1) {
    return MONTH_NAMES_ID[sortedIndices[0]];
  }
  return sortedIndices.map((idx) => MONTH_SHORT_ID[idx]).join(', ');
}

/**
 * Checks whether an ARKAS item's `bulan` string matches the chosen month filter.
 */
export function matchesArkasMonthFilter(bulanValue: string, filterMonth: string): boolean {
  if (!filterMonth || filterMonth === 'ALL') return true;
  const parsed = parseMonthsFromBulan(bulanValue);
  if (filterMonth === ALL_MONTHS_LABEL || filterMonth === 'Januari - Desember') {
    return parsed.length === MONTH_NAMES_ID.length;
  }
  if (parsed.length > 0) {
    return parsed.includes(filterMonth);
  }
  return bulanValue.trim().toLowerCase() === filterMonth.trim().toLowerCase();
}

export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

export interface PaginationResult<T> {
  items: T[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  startIndex: number;
  endIndex: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): PaginationResult<T> {
  const safeSize = Math.max(1, Math.floor(Number(pageSize)) || 10);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, Math.floor(Number(page)) || 1), totalPages);
  const offset = (currentPage - 1) * safeSize;
  const slice = items.slice(offset, offset + safeSize);

  return {
    items: slice,
    currentPage,
    totalPages,
    totalItems,
    pageSize: safeSize,
    startIndex: totalItems === 0 ? 0 : offset + 1,
    endIndex: offset + slice.length,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages,
  };
}

export interface ArkasMonthAllocation {
  id: string;
  bulan: string;
  jumlah: number;
  satuan: string;
}

export const COMMON_SATUAN_OPTIONS = [
  'Rim',
  'Paket',
  'Buah',
  'Eksemplar',
  'Unit',
  'Kegiatan',
  'Bulan',
  'Orang/Bulan',
  'Kotak',
  'Set',
  'Lembar',
  'Pcs',
] as const;

export function getNextAvailableMonth(
  allocations: Array<{ bulan: string }>
): string | null {
  const used = new Set(allocations.map((a) => a.bulan));
  for (const month of MONTH_NAMES_ID) {
    if (!used.has(month)) return month;
  }
  return null;
}

export function calculateAllocationsTotal(
  allocations: Array<{ jumlah: number }>,
  hargaSatuan: number
): number {
  return allocations.reduce(
    (sum, item) => sum + calculateArkasSubtotal(item.jumlah, hargaSatuan),
    0
  );
}

export function buildArkasEntriesFromAllocations(
  base: {
    kegiatanBenahi: string;
    kodeArkas: string;
    kegiatanArkas: string;
    uraian: string;
    hargaSatuan: number;
  },
  allocations: ArkasMonthAllocation[]
): Array<Omit<ArkasItem, 'id'>> {
  const seenMonths = new Set<string>();
  const validRows: ArkasMonthAllocation[] = [];

  for (const row of allocations) {
    const bulan = sanitizeString(row.bulan, BLUEPRINT_LIMITS.bulan);
    const satuan = sanitizeString(row.satuan, BLUEPRINT_LIMITS.satuan);
    const jumlah = Math.max(0, Math.min(1000000, Number(row.jumlah) || 0));
    if (!bulan || !satuan || jumlah < 1 || seenMonths.has(bulan)) continue;
    seenMonths.add(bulan);
    validRows.push({ ...row, bulan, satuan, jumlah });
  }

  return validRows.map((row) => ({
    kegiatanBenahi: sanitizeString(base.kegiatanBenahi, BLUEPRINT_LIMITS.kegiatanBenahi),
    kodeArkas: base.kodeArkas,
    kegiatanArkas: sanitizeString(base.kegiatanArkas, BLUEPRINT_LIMITS.kegiatanArkas),
    uraian: sanitizeString(base.uraian, BLUEPRINT_LIMITS.uraian),
    bulan: row.bulan,
    jumlah: row.jumlah,
    satuan: row.satuan,
    hargaSatuan: Math.max(0, Math.min(10000000000, Number(base.hargaSatuan) || 0)),
  }));
}




