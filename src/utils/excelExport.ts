import * as XLSX from 'xlsx';
import { createDefaultRaporScores } from '../data/pbdBreakdown';
import type { PortalState, SchoolData } from '../types/pbd';
import {
  calculateArkasSubtotal,
  calculatePaguSummary,
  calculateSchoolBudget,
  getCapaianInfo,
} from './pbdLogic';

export function exportCurrentSchoolExcel(school: SchoolData): void {
  const wb = XLSX.utils.book_new();
  const id = school.identity;

  // Sheet 1: Panduan PBD
  const panduanRows = [
    ['PANDUAN PENYUSUNAN RKT & ARKAS BERBASIS RAPOR PENDIDIKAN (PBD)'],
    ['Satuan Pendidikan', id.namaSekolah],
    ['Tahun Anggaran', id.tahun],
    [],
    ['Langkah', 'Tahapan PBD', 'Penjelasan Singkat'],
    [
      1,
      'Identifikasi',
      'Memilih indikator prioritas dari Laporan Rapor Pendidikan yang capaiannya masih perlu ditingkatkan.',
    ],
    [2, 'Refleksi', 'Menentukan akar masalah penyebab rendahnya capaian indikator tersebut.'],
    [
      3,
      'Benahi (RKT)',
      'Merumuskan Kegiatan Benahi dan Penjelasan Implementasi serta menentukan kebutuhan biaya (Ya/Tidak).',
    ],
    [
      4,
      'Penganggaran (ARKAS)',
      'Merinci kebutuhan barang/jasa beserta Kode Referensi Kegiatan BOS pada Lembar Kerja ARKAS.',
    ],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(panduanRows), 'Panduan');

  // Sheet 2: Laporan Rapor Pendidikan
  const raporList =
    Array.isArray(school.raporScores) && school.raporScores.length > 0
      ? school.raporScores
      : createDefaultRaporScores();
  const raporRows: Array<Array<string | number>> = [
    ['LAPORAN CAPAIAN RAPOR PENDIDIKAN (INDIKATOR PRIORITAS PBD)'],
    ['Nama Satuan Pendidikan', id.namaSekolah],
    ['NPSN', id.npsn],
    [],
    ['Kode', 'Indikator Prioritas', 'Skor Capaian', 'Kategori Capaian'],
  ];
  raporList.forEach((rp) => {
    raporRows.push([rp.kode, rp.indikator, rp.skor, getCapaianInfo(rp.skor).label]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(raporRows), 'Laporan Rapor');

  // Sheet 3: Lembar Kerja RKT
  const rktRows: Array<Array<string | number>> = [
    ['LEMBAR KERJA RENCANA KERJA TAHUNAN (RKT)'],
    ['Nama Satuan Pendidikan', id.namaSekolah],
    ['NPSN', id.npsn],
    ['Tahun Anggaran', id.tahun],
    ['Sumber Dana', id.sumberDana],
    [],
    [
      'No',
      'Identifikasi',
      'Akar Masalah',
      'Kegiatan Benahi',
      'Penjelasan Implementasi Kegiatan',
      'Apakah Membutuhkan Biaya?',
    ],
  ];
  school.rktList.forEach((r, idx) => {
    rktRows.push([
      idx + 1,
      r.identifikasi,
      r.akarMasalah,
      r.kegiatanBenahi,
      r.implementasi,
      r.butuhBiaya,
    ]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rktRows), 'Lembar Kerja RKT');

  // Sheet 4: Lembar Kerja ARKAS
  const totalArkas = calculateSchoolBudget(school.arkasList);
  const paguSummary = calculatePaguSummary(id.paguBos, totalArkas);
  const arkasRows: Array<Array<string | number>> = [
    ['LEMBAR KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (ARKAS)'],
    ['Nama Satuan Pendidikan', id.namaSekolah],
    ['NPSN', id.npsn],
    ['Tahun Anggaran', id.tahun],
    ['Pagu Anggaran BOS (Dinas)', paguSummary.paguBos],
    [],
    [
      'No',
      'Kegiatan Benahi',
      'Kode Kegiatan',
      'Kegiatan ARKAS',
      'Uraian Kegiatan',
      'Bulan',
      'Jumlah',
      'Satuan',
      'Harga Satuan',
      'Total',
    ],
  ];
  let grand = 0;
  school.arkasList.forEach((a, idx) => {
    const sub = calculateArkasSubtotal(a.jumlah, a.hargaSatuan);
    grand += sub;
    arkasRows.push([
      idx + 1,
      a.kegiatanBenahi,
      a.kodeArkas,
      a.kegiatanArkas,
      a.uraian,
      a.bulan,
      a.jumlah,
      a.satuan,
      a.hargaSatuan,
      sub,
    ]);
  });
  arkasRows.push(['', '', '', '', '', '', '', '', 'TOTAL ANGGARAN ARKAS', grand]);
  if (paguSummary.paguBos > 0) {
    arkasRows.push(['', '', '', '', '', '', '', '', 'PAGU ANGGARAN BOS (DINAS)', paguSummary.paguBos]);
    arkasRows.push(['', '', '', '', '', '', '', '', 'SISA PAGU ANGGARAN', paguSummary.sisaPagu]);
    arkasRows.push(['', '', '', '', '', '', '', '', 'SERAPAN PAGU (%)', `${paguSummary.persenSerapan}%`]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(arkasRows), 'Lembar Kerja ARKAS');

  const safeName = (id.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9]/g, '-');
  XLSX.writeFile(wb, `RAPOR-PBD-${safeName}-${id.tahun || '2026'}_RKT-ARKAS.xlsx`);
}

export function exportAllSchoolsExcel(schools: SchoolData[]): void {
  const wb = XLSX.utils.book_new();

  const rekapRows: Array<Array<string | number>> = [
    ['REKAPITULASI MULTI-SEKOLAH RKT & ARKAS'],
    [
      'No',
      'Nama Sekolah',
      'NPSN',
      'Jumlah RKT',
      'Jumlah Item ARKAS',
      'Pagu BOS Dinas (Rp)',
      'Total Anggaran ARKAS (Rp)',
      'Sisa Pagu (Rp)',
      'Serapan (%)',
    ],
  ];
  const detailRows: Array<Array<string | number>> = [
    ['DAFTAR RINCIAN BELANJA ARKAS SELURUH SEKOLAH'],
    [
      'No',
      'Nama Sekolah',
      'Kode BOS',
      'Kegiatan ARKAS',
      'Uraian Barang/Jasa',
      'Bulan',
      'Jumlah',
      'Satuan',
      'Harga Satuan',
      'Total',
    ],
  ];

  let detailNo = 1;
  schools.forEach((sch, i) => {
    const total = calculateSchoolBudget(sch.arkasList);
    const paguInfo = calculatePaguSummary(sch.identity.paguBos, total);
    rekapRows.push([
      i + 1,
      sch.identity.namaSekolah,
      sch.identity.npsn,
      sch.rktList.length,
      sch.arkasList.length,
      paguInfo.paguBos,
      total,
      paguInfo.paguBos > 0 ? paguInfo.sisaPagu : 0,
      paguInfo.paguBos > 0 ? `${paguInfo.persenSerapan}%` : '-',
    ]);

    sch.arkasList.forEach((a) => {
      const sub = calculateArkasSubtotal(a.jumlah, a.hargaSatuan);
      detailRows.push([
        detailNo++,
        sch.identity.namaSekolah,
        a.kodeArkas,
        a.kegiatanArkas,
        a.uraian,
        a.bulan,
        a.jumlah,
        a.satuan,
        a.hargaSatuan,
        sub,
      ]);
    });
  });

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rekapRows), 'Rekap Sekolah');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detailRows), 'Rincian Belanja');
  XLSX.writeFile(wb, 'REKAP-MULTI-SEKOLAH-PBD-RKT-ARKAS.xlsx');
}

export function exportBackupJson(state: PortalState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BACKUP-PBD-MULTI-SEKOLAH-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
