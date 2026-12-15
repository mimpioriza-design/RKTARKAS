import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightCircle,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Cloud,
  CloudUpload,
  Download,
  FileDown,
  FileSpreadsheet,
  ImagePlus,
  Lightbulb,
  LogOut,
  Package,
  Pencil,
  Plus,
  PlusCircle,
  Printer,
  RotateCcw,
  School,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ArkasItem,
  RktItem,
  SchoolData,
  SchoolIdentity,
  WorkspaceTab,
} from '../types/pbd';
import { compressLogoFileToDataUrl } from '../utils/logoHelper';
import {
  ALL_MONTHS_LABEL,
  BLUEPRINT_LIMITS,
  MONTH_NAMES_ID,
  type PageSizeOption,
  calculateArkasSubtotal,
  calculateDocumentReadiness,
  calculatePaguSummary,
  calculateSchoolBudget,
  formatRupiah,
  getCapaianInfo,
  isRaporIndicatorInRkt,
  matchesArkasMonthFilter,
  paginateItems,
  sanitizeLogoUrl,
  sanitizePaguBos,
} from '../utils/pbdLogic';
import { downloadSchoolPdf } from '../utils/pdfExport';
import {
  type PrintSectionFilter,
  downloadPrintableHtml,
  printSchoolDocument,
} from '../utils/printDocument';
import { TablePagination } from './TablePagination';

interface SchoolWorkspaceProps {
  school: SchoolData;
  portalLogoUrl?: string;
  inspectingFromAdmin: boolean;
  firebaseUser: User | null;
  cloudSyncing: boolean;
  onForceCloudSync: () => void;
  onFlushPendingSaves: () => void;
  onReturnToAdmin: () => void;
  onLogout: () => void;
  onUpdateIdentity: (nextIdentity: SchoolIdentity) => void;
  onUpdateRaporScore: (index: number, nextScore: number) => void;
  onOpenRktModal: (editingItem: RktItem | null, prefillIndikator?: string) => void;
  onDeleteRktItem: (rktId: string) => void;
  onOpenArkasModal: (editingItem: ArkasItem | null, prefillBenahi?: string) => void;
  onDeleteArkasItem: (arkasId: string) => void;
  onResetSample: () => void;
  onExportExcel: () => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const CAPAIAN_STYLES: Record<'emerald' | 'amber' | 'rose', string> = {
  emerald: 'bg-emerald-500/15 text-emerald-800 border border-emerald-300',
  amber: 'bg-amber-500/15 text-amber-800 border border-amber-300',
  rose: 'bg-rose-500/15 text-rose-800 border border-rose-300',
};

export const SchoolWorkspace: React.FC<SchoolWorkspaceProps> = ({
  school,
  portalLogoUrl = '',
  inspectingFromAdmin,
  firebaseUser,
  cloudSyncing,
  onForceCloudSync,
  onFlushPendingSaves,
  onReturnToAdmin,
  onLogout,
  onUpdateIdentity,
  onUpdateRaporScore,
  onOpenRktModal,
  onDeleteRktItem,
  onOpenArkasModal,
  onDeleteArkasItem,
  onResetSample,
  onExportExcel,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('rkt');
  const [identityExpanded, setIdentityExpanded] = useState(true);
  const [logoUploading, setLogoUploading] = useState(false);
  const [rktSearch, setRktSearch] = useState('');
  const [rktFilterBiaya, setRktFilterBiaya] = useState<'ALL' | 'Ya' | 'Tidak'>('ALL');
  const [rktPage, setRktPage] = useState(1);
  const [rktPageSize, setRktPageSize] = useState<PageSizeOption>(10);
  const [arkasSearch, setArkasSearch] = useState('');
  const [arkasFilterBulan, setArkasFilterBulan] = useState('ALL');
  const [arkasPage, setArkasPage] = useState(1);
  const [arkasPageSize, setArkasPageSize] = useState<PageSizeOption>(10);
  const [previewSection, setPreviewSection] = useState<PrintSectionFilter>('all');
  const [exportingPdf, setExportingPdf] = useState(false);

  const { butuhBiayaCount, nonBiayaCount } = useMemo(() => {
    let ya = 0;
    let tidak = 0;
    for (const r of school.rktList) {
      if (r.butuhBiaya === 'Ya') ya++;
      else tidak++;
    }
    return { butuhBiayaCount: ya, nonBiayaCount: tidak };
  }, [school.rktList]);

  const totalBudget = useMemo(() => calculateSchoolBudget(school.arkasList), [school.arkasList]);
  const paguSummary = useMemo(
    () => calculatePaguSummary(school.identity.paguBos, totalBudget),
    [school.identity.paguBos, totalBudget]
  );
  const readiness = useMemo(() => calculateDocumentReadiness(school), [school]);
  const schoolLogoUrl = sanitizeLogoUrl(school.identity.logoUrl);
  const effectiveLogo = schoolLogoUrl || sanitizeLogoUrl(portalLogoUrl);

  const filteredRkt = useMemo(() => {
    const q = rktSearch.toLowerCase().trim();
    return school.rktList.filter((row) => {
      if (rktFilterBiaya !== 'ALL' && row.butuhBiaya !== rktFilterBiaya) return false;
      if (q) {
        const hay = `${row.identifikasi} ${row.akarMasalah} ${row.kegiatanBenahi} ${row.implementasi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [school.rktList, rktSearch, rktFilterBiaya]);

  const rktPagination = useMemo(
    () => paginateItems(filteredRkt, rktPage, rktPageSize),
    [filteredRkt, rktPage, rktPageSize]
  );

  const filteredArkas = useMemo(() => {
    const q = arkasSearch.toLowerCase().trim();
    return school.arkasList.filter((row) => {
      if (!matchesArkasMonthFilter(row.bulan, arkasFilterBulan)) return false;
      if (q) {
        const hay = `${row.kodeArkas} ${row.kegiatanArkas} ${row.uraian} ${row.kegiatanBenahi} ${row.bulan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [school.arkasList, arkasSearch, arkasFilterBulan]);

  const arkasPagination = useMemo(
    () => paginateItems(filteredArkas, arkasPage, arkasPageSize),
    [filteredArkas, arkasPage, arkasPageSize]
  );

  const filteredArkasTotal = useMemo(
    () => calculateSchoolBudget(filteredArkas),
    [filteredArkas]
  );

  const handleIdentityField = (field: keyof SchoolIdentity, value: string) => {
    onUpdateIdentity({
      ...school.identity,
      [field]: value,
    });
  };

  const handlePaguChange = (rawVal: string) => {
    const parsed = sanitizePaguBos(rawVal);
    onUpdateIdentity({
      ...school.identity,
      paguBos: parsed,
    });
  };

  const handleSchoolLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoUploading(true);
    try {
      const dataUrl = await compressLogoFileToDataUrl(file);
      onUpdateIdentity({
        ...school.identity,
        logoUrl: dataUrl,
      });
      onNotify?.('Logo sekolah berhasil dipasang! Muncul di header, pratinjau, dan dokumen PDF.', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Gagal memproses file gambar logo.',
        'error'
      );
    } finally {
      setLogoUploading(false);
    }
  };

  const handleRemoveSchoolLogo = () => {
    onUpdateIdentity({
      ...school.identity,
      logoUrl: '',
    });
    onNotify?.('Logo khusus sekolah dihapus.', 'info');
  };

  const handleTindakLanjutiRapor = (indikatorLabel: string) => {
    setActiveTab('rkt');
    onOpenRktModal(null, indikatorLabel);
  };

  const handleJumpToArkas = (kegiatanBenahi: string) => {
    setActiveTab('arkas');
    onOpenArkasModal(null, kegiatanBenahi);
  };

  const handleExportPdf = (section: PrintSectionFilter = previewSection) => {
    setActiveTab('preview');
    setPreviewSection(section);
    setExportingPdf(true);
    try {
      downloadSchoolPdf(school, section, effectiveLogo);
      onNotify?.('Dokumen PDF resmi berhasil dibuat & diunduh! Siap dicetak.', 'success');
    } catch {
      onNotify?.('Gagal membuat PDF. Coba gunakan tombol File Cetak (.html).', 'error');
    } finally {
      window.setTimeout(() => setExportingPdf(false), 300);
    }
  };

  const handleDirectPrint = (section: PrintSectionFilter = previewSection) => {
    setActiveTab('preview');
    setPreviewSection(section);
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();
    printSchoolDocument(school, section, effectiveLogo);
    if (inIframe) {
      onNotify?.(
        'Dialog printer dipanggil. Jika diblokir oleh pratinjau/iframe, gunakan tombol "Unduh PDF (.pdf)".',
        'info'
      );
    }
  };

  const handleDownloadPrintable = (section: PrintSectionFilter = previewSection) => {
    downloadPrintableHtml(school, section, effectiveLogo);
    onNotify?.('File siap cetak (.html) berhasil diunduh. Buka file lalu klik Cetak.', 'success');
  };

  const tabs: Array<{ id: WorkspaceTab; num: number; label: string }> = [
    { id: 'panduan', num: 1, label: 'Panduan PBD' },
    { id: 'rapor', num: 2, label: 'Laporan Rapor Pendidikan' },
    { id: 'rkt', num: 3, label: 'Lembar Kerja RKT' },
    { id: 'arkas', num: 4, label: 'Lembar Kerja ARKAS' },
    { id: 'preview', num: 5, label: 'Pratinjau Dokumen' },
  ];

  const id = school.identity;

  const renderPreviewHeader = (title: string, subtitle: string) => (
    <div
      className={`border-b-2 border-slate-800 pb-4 mb-5 ${
        effectiveLogo ? 'flex items-center justify-between gap-4' : 'text-center'
      }`}
    >
      {effectiveLogo && (
        <img
          src={effectiveLogo}
          alt={`Logo ${id.namaSekolah || 'Satuan Pendidikan'}`}
          className="w-14 h-14 object-contain shrink-0"
        />
      )}
      <div className={effectiveLogo ? 'flex-1 text-center' : ''}>
        <h2 className="text-base sm:text-lg font-extrabold uppercase tracking-wide">{title}</h2>
        <p className="text-xs font-semibold text-slate-600 mt-0.5">{subtitle}</p>
      </div>
      {effectiveLogo && <div className="w-14 shrink-0 hidden sm:block" aria-hidden="true" />}
    </div>
  );

  return (
    <section className="min-h-screen pb-16">
      {/* Navbar Sekolah */}
      <header className="glass-nav sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-2.5 sm:py-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-3 min-w-[200px] flex-1">
            {effectiveLogo ? (
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 p-1 flex items-center justify-center shadow-sm shrink-0 overflow-hidden">
                <img
                  src={effectiveLogo}
                  alt={`Logo ${id.namaSekolah || 'Sekolah'}`}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 text-white flex items-center justify-center shadow-md shrink-0">
                <School className="w-5 h-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  {id.namaSekolah || 'Satuan Pendidikan'}
                </h1>
                {inspectingFromAdmin && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-800 border border-amber-300 whitespace-nowrap shrink-0">
                    Mode Pantau Admin
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                NPSN: {id.npsn || '-'} · TA {id.tahun || '2026'} · {id.sumberDana || 'BOSP'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
            {inspectingFromAdmin && (
              <button
                type="button"
                onClick={onReturnToAdmin}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Kembali ke Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={onForceCloudSync}
              disabled={cloudSyncing}
              aria-label={firebaseUser ? 'Simpan ulang ke Cloud' : 'Aktifkan Sinkronisasi Cloud'}
              title={
                firebaseUser
                  ? firebaseUser.isAnonymous
                    ? 'Tersimpan otomatis ke Cloud (Sesi Sekolah Otomatis — tanpa Gmail). Klik untuk sinkron ulang.'
                    : `Tersimpan otomatis ke Cloud (${firebaseUser.email || 'Google'}) — klik untuk sinkron ulang`
                  : 'Klik untuk menyinkronkan data ke Cloud antar perangkat'
              }
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                firebaseUser
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 border-emerald-300/80'
                  : 'bg-white/85 hover:bg-white text-indigo-700 border-indigo-200/80'
              }`}
            >
              {firebaseUser ? (
                <Cloud className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <CloudUpload className="w-4 h-4 shrink-0 text-indigo-600" aria-hidden="true" />
              )}
              <span className="hidden md:inline">
                {cloudSyncing
                  ? 'Menyimpan...'
                  : firebaseUser
                    ? 'Tersimpan Cloud'
                    : 'Simpan Cloud'}
              </span>
            </button>
            <button
              type="button"
              onClick={onExportExcel}
              aria-label="Unduh Excel (.xlsx)"
              title="Unduh Excel (.xlsx)"
              className="px-3 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Unduh Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf(previewSection)}
              disabled={exportingPdf}
              aria-label="Cetak / PDF"
              title="Unduh Dokumen PDF Resmi (Siap Cetak)"
              className="px-3 sm:px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {exportingPdf ? 'Membuat PDF...' : 'Cetak / PDF'}
              </span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar"
              title="Keluar"
              className="px-3 py-2 rounded-xl bg-white/80 hover:bg-rose-50 text-rose-600 border border-white text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Baris 1: 4 Kartu Indikator Eksekutif Sekolah */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Kegiatan RKT
              </span>
              <span className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center">
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {school.rktList.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {butuhBiayaCount} Butuh Biaya · {nonBiayaCount} Non-Biaya
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Item Belanja ARKAS
              </span>
              <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center">
                <Package className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {school.arkasList.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Terkodekan sesuai referensi BOS</p>
          </div>

          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Anggaran ARKAS vs Pagu BOS
              </span>
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  paguSummary.status === 'melebihi'
                    ? 'bg-rose-500/15 text-rose-600'
                    : 'bg-emerald-500/15 text-emerald-600'
                }`}
              >
                <Banknote className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              className={`text-xl font-extrabold font-mono ${
                paguSummary.status === 'melebihi' ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {formatRupiah(totalBudget)}
            </p>
            {paguSummary.paguBos > 0 ? (
              <div className="mt-1.5 space-y-1">
                <div className="flex items-center justify-between text-[11px] gap-2">
                  <span className="text-slate-500 truncate">
                    Pagu: <strong className="font-mono text-slate-700">{formatRupiah(paguSummary.paguBos)}</strong>
                  </span>
                  <span
                    className={`font-mono font-bold whitespace-nowrap ${
                      paguSummary.status === 'melebihi'
                        ? 'text-rose-700'
                        : paguSummary.status === 'hampir_habis'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {paguSummary.persenSerapan}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-white/80 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      paguSummary.status === 'melebihi'
                        ? 'bg-rose-500'
                        : paguSummary.status === 'hampir_habis'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, paguSummary.persenSerapan)}%` }}
                  />
                </div>
                <p
                  className={`text-[10px] font-bold font-mono ${
                    paguSummary.sisaPagu < 0 ? 'text-rose-700' : 'text-slate-600'
                  }`}
                >
                  {paguSummary.sisaPagu < 0
                    ? `Melebihi: ${formatRupiah(paguSummary.kelebihanPagu)}`
                    : `Sisa Pagu: ${formatRupiah(paguSummary.sisaPagu)}`}
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 mt-1">
                Pagu BOS Dinas belum diatur
              </p>
            )}
          </div>

          <div className="glass-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Kesiapan Dokumen
              </span>
              <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {readiness.score}%
              </p>
              <span
                className={`text-[11px] font-bold ${
                  readiness.isComplete ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {readiness.label}
              </span>
            </div>
            <div className="w-full h-1.5 bg-white/70 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-300"
                style={{ width: `${readiness.score}%` }}
              />
            </div>
          </div>
        </div>

        {/* Baris 2: Identitas Satuan Pendidikan (Collapsible) */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 no-print">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-600/15 text-blue-700 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Identitas Satuan Pendidikan, Logo &amp; Pagu BOS Dinas
                </h2>
                <p className="text-[11px] text-slate-500">
                  Otomatis tersimpan, menjadi patokan anggaran ARKAS, serta tampil di kop surat PDF &amp; Excel
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIdentityExpanded((v) => !v)}
              aria-expanded={identityExpanded}
              className="px-3 py-1.5 rounded-xl bg-white/75 hover:bg-white text-xs font-bold text-slate-700 border border-white flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
            >
              <span>{identityExpanded ? 'Sembunyikan' : 'Tampilkan'}</span>
              {identityExpanded ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {identityExpanded && (
            <div className="mt-4 pt-4 border-t border-white/70 space-y-4">
              {/* Pengaturan Logo Sekolah / Kop Surat */}
              <div className="p-3.5 rounded-2xl bg-white/65 border border-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                    {effectiveLogo ? (
                      <img
                        src={effectiveLogo}
                        alt="Pratinjau logo sekolah"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <ImagePlus className="w-5 h-5 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">
                      Setting Logo Sekolah / Kop Surat
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {schoolLogoUrl
                        ? 'Logo khusus sekolah aktif di header, pratinjau dokumen, dan PDF resmi.'
                        : effectiveLogo
                          ? 'Menggunakan Logo Portal Dinas. Unggah logo sekolah jika ingin memakai logo tersendiri.'
                          : 'Unggah logo sekolah atau Dinas Pendidikan (PNG/JPG/WebP) untuk kop dokumen resmi.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label
                    htmlFor="id-logo-input"
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {logoUploading
                        ? 'Memproses...'
                        : schoolLogoUrl
                          ? 'Ganti Logo Sekolah'
                          : 'Unggah Logo'}
                    </span>
                    <input
                      id="id-logo-input"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleSchoolLogoFileChange}
                      className="sr-only"
                    />
                  </label>
                  {schoolLogoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveSchoolLogo}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Hapus Logo</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="id-nama-sekolah"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Nama Satuan Pendidikan
                </label>
                <input
                  id="id-nama-sekolah"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.namaSekolah}
                  value={id.namaSekolah}
                  onChange={(e) => handleIdentityField('namaSekolah', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-bold"
                />
              </div>
              <div>
                <label
                  htmlFor="id-npsn"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  NPSN
                </label>
                <input
                  id="id-npsn"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.npsn}
                  value={id.npsn}
                  onChange={(e) => handleIdentityField('npsn', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="id-tahun"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Tahun Anggaran
                </label>
                <input
                  id="id-tahun"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.tahun}
                  value={id.tahun}
                  onChange={(e) => handleIdentityField('tahun', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="id-kabkota"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Kabupaten / Kota
                </label>
                <input
                  id="id-kabkota"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.kabKota}
                  value={id.kabKota}
                  onChange={(e) => handleIdentityField('kabKota', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="id-sumber-dana"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Sumber Dana
                </label>
                <input
                  id="id-sumber-dana"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.sumberDana}
                  value={id.sumberDana}
                  onChange={(e) => handleIdentityField('sumberDana', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="id-tanggal"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Tanggal Penetapan Dokumen
                </label>
                <input
                  id="id-tanggal"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.tanggal}
                  value={id.tanggal}
                  onChange={(e) => handleIdentityField('tanggal', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="id-kepsek"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Nama Kepala Sekolah
                </label>
                <input
                  id="id-kepsek"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.kepsek}
                  value={id.kepsek}
                  onChange={(e) => handleIdentityField('kepsek', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label
                  htmlFor="id-nip-kepsek"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  NIP Kepala Sekolah
                </label>
                <input
                  id="id-nip-kepsek"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.nipKepsek}
                  value={id.nipKepsek}
                  onChange={(e) => handleIdentityField('nipKepsek', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="id-bendahara"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Nama Bendahara BOSP
                </label>
                <input
                  id="id-bendahara"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.bendahara}
                  value={id.bendahara}
                  onChange={(e) => handleIdentityField('bendahara', e.target.value)}
                  onBlur={onFlushPendingSaves}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor="id-pagu-bos"
                  className="flex items-center gap-1.5 text-[11px] font-extrabold text-blue-800 mb-1"
                >
                  <Wallet className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>Pagu Anggaran BOS dari Dinas (Patokan Maksimal ARKAS)</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 z-10 text-xs font-extrabold text-slate-600 pointer-events-none">
                      Rp
                    </span>
                    <input
                      id="id-pagu-bos"
                      type="number"
                      min={0}
                      max={BLUEPRINT_LIMITS.paguBosMax}
                      step={100000}
                      value={id.paguBos || ''}
                      placeholder="Contoh: 15000000"
                      onChange={(e) => handlePaguChange(e.target.value)}
                      onBlur={onFlushPendingSaves}
                      className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs font-mono font-extrabold text-slate-900"
                    />
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {paguSummary.paguBos > 0 ? (
                      <>
                        Patokan aktif:{' '}
                        <strong className="font-mono text-blue-800">
                          {formatRupiah(paguSummary.paguBos)}
                        </strong>{' '}
                        · Terpakai:{' '}
                        <strong className="font-mono text-slate-900">
                          {formatRupiah(totalBudget)}
                        </strong>{' '}
                        ·{' '}
                        <strong
                          className={`font-mono ${
                            paguSummary.sisaPagu < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {paguSummary.sisaPagu < 0
                            ? `Lebih ${formatRupiah(paguSummary.kelebihanPagu)}`
                            : `Sisa ${formatRupiah(paguSummary.sisaPagu)}`}
                        </strong>
                      </>
                    ) : (
                      'Masukkan nominal Pagu BOS dari Dinas untuk mengaktifkan korelasi batas anggaran saat input ARKAS.'
                    )}
                  </p>
                </div>
              </div>
              </div>
            </div>
          )}
        </div>

        {/* Baris 3: Navigasi Langkah Kerja (5 Tab Sesuai Struktur Rapor PBD Excel) */}
        <div className="glass-panel rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2 no-print">
          <div role="tablist" aria-label="Tahapan PBD" className="flex flex-wrap items-center gap-1.5">
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:bg-white/60'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[10px] flex items-center justify-center shrink-0 ${
                      active ? 'bg-blue-600 text-white' : 'bg-slate-300 text-slate-700'
                    }`}
                  >
                    {t.num}
                  </span>
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onResetSample}
            className="px-3 py-2 rounded-xl bg-white/60 hover:bg-white text-[11px] font-semibold text-slate-600 border border-white transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Muat Contoh Data</span>
          </button>
        </div>

        {/* ===================================================== */}
        {/* PANEL 1: PANDUAN PERENCANAAN BERBASIS DATA (PBD)      */}
        {/* ===================================================== */}
        {activeTab === 'panduan' && (
          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 no-print">
            <div className="border-b border-slate-200/70 pb-4">
              <p className="text-[11px] font-bold text-blue-700">
                Referensi Resmi PBD Kemendikdasmen
              </p>
              <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                Panduan Penyusunan RKT &amp; ARKAS Berbasis Rapor Pendidikan
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Ikuti 4 tahapan berurutan berikut agar perencanaan sekolah selaras antara hasil
                Rapor Pendidikan, RKT, dan RKAS/ARKAS.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-extrabold text-sm flex items-center justify-center">
                  1
                </div>
                <h4 className="text-sm font-extrabold text-slate-900">Identifikasi Rapor</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Buka tab <strong>Laporan Rapor Pendidikan</strong>, periksa skor 6 indikator
                  prioritas (Literasi, Numerasi, Karakter, Kualitas Pembelajaran, Iklim Keamanan,
                  Iklim Kebinekaan). Fokus pada indikator berwarna merah/kuning.
                </p>
              </div>
              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-extrabold text-sm flex items-center justify-center">
                  2
                </div>
                <h4 className="text-sm font-extrabold text-slate-900">Refleksi Akar Masalah</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Temukan akar penyebab rendahnya indikator tersebut. Gunakan{' '}
                  <strong>Asisten Breakdown Otomatis</strong> saat menambah RKT agar akar masalah
                  langsung terpetakan.
                </p>
              </div>
              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-purple-600 text-white font-extrabold text-sm flex items-center justify-center">
                  3
                </div>
                <h4 className="text-sm font-extrabold text-slate-900">Benahi di RKT</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tentukan <strong>Kegiatan Benahi</strong> dan{' '}
                  <strong>Penjelasan Implementasi</strong>. Tandai apakah kegiatan tersebut
                  membutuhkan biaya anggaran (Ya) atau dapat dilakukan secara mandiri/kombel
                  (Tidak).
                </p>
              </div>
              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold text-sm flex items-center justify-center">
                  4
                </div>
                <h4 className="text-sm font-extrabold text-slate-900">Rinci di ARKAS</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Klik tombol <strong>+ ARKAS</strong> pada baris RKT yang membutuhkan biaya. Pilih
                  kode rekening BOS referensi otomatis, isi volume barang/jasa, lalu unduh file
                  Excel (.xlsx).
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-300/60 flex items-start gap-3">
              <Lightbulb className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-slate-700 space-y-1">
                <p className="font-bold text-slate-900">
                  Tips Praktis untuk Kepala Sekolah &amp; Bendahara:
                </p>
                <p>
                  Tidak perlu mengetik manual dari nol! Saat menekan <strong>+ Tambah RKT</strong>,
                  cukup pilih <strong>Indikator Rapor Pendidikan</strong> di bagian atas form—sistem
                  akan menyediakan pilihan <strong>Akar Masalah</strong>,{' '}
                  <strong>Kegiatan Benahi</strong>, hingga <strong>Penjelasan Implementasi</strong>{' '}
                  yang siap pakai dan masih bisa Anda sesuaikan dengan kondisi sekolah.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* PANEL 2: LAPORAN RAPOR PENDIDIKAN (6 INDIKATOR)       */}
        {/* ===================================================== */}
        {activeTab === 'rapor' && (
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 no-print">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  2. Laporan Rapor Pendidikan (Indikator Prioritas PBD)
                </h3>
                <p className="text-xs text-slate-500">
                  Ubah skor capaian sekolah Anda, lalu klik <strong>Tindak Lanjuti ke RKT</strong>{' '}
                  pada indikator yang perlu dibenahi.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600">
                6 Indikator Prioritas Dikdasmen
              </span>
            </div>

            <div className="glass-table-wrap rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-white/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    <th className="py-3.5 px-3 text-center w-16 border-r border-slate-200/60">
                      Kode
                    </th>
                    <th className="py-3.5 px-4 border-r border-slate-200/60">
                      Indikator Prioritas Rapor Pendidikan
                    </th>
                    <th className="py-3.5 px-3 text-center w-28 border-r border-slate-200/60">
                      Skor (0-100)
                    </th>
                    <th className="py-3.5 px-3 text-center w-36 border-r border-slate-200/60">
                      Capaian
                    </th>
                    <th className="py-3.5 px-3 text-center w-28 border-r border-slate-200/60">
                      Status RKT
                    </th>
                    <th className="py-3.5 px-3 text-center w-48">Tindak Lanjut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {school.raporScores.map((item, idx) => {
                    const cap = getCapaianInfo(item.skor);
                    const hasRkt = isRaporIndicatorInRkt(
                      item.kode,
                      item.indikator,
                      school.rktList
                    );
                    return (
                      <tr key={item.kode} className="hover:bg-white/75 transition">
                        <td className="py-3 px-3 text-center font-mono font-extrabold text-blue-700 border-r border-slate-200/60">
                          {item.kode}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 border-r border-slate-200/60">
                          {item.indikator}
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-200/60">
                          <input
                            type="number"
                            aria-label={`Skor ${item.indikator}`}
                            min={0}
                            max={100}
                            step={0.5}
                            value={item.skor}
                            onChange={(e) => onUpdateRaporScore(idx, Number(e.target.value))}
                            className="glass-input w-20 px-2 py-1.5 rounded-lg text-center font-mono font-bold text-xs"
                          />
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-200/60">
                          <span
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${CAPAIAN_STYLES[cap.tone]}`}
                          >
                            {cap.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-200/60">
                          {hasRkt ? (
                            <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center justify-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Masuk RKT
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Belum di RKT</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleTindakLanjutiRapor(item.indikator)}
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-sm transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Tindak Lanjuti ke RKT</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* PANEL 3: LEMBAR KERJA RKT                             */}
        {/* ===================================================== */}
        {activeTab === 'rkt' && (
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 no-print">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  1. Lembar Kerja Rencana Kerja Tahunan (RKT)
                </h3>
                <p className="text-xs text-slate-500">
                  Susun Identifikasi masalah dari Rapor Pendidikan, Akar Masalah, dan Kegiatan
                  Benahi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="Cari kegiatan RKT"
                  value={rktSearch}
                  onChange={(e) => {
                    setRktSearch(e.target.value);
                    setRktPage(1);
                  }}
                  placeholder="Cari kegiatan RKT..."
                  className="glass-input px-3 py-2 rounded-xl text-xs w-44 sm:w-52"
                />
                <select
                  aria-label="Filter status biaya RKT"
                  value={rktFilterBiaya}
                  onChange={(e) => {
                    setRktFilterBiaya(e.target.value as 'ALL' | 'Ya' | 'Tidak');
                    setRktPage(1);
                  }}
                  className="glass-input px-3 py-2 rounded-xl text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Status Biaya</option>
                  <option value="Ya">Butuh Biaya (Ya)</option>
                  <option value="Tidak">Non-Biaya (Tidak)</option>
                </select>
                <button
                  type="button"
                  onClick={() => onOpenRktModal(null)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tambah RKT</span>
                </button>
              </div>
            </div>

            <div className="glass-table-wrap rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-white/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    <th className="py-3.5 px-3 text-center w-12 border-r border-slate-200/60">No</th>
                    <th className="py-3.5 px-3 w-48 border-r border-slate-200/60">
                      Identifikasi (Indikator)
                    </th>
                    <th className="py-3.5 px-3 w-48 border-r border-slate-200/60">Akar Masalah</th>
                    <th className="py-3.5 px-3 w-56 border-r border-slate-200/60">
                      Kegiatan Benahi
                    </th>
                    <th className="py-3.5 px-3 border-r border-slate-200/60">
                      Penjelasan Implementasi Kegiatan
                    </th>
                    <th className="py-3.5 px-3 text-center w-28 border-r border-slate-200/60">
                      Butuh Biaya?
                    </th>
                    <th className="py-3.5 px-3 text-center w-44">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {rktPagination.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                        Belum ada kegiatan RKT yang sesuai filter. Klik &ldquo;Tambah RKT&rdquo;
                        untuk menyusun kegiatan.
                      </td>
                    </tr>
                  ) : (
                    rktPagination.items.map((row, idx) => {
                      const rowNumber =
                        (rktPagination.currentPage - 1) * rktPagination.pageSize + idx + 1;
                      const isBiaya = row.butuhBiaya === 'Ya';
                      return (
                        <tr key={row.id} className="hover:bg-white/75 transition align-top">
                          <td className="py-3 px-3 text-center font-bold text-slate-500 border-r border-slate-200/60 tabular-nums">
                            {rowNumber}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-900 border-r border-slate-200/60">
                            {row.identifikasi}
                          </td>
                          <td className="py-3 px-3 text-slate-700 border-r border-slate-200/60">
                            {row.akarMasalah}
                          </td>
                          <td className="py-3 px-3 font-semibold text-blue-900 border-r border-slate-200/60">
                            {row.kegiatanBenahi}
                          </td>
                          <td className="py-3 px-3 text-slate-600 leading-relaxed border-r border-slate-200/60">
                            {row.implementasi}
                          </td>
                          <td className="py-3 px-3 text-center border-r border-slate-200/60">
                            <span
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                                isBiaya
                                  ? 'bg-amber-500/15 text-amber-800 border border-amber-300'
                                  : 'bg-slate-200/80 text-slate-700'
                              }`}
                            >
                              {row.butuhBiaya}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              {isBiaya && (
                                <button
                                  type="button"
                                  onClick={() => handleJumpToArkas(row.kegiatanBenahi)}
                                  title={`Anggarkan ${row.kegiatanBenahi} ke ARKAS`}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <PlusCircle className="w-3 h-3" aria-hidden="true" />
                                  <span>ARKAS</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenRktModal(row)}
                                aria-label={`Edit RKT ${row.identifikasi}`}
                                title="Edit RKT"
                                className="p-1.5 text-blue-600 hover:bg-blue-500/10 rounded-lg cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteRktItem(row.id)}
                                aria-label={`Hapus RKT ${row.identifikasi}`}
                                title="Hapus RKT"
                                className="p-1.5 text-rose-600 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              <TablePagination
                totalItems={rktPagination.totalItems}
                currentPage={rktPagination.currentPage}
                totalPages={rktPagination.totalPages}
                pageSize={rktPageSize}
                startIndex={rktPagination.startIndex}
                endIndex={rktPagination.endIndex}
                onPageChange={setRktPage}
                onPageSizeChange={(size) => {
                  setRktPageSize(size);
                  setRktPage(1);
                }}
                itemLabel="kegiatan RKT"
              />
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* PANEL 4: LEMBAR KERJA ARKAS                           */}
        {/* ===================================================== */}
        {activeTab === 'arkas' && (
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 no-print">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  2. Lembar Kerja Rencana Kegiatan &amp; Anggaran Sekolah (ARKAS)
                </h3>
                <p className="text-xs text-slate-500">
                  Pilih Kegiatan Benahi, kode rekening BOS terisi otomatis berdasarkan katalog
                  referensi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="Cari kode atau uraian ARKAS"
                  value={arkasSearch}
                  onChange={(e) => {
                    setArkasSearch(e.target.value);
                    setArkasPage(1);
                  }}
                  placeholder="Cari kode / uraian..."
                  className="glass-input px-3 py-2 rounded-xl text-xs w-44"
                />
                <select
                  aria-label="Filter bulan ARKAS"
                  value={arkasFilterBulan}
                  onChange={(e) => {
                    setArkasFilterBulan(e.target.value);
                    setArkasPage(1);
                  }}
                  className="glass-input px-3 py-2 rounded-xl text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Bulan</option>
                  {MONTH_NAMES_ID.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                  <option value={ALL_MONTHS_LABEL}>{ALL_MONTHS_LABEL}</option>
                </select>
                <button
                  type="button"
                  onClick={() => onOpenArkasModal(null)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold shadow-md transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tambah Item ARKAS</span>
                </button>
              </div>
            </div>

            {/* Banner Patokan Pagu Anggaran BOS (Dinas) */}
            <div
              data-testid="arkas-pagu-summary"
              className={`p-4 rounded-2xl border space-y-3 ${
                paguSummary.status === 'melebihi'
                  ? 'bg-rose-50/90 border-rose-300'
                  : paguSummary.status === 'pas'
                    ? 'bg-emerald-50/90 border-emerald-300'
                    : paguSummary.status === 'hampir_habis'
                      ? 'bg-amber-50/90 border-amber-300'
                      : 'bg-white/75 border-slate-200/90'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      paguSummary.status === 'melebihi'
                        ? 'bg-rose-600 text-white'
                        : 'bg-blue-600/15 text-blue-700'
                    }`}
                  >
                    {paguSummary.status === 'melebihi' ? (
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Wallet className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">
                      Patokan Pagu Anggaran BOS (Dinas)
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      {paguSummary.paguBos > 0
                        ? 'Setiap nominal item ARKAS otomatis diverifikasi terhadap sisa pagu BOS dari Dinas.'
                        : 'Pagu BOS belum diisi. Isi nominal Pagu BOS di Identitas Sekolah atau Panel Admin.'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                    paguSummary.status === 'melebihi'
                      ? 'bg-rose-600 text-white'
                      : paguSummary.status === 'pas'
                        ? 'bg-emerald-600 text-white'
                        : paguSummary.status === 'hampir_habis'
                          ? 'bg-amber-500/20 text-amber-900 border border-amber-300'
                          : paguSummary.status === 'aman'
                            ? 'bg-emerald-500/15 text-emerald-800 border border-emerald-300'
                            : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {paguSummary.status === 'melebihi'
                    ? 'Melebihi Pagu'
                    : paguSummary.status === 'pas'
                      ? 'Pas 100% Pagu'
                      : paguSummary.status === 'hampir_habis'
                        ? 'Hampir Habis'
                        : paguSummary.status === 'aman'
                          ? 'Sesuai Pagu (Aman)'
                          : 'Belum Ditetapkan'}
                </span>
              </div>

              {paguSummary.paguBos > 0 && (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    <div className="bg-white/90 rounded-xl p-2.5 px-3 border border-slate-200/80">
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        Pagu BOS Dinas
                      </span>
                      <span className="font-mono font-extrabold text-slate-900">
                        {formatRupiah(paguSummary.paguBos)}
                      </span>
                    </div>
                    <div className="bg-white/90 rounded-xl p-2.5 px-3 border border-slate-200/80">
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        Dianggarkan (ARKAS)
                      </span>
                      <span className="font-mono font-extrabold text-blue-700">
                        {formatRupiah(totalBudget)}
                      </span>
                    </div>
                    <div className="bg-white/90 rounded-xl p-2.5 px-3 border border-slate-200/80">
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        {paguSummary.sisaPagu < 0
                          ? 'Kelebihan Pagu'
                          : 'Sisa Pagu Boleh Dikeluarkan'}
                      </span>
                      <span
                        className={`font-mono font-extrabold ${
                          paguSummary.sisaPagu < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {paguSummary.sisaPagu < 0
                          ? `-${formatRupiah(paguSummary.kelebihanPagu)}`
                          : formatRupiah(paguSummary.sisaPagu)}
                      </span>
                    </div>
                    <div className="bg-white/90 rounded-xl p-2.5 px-3 border border-slate-200/80">
                      <span className="block text-[10px] font-bold uppercase text-slate-500">
                        Serapan Pagu
                      </span>
                      <span
                        className={`font-mono font-extrabold ${
                          paguSummary.status === 'melebihi'
                            ? 'text-rose-700'
                            : paguSummary.status === 'hampir_habis'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {paguSummary.persenSerapan}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-white/90 rounded-full overflow-hidden border border-slate-200/70">
                    <div
                      className={`h-full transition-all duration-300 ${
                        paguSummary.status === 'melebihi'
                          ? 'bg-rose-600'
                          : paguSummary.status === 'hampir_habis'
                            ? 'bg-amber-500'
                            : 'bg-gradient-to-r from-blue-600 to-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, paguSummary.persenSerapan)}%` }}
                    />
                  </div>
                  {paguSummary.status === 'melebihi' ? (
                    <p role="alert" className="text-xs font-bold text-rose-700 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Total ARKAS saat ini melebihi Pagu BOS Dinas sebesar{' '}
                        {formatRupiah(paguSummary.kelebihanPagu)}. Sesuaikan volume atau harga item
                        belanja agar sesuai pagu.
                      </span>
                    </p>
                  ) : (
                    <p className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>
                        Anggaran ARKAS terkendali sesuai Pagu BOS Dinas. Sisa dana yang masih boleh
                        dianggarkan: {formatRupiah(paguSummary.sisaPagu)}.
                      </span>
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="glass-table-wrap rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1050px]">
                <thead>
                  <tr className="bg-white/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    <th className="py-3.5 px-3 text-center w-11 border-r border-slate-200/60">No</th>
                    <th className="py-3.5 px-3 w-48 border-r border-slate-200/60">
                      Kegiatan Benahi
                    </th>
                    <th className="py-3.5 px-3 text-center w-24 border-r border-slate-200/60">
                      Kode BOS
                    </th>
                    <th className="py-3.5 px-3 w-52 border-r border-slate-200/60">
                      Kegiatan ARKAS
                    </th>
                    <th className="py-3.5 px-3 border-r border-slate-200/60">
                      Uraian Barang / Jasa
                    </th>
                    <th className="py-3.5 px-3 text-center w-28 border-r border-slate-200/60">
                      Bulan
                    </th>
                    <th className="py-3.5 px-3 text-center w-16 border-r border-slate-200/60">
                      Jml
                    </th>
                    <th className="py-3.5 px-3 text-center w-20 border-r border-slate-200/60">
                      Satuan
                    </th>
                    <th className="py-3.5 px-3 text-right w-28 border-r border-slate-200/60">
                      Harga Satuan
                    </th>
                    <th className="py-3.5 px-3 text-right w-32 border-r border-slate-200/60">
                      Total
                    </th>
                    <th className="py-3.5 px-3 text-center w-20">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {arkasPagination.items.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-xs text-slate-400">
                        Belum ada item belanja ARKAS yang sesuai filter. Klik &ldquo;Tambah Item
                        ARKAS&rdquo; untuk menambahkan.
                      </td>
                    </tr>
                  ) : (
                    arkasPagination.items.map((row, idx) => {
                      const rowNumber =
                        (arkasPagination.currentPage - 1) * arkasPagination.pageSize + idx + 1;
                      const sub = calculateArkasSubtotal(row.jumlah, row.hargaSatuan);
                      return (
                        <tr key={row.id} className="hover:bg-white/75 transition align-top">
                          <td className="py-3 px-3 text-center font-bold text-slate-500 border-r border-slate-200/60 tabular-nums">
                            {rowNumber}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-800 border-r border-slate-200/60">
                            {row.kegiatanBenahi}
                          </td>
                          <td className="py-3 px-3 text-center border-r border-slate-200/60">
                            <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-800 border border-emerald-300/60">
                              {row.kodeArkas || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-700 border-r border-slate-200/60">
                            {row.kegiatanArkas}
                          </td>
                          <td className="py-3 px-3 text-slate-900 font-semibold border-r border-slate-200/60">
                            {row.uraian}
                          </td>
                          <td className="py-3 px-3 text-center text-slate-600 border-r border-slate-200/60">
                            {row.bulan}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-800 border-r border-slate-200/60 tabular-nums">
                            {row.jumlah}
                          </td>
                          <td className="py-3 px-3 text-center text-slate-600 border-r border-slate-200/60">
                            {row.satuan}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700 border-r border-slate-200/60 whitespace-nowrap">
                            {formatRupiah(row.hargaSatuan)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 border-r border-slate-200/60 whitespace-nowrap">
                            {formatRupiah(sub)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenArkasModal(row)}
                                aria-label={`Edit item ${row.uraian}`}
                                title="Edit Item"
                                className="p-1.5 text-blue-600 hover:bg-blue-500/10 rounded-lg cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteArkasItem(row.id)}
                                aria-label={`Hapus item ${row.uraian}`}
                                title="Hapus Item"
                                className="p-1.5 text-rose-600 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-emerald-500/10 font-bold text-slate-900 border-t-2 border-emerald-500/30">
                    <td colSpan={9} className="py-3.5 px-4 text-right text-xs uppercase tracking-wider">
                      Total Anggaran ARKAS Ditampilkan:
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-sm text-emerald-800 whitespace-nowrap">
                      {formatRupiah(filteredArkasTotal)}
                    </td>
                    <td />
                  </tr>
                  {paguSummary.paguBos > 0 && (
                    <tr className="bg-blue-50/80 font-bold text-slate-800 border-t border-slate-200/80">
                      <td colSpan={9} className="py-2.5 px-4 text-right text-[11px] uppercase tracking-wider">
                        Pagu BOS Dinas ({formatRupiah(paguSummary.paguBos)}) ·{' '}
                        {paguSummary.sisaPagu < 0 ? 'Kelebihan Pagu:' : 'Sisa Pagu Boleh Dikeluarkan:'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono text-xs whitespace-nowrap ${
                          paguSummary.sisaPagu < 0 ? 'text-rose-700' : 'text-blue-800'
                        }`}
                      >
                        {paguSummary.sisaPagu < 0
                          ? `-${formatRupiah(paguSummary.kelebihanPagu)}`
                          : formatRupiah(paguSummary.sisaPagu)}
                      </td>
                      <td />
                    </tr>
                  )}
                </tfoot>
              </table>
              <TablePagination
                totalItems={arkasPagination.totalItems}
                currentPage={arkasPagination.currentPage}
                totalPages={arkasPagination.totalPages}
                pageSize={arkasPageSize}
                startIndex={arkasPagination.startIndex}
                endIndex={arkasPagination.endIndex}
                onPageChange={setArkasPage}
                onPageSizeChange={(size) => {
                  setArkasPageSize(size);
                  setArkasPage(1);
                }}
                itemLabel="item ARKAS"
              />
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* PANEL 5: PRATINJAU DOKUMEN RESMI (SIAP CETAK / PDF)   */}
        {/* ===================================================== */}
        {activeTab === 'preview' && (
          <div className="space-y-4">
            {/* Toolbar Cetak & Pilihan Bagian Dokumen */}
            <div className="glass-panel rounded-2xl p-4 sm:p-5 no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold text-slate-900">
                  Pilih Dokumen yang Ingin Dicetak (Masing-masing dilengkapi Tanda Tangan Pengesahan)
                </p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter bagian dokumen cetak">
                  {(
                    [
                      { key: 'all', label: 'Semua Dokumen' },
                      { key: 'rapor', label: 'Rapor Pendidikan' },
                      { key: 'rkt', label: 'Lembar RKT' },
                      { key: 'arkas', label: 'Lembar ARKAS' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPreviewSection(opt.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                        previewSection === opt.key
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-white/80 hover:bg-white text-slate-700 border border-slate-200/80'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportPdf(previewSection)}
                  disabled={exportingPdf}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-md transition flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{exportingPdf ? 'Membuat PDF...' : 'Unduh PDF (.pdf)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDirectPrint(previewSection)}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold shadow-xs transition flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>Cetak Printer</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPrintable(previewSection)}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold shadow-xs transition flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>File Cetak (.html)</span>
                </button>
              </div>
            </div>

            <div className="print-sheet bg-white rounded-3xl p-6 sm:p-10 shadow-xl border border-slate-200 text-slate-900 space-y-10">
              {/* BAGIAN 1: RINGKASAN RAPOR PENDIDIKAN */}
              {(previewSection === 'all' || previewSection === 'rapor') && (
                <div data-preview-section="rapor">
                  {renderPreviewHeader(
                    'RINGKASAN RAPOR PENDIDIKAN & IDENTIFIKASI PBD',
                    `${id.namaSekolah || '-'} — TAHUN ANGGARAN ${id.tahun || '2026'}`
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs mb-5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Nama Satuan Pendidikan
                      </span>
                      <span className="mr-2">:</span>
                      <span className="font-bold">{id.namaSekolah || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Tahun Anggaran
                      </span>
                      <span className="mr-2">:</span>
                      <span className="font-bold">{id.tahun || '2026'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">NPSN</span>
                      <span className="mr-2">:</span>
                      <span className="font-mono font-bold">{id.npsn || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Kabupaten / Kota
                      </span>
                      <span className="mr-2">:</span>
                      <span>{id.kabKota || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">Sumber Dana</span>
                      <span className="mr-2">:</span>
                      <span>{id.sumberDana || '-'}</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-800 text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                          <th className="border border-slate-800 py-2 px-2 w-10">No</th>
                          <th className="border border-slate-800 py-2 px-2 w-20">Kode</th>
                          <th className="border border-slate-800 py-2 px-2.5 text-left">
                            Indikator Prioritas Rapor Pendidikan
                          </th>
                          <th className="border border-slate-800 py-2 px-2 w-28">Skor (0–100)</th>
                          <th className="border border-slate-800 py-2 px-2 w-32">
                            Kategori Capaian
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {school.raporScores.map((item, idx) => {
                          const cap = getCapaianInfo(item.skor);
                          return (
                            <tr key={item.kode}>
                              <td className="border border-slate-800 py-2 px-2 text-center tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border border-slate-800 py-2 px-2 text-center font-mono font-bold">
                                {item.kode}
                              </td>
                              <td className="border border-slate-800 py-2 px-2.5 font-semibold">
                                {item.indikator}
                              </td>
                              <td className="border border-slate-800 py-2 px-2 text-center font-mono font-bold">
                                {item.skor.toFixed(1)}
                              </td>
                              <td className="border border-slate-800 py-2 px-2 text-center font-bold">
                                {cap.label}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Tanda Tangan Pengesahan — Rapor Pendidikan */}
                  <div
                    data-signature-section="rapor"
                    className="print-signature-block grid grid-cols-2 gap-8 mt-8 pt-4 text-xs text-center"
                  >
                    <div>
                      <p className="mb-1">Mengetahui,</p>
                      <p className="font-bold">Kepala Satuan Pendidikan</p>
                      <div className="h-20" />
                      <p className="font-bold underline">
                        {id.kepsek || '( .......................... )'}
                      </p>
                      <p>NIP. {id.nipKepsek || '-'}</p>
                    </div>
                    <div>
                      <p className="mb-1">
                        {id.kabKota || 'Bogor'}, {id.tanggal || ''}
                      </p>
                      <p className="font-bold">Bendahara BOSP / Sekolah</p>
                      <div className="h-20" />
                      <p className="font-bold underline">
                        {id.bendahara || '( .......................... )'}
                      </p>
                      <p>NIP. -</p>
                    </div>
                  </div>
                </div>
              )}

              {/* BAGIAN 2: LEMBAR KERJA RKT */}
              {(previewSection === 'all' || previewSection === 'rkt') && (
                <div
                  data-preview-section="rkt"
                  className={
                    previewSection === 'all'
                      ? 'page-break pt-6 border-t-2 border-dashed border-slate-200'
                      : ''
                  }
                >
                  {renderPreviewHeader(
                    'LEMBAR KERJA RENCANA KERJA TAHUNAN (RKT)',
                    'PERENCANAAN BERBASIS DATA (PBD) SATUAN PENDIDIKAN'
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs mb-5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Nama Satuan Pendidikan
                      </span>
                      <span className="mr-2">:</span>
                      <span className="font-bold">{id.namaSekolah || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Tahun Anggaran
                      </span>
                      <span className="mr-2">:</span>
                      <span className="font-bold">{id.tahun || '2026'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">NPSN</span>
                      <span className="mr-2">:</span>
                      <span className="font-mono font-bold">{id.npsn || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Kabupaten / Kota
                      </span>
                      <span className="mr-2">:</span>
                      <span>{id.kabKota || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">Sumber Dana</span>
                      <span className="mr-2">:</span>
                      <span>{id.sumberDana || '-'}</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-800 text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                          <th className="border border-slate-800 py-2 px-2 w-10">No</th>
                          <th className="border border-slate-800 py-2 px-2.5">Identifikasi</th>
                          <th className="border border-slate-800 py-2 px-2.5">Akar Masalah</th>
                          <th className="border border-slate-800 py-2 px-2.5">Kegiatan Benahi</th>
                          <th className="border border-slate-800 py-2 px-2.5">
                            Penjelasan Implementasi Kegiatan
                          </th>
                          <th className="border border-slate-800 py-2 px-2 w-24">
                            Apakah Membutuhkan Biaya?
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {school.rktList.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="border border-slate-800 py-4 text-center text-slate-500"
                            >
                              Belum ada data RKT.
                            </td>
                          </tr>
                        ) : (
                          school.rktList.map((r, i) => (
                            <tr key={r.id}>
                              <td className="border border-slate-800 py-2 px-2 text-center tabular-nums">
                                {i + 1}
                              </td>
                              <td className="border border-slate-800 py-2 px-2.5 font-semibold">
                                {r.identifikasi}
                              </td>
                              <td className="border border-slate-800 py-2 px-2.5">{r.akarMasalah}</td>
                              <td className="border border-slate-800 py-2 px-2.5 font-semibold">
                                {r.kegiatanBenahi}
                              </td>
                              <td className="border border-slate-800 py-2 px-2.5">
                                {r.implementasi}
                              </td>
                              <td className="border border-slate-800 py-2 px-2 text-center font-bold">
                                {r.butuhBiaya}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Tanda Tangan Pengesahan — RKT */}
                  <div
                    data-signature-section="rkt"
                    className="print-signature-block grid grid-cols-2 gap-8 mt-8 pt-4 text-xs text-center"
                  >
                    <div>
                      <p className="mb-1">Mengetahui,</p>
                      <p className="font-bold">Kepala Satuan Pendidikan</p>
                      <div className="h-20" />
                      <p className="font-bold underline">
                        {id.kepsek || '( .......................... )'}
                      </p>
                      <p>NIP. {id.nipKepsek || '-'}</p>
                    </div>
                    <div>
                      <p className="mb-1">
                        {id.kabKota || 'Bogor'}, {id.tanggal || ''}
                      </p>
                      <p className="font-bold">Bendahara BOSP / Sekolah</p>
                      <div className="h-20" />
                      <p className="font-bold underline">
                        {id.bendahara || '( .......................... )'}
                      </p>
                      <p>NIP. -</p>
                    </div>
                  </div>
                </div>
              )}

              {/* BAGIAN 3: LEMBAR KERJA ARKAS */}
              {(previewSection === 'all' || previewSection === 'arkas') && (
                <div
                  data-preview-section="arkas"
                  className={
                    previewSection === 'all'
                      ? 'page-break pt-6 border-t-2 border-dashed border-slate-200'
                      : ''
                  }
                >
                  {renderPreviewHeader(
                    'LEMBAR KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (ARKAS)',
                    `${id.namaSekolah || '-'} — TAHUN ANGGARAN ${id.tahun || '2026'}`
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs mb-5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Nama Satuan Pendidikan
                      </span>
                      <span className="mr-2">:</span>
                      <span className="font-bold">{id.namaSekolah || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">
                        Tahun Anggaran
                      </span>
                      <span className="mr-2">:</span>
                      <span className="font-bold">{id.tahun || '2026'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">NPSN</span>
                      <span className="mr-2">:</span>
                      <span className="font-mono font-bold">{id.npsn || '-'}</span>
                    </div>
                    <div className="flex">
                      <span className="w-40 font-semibold text-slate-600 shrink-0">Sumber Dana</span>
                      <span className="mr-2">:</span>
                      <span>{id.sumberDana || '-'}</span>
                    </div>
                    {paguSummary.paguBos > 0 && (
                      <div className="flex">
                        <span className="w-40 font-semibold text-slate-600 shrink-0">
                          Pagu Anggaran BOS
                        </span>
                        <span className="mr-2">:</span>
                        <span className="font-mono font-bold">
                          {formatRupiah(paguSummary.paguBos)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-800 text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                          <th className="border border-slate-800 py-2 px-1.5 w-9">No</th>
                          <th className="border border-slate-800 py-2 px-2">Kegiatan Benahi</th>
                          <th className="border border-slate-800 py-2 px-2 w-20">Kode Kegiatan</th>
                          <th className="border border-slate-800 py-2 px-2">Kegiatan ARKAS</th>
                          <th className="border border-slate-800 py-2 px-2">
                            Uraian Kegiatan / Barang
                          </th>
                          <th className="border border-slate-800 py-2 px-2 w-24">Bulan</th>
                          <th className="border border-slate-800 py-2 px-1.5 w-14">Jumlah</th>
                          <th className="border border-slate-800 py-2 px-1.5 w-16">Satuan</th>
                          <th className="border border-slate-800 py-2 px-2 w-24">Harga Satuan</th>
                          <th className="border border-slate-800 py-2 px-2 w-28">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {school.arkasList.length === 0 ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="border border-slate-800 py-4 text-center text-slate-500"
                            >
                              Belum ada data anggaran ARKAS.
                            </td>
                          </tr>
                        ) : (
                          school.arkasList.map((a, i) => {
                            const sub = calculateArkasSubtotal(a.jumlah, a.hargaSatuan);
                            return (
                              <tr key={a.id}>
                                <td className="border border-slate-800 py-2 px-1.5 text-center tabular-nums">
                                  {i + 1}
                                </td>
                                <td className="border border-slate-800 py-2 px-2">
                                  {a.kegiatanBenahi}
                                </td>
                                <td className="border border-slate-800 py-2 px-2 text-center font-mono font-bold">
                                  {a.kodeArkas}
                                </td>
                                <td className="border border-slate-800 py-2 px-2">
                                  {a.kegiatanArkas}
                                </td>
                                <td className="border border-slate-800 py-2 px-2 font-medium">
                                  {a.uraian}
                                </td>
                                <td className="border border-slate-800 py-2 px-2 text-center">
                                  {a.bulan}
                                </td>
                                <td className="border border-slate-800 py-2 px-1.5 text-center tabular-nums">
                                  {a.jumlah}
                                </td>
                                <td className="border border-slate-800 py-2 px-1.5 text-center">
                                  {a.satuan}
                                </td>
                                <td className="border border-slate-800 py-2 px-2 text-right font-mono whitespace-nowrap">
                                  {formatRupiah(a.hargaSatuan)}
                                </td>
                                <td className="border border-slate-800 py-2 px-2 text-right font-mono font-bold whitespace-nowrap">
                                  {formatRupiah(sub)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 font-bold">
                          <td
                            colSpan={9}
                            className="border border-slate-800 py-2 px-3 text-right uppercase"
                          >
                            Jumlah Total Anggaran ARKAS
                          </td>
                          <td className="border border-slate-800 py-2 px-2 text-right font-mono whitespace-nowrap">
                            {formatRupiah(totalBudget)}
                          </td>
                        </tr>
                        {paguSummary.paguBos > 0 && (
                          <>
                            <tr className="bg-blue-50 font-bold text-blue-950">
                              <td
                                colSpan={9}
                                className="border border-slate-800 py-2 px-3 text-right uppercase"
                              >
                                Pagu Anggaran BOS (Dinas) — Serapan {paguSummary.persenSerapan}%
                              </td>
                              <td className="border border-slate-800 py-2 px-2 text-right font-mono whitespace-nowrap">
                                {formatRupiah(paguSummary.paguBos)}
                              </td>
                            </tr>
                            <tr
                              className={`font-bold ${
                                paguSummary.sisaPagu < 0
                                  ? 'bg-rose-50 text-rose-900'
                                  : 'bg-emerald-50 text-emerald-950'
                              }`}
                            >
                              <td
                                colSpan={9}
                                className="border border-slate-800 py-2 px-3 text-right uppercase"
                              >
                                {paguSummary.sisaPagu < 0
                                  ? 'Kelebihan dari Pagu BOS Dinas'
                                  : 'Sisa Pagu Anggaran BOS (Boleh Dikeluarkan)'}
                              </td>
                              <td className="border border-slate-800 py-2 px-2 text-right font-mono whitespace-nowrap">
                                {paguSummary.sisaPagu < 0
                                  ? `-${formatRupiah(paguSummary.kelebihanPagu)}`
                                  : formatRupiah(paguSummary.sisaPagu)}
                              </td>
                            </tr>
                          </>
                        )}
                      </tfoot>
                    </table>
                  </div>

                  {/* Tanda Tangan Pengesahan — ARKAS */}
                  <div
                    data-signature-section="arkas"
                    className="print-signature-block grid grid-cols-2 gap-8 mt-8 pt-4 text-xs text-center"
                  >
                    <div>
                      <p className="mb-1">Mengetahui,</p>
                      <p className="font-bold">Kepala Satuan Pendidikan</p>
                      <div className="h-20" />
                      <p className="font-bold underline">
                        {id.kepsek || '( .......................... )'}
                      </p>
                      <p>NIP. {id.nipKepsek || '-'}</p>
                    </div>
                    <div>
                      <p className="mb-1">
                        {id.kabKota || 'Bogor'}, {id.tanggal || ''}
                      </p>
                      <p className="font-bold">Bendahara BOSP / Sekolah</p>
                      <div className="h-20" />
                      <p className="font-bold underline">
                        {id.bendahara || '( .......................... )'}
                      </p>
                      <p>NIP. -</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </section>
  );
};
