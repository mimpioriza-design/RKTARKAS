import React, { useEffect, useState } from 'react';
import { Wand2, X } from 'lucide-react';
import { PBD_BREAKDOWN_DB } from '../data/pbdBreakdown';
import type { ButuhBiayaValue, RktItem } from '../types/pbd';
import { BLUEPRINT_LIMITS } from '../utils/pbdLogic';

interface RktModalProps {
  isOpen: boolean;
  editingItem: RktItem | null;
  prefillIndikator?: string;
  onClose: () => void;
  onSave: (item: Omit<RktItem, 'id'>, editId: string | null) => void;
}

export const RktModal: React.FC<RktModalProps> = ({
  isOpen,
  editingItem,
  prefillIndikator = '',
  onClose,
  onSave,
}) => {
  const [wizardIndikator, setWizardIndikator] = useState('');
  const [wizardPaketIdx, setWizardPaketIdx] = useState('');
  const [identifikasi, setIdentifikasi] = useState('');
  const [akarMasalah, setAkarMasalah] = useState('');
  const [kegiatanBenahi, setKegiatanBenahi] = useState('');
  const [implementasi, setImplementasi] = useState('');
  const [butuhBiaya, setButuhBiaya] = useState<ButuhBiayaValue>('Ya');

  useEffect(() => {
    if (!isOpen) return;

    if (editingItem) {
      setWizardIndikator('');
      setWizardPaketIdx('');
      setIdentifikasi(editingItem.identifikasi);
      setAkarMasalah(editingItem.akarMasalah);
      setKegiatanBenahi(editingItem.kegiatanBenahi);
      setImplementasi(editingItem.implementasi);
      setButuhBiaya(editingItem.butuhBiaya);
    } else if (prefillIndikator) {
      const exactEntry = PBD_BREAKDOWN_DB.find(
        (p) =>
          p.indikator.toLowerCase() === prefillIndikator.toLowerCase() ||
          prefillIndikator.toLowerCase().startsWith(`${p.kodeIndikator.toLowerCase()} `)
      );
      if (exactEntry && exactEntry.paket.length > 0) {
        const pk = exactEntry.paket[0];
        setWizardIndikator(exactEntry.indikator);
        setWizardPaketIdx('0');
        setIdentifikasi(exactEntry.indikator);
        setAkarMasalah(pk.akarMasalah);
        setKegiatanBenahi(pk.kegiatanBenahi);
        setImplementasi(pk.implementasi);
        setButuhBiaya(pk.butuhBiaya);
      } else {
        // Check if sub-indicator belongs to a priority parent (e.g. D.1.1 -> D.1)
        const parentEntry = PBD_BREAKDOWN_DB.find((p) =>
          prefillIndikator.toLowerCase().startsWith(`${p.kodeIndikator.toLowerCase()}.`)
        );
        setWizardIndikator(parentEntry ? parentEntry.indikator : '');
        setWizardPaketIdx('');
        setIdentifikasi(prefillIndikator);
        setAkarMasalah(parentEntry ? prefillIndikator : '');
        setKegiatanBenahi('');
        setImplementasi('');
        setButuhBiaya('Ya');
      }
    } else {
      setWizardIndikator('');
      setWizardPaketIdx('');
      setIdentifikasi('');
      setAkarMasalah('');
      setKegiatanBenahi('');
      setImplementasi('');
      setButuhBiaya('Ya');
    }
  }, [isOpen, editingItem, prefillIndikator]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedEntry = PBD_BREAKDOWN_DB.find((p) => p.indikator === wizardIndikator);

  const handleWizardIndikatorChange = (val: string) => {
    setWizardIndikator(val);
    setWizardPaketIdx('');
  };

  const handleWizardPaketChange = (idxStr: string) => {
    setWizardPaketIdx(idxStr);
    if (!selectedEntry || idxStr === '') return;
    const pk = selectedEntry.paket[Number(idxStr)];
    if (!pk) return;
    setIdentifikasi(selectedEntry.indikator);
    setAkarMasalah(pk.akarMasalah);
    setKegiatanBenahi(pk.kegiatanBenahi);
    setImplementasi(pk.implementasi);
    setButuhBiaya(pk.butuhBiaya);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !identifikasi.trim() ||
      !akarMasalah.trim() ||
      !kegiatanBenahi.trim() ||
      !implementasi.trim()
    ) {
      return;
    }
    onSave(
      {
        identifikasi: identifikasi.trim().slice(0, BLUEPRINT_LIMITS.identifikasi),
        akarMasalah: akarMasalah.trim().slice(0, BLUEPRINT_LIMITS.akarMasalah),
        kegiatanBenahi: kegiatanBenahi.trim().slice(0, BLUEPRINT_LIMITS.kegiatanBenahi),
        implementasi: implementasi.trim().slice(0, BLUEPRINT_LIMITS.implementasi),
        butuhBiaya,
      },
      editingItem ? editingItem.id : null
    );
  };

  const modalTitle = editingItem
    ? 'Edit Kegiatan RKT'
    : prefillIndikator
      ? 'Tambah Kegiatan RKT dari Rapor Pendidikan'
      : 'Tambah Kegiatan RKT';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rkt-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-modal w-full max-w-2xl rounded-3xl p-6 sm:p-7 max-h-[93vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 mb-4">
          <div>
            <h3 id="rkt-modal-title" className="text-base font-extrabold text-slate-900">
              {modalTitle}
            </h3>
            <p className="text-[11px] text-slate-500">
              Gunakan Asisten Breakdown PBD untuk mengisi otomatis atau sesuaikan secara manual
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal RKT"
            className="p-2 rounded-xl hover:bg-slate-200/60 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Asisten Breakdown RKT Otomatis */}
        <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-300/60 mb-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-blue-900">
            <Wand2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>Asisten Breakdown Otomatis (Bantu Pengisian Kepsek &amp; Operator)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="rkt-wizard-indikator"
                className="block text-[11px] font-bold text-slate-700 mb-1"
              >
                A. Pilih Indikator Rapor Pendidikan
              </label>
              <select
                id="rkt-wizard-indikator"
                value={wizardIndikator}
                onChange={(e) => handleWizardIndikatorChange(e.target.value)}
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-800"
              >
                <option value="">-- Pilih Indikator Prioritas --</option>
                {PBD_BREAKDOWN_DB.map((item) => (
                  <option key={item.kodeIndikator} value={item.indikator}>
                    {item.indikator}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="rkt-wizard-paket"
                className="block text-[11px] font-bold text-slate-700 mb-1"
              >
                B. Pilih Paket Akar Masalah &amp; Solusi Benahi
              </label>
              <select
                id="rkt-wizard-paket"
                value={wizardPaketIdx}
                onChange={(e) => handleWizardPaketChange(e.target.value)}
                className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-800"
              >
                <option value="">
                  {selectedEntry
                    ? '-- Pilih Paket Akar Masalah & Benahi --'
                    : '-- Pilih Indikator Terlebih Dahulu --'}
                </option>
                {selectedEntry?.paket.map((pk, idx) => (
                  <option key={pk.judul} value={String(idx)}>
                    {pk.judul} ({pk.butuhBiaya === 'Ya' ? 'Butuh Biaya' : 'Non-Biaya'})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-[11px] text-blue-800/80">
            Memilih paket di atas akan langsung mengisi kolom 1 sampai 5 di bawah ini. Anda tetap
            bebas mengedit teksnya.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="rkt-identifikasi"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              1. Identifikasi (Indikator Prioritas Rapor Pendidikan)
            </label>
            <input
              id="rkt-identifikasi"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.identifikasi}
              value={identifikasi}
              onChange={(e) => setIdentifikasi(e.target.value)}
              placeholder="Contoh: A.1 Kemampuan Literasi"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold"
            />
          </div>

          <div>
            <label htmlFor="rkt-akar" className="block text-xs font-bold text-slate-700 mb-1">
              2. Akar Masalah (Sub-indikator yang perlu dibenahi)
            </label>
            <input
              id="rkt-akar"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.akarMasalah}
              value={akarMasalah}
              onChange={(e) => setAkarMasalah(e.target.value)}
              placeholder="Contoh: Kompetensi membaca teks informasi masih rendah"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
            />
          </div>

          <div>
            <label htmlFor="rkt-benahi" className="block text-xs font-bold text-slate-700 mb-1">
              3. Kegiatan Benahi
            </label>
            <input
              id="rkt-benahi"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.kegiatanBenahi}
              value={kegiatanBenahi}
              onChange={(e) => setKegiatanBenahi(e.target.value)}
              placeholder="Contoh: Peningkatan kompetensi guru dan pengadaan buku bacaan bermutu"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold"
            />
          </div>

          <div>
            <label
              htmlFor="rkt-implementasi"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              4. Penjelasan Implementasi Kegiatan
            </label>
            <textarea
              id="rkt-implementasi"
              rows={3}
              required
              maxLength={BLUEPRINT_LIMITS.implementasi}
              value={implementasi}
              onChange={(e) => setImplementasi(e.target.value)}
              placeholder="Jelaskan langkah pelaksanaan kegiatan di sekolah..."
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
            />
          </div>

          <div>
            <label htmlFor="rkt-biaya" className="block text-xs font-bold text-slate-700 mb-1">
              5. Apakah Membutuhkan Biaya?
            </label>
            <select
              id="rkt-biaya"
              value={butuhBiaya}
              onChange={(e) => setButuhBiaya(e.target.value === 'Tidak' ? 'Tidak' : 'Ya')}
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold"
            >
              <option value="Ya">Ya (Membutuhkan Anggaran ARKAS)</option>
              <option value="Tidak">Tidak (Non-Biaya / Optimalisasi Kombel)</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/70">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white/80 hover:bg-white text-xs font-bold text-slate-600 border border-slate-200 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md cursor-pointer"
            >
              Simpan RKT
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
