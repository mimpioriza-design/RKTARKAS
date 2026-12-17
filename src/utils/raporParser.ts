import * as XLSX from 'xlsx';
import { PBD_BREAKDOWN_DB } from '../data/pbdBreakdown';
import type {
  RaporScoreItem,
  UploadedRaporCapaian,
  UploadedRaporEntry,
  UploadedRaporReport,
} from '../types/pbd';

export const RAPOR_UPLOAD_LIMITS = {
  fileName: 200,
  tahunRapor: 16,
  maxEntries: 150,
  kode: 32,
  indikator: 240,
  capaianDetail: 240,
  skorLabel: 64,
  perubahan: 120,
  skorTahunLalu: 64,
  peringkat: 120,
  sumberData: 160,
} as const;

const INDICATOR_CODE_REGEX = /^[A-F]\.\d+(?:\.(?:\d+|skor))?$/i;

/**
 * Canonical official Kemendikdasmen Rapor Pendidikan indicator names.
 * Ensures spotless display even when portrait-printed PDFs wrap narrow columns mid-word,
 * while unknown/future codes fall back cleanly to smart de-wrapping.
 */
const CANONICAL_INDICATOR_TITLES: Record<string, string> = {
  'A.1': 'Kemampuan Literasi',
  'A.1.skor': 'Kemampuan Literasi (Nilai Rerata)',
  'A.1.1': 'Kompetensi Membaca Teks Informasi',
  'A.1.2': 'Kompetensi Membaca Teks Sastra',
  'A.1.3': 'Kompetensi Mengakses dan Menemukan Isi Teks (L1)',
  'A.1.4': 'Kompetensi Menginterpretasi dan Memahami Isi Teks (L2)',
  'A.1.5': 'Kompetensi Mengevaluasi dan Merefleksikan Isi Teks (L3)',
  'A.2': 'Kemampuan Numerasi',
  'A.2.skor': 'Kemampuan Numerasi (Nilai Rerata)',
  'A.2.1': 'Kompetensi pada Domain Bilangan',
  'A.2.2': 'Kompetensi pada Domain Aljabar',
  'A.2.3': 'Kompetensi pada Domain Geometri',
  'A.2.4': 'Kompetensi pada Domain Data dan Ketidakpastian',
  'A.2.5': 'Kompetensi Mengetahui (L1)',
  'A.2.6': 'Kompetensi Menerapkan (L2)',
  'A.2.7': 'Kompetensi Menalar (L3)',
  'A.3': 'Karakter',
  'A.3.1': 'Beriman, Bertakwa kepada Tuhan YME, dan Berakhlak Mulia',
  'A.3.2': 'Gotong Royong',
  'A.3.3': 'Kreativitas',
  'A.3.4': 'Nalar Kritis',
  'A.3.5': 'Kebinekaan Global',
  'A.3.6': 'Kemandirian',
  'A.3.7': 'Keimanan dan Ketakwaan terhadap Tuhan Yang Maha Esa',
  'A.3.8': 'Kolaborasi',
  'A.3.9': 'Kreativitas',
  'A.3.10': 'Penalaran Kritis',
  'A.3.11': 'Kewargaan',
  'A.3.12': 'Kemandirian',
  'A.3.13': 'Kesehatan',
  'A.3.14': 'Komunikasi',
  'C.1': 'Proporsi PTK Bersertifikat',
  'C.2': 'Proporsi GTK Penggerak',
  'C.3': 'Pengalaman Pelatihan PTK',
  'C.4': 'Kompetensi Pendidik',
  'C.4.1': 'Kompetensi Kepribadian',
  'C.4.2': 'Kompetensi Sosial',
  'C.4.3': 'Kompetensi Pedagogik',
  'C.4.4': 'Kompetensi Profesional',
  'D.1': 'Kualitas Pembelajaran',
  'D.1.1': 'Manajemen Kelas',
  'D.1.2': 'Dukungan Psikologis',
  'D.1.3': 'Metode Pembelajaran',
  'D.1.4': 'Relevansi Materi Pembelajaran dengan Standar Isi',
  'D.1.5': 'Ketersediaan Muatan Wajib Bahasa Daerah dalam Pembelajaran',
  'D.1.6': 'Pelaksanaan Asesmen Holistik untuk Perbaikan Pembelajaran',
  'D.2': 'Refleksi dan Perbaikan Pembelajaran oleh Guru',
  'D.2.1': 'Belajar tentang Pembelajaran',
  'D.2.2': 'Refleksi Atas Praktik Mengajar',
  'D.2.3': 'Penerapan Praktik Inovatif',
  'D.3': 'Kepemimpinan Instruksional',
  'D.3.1': 'Visi-misi Satuan Pendidikan',
  'D.3.2': 'Pengelolaan Kurikulum Satuan Pendidikan',
  'D.3.3': 'Dukungan Kepala Sekolah untuk Refleksi Guru',
  'D.4': 'Iklim Keamanan Satuan Pendidikan',
  'D.4.1': 'Kesejahteraan Psikologis (Wellbeing) Murid',
  'D.4.2': 'Kesejahteraan Psikologis (Wellbeing) Guru',
  'D.4.3': 'Pemahaman dan Sikap Guru terhadap Perundungan',
  'D.4.4': 'Keamanan Murid dari Perundungan',
  'D.4.5': 'Pemahaman dan Sikap Guru terhadap Hukuman Fisik',
  'D.4.6': 'Keamanan Murid dari Hukuman Fisik',
  'D.4.7': 'Pemahaman dan Sikap Guru tentang Kekerasan Seksual',
  'D.4.8': 'Keamanan Murid dari Kekerasan Seksual',
  'D.4.9': 'Pemahaman dan Sikap Guru terkait Rokok, Minuman Keras, dan Narkoba',
  'D.4.10': 'Keamanan Murid terkait Penyalahgunaan Rokok, Minuman Keras, dan Narkoba',
  'D.6': 'Iklim Kesetaraan Gender',
  'D.6.1': 'Pemahaman dan Sikap Warga Satuan Pendidikan terhadap Kesetaraan Gender',
  'D.6.2': 'Perilaku Warga Satuan Pendidikan terhadap Kesetaraan Gender',
  'D.8': 'Iklim Kebinekaan',
  'D.8.1': 'Toleransi Agama dan Budaya',
  'D.8.2': 'Komitmen Kebangsaan',
  'D.8.3': 'Toleransi dan Kesetaraan Murid',
  'D.10': 'Iklim Inklusivitas',
  'D.10.1': 'Layanan Disabilitas',
  'D.10.2': 'Layanan Satuan Pendidikan untuk Murid Cerdas dan Bakat Istimewa',
  'D.10.3': 'Sikap terhadap Disabilitas',
  'D.18': 'Kesiapsiagaan Bencana dan Perubahan Iklim',
  'D.18.1': 'Pemahaman dan Sikap terhadap Risiko Bencana',
  'D.18.2': 'Manajemen Penanggulangan Bencana di Satuan Pendidikan dan Kesinambungan Pendidikan',
  'D.18.3': 'Sarana dan Prasarana Keselamatan Bencana',
  'D.18.4': 'Pemahaman dan Sikap Warga Satuan Pendidikan terhadap Perubahan Iklim',
  'D.18.5': 'Kebijakan Perubahan Iklim',
  'D.18.6': 'Pembelajaran Perubahan Iklim',
  'D.19': 'Tujuh Kebiasaan Anak Indonesia Hebat',
  'D.19.1': 'Bangun Pagi',
  'D.19.2': 'Beribadah',
  'D.19.3': 'Berolahraga',
  'D.19.4': 'Makan Sehat dan Bergizi',
  'D.19.5': 'Gemar Belajar',
  'D.19.6': 'Bermasyarakat',
  'D.19.7': 'Tidur Cepat',
  'E.1': 'Partisipasi Warga Satuan Pendidikan',
  'E.1.1': 'Partisipasi Orang Tua',
  'E.1.2': 'Partisipasi Murid',
  'E.2': 'Proporsi Pemanfaatan Sumber Daya Sekolah untuk Peningkatan Mutu',
  'E.2.1': 'Proporsi Pembelanjaan Peningkatan Mutu Guru dan Tenaga Kependidikan',
  'E.2.2': 'Proporsi Pembelanjaan Nonpersonil Mutu Pembelajaran',
  'E.3': 'Pemanfaatan TIK untuk Pengelolaan Anggaran',
  'E.3.1': 'Proporsi Pembelanjaan Dana BOS secara Daring',
  'E.3.2': 'Indeks Penggunaan Platform SDS Sumber Daya Sekolah - Ketepatan Waktu dan Kelengkapan Pelaporan',
  'E.5': 'Program dan Kebijakan Satuan Pendidikan',
  'E.5.1': 'Program dan Kebijakan Satuan Pendidikan tentang Perundungan',
  'E.5.2': 'Program dan Kebijakan Satuan Pendidikan tentang Hukuman Fisik',
  'E.5.3': 'Program dan Kebijakan Satuan Pendidikan tentang Kekerasan Seksual',
  'E.5.4': 'Program dan Kebijakan Satuan Pendidikan tentang Rokok, Minuman Keras, dan Narkoba',
  'E.5.5': 'Program dan Kebijakan mengenai Kesetaraan Gender',
  'E.5.6': 'Program dan Kebijakan Mengenai Penanggulangan dan Pencegahan Intoleransi di Satuan Pendidikan',
  'E.6': 'Ketersediaan Buku Pendidikan',
  'E.6.1': 'Ketersediaan Buku Teks Utama',
  'E.6.2': 'Ketersediaan Buku Non Teks',
  'E.7': 'Indeks Fasilitas Satuan Pendidikan',
  'E.7.1': 'Indeks Fasilitas Ruang Satuan Pendidikan',
  'E.7.2': 'Indeks Sanitasi Satuan Pendidikan',
  'E.7.4': 'Indeks Fasilitas TIK',
  'E.7.5': 'Indeks Kelengkapan Ruang Satuan Pendidikan',
  'E.7.6': 'Indeks Kelayakan Ruang Satuan Pendidikan',
  'E.8': 'Indeks Kesesuaian Penyelenggaraan Rombongan Belajar',
  'E.8.1': 'Kesesuaian Rasio Murid per Rombongan Belajar sesuai Standar Nasional Pendidikan',
  'E.8.2': 'Kesesuaian Jumlah Rombongan Belajar setiap Satuan Pendidikan sesuai Standar Nasional Pendidikan',
};

const STANDALONE_LOWER_WORDS = new Set([
  'dan',
  'di',
  'ke',
  'dari',
  'yang',
  'untuk',
  'pada',
  'atau',
  'dengan',
  'secara',
  'tentang',
  'terhadap',
  'terkait',
  'dalam',
  'oleh',
  'per',
  'sesuai',
  'setiap',
  'mengenai',
  'atas',
  'berubah',
  'tidak',
  'belum',
  'sudah',
  'murid',
  'guru',
  'sekolah',
  'bawah',
  'menengah',
]);

function normalizeIndicatorCode(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return '';
  if (/\.skor$/i.test(trimmed)) {
    return trimmed.replace(/\.skor$/i, '.skor').replace(/^[a-f]/, (m) => m.toUpperCase());
  }
  return trimmed.replace(/^[a-f]/, (m) => m.toUpperCase());
}

function clip(value: unknown, maxLen: number): string {
  const s = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  return s.replace(/\s+/g, ' ').slice(0, maxLen);
}

interface PdfLineItem {
  str: string;
  x: number;
  y: number;
  width: number;
  fontName: string;
}

/**
 * Joins narrow-column wrapped PDF lines cleanly.
 * Detects mid-word wraps (e.g. "Kemamp" + "uan" -> "Kemampuan", "menenga" + "h" -> "menengah")
 * using column width pressure and lowercase continuation checks.
 */
function joinWrappedPdfLines(items: PdfLineItem[], colWidth: number): string {
  if (items.length === 0) return '';
  // Group items that share nearly the same Y into visual lines
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const lines: Array<{ text: string; width: number; y: number }> = [];
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    const cleanStr = item.str.replace(/\uFFFD/g, '-').trim();
    if (!cleanStr) continue;
    const prev = lines[lines.length - 1];
    if (prev && Math.abs(prev.y - item.y) <= 3.5) {
      prev.text = `${prev.text} ${cleanStr}`;
      prev.width += item.width + 2;
    } else {
      lines.push({ text: cleanStr, width: item.width, y: item.y });
    }
  }

  let result = '';
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    if (i === 0) {
      result = cur.text;
      continue;
    }
    const prev = lines[i - 1];
    const prevEndsHyphen = prev.text.endsWith('-');
    const prevEndsAlpha = /[A-Za-z]$/.test(prev.text);
    const curStartsLower = /^[a-z]/.test(cur.text);
    const firstWordOfCur = cur.text.split(/[\s,.;:()]+/)[0].toLowerCase();
    const prevFilledWidth = colWidth > 0 && prev.width >= colWidth * 0.68;

    if (prevEndsHyphen) {
      result += cur.text;
    } else if (
      prevEndsAlpha &&
      curStartsLower &&
      prevFilledWidth &&
      !STANDALONE_LOWER_WORDS.has(firstWordOfCur)
    ) {
      result += cur.text;
    } else {
      result += ' ' + cur.text;
    }
  }

  return result
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCapaian(rawText: string): {
  capaian: UploadedRaporCapaian;
  capaianDetail: string;
} {
  const detail = rawText.replace(/\s+/g, ' ').trim();
  const lower = detail.toLowerCase();
  if (!detail || lower.includes('tidak tersedia') || lower.includes('belum tersedia')) {
    return {
      capaian: 'Tidak Tersedia',
      capaianDetail: detail || 'Tidak Tersedia',
    };
  }
  if (/^baik\b/i.test(detail)) {
    return { capaian: 'Baik', capaianDetail: detail };
  }
  if (/^sedang\b/i.test(detail)) {
    return { capaian: 'Sedang', capaianDetail: detail };
  }
  if (/^kurang\b/i.test(detail)) {
    return { capaian: 'Kurang', capaianDetail: detail };
  }
  return { capaian: 'Tidak Tersedia', capaianDetail: detail };
}

export function parseIndonesianScore(rawText: string): {
  skor: number | null;
  skorLabel: string;
} {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  const lower = cleaned.toLowerCase();
  if (!cleaned || lower.includes('tidak tersedia') || lower.includes('belum tersedia')) {
    return { skor: null, skorLabel: 'Tidak Tersedia' };
  }
  const match = cleaned.match(/^(-?\d+(?:[.,]\d+)?)\s*(%)?/);
  if (!match) {
    return { skor: null, skorLabel: cleaned.slice(0, RAPOR_UPLOAD_LIMITS.skorLabel) };
  }
  const parsed = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(parsed)) {
    return { skor: null, skorLabel: 'Tidak Tersedia' };
  }
  const rounded = Math.round(Math.max(0, Math.min(100, parsed)) * 100) / 100;
  const hasPct = Boolean(match[2]);
  const formattedLabel = `${match[1]}${hasPct ? '%' : ''}`;
  return { skor: rounded, skorLabel: formattedLabel };
}

function normalizePerubahan(rawText: string): string {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '-';
  const lower = cleaned.toLowerCase();
  if (lower.includes('tidak tersedia') || lower.includes('belum tersedia')) {
    return 'Tidak Tersedia';
  }
  if (lower.includes('tidak berubah')) {
    return 'Tidak berubah';
  }
  const m = cleaned.match(/\b(Naik|Turun)\s+(\d+(?:[.,]\d+)?%?)/i);
  if (m) {
    const dir = m[1].toLowerCase() === 'naik' ? 'Naik' : 'Turun';
    return `${dir} ${m[2]}`;
  }
  return cleaned.slice(0, RAPOR_UPLOAD_LIMITS.perubahan);
}

function normalizePeringkat(rawText: string): string {
  const cleaned = rawText
    .replace(/\s+/g, ' ')
    .replace(/Peringkat(?=[a-z])/gi, 'Peringkat ')
    .replace(/menenga\s+h/gi, 'menengah')
    .replace(/\(\s*/g, '(')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '-';
  const lower = cleaned.toLowerCase();
  if (lower.includes('tidak tersedia') || lower.includes('belum tersedia')) {
    return 'Tidak Tersedia';
  }
  return cleaned.slice(0, RAPOR_UPLOAD_LIMITS.peringkat);
}

function normalizeSkorLalu(rawText: string): string {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '-';
  const lower = cleaned.toLowerCase();
  if (lower.includes('tidak tersedia') || lower.includes('belum tersedia')) {
    return 'Tidak Tersedia';
  }
  const m = cleaned.match(/^(-?\d+(?:[.,]\d+)?\s*%?)/);
  if (m) return m[1].replace(/\s+/g, '');
  return cleaned.slice(0, RAPOR_UPLOAD_LIMITS.skorTahunLalu);
}

function normalizeSumberData(rawText: string): string {
  const cleaned = rawText
    .replace(/\s+/g, ' ')
    .replace(/Pendidika\s+n\b/gi, 'Pendidikan')
    .replace(/Manajem\s+en/gi, 'Manajemen')
    .replace(/Pengemb\s+angan/gi, 'Pengembangan')
    .replace(/Keprofesi\s+an/gi, 'Keprofesian')
    .replace(/Berkelanj\s+utan/gi, 'Berkelanjutan')
    .trim();
  return (cleaned || '-').slice(0, RAPOR_UPLOAD_LIMITS.sumberData);
}

interface ColumnBounds {
  noMax: number;
  indikatorMax: number;
  capaianMax: number;
  skorMax: number;
  definisiMax: number;
  perubahanMax: number;
  skorLaluMax: number;
  peringkatKabMax: number;
  peringkatNasMax: number;
  colWidths: {
    indikator: number;
    capaian: number;
    skor: number;
    perubahan: number;
    skorLalu: number;
    peringkatKab: number;
    peringkatNas: number;
    sumberData: number;
  };
}

const DEFAULT_PORTRAIT_BOUNDS: ColumnBounds = {
  noMax: 95,
  indikatorMax: 145,
  capaianMax: 186,
  skorMax: 228,
  definisiMax: 268,
  perubahanMax: 310,
  skorLaluMax: 350,
  peringkatKabMax: 392,
  peringkatNasMax: 433,
  colWidths: {
    indikator: 41,
    capaian: 41,
    skor: 41,
    perubahan: 41,
    skorLalu: 41,
    peringkatKab: 41,
    peringkatNas: 41,
    sumberData: 45,
  },
};

function detectColumnBoundsFromPage(items: PdfLineItem[]): {
  bounds: ColumnBounds | null;
  tahunRapor: string | null;
  headerMinY: number | null;
} {
  // Look for header keywords near the top of the page
  const topY = items.reduce((max, i) => Math.max(max, i.y), 0);
  const headerItems = items.filter((i) => i.y >= topY - 45);

  const findX = (regex: RegExp, minX = 0): number | null => {
    const match = headerItems.find((i) => i.x >= minX && regex.test(i.str.trim()));
    return match ? match.x : null;
  };

  const xNo = findX(/^No$/i);
  const xInd = findX(/^Indikator$/i, xNo ?? 0);
  const xCap = findX(/^Capaian$/i, xInd ?? 0);
  const xSkor = findX(/^Skor/i, xCap ?? 0);

  if (xInd === null || xCap === null || xSkor === null) {
    return { bounds: null, tahunRapor: null, headerMinY: null };
  }

  const xDef = findX(/^Definisi/i, xSkor + 10);
  const xPer = findX(/^Perubahan/i, (xDef ?? xSkor) + 10);
  const xSkorLalu = findX(/^Skor/i, (xPer ?? xSkor) + 10);
  const xPeringkatKab = findX(/^Peringkat/i, (xSkorLalu ?? xPer ?? xSkor) + 10);
  const xPeringkatNas = findX(/^Peringkat/i, (xPeringkatKab ?? xSkorLalu ?? xSkor) + 15);
  const xSumber = findX(/^Sumber/i, (xPeringkatNas ?? xPeringkatKab ?? xSkor) + 10);

  const step = xCap - xInd;
  const colDef = xDef ?? xSkor + step;
  const colPer = xPer ?? colDef + step;
  const colSkorLalu = xSkorLalu ?? colPer + step;
  const colKab = xPeringkatKab ?? colSkorLalu + step;
  const colNas = xPeringkatNas ?? colKab + step;
  const colSum = xSumber ?? colNas + step;

  const mid = (a: number, b: number) => a + (b - a) * 0.88;

  // Detect year under "Skor Rapor <YYYY>"
  const skorHeaderItems = headerItems.filter((i) => i.x >= xSkor - 6 && i.x < colDef - 4);
  const skorHeaderText = skorHeaderItems.map((i) => i.str).join(' ');
  const yearMatch = skorHeaderText.match(/\b(20\d{2})\b/);

  const headerMinY = headerItems.reduce((min, i) => Math.min(min, i.y), topY);

  return {
    bounds: {
      noMax: xInd - 6,
      indikatorMax: xCap - 5,
      capaianMax: xSkor - 5,
      skorMax: colDef - 5,
      definisiMax: colPer - 5,
      perubahanMax: colSkorLalu - 5,
      skorLaluMax: colKab - 5,
      peringkatKabMax: colNas - 5,
      peringkatNasMax: colSum - 5,
      colWidths: {
        indikator: Math.max(25, xCap - xInd),
        capaian: Math.max(25, xSkor - xCap),
        skor: Math.max(25, colDef - xSkor),
        perubahan: Math.max(25, colSkorLalu - colPer),
        skorLalu: Math.max(25, colKab - colSkorLalu),
        peringkatKab: Math.max(25, colNas - colKab),
        peringkatNas: Math.max(25, colSum - colNas),
        sumberData: Math.max(25, mid(colSum, colSum + step) - colSum),
      },
    },
    tahunRapor: yearMatch ? yearMatch[1] : null,
    headerMinY,
  };
}

let pdfjsBrowserPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function loadPdfJs() {
  if (typeof window === 'undefined') {
    // Node.js environment (unit tests)
    return import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  if (!pdfjsBrowserPromise) {
    pdfjsBrowserPromise = (async () => {
      const [pdfjs, workerMod] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
      return pdfjs;
    })();
  }
  return pdfjsBrowserPromise;
}

/**
 * Parses an official Kemendikdasmen Rapor Pendidikan PDF file (Uint8Array)
 * into structured indicators, scores, official Capaian labels, and year-over-year changes.
 */
export async function parseRaporPdfBuffer(
  bytes: Uint8Array,
  fileName: string
): Promise<UploadedRaporReport> {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    verbosity: 0,
  });
  const doc = await loadingTask.promise;

  let bounds: ColumnBounds = DEFAULT_PORTRAIT_BOUNDS;
  let detectedYear: string | null = null;
  const entriesByCode = new Map<string, UploadedRaporEntry>();
  const orderedCodes: string[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const rawItems: PdfLineItem[] = [];

    for (const raw of content.items) {
      if (!('str' in raw) || typeof raw.str !== 'string') continue;
      const trimmed = raw.str.trim();
      if (!trimmed) continue;
      rawItems.push({
        str: raw.str,
        x: raw.transform[4],
        y: raw.transform[5],
        width: raw.width ?? 0,
        fontName: raw.fontName ?? '',
      });
    }

    if (rawItems.length === 0) continue;

    let contentMaxY = Infinity;
    if (pageNum <= 2) {
      const headerInfo = detectColumnBoundsFromPage(rawItems);
      if (headerInfo.bounds) {
        bounds = headerInfo.bounds;
      }
      if (headerInfo.tahunRapor && !detectedYear) {
        detectedYear = headerInfo.tahunRapor;
      }
      if (headerInfo.headerMinY !== null) {
        contentMaxY = headerInfo.headerMinY - 4;
      }
    }

    const bodyItems = rawItems.filter((i) => i.y < contentMaxY);

    // Find all indicator code anchors in column 0 (No)
    const anchors = bodyItems
      .filter((i) => i.x < bounds.noMax && INDICATOR_CODE_REGEX.test(i.str.trim()))
      .sort((a, b) => b.y - a.y);

    if (anchors.length === 0) continue;

    // Detect "Proporsi peserta didik..." sub-rows in Indikator column so they don't bleed into A.1 / A.2
    const proporsiStops = bodyItems
      .filter(
        (i) =>
          i.x >= bounds.noMax &&
          i.x < bounds.indikatorMax &&
          /^Proporsi\b/i.test(i.str.trim())
      )
      .map((i) => i.y);

    for (let idx = 0; idx < anchors.length; idx++) {
      const anchor = anchors[idx];
      const nextAnchor = anchors[idx + 1];
      const rowTopY = anchor.y + 8;
      let rowBottomY = nextAnchor ? nextAnchor.y + 8 : -Infinity;

      // If a "Proporsi..." sub-row starts below this anchor and above the next anchor, cut before it
      for (const stopY of proporsiStops) {
        if (stopY < anchor.y - 20 && stopY > rowBottomY) {
          rowBottomY = stopY + 6;
        }
      }

      const rowItems = bodyItems.filter((i) => i.y <= rowTopY && i.y > rowBottomY);

      const indikatorCol = rowItems.filter(
        (i) => i.x >= bounds.noMax && i.x < bounds.indikatorMax
      );
      const capaianCol = rowItems.filter(
        (i) => i.x >= bounds.indikatorMax && i.x < bounds.capaianMax
      );
      const skorCol = rowItems.filter(
        (i) => i.x >= bounds.capaianMax && i.x < bounds.skorMax
      );
      const perubahanCol = rowItems.filter(
        (i) => i.x >= bounds.definisiMax && i.x < bounds.perubahanMax
      );
      const skorLaluCol = rowItems.filter(
        (i) => i.x >= bounds.perubahanMax && i.x < bounds.skorLaluMax
      );
      const kabCol = rowItems.filter(
        (i) => i.x >= bounds.skorLaluMax && i.x < bounds.peringkatKabMax
      );
      const nasCol = rowItems.filter(
        (i) => i.x >= bounds.peringkatKabMax && i.x < bounds.peringkatNasMax
      );
      const sumberCol = rowItems.filter((i) => i.x >= bounds.peringkatNasMax);

      // Extract bold title lines from Indikator column (initial contiguous fontName)
      const sortedInd = [...indikatorCol].sort((a, b) =>
        Math.abs(b.y - a.y) > 3.5 ? b.y - a.y : a.x - b.x
      );
      const titleFont = sortedInd[0]?.fontName ?? '';
      const titleItems: PdfLineItem[] = [];
      for (const item of sortedInd) {
        if (titleFont && item.fontName !== titleFont && titleItems.length > 0) break;
        titleItems.push(item);
      }

      const kode = normalizeIndicatorCode(anchor.str);
      if (!kode) continue;

      const parsedTitle = joinWrappedPdfLines(titleItems, bounds.colWidths.indikator);
      const indikator = CANONICAL_INDICATOR_TITLES[kode] || parsedTitle || kode;

      const capaianRaw = joinWrappedPdfLines(capaianCol, bounds.colWidths.capaian);
      const { capaian, capaianDetail } = normalizeCapaian(capaianRaw);

      const skorRaw = joinWrappedPdfLines(skorCol, bounds.colWidths.skor);
      const { skor, skorLabel } = parseIndonesianScore(skorRaw);

      const perubahanRaw = joinWrappedPdfLines(perubahanCol, bounds.colWidths.perubahan);
      const perubahan = normalizePerubahan(perubahanRaw);

      const skorLaluRaw = joinWrappedPdfLines(skorLaluCol, bounds.colWidths.skorLalu);
      const skorTahunLalu = normalizeSkorLalu(skorLaluRaw);

      const peringkatKabKota = normalizePeringkat(
        joinWrappedPdfLines(kabCol, bounds.colWidths.peringkatKab)
      );
      const peringkatNasional = normalizePeringkat(
        joinWrappedPdfLines(nasCol, bounds.colWidths.peringkatNas)
      );
      const sumberData = normalizeSumberData(
        joinWrappedPdfLines(sumberCol, bounds.colWidths.sumberData)
      );

      if (!detectedYear) {
        const srcYear = sumberData.match(/\b(20\d{2})\b/);
        if (srcYear) detectedYear = srcYear[1];
      }

      if (!entriesByCode.has(kode)) {
        orderedCodes.push(kode);
        entriesByCode.set(kode, {
          kode: clip(kode, RAPOR_UPLOAD_LIMITS.kode),
          indikator: clip(indikator, RAPOR_UPLOAD_LIMITS.indikator),
          capaian,
          capaianDetail: clip(capaianDetail, RAPOR_UPLOAD_LIMITS.capaianDetail),
          skor,
          skorLabel: clip(skorLabel, RAPOR_UPLOAD_LIMITS.skorLabel),
          perubahan: clip(perubahan, RAPOR_UPLOAD_LIMITS.perubahan),
          skorTahunLalu: clip(skorTahunLalu, RAPOR_UPLOAD_LIMITS.skorTahunLalu),
          peringkatKabKota: clip(peringkatKabKota, RAPOR_UPLOAD_LIMITS.peringkat),
          peringkatNasional: clip(peringkatNasional, RAPOR_UPLOAD_LIMITS.peringkat),
          sumberData: clip(sumberData, RAPOR_UPLOAD_LIMITS.sumberData),
        });
      }
    }
  }

  const destroyableDoc = doc as unknown as { destroy?: () => Promise<void> };
  if (typeof destroyableDoc.destroy === 'function') {
    await destroyableDoc.destroy();
  } else if (typeof loadingTask.destroy === 'function') {
    await loadingTask.destroy();
  }

  const entries = orderedCodes
    .slice(0, RAPOR_UPLOAD_LIMITS.maxEntries)
    .map((code) => entriesByCode.get(code)!);

  if (entries.length === 0) {
    throw new Error(
      'Tidak ditemukan tabel indikator Rapor Pendidikan di dalam file PDF. Pastikan file adalah unduhan resmi dari Rapor Pendidikan Kemendikdasmen.'
    );
  }

  const fileNameYear = fileName.match(/\b(20\d{2})\b/)?.[1];

  return {
    fileName: clip(fileName || 'rapor-pendidikan.pdf', RAPOR_UPLOAD_LIMITS.fileName),
    tahunRapor: clip(detectedYear || fileNameYear || '2026', RAPOR_UPLOAD_LIMITS.tahunRapor),
    uploadedAtMs: Date.now(),
    entries,
  };
}

/**
 * Parses an official Kemendikdasmen Rapor Pendidikan Excel (.xlsx / .xls) or CSV file
 * downloaded from raporpendidikan.kemdikbud.go.id.
 */
export function parseRaporSpreadsheetBuffer(
  bytes: ArrayBuffer | Uint8Array,
  fileName: string
): UploadedRaporReport {
  const wb = XLSX.read(bytes, { type: 'array' });
  const sheetOrder = [...wb.SheetNames].sort((a, b) => {
    const score = (name: string) => {
      const l = name.toLowerCase();
      if (l.includes('laporan rapor') || l.includes('rapor')) return 0;
      if (l.includes('ringkasan')) return 1;
      return 2;
    };
    return score(a) - score(b);
  });

  const entriesByCode = new Map<string, UploadedRaporEntry>();
  const orderedCodes: string[] = [];
  let detectedYear: string | null = null;

  for (const sheetName of sheetOrder) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (rows.length < 2) continue;

    // Locate header row containing "No"/"Kode" + "Indikator" + "Skor"
    let headerIdx = -1;
    let colNo = -1;
    let colInd = -1;
    let colCap = -1;
    let colSkor = -1;
    let colPerubahan = -1;
    let colSkorLalu = -1;
    let colKab = -1;
    let colNas = -1;
    let colSumber = -1;

    for (let r = 0; r < Math.min(25, rows.length); r++) {
      const cells = rows[r].map((c) => String(c ?? '').replace(/\s+/g, ' ').trim());
      const lower = cells.map((c) => c.toLowerCase());
      const foundInd = lower.findIndex((c) => c === 'indikator' || c.includes('indikator'));
      const foundSkor = lower.findIndex((c) => c.includes('skor rapor') || c === 'skor');
      if (foundInd >= 0 && foundSkor >= 0) {
        headerIdx = r;
        colInd = foundInd;
        colSkor = foundSkor;
        colNo = lower.findIndex(
          (c, idx) => idx <= foundInd && (c === 'no' || c.includes('kode') || c === 'nomor')
        );
        if (colNo < 0 && foundInd > 0) colNo = foundInd - 1;
        colCap = lower.findIndex((c) => c === 'capaian' || (c.includes('capaian') && !c.includes('definisi')));
        colPerubahan = lower.findIndex((c) => c.includes('perubahan'));
        colSkorLalu = lower.findIndex(
          (c, idx) => idx > foundSkor && c.includes('skor rapor')
        );
        colKab = lower.findIndex((c) => c.includes('kab') || c.includes('kota'));
        colNas = lower.findIndex((c) => c.includes('nasional'));
        colSumber = lower.findIndex((c) => c.includes('sumber'));

        const yearMatch = cells[foundSkor].match(/\b(20\d{2})\b/);
        if (yearMatch) detectedYear = yearMatch[1];
        break;
      }
    }

    if (headerIdx < 0) continue;

    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const rawNo = colNo >= 0 ? String(row[colNo] ?? '').trim() : '';
      if (!INDICATOR_CODE_REGEX.test(rawNo)) continue;

      const kode = normalizeIndicatorCode(rawNo);
      if (!kode || entriesByCode.has(kode)) continue;

      const rawInd = String(row[colInd] ?? '').trim();
      const firstLineInd = rawInd.split(/\r?\n/)[0]?.trim() || rawInd;
      const indikator = CANONICAL_INDICATOR_TITLES[kode] || firstLineInd || kode;

      const capRaw = colCap >= 0 ? String(row[colCap] ?? '') : '';
      const { capaian, capaianDetail } = normalizeCapaian(capRaw);

      const rawSkorCell = row[colSkor];
      let skor: number | null = null;
      let skorLabel = 'Tidak Tersedia';
      if (typeof rawSkorCell === 'number' && Number.isFinite(rawSkorCell)) {
        // Excel percentage cells like 0.886 -> 88.6 if capaianDetail mentions '%'
        const scaled =
          rawSkorCell > 0 && rawSkorCell <= 1 && capaianDetail.includes('%')
            ? rawSkorCell * 100
            : rawSkorCell;
        skor = Math.round(Math.max(0, Math.min(100, scaled)) * 100) / 100;
        skorLabel = capaianDetail.includes('%')
          ? `${String(skor).replace('.', ',')}%`
          : String(skor).replace('.', ',');
      } else {
        const parsed = parseIndonesianScore(String(rawSkorCell ?? ''));
        skor = parsed.skor;
        skorLabel = parsed.skorLabel;
      }

      const perubahan =
        colPerubahan >= 0 ? normalizePerubahan(String(row[colPerubahan] ?? '')) : '-';
      const skorTahunLalu =
        colSkorLalu >= 0 ? normalizeSkorLalu(String(row[colSkorLalu] ?? '')) : '-';
      const peringkatKabKota =
        colKab >= 0 ? normalizePeringkat(String(row[colKab] ?? '')) : '-';
      const peringkatNasional =
        colNas >= 0 ? normalizePeringkat(String(row[colNas] ?? '')) : '-';
      const sumberData =
        colSumber >= 0 ? normalizeSumberData(String(row[colSumber] ?? '')) : '-';

      orderedCodes.push(kode);
      entriesByCode.set(kode, {
        kode: clip(kode, RAPOR_UPLOAD_LIMITS.kode),
        indikator: clip(indikator, RAPOR_UPLOAD_LIMITS.indikator),
        capaian,
        capaianDetail: clip(capaianDetail, RAPOR_UPLOAD_LIMITS.capaianDetail),
        skor,
        skorLabel: clip(skorLabel, RAPOR_UPLOAD_LIMITS.skorLabel),
        perubahan: clip(perubahan, RAPOR_UPLOAD_LIMITS.perubahan),
        skorTahunLalu: clip(skorTahunLalu, RAPOR_UPLOAD_LIMITS.skorTahunLalu),
        peringkatKabKota: clip(peringkatKabKota, RAPOR_UPLOAD_LIMITS.peringkat),
        peringkatNasional: clip(peringkatNasional, RAPOR_UPLOAD_LIMITS.peringkat),
        sumberData: clip(sumberData, RAPOR_UPLOAD_LIMITS.sumberData),
      });
    }

    if (orderedCodes.length > 0) break;
  }

  const entries = orderedCodes
    .slice(0, RAPOR_UPLOAD_LIMITS.maxEntries)
    .map((code) => entriesByCode.get(code)!);

  if (entries.length === 0) {
    throw new Error(
      'Tidak ditemukan tabel Rapor Pendidikan pada file Excel/CSV ini. Pastikan menggunakan file unduhan resmi Rapor Pendidikan Kemendikdasmen.'
    );
  }

  const fileNameYear = fileName.match(/\b(20\d{2})\b/)?.[1];

  return {
    fileName: clip(fileName || 'rapor-pendidikan.xlsx', RAPOR_UPLOAD_LIMITS.fileName),
    tahunRapor: clip(detectedYear || fileNameYear || '2026', RAPOR_UPLOAD_LIMITS.tahunRapor),
    uploadedAtMs: Date.now(),
    entries,
  };
}

/**
 * Unified browser entry point accepting PDF (.pdf) or Excel/CSV (.xlsx, .xls, .csv)
 * Rapor Pendidikan files uploaded by a school user.
 */
export async function parseRaporEducationFile(file: File): Promise<UploadedRaporReport> {
  const lowerName = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    return parseRaporPdfBuffer(new Uint8Array(buffer), file.name);
  }

  if (
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.csv') ||
    file.type.includes('spreadsheet') ||
    file.type.includes('excel')
  ) {
    return parseRaporSpreadsheetBuffer(buffer, file.name);
  }

  throw new Error('Format file tidak didukung. Unggah file Rapor Pendidikan berformat PDF (.pdf) atau Excel (.xlsx / .xls).');
}

/**
 * Maps exact priority codes (A.1, A.2, A.3, D.1, D.4, D.8) from an uploaded Rapor Pendidikan
 * into the school's 6 priority RaporScoreItem array (never overwritten by A.1.skor / A.2.skor).
 */
export function extractPriorityScoresFromUploadedRapor(
  report: UploadedRaporReport,
  currentScores: RaporScoreItem[]
): { nextScores: RaporScoreItem[]; matchedCount: number } {
  const byExactCode = new Map<string, UploadedRaporEntry>();
  for (const entry of report.entries) {
    byExactCode.set(entry.kode.toUpperCase(), entry);
  }

  let matchedCount = 0;
  const nextScores: RaporScoreItem[] = PBD_BREAKDOWN_DB.map((defItem) => {
    const existing = currentScores.find((s) => s.kode === defItem.kodeIndikator);
    const uploaded = byExactCode.get(defItem.kodeIndikator.toUpperCase());
    if (uploaded && uploaded.skor !== null && Number.isFinite(uploaded.skor)) {
      matchedCount += 1;
      return {
        kode: defItem.kodeIndikator,
        indikator: defItem.indikator,
        skor: Math.round(Math.max(0, Math.min(100, uploaded.skor)) * 100) / 100,
      };
    }
    return {
      kode: defItem.kodeIndikator,
      indikator: defItem.indikator,
      skor: existing ? existing.skor : defItem.defaultSkor,
    };
  });

  return { nextScores, matchedCount };
}

export interface UploadedRaporSummary {
  total: number;
  baik: number;
  sedang: number;
  kurang: number;
  tidakTersedia: number;
  priorityFoundCount: number;
}

export function summarizeUploadedRapor(report: UploadedRaporReport): UploadedRaporSummary {
  const priorityCodes = new Set(PBD_BREAKDOWN_DB.map((p) => p.kodeIndikator.toUpperCase()));
  let baik = 0;
  let sedang = 0;
  let kurang = 0;
  let tidakTersedia = 0;
  let priorityFoundCount = 0;

  for (const entry of report.entries) {
    if (entry.capaian === 'Baik') baik++;
    else if (entry.capaian === 'Sedang') sedang++;
    else if (entry.capaian === 'Kurang') kurang++;
    else tidakTersedia++;

    if (priorityCodes.has(entry.kode.toUpperCase()) && entry.skor !== null) {
      priorityFoundCount++;
    }
  }

  return {
    total: report.entries.length,
    baik,
    sedang,
    kurang,
    tidakTersedia,
    priorityFoundCount,
  };
}

/**
 * Sanitizes an UploadedRaporReport object for safe storage in localStorage, JSON backups,
 * and Cloud Firestore (enforcing blueprint field limits & array caps).
 */
export function sanitizeUploadedRapor(raw: unknown): UploadedRaporReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.entries) || obj.entries.length === 0) return null;

  const entries: UploadedRaporEntry[] = [];
  for (let i = 0; i < Math.min(obj.entries.length, RAPOR_UPLOAD_LIMITS.maxEntries); i++) {
    const item = obj.entries[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const kode = clip(item.kode, RAPOR_UPLOAD_LIMITS.kode);
    const indikator = clip(item.indikator, RAPOR_UPLOAD_LIMITS.indikator);
    if (!kode || !indikator) continue;

    const rawCap = String(item.capaian ?? 'Tidak Tersedia');
    const capaian: UploadedRaporCapaian =
      rawCap === 'Baik' || rawCap === 'Sedang' || rawCap === 'Kurang'
        ? rawCap
        : 'Tidak Tersedia';

    const rawSkor = item.skor;
    const skor =
      rawSkor === null || rawSkor === undefined || rawSkor === ''
        ? null
        : Number.isFinite(Number(rawSkor))
          ? Math.round(Math.max(0, Math.min(100, Number(rawSkor))) * 100) / 100
          : null;

    entries.push({
      kode,
      indikator,
      capaian,
      capaianDetail: clip(item.capaianDetail || capaian, RAPOR_UPLOAD_LIMITS.capaianDetail),
      skor,
      skorLabel: clip(
        item.skorLabel || (skor !== null ? String(skor).replace('.', ',') : 'Tidak Tersedia'),
        RAPOR_UPLOAD_LIMITS.skorLabel
      ),
      perubahan: clip(item.perubahan || '-', RAPOR_UPLOAD_LIMITS.perubahan),
      skorTahunLalu: clip(item.skorTahunLalu || '-', RAPOR_UPLOAD_LIMITS.skorTahunLalu),
      peringkatKabKota: clip(item.peringkatKabKota || '-', RAPOR_UPLOAD_LIMITS.peringkat),
      peringkatNasional: clip(item.peringkatNasional || '-', RAPOR_UPLOAD_LIMITS.peringkat),
      sumberData: clip(item.sumberData || '-', RAPOR_UPLOAD_LIMITS.sumberData),
    });
  }

  if (entries.length === 0) return null;

  const uploadedAtMs = Number(obj.uploadedAtMs);
  return {
    fileName: clip(obj.fileName || 'rapor-pendidikan.pdf', RAPOR_UPLOAD_LIMITS.fileName),
    tahunRapor: clip(obj.tahunRapor || '2026', RAPOR_UPLOAD_LIMITS.tahunRapor),
    uploadedAtMs: Number.isFinite(uploadedAtMs) && uploadedAtMs > 0 ? Math.round(uploadedAtMs) : Date.now(),
    entries,
  };
}
