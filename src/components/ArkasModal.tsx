import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Plus,
  Search,
  SearchCheck,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  ARKAS_CATALOG,
  ARKAS_QUICK_FILTERS,
  SNP_OPTIONS,
} from '../data/arkasCatalog';
import type { ArkasItem, RktItem, SnpCategory } from '../types/pbd';
import {
  type ArkasMonthAllocation,
  BLUEPRINT_LIMITS,
  COMMON_SATUAN_OPTIONS,
  MONTH_NAMES_ID,
  type PageSizeOption,
  buildArkasEntriesFromAllocations,
  calculateAllocationsTotal,
  calculateArkasSubtotal,
  evaluateArkasDraftAgainstPagu,
  filterArkasCatalog,
  formatRupiah,
  getNextAvailableMonth,
  paginateItems,
  parseMonthsFromBulan,
  suggestArkasCodeFromBenahi,
} from '../utils/pbdLogic';
import { TablePagination } from './TablePagination';

interface ArkasModalProps {
  isOpen: boolean;
  editingItem: ArkasItem | null;
  prefillBenahi?: string;
  rktList: RktItem[];
  paguBos: number;
  existingArkasList: ArkasItem[];
  onClose: () => void;
  onSave: (entries: Array<Omit<ArkasItem, 'id'>>, editId: string | null) => void;
}

const QUICK_FILTER_STYLES: Record<string, string> = {
  blue: 'bg-blue-500/10 hover:bg-blue-500/20 text-blue-700',
  indigo: 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700',
  emerald: 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700',
  amber: 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-800',
  purple: 'bg-purple-500/10 hover:bg-purple-500/20 text-purple-700',
  rose: 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700',
  slate: 'bg-slate-200/70 hover:bg-slate-300/70 text-slate-700',
};

function makeAllocationId(): string {
  return `alloc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const ArkasModal: React.FC<ArkasModalProps> = ({
  isOpen,
  editingItem,
  prefillBenahi = '',
  rktList,
  paguBos,
  existingArkasList,
  onClose,
  onSave,
}) => {
  const [kegiatanBenahi, setKegiatanBenahi] = useState('');
  const [selectedKode, setSelectedKode] = useState('03.03.02');
  const [snpFilter, setSnpFilter] = useState<'ALL' | SnpCategory>('ALL');
  const [refSearch, setRefSearch] = useState('');
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPageSize, setCatalogPageSize] = useState<PageSizeOption>(10);
  const [uraian, setUraian] = useState('');
  const [hargaSatuan, setHargaSatuan] = useState<number>(55000);
  const [allocations, setAllocations] = useState<ArkasMonthAllocation[]>([
    { id: 'alloc-init', bulan: 'Januari', jumlah: 1, satuan: 'Rim' },
  ]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSnpFilter('ALL');
    setRefSearch('');
    setCatalogPage(1);
    setFormError('');

    if (editingItem) {
      setKegiatanBenahi(editingItem.kegiatanBenahi);
      const matched = ARKAS_CATALOG.find((c) => c.kode === editingItem.kodeArkas) || ARKAS_CATALOG[0];
      setSelectedKode(matched.kode);
      setUraian(editingItem.uraian);
      setHargaSatuan(editingItem.hargaSatuan);
      const parsedMonths = parseMonthsFromBulan(editingItem.bulan);
      if (parsedMonths.length > 0) {
        setAllocations(
          parsedMonths.map((bulan, idx) => ({
            id: `alloc-edit-${idx}`,
            bulan,
            jumlah: editingItem.jumlah,
            satuan: editingItem.satuan || 'Paket',
          }))
        );
      } else {
        setAllocations([
          {
            id: 'alloc-edit-0',
            bulan: 'Januari',
            jumlah: editingItem.jumlah,
            satuan: editingItem.satuan || 'Paket',
          },
        ]);
      }
    } else {
      setKegiatanBenahi(prefillBenahi);
      setSelectedKode(prefillBenahi ? suggestArkasCodeFromBenahi(prefillBenahi) : '03.03.02');
      setUraian('');
      setHargaSatuan(55000);
      setAllocations([{ id: makeAllocationId(), bulan: 'Januari', jumlah: 1, satuan: 'Paket' }]);
    }
  }, [isOpen, editingItem, prefillBenahi]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const filteredCatalog = useMemo(
    () => filterArkasCatalog(ARKAS_CATALOG, snpFilter, refSearch),
    [snpFilter, refSearch]
  );

  const catalogPagination = useMemo(
    () => paginateItems(filteredCatalog, catalogPage, catalogPageSize),
    [filteredCatalog, catalogPage, catalogPageSize]
  );

  const selectedRef = useMemo(
    () => ARKAS_CATALOG.find((c) => c.kode === selectedKode) || ARKAS_CATALOG[0],
    [selectedKode]
  );

  if (!isOpen) return null;

  const totalBudget = calculateAllocationsTotal(allocations, hargaSatuan);
  const nextAvailableMonth = getNextAvailableMonth(allocations);
  const usedMonthSet = new Set(allocations.map((a) => a.bulan));
  const paguCheck = evaluateArkasDraftAgainstPagu(
    paguBos,
    existingArkasList,
    totalBudget,
    editingItem ? editingItem.id : null
  );
  const usedBarPct =
    paguCheck.paguBos > 0
      ? Math.min(100, (paguCheck.usedExcludingEdited / paguCheck.paguBos) * 100)
      : 0;
  const draftBarPct =
    paguCheck.paguBos > 0
      ? Math.min(100 - usedBarPct, (paguCheck.draftTotal / paguCheck.paguBos) * 100)
      : 0;

  const handleBenahiInput = (val: string) => {
    setKegiatanBenahi(val);
    if (val.trim()) {
      setSelectedKode(suggestArkasCodeFromBenahi(val));
    }
  };

  const handleAddMonthCard = () => {
    setFormError('');
    if (!nextAvailableMonth) return;
    const lastCard = allocations[allocations.length - 1];
    setAllocations((prev) => [
      ...prev,
      {
        id: makeAllocationId(),
        bulan: nextAvailableMonth,
        jumlah: lastCard?.jumlah && lastCard.jumlah > 0 ? lastCard.jumlah : 1,
        satuan: lastCard?.satuan || 'Paket',
      },
    ]);
  };

  const handleFillAll12Months = () => {
    setFormError('');
    const templateCard = allocations[0];
    const defaultJumlah = templateCard?.jumlah && templateCard.jumlah > 0 ? templateCard.jumlah : 1;
    const defaultSatuan = templateCard?.satuan?.trim() || 'Paket';
    const existingByMonth = new Map(allocations.map((a) => [a.bulan, a]));

    setAllocations(
      MONTH_NAMES_ID.map((bulan) => {
        const existing = existingByMonth.get(bulan);
        if (existing) return existing;
        return {
          id: makeAllocationId(),
          bulan,
          jumlah: defaultJumlah,
          satuan: defaultSatuan,
        };
      })
    );
  };

  const handleUpdateAllocation = (
    cardId: string,
    patch: Partial<Omit<ArkasMonthAllocation, 'id'>>
  ) => {
    setFormError('');
    setAllocations((prev) => prev.map((a) => (a.id === cardId ? { ...a, ...patch } : a)));
  };

  const handleRemoveAllocation = (cardId: string) => {
    if (allocations.length <= 1) return;
    setFormError('');
    setAllocations((prev) => prev.filter((a) => a.id !== cardId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kegiatanBenahi.trim() || !uraian.trim()) {
      setFormError('Lengkapi Kegiatan Benahi dan Uraian Barang / Jasa terlebih dahulu.');
      return;
    }

    const entries = buildArkasEntriesFromAllocations(
      {
        kegiatanBenahi,
        kodeArkas: selectedRef.kode,
        kegiatanArkas: selectedRef.uraian,
        uraian,
        hargaSatuan,
      },
      allocations
    );

    if (entries.length === 0) {
      setFormError('Pastikan minimal 1 bulan memiliki Jumlah (>= 1) dan Satuan yang diisi.');
      return;
    }

    if (paguCheck.exceedsPagu) {
      setFormError(
        `Nominal melebihi Pagu BOS Dinas sebesar ${formatRupiah(paguCheck.exceedsBy)}. Maksimal anggaran tersisa yang boleh diinput: ${formatRupiah(Math.max(0, paguCheck.availableForThisInput))}.`
      );
      return;
    }

    onSave(entries, editingItem ? editingItem.id : null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="arkas-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-modal w-full max-w-4xl rounded-3xl p-6 sm:p-7 max-h-[94vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 mb-4">
          <div>
            <h3 id="arkas-modal-title" className="text-base font-extrabold text-slate-900">
              {editingItem ? 'Edit Item Belanja ARKAS' : 'Tambah Item Belanja ARKAS'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Pilih kode kegiatan BOS, isi uraian &amp; harga satuan, lalu tentukan bulan beserta
              kuantitas per bulannya
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal ARKAS"
            className="p-2 rounded-xl hover:bg-slate-200/60 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Langkah 1: Kegiatan Benahi */}
          <div>
            <label
              htmlFor="arkas-benahi"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              1. Kegiatan Benahi (Terkait RKT)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                aria-label="Pilih Kegiatan Benahi dari RKT"
                value={rktList.some((r) => r.kegiatanBenahi === kegiatanBenahi) ? kegiatanBenahi : ''}
                onChange={(e) => {
                  if (e.target.value) handleBenahiInput(e.target.value);
                }}
                className="glass-input px-3 py-2.5 rounded-xl text-xs font-medium"
              >
                <option value="">-- Pilih dari Daftar RKT --</option>
                {rktList.map((r) => (
                  <option key={r.id} value={r.kegiatanBenahi}>
                    {r.kegiatanBenahi}
                  </option>
                ))}
              </select>
              <input
                id="arkas-benahi"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.kegiatanBenahi}
                value={kegiatanBenahi}
                onChange={(e) => handleBenahiInput(e.target.value)}
                placeholder="Atau ketik kegiatan benahi..."
                className="glass-input px-3.5 py-2.5 rounded-xl text-xs"
              />
            </div>
          </div>

          {/* Langkah 2: Pencarian & Pemilihan Kode Referensi ARKAS BOS */}
          <div className="p-4 rounded-2xl bg-white/75 border border-slate-200/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label
                htmlFor="arkas-ref-search"
                className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5"
              >
                <SearchCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>2. Kegiatan &amp; Rekening Belanja ARKAS BOS</span>
              </label>
              <select
                aria-label="Filter Standar Nasional Pendidikan"
                value={snpFilter}
                onChange={(e) => {
                  setSnpFilter(e.target.value as 'ALL' | SnpCategory);
                  setCatalogPage(1);
                }}
                className="glass-input px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-700"
              >
                {SNP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ARKAS_QUICK_FILTERS.map((qf) => (
                <button
                  key={qf.label}
                  type="button"
                  onClick={() => {
                    setRefSearch(qf.keyword);
                    setCatalogPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${QUICK_FILTER_STYLES[qf.tone]}`}
                >
                  {qf.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="arkas-ref-search"
                type="text"
                value={refSearch}
                onChange={(e) => {
                  setRefSearch(e.target.value);
                  setCatalogPage(1);
                }}
                placeholder="Cari kegiatan atau kode BOS (misal: 06.05.08, ATK, buku, laptop, listrik)..."
                className="glass-input w-full pl-9 pr-3.5 py-2 rounded-xl text-xs"
              />
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white overflow-hidden">
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-200/60">
                {catalogPagination.items.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    Kode kegiatan tidak ditemukan. Coba kata kunci lain.
                  </div>
                ) : (
                  catalogPagination.items.map((item) => {
                    const isSelected = item.kode === selectedRef.kode;
                    return (
                      <button
                        key={item.kode}
                        type="button"
                        onClick={() => setSelectedKode(item.kode)}
                        className={`w-full text-left px-3.5 py-2 flex items-start justify-between gap-3 transition cursor-pointer ${
                          isSelected ? 'bg-emerald-500/15' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-mono text-[11px] font-extrabold px-1.5 py-0.5 rounded ${
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              {item.kode}
                            </span>
                            <span className="text-[10px] font-bold uppercase text-slate-500">
                              {item.snp} · {item.komponen}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-800 mt-0.5 leading-snug">
                            {item.uraian}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-bold shrink-0 mt-1 ${
                            isSelected ? 'text-emerald-700' : 'text-blue-600'
                          }`}
                        >
                          {isSelected ? 'Terpilih' : 'Pilih'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              <TablePagination
                totalItems={catalogPagination.totalItems}
                currentPage={catalogPagination.currentPage}
                totalPages={catalogPagination.totalPages}
                pageSize={catalogPageSize}
                startIndex={catalogPagination.startIndex}
                endIndex={catalogPagination.endIndex}
                onPageChange={setCatalogPage}
                onPageSizeChange={(size) => {
                  setCatalogPageSize(size);
                  setCatalogPage(1);
                }}
                itemLabel="kode BOS"
                compact
              />
            </div>

            <div className="p-2.5 px-3 rounded-xl bg-emerald-500/12 border border-emerald-400/50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded bg-emerald-600 text-white">
                    {selectedRef.kode}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-800 truncate">
                    {selectedRef.komponen}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                  {selectedRef.uraian}
                </p>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            </div>
          </div>

          {/* Korelasi Pagu Anggaran BOS (Dinas) */}
          {paguCheck.paguBos > 0 ? (
            <div
              data-testid="arkas-pagu-panel"
              className={`p-3.5 sm:p-4 rounded-2xl border space-y-2.5 transition ${
                paguCheck.exceedsPagu
                  ? 'bg-rose-50/95 border-rose-300'
                  : paguCheck.projectedSisa === 0
                    ? 'bg-emerald-50/90 border-emerald-300'
                    : 'bg-blue-50/75 border-blue-200/90'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      paguCheck.exceedsPagu
                        ? 'bg-rose-600 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {paguCheck.exceedsPagu ? (
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Wallet className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">
                      Korelasi Pagu Anggaran BOS (Dinas)
                    </p>
                    <p className="text-[10px] text-slate-600">
                      Patokan batas maksimal anggaran yang boleh dikeluarkan pada ARKAS
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold font-mono ${
                    paguCheck.exceedsPagu
                      ? 'bg-rose-600 text-white'
                      : paguCheck.projectedPercent >= 85
                        ? 'bg-amber-500/20 text-amber-900 border border-amber-300'
                        : 'bg-emerald-500/20 text-emerald-900 border border-emerald-300'
                  }`}
                >
                  Proyeksi Serapan: {paguCheck.projectedPercent}%
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/80">
                  <span className="block text-[10px] font-semibold text-slate-500">
                    Pagu BOS Dinas
                  </span>
                  <span className="font-mono font-extrabold text-slate-900">
                    {formatRupiah(paguCheck.paguBos)}
                  </span>
                </div>
                <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/80">
                  <span className="block text-[10px] font-semibold text-slate-500">
                    Sudah Dianggarkan
                  </span>
                  <span className="font-mono font-bold text-slate-700">
                    {formatRupiah(paguCheck.usedExcludingEdited)}
                  </span>
                </div>
                <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/80">
                  <span className="block text-[10px] font-semibold text-slate-500">
                    Input Item Ini
                  </span>
                  <span
                    className={`font-mono font-extrabold ${
                      paguCheck.exceedsPagu ? 'text-rose-700' : 'text-blue-700'
                    }`}
                  >
                    + {formatRupiah(paguCheck.draftTotal)}
                  </span>
                </div>
                <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/80">
                  <span className="block text-[10px] font-semibold text-slate-500">
                    {paguCheck.exceedsPagu ? 'Melebihi Pagu' : 'Sisa Pagu Setelah Disimpan'}
                  </span>
                  <span
                    className={`font-mono font-extrabold ${
                      paguCheck.exceedsPagu ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {paguCheck.exceedsPagu
                      ? `-${formatRupiah(paguCheck.exceedsBy)}`
                      : formatRupiah(paguCheck.projectedSisa)}
                  </span>
                </div>
              </div>

              {/* Stacked Progress Bar */}
              <div className="w-full h-2.5 bg-white/90 rounded-full overflow-hidden border border-slate-200/80 flex">
                <div
                  className="h-full bg-slate-500 transition-all duration-200"
                  style={{ width: `${usedBarPct}%` }}
                  title={`Sudah dianggarkan: ${formatRupiah(paguCheck.usedExcludingEdited)}`}
                />
                <div
                  className={`h-full transition-all duration-200 ${
                    paguCheck.exceedsPagu ? 'bg-rose-600' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${draftBarPct}%` }}
                  title={`Input item ini: ${formatRupiah(paguCheck.draftTotal)}`}
                />
              </div>

              {paguCheck.exceedsPagu ? (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Anggaran melebihi Pagu BOS Dinas sebesar{' '}
                    <span className="font-mono underline">
                      {formatRupiah(paguCheck.exceedsBy)}
                    </span>
                    ! Maksimal nominal yang masih boleh dianggarkan:{' '}
                    <span className="font-mono">
                      {formatRupiah(Math.max(0, paguCheck.availableForThisInput))}
                    </span>
                    . Kurangi jumlah/harga satuan agar bisa disimpan.
                  </span>
                </div>
              ) : (
                <p className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>
                    {paguCheck.projectedSisa === 0
                      ? 'Tepat 100% Pagu BOS Dinas — seluruh dana BOS teralokasikan.'
                      : `Sesuai patokan Pagu BOS Dinas. Sisa anggaran tersedia setelah disimpan: ${formatRupiah(paguCheck.projectedSisa)}.`}
                  </span>
                </p>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-100/80 border border-slate-200/90 text-[11px] text-slate-600 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              <span>
                Pagu Anggaran BOS dari Dinas belum ditetapkan. Atur Pagu BOS di bagian{' '}
                <strong>Identitas Sekolah</strong> atau <strong>Panel Admin</strong> untuk
                mengaktifkan patokan batas anggaran otomatis.
              </span>
            </div>
          )}

          {/* Langkah 3: Kartu Uraian, Harga Satuan & Dianggarkan untuk Bulan (Gaya Resmi ARKAS) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/95 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-8">
                <label
                  htmlFor="arkas-uraian"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Uraian
                </label>
                <input
                  id="arkas-uraian"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.uraian}
                  value={uraian}
                  onChange={(e) => setUraian(e.target.value)}
                  placeholder="Contoh: Kertas HVS A4 70gr / Buku Pengayaan Perpustakaan"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none text-xs text-slate-900 font-medium"
                />
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="arkas-harga"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Harga Satuan yang Dianggarkan
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="arkas-harga"
                    type="number"
                    min={0}
                    max={10000000000}
                    step={100}
                    required
                    value={hargaSatuan}
                    onChange={(e) => setHargaSatuan(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none text-xs font-mono font-bold text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Header Bagian Dianggarkan untuk Bulan + Total Anggaran */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold text-slate-800">
                  Dianggarkan untuk Bulan
                </span>
                {allocations.length < MONTH_NAMES_ID.length && (
                  <button
                    type="button"
                    onClick={handleFillAll12Months}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Isi Semua 12 Bulan</span>
                  </button>
                )}
              </div>
              <span className="text-xs font-extrabold text-slate-900 font-mono">
                Total Anggaran: <span className="text-emerald-700">{formatRupiah(totalBudget)}</span>
              </span>
            </div>

            {/* Datalist pilihan satuan umum */}
            <datalist id="arkas-satuan-options">
              {COMMON_SATUAN_OPTIONS.map((unit) => (
                <option key={unit} value={unit} />
              ))}
            </datalist>

            {/* Grid 2 Kolom Kartu Bulan + Tombol + Tambah Bulan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {allocations.map((card, idx) => {
                const cardSubtotal = calculateArkasSubtotal(card.jumlah, hargaSatuan);
                const availableMonthsForCard = MONTH_NAMES_ID.filter(
                  (m) => m === card.bulan || !usedMonthSet.has(m)
                );

                return (
                  <div
                    key={card.id}
                    data-month-card={card.bulan}
                    className="rounded-xl border border-slate-300/90 bg-slate-50/40 p-3.5 space-y-3"
                  >
                    {/* Baris Atas Kartu: Dropdown Bulan + Subtotal + Hapus */}
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <select
                        aria-label={`Pilih bulan kartu ke-${idx + 1}`}
                        value={card.bulan}
                        onChange={(e) =>
                          handleUpdateAllocation(card.id, { bulan: e.target.value })
                        }
                        className="bg-transparent text-xs font-extrabold text-slate-900 pr-2 py-0.5 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
                      >
                        {availableMonthsForCard.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-extrabold text-slate-900 tabular-nums">
                          {formatRupiah(cardSubtotal)}
                        </span>
                        {allocations.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAllocation(card.id)}
                            aria-label={`Hapus bulan ${card.bulan}`}
                            title={`Hapus bulan ${card.bulan}`}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Baris Bawah Kartu: Jumlah + Satuan */}
                    <div className="grid grid-cols-[100px_1fr] gap-2.5">
                      <div>
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          required
                          aria-label={`Jumlah bulan ${card.bulan}`}
                          placeholder="Jumlah"
                          value={card.jumlah || ''}
                          onChange={(e) =>
                            handleUpdateAllocation(card.id, {
                              jumlah: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none text-xs font-mono font-bold text-slate-900"
                        />
                      </div>

                      <div className="relative">
                        <Search
                          className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          list="arkas-satuan-options"
                          required
                          maxLength={BLUEPRINT_LIMITS.satuan}
                          aria-label={`Satuan bulan ${card.bulan}`}
                          placeholder="Satuan (Rim / Paket / Buah)"
                          value={card.satuan}
                          onChange={(e) =>
                            handleUpdateAllocation(card.id, { satuan: e.target.value })
                          }
                          className="w-full pl-8 pr-3 py-2 rounded-lg bg-white border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none text-xs font-medium text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Kartu Putus-Putus + Tambah Bulan */}
              {nextAvailableMonth && (
                <button
                  type="button"
                  onClick={handleAddMonthCard}
                  className="min-h-[106px] rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 text-slate-600 hover:text-blue-700 flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tambah Bulan</span>
                </button>
              )}
            </div>

            {formError && (
              <p role="alert" className="text-xs font-bold text-rose-600">
                {formError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200/70">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 border border-slate-300 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={paguCheck.exceedsPagu}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-rose-300 disabled:text-rose-900 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer transition"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {paguCheck.exceedsPagu
                  ? 'Melebihi Pagu BOS Dinas'
                  : editingItem
                    ? allocations.length > 1
                      ? `Simpan Perubahan (${allocations.length} Bulan)`
                      : 'Simpan Perubahan'
                    : allocations.length > 1
                      ? `Masukkan ke Anggaran (${allocations.length} Bulan)`
                      : 'Masukkan ke Anggaran'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
