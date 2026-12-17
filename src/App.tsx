import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { ApproveRequestModal } from './components/ApproveRequestModal';
import { ArkasModal } from './components/ArkasModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { RktModal } from './components/RktModal';
import { SchoolAccountModal } from './components/SchoolAccountModal';
import { SchoolWorkspace } from './components/SchoolWorkspace';
import { ToastContainer } from './components/ToastContainer';
import {
  ADMIN_CREDENTIALS,
  createDefaultRaporScores,
  createDefaultState,
} from './data/pbdBreakdown';
import { auth, googleProvider, signInSchoolSilently } from './firebase';
import {
  approveRegistrationRequestAsAdmin,
  authenticateSharedSchool,
  clearLocalSession,
  deleteRegistrationRequest,
  deleteSharedArkas,
  deleteSharedRkt,
  deleteSharedSchoolAsAdmin,
  deleteSharedSchoolRaporUpload,
  fetchMyRegistrationRequest,
  hasLocalUnsyncedChanges,
  loadAllRegistrationRequestsAsAdmin,
  loadLocalSession,
  loadLocalState,
  loadSharedPortalAsAdmin,
  loadSingleSharedSchool,
  rejectRegistrationRequestAsAdmin,
  replaceSharedSchoolSample,
  restoreSharedPortalAsAdmin,
  saveLocalSession,
  saveLocalState,
  setLocalUnsyncedChanges,
  submitSchoolRegistrationRequest,
  syncSharedPortalAsAdmin,
  updateSharedSchoolMetadata,
  upsertSharedArkas,
  upsertSharedArkasBatch,
  upsertSharedRkt,
  upsertSharedSchoolAccountAsAdmin,
  upsertSharedSchoolRaporUpload,
} from './services/pbdStorage';
import type {
  ArkasItem,
  PortalState,
  RegistrationRequest,
  RktItem,
  SchoolData,
  SchoolIdentity,
  SessionState,
  ToastMessage,
  UploadedRaporReport,
} from './types/pbd';
import {
  exportAllSchoolsExcel,
  exportBackupJson,
  exportCurrentSchoolExcel,
} from './utils/excelExport';
import { loadPortalLogo, savePortalLogo } from './utils/logoHelper';
import {
  buildShareAccessText,
  calculateArkasSubtotal,
  clampScore,
  classifyFirebaseAuthError,
  evaluateArkasDraftAgainstPagu,
  extractFirebaseErrorCode,
  formatRupiah,
  getGoogleSignInErrorMessage,
  isCloudAdminEmail,
  sanitizeLogoUrl,
  sanitizePaguBos,
  sortRegistrationRequests,
  validateAndSanitizeBackup,
} from './utils/pbdLogic';
import { extractPriorityScoresFromUploadedRapor } from './utils/raporParser';

function getInitialSession(schools: SchoolData[]): SessionState {
  if (typeof window === 'undefined') {
    return { role: null, schoolId: null, inspectingFromAdmin: false };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart');
  if (autostart === 'admin') {
    return { role: 'admin', schoolId: null, inspectingFromAdmin: false };
  }
  if (autostart === '1' && schools.length > 0) {
    return { role: 'school', schoolId: schools[0].id, inspectingFromAdmin: false };
  }
  return loadLocalSession(schools);
}

function upsertSchoolInList(schools: SchoolData[], nextSchool: SchoolData): SchoolData[] {
  const exists = schools.some((s) => s.id === nextSchool.id);
  if (exists) {
    return schools.map((s) => (s.id === nextSchool.id ? nextSchool : s));
  }
  return [...schools, nextSchool];
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe clipboard permissions
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function PbdPortalApp() {
  const [portalState, setPortalState] = useState<PortalState>(() => loadLocalState());
  const [session, setSession] = useState<SessionState>(() =>
    getInitialSession(loadLocalState().schools)
  );
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [anonymousAuthDisabled, setAnonymousAuthDisabled] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [portalLogoUrl, setPortalLogoUrl] = useState<string>(() => loadPortalLogo());

  // Self-registration & Admin approval states
  const [myRegistration, setMyRegistration] = useState<RegistrationRequest | null>(null);
  const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequest[]>([]);
  const [registrationLoading, setRegistrationLoading] = useState(false);
  const [requestModalState, setRequestModalState] = useState<{
    mode: 'approve' | 'reject' | null;
    request: RegistrationRequest | null;
  }>({ mode: null, request: null });

  // Modal states
  const [rktModalState, setRktModalState] = useState<{
    isOpen: boolean;
    editingItem: RktItem | null;
    prefillIndikator: string;
  }>({ isOpen: false, editingItem: null, prefillIndikator: '' });

  const [arkasModalState, setArkasModalState] = useState<{
    isOpen: boolean;
    editingItem: ArkasItem | null;
    prefillBenahi: string;
  }>({ isOpen: false, editingItem: null, prefillBenahi: '' });

  const [schoolAccModalState, setSchoolAccModalState] = useState<{
    isOpen: boolean;
    editingSchool: SchoolData | null;
  }>({ isOpen: false, editingSchool: null });

  const isCloudAdmin = Boolean(
    firebaseUser?.emailVerified && isCloudAdminEmail(firebaseUser.email)
  );

  const portalStateRef = useRef<PortalState>(portalState);
  const sessionRef = useRef<SessionState>(session);
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  const isCloudAdminRef = useRef<boolean>(isCloudAdmin);
  const schoolSyncTimerRef = useRef<number | null>(null);
  const pendingSchoolSyncRef = useRef<{ school: SchoolData } | null>(null);

  useEffect(() => {
    portalStateRef.current = portalState;
  }, [portalState]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
    isCloudAdminRef.current = isCloudAdmin;
  }, [firebaseUser, isCloudAdmin]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  const handleUpdatePortalLogo = useCallback(
    (nextLogoUrl: string) => {
      const saved = savePortalLogo(nextLogoUrl);
      setPortalLogoUrl(saved);
      showToast(
        saved
          ? 'Logo Portal / Dinas berhasil diperbarui!'
          : 'Logo Portal / Dinas telah dihapus.',
        saved ? 'success' : 'info'
      );
    },
    [showToast]
  );

  // Persist local state whenever portalState changes
  useEffect(() => {
    saveLocalState(portalState);
  }, [portalState]);

  // Persist active session across page reloads
  useEffect(() => {
    saveLocalSession(session);
  }, [session]);

  const flushPendingSchoolSync = useCallback(() => {
    if (schoolSyncTimerRef.current) {
      window.clearTimeout(schoolSyncTimerRef.current);
      schoolSyncTimerRef.current = null;
    }
    const pending = pendingSchoolSyncRef.current;
    if (!pending || !firebaseUserRef.current) return;
    pendingSchoolSyncRef.current = null;
    setCloudSyncing(true);
    void updateSharedSchoolMetadata(pending.school)
      .then(() => {
        setLocalUnsyncedChanges(false);
      })
      .catch(() => {
        setLocalUnsyncedChanges(true);
        showToast('Gagal menyinkronkan perubahan ke Cloud.', 'error');
      })
      .finally(() => {
        setCloudSyncing(false);
      });
  }, [showToast]);

  // Flush debounced edits when tab hides, closes, or network reconnects
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSchoolSync();
      }
    };
    const handlePageHide = () => {
      flushPendingSchoolSync();
    };
    const handleOnline = () => {
      const user = firebaseUserRef.current;
      if (!user || !hasLocalUnsyncedChanges()) return;

      if (isCloudAdminRef.current) {
        setCloudSyncing(true);
        void syncSharedPortalAsAdmin(portalStateRef.current)
          .then(() => {
            setLocalUnsyncedChanges(false);
            showToast('Perubahan offline berhasil disinkronkan ke Cloud!');
          })
          .catch(() => {
            // Keep dirty flag for next retry
          })
          .finally(() => {
            setCloudSyncing(false);
          });
      } else if (sessionRef.current.role === 'school' && sessionRef.current.schoolId) {
        const currentSchool = portalStateRef.current.schools.find(
          (s) => s.id === sessionRef.current.schoolId
        );
        if (!currentSchool) return;
        setCloudSyncing(true);
        void updateSharedSchoolMetadata(currentSchool)
          .then(() => {
            setLocalUnsyncedChanges(false);
            showToast('Perubahan offline sekolah berhasil disinkronkan ke Cloud!');
          })
          .catch(() => {
            // Keep dirty flag for next retry
          })
          .finally(() => {
            setCloudSyncing(false);
          });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleOnline);
    };
  }, [flushPendingSchoolSync, showToast]);

  // Firebase Auth listener & shared multi-device cloud hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setMyRegistration(null);
        setRegistrationRequests([]);
        return;
      }

      if (user.emailVerified && isCloudAdminEmail(user.email)) {
        setCloudSyncing(true);
        setRegistrationLoading(true);
        try {
          const hadUnsynced = hasLocalUnsyncedChanges();
          const [cloudState, reqs] = await Promise.all([
            loadSharedPortalAsAdmin(user.uid, portalStateRef.current, hadUnsynced),
            loadAllRegistrationRequestsAsAdmin().catch(() => [] as RegistrationRequest[]),
          ]);
          setPortalState(cloudState);
          saveLocalState(cloudState);
          setRegistrationRequests(reqs);
          setLocalUnsyncedChanges(false);
          if (hadUnsynced) {
            showToast('Semua sekolah lokal berhasil disinkronkan ke Cloud bersama!');
          }
        } catch (err) {
          console.error(err);
          showToast('Gagal memuat database Cloud Admin.', 'error');
        } finally {
          setCloudSyncing(false);
          setRegistrationLoading(false);
        }
        return;
      }

      // Verified non-admin Google user: check their self-registration status
      if (user.emailVerified && !user.isAnonymous) {
        setRegistrationLoading(true);
        try {
          const myReq = await fetchMyRegistrationRequest(user.uid);
          setMyRegistration(myReq);
        } catch {
          setMyRegistration(null);
        } finally {
          setRegistrationLoading(false);
        }
      } else {
        setMyRegistration(null);
      }

      if (sessionRef.current.role === 'school' && sessionRef.current.schoolId) {
        setCloudSyncing(true);
        try {
          const activeId = sessionRef.current.schoolId;
          const existingLocal = portalStateRef.current.schools.find((s) => s.id === activeId);
          const cloudSchool = await loadSingleSharedSchool(
            activeId,
            existingLocal?.password ?? ''
          );
          if (cloudSchool) {
            setPortalState((prev) => ({
              schools: upsertSchoolInList(prev.schools, cloudSchool),
            }));
          }
        } catch {
          // Keep local fallback visible if permission-denied or offline
        } finally {
          setCloudSyncing(false);
        }
      }
    });
    return () => unsubscribe();
  }, [showToast]);

  const handleGoogleSignIn = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.emailVerified && isCloudAdminEmail(cred.user.email)) {
        showToast('Terhubung sebagai Admin Cloud — semua sekolah kini sinkron antar perangkat!');
      } else {
        showToast('Terhubung ke Cloud Google — silakan masuk atau ajukan pendaftaran sekolah.');
      }
    } catch (err) {
      console.error(err);
      const msg = getGoogleSignInErrorMessage(extractFirebaseErrorCode(err));
      showToast(msg, 'error');
    }
  };

  const handleGoogleSignOut = async () => {
    flushPendingSchoolSync();
    try {
      await signOut(auth);
      setMyRegistration(null);
      setRegistrationRequests([]);
      showToast('Sinkronisasi Cloud diputuskan (mode lokal aktif).', 'info');
    } catch (err) {
      console.error(err);
    }
  };

  const activeSchool =
    session.role === 'school' && session.schoolId
      ? portalState.schools.find((s) => s.id === session.schoolId) || null
      : null;

  const handleForceCloudSync = async () => {
    if (!firebaseUser) {
      if (activeSchool && activeSchool.password) {
        setCloudSyncing(true);
        try {
          const anonCred = await signInSchoolSilently();
          const verified = await authenticateSharedSchool(
            anonCred.user.uid,
            activeSchool.username,
            activeSchool.password
          );
          if (verified) {
            await updateSharedSchoolMetadata(activeSchool);
            if (activeSchool.uploadedRapor) {
              await upsertSharedSchoolRaporUpload(activeSchool.id, activeSchool.uploadedRapor);
            }
            setLocalUnsyncedChanges(false);
            showToast('Data sekolah berhasil disinkronkan ke Cloud secara otomatis!');
            return;
          }
          showToast(
            'Akun sekolah ini belum tersimpan di Cloud Admin. Hubungi Admin agar menyimpan sekolah ke Cloud.',
            'info'
          );
          return;
        } catch (err) {
          const kind = classifyFirebaseAuthError(extractFirebaseErrorCode(err));
          if (kind === 'anonymous_disabled') {
            showToast(
              'Mode otomatis tanpa Google belum diaktifkan di Firebase Console Admin (Authentication → Anonymous).',
              'error'
            );
            return;
          }
        } finally {
          setCloudSyncing(false);
        }
      }
      await handleGoogleSignIn();
      return;
    }
    flushPendingSchoolSync();

    if (isCloudAdmin) {
      setCloudSyncing(true);
      try {
        await syncSharedPortalAsAdmin(portalStateRef.current);
        const reqs = await loadAllRegistrationRequestsAsAdmin();
        setRegistrationRequests(reqs);
        setLocalUnsyncedChanges(false);
        showToast('Semua akun & data sekolah berhasil disimpan ke Cloud bersama!');
      } catch (err) {
        console.error(err);
        setLocalUnsyncedChanges(true);
        showToast('Gagal menyimpan ke Cloud Firebase. Coba lagi.', 'error');
      } finally {
        setCloudSyncing(false);
      }
      return;
    }

    if (activeSchool) {
      setCloudSyncing(true);
      try {
        await updateSharedSchoolMetadata(activeSchool);
        if (activeSchool.uploadedRapor) {
          await upsertSharedSchoolRaporUpload(activeSchool.id, activeSchool.uploadedRapor);
        }
        setLocalUnsyncedChanges(false);
        showToast('Data sekolah berhasil disimpan ke Cloud Firebase!');
      } catch (err) {
        console.error(err);
        setLocalUnsyncedChanges(true);
        showToast(
          'Gagal menyinkronkan ke Cloud. Pastikan akun Anda sudah disetujui Admin atau gunakan password terbaru.',
          'error'
        );
      } finally {
        setCloudSyncing(false);
      }
      return;
    }

    showToast(
      'Akun Google ini bukan Admin Cloud. Gunakan akun Google Admin untuk menyinkronkan semua sekolah.',
      'info'
    );
  };

  // =========================================================================
  // SCHOOL SELF-REGISTRATION & ADMIN APPROVAL HANDLERS
  // =========================================================================
  const handleSubmitRegistration = async (payload: {
    namaSekolah: string;
    npsn: string;
    namaOperator: string;
    requestedUsername: string;
  }): Promise<string | null> => {
    let user = firebaseUserRef.current;
    if (!user || user.isAnonymous || !user.emailVerified) {
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        user = cred.user;
      } catch (err) {
        return getGoogleSignInErrorMessage(extractFirebaseErrorCode(err));
      }
    }

    if (!user.emailVerified || !user.email) {
      return 'Akun Google Anda harus memiliki email terverifikasi untuk mendaftar.';
    }

    if (isCloudAdminEmail(user.email)) {
      return 'Anda masuk dengan email Admin. Silakan langsung tambah sekolah dari panel Admin.';
    }

    setRegistrationLoading(true);
    try {
      const savedReq = await submitSchoolRegistrationRequest({
        uid: user.uid,
        email: user.email,
        namaSekolah: payload.namaSekolah,
        npsn: payload.npsn,
        namaOperator: payload.namaOperator,
        requestedUsername: payload.requestedUsername,
      });
      setMyRegistration(savedReq);
      showToast('Permintaan pendaftaran sekolah terkirim! Menunggu persetujuan Admin.');
      return null;
    } catch (err) {
      console.error(err);
      return 'Gagal mengirim permintaan pendaftaran ke Cloud. Periksa koneksi dan coba lagi.';
    } finally {
      setRegistrationLoading(false);
    }
  };

  const handleRefreshMyRegistration = async () => {
    const user = firebaseUserRef.current;
    if (!user) return;
    setRegistrationLoading(true);
    try {
      const latest = await fetchMyRegistrationRequest(user.uid);
      setMyRegistration(latest);
      if (latest?.status === 'approved') {
        showToast(`Selamat! Akses untuk ${latest.namaSekolah} sudah disetujui Admin.`);
      } else if (latest?.status === 'rejected') {
        showToast('Permintaan ditolak Admin. Silakan periksa catatan dan ajukan ulang.', 'error');
      } else {
        showToast('Status masih menunggu persetujuan Admin.', 'info');
      }
    } catch {
      showToast('Gagal memeriksa status persetujuan.', 'error');
    } finally {
      setRegistrationLoading(false);
    }
  };

  const handleEnterApprovedSchool = async (): Promise<string | null> => {
    if (!myRegistration || myRegistration.status !== 'approved' || !myRegistration.approvedSchoolId) {
      return 'Akses sekolah Anda belum disetujui Admin.';
    }
    setCloudSyncing(true);
    try {
      const cloudSchool = await loadSingleSharedSchool(myRegistration.approvedSchoolId);
      if (!cloudSchool) {
        return 'Data sekolah tidak ditemukan. Hubungi Admin untuk konfirmasi.';
      }
      setPortalState((prev) => ({
        schools: upsertSchoolInList(prev.schools, cloudSchool),
      }));
      setSession({ role: 'school', schoolId: cloudSchool.id, inspectingFromAdmin: false });
      setLocalUnsyncedChanges(false);
      showToast(`Selamat datang, ${cloudSchool.identity.namaSekolah}!`);
      return null;
    } catch (err) {
      console.error(err);
      return 'Gagal membuka ruang kerja sekolah. Jika Admin mengubah password sekolah, silakan login menggunakan username & password baru.';
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleCancelMyRegistration = async () => {
    const user = firebaseUserRef.current;
    if (!user) return;
    setRegistrationLoading(true);
    try {
      await deleteRegistrationRequest(user.uid);
      setMyRegistration(null);
      showToast('Permintaan pendaftaran dibatalkan.', 'info');
    } catch {
      showToast('Gagal membatalkan permintaan.', 'error');
    } finally {
      setRegistrationLoading(false);
    }
  };

  const handleRefreshRequestsAsAdmin = async () => {
    if (!isCloudAdminRef.current) return;
    setRegistrationLoading(true);
    try {
      const reqs = await loadAllRegistrationRequestsAsAdmin();
      setRegistrationRequests(reqs);
      showToast('Daftar permintaan pendaftaran diperbarui.', 'info');
    } catch {
      showToast('Gagal memuat daftar permintaan pendaftaran.', 'error');
    } finally {
      setRegistrationLoading(false);
    }
  };

  const handleConfirmApproveRequest = async (
    request: RegistrationRequest,
    approval: {
      namaSekolah: string;
      npsn: string;
      username: string;
      password: string;
      paguBos: number;
    }
  ) => {
    const duplicate = portalStateRef.current.schools.find(
      (s) => s.username.toLowerCase() === approval.username.toLowerCase()
    );
    if (duplicate) {
      showToast('Username sudah dipakai sekolah lain! Ubah username terlebih dahulu.', 'error');
      return;
    }

    setRegistrationLoading(true);
    setCloudSyncing(true);
    try {
      const { school, updatedRequest } = await approveRegistrationRequestAsAdmin(request, approval);
      setPortalState((prev) => ({
        schools: [...prev.schools, school],
      }));
      setRegistrationRequests((prev) =>
        sortRegistrationRequests(
          prev.map((r) => (r.uid === request.uid ? updatedRequest : r))
        )
      );
      setRequestModalState({ mode: null, request: null });
      showToast(
        `${school.identity.namaSekolah} disetujui! Email ${request.email} kini otomatis punya akses.`
      );
    } catch (err) {
      console.error(err);
      showToast('Gagal menyetujui permintaan di Cloud. Coba lagi.', 'error');
    } finally {
      setRegistrationLoading(false);
      setCloudSyncing(false);
    }
  };

  const handleConfirmRejectRequest = async (request: RegistrationRequest, adminNote: string) => {
    setRegistrationLoading(true);
    try {
      await rejectRegistrationRequestAsAdmin(request.uid, adminNote);
      setRegistrationRequests((prev) =>
        sortRegistrationRequests(
          prev.map((r) =>
            r.uid === request.uid
              ? {
                  ...r,
                  status: 'rejected',
                  approvedSchoolId: '',
                  approvedUsername: '',
                  adminNote:
                    adminNote ||
                    'Permintaan ditolak oleh Admin. Silakan periksa kembali data sekolah Anda.',
                  updatedAtMs: Date.now(),
                }
              : r
          )
        )
      );
      setRequestModalState({ mode: null, request: null });
      showToast(`Permintaan ${request.namaSekolah} telah ditolak.`, 'info');
    } catch (err) {
      console.error(err);
      showToast('Gagal menolak permintaan di Cloud.', 'error');
    } finally {
      setRegistrationLoading(false);
    }
  };

  const handleDeleteRegistrationRequestAsAdmin = async (applicantUid: string) => {
    setRegistrationLoading(true);
    try {
      await deleteRegistrationRequest(applicantUid);
      setRegistrationRequests((prev) => prev.filter((r) => r.uid !== applicantUid));
      showToast('Riwayat pendaftaran dihapus.', 'info');
    } catch {
      showToast('Gagal menghapus riwayat pendaftaran.', 'error');
    } finally {
      setRegistrationLoading(false);
    }
  };

  const handleLogin = async (
    role: 'school' | 'admin',
    username: string,
    password: string
  ): Promise<string | null> => {
    if (role === 'admin') {
      if (username === ADMIN_CREDENTIALS.username && password === ADMIN_CREDENTIALS.password) {
        setSession({ role: 'admin', schoolId: null, inspectingFromAdmin: false });
        showToast('Selamat datang, Koordinator Admin PBD!');
        if (firebaseUserRef.current && isCloudAdminRef.current) {
          setCloudSyncing(true);
          try {
            const [cloudState, reqs] = await Promise.all([
              loadSharedPortalAsAdmin(
                firebaseUserRef.current.uid,
                portalStateRef.current,
                hasLocalUnsyncedChanges()
              ),
              loadAllRegistrationRequestsAsAdmin().catch(() => [] as RegistrationRequest[]),
            ]);
            setPortalState(cloudState);
            saveLocalState(cloudState);
            setRegistrationRequests(reqs);
            setLocalUnsyncedChanges(false);
          } catch {
            // Keep existing state if transient network error
          } finally {
            setCloudSyncing(false);
          }
        }
        return null;
      }
      return 'Username atau password Admin tidak valid.';
    }

    // Role === 'school'
    const currentUser = firebaseUserRef.current;

    if (currentUser) {
      setCloudSyncing(true);
      try {
        const cloudSchool = await authenticateSharedSchool(currentUser.uid, username, password);
        if (cloudSchool) {
          setAnonymousAuthDisabled(false);
          setPortalState((prev) => ({
            schools: upsertSchoolInList(prev.schools, cloudSchool),
          }));
          setSession({ role: 'school', schoolId: cloudSchool.id, inspectingFromAdmin: false });
          setLocalUnsyncedChanges(false);
          showToast(
            `Berhasil masuk sebagai ${cloudSchool.identity.namaSekolah} — data otomatis tersimpan ke Cloud!`
          );
          return null;
        }
      } catch (err) {
        console.error(err);
        return 'Gagal memverifikasi akses Cloud. Periksa koneksi internet dan coba lagi.';
      } finally {
        setCloudSyncing(false);
      }

      const localMatch = portalStateRef.current.schools.find(
        (s) => s.username.toLowerCase() === username.toLowerCase() && s.password === password
      );
      if (localMatch) {
        setSession({ role: 'school', schoolId: localMatch.id, inspectingFromAdmin: false });
        showToast(`Berhasil masuk sebagai ${localMatch.identity.namaSekolah}`);
        return null;
      }

      return 'Username atau password Sekolah tidak sesuai di database Cloud. Pastikan username & password benar dan Admin sudah menyimpannya ke Cloud.';
    }

    // No active Firebase Auth session yet -> automatically create a silent Cloud session
    // (no Google popup / no Gmail required!)
    setCloudSyncing(true);
    try {
      const anonCred = await signInSchoolSilently();
      setAnonymousAuthDisabled(false);
      const cloudSchool = await authenticateSharedSchool(anonCred.user.uid, username, password);
      if (cloudSchool) {
        setPortalState((prev) => ({
          schools: upsertSchoolInList(prev.schools, cloudSchool),
        }));
        setSession({ role: 'school', schoolId: cloudSchool.id, inspectingFromAdmin: false });
        setLocalUnsyncedChanges(false);
        showToast(
          `Berhasil masuk sebagai ${cloudSchool.identity.namaSekolah} — data otomatis tersimpan ke Cloud!`
        );
        return null;
      }

      // Check local demo / cached schools if not in Cloud yet
      const localMatchAfterAnon = portalStateRef.current.schools.find(
        (s) => s.username.toLowerCase() === username.toLowerCase() && s.password === password
      );
      if (localMatchAfterAnon) {
        setSession({ role: 'school', schoolId: localMatchAfterAnon.id, inspectingFromAdmin: false });
        showToast(`Berhasil masuk sebagai ${localMatchAfterAnon.identity.namaSekolah}`);
        return null;
      }

      return 'Username atau password Sekolah tidak ditemukan di database Cloud. Pastikan username & password benar dan sudah disimpan Admin ke Cloud.';
    } catch (err) {
      console.error(err);
      const errorKind = classifyFirebaseAuthError(extractFirebaseErrorCode(err));

      // Always allow built-in demo / locally cached schools even when offline or Anonymous Auth is disabled
      const localMatch = portalStateRef.current.schools.find(
        (s) => s.username.toLowerCase() === username.toLowerCase() && s.password === password
      );
      if (localMatch) {
        setSession({ role: 'school', schoolId: localMatch.id, inspectingFromAdmin: false });
        showToast(`Berhasil masuk sebagai ${localMatch.identity.namaSekolah} (Mode Lokal)`);
        return null;
      }

      if (errorKind === 'anonymous_disabled') {
        setAnonymousAuthDisabled(true);
        return 'Login otomatis tanpa Google belum diaktifkan Admin di Firebase Console (Authentication → Sign-in method → Anonymous → Enable). Untuk masuk sekarang, klik "Masuk dengan Google Sekolah" di bawah menggunakan akun Gmail sekolah Anda sendiri (bukan Gmail Admin).';
      }
      if (errorKind === 'network_error') {
        return 'Tidak dapat terhubung ke server Cloud. Periksa koneksi internet Anda lalu coba lagi.';
      }
      return 'Gagal membuat sesi Cloud otomatis. Periksa koneksi internet atau gunakan tombol "Masuk dengan Google Sekolah" di bawah.';
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleSchoolLoginWithGoogle = async (
    username: string,
    password: string
  ): Promise<string | null> => {
    setCloudSyncing(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const cloudSchool = await authenticateSharedSchool(cred.user.uid, username, password);
      if (cloudSchool) {
        setPortalState((prev) => ({
          schools: upsertSchoolInList(prev.schools, cloudSchool),
        }));
        setSession({ role: 'school', schoolId: cloudSchool.id, inspectingFromAdmin: false });
        setLocalUnsyncedChanges(false);
        showToast(`Berhasil masuk sebagai ${cloudSchool.identity.namaSekolah} (Tersinkron Cloud)`);
        return null;
      }
      return 'Username atau password Sekolah tidak ditemukan di database Cloud. Pastikan Admin sudah menyimpan akun sekolah ke Cloud.';
    } catch (err) {
      console.error(err);
      const msg = getGoogleSignInErrorMessage(extractFirebaseErrorCode(err));
      showToast(msg, 'error');
      return msg;
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleLogout = () => {
    flushPendingSchoolSync();
    clearLocalSession();
    setSession({ role: null, schoolId: null, inspectingFromAdmin: false });
  };

  const scheduleSchoolCloudSync = (updatedSchool: SchoolData) => {
    if (!firebaseUser) {
      setLocalUnsyncedChanges(true);
      return;
    }
    pendingSchoolSyncRef.current = { school: updatedSchool };
    if (schoolSyncTimerRef.current) window.clearTimeout(schoolSyncTimerRef.current);
    schoolSyncTimerRef.current = window.setTimeout(() => {
      flushPendingSchoolSync();
    }, 1000);
  };

  const handleUpdateIdentity = (nextIdentity: SchoolIdentity) => {
    if (!activeSchool) return;
    const updatedSchool: SchoolData = { ...activeSchool, identity: nextIdentity };
    setPortalState((prev) => ({
      schools: prev.schools.map((s) => (s.id === activeSchool.id ? updatedSchool : s)),
    }));
    scheduleSchoolCloudSync(updatedSchool);
  };

  const handleUpdateRaporScore = (index: number, nextScore: number) => {
    if (!activeSchool) return;
    const clamped = clampScore(nextScore);
    const nextScores = activeSchool.raporScores.map((item, idx) =>
      idx === index ? { ...item, skor: clamped } : item
    );
    const updatedSchool: SchoolData = { ...activeSchool, raporScores: nextScores };

    setPortalState((prev) => ({
      schools: prev.schools.map((s) => (s.id === activeSchool.id ? updatedSchool : s)),
    }));
    showToast('Skor Rapor Pendidikan diperbarui.');
    scheduleSchoolCloudSync(updatedSchool);
  };

  const handleUploadRaporReport = (report: UploadedRaporReport) => {
    if (!activeSchool) return;
    const { nextScores, matchedCount } = extractPriorityScoresFromUploadedRapor(
      report,
      activeSchool.raporScores
    );
    const updatedSchool: SchoolData = {
      ...activeSchool,
      raporScores: nextScores,
      uploadedRapor: report,
    };

    setPortalState((prev) => ({
      schools: prev.schools.map((s) => (s.id === activeSchool.id ? updatedSchool : s)),
    }));
    showToast(
      `Rapor "${report.fileName}" berhasil dibaca (${report.entries.length} indikator, ${matchedCount}/6 prioritas terisi otomatis)!`
    );

    if (firebaseUser) {
      setCloudSyncing(true);
      void Promise.all([
        updateSharedSchoolMetadata(updatedSchool),
        upsertSharedSchoolRaporUpload(activeSchool.id, report),
      ])
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('File terbaca lokal, tetapi gagal menyinkronkan ke Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleClearUploadedRapor = () => {
    if (!activeSchool) return;
    const updatedSchool: SchoolData = {
      ...activeSchool,
      uploadedRapor: null,
    };
    setPortalState((prev) => ({
      schools: prev.schools.map((s) => (s.id === activeSchool.id ? updatedSchool : s)),
    }));
    showToast('Lampiran file Rapor Pendidikan dihapus. Skor prioritas tetap tersimpan.', 'info');

    if (firebaseUser) {
      setCloudSyncing(true);
      void deleteSharedSchoolRaporUpload(activeSchool.id)
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('Gagal menghapus lampiran Rapor di Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleSaveRkt = (payload: Omit<RktItem, 'id'>, editId: string | null) => {
    if (!activeSchool) return;
    const isNew = !editId;
    const nextItem: RktItem = {
      ...payload,
      id: editId || `rkt-${Date.now()}`,
    };

    setPortalState((prev) => ({
      schools: prev.schools.map((s) => {
        if (s.id !== activeSchool.id) return s;
        return {
          ...s,
          rktList: isNew
            ? [...s.rktList, nextItem]
            : s.rktList.map((r) => (r.id === editId ? nextItem : r)),
        };
      }),
    }));

    setRktModalState({ isOpen: false, editingItem: null, prefillIndikator: '' });
    showToast(isNew ? 'Kegiatan RKT berhasil ditambahkan.' : 'Kegiatan RKT berhasil diperbarui.');

    if (firebaseUser) {
      setCloudSyncing(true);
      void upsertSharedRkt(activeSchool.id, nextItem, isNew)
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('Gagal menyimpan RKT ke Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleDeleteRkt = (rktId: string) => {
    if (!activeSchool) return;
    setPortalState((prev) => ({
      schools: prev.schools.map((s) =>
        s.id === activeSchool.id ? { ...s, rktList: s.rktList.filter((r) => r.id !== rktId) } : s
      ),
    }));
    showToast('Baris RKT telah dihapus.');

    if (firebaseUser) {
      setCloudSyncing(true);
      void deleteSharedRkt(activeSchool.id, rktId)
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('Gagal menghapus RKT di Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleSaveArkas = (
    entries: Array<Omit<ArkasItem, 'id'>>,
    editId: string | null
  ) => {
    if (!activeSchool || entries.length === 0) return;

    const draftTotal = entries.reduce(
      (sum, entry) => sum + calculateArkasSubtotal(entry.jumlah, entry.hargaSatuan),
      0
    );
    const paguCheck = evaluateArkasDraftAgainstPagu(
      activeSchool.identity.paguBos,
      activeSchool.arkasList,
      draftTotal,
      editId
    );
    if (paguCheck.exceedsPagu) {
      showToast(
        `Gagal menyimpan! Total ARKAS melebihi Pagu BOS Dinas sebesar ${formatRupiah(paguCheck.exceedsBy)}.`,
        'error'
      );
      return;
    }

    const now = Date.now();
    const batchForCloud: Array<{ item: ArkasItem; isNew: boolean }> = [];

    let updatedFirstItem: ArkasItem | null = null;
    const createdItems: ArkasItem[] = [];

    if (editId) {
      updatedFirstItem = { ...entries[0], id: editId };
      batchForCloud.push({ item: updatedFirstItem, isNew: false });
      for (let i = 1; i < entries.length; i++) {
        const extra: ArkasItem = { ...entries[i], id: `arkas-${now}-${i}` };
        createdItems.push(extra);
        batchForCloud.push({ item: extra, isNew: true });
      }
    } else {
      for (let i = 0; i < entries.length; i++) {
        const nextItem: ArkasItem = {
          ...entries[i],
          id: entries.length === 1 ? `arkas-${now}` : `arkas-${now}-${i}`,
        };
        createdItems.push(nextItem);
        batchForCloud.push({ item: nextItem, isNew: true });
      }
    }

    setPortalState((prev) => ({
      schools: prev.schools.map((s) => {
        if (s.id !== activeSchool.id) return s;
        const baseList = updatedFirstItem
          ? s.arkasList.map((a) => (a.id === editId ? updatedFirstItem! : a))
          : s.arkasList;
        return {
          ...s,
          arkasList: [...baseList, ...createdItems],
        };
      }),
    }));

    setArkasModalState({ isOpen: false, editingItem: null, prefillBenahi: '' });
    if (editId) {
      showToast(
        createdItems.length > 0
          ? `Item ARKAS diperbarui & ${createdItems.length} bulan tambahan dimasukkan ke anggaran.`
          : 'Item belanja ARKAS berhasil diperbarui.'
      );
    } else {
      showToast(
        createdItems.length > 1
          ? `${createdItems.length} bulan anggaran ARKAS berhasil dimasukkan.`
          : 'Item belanja ARKAS berhasil dimasukkan ke anggaran.'
      );
    }

    if (firebaseUser) {
      setCloudSyncing(true);
      const syncPromise =
        batchForCloud.length === 1
          ? upsertSharedArkas(activeSchool.id, batchForCloud[0].item, batchForCloud[0].isNew)
          : upsertSharedArkasBatch(activeSchool.id, batchForCloud);
      void syncPromise
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('Gagal menyimpan ARKAS ke Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleDeleteArkas = (arkasId: string) => {
    if (!activeSchool) return;
    setPortalState((prev) => ({
      schools: prev.schools.map((s) =>
        s.id === activeSchool.id
          ? { ...s, arkasList: s.arkasList.filter((a) => a.id !== arkasId) }
          : s
      ),
    }));
    showToast('Item ARKAS telah dihapus.');

    if (firebaseUser) {
      setCloudSyncing(true);
      void deleteSharedArkas(activeSchool.id, arkasId)
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('Gagal menghapus ARKAS di Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleResetSample = () => {
    if (!activeSchool) return;
    const sample = createDefaultState().schools[0];
    const oldRkt = activeSchool.rktList;
    const oldArkas = activeSchool.arkasList;
    const newRkt = sample.rktList.map((r, i) => ({ ...r, id: `rkt-sample-${Date.now()}-${i}` }));
    const newArkas = sample.arkasList.map((a, i) => ({
      ...a,
      id: `arkas-sample-${Date.now()}-${i}`,
    }));

    setPortalState((prev) => ({
      schools: prev.schools.map((s) =>
        s.id === activeSchool.id ? { ...s, rktList: newRkt, arkasList: newArkas } : s
      ),
    }));
    showToast('Contoh data RKT & ARKAS berhasil dimuat ulang.', 'info');

    if (firebaseUser) {
      setCloudSyncing(true);
      void replaceSharedSchoolSample(activeSchool.id, oldRkt, oldArkas, newRkt, newArkas)
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('Gagal menyinkronkan contoh data ke Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleSaveSchoolAccount = (
    payload: {
      namaSekolah: string;
      npsn: string;
      username: string;
      password: string;
      paguBos: number;
      logoUrl: string;
    },
    editId: string | null
  ) => {
    const duplicate = portalState.schools.find(
      (s) => s.username.toLowerCase() === payload.username.toLowerCase() && s.id !== editId
    );
    if (duplicate) {
      showToast('Username sudah digunakan sekolah lain!', 'error');
      return;
    }

    const cleanPagu = sanitizePaguBos(payload.paguBos);
    const cleanLogo = sanitizeLogoUrl(payload.logoUrl);

    if (editId) {
      const target = portalState.schools.find((s) => s.id === editId);
      if (!target) return;
      const previousCredentials = { username: target.username, password: target.password };
      const updated: SchoolData = {
        ...target,
        username: payload.username,
        password: payload.password,
        identity: {
          ...target.identity,
          namaSekolah: payload.namaSekolah,
          npsn: payload.npsn,
          paguBos: cleanPagu,
          logoUrl: cleanLogo,
        },
      };
      setPortalState((prev) => ({
        schools: prev.schools.map((s) => (s.id === editId ? updated : s)),
      }));
      setSchoolAccModalState({ isOpen: false, editingSchool: null });

      if (isCloudAdmin) {
        setCloudSyncing(true);
        void upsertSharedSchoolAccountAsAdmin(updated, false, previousCredentials)
          .then(() => {
            setLocalUnsyncedChanges(false);
            showToast('Akun sekolah diperbarui di Cloud & langsung aktif di semua perangkat!');
          })
          .catch(() => {
            setLocalUnsyncedChanges(true);
            showToast('Gagal memperbarui akun sekolah di Cloud.', 'error');
          })
          .finally(() => setCloudSyncing(false));
      } else {
        setLocalUnsyncedChanges(true);
        showToast(
          'Tersimpan lokal. Hubungkan Google Admin agar akun bisa dibuka dari perangkat lain!',
          'info'
        );
      }
    } else {
      const newSchool: SchoolData = {
        id: `sch-${Date.now()}`,
        username: payload.username,
        password: payload.password,
        identity: {
          namaSekolah: payload.namaSekolah,
          npsn: payload.npsn,
          tahun: '2026',
          kabKota: 'Kota Bogor',
          sumberDana: 'BOSP Reguler',
          tanggal: '20 Januari 2026',
          kepsek: 'Nama Kepala Sekolah',
          nipKepsek: '-',
          bendahara: 'Nama Bendahara BOS',
          paguBos: cleanPagu,
          logoUrl: cleanLogo,
        },
        raporScores: createDefaultRaporScores(),
        rktList: [],
        arkasList: [],
      };
      setPortalState((prev) => ({
        schools: [...prev.schools, newSchool],
      }));
      setSchoolAccModalState({ isOpen: false, editingSchool: null });

      if (isCloudAdmin) {
        setCloudSyncing(true);
        void upsertSharedSchoolAccountAsAdmin(newSchool, true)
          .then(() => {
            setLocalUnsyncedChanges(false);
            showToast('Akun sekolah disimpan ke Cloud & siap dipakai login di perangkat lain!');
          })
          .catch(() => {
            setLocalUnsyncedChanges(true);
            showToast('Gagal menyimpan akun sekolah baru ke Cloud.', 'error');
          })
          .finally(() => setCloudSyncing(false));
      } else {
        setLocalUnsyncedChanges(true);
        showToast(
          'Akun dibuat secara lokal. Klik "Hubungkan Google Admin" agar bisa dibuka di perangkat lain!',
          'info'
        );
      }
    }
  };

  const handleDeleteSchoolAccount = (schoolId: string) => {
    if (portalState.schools.length <= 1) {
      showToast('Minimal harus tersisa 1 akun sekolah.', 'error');
      return;
    }
    const target = portalState.schools.find((s) => s.id === schoolId);
    setPortalState((prev) => ({
      schools: prev.schools.filter((s) => s.id !== schoolId),
    }));
    showToast('Akun sekolah dihapus.');

    if (isCloudAdmin && target) {
      setCloudSyncing(true);
      void deleteSharedSchoolAsAdmin(target)
        .then(() => setLocalUnsyncedChanges(false))
        .catch(() => {
          setLocalUnsyncedChanges(true);
          showToast('Gagal menghapus akun sekolah di Cloud.', 'error');
        })
        .finally(() => setCloudSyncing(false));
    } else {
      setLocalUnsyncedChanges(true);
    }
  };

  const handleCopySchoolAccess = async (school: SchoolData) => {
    const shareText = buildShareAccessText(school, window.location.origin);
    const copied = await copyTextToClipboard(shareText);
    if (copied) {
      showToast(
        isCloudAdmin
          ? `Info login ${school.identity.namaSekolah} berhasil disalin! Siap dibagikan.`
          : `Info login disalin. Pastikan Google Admin terhubung agar bisa dibuka di perangkat lain!`,
        isCloudAdmin ? 'success' : 'info'
      );
    } else {
      showToast('Gagal menyalin otomatis. Silakan salin manual dari menu Edit Akun.', 'error');
    }
  };

  const handleExportCurrentExcel = () => {
    if (!activeSchool) return;
    exportCurrentSchoolExcel(activeSchool);
    showToast('File Excel Multi-Tab (Panduan, Rapor, RKT, ARKAS) berhasil diunduh!');
  };

  const handleExportAllExcel = () => {
    exportAllSchoolsExcel(portalState.schools);
    showToast('File Rekap Multi-Sekolah berhasil diunduh!');
  };

  const handleExportBackup = () => {
    exportBackupJson(portalState);
    showToast('File cadangan database (.json) berhasil diunduh.');
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(String(e.target?.result ?? ''));
        const sanitized = validateAndSanitizeBackup(parsed);
        if (sanitized) {
          const prev = portalState;
          setPortalState(sanitized);
          showToast('Database berhasil dipulihkan dari file cadangan!');
          if (isCloudAdmin) {
            setCloudSyncing(true);
            void restoreSharedPortalAsAdmin(prev, sanitized)
              .then(() => setLocalUnsyncedChanges(false))
              .catch(() => {
                setLocalUnsyncedChanges(true);
                showToast('Gagal menyinkronkan pemulihan database ke Cloud.', 'error');
              })
              .finally(() => setCloudSyncing(false));
          } else {
            setLocalUnsyncedChanges(true);
          }
        } else {
          showToast('Format file cadangan tidak valid.', 'error');
        }
      } catch {
        showToast('Gagal membaca file cadangan JSON.', 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="relative min-h-screen">
      {/* Ornamen Cahaya Latar (Glass Backdrop) */}
      <div className="bg-orb w-96 h-96 bg-blue-300/50 -top-20 -left-20" aria-hidden="true" />
      <div
        className="bg-orb w-[30rem] h-[30rem] bg-indigo-300/40 top-1/3 -right-24"
        aria-hidden="true"
      />
      <div className="bg-orb w-96 h-96 bg-emerald-300/40 bottom-0 left-1/4" aria-hidden="true" />

      {session.role === null && (
        <LoginView
          schools={portalState.schools}
          portalLogoUrl={portalLogoUrl}
          onLogin={handleLogin}
          onSchoolLoginWithGoogle={handleSchoolLoginWithGoogle}
          anonymousAuthDisabled={anonymousAuthDisabled}
          firebaseUser={firebaseUser}
          cloudSyncing={cloudSyncing}
          myRegistration={myRegistration}
          registrationLoading={registrationLoading}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onSubmitRegistration={handleSubmitRegistration}
          onRefreshMyRegistration={handleRefreshMyRegistration}
          onEnterApprovedSchool={handleEnterApprovedSchool}
          onCancelMyRegistration={handleCancelMyRegistration}
        />
      )}

      {session.role === 'admin' && (
        <AdminDashboard
          schools={portalState.schools}
          registrationRequests={registrationRequests}
          requestsLoading={registrationLoading}
          portalLogoUrl={portalLogoUrl}
          onUpdatePortalLogo={handleUpdatePortalLogo}
          firebaseUser={firebaseUser}
          isCloudAdmin={isCloudAdmin}
          cloudSyncing={cloudSyncing}
          onGoogleSignIn={handleGoogleSignIn}
          onForceCloudSync={handleForceCloudSync}
          onRefreshRequests={handleRefreshRequestsAsAdmin}
          onOpenApproveRequest={(req) => setRequestModalState({ mode: 'approve', request: req })}
          onOpenRejectRequest={(req) => setRequestModalState({ mode: 'reject', request: req })}
          onDeleteRequest={handleDeleteRegistrationRequestAsAdmin}
          onExportAllExcel={handleExportAllExcel}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onLogout={handleLogout}
          onOpenAddSchool={() => setSchoolAccModalState({ isOpen: true, editingSchool: null })}
          onOpenEditSchool={(sch) => setSchoolAccModalState({ isOpen: true, editingSchool: sch })}
          onCopySchoolAccess={handleCopySchoolAccess}
          onDeleteSchool={handleDeleteSchoolAccount}
          onInspectSchool={(schoolId) =>
            setSession({ role: 'school', schoolId, inspectingFromAdmin: true })
          }
        />
      )}

      {session.role === 'school' && activeSchool && (
        <SchoolWorkspace
          school={activeSchool}
          portalLogoUrl={portalLogoUrl}
          inspectingFromAdmin={session.inspectingFromAdmin}
          firebaseUser={firebaseUser}
          cloudSyncing={cloudSyncing}
          onForceCloudSync={handleForceCloudSync}
          onFlushPendingSaves={flushPendingSchoolSync}
          onReturnToAdmin={() => {
            flushPendingSchoolSync();
            setSession({ role: 'admin', schoolId: null, inspectingFromAdmin: false });
          }}
          onLogout={handleLogout}
          onUpdateIdentity={handleUpdateIdentity}
          onUpdateRaporScore={handleUpdateRaporScore}
          onUploadRaporReport={handleUploadRaporReport}
          onClearUploadedRapor={handleClearUploadedRapor}
          onOpenRktModal={(editingItem, prefillIndikator = '') =>
            setRktModalState({ isOpen: true, editingItem, prefillIndikator })
          }
          onDeleteRktItem={handleDeleteRkt}
          onOpenArkasModal={(editingItem, prefillBenahi = '') =>
            setArkasModalState({ isOpen: true, editingItem, prefillBenahi })
          }
          onDeleteArkasItem={handleDeleteArkas}
          onResetSample={handleResetSample}
          onExportExcel={handleExportCurrentExcel}
          onNotify={showToast}
        />
      )}

      {/* Modals */}
      <RktModal
        isOpen={rktModalState.isOpen}
        editingItem={rktModalState.editingItem}
        prefillIndikator={rktModalState.prefillIndikator}
        onClose={() =>
          setRktModalState({ isOpen: false, editingItem: null, prefillIndikator: '' })
        }
        onSave={handleSaveRkt}
      />

      <ArkasModal
        isOpen={arkasModalState.isOpen}
        editingItem={arkasModalState.editingItem}
        prefillBenahi={arkasModalState.prefillBenahi}
        rktList={activeSchool?.rktList ?? []}
        paguBos={activeSchool?.identity.paguBos ?? 0}
        existingArkasList={activeSchool?.arkasList ?? []}
        onClose={() =>
          setArkasModalState({ isOpen: false, editingItem: null, prefillBenahi: '' })
        }
        onSave={handleSaveArkas}
      />

      <SchoolAccountModal
        isOpen={schoolAccModalState.isOpen}
        editingSchool={schoolAccModalState.editingSchool}
        onClose={() => setSchoolAccModalState({ isOpen: false, editingSchool: null })}
        onSave={handleSaveSchoolAccount}
      />

      <ApproveRequestModal
        mode={requestModalState.mode}
        request={requestModalState.request}
        submitting={registrationLoading}
        onClose={() => setRequestModalState({ mode: null, request: null })}
        onConfirmApprove={handleConfirmApproveRequest}
        onConfirmReject={handleConfirmRejectRequest}
      />

      <ToastContainer toasts={toasts} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PbdPortalApp />
    </ErrorBoundary>
  );
}
