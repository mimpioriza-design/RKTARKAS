import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolData } from '../types/pbd';
import {
  calculateArkasSubtotal,
  calculatePaguSummary,
  calculateSchoolBudget,
  formatRupiah,
  getCapaianInfo,
  sanitizeLogoUrl,
} from './pbdLogic';
import type { PrintSectionFilter } from './printDocument';

interface DocWithAutoTable extends jsPDF {
  lastAutoTable?: { finalY: number };
}

function drawSectionHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  logoUrl = ''
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const cleanLogo = sanitizeLogoUrl(logoUrl);

  if (cleanLogo && /^data:image\/(png|jpeg|jpg);base64,/i.test(cleanLogo)) {
    const imgFormat = cleanLogo.toLowerCase().startsWith('data:image/png') ? 'PNG' : 'JPEG';
    try {
      doc.addImage(cleanLogo, imgFormat, marginX, 10.5, 12.5, 12.5);
    } catch {
      // Ignore malformed image data in PDF export
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(title, pageWidth / 2, 16, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, pageWidth / 2, 21.5, { align: 'center' });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(marginX, 24.5, pageWidth - marginX, 24.5);
  doc.setLineWidth(0.2);
  doc.line(marginX, 25.4, pageWidth - marginX, 25.4);

  return 29;
}

function drawIdentityBox(doc: jsPDF, school: SchoolData, startY: number): number {
  const id = school.identity;
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const boxWidth = pageWidth - marginX * 2;
  const boxHeight = 19;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, startY, boxWidth, boxHeight, 1.5, 1.5, 'FD');

  const leftLabelX = marginX + 4;
  const leftColonX = marginX + 44;
  const leftValX = marginX + 47;

  const rightLabelX = marginX + boxWidth / 2 + 4;
  const rightColonX = marginX + boxWidth / 2 + 38;
  const rightValX = marginX + boxWidth / 2 + 41;

  const rows: Array<[[string, string, boolean], [string, string, boolean]]> = [
    [
      ['Nama Satuan Pendidikan', id.namaSekolah || '-', true],
      ['Tahun Anggaran', id.tahun || '2026', true],
    ],
    [
      ['NPSN', id.npsn || '-', true],
      ['Kabupaten / Kota', id.kabKota || '-', false],
    ],
    [
      ['Sumber Dana', id.sumberDana || '-', false],
      ['Tanggal Dokumen', id.tanggal || '-', false],
    ],
  ];

  doc.setFontSize(8.5);
  rows.forEach(([left, right], idx) => {
    const y = startY + 5.2 + idx * 5.2;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(left[0], leftLabelX, y);
    doc.text(':', leftColonX, y);
    doc.setFont('helvetica', left[2] ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(left[1].slice(0, 48), leftValX, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(right[0], rightLabelX, y);
    doc.text(':', rightColonX, y);
    doc.setFont('helvetica', right[2] ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(right[1].slice(0, 48), rightValX, y);
  });

  return startY + boxHeight + 4.5;
}

function drawSignatureBlock(doc: jsPDF, school: SchoolData, startY: number): void {
  const id = school.identity;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  let y = startY + 9;
  if (y + 38 > pageHeight - 10) {
    doc.addPage();
    y = 24;
  }

  const leftCenterX = pageWidth * 0.25;
  const rightCenterX = pageWidth * 0.75;

  const kepsekName = id.kepsek?.trim() || '( .......................... )';
  const nipKepsek = `NIP. ${id.nipKepsek?.trim() || '-'}`;
  const kota = id.kabKota?.trim() || 'Kabupaten / Kota';
  const tanggal = id.tanggal?.trim() || '';
  const bendaharaName = id.bendahara?.trim() || '( .......................... )';

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);

  // Left: Kepala Satuan Pendidikan
  doc.setFont('helvetica', 'normal');
  doc.text('Mengetahui,', leftCenterX, y, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('Kepala Satuan Pendidikan', leftCenterX, y + 4.5, { align: 'center' });

  const nameY = y + 25;
  doc.text(kepsekName, leftCenterX, nameY, { align: 'center' });
  const kepsekWidth = doc.getTextWidth(kepsekName);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.25);
  doc.line(leftCenterX - kepsekWidth / 2, nameY + 1, leftCenterX + kepsekWidth / 2, nameY + 1);

  doc.setFont('helvetica', 'normal');
  doc.text(nipKepsek, leftCenterX, nameY + 5, { align: 'center' });

  // Right: Bendahara BOSP / Sekolah
  doc.setFont('helvetica', 'normal');
  doc.text(tanggal ? `${kota}, ${tanggal}` : kota, rightCenterX, y, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('Bendahara BOSP / Sekolah', rightCenterX, y + 4.5, { align: 'center' });

  doc.text(bendaharaName, rightCenterX, nameY, { align: 'center' });
  const bendaharaWidth = doc.getTextWidth(bendaharaName);
  doc.line(
    rightCenterX - bendaharaWidth / 2,
    nameY + 1,
    rightCenterX + bendaharaWidth / 2,
    nameY + 1
  );

  doc.setFont('helvetica', 'normal');
  doc.text('NIP. -', rightCenterX, nameY + 5, { align: 'center' });
}

export function buildSchoolPdfDoc(
  school: SchoolData,
  section: PrintSectionFilter = 'all',
  fallbackLogoUrl = ''
): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  }) as DocWithAutoTable;

  const id = school.identity;
  const effectiveLogo = sanitizeLogoUrl(id.logoUrl) || sanitizeLogoUrl(fallbackLogoUrl);
  const subtitle = `${id.namaSekolah || '-'} — TAHUN ANGGARAN ${id.tahun || '2026'}`;
  let hasRenderedSection = false;

  // 1. Ringkasan Rapor Pendidikan
  if (section === 'all' || section === 'rapor') {
    const headerY = drawSectionHeader(
      doc,
      'RINGKASAN RAPOR PENDIDIKAN & IDENTIFIKASI PBD',
      subtitle,
      effectiveLogo
    );
    const tableY = drawIdentityBox(doc, school, headerY);

    const raporBody =
      school.raporScores.length > 0
        ? school.raporScores.map((item, idx) => {
            const cap = getCapaianInfo(item.skor);
            return [
              String(idx + 1),
              item.kode,
              item.indikator,
              item.skor.toFixed(1),
              cap.label,
            ];
          })
        : [['-', '-', 'Belum ada data Rapor Pendidikan.', '-', '-']];

    autoTable(doc, {
      startY: tableY,
      margin: { left: 14, right: 14 },
      head: [['No', 'Kode', 'Indikator Prioritas Rapor Pendidikan', 'Skor (0–100)', 'Kategori Capaian']],
      body: raporBody,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        textColor: [15, 23, 42],
        lineColor: [51, 65, 85],
        lineWidth: 0.2,
        cellPadding: 2.5,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        1: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
        2: { halign: 'left' },
        3: { halign: 'center', cellWidth: 30, fontStyle: 'bold' },
        4: { halign: 'center', cellWidth: 36, fontStyle: 'bold' },
      },
    });

    drawSignatureBlock(doc, school, doc.lastAutoTable?.finalY ?? tableY + 40);
    hasRenderedSection = true;
  }

  // 2. Lembar Kerja RKT
  if (section === 'all' || section === 'rkt') {
    if (hasRenderedSection) doc.addPage();
    const headerY = drawSectionHeader(
      doc,
      'LEMBAR KERJA RENCANA KERJA TAHUNAN (RKT)',
      'PERENCANAAN BERBASIS DATA (PBD) SATUAN PENDIDIKAN',
      effectiveLogo
    );
    const tableY = drawIdentityBox(doc, school, headerY);

    const rktBody =
      school.rktList.length > 0
        ? school.rktList.map((r, idx) => [
            String(idx + 1),
            r.identifikasi,
            r.akarMasalah,
            r.kegiatanBenahi,
            r.implementasi,
            r.butuhBiaya,
          ])
        : [['-', 'Belum ada data RKT.', '-', '-', '-', '-']];

    autoTable(doc, {
      startY: tableY,
      margin: { left: 14, right: 14 },
      head: [
        [
          'No',
          'Identifikasi',
          'Akar Masalah',
          'Kegiatan Benahi',
          'Penjelasan Implementasi Kegiatan',
          'Butuh Biaya?',
        ],
      ],
      body: rktBody,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.2,
        textColor: [15, 23, 42],
        lineColor: [51, 65, 85],
        lineWidth: 0.2,
        cellPadding: 2.3,
        valign: 'top',
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 11 },
        1: { cellWidth: 38, fontStyle: 'bold' },
        2: { cellWidth: 48 },
        3: { cellWidth: 50, fontStyle: 'bold' },
        4: { cellWidth: 'auto' },
        5: { halign: 'center', cellWidth: 22, fontStyle: 'bold' },
      },
    });

    drawSignatureBlock(doc, school, doc.lastAutoTable?.finalY ?? tableY + 40);
    hasRenderedSection = true;
  }

  // 3. Lembar Kerja ARKAS
  if (section === 'all' || section === 'arkas') {
    if (hasRenderedSection) doc.addPage();
    const headerY = drawSectionHeader(
      doc,
      'LEMBAR KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (ARKAS)',
      subtitle,
      effectiveLogo
    );
    const tableY = drawIdentityBox(doc, school, headerY);
    const totalBudget = calculateSchoolBudget(school.arkasList);
    const paguInfo = calculatePaguSummary(id.paguBos, totalBudget);

    const arkasBody =
      school.arkasList.length > 0
        ? school.arkasList.map((a, idx) => {
            const sub = calculateArkasSubtotal(a.jumlah, a.hargaSatuan);
            return [
              String(idx + 1),
              a.kegiatanBenahi,
              a.kodeArkas,
              a.kegiatanArkas,
              a.uraian,
              a.bulan,
              String(a.jumlah),
              a.satuan,
              formatRupiah(a.hargaSatuan),
              formatRupiah(sub),
            ];
          })
        : [['-', 'Belum ada data anggaran ARKAS.', '-', '-', '-', '-', '-', '-', '-', '-']];

    const arkasFoot: Array<Array<{ content: string; colSpan?: number; styles: Record<string, unknown> }>> = [
      [
        {
          content: 'JUMLAH TOTAL ANGGARAN ARKAS',
          colSpan: 9,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: formatRupiah(totalBudget),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ],
    ];

    if (paguInfo.paguBos > 0) {
      arkasFoot.push([
        {
          content: `PAGU ANGGARAN BOS (DINAS) — SERAPAN ${paguInfo.persenSerapan}%`,
          colSpan: 9,
          styles: { halign: 'right', fontStyle: 'bold', fillColor: [239, 246, 255] },
        },
        {
          content: formatRupiah(paguInfo.paguBos),
          styles: { halign: 'right', fontStyle: 'bold', fillColor: [239, 246, 255] },
        },
      ]);
      arkasFoot.push([
        {
          content:
            paguInfo.sisaPagu < 0
              ? 'KELEBIHAN DARI PAGU BOS DINAS'
              : 'SISA PAGU ANGGARAN BOS (BOLEH DIKELUARKAN)',
          colSpan: 9,
          styles: {
            halign: 'right',
            fontStyle: 'bold',
            fillColor: paguInfo.sisaPagu < 0 ? [254, 226, 226] : [236, 253, 245],
          },
        },
        {
          content:
            paguInfo.sisaPagu < 0
              ? `-${formatRupiah(paguInfo.kelebihanPagu)}`
              : formatRupiah(paguInfo.sisaPagu),
          styles: {
            halign: 'right',
            fontStyle: 'bold',
            fillColor: paguInfo.sisaPagu < 0 ? [254, 226, 226] : [236, 253, 245],
          },
        },
      ]);
    }

    autoTable(doc, {
      startY: tableY,
      margin: { left: 14, right: 14 },
      head: [
        [
          'No',
          'Kegiatan Benahi',
          'Kode BOS',
          'Kegiatan ARKAS',
          'Uraian Barang / Jasa',
          'Bulan',
          'Vol',
          'Satuan',
          'Harga Satuan',
          'Total',
        ],
      ],
      body: arkasBody,
      foot: arkasFoot,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        textColor: [15, 23, 42],
        lineColor: [51, 65, 85],
        lineWidth: 0.2,
        cellPadding: 2,
        valign: 'top',
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 32 },
        2: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
        3: { cellWidth: 38 },
        4: { cellWidth: 'auto', fontStyle: 'bold' },
        5: { halign: 'center', cellWidth: 25 },
        6: { halign: 'center', cellWidth: 11 },
        7: { halign: 'center', cellWidth: 16 },
        8: { halign: 'right', cellWidth: 26 },
        9: { halign: 'right', cellWidth: 29, fontStyle: 'bold' },
      },
    });

    drawSignatureBlock(doc, school, doc.lastAutoTable?.finalY ?? tableY + 40);
  }

  // Footer nomor halaman
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.text(
      `Dokumen PBD RKT & ARKAS — ${id.namaSekolah || 'Satuan Pendidikan'}`,
      14,
      pageHeight - 6
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - 14, pageHeight - 6, {
      align: 'right',
    });
  }

  return doc;
}

/**
 * Generates and triggers an immediate PDF file download in the browser.
 * Works reliably inside sandboxed iframes where `window.print()` is blocked.
 */
export function downloadSchoolPdf(
  school: SchoolData,
  section: PrintSectionFilter = 'all',
  fallbackLogoUrl = ''
): string {
  const doc = buildSchoolPdfDoc(school, section, fallbackLogoUrl);
  const safeName = (school.identity.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9_-]/g, '_');
  const suffix = section === 'all' ? 'Lengkap' : section.toUpperCase();
  const filename = `Dokumen_PBD_${suffix}_${safeName}_${school.identity.tahun || '2026'}.pdf`;

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
