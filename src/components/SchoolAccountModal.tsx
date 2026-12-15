import React, { useEffect, useState } from 'react';
import { ImagePlus, Trash2, Wallet, X } from 'lucide-react';
import type { SchoolData } from '../types/pbd';
import { compressLogoFileToDataUrl } from '../utils/logoHelper';
import { BLUEPRINT_LIMITS, formatRupiah, sanitizePaguBos } from '../utils/pbdLogic';

interface SchoolAccountModalProps {
  isOpen: boolean;
  editingSchool: SchoolData | null;
  onClose: () => void;
  onSave: (
    payload: {
      namaSekolah: string;
      npsn: string;
      username: string;
      password: string;
      paguBos: number;
      logoUrl: string;
    },
    editId: string | null
  ) => void;
}

export const SchoolAccountModal: React.FC<SchoolAccountModalProps> = ({
  isOpen,
  editingSchool,
  onClose,
  onSave,
}) => {
  const [namaSekolah, setNamaSekolah] = useState('');
  const [npsn, setNpsn] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [paguBos, setPaguBos] = useState<number>(0);
  const [logoUrl, setLogoUrl] = useState('');
  const [logoError, setLogoError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setLogoError('');
    if (editingSchool) {
      setNamaSekolah(editingSchool.identity.namaSekolah);
      setNpsn(editingSchool.identity.npsn);
      setUsername(editingSchool.username);
      setPassword(editingSchool.password);
      setPaguBos(sanitizePaguBos(editingSchool.identity.paguBos));
      setLogoUrl(editingSchool.identity.logoUrl || '');
    } else {
      setNamaSekolah('');
      setNpsn('');
      setUsername('');
      setPassword('');
      setPaguBos(0);
      setLogoUrl('');
    }
  }, [isOpen, editingSchool]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError('');
    try {
      const compressed = await compressLogoFileToDataUrl(file);
      setLogoUrl(compressed);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memproses gambar logo.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaSekolah.trim() || !npsn.trim() || !username.trim() || !password) return;
    onSave(
      {
        namaSekolah: namaSekolah.trim().slice(0, BLUEPRINT_LIMITS.namaSekolah),
        npsn: npsn.trim().slice(0, BLUEPRINT_LIMITS.npsn),
        username: username.trim().slice(0, BLUEPRINT_LIMITS.username),
        password: password.slice(0, BLUEPRINT_LIMITS.password),
        paguBos: sanitizePaguBos(paguBos),
        logoUrl,
      },
      editingSchool ? editingSchool.id : null
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="school-acc-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-modal w-full max-w-md rounded-3xl p-6 sm:p-7 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 mb-4">
          <h3 id="school-acc-modal-title" className="text-base font-extrabold text-slate-900">
            {editingSchool ? 'Edit Akun & Pagu Sekolah' : 'Tambah Akun Sekolah Baru'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal akun sekolah"
            className="p-2 rounded-xl hover:bg-slate-200/60 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="acc-nama" className="block text-xs font-bold text-slate-700 mb-1">
              Nama Satuan Pendidikan
            </label>
            <input
              id="acc-nama"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.namaSekolah}
              value={namaSekolah}
              onChange={(e) => setNamaSekolah(e.target.value)}
              placeholder="Contoh: SDN 3 Nusantara"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
            />
          </div>
          <div>
            <label htmlFor="acc-npsn" className="block text-xs font-bold text-slate-700 mb-1">
              NPSN
            </label>
            <input
              id="acc-npsn"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.npsn}
              value={npsn}
              onChange={(e) => setNpsn(e.target.value)}
              placeholder="Contoh: 20234567"
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="acc-username" className="block text-xs font-bold text-slate-700 mb-1">
                Username Login
              </label>
              <input
                id="acc-username"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.username}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="sdn3nusantara"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label htmlFor="acc-password" className="block text-xs font-bold text-slate-700 mb-1">
                Password Login
              </label>
              <input
                id="acc-password"
                type="password"
                required
                maxLength={BLUEPRINT_LIMITS.password}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata sandi sekolah"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
              />
            </div>
          </div>

          {/* Pagu Anggaran BOS dari Dinas */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/75 border border-emerald-200/80 space-y-2">
            <label
              htmlFor="acc-pagu-bos"
              className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Pagu Anggaran BOS dari Dinas (Rp)</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 pointer-events-none">
                Rp
              </span>
              <input
                id="acc-pagu-bos"
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.paguBosMax}
                step={10000}
                value={paguBos || ''}
                onChange={(e) => setPaguBos(sanitizePaguBos(e.target.value))}
                placeholder="Contoh: 15000000"
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white border border-emerald-300/80 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs font-mono font-bold text-slate-900"
              />
            </div>
            <p className="text-[11px] text-emerald-800 flex items-center justify-between gap-2">
              <span>Patokan batas maksimal anggaran ARKAS sekolah.</span>
              <span className="font-mono font-bold shrink-0">
                {paguBos > 0 ? formatRupiah(paguBos) : 'Belum dibatasi'}
              </span>
            </p>
          </div>

          {/* Setting Logo Sekolah */}
          <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2">
            <span className="block text-xs font-extrabold text-slate-800">
              Logo Sekolah / Kop Surat (Opsional)
            </span>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Pratinjau logo sekolah"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <ImagePlus className="w-5 h-5 text-slate-400" aria-hidden="true" />
                )}
              </div>
              <div className="flex-1 flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1.5">
                  <ImagePlus className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>{logoUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                  <input
                    id="acc-logo-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl('')}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
            {logoError && (
              <p role="alert" className="text-[11px] font-semibold text-rose-600">
                {logoError}
              </p>
            )}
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
              Simpan Akun
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
