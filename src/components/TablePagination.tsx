import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZE_OPTIONS, type PageSizeOption } from '../utils/pbdLogic';

interface TablePaginationProps {
  totalItems: number;
  currentPage: number;
  totalPages: number;
  pageSize: PageSizeOption;
  startIndex: number;
  endIndex: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: PageSizeOption) => void;
  itemLabel?: string;
  compact?: boolean;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  totalItems,
  currentPage,
  totalPages,
  pageSize,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'data',
  compact = false,
}) => {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-slate-200/70 bg-white/60 ${
        compact ? 'px-3 py-2 text-[11px]' : 'px-4 py-3 text-xs'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2.5 text-slate-600">
        <label className="inline-flex items-center gap-1.5 font-semibold">
          <span>Tampilkan</span>
          <select
            aria-label={`Jumlah baris per halaman (${itemLabel})`}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as PageSizeOption)}
            className={`glass-input rounded-lg font-bold text-slate-800 cursor-pointer ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
            }`}
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <span>baris</span>
        </label>
        <span className="text-slate-400 hidden sm:inline">·</span>
        <span className="tabular-nums text-slate-500 font-medium">
          {totalItems === 0
            ? `Menampilkan 0 ${itemLabel}`
            : `Menampilkan ${startIndex}–${endIndex} dari ${totalItems} ${itemLabel}`}
        </span>
      </div>

      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Halaman sebelumnya"
          className={`inline-flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white/90 hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed font-bold text-slate-700 transition cursor-pointer whitespace-nowrap ${
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Sebelumnya</span>
        </button>

        <span
          className={`font-bold text-slate-700 tabular-nums whitespace-nowrap ${
            compact ? 'px-1.5 text-[11px]' : 'px-2 text-xs'
          }`}
        >
          Hal {currentPage} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Halaman berikutnya"
          className={`inline-flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white/90 hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed font-bold text-slate-700 transition cursor-pointer whitespace-nowrap ${
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
          }`}
        >
          <span>Berikutnya</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
