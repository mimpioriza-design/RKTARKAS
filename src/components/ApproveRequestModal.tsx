import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, UserCheck, X, XCircle } from 'lucide-react';
import type { RegistrationRequest } from '../types/pbd';
import {
  BLUEPRINT_LIMITS,
  formatRupiah,
  sanitizePaguBos,
  sanitizeRequestedUsername,
  suggestUsernameFromSchoolName,
} from '../utils/pbdLogic';

interface ApproveRequestModalProps {
  mode: 'approve' | 'reject' | null;
  request: RegistrationRequest | null;
  submitting: boolean;
  onClose: () => void;
  onConfirmApprove: (
    request: RegistrationRequest,
    approval: {
      namaSekolah: string;
      npsn: string;
      username: string;
      password: string;
      paguBos: number;
    }
  ) => Promise<void>;
  onConfirmReject: (request: RegistrationRequest, adminNote: string) => Promise<void>;
}

export const ApproveRequestModal: React.FC<ApproveRequestModalProps> = ({
  mode,
  request,
  submitting,
  onClose,
  onConfirmApprove,
  onConfirmReject,
}) => {
  const [namaSekolah, setNamaSekolah] = useState('');
  const [npsn, setNpsn] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [paguBos, setPaguBos] = useState<number>(0);
  const [rejectNote, setRejectNote] = useState('');

  useEffect(() => {
    if (!mode || !request) return;
    const baseUser =
      sanitizeRequestedUsername(request.requestedUsername) ||
      suggestUsernameFromSchoolName(request.namaSekolah);
    setNamaSekolah(request.namaSekolah);
    setNpsn(request.npsn);
    setUsername(baseUser);
    setPassword(`${baseUser}2026`);
    setPaguBos(0);
    setRejectNote('');
  }, [mode, request]);

  useEffect(() => {
    if (!mode) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode, submitting, onClose]);

  if (!mode || !request) return null;

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = sanitizeRequestedUsername(username);
    if (!namaSekolah.trim() || !npsn.trim() || !cleanUser || !password) return;
    await onConfirmApprove(request, {
      namaSekolah: namaSekolah.trim().slice(0, BLUEPRINT_LIMITS.namaSekolah),
      npsn: npsn.trim().slice(0, BLUEPRINT_LIMITS.npsn),
      username: cleanUser,
      password: password.slice(0, BLUEPRINT_LIMITS.password),
      paguBos: sanitizePaguBos(paguBos),
    });
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirmReject(request, rejectNote.trim().slice(0, BLUEPRINT_LIMITS.adminNote));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="approve-request-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-modal w-full max-w-md rounded-3xl p-6 sm:p-7">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 mb-4">
          <div className="flex items-center gap-2">
            {mode === 'approve' ? (
              <UserCheck className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />
            )}
            <h3 id="approve-request-modal-title" className="text-base font-extrabold text-slate-900">
              {mode === 'approve' ? 'Setujui Pendaftaran Sekolah' : 'Tolak Permintaan Akses'}
            </h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal persetujuan"
            className="p-2 rounded-xl hover:bg-slate-200/60 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Info Pendaftar */}
        <div className="mb-4 p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80 text-xs space-y-1">
          <div className="flex items-center gap-1.5 text-slate-700 font-bold">
            <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
            <span className="truncate">{request.email}</span>
          </div>
          <p className="text-slate-600">
            Operator: <span className="font-semibold text-slate-800">{request.namaOperator}</span>
          </p>
        </div>

        {mode === 'approve' ? (
          <form onSubmit={handleApproveSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="approve-nama" className="block text-xs font-bold text-slate-700 mb-1">
                Nama Satuan Pendidikan
              </label>
              <input
                id="approve-nama"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.namaSekolah}
                value={namaSekolah}
                onChange={(e) => setNamaSekolah(e.target.value)}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs"
              />
            </div>

            <div>
              <label htmlFor="approve-npsn" className="block text-xs font-bold text-slate-700 mb-1">
                NPSN
              </label>
              <input
                id="approve-npsn"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.npsn}
                value={npsn}
                onChange={(e) => setNpsn(e.target.value)}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="approve-username"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Username Sekolah
                </label>
                <input
                  id="approve-username"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.username}
                  value={username}
                  onChange={(e) => setUsername(sanitizeRequestedUsername(e.target.value))}
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="approve-password"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Password Cadangan
                </label>
                <input
                  id="approve-password"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.password}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="approve-pagu-bos"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Pagu Anggaran BOS dari Dinas (Rp) — Opsional
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 z-10 text-xs font-extrabold text-slate-600 pointer-events-none">
                  Rp
                </span>
                <input
                  id="approve-pagu-bos"
                  type="number"
                  min={0}
                  max={BLUEPRINT_LIMITS.paguBosMax}
                  step={10000}
                  value={paguBos || ''}
                  onChange={(e) => setPaguBos(sanitizePaguBos(e.target.value))}
                  placeholder="Contoh: 15000000"
                  className="glass-input w-full pl-9 pr-3.5 py-2.5 rounded-xl text-xs font-mono font-bold"
                />
              </div>
              {paguBos > 0 && (
                <p className="text-[11px] font-mono font-bold text-emerald-700 mt-1">
                  Batas Pagu BOS: {formatRupiah(paguBos)}
                </p>
              )}
            </div>

            <p className="text-[11px] text-emerald-800 bg-emerald-50/90 border border-emerald-200/80 rounded-xl p-3 leading-relaxed">
              Email Google pendaftar otomatis diberi akses langsung ke sekolah ini, sekaligus bisa
              login dengan username &amp; password di atas dari perangkat lain.
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/70">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/80 hover:bg-white text-xs font-bold text-slate-600 border border-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-65 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'Memproses...' : 'Setujui & Aktifkan'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRejectSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="reject-note" className="block text-xs font-bold text-slate-700 mb-1">
                Alasan Penolakan (tampil ke pendaftar)
              </label>
              <textarea
                id="reject-note"
                rows={3}
                maxLength={BLUEPRINT_LIMITS.adminNote}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Contoh: NPSN tidak sesuai data wilayah atau gunakan email resmi operator sekolah."
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/70">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/80 hover:bg-white text-xs font-bold text-slate-600 border border-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-65 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'Memproses...' : 'Tolak Permintaan'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
