import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRightCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  SchoolData,
  UploadedRaporCapaian,
  UploadedRaporEntry,
  UploadedRaporReport,
} from '../types/pbd';
import {
  type PageSizeOption,
  getCapaianInfo,
  isRaporIndicatorInRkt,
  paginateItems,
} from '../utils/pbdLogic';
import {
  parseRaporEducationFile,
  summarizeUploadedRapor,
} from '../utils/raporParser';
import { TablePagination } from './TablePagination';

interface RaporEducationPanelProps {
  school: SchoolData;
  onUpdateRaporScore: (index: number, nextScore: number) => void;
  onUploadRaporReport: (report: UploadedRaporReport) => void;
  onClearUploadedRapor: () => void;
  onTindakLanjutiRapor: (indikatorLabel: string) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const CAPAIAN_BADGE_STYLES: Record<UploadedRaporCapaian, string> = {
  Baik: 'bg-emerald-500/15 text-emerald-800 border border-emerald-300',
  Sedang: 'bg-amber-500/15 text-amber-800 border border-amber-300',
  Kurang: 'bg-rose-500/15 text-rose-800 border border-rose-300',
  'Tidak Tersedia': 'bg-slate-200/70 text-slate-600 border border-slate-300/80',
};

function renderPerubahanBadge(perubahan: string) {
  const lower = perubahan.toLowerCase();
  if (lower.startsWith('naik')) {
    return (
      <span className="inline-flex items-center gap-1 font-mono font-bold text-[11px] text-emerald-700">
        <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{perubahan}</span>
      </span>
    );
  }
  if (lower.startsWith('turun')) {
    return (
      <span className="inline-flex items-center gap-1 font-mono font-bold text-[11px] text-rose-700">
        <TrendingDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{perubahan}</span>
      </span>
    );
  }
  return <span className="text-[11px] text-slate-500">{perubahan || '-'}</span>;
}

export const RaporEducationPanel: React.FC<RaporEducationPanelProps> = ({
  school,
  onUpdateRaporScore,
  onUploadRaporReport,
  onClearUploadedRapor,
  onTindakLanjutiRapor,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setViewMode] = useState<'priority' | 'all'>('priority');
  const [searchQuery, setSearchQuery] = useState('');
  const [capaianFilter, setCapaianFilter] = useState<'ALL' | UploadedRaporCapaian>('ALL');
  const [allPage, setAllPage] = useState(1);
  const [allPageSize, setAllPageSize] = useState<PageSizeOption>(10);

  const uploadedRapor = school.uploadedRapor ?? null;

  const uploadedSummary = useMemo(
    () => (uploadedRapor ? summarizeUploadedRapor(uploadedRapor) : null),
    [uploadedRapor]
  );

  const uploadedByExactCode = useMemo(() => {
    const map = new Map<string, UploadedRaporEntry>();
    if (uploadedRapor) {
      for (const entry of uploadedRapor.entries) {
        map.set(entry.kode.toUpperCase(), entry);
      }
    }
    return map;
  }, [uploadedRapor]);

  const filteredAllEntries = useMemo(() => {
    if (!uploadedRapor) return [];
    const q = searchQuery.toLowerCase().trim();
    return uploadedRapor.entries.filter((entry) => {
      if (capaianFilter !== 'ALL' && entry.capaian !== capaianFilter) return false;
      if (q) {
        const hay = `${entry.kode} ${entry.indikator} ${entry.capaian} ${entry.sumberData}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [uploadedRapor, searchQuery, capaianFilter]);

  const allPagination = useMemo(
    () => paginateItems(filteredAllEntries, allPage, allPageSize),
    [filteredAllEntries, allPage, allPageSize]
  );

  const processSelectedFile = async (file: File) => {
    setParsingFile(true);
    try {
      const report = await parseRaporEducationFile(file);
      onUploadRaporReport(report);
      setAllPage(1);
      setSearchQuery('');
      setCapaianFilter('ALL');
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file Rapor Pendidikan. Pastikan file adalah unduhan resmi PDF atau Excel.',
        'error'
      );
    } finally {
      setParsingFile(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleClear = () => {
    setViewMode('priority');
    setSearchQuery('');
    setCapaianFilter('ALL');
    setAllPage(1);
    onClearUploadedRapor();
  };

  const uploadedDateText = uploadedRapor
    ? new Date(uploadedRapor.uploadedAtMs).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5 no-print">
      {/* Header Judul */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            2. Laporan Rapor Pendidikan
          </h3>
          <p className="text-xs text-slate-500">
            Unggah file resmi Rapor Pendidikan Kemendikdasmen (<strong>PDF</strong> atau{' '}
            <strong>Excel</strong>) untuk mengisi skor otomatis, atau edit skor prioritas secara
            manual.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            id="rapor-file-upload"
            type="file"
            accept=".pdf,.xlsx,.xls,.csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            aria-label="Unggah File Rapor Pendidikan (PDF atau Excel)"
            onChange={handleFileInputChange}
            disabled={parsingFile}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={parsingFile}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-md transition inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {parsingFile ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {parsingFile
                ? 'Membaca File Rapor...'
                : uploadedRapor
                  ? 'Unggah Ulang File Rapor'
                  : 'Unggah File Rapor (.pdf / .xlsx)'}
            </span>
          </button>
        </div>
      </div>

      {/* Dropzone saat belum ada file yang diunggah */}
      {!uploadedRapor ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-5 sm:p-6 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDragging
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-300/90 bg-white/55 hover:border-blue-400/80'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-blue-600/12 text-blue-700 flex items-center justify-center shrink-0">
              {parsingFile ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                Tarik &amp; lepaskan file Rapor Pendidikan Sekolah di sini
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Mendukung unduhan resmi dari platform{' '}
                <strong>Rapor Pendidikan Kemendikdasmen</strong> berupa{' '}
                <strong>PDF</strong> (laporan lengkap multi-halaman) maupun{' '}
                <strong>Excel (.xlsx / .xls)</strong>. Skor 6 indikator prioritas PBD akan langsung
                terisi dan seluruh indikator sub-bab dapat ditelusuri untuk masuk ke RKT.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={parsingFile}
            className="px-4 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold shadow-xs transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Pilih File PDF / Excel</span>
          </button>
        </div>
      ) : (
        /* Banner Ringkasan File Rapor Terunggah */
        <div
          data-testid="uploaded-rapor-banner"
          className="rounded-2xl bg-white/75 border border-blue-200/80 p-4 space-y-3"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    {uploadedRapor.fileName}
                  </p>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-600/12 text-blue-800 border border-blue-200 whitespace-nowrap">
                    Rapor {uploadedRapor.tahunRapor}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Diunggah {uploadedDateText} · {uploadedSummary?.total ?? 0} indikator terbaca ·{' '}
                  {uploadedSummary?.priorityFoundCount ?? 0}/6 indikator prioritas sinkron
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200/80 text-[11px] font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Hapus File</span>
              </button>
            </div>
          </div>

          {/* Statistik Ringkas Capaian + Switcher Mode Tampilan */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-slate-200/70">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-800 border border-emerald-200">
                Baik: {uploadedSummary?.baik ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 border border-amber-200">
                Sedang: {uploadedSummary?.sedang ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-800 border border-rose-200">
                Kurang: {uploadedSummary?.kurang ?? 0}
              </span>
              {(uploadedSummary?.tidakTersedia ?? 0) > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-slate-200/75 text-slate-600 border border-slate-300/80">
                  Tidak Tersedia: {uploadedSummary?.tidakTersedia ?? 0}
                </span>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Mode tampilan laporan Rapor Pendidikan"
              className="inline-flex items-center p-1 rounded-xl bg-slate-200/65 border border-white self-start lg:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'priority'}
                onClick={() => setViewMode('priority')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  viewMode === 'priority'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                6 Indikator Prioritas PBD
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'all'}
                onClick={() => setViewMode('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  viewMode === 'all'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Seluruh Indikator File ({uploadedRapor.entries.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW A: 6 INDIKATOR PRIORITAS PBD */}
      {viewMode === 'priority' && (
        <div className="glass-table-wrap rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="bg-white/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                <th className="py-3.5 px-3 text-center w-16 border-r border-slate-200/60">Kode</th>
                <th className="py-3.5 px-4 border-r border-slate-200/60">
                  Indikator Prioritas Rapor Pendidikan
                </th>
                <th className="py-3.5 px-3 text-center w-28 border-r border-slate-200/60">
                  Skor (0-100)
                </th>
                <th className="py-3.5 px-3 text-center w-36 border-r border-slate-200/60">
                  Capaian
                </th>
                {uploadedRapor && (
                  <th className="py-3.5 px-3 text-center w-36 border-r border-slate-200/60">
                    Perubahan YoY
                  </th>
                )}
                <th className="py-3.5 px-3 text-center w-28 border-r border-slate-200/60">
                  Status RKT
                </th>
                <th className="py-3.5 px-3 text-center w-48">Tindak Lanjut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 text-xs">
              {school.raporScores.map((item, idx) => {
                const uploadedMatch = uploadedByExactCode.get(item.kode.toUpperCase());
                const matchesUploadedScore =
                  uploadedMatch &&
                  uploadedMatch.skor !== null &&
                  Math.abs(uploadedMatch.skor - item.skor) < 0.01;
                const fallbackCap = getCapaianInfo(item.skor);
                const displayCapaian: UploadedRaporCapaian =
                  matchesUploadedScore && uploadedMatch.capaian !== 'Tidak Tersedia'
                    ? uploadedMatch.capaian
                    : fallbackCap.label;
                const hasRkt = isRaporIndicatorInRkt(item.kode, item.indikator, school.rktList);

                return (
                  <tr key={item.kode} className="hover:bg-white/75 transition">
                    <td className="py-3 px-3 text-center font-mono font-extrabold text-blue-700 border-r border-slate-200/60">
                      {item.kode}
                    </td>
                    <td className="py-3 px-4 border-r border-slate-200/60">
                      <p className="font-bold text-slate-900">{item.indikator}</p>
                      {uploadedMatch && (
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Tahun lalu: <strong className="font-mono">{uploadedMatch.skorTahunLalu}</strong>
                          {uploadedMatch.peringkatKabKota && uploadedMatch.peringkatKabKota !== '-'
                            ? ` · Kab/Kota: ${uploadedMatch.peringkatKabKota}`
                            : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center border-r border-slate-200/60">
                      <input
                        type="number"
                        aria-label={`Skor ${item.indikator}`}
                        min={0}
                        max={100}
                        step={0.01}
                        value={item.skor}
                        onChange={(e) => onUpdateRaporScore(idx, Number(e.target.value))}
                        className="glass-input w-20 px-2 py-1.5 rounded-lg text-center font-mono font-bold text-xs"
                      />
                    </td>
                    <td className="py-3 px-3 text-center border-r border-slate-200/60">
                      <span
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${CAPAIAN_BADGE_STYLES[displayCapaian]}`}
                      >
                        {displayCapaian}
                      </span>
                    </td>
                    {uploadedRapor && (
                      <td className="py-3 px-3 text-center border-r border-slate-200/60">
                        {uploadedMatch ? renderPerubahanBadge(uploadedMatch.perubahan) : '-'}
                      </td>
                    )}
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
                        onClick={() => onTindakLanjutiRapor(item.indikator)}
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
      )}

      {/* VIEW B: SELURUH INDIKATOR & SUB-INDIKATOR FILE RAPOR */}
      {viewMode === 'all' && uploadedRapor && (
        <div className="space-y-3">
          {/* Toolbar Pencarian & Filter Capaian */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Cari kode atau nama indikator Rapor Pendidikan"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setAllPage(1);
                }}
                placeholder="Cari kode (mis. D.1.1, E.7.6) atau nama indikator..."
                className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter capaian indikator Rapor Pendidikan"
                value={capaianFilter}
                onChange={(e) => {
                  setCapaianFilter(e.target.value as 'ALL' | UploadedRaporCapaian);
                  setAllPage(1);
                }}
                className="glass-input px-3 py-2 rounded-xl text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Capaian ({uploadedRapor.entries.length})</option>
                <option value="Kurang">Kurang ({uploadedSummary?.kurang ?? 0})</option>
                <option value="Sedang">Sedang ({uploadedSummary?.sedang ?? 0})</option>
                <option value="Baik">Baik ({uploadedSummary?.baik ?? 0})</option>
                <option value="Tidak Tersedia">
                  Tidak Tersedia ({uploadedSummary?.tidakTersedia ?? 0})
                </option>
              </select>
            </div>
          </div>

          <div className="glass-table-wrap rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="bg-white/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  <th className="py-3 px-3 text-center w-20 border-r border-slate-200/60">Kode</th>
                  <th className="py-3 px-4 border-r border-slate-200/60">Indikator / Sub-Indikator</th>
                  <th className="py-3 px-3 text-center w-32 border-r border-slate-200/60">Capaian</th>
                  <th className="py-3 px-3 text-center w-24 border-r border-slate-200/60">
                    Skor {uploadedRapor.tahunRapor}
                  </th>
                  <th className="py-3 px-3 text-center w-32 border-r border-slate-200/60">
                    Perubahan
                  </th>
                  <th className="py-3 px-3 text-center w-24 border-r border-slate-200/60">
                    Tahun Lalu
                  </th>
                  <th className="py-3 px-3 w-44 border-r border-slate-200/60">Peringkat</th>
                  <th className="py-3 px-3 text-center w-32">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-xs">
                {allPagination.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-400">
                      Tidak ada indikator yang cocok dengan pencarian atau filter capaian.
                    </td>
                  </tr>
                ) : (
                  allPagination.items.map((entry) => {
                    const labelForRkt = `${entry.kode} ${entry.indikator}`;
                    const hasRkt = isRaporIndicatorInRkt(
                      entry.kode,
                      labelForRkt,
                      school.rktList
                    );
                    return (
                      <tr key={entry.kode} className="hover:bg-white/75 transition align-top">
                        <td className="py-3 px-3 text-center font-mono font-extrabold text-blue-700 border-r border-slate-200/60 whitespace-nowrap">
                          {entry.kode}
                        </td>
                        <td className="py-3 px-4 border-r border-slate-200/60">
                          <p className="font-bold text-slate-900 leading-snug">{entry.indikator}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            Sumber: {entry.sumberData}
                            {hasRkt && (
                              <span className="ml-2 text-emerald-700 font-bold">· Sudah di RKT</span>
                            )}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-200/60">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap ${CAPAIAN_BADGE_STYLES[entry.capaian]}`}
                          >
                            {entry.capaian}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-extrabold text-slate-900 border-r border-slate-200/60 whitespace-nowrap">
                          {entry.skorLabel}
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-200/60 whitespace-nowrap">
                          {renderPerubahanBadge(entry.perubahan)}
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-200/60 whitespace-nowrap">
                          {entry.skorTahunLalu === 'Tidak Tersedia' || entry.skorTahunLalu === '-' ? (
                            <span className="text-[11px] font-medium text-slate-400">
                              {entry.skorTahunLalu}
                            </span>
                          ) : (
                            <span className="font-mono font-semibold text-slate-700">
                              {entry.skorTahunLalu}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[11px] text-slate-600 border-r border-slate-200/60 leading-snug">
                          <div>
                            <span className="text-slate-400">Kab:</span> {entry.peringkatKabKota}
                          </div>
                          <div>
                            <span className="text-slate-400">Nas:</span> {entry.peringkatNasional}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => onTindakLanjutiRapor(labelForRkt)}
                            aria-label={`Tindak lanjuti ${entry.kode} ${entry.indikator} ke RKT`}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>+ Ke RKT</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={allPagination.currentPage}
            totalPages={allPagination.totalPages}
            totalItems={allPagination.totalItems}
            pageSize={allPageSize}
            startIndex={allPagination.startIndex}
            endIndex={allPagination.endIndex}
            itemLabel="indikator"
            onPageChange={setAllPage}
            onPageSizeChange={(size) => {
              setAllPageSize(size);
              setAllPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
};
