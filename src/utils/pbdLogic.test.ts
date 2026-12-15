import test from 'node:test';
import assert from 'node:assert/strict';
import { ARKAS_CATALOG } from '../data/arkasCatalog';
import { PBD_BREAKDOWN_DB, createDefaultState } from '../data/pbdBreakdown';
import {
  ALL_MONTHS_LABEL,
  BLUEPRINT_LIMITS,
  MONTH_NAMES_ID,
  buildArkasEntriesFromAllocations,
  buildSchoolSummaries,
  buildShareAccessText,
  calculateAllocationsTotal,
  calculateArkasSubtotal,
  calculateDocumentReadiness,
  calculatePaguSummary,
  calculateSchoolBudget,
  classifyFirebaseAuthError,
  computeSchoolCredentialHash,
  evaluateArkasDraftAgainstPagu,
  extractFirebaseErrorCode,
  filterArkasCatalog,
  formatMonthsToBulan,
  formatRupiah,
  getCapaianInfo,
  getGoogleSignInErrorMessage,
  getNextAvailableMonth,
  isCloudAdminEmail,
  isRaporIndicatorInRkt,
  matchesArkasMonthFilter,
  mergePortalStates,
  paginateItems,
  parseMonthsFromBulan,
  raporScoresListToMap,
  raporScoresMapToList,
  sanitizeLogoUrl,
  sanitizePaguBos,
  sanitizeRequestedUsername,
  sortRegistrationRequests,
  suggestArkasCodeFromBenahi,
  suggestUsernameFromSchoolName,
  validateAndSanitizeBackup,
} from './pbdLogic';

test('ARKAS catalog has all 68 BOS reference entries with valid XX.XX.XX codes', () => {
  assert.equal(ARKAS_CATALOG.length, 68);
  for (const item of ARKAS_CATALOG) {
    assert.match(item.kode, /^[0-9]{2}\.[0-9]{2}\.[0-9]{2}$/);
    assert.ok(item.uraian.length > 0);
  }
});

test('PBD breakdown database has all 6 priority indicators with 2 packages each', () => {
  assert.equal(PBD_BREAKDOWN_DB.length, 6);
  for (const entry of PBD_BREAKDOWN_DB) {
    assert.equal(entry.paket.length, 2);
    assert.equal(entry.paket[0].butuhBiaya, 'Ya');
    assert.equal(entry.paket[1].butuhBiaya, 'Tidak');
  }
});

test('getCapaianInfo classifies scores into Baik, Sedang, and Kurang correctly', () => {
  assert.deepEqual(getCapaianInfo(70), { label: 'Baik', tone: 'emerald' });
  assert.deepEqual(getCapaianInfo(85.5), { label: 'Baik', tone: 'emerald' });
  assert.deepEqual(getCapaianInfo(69.9), { label: 'Sedang', tone: 'amber' });
  assert.deepEqual(getCapaianInfo(55), { label: 'Sedang', tone: 'amber' });
  assert.deepEqual(getCapaianInfo(54.9), { label: 'Kurang', tone: 'rose' });
  assert.deepEqual(getCapaianInfo(0), { label: 'Kurang', tone: 'rose' });
});

test('budget, subtotal, and Rupiah calculations match default seed schools', () => {
  const state = createDefaultState();
  const sdn2 = state.schools[0];
  const sdn1 = state.schools[1];

  // SDN 2: 60*45000 + 2*750000 + 6*425000 = 2.700.000 + 1.500.000 + 2.550.000 = 6.750.000
  assert.equal(calculateArkasSubtotal(60, 45000), 2700000);
  assert.equal(calculateSchoolBudget(sdn2.arkasList), 6750000);
  // SDN 1: 4.850.000 + 1.350.000 = 6.200.000
  assert.equal(calculateSchoolBudget(sdn1.arkasList), 6200000);
  assert.equal(formatRupiah(6750000), 'Rp 6.750.000');

  const summary = buildSchoolSummaries(state.schools);
  assert.equal(summary.totalSchools, 2);
  assert.equal(summary.totalRkt, 4);
  assert.equal(summary.totalItems, 5);
  assert.equal(summary.grandTotalBudget, 12950000);
  assert.equal(summary.summaries[0].percentage, 52.1);
  assert.equal(summary.summaries[1].percentage, 47.9);
});

test('document readiness scores 25% per completed milestone', () => {
  const state = createDefaultState();
  const sdn2 = state.schools[0];
  assert.deepEqual(calculateDocumentReadiness(sdn2), {
    score: 100,
    label: 'Siap Cetak / Ekspor',
    isComplete: true,
  });

  const partial = {
    ...sdn2,
    identity: { ...sdn2.identity, kepsek: '' },
    arkasList: [],
  };
  assert.deepEqual(calculateDocumentReadiness(partial), {
    score: 50,
    label: 'Melengkapi',
    isComplete: false,
  });
});

test('suggestArkasCodeFromBenahi maps domain keywords to exact BOS codes', () => {
  assert.equal(suggestArkasCodeFromBenahi('Pengadaan buku bacaan bermutu'), '05.02.05');
  assert.equal(suggestArkasCodeFromBenahi('Pengembangan kegiatan numerasi'), '03.03.02');
  assert.equal(suggestArkasCodeFromBenahi('Workshop komunitas belajar guru'), '04.06.01');
  assert.equal(suggestArkasCodeFromBenahi('Program pencegahan perundungan'), '03.03.11');
  assert.equal(suggestArkasCodeFromBenahi('Pengayaan TIK dan proyektor kelas'), '05.09.05');
  assert.equal(suggestArkasCodeFromBenahi('Pelaksanaan asesmen sumatif'), '08.04.06');
  assert.equal(suggestArkasCodeFromBenahi('Penyediaan media pembelajaran'), '05.05.01');
  assert.equal(suggestArkasCodeFromBenahi('Kebutuhan ATK administrasi'), '06.05.08');
  assert.equal(suggestArkasCodeFromBenahi('Kegiatan umum lainnya'), '03.03.02');
});

test('filterArkasCatalog filters by SNP category and search text', () => {
  const sarprasBooks = filterArkasCatalog(ARKAS_CATALOG, 'Sarpras', 'buku');
  assert.equal(sarprasBooks.length, 5);
  assert.ok(sarprasBooks.every((item) => item.snp === 'Sarpras'));

  const byCode = filterArkasCatalog(ARKAS_CATALOG, 'ALL', '05.09.05');
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].kode, '05.09.05');
});

test('isRaporIndicatorInRkt matches by indicator code or full name', () => {
  const state = createDefaultState();
  const rkt = state.schools[0].rktList;
  assert.equal(isRaporIndicatorInRkt('A.1', 'A.1 Kemampuan Literasi', rkt), true);
  assert.equal(isRaporIndicatorInRkt('D.8', 'D.8 Iklim Kebinekaan', rkt), false);
});

test('raporScores map/list round-trip conversion preserves all 6 indicators', () => {
  const state = createDefaultState();
  const original = state.schools[0].raporScores;
  const asMap = raporScoresListToMap(original);
  assert.deepEqual(asMap, {
    A1: 58,
    A2: 52.5,
    A3: 72,
    D1: 64,
    D4: 61.5,
    D8: 76,
  });
  const backToList = raporScoresMapToList(asMap);
  assert.deepEqual(backToList, original);
});

test('validateAndSanitizeBackup rejects invalid JSON and sanitizes valid exports', () => {
  assert.equal(validateAndSanitizeBackup(null), null);
  assert.equal(validateAndSanitizeBackup({ schools: [] }), null);
  assert.equal(validateAndSanitizeBackup({ schools: [{ username: '' }] }), null);

  const valid = createDefaultState();
  const sanitized = validateAndSanitizeBackup(valid);
  assert.ok(sanitized);
  assert.equal(sanitized.schools.length, 2);
  assert.equal(sanitized.schools[0].identity.namaSekolah, 'SDN 2 NUSANTARA');
});

test('mergePortalStates preserves cloud data while keeping unsynced local additions and edits', () => {
  const cloud = createDefaultState();
  const local = createDefaultState();

  // Add a cloud-only RKT item on SDN 2
  cloud.schools[0].rktList.push({
    id: 'rkt-cloud-only',
    identifikasi: 'D.8 Iklim Kebinekaan',
    akarMasalah: 'Cloud issue',
    kegiatanBenahi: 'Cloud activity',
    implementasi: 'Cloud impl',
    butuhBiaya: 'Tidak',
  });

  // Locally edit SDN 2 identity + add a new local RKT & ARKAS item + add a 3rd school
  local.schools[0].identity.kepsek = 'Ibu Kepala Baru, M.Pd.';
  local.schools[0].rktList.push({
    id: 'rkt-local-new',
    identifikasi: 'A.3 Karakter',
    akarMasalah: 'Local issue',
    kegiatanBenahi: 'Local activity',
    implementasi: 'Local impl',
    butuhBiaya: 'Ya',
  });
  local.schools[0].arkasList.push({
    id: 'arkas-local-new',
    kegiatanBenahi: 'Local activity',
    kodeArkas: '03.03.02',
    kegiatanArkas: 'Pengembangan Kegiatan Literasi dan Numerasi',
    uraian: 'Buku Latihan Baru',
    bulan: 'Maret',
    jumlah: 10,
    satuan: 'Paket',
    hargaSatuan: 25000,
  });
  local.schools.push({
    ...local.schools[1],
    id: 'sch-local-3',
    username: 'sdn3baru',
    identity: { ...local.schools[1].identity, namaSekolah: 'SDN 3 BARU' },
  });

  const merged = mergePortalStates(cloud, local);
  assert.equal(merged.schools.length, 3);
  assert.equal(merged.schools[0].identity.kepsek, 'Ibu Kepala Baru, M.Pd.');
  assert.ok(merged.schools[0].rktList.some((r) => r.id === 'rkt-cloud-only'));
  assert.ok(merged.schools[0].rktList.some((r) => r.id === 'rkt-local-new'));
  assert.ok(merged.schools[0].arkasList.some((a) => a.id === 'arkas-local-new'));
  assert.equal(merged.schools[2].identity.namaSekolah, 'SDN 3 BARU');
});

test('computeSchoolCredentialHash is deterministic 64-char hex, case-insensitive username, case-sensitive password', async () => {
  const h1 = await computeSchoolCredentialHash('SDN3Nusantara', 'Pass2026');
  const h2 = await computeSchoolCredentialHash('  sdn3nusantara ', 'Pass2026');
  const h3 = await computeSchoolCredentialHash('sdn3nusantara', 'pass2026');

  assert.match(h1, /^[a-f0-9]{64}$/);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('isCloudAdminEmail and buildShareAccessText work accurately', () => {
  assert.equal(isCloudAdminEmail('mimpioriza@gmail.com'), true);
  assert.equal(isCloudAdminEmail('MIMPIORIZA@GMAIL.COM'), true);
  assert.equal(isCloudAdminEmail('guru@gmail.com'), false);
  assert.equal(isCloudAdminEmail(null), false);

  const sdn2 = createDefaultState().schools[0];
  const msg = buildShareAccessText(sdn2, 'https://example.app');
  assert.ok(msg.includes('SDN 2 NUSANTARA'));
  assert.ok(msg.includes('https://example.app'));
  assert.ok(msg.includes('sdn2nusantara'));
  assert.ok(msg.includes('sdn2nusantara2026'));
});

test('sanitizeRequestedUsername, suggestUsernameFromSchoolName, and sortRegistrationRequests work accurately', () => {
  assert.equal(sanitizeRequestedUsername('  SDN 5 Merdeka!@# '), 'sdn5merdeka');
  assert.equal(sanitizeRequestedUsername('sdn_05-bogor.id'), 'sdn_05-bogor.id');
  assert.equal(suggestUsernameFromSchoolName('SDN 5 Merdeka Jaya'), 'sdn5merdekajaya');
  assert.equal(suggestUsernameFromSchoolName('   '), 'sekolahbaru');

  const sorted = sortRegistrationRequests([
    {
      uid: 'u-approved',
      email: 'a@school.id',
      namaSekolah: 'SD A',
      npsn: '101',
      namaOperator: 'Op A',
      requestedUsername: 'sda',
      status: 'approved',
      approvedSchoolId: 'sch-1',
      approvedUsername: 'sda',
      adminNote: '',
      updatedAtMs: 500,
    },
    {
      uid: 'u-pending-old',
      email: 'p1@school.id',
      namaSekolah: 'SD P1',
      npsn: '102',
      namaOperator: 'Op P1',
      requestedUsername: 'sdp1',
      status: 'pending',
      approvedSchoolId: '',
      approvedUsername: '',
      adminNote: '',
      updatedAtMs: 100,
    },
    {
      uid: 'u-rejected',
      email: 'r@school.id',
      namaSekolah: 'SD R',
      npsn: '103',
      namaOperator: 'Op R',
      requestedUsername: 'sdr',
      status: 'rejected',
      approvedSchoolId: '',
      approvedUsername: '',
      adminNote: 'NPSN kurang lengkap',
      updatedAtMs: 900,
    },
    {
      uid: 'u-pending-new',
      email: 'p2@school.id',
      namaSekolah: 'SD P2',
      npsn: '104',
      namaOperator: 'Op P2',
      requestedUsername: 'sdp2',
      status: 'pending',
      approvedSchoolId: '',
      approvedUsername: '',
      adminNote: '',
      updatedAtMs: 300,
    },
  ]);

  assert.deepEqual(
    sorted.map((r) => r.uid),
    ['u-pending-new', 'u-pending-old', 'u-approved', 'u-rejected']
  );
});

test('multi-month ARKAS parsing, formatting, and filtering work for single, subset, and all months', () => {
  assert.equal(formatMonthsToBulan(['Maret']), 'Maret');
  assert.equal(formatMonthsToBulan(['Maret', 'Januari', 'Februari']), 'Jan, Feb, Mar');
  assert.equal(formatMonthsToBulan([...MONTH_NAMES_ID]), ALL_MONTHS_LABEL);
  assert.equal(formatMonthsToBulan([]), '');

  // Ensure even 11 selected months fit comfortably within BLUEPRINT_LIMITS.bulan (120)
  const elevenMonths = formatMonthsToBulan(MONTH_NAMES_ID.slice(0, 11));
  assert.equal(elevenMonths, 'Jan, Feb, Mar, Apr, Mei, Jun, Jul, Agu, Sep, Okt, Nov');
  assert.ok(elevenMonths.length <= BLUEPRINT_LIMITS.bulan);

  assert.deepEqual(parseMonthsFromBulan('Maret'), ['Maret']);
  assert.deepEqual(parseMonthsFromBulan('Jan, Mar, Des'), ['Januari', 'Maret', 'Desember']);
  assert.deepEqual(parseMonthsFromBulan('Januari - Desember'), [...MONTH_NAMES_ID]);
  assert.deepEqual(parseMonthsFromBulan(ALL_MONTHS_LABEL), [...MONTH_NAMES_ID]);
  assert.deepEqual(parseMonthsFromBulan('Januari - Maret'), ['Januari', 'Februari', 'Maret']);

  assert.equal(matchesArkasMonthFilter('Jan, Feb, Mar', 'ALL'), true);
  assert.equal(matchesArkasMonthFilter('Jan, Feb, Mar', 'Februari'), true);
  assert.equal(matchesArkasMonthFilter('Jan, Feb, Mar', 'April'), false);
  assert.equal(matchesArkasMonthFilter(ALL_MONTHS_LABEL, 'Oktober'), true);
  assert.equal(matchesArkasMonthFilter('Januari - Desember', ALL_MONTHS_LABEL), true);
  assert.equal(matchesArkasMonthFilter('Februari', ALL_MONTHS_LABEL), false);
});

test('paginateItems slices rows accurately for 10/20/50 page sizes and clamps out-of-range pages', () => {
  const rows = Array.from({ length: 25 }, (_, i) => `item-${i + 1}`);

  const p1 = paginateItems(rows, 1, 10);
  assert.equal(p1.items.length, 10);
  assert.equal(p1.items[0], 'item-1');
  assert.equal(p1.items[9], 'item-10');
  assert.equal(p1.startIndex, 1);
  assert.equal(p1.endIndex, 10);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.hasPrev, false);
  assert.equal(p1.hasNext, true);

  const p3 = paginateItems(rows, 99, 10);
  assert.equal(p3.currentPage, 3);
  assert.equal(p3.items.length, 5);
  assert.equal(p3.startIndex, 21);
  assert.equal(p3.endIndex, 25);
  assert.equal(p3.hasPrev, true);
  assert.equal(p3.hasNext, false);

  const p20 = paginateItems(rows, 1, 20);
  assert.equal(p20.items.length, 20);
  assert.equal(p20.totalPages, 2);

  const p50 = paginateItems(rows, 1, 50);
  assert.equal(p50.items.length, 25);
  assert.equal(p50.totalPages, 1);

  const empty = paginateItems([], 1, 10);
  assert.equal(empty.items.length, 0);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
  assert.equal(empty.totalPages, 1);
});

test('buildPrintableDocumentHtml renders per-section signatures and escapes HTML safely', async () => {
  const { buildPrintableDocumentHtml, escapeHtml } = await import('./printDocument');
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');

  const school = createDefaultState().schools[0];
  const xssSchool = {
    ...school,
    identity: {
      ...school.identity,
      namaSekolah: 'SDN <script>2</script> Nusantara',
      kepsek: 'Dr. Budi & Rekan',
    },
  };

  const fullHtml = buildPrintableDocumentHtml(xssSchool, 'all');
  // Every section (Rapor Pendidikan, RKT, ARKAS) must have its own signature block
  const sigMatches = fullHtml.match(/data-signature-section=/g) ?? [];
  assert.equal(sigMatches.length, 3);
  assert.ok(fullHtml.includes('data-signature-section="Rapor Pendidikan"'));
  assert.ok(fullHtml.includes('data-signature-section="RKT"'));
  assert.ok(fullHtml.includes('data-signature-section="ARKAS"'));
  assert.ok(!fullHtml.includes('<script>2</script>'));
  assert.ok(fullHtml.includes('&lt;script&gt;2&lt;/script&gt;'));

  const rktOnly = buildPrintableDocumentHtml(school, 'rkt');
  assert.equal((rktOnly.match(/data-signature-section=/g) ?? []).length, 1);
  assert.ok(rktOnly.includes('data-signature-section="RKT"'));
  assert.ok(!rktOnly.includes('data-signature-section="ARKAS"'));

  const arkasOnly = buildPrintableDocumentHtml(school, 'arkas');
  assert.equal((arkasOnly.match(/data-signature-section=/g) ?? []).length, 1);
  assert.ok(arkasOnly.includes('data-signature-section="ARKAS"'));
});

test('buildSchoolPdfDoc generates valid multi-page A4 PDF for all sections and individual sections', async () => {
  const { buildSchoolPdfDoc } = await import('./pdfExport');
  const school = createDefaultState().schools[0];

  const fullDoc = buildSchoolPdfDoc(school, 'all');
  assert.equal(fullDoc.getNumberOfPages(), 3);
  const fullBytes = new Uint8Array(fullDoc.output('arraybuffer'));
  const header = new TextDecoder().decode(fullBytes.slice(0, 5));
  assert.equal(header, '%PDF-');

  const rktDoc = buildSchoolPdfDoc(school, 'rkt');
  assert.equal(rktDoc.getNumberOfPages(), 1);

  const arkasDoc = buildSchoolPdfDoc(school, 'arkas');
  assert.equal(arkasDoc.getNumberOfPages(), 1);
});

test('per-month ARKAS allocations compute next month, grand total, and individual entries accurately', () => {
  assert.equal(getNextAvailableMonth([{ bulan: 'Januari' }]), 'Februari');
  assert.equal(getNextAvailableMonth([{ bulan: 'Januari' }, { bulan: 'Februari' }]), 'Maret');
  assert.equal(
    getNextAvailableMonth(MONTH_NAMES_ID.map((bulan) => ({ bulan }))),
    null
  );

  const allocations = [
    { id: 'm1', bulan: 'Januari', jumlah: 5, satuan: 'Rim' },
    { id: 'm2', bulan: 'April', jumlah: 3, satuan: 'Rim' },
    { id: 'm3', bulan: 'Juli', jumlah: 4, satuan: 'Rim' },
  ];
  assert.equal(calculateAllocationsTotal(allocations, 55000), 660000);

  const entries = buildArkasEntriesFromAllocations(
    {
      kegiatanBenahi: 'Pengadaan ATK Pembelajaran',
      kodeArkas: '06.05.08',
      kegiatanArkas: 'Pembelian Bahan Habis Pakai',
      uraian: 'Hvs',
      hargaSatuan: 55000,
    },
    allocations
  );

  assert.equal(entries.length, 3);
  assert.equal(entries[0].bulan, 'Januari');
  assert.equal(entries[0].jumlah, 5);
  assert.equal(entries[1].bulan, 'April');
  assert.equal(entries[1].jumlah, 3);
  assert.equal(entries[2].bulan, 'Juli');
  assert.equal(entries[2].jumlah, 4);
  assert.equal(entries[2].hargaSatuan, 55000);
});

test('Pagu BOS sanitization, logo URL security validation, and ARKAS ceiling correlation work accurately', () => {
  assert.equal(sanitizePaguBos(-500), 0);
  assert.equal(sanitizePaguBos('not-a-number'), 0);
  assert.equal(sanitizePaguBos(15000000), 15000000);
  assert.equal(sanitizePaguBos(999999999999999), BLUEPRINT_LIMITS.paguBosMax);

  // Security: allow valid base64 PNG/JPEG/WebP and https URLs, reject XSS vectors
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  assert.equal(sanitizeLogoUrl(tinyPng), tinyPng);
  assert.equal(sanitizeLogoUrl('https://cdn.sekolah.id/logo.png'), 'https://cdn.sekolah.id/logo.png');
  assert.equal(sanitizeLogoUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeLogoUrl('data:text/html;base64,PHNjcmlwdD4='), '');
  assert.equal(sanitizeLogoUrl('data:image/svg+xml;base64,PHN2Zz4='), '');

  // Pagu summary states
  assert.equal(calculatePaguSummary(0, 5000000).status, 'unset');
  const aman = calculatePaguSummary(15000000, 6750000);
  assert.equal(aman.status, 'aman');
  assert.equal(aman.sisaPagu, 8250000);
  assert.equal(aman.persenSerapan, 45);

  const hampir = calculatePaguSummary(10000000, 9000000);
  assert.equal(hampir.status, 'hampir_habis');

  const pas = calculatePaguSummary(10000000, 10000000);
  assert.equal(pas.status, 'pas');
  assert.equal(pas.sisaPagu, 0);

  const over = calculatePaguSummary(10000000, 12500000);
  assert.equal(over.status, 'melebihi');
  assert.equal(over.sisaPagu, -2500000);
  assert.equal(over.kelebihanPagu, 2500000);

  // ARKAS draft ceiling correlation (new vs edit)
  const school = createDefaultState().schools[0]; // paguBos: 15.000.000, existing ARKAS: 6.750.000
  const okDraft = evaluateArkasDraftAgainstPagu(15000000, school.arkasList, 5000000, null);
  assert.equal(okDraft.exceedsPagu, false);
  assert.equal(okDraft.availableForThisInput, 8250000);
  assert.equal(okDraft.projectedSisa, 3250000);

  const overDraft = evaluateArkasDraftAgainstPagu(15000000, school.arkasList, 9000000, null);
  assert.equal(overDraft.exceedsPagu, true);
  assert.equal(overDraft.exceedsBy, 750000);

  // Editing item arkas-201 (2.700.000): used excluding it is 4.050.000, available is 10.950.000
  const editDraft = evaluateArkasDraftAgainstPagu(15000000, school.arkasList, 10000000, 'arkas-201');
  assert.equal(editDraft.usedExcludingEdited, 4050000);
  assert.equal(editDraft.availableForThisInput, 10950000);
  assert.equal(editDraft.exceedsPagu, false);
  assert.equal(editDraft.projectedSisa, 950000);
});

test('printable HTML and PDF exports render custom logo and Pagu BOS Dinas rows cleanly', async () => {
  const { buildPrintableDocumentHtml } = await import('./printDocument');
  const { buildSchoolPdfDoc } = await import('./pdfExport');
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const school = createDefaultState().schools[0];
  school.identity.logoUrl = tinyPng;
  school.identity.paguBos = 15000000;

  const html = buildPrintableDocumentHtml(school, 'arkas');
  assert.ok(html.includes('class="doc-logo"'));
  assert.ok(html.includes(tinyPng));
  assert.ok(html.includes('PAGU ANGGARAN BOS (DINAS)'));
  assert.ok(html.includes('SISA PAGU ANGGARAN BOS'));
  assert.ok(html.includes('Rp 15.000.000'));
  assert.ok(html.includes('Rp 8.250.000'));

  const doc = buildSchoolPdfDoc(school, 'arkas');
  assert.equal(doc.getNumberOfPages(), 1);
  const pdfOutput = doc.output('arraybuffer');
  assert.ok(pdfOutput.byteLength > 1000);
});

test('Firebase auth error classifier maps anonymous-disabled, popup, and domain errors accurately', () => {
  assert.equal(extractFirebaseErrorCode({ code: 'auth/operation-not-allowed' }), 'auth/operation-not-allowed');
  assert.equal(extractFirebaseErrorCode(new Error('plain')), '');
  assert.equal(classifyFirebaseAuthError('auth/operation-not-allowed'), 'anonymous_disabled');
  assert.equal(classifyFirebaseAuthError('auth/admin-restricted-operation'), 'anonymous_disabled');
  assert.equal(classifyFirebaseAuthError('auth/popup-blocked'), 'popup_blocked');
  assert.equal(classifyFirebaseAuthError('auth/popup-closed-by-user'), 'popup_cancelled');
  assert.equal(classifyFirebaseAuthError('auth/unauthorized-domain'), 'unauthorized_domain');
  assert.equal(classifyFirebaseAuthError('auth/network-request-failed'), 'network_error');
  assert.equal(classifyFirebaseAuthError('auth/other'), 'unknown');

  assert.ok(getGoogleSignInErrorMessage('auth/popup-blocked').includes('pop-up'));
  assert.ok(getGoogleSignInErrorMessage('auth/unauthorized-domain').includes('Authorized domains'));
});








