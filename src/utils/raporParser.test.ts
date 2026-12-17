import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { createDefaultRaporScores } from '../data/pbdBreakdown';
import {
  extractPriorityScoresFromUploadedRapor,
  parseRaporPdfBuffer,
  parseRaporSpreadsheetBuffer,
  sanitizeUploadedRapor,
  summarizeUploadedRapor,
} from './raporParser';

const REAL_PDF_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/raport_pendidikan_sekolah_SDN_Kedung_Waringin_02_91ddd05c.pdf'
);

test('parseRaporPdfBuffer accurately extracts all priority and sub-indicators from real 74-page Kemendikdasmen PDF', async () => {
  const bytes = new Uint8Array(fs.readFileSync(REAL_PDF_PATH));
  const report = await parseRaporPdfBuffer(
    bytes,
    'raport pendidikan sekolah SDN Kedung Waringin 02.pdf'
  );

  assert.equal(report.tahunRapor, '2026');
  assert.ok(
    report.entries.length >= 55,
    `Expected at least 55 indicators from real PDF, got ${report.entries.length}`
  );

  const byCode = new Map(report.entries.map((e) => [e.kode, e]));

  // Verify exact 6 priority indicators
  const a1 = byCode.get('A.1');
  assert.ok(a1, 'A.1 should exist');
  assert.equal(a1.indikator, 'Kemampuan Literasi');
  assert.equal(a1.capaian, 'Baik');
  assert.equal(a1.skor, 88.6);
  assert.equal(a1.skorLabel, '88,6%');
  assert.equal(a1.perubahan, 'Naik 8,60');
  assert.equal(a1.skorTahunLalu, '80%');

  const a2 = byCode.get('A.2');
  assert.ok(a2, 'A.2 should exist');
  assert.equal(a2.capaian, 'Baik');
  assert.equal(a2.skor, 85.97);
  assert.equal(a2.skorLabel, '85,97%');
  assert.equal(a2.perubahan, 'Naik 22,64');
  assert.equal(a2.skorTahunLalu, '63,33%');

  const a3 = byCode.get('A.3');
  assert.ok(a3, 'A.3 should exist');
  assert.equal(a3.capaian, 'Baik');
  assert.equal(a3.skor, 60.8);
  assert.equal(a3.perubahan, 'Tidak Tersedia');
  assert.equal(a3.skorTahunLalu, '55,66');
  assert.equal(a3.peringkatKabKota, 'Peringkat menengah atas (21-40%)');

  const d1 = byCode.get('D.1');
  assert.ok(d1, 'D.1 should exist');
  assert.equal(d1.capaian, 'Baik');
  assert.equal(d1.skor, 64.17);
  assert.equal(d1.skorTahunLalu, '60,28');

  const d4 = byCode.get('D.4');
  assert.ok(d4, 'D.4 should exist');
  assert.equal(d4.capaian, 'Baik');
  assert.equal(d4.skor, 68.23);
  assert.equal(d4.perubahan, 'Turun 2,18');
  assert.equal(d4.skorTahunLalu, '70,41');

  const d8 = byCode.get('D.8');
  assert.ok(d8, 'D.8 should exist');
  assert.equal(d8.capaian, 'Baik');
  assert.equal(d8.skor, 67.39);
  assert.equal(d8.perubahan, 'Naik 2,98');
  assert.equal(d8.skorTahunLalu, '64,41');

  // Verify A.1.skor / A.2.skor exist separately and do NOT overwrite A.1 / A.2
  assert.equal(byCode.get('A.1.skor')?.skor, 67.99);
  assert.equal(byCode.get('A.2.skor')?.skor, 57.01);

  // Verify key sub-indicators across Sedang, Kurang, Tidak Tersedia, Baik
  const d11 = byCode.get('D.1.1');
  assert.equal(d11?.capaian, 'Sedang');
  assert.equal(d11?.skor, 61.93);
  assert.equal(d11?.perubahan, 'Naik 2,74');

  const c3 = byCode.get('C.3');
  assert.equal(c3?.capaian, 'Tidak Tersedia');
  assert.equal(c3?.skor, null);

  const d196 = byCode.get('D.19.6');
  assert.equal(d196?.capaian, 'Kurang');
  assert.equal(d196?.skor, 3.23);

  const e21 = byCode.get('E.2.1');
  assert.equal(e21?.capaian, 'Kurang');
  assert.equal(e21?.skor, 0.15);

  const e76 = byCode.get('E.7.6');
  assert.equal(e76?.indikator, 'Indeks Kelayakan Ruang Satuan Pendidikan');
  assert.equal(e76?.capaian, 'Kurang');
  assert.equal(e76?.skor, 50);
  assert.equal(e76?.perubahan, 'Naik 12,50');

  const e8 = byCode.get('E.8');
  assert.equal(e8?.capaian, 'Kurang');
  assert.equal(e8?.skor, 52.63);

  const e81 = byCode.get('E.8.1');
  assert.equal(e81?.capaian, 'Kurang');
  assert.equal(e81?.skor, 5.26);

  const e82 = byCode.get('E.8.2');
  assert.equal(e82?.capaian, 'Baik');
  assert.equal(e82?.skor, 100);

  // Verify priority extraction maps exact codes without A.1.skor collision
  const { nextScores, matchedCount } = extractPriorityScoresFromUploadedRapor(
    report,
    createDefaultRaporScores()
  );
  assert.equal(matchedCount, 6);
  const priorityMap = new Map(nextScores.map((s) => [s.kode, s.skor]));
  assert.equal(priorityMap.get('A.1'), 88.6);
  assert.equal(priorityMap.get('A.2'), 85.97);
  assert.equal(priorityMap.get('A.3'), 60.8);
  assert.equal(priorityMap.get('D.1'), 64.17);
  assert.equal(priorityMap.get('D.4'), 68.23);
  assert.equal(priorityMap.get('D.8'), 67.39);

  // Verify summary counts match total
  const summary = summarizeUploadedRapor(report);
  assert.equal(summary.priorityFoundCount, 6);
  assert.equal(
    summary.baik + summary.sedang + summary.kurang + summary.tidakTersedia,
    summary.total
  );
  assert.ok(summary.kurang >= 5, `Expected at least 5 Kurang indicators, got ${summary.kurang}`);
});

test('parseRaporSpreadsheetBuffer parses official Kemendikdasmen Excel workbook format', () => {
  const wb = XLSX.utils.book_new();
  const rows = [
    ['LAPORAN RAPOR PENDIDIKAN SATUAN PENDIDIKAN'],
    [
      'No',
      'Indikator',
      'Capaian',
      'Skor Rapor 2026',
      'Definisi Capaian',
      'Perubahan Skor dari Tahun 2025',
      'Skor Rapor 2025',
      'Peringkat di Kab/Kota',
      'Peringkat secara Nasional',
      'Sumber Data',
    ],
    [
      'A.1',
      'Kemampuan Literasi',
      'Baik (82,5% murid sudah mencapai kompetensi minimum)',
      0.825,
      'Sebagian besar murid...',
      'Naik 4,20',
      '78,3%',
      'Peringkat atas (1-20%)',
      'Peringkat menengah atas (21-40%)',
      'Asesmen Nasional 2026',
    ],
    [
      'A.2',
      'Kemampuan Numerasi',
      'Sedang (58,4% murid sudah mencapai kompetensi minimum)',
      '58,4%',
      '...',
      'Turun 1,10',
      '59,5%',
      'Peringkat menengah (41-60%)',
      'Peringkat menengah (41-60%)',
      'Asesmen Nasional 2026',
    ],
    [
      'D.1',
      'Kualitas Pembelajaran',
      'Kurang',
      48.75,
      '...',
      'Turun 3,00',
      '51,75',
      'Peringkat bawah (81-100%)',
      'Peringkat bawah (81-100%)',
      'Asesmen Nasional 2026',
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Rapor');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const report = parseRaporSpreadsheetBuffer(buf, 'Rapor_Pendidikan_SDN_Contoh_2026.xlsx');
  assert.equal(report.tahunRapor, '2026');
  assert.equal(report.entries.length, 3);
  assert.equal(report.entries[0].kode, 'A.1');
  assert.equal(report.entries[0].skor, 82.5);
  assert.equal(report.entries[0].capaian, 'Baik');
  assert.equal(report.entries[1].skor, 58.4);
  assert.equal(report.entries[1].capaian, 'Sedang');
  assert.equal(report.entries[2].skor, 48.75);
  assert.equal(report.entries[2].capaian, 'Kurang');

  const { nextScores, matchedCount } = extractPriorityScoresFromUploadedRapor(
    report,
    createDefaultRaporScores()
  );
  assert.equal(matchedCount, 3);
  assert.equal(nextScores.find((s) => s.kode === 'A.1')?.skor, 82.5);
  assert.equal(nextScores.find((s) => s.kode === 'A.2')?.skor, 58.4);
  assert.equal(nextScores.find((s) => s.kode === 'D.1')?.skor, 48.75);
});

test('sanitizeUploadedRapor enforces bounds and drops malformed entries', () => {
  assert.equal(sanitizeUploadedRapor(null), null);
  assert.equal(sanitizeUploadedRapor({ entries: [] }), null);

  const sanitized = sanitizeUploadedRapor({
    fileName: '  test.pdf  ',
    tahunRapor: '2026',
    uploadedAtMs: 1700000000000,
    entries: [
      { kode: '', indikator: 'Invalid' },
      {
        kode: 'A.1',
        indikator: 'Kemampuan Literasi',
        capaian: 'Baik',
        skor: 150,
      },
      {
        kode: 'C.3',
        indikator: 'Pengalaman Pelatihan PTK',
        capaian: 'UnknownValue',
        skor: null,
      },
    ],
  });

  assert.ok(sanitized);
  assert.equal(sanitized.fileName, 'test.pdf');
  assert.equal(sanitized.entries.length, 2);
  assert.equal(sanitized.entries[0].skor, 100);
  assert.equal(sanitized.entries[1].capaian, 'Tidak Tersedia');
  assert.equal(sanitized.entries[1].skor, null);
});
