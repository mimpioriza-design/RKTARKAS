import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Hash,
  Layers,
  Lock,
  LogIn,
  RefreshCw,
  School,
  Send,
  ShieldCheck,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { RegistrationRequest, SchoolData } from '../types/pbd';
import {
  BLUEPRINT_LIMITS,
  sanitizeRequestedUsername,
  suggestUsernameFromSchoolName,
} from '../utils/pbdLogic';

type LoginTab = 'school' | 'register' | 'admin';

interface LoginViewProps {
  schools: SchoolData[];
  portalLogoUrl?: string;
  onLogin: (
    role: 'school' | 'admin',
    username: string,
    password: string
  ) => Promise<string | null> | string | null;
  onSchoolLoginWithGoogle: (username: string, password: string) => Promise<string | null>;
  anonymousAuthDisabled: boolean;
  firebaseUser: FirebaseUser | null;
  cloudSyncing: boolean;
  myRegistration: RegistrationRequest | null;
  registrationLoading: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onSubmitRegistration: (payload: {
    namaSekolah: string;
    npsn: string;
    namaOperator: string;
    requestedUsername: string;
  }) => Promise<string | null>;
  onRefreshMyRegistration: () => Promise<void>;
  onEnterApprovedSchool: () => Promise<string | null>;
  onCancelMyRegistration: () => Promise<void>;
}

export const LoginView: React.FC<LoginViewProps> = ({
  schools,
  portalLogoUrl = '',
  onLogin,
  onSchoolLoginWithGoogle,
  anonymousAuthDisabled,
  firebaseUser,
  cloudSyncing,
  myRegistration,
  registrationLoading,
  onGoogleSignIn,
  onGoogleSignOut,
  onSubmitRegistration,
  onRefreshMyRegistration,
  onEnterApprovedSchool,
  onCancelMyRegistration,
}) => {
  const [activeTab, setActiveTab] = useState<LoginTab>('school');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Registration form fields
  const [regNamaSekolah, setRegNamaSekolah] = useState('');
  const [regNpsn, setRegNpsn] = useState('');
  const [regNamaOperator, setRegNamaOperator] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [usernameEditedManually, setUsernameEditedManually] = useState(false);

  // Pre-fill operator name from Google displayName or rejected request
  useEffect(() => {
    if (myRegistration?.status === 'rejected') {
      setRegNamaSekolah(myRegistration.namaSekolah);
      setRegNpsn(myRegistration.npsn);
      setRegNamaOperator(myRegistration.namaOperator);
      setRegUsername(myRegistration.requestedUsername);
      setUsernameEditedManually(true);
    } else if (firebaseUser?.displayName && !regNamaOperator) {
      setRegNamaOperator(firebaseUser.displayName.slice(0, BLUEPRINT_LIMITS.namaOperator));
    }
  }, [firebaseUser, myRegistration, regNamaOperator]);

  const handleSelectTab = (nextTab: LoginTab) => {
    setActiveTab(nextTab);
    setErrorText(null);
  };

  const handleChipClick = (uname: string) => {
    setActiveTab('school');
    setUsername(uname);
    setErrorText(null);
    const pwdEl = document.getElementById('login-password');
    if (pwdEl) pwdEl.focus();
  };

  const handleSchoolNameChange = (val: string) => {
    setRegNamaSekolah(val);
    if (!usernameEditedManually) {
      setRegUsername(val.trim() ? suggestUsernameFromSchoolName(val) : '');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || activeTab === 'register') return;
    setSubmitting(true);
    setErrorText(null);
    try {
      const err = await onLogin(activeTab, username.trim(), password);
      if (err) {
        setErrorText(err);
      } else {
        setErrorText(null);
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFallbackGoogleSchoolLogin = async () => {
    if (submitting || !username.trim() || !password) {
      setErrorText('Masukkan Username dan Password sekolah terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const err = await onSchoolLoginWithGoogle(username.trim(), password);
      if (err) {
        setErrorText(err);
      } else {
        setErrorText(null);
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanUsername =
      sanitizeRequestedUsername(regUsername) || suggestUsernameFromSchoolName(regNamaSekolah);
    if (!regNamaSekolah.trim() || !regNpsn.trim() || !regNamaOperator.trim() || !cleanUsername) {
      setErrorText('Lengkapi semua kolom pendaftaran sekolah terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setErrorText(null);
    try {
      const err = await onSubmitRegistration({
        namaSekolah: regNamaSekolah.trim().slice(0, BLUEPRINT_LIMITS.namaSekolah),
        npsn: regNpsn.trim().slice(0, BLUEPRINT_LIMITS.npsn),
        namaOperator: regNamaOperator.trim().slice(0, BLUEPRINT_LIMITS.namaOperator),
        requestedUsername: cleanUsername,
      });
      if (err) {
        setErrorText(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickEnterApproved = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorText(null);
    try {
      const err = await onEnterApprovedSchool();
      if (err) setErrorText(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-9 relative overflow-hidden">
        <div className="text-center mb-6">
          {portalLogoUrl ? (
            <div className="w-16 h-16 mx-auto rounded-2xl bg-white border border-slate-200/90 flex items-center justify-center shadow-lg shadow-blue-500/15 mb-4 p-1.5 overflow-hidden">
              <img
                src={portalLogoUrl}
                alt="Logo Portal Instansi"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/30 mb-4">
              <Layers className="w-8 h-8" aria-hidden="true" />
            </div>
          )}
          <p className="text-[11px] font-bold tracking-wider uppercase text-blue-700 mb-1.5">
            Sistem Perencanaan Berbasis Data
          </p>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight text-balance">
            Rapor PBD — RKT &amp; ARKAS
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Portal Multi-Satuan Pendidikan &amp; Koordinator
          </p>
        </div>

        {/* Pilihan Jenis Akses: Sekolah, Daftar Baru, atau Admin */}
        <div
          role="tablist"
          aria-label="Pilih Jenis Akses"
          className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-white/55 border border-white/85 mb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'school'}
            onClick={() => handleSelectTab('school')}
            className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'school'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <School className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sekolah</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'register'}
            onClick={() => handleSelectTab('register')}
            className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'register'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Daftar</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'admin'}
            onClick={() => handleSelectTab('admin')}
            className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'admin'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Admin</span>
          </button>
        </div>

        {/* Banner Cepat jika Email Google sudah Disetujui Admin */}
        {activeTab === 'school' && myRegistration?.status === 'approved' && (
          <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50/90 border border-emerald-200/90 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-emerald-900">
                <p className="font-bold">Akses Email Anda Sudah Disetujui!</p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  {myRegistration.namaSekolah} ({myRegistration.email})
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleQuickEnterApproved}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{submitting ? 'Membuka sekolah...' : 'Masuk Langsung ke Sekolah'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* TAB 1 & 3: LOGIN SEKOLAH / ADMIN */}
        {activeTab !== 'register' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none z-10"
                  aria-hidden="true"
                />
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={
                    activeTab === 'school'
                      ? 'Masukkan username sekolah...'
                      : 'Masukkan username admin...'
                  }
                  className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm text-slate-800"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none z-10"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi..."
                  className="glass-input w-full pl-10 pr-11 py-2.5 rounded-xl text-sm text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Tampilkan/Sembunyikan Sandi"
                  title="Tampilkan/Sembunyikan Sandi"
                  className="absolute right-3 top-2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {errorText && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-300/60 text-rose-700 text-xs font-medium space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-relaxed">{errorText}</span>
                </div>
                {activeTab === 'school' && anonymousAuthDisabled && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleFallbackGoogleSchoolLogin()}
                    className="w-full py-2 px-3 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Masuk dengan Google Sekolah (Sementara)</span>
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-65 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{submitting ? 'Memeriksa akses Cloud...' : 'Masuk ke Aplikasi'}</span>
            </button>

            {activeTab === 'school' && (
              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                Cukup masukkan Username &amp; Password dari Admin — data sekolah tersimpan
                otomatis ke Cloud tanpa perlu akun Gmail Admin.
              </p>
            )}
          </form>
        )}

        {/* TAB 2: PENDAFTARAN SEKOLAH BARU (REQUEST AKSES KE ADMIN) */}
        {activeTab === 'register' && (
          <div className="space-y-4">
            {myRegistration?.status === 'approved' ? (
              <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200/90 space-y-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="text-xs text-emerald-950">
                    <p className="font-extrabold text-sm">Pendaftaran Disetujui Admin!</p>
                    <p className="text-emerald-800 mt-1">
                      Sekolah <strong>{myRegistration.namaSekolah}</strong> (NPSN:{' '}
                      <span className="font-mono">{myRegistration.npsn}</span>) sudah aktif.
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-1">
                      Username resmi:{' '}
                      <span className="font-mono font-bold">{myRegistration.approvedUsername}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleQuickEnterApproved}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>
                    {submitting ? 'Membuka Ruang Kerja...' : 'Masuk ke Ruang Kerja Sekolah'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            ) : myRegistration?.status === 'pending' ? (
              <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs text-amber-950 space-y-1">
                    <p className="font-extrabold text-sm">Menunggu Persetujuan Admin</p>
                    <p className="text-amber-800 leading-relaxed">
                      Permintaan akses untuk <strong>{myRegistration.namaSekolah}</strong> (NPSN:{' '}
                      <span className="font-mono">{myRegistration.npsn}</span>) telah terkirim dari
                      email <span className="font-mono font-semibold">{myRegistration.email}</span>.
                    </p>
                    <p className="text-[11px] text-amber-700">
                      Username usulan:{' '}
                      <span className="font-mono font-bold">
                        {myRegistration.requestedUsername}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={registrationLoading}
                    onClick={() => void onRefreshMyRegistration()}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 shrink-0 ${registrationLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Cek Status Persetujuan</span>
                  </button>
                  <button
                    type="button"
                    disabled={registrationLoading}
                    onClick={() => void onCancelMyRegistration()}
                    className="py-2.5 px-3 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold transition cursor-pointer"
                  >
                    Batalkan
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRegistrationSubmit} className="space-y-3.5">
                {myRegistration?.status === 'rejected' && (
                  <div className="p-3 rounded-xl bg-rose-50/90 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                    <div>
                      <p className="font-bold">Permintaan sebelumnya ditolak Admin</p>
                      {myRegistration.adminNote && (
                        <p className="text-[11px] mt-0.5">{myRegistration.adminNote}</p>
                      )}
                      <p className="text-[11px] text-rose-700 mt-1">
                        Perbaiki data di bawah ini untuk mengajukan ulang.
                      </p>
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-blue-50/75 border border-blue-200/70 text-[11px] text-slate-700 leading-relaxed">
                  {firebaseUser ? (
                    <span>
                      Mendaftar menggunakan email Google:{' '}
                      <strong className="font-mono text-blue-800">{firebaseUser.email}</strong>
                    </span>
                  ) : (
                    <span>
                      Isi data sekolah Anda di bawah ini. Saat dikirim, pilih akun Google sekolah
                      Anda untuk mengajukan persetujuan ke Admin.
                    </span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-nama-sekolah"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1"
                  >
                    Nama Satuan Pendidikan
                  </label>
                  <div className="relative">
                    <Building2
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none z-10"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-nama-sekolah"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.namaSekolah}
                      value={regNamaSekolah}
                      onChange={(e) => handleSchoolNameChange(e.target.value)}
                      placeholder="Contoh: SDN 5 Merdeka"
                      className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-npsn"
                      className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1"
                    >
                      NPSN
                    </label>
                    <div className="relative">
                      <Hash
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none z-10"
                        aria-hidden="true"
                      />
                      <input
                        id="reg-npsn"
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.npsn}
                        value={regNpsn}
                        onChange={(e) => setRegNpsn(e.target.value)}
                        placeholder="20234567"
                        className="glass-input w-full pl-10 pr-3 py-2.5 rounded-xl text-sm font-mono text-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-username"
                      className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1"
                    >
                      Username Usulan
                    </label>
                    <div className="relative">
                      <User
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none z-10"
                        aria-hidden="true"
                      />
                      <input
                        id="reg-username"
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.username}
                        value={regUsername}
                        onChange={(e) => {
                          setUsernameEditedManually(true);
                          setRegUsername(sanitizeRequestedUsername(e.target.value));
                        }}
                        placeholder="sdn5merdeka"
                        className="glass-input w-full pl-10 pr-3 py-2.5 rounded-xl text-sm font-mono text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-operator"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1"
                  >
                    Nama Operator / Bendahara
                  </label>
                  <input
                    id="reg-operator"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.namaOperator}
                    value={regNamaOperator}
                    onChange={(e) => setRegNamaOperator(e.target.value)}
                    placeholder="Nama lengkap penanggung jawab"
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-slate-800"
                  />
                </div>

                {errorText && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-500/15 border border-rose-300/60 text-rose-700 text-xs font-medium flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{errorText}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-65 text-white font-bold text-sm shadow-lg shadow-emerald-600/25 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Mengirim permintaan...'
                      : myRegistration?.status === 'rejected'
                        ? 'Kirim Ulang Permintaan'
                        : 'Ajukan Akses Sekolah'}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* Contoh Username Sekolah Terdaftar */}
        {activeTab === 'school' && (
          <div className="mt-6 pt-5 border-t border-white/75">
            <p className="text-[11px] font-semibold text-slate-500 mb-2">
              Contoh Username Sekolah Terdaftar:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {schools.map((sch) => (
                <button
                  key={sch.id}
                  type="button"
                  onClick={() => handleChipClick(sch.username)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white text-[11px] font-mono font-semibold text-blue-700 border border-white transition cursor-pointer"
                >
                  {sch.username}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-2.5 leading-relaxed">
              Sekolah baru? Pilih tab <strong className="text-emerald-700">Daftar</strong> untuk
              mengajukan akun dengan email Google Anda dan tunggu persetujuan Admin.
            </p>
          </div>
        )}

        {/* Sinkronisasi Cloud Firebase (Simpan Permanen Antar Perangkat) */}
        <div className="mt-5 pt-4 border-t border-white/75 flex items-center justify-between gap-2">
          {firebaseUser && !firebaseUser.isAnonymous ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-semibold text-emerald-800 truncate">
                  {cloudSyncing
                    ? 'Menyinkronkan ke Cloud...'
                    : `Cloud Aktif: ${firebaseUser.email || 'Terhubung'}`}
                </span>
              </div>
              <button
                type="button"
                onClick={onGoogleSignOut}
                className="text-[11px] font-bold text-slate-600 hover:text-rose-600 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Putus
              </button>
            </>
          ) : activeTab === 'admin' ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <CloudOff className="w-4 h-4 text-indigo-500 shrink-0" aria-hidden="true" />
                <span className="text-[11px] text-slate-600 truncate">
                  Khusus Admin: hubungkan Google Admin
                </span>
              </div>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-[11px] font-bold text-indigo-700 border border-indigo-200/80 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                Google Admin
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="text-[11px] text-slate-600 truncate">
                  {firebaseUser?.isAnonymous
                    ? 'Sesi Cloud sekolah otomatis aktif'
                    : 'Sinkronisasi Cloud otomatis saat masuk'}
                </span>
              </div>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white text-[11px] font-semibold text-slate-600 border border-slate-200/80 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pakai Google
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
