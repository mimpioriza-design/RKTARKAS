import React, { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cloud,
  CloudUpload,
  Copy,
  DownloadCloud,
  ExternalLink,
  FileSpreadsheet,
  ImagePlus,
  LogOut,
  Pencil,
  PlusCircle,
  RefreshCw,
  School,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UploadCloud,
  UserPlus,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { RegistrationRequest, SchoolData } from '../types/pbd';
import { compressLogoFileToDataUrl } from '../utils/logoHelper';
import {
  CLOUD_ADMIN_EMAIL,
  type PageSizeOption,
  buildSchoolSummaries,
  calculateArkasSubtotal,
  formatRupiah,
  paginateItems,
} from '../utils/pbdLogic';
import { TablePagination } from './TablePagination';

interface AdminDashboardProps {
  schools: SchoolData[];
  portalLogoUrl: string;
  onUpdatePortalLogo: (nextLogoUrl: string) => void;
  registrationRequests: RegistrationRequest[];
  requestsLoading: boolean;
  firebaseUser: User | null;
  isCloudAdmin: boolean;
  cloudSyncing: boolean;
  onGoogleSignIn: () => void;
  onForceCloudSync: () => void;
  onRefreshRequests: () => void;
  onOpenApproveRequest: (request: RegistrationRequest) => void;
  onOpenRejectRequest: (request: RegistrationRequest) => void;
  onDeleteRequest: (applicantUid: string) => void;
  onExportAllExcel: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onLogout: () => void;
  onOpenAddSchool: () => void;
  onOpenEditSchool: (school: SchoolData) => void;
  onCopySchoolAccess: (school: SchoolData) => void;
  onDeleteSchool: (schoolId: string) => void;
  onInspectSchool: (schoolId: string) => void;
}

const CHART_PALETTE = [
  'rgba(37, 99, 235, 0.82)',
  'rgba(16, 185, 129, 0.82)',
  'rgba(99, 102, 241, 0.82)',
  'rgba(245, 158, 11, 0.82)',
  'rgba(236, 72, 153, 0.82)',
  'rgba(14, 165, 233, 0.82)',
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  schools,
  portalLogoUrl,
  onUpdatePortalLogo,
  registrationRequests,
  requestsLoading,
  firebaseUser,
  isCloudAdmin,
  cloudSyncing,
  onGoogleSignIn,
  onForceCloudSync,
  onRefreshRequests,
  onOpenApproveRequest,
  onOpenRejectRequest,
  onDeleteRequest,
  onExportAllExcel,
  onExportBackup,
  onImportBackup,
  onLogout,
  onOpenAddSchool,
  onOpenEditSchool,
  onCopySchoolAccess,
  onDeleteSchool,
  onInspectSchool,
}) => {
  const [filterSchoolId, setFilterSchoolId] = useState('ALL');
  const [searchItem, setSearchItem] = useState('');
  const [reqPage, setReqPage] = useState(1);
  const [reqPageSize, setReqPageSize] = useState<PageSizeOption>(10);
  const [schoolPage, setSchoolPage] = useState(1);
  const [schoolPageSize, setSchoolPageSize] = useState<PageSizeOption>(10);
  const [itemPage, setItemPage] = useState(1);
  const [itemPageSize, setItemPageSize] = useState<PageSizeOption>(10);

  const pendingRequestCount = useMemo(
    () => registrationRequests.filter((r) => r.status === 'pending').length,
    [registrationRequests]
  );

  const barCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const doughnutCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const barChartRef = useRef<Chart | null>(null);
  const doughnutChartRef = useRef<Chart | null>(null);

  const dashboardStats = useMemo(() => buildSchoolSummaries(schools), [schools]);

  const requestsPagination = useMemo(
    () => paginateItems(registrationRequests, reqPage, reqPageSize),
    [registrationRequests, reqPage, reqPageSize]
  );

  const schoolsPagination = useMemo(
    () => paginateItems(dashboardStats.summaries, schoolPage, schoolPageSize),
    [dashboardStats.summaries, schoolPage, schoolPageSize]
  );

  const filteredItems = useMemo(() => {
    const q = searchItem.toLowerCase().trim();
    const rows: Array<{
      key: string;
      schoolName: string;
      kodeArkas: string;
      kegiatanArkas: string;
      uraian: string;
      bulan: string;
      jumlah: number;
      satuan: string;
      subtotal: number;
    }> = [];

    for (const sch of schools) {
      if (filterSchoolId !== 'ALL' && sch.id !== filterSchoolId) continue;
      for (const item of sch.arkasList) {
        const hay = `${sch.identity.namaSekolah} ${item.kodeArkas} ${item.kegiatanArkas} ${item.uraian} ${item.bulan}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        rows.push({
          key: `${sch.id}-${item.id}`,
          schoolName: sch.identity.namaSekolah,
          kodeArkas: item.kodeArkas,
          kegiatanArkas: item.kegiatanArkas,
          uraian: item.uraian,
          bulan: item.bulan,
          jumlah: item.jumlah,
          satuan: item.satuan,
          subtotal: calculateArkasSubtotal(item.jumlah, item.hargaSatuan),
        });
      }
    }
    return rows;
  }, [schools, filterSchoolId, searchItem]);

  const itemsPagination = useMemo(
    () => paginateItems(filteredItems, itemPage, itemPageSize),
    [filteredItems, itemPage, itemPageSize]
  );

  useEffect(() => {
    const labels = dashboardStats.summaries.map((s) => s.nama);
    const values = dashboardStats.summaries.map((s) => s.budget);
    const paguValues = dashboardStats.summaries.map((s) => s.paguBos);
    const hasAnyPagu = paguValues.some((v) => v > 0);

    if (barCanvasRef.current) {
      if (barChartRef.current) barChartRef.current.destroy();
      barChartRef.current = new Chart(barCanvasRef.current, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            ...(hasAnyPagu
              ? [
                  {
                    label: 'Pagu BOS Dinas (Rp)',
                    data: paguValues,
                    backgroundColor: 'rgba(148, 163, 184, 0.45)',
                    borderColor: 'rgba(100, 116, 139, 0.85)',
                    borderWidth: 1,
                    borderRadius: 8,
                  },
                ]
              : []),
            {
              label: 'Total Anggaran ARKAS (Rp)',
              data: values,
              backgroundColor: labels.map((_, idx) => CHART_PALETTE[idx % CHART_PALETTE.length]),
              borderRadius: 8,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: hasAnyPagu } },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                callback: (v) => `Rp ${(Number(v) / 1000000).toFixed(1)} Jt`,
              },
            },
          },
        },
      });
    }

    if (doughnutCanvasRef.current) {
      if (doughnutChartRef.current) doughnutChartRef.current.destroy();
      const hasBudget = values.some((v) => v > 0);
      doughnutChartRef.current = new Chart(doughnutCanvasRef.current, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [
            {
              data: hasBudget ? values : [1],
              backgroundColor: hasBudget ? CHART_PALETTE : ['#cbd5e1'],
              borderWidth: 2,
              borderColor: '#ffffff',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '65%',
          plugins: { legend: { display: false } },
        },
      });
    }

    return () => {
      if (barChartRef.current) {
        barChartRef.current.destroy();
        barChartRef.current = null;
      }
      if (doughnutChartRef.current) {
        doughnutChartRef.current.destroy();
        doughnutChartRef.current = null;
      }
    };
  }, [dashboardStats.summaries]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackup(file);
    }
    e.target.value = '';
  };

  const handlePortalLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressLogoFileToDataUrl(file);
      onUpdatePortalLogo(compressed);
    } catch {
      // Handled gracefully
    }
  };

  return (
    <section className="min-h-screen pb-14">
      {/* Navbar Admin */}
      <header className="glass-nav sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-2.5 sm:py-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-3 min-w-[200px] flex-1">
            {portalLogoUrl ? (
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center shadow-sm shrink-0 p-1 overflow-hidden">
                <img
                  src={portalLogoUrl}
                  alt="Logo Dinas / Portal"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
                Panel Koordinator Admin PBD
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Monitoring RKT, Pagu BOS Dinas, ARKAS &amp; Manajemen Akun Sekolah
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
            <label
              title="Atur Logo Dinas / Portal (tampil di Header Admin, Login, dan fallback Kop Surat)"
              className="px-3 py-2 rounded-xl bg-white/80 hover:bg-white text-slate-700 border border-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ImagePlus className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">{portalLogoUrl ? 'Ganti Logo' : 'Setting Logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handlePortalLogoFileChange}
                className="hidden"
              />
            </label>
            {portalLogoUrl && (
              <button
                type="button"
                onClick={() => onUpdatePortalLogo('')}
                aria-label="Hapus Logo Dinas"
                title="Hapus Logo Dinas"
                className="p-2 rounded-xl bg-white/80 hover:bg-rose-50 text-rose-600 border border-white transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onForceCloudSync}
              disabled={cloudSyncing}
              aria-label={isCloudAdmin ? 'Sinkron ulang ke Cloud bersama' : 'Hubungkan Google Admin'}
              title={
                isCloudAdmin
                  ? `Cloud Admin Aktif (${firebaseUser?.email || CLOUD_ADMIN_EMAIL}) — klik untuk sinkron ulang`
                  : `Hubungkan akun Google Admin (${CLOUD_ADMIN_EMAIL}) agar sekolah yang dibuat bisa dibuka dari perangkat lain`
              }
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isCloudAdmin
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 border-emerald-300/80'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300/80'
              }`}
            >
              {isCloudAdmin ? (
                <Cloud className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <CloudUpload className="w-4 h-4 shrink-0 text-amber-600" aria-hidden="true" />
              )}
              <span className="hidden lg:inline">
                {cloudSyncing
                  ? 'Menyimpan...'
                  : isCloudAdmin
                    ? 'Cloud Admin Aktif'
                    : 'Hubungkan Cloud'}
              </span>
            </button>
            <button
              type="button"
              onClick={onExportAllExcel}
              aria-label="Rekap Semua Sekolah (.xlsx)"
              title="Rekap Semua Sekolah (.xlsx)"
              className="px-3 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Rekap Semua Sekolah (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onExportBackup}
              aria-label="Unduh Cadangan Database (.json)"
              title="Unduh Cadangan Database (.json)"
              className="px-3 py-2 rounded-xl bg-white/80 hover:bg-white text-slate-700 border border-white text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <DownloadCloud className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Backup</span>
            </button>
            <label
              title="Pulihkan Database (.json)"
              className="px-3 py-2 rounded-xl bg-white/80 hover:bg-white text-slate-700 border border-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <UploadCloud className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Restore</span>
              <input
                type="file"
                accept=".json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar"
              title="Keluar"
              className="px-3 sm:px-3.5 py-2 rounded-xl bg-white/80 hover:bg-rose-50 text-rose-600 border border-white text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Banner Sinkronisasi Cloud Admin (agar akun sekolah terbaca di perangkat lain) */}
        {!isCloudAdmin && (
          <div className="glass-panel rounded-2xl p-4 sm:p-5 border border-amber-300/80 bg-amber-50/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="text-xs sm:text-sm text-slate-800">
                <p className="font-extrabold text-amber-900">
                  {firebaseUser
                    ? `Akun Google aktif (${firebaseUser.email || '-'}) bukan Admin Cloud`
                    : 'Sinkronisasi Cloud Admin Belum Terhubung (Mode Lokal)'}
                </p>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Hubungkan akun Google Admin (<span className="font-mono font-semibold">{CLOUD_ADMIN_EMAIL}</span>)
                  agar setiap sekolah, username, dan password yang Anda buat langsung tersimpan ke database pusat dan
                  bisa dipakai login dari perangkat lain.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={cloudSyncing}
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CloudUpload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hubungkan Google Admin</span>
            </button>
          </div>
        )}

        {/* Kartu Ringkasan Eksekutif Admin */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Sekolah
              </span>
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center">
                <School className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {dashboardStats.totalSchools}
            </p>
            <p className="text-xs text-slate-500 mt-1">Satuan pendidikan aktif</p>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Kegiatan RKT
              </span>
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {dashboardStats.totalRkt}
            </p>
            <p className="text-xs text-slate-500 mt-1">Program benahi terdata</p>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Item Belanja ARKAS
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {dashboardStats.totalItems}
            </p>
            <p className="text-xs text-slate-500 mt-1">Barang &amp; jasa dianggarkan</p>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Akumulasi ARKAS / Pagu
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                <Wallet className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
            <p className="text-xl font-extrabold text-emerald-700 font-mono">
              {formatRupiah(dashboardStats.grandTotalBudget)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {dashboardStats.grandTotalPagu > 0
                ? `Total Pagu Dinas: ${formatRupiah(dashboardStats.grandTotalPagu)}`
                : 'Total rencana belanja BOS'}
            </p>
          </div>
        </div>

        {/* Grafik Perbandingan & Persentase Sekolah */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-panel rounded-3xl p-6">
            <div className="mb-4">
              <h2 className="text-base font-extrabold text-slate-900">
                Grafik Perbandingan Anggaran Antar Sekolah
              </h2>
              <p className="text-xs text-slate-500">
                Total alokasi anggaran ARKAS masing-masing satuan pendidikan
              </p>
            </div>
            <div className="h-64">
              <canvas ref={barCanvasRef} aria-label="Grafik batang anggaran antar sekolah" />
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-6">
            <div className="mb-4">
              <h2 className="text-base font-extrabold text-slate-900">
                Persentase Proporsi Anggaran
              </h2>
              <p className="text-xs text-slate-500">Share serapan rencana belanja per sekolah</p>
            </div>
            <div className="h-52 flex items-center justify-center">
              <canvas ref={doughnutCanvasRef} aria-label="Grafik donat proporsi anggaran" />
            </div>
            <div className="mt-4 space-y-2 max-h-28 overflow-y-auto pr-1">
              {dashboardStats.summaries.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between text-xs bg-white/60 px-3 py-1.5 rounded-xl"
                >
                  <span className="font-semibold text-slate-700 truncate pr-2">{s.nama}</span>
                  <span className="font-mono font-bold text-indigo-700 shrink-0">
                    {s.percentage.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Permintaan Pendaftaran Sekolah Baru (Approval Queue) */}
        <div className="glass-panel rounded-3xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <UserPlus className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <h2 className="text-base font-extrabold text-slate-900">
                  Permintaan Pendaftaran Sekolah Baru
                </h2>
                {pendingRequestCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 text-amber-900 text-[11px] font-extrabold">
                    {pendingRequestCount} Menunggu Persetujuan
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Sekolah yang mendaftar lewat email Google di perangkat lain muncul di sini untuk Anda
                setujui atau tolak
              </p>
            </div>
            <button
              type="button"
              disabled={!isCloudAdmin || requestsLoading}
              onClick={onRefreshRequests}
              className="px-3.5 py-2 rounded-xl bg-white/85 hover:bg-white disabled:opacity-50 text-slate-700 border border-white text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-blue-600 shrink-0 ${requestsLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Muat Ulang</span>
            </button>
          </div>

          {!isCloudAdmin ? (
            <div className="rounded-2xl bg-white/60 border border-slate-200/70 p-4 text-xs text-slate-600 flex items-center justify-between gap-3 flex-wrap">
              <span>
                Hubungkan Google Admin (<span className="font-mono font-semibold">{CLOUD_ADMIN_EMAIL}</span>)
                untuk melihat dan menyetujui permintaan pendaftaran sekolah dari perangkat lain.
              </span>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
              >
                Hubungkan Sekarang
              </button>
            </div>
          ) : registrationRequests.length === 0 ? (
            <div className="rounded-2xl bg-white/60 border border-slate-200/70 p-5 text-center text-xs text-slate-500">
              Belum ada permintaan pendaftaran sekolah baru. Operator sekolah lain dapat mendaftar
              melalui tab <strong className="text-slate-700">Daftar</strong> pada halaman login.
            </div>
          ) : (
            <div className="glass-table-wrap rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="bg-white/70 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-4">Sekolah &amp; NPSN</th>
                    <th className="py-3 px-4">Email &amp; Operator</th>
                    <th className="py-3 px-4">Username</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {requestsPagination.items.map((req) => (
                    <tr key={req.uid} className="hover:bg-white/70 transition">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{req.namaSekolah}</p>
                        <p className="text-[11px] font-mono text-slate-500">NPSN: {req.npsn}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-mono text-blue-700 font-semibold">{req.email}</p>
                        <p className="text-[11px] text-slate-600">{req.namaOperator}</p>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                        {req.approvedUsername || req.requestedUsername}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {req.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 text-[11px] font-bold">
                            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            Menunggu
                          </span>
                        )}
                        {req.status === 'approved' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-800 text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            Disetujui
                          </span>
                        )}
                        {req.status === 'rejected' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 text-[11px] font-bold">
                            <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            Ditolak
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {req.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenApproveRequest(req)}
                                aria-label={`Setujui pendaftaran ${req.namaSekolah}`}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Setujui</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenRejectRequest(req)}
                                aria-label={`Tolak pendaftaran ${req.namaSekolah}`}
                                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Tolak</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onDeleteRequest(req.uid)}
                              aria-label={`Hapus riwayat pendaftaran ${req.namaSekolah}`}
                              title="Hapus Riwayat"
                              className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <TablePagination
                totalItems={requestsPagination.totalItems}
                currentPage={requestsPagination.currentPage}
                totalPages={requestsPagination.totalPages}
                pageSize={reqPageSize}
                startIndex={requestsPagination.startIndex}
                endIndex={requestsPagination.endIndex}
                onPageChange={setReqPage}
                onPageSizeChange={(size) => {
                  setReqPageSize(size);
                  setReqPage(1);
                }}
                itemLabel="permintaan"
              />
            </div>
          )}
        </div>

        {/* Manajemen Akun Sekolah */}
        <div className="glass-panel rounded-3xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Manajemen Akun &amp; Pemantauan Sekolah
              </h2>
              <p className="text-xs text-slate-500">
                Kelola akun sekolah, pantau persentase anggaran, atau masuk langsung meninjau
                lembar kerja sekolah
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddSchool}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md transition flex items-center gap-2 self-start sm:self-auto whitespace-nowrap cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Tambah Akun Sekolah</span>
            </button>
          </div>

          <div className="glass-table-wrap rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-white/70 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3.5 px-4">Satuan Pendidikan</th>
                  <th className="py-3.5 px-3">NPSN</th>
                  <th className="py-3.5 px-3">Username</th>
                  <th className="py-3.5 px-3 text-center">RKT</th>
                  <th className="py-3.5 px-3 text-center">ARKAS</th>
                  <th className="py-3.5 px-3 text-right">Pagu BOS Dinas</th>
                  <th className="py-3.5 px-3 text-right">Teranggarkan</th>
                  <th className="py-3.5 px-3 text-right">Sisa Pagu</th>
                  <th className="py-3.5 px-3 text-center">Serapan</th>
                  <th className="py-3.5 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-xs">
                {schoolsPagination.items.map((s) => {
                  const fullSchool = schools.find((sch) => sch.id === s.id);
                  const overPagu = s.paguBos > 0 && s.sisaPagu < 0;
                  const nearPagu = s.paguBos > 0 && !overPagu && s.serapanPersen >= 85;
                  return (
                    <tr key={s.id} className="hover:bg-white/70 transition">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        <div className="flex items-center gap-2.5">
                          {s.logoUrl ? (
                            <img
                              src={s.logoUrl}
                              alt={`Logo ${s.nama}`}
                              className="w-7 h-7 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                            />
                          ) : null}
                          <span>{s.nama}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-slate-600">{s.npsn}</td>
                      <td className="py-3.5 px-3 font-mono text-blue-700 font-semibold">
                        {s.username}
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold tabular-nums">
                        {s.rktCount}
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold tabular-nums">
                        {s.itemCount}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {s.paguBos > 0 ? formatRupiah(s.paguBos) : <span className="text-slate-400">Belum diatur</span>}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                        {formatRupiah(s.budget)}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right font-mono font-bold whitespace-nowrap ${
                          s.paguBos <= 0
                            ? 'text-slate-400'
                            : overPagu
                              ? 'text-rose-600'
                              : nearPagu
                                ? 'text-amber-700'
                                : 'text-slate-800'
                        }`}
                      >
                        {s.paguBos > 0 ? formatRupiah(s.sisaPagu) : '-'}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        {s.paguBos > 0 ? (
                          <span
                            className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-md ${
                              overPagu
                                ? 'bg-rose-500/15 text-rose-700'
                                : nearPagu
                                  ? 'bg-amber-500/15 text-amber-800'
                                  : 'bg-emerald-500/15 text-emerald-800'
                            }`}
                          >
                            {s.serapanPersen.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] font-semibold text-slate-400">
                            {s.percentage.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectSchool(s.id)}
                            title={`Buka lembar kerja ${s.nama}`}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Buka</span>
                          </button>
                          {fullSchool && (
                            <button
                              type="button"
                              onClick={() => onCopySchoolAccess(fullSchool)}
                              aria-label={`Salin info login ${s.nama}`}
                              title="Salin Link, Username & Password untuk dibagikan"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Salin Info</span>
                            </button>
                          )}
                          {fullSchool && (
                            <button
                              type="button"
                              onClick={() => onOpenEditSchool(fullSchool)}
                              aria-label={`Edit akun ${s.nama}`}
                              title="Edit Akun"
                              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {schools.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteSchool(s.id)}
                              aria-label={`Hapus akun ${s.nama}`}
                              title="Hapus Akun"
                              className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TablePagination
              totalItems={schoolsPagination.totalItems}
              currentPage={schoolsPagination.currentPage}
              totalPages={schoolsPagination.totalPages}
              pageSize={schoolPageSize}
              startIndex={schoolsPagination.startIndex}
              endIndex={schoolsPagination.endIndex}
              onPageChange={setSchoolPage}
              onPageSizeChange={(size) => {
                setSchoolPageSize(size);
                setSchoolPage(1);
              }}
              itemLabel="sekolah"
            />
          </div>
        </div>

        {/* Rekap Barang / Belanja Lintas Sekolah */}
        <div className="glass-panel rounded-3xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Rekap Barang &amp; Jasa Dianggarkan Seluruh Sekolah
              </h2>
              <p className="text-xs text-slate-500">
                Rincian item belanja ARKAS lintas satuan pendidikan
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter sekolah pada rekap barang"
                value={filterSchoolId}
                onChange={(e) => {
                  setFilterSchoolId(e.target.value);
                  setItemPage(1);
                }}
                className="glass-input px-3 py-2 rounded-xl text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Sekolah</option>
                {schools.map((sch) => (
                  <option key={sch.id} value={sch.id}>
                    {sch.identity.namaSekolah}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Cari barang, kegiatan, atau kode BOS"
                value={searchItem}
                onChange={(e) => {
                  setSearchItem(e.target.value);
                  setItemPage(1);
                }}
                placeholder="Cari barang/kegiatan/kode..."
                className="glass-input px-3.5 py-2 rounded-xl text-xs text-slate-700 w-56"
              />
            </div>
          </div>

          <div className="glass-table-wrap rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-white/95 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="py-3 px-4">Sekolah</th>
                  <th className="py-3 px-3 text-center">Kode</th>
                  <th className="py-3 px-4">Kegiatan ARKAS</th>
                  <th className="py-3 px-4">Uraian Barang / Jasa</th>
                  <th className="py-3 px-3 text-center">Bulan</th>
                  <th className="py-3 px-3 text-center">Vol</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-xs">
                {itemsPagination.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      Tidak ada item belanja yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  itemsPagination.items.map((row) => (
                    <tr key={row.key} className="hover:bg-white/70 transition">
                      <td className="py-2.5 px-4 font-bold text-slate-800">{row.schoolName}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-800">
                          {row.kodeArkas}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{row.kegiatanArkas}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{row.uraian}</td>
                      <td className="py-2.5 px-3 text-center text-slate-600">{row.bulan}</td>
                      <td className="py-2.5 px-3 text-center font-semibold tabular-nums">
                        {row.jumlah} {row.satuan}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatRupiah(row.subtotal)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <TablePagination
              totalItems={itemsPagination.totalItems}
              currentPage={itemsPagination.currentPage}
              totalPages={itemsPagination.totalPages}
              pageSize={itemPageSize}
              startIndex={itemsPagination.startIndex}
              endIndex={itemsPagination.endIndex}
              onPageChange={setItemPage}
              onPageSizeChange={(size) => {
                setItemPageSize(size);
                setItemPage(1);
              }}
              itemLabel="item belanja"
            />
          </div>
        </div>
      </main>
    </section>
  );
};
