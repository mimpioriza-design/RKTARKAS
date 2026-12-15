import type { SchoolData } from '../types/pbd';
import {
  calculateArkasSubtotal,
  calculatePaguSummary,
  calculateSchoolBudget,
  formatRupiah,
  getCapaianInfo,
  sanitizeLogoUrl,
} from './pbdLogic';

export type PrintSectionFilter = 'all' | 'rapor' | 'rkt' | 'arkas';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildDocHeaderHtml(title: string, subtitle: string, logoUrl: string): string {
  const cleanLogo = sanitizeLogoUrl(logoUrl);
  if (cleanLogo) {
    return `
      <div class="doc-header has-logo">
        <img class="doc-logo" src="${escapeHtml(cleanLogo)}" alt="Logo Satuan Pendidikan" />
        <div class="doc-header-text">
          <h1>${title}</h1>
          <p>${subtitle}</p>
        </div>
        <div class="doc-logo-spacer" aria-hidden="true"></div>
      </div>
    `;
  }
  return `
    <div class="doc-header">
      <h1>${title}</h1>
      <p>${subtitle}</p>
    </div>
  `;
}

function buildIdentityGridHtml(school: SchoolData, includePagu = false): string {
  const id = school.identity;
  const paguRow =
    includePagu && id.paguBos > 0
      ? `<div class="id-row"><span class="id-label">Pagu Anggaran BOS</span><span class="id-sep">:</span><span class="id-val mono bold">${escapeHtml(formatRupiah(id.paguBos))}</span></div>`
      : '';
  return `
    <div class="identity-grid">
      <div class="id-row"><span class="id-label">Nama Satuan Pendidikan</span><span class="id-sep">:</span><span class="id-val bold">${escapeHtml(id.namaSekolah || '-')}</span></div>
      <div class="id-row"><span class="id-label">Tahun Anggaran</span><span class="id-sep">:</span><span class="id-val bold">${escapeHtml(id.tahun || '2026')}</span></div>
      <div class="id-row"><span class="id-label">NPSN</span><span class="id-sep">:</span><span class="id-val mono bold">${escapeHtml(id.npsn || '-')}</span></div>
      <div class="id-row"><span class="id-label">Kabupaten / Kota</span><span class="id-sep">:</span><span class="id-val">${escapeHtml(id.kabKota || '-')}</span></div>
      <div class="id-row"><span class="id-label">Sumber Dana</span><span class="id-sep">:</span><span class="id-val">${escapeHtml(id.sumberDana || '-')}</span></div>
      <div class="id-row"><span class="id-label">Tanggal Dokumen</span><span class="id-sep">:</span><span class="id-val">${escapeHtml(id.tanggal || '-')}</span></div>
      ${paguRow}
    </div>
  `;
}

function buildSignatureBlockHtml(school: SchoolData, sectionLabel: string): string {
  const id = school.identity;
  const kepsekName = id.kepsek?.trim() || '( .......................... )';
  const nipKepsek = id.nipKepsek?.trim() || '-';
  const bendaharaName = id.bendahara?.trim() || '( .......................... )';
  const kota = id.kabKota?.trim() || 'Kabupaten / Kota';
  const tanggal = id.tanggal?.trim() || '';

  return `
    <div class="signature-block" data-signature-section="${escapeHtml(sectionLabel)}">
      <div class="sig-col">
        <p class="sig-lead">Mengetahui,</p>
        <p class="sig-role">Kepala Satuan Pendidikan</p>
        <div class="sig-space"></div>
        <p class="sig-name">${escapeHtml(kepsekName)}</p>
        <p class="sig-nip">NIP. ${escapeHtml(nipKepsek)}</p>
      </div>
      <div class="sig-col">
        <p class="sig-lead">${escapeHtml(kota)}${tanggal ? `, ${escapeHtml(tanggal)}` : ''}</p>
        <p class="sig-role">Bendahara BOSP / Sekolah</p>
        <div class="sig-space"></div>
        <p class="sig-name">${escapeHtml(bendaharaName)}</p>
        <p class="sig-nip">NIP. -</p>
      </div>
    </div>
  `;
}

function buildRaporSectionHtml(school: SchoolData, logoUrl: string): string {
  const rows = school.raporScores
    .map((item, idx) => {
      const cap = getCapaianInfo(item.skor);
      return `
        <tr>
          <td class="center">${idx + 1}</td>
          <td class="center mono bold">${escapeHtml(item.kode)}</td>
          <td class="bold">${escapeHtml(item.indikator)}</td>
          <td class="center mono bold">${escapeHtml(item.skor.toFixed(1))}</td>
          <td class="center bold">${escapeHtml(cap.label)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="doc-section" data-doc-section="rapor">
      ${buildDocHeaderHtml(
        'RINGKASAN RAPOR PENDIDIKAN &amp; IDENTIFIKASI PBD',
        `${escapeHtml(school.identity.namaSekolah || '-')} — TAHUN ANGGARAN ${escapeHtml(school.identity.tahun || '2026')}`,
        logoUrl
      )}
      ${buildIdentityGridHtml(school)}
      <table>
        <thead>
          <tr>
            <th style="width: 36px;">No</th>
            <th style="width: 72px;">Kode</th>
            <th>Indikator Prioritas Rapor Pendidikan</th>
            <th style="width: 90px;">Skor (0–100)</th>
            <th style="width: 110px;">Kategori Capaian</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows ||
            '<tr><td colspan="5" class="center muted">Belum ada data Rapor Pendidikan.</td></tr>'
          }
        </tbody>
      </table>
      ${buildSignatureBlockHtml(school, 'Rapor Pendidikan')}
    </section>
  `;
}

function buildRktSectionHtml(
  school: SchoolData,
  forcePageBreak: boolean,
  logoUrl: string
): string {
  const rows = school.rktList
    .map(
      (r, idx) => `
      <tr>
        <td class="center">${idx + 1}</td>
        <td class="bold">${escapeHtml(r.identifikasi)}</td>
        <td>${escapeHtml(r.akarMasalah)}</td>
        <td class="bold">${escapeHtml(r.kegiatanBenahi)}</td>
        <td>${escapeHtml(r.implementasi)}</td>
        <td class="center bold">${escapeHtml(r.butuhBiaya)}</td>
      </tr>
    `
    )
    .join('');

  return `
    <section class="doc-section ${forcePageBreak ? 'page-break' : ''}" data-doc-section="rkt">
      ${buildDocHeaderHtml(
        'LEMBAR KERJA RENCANA KERJA TAHUNAN (RKT)',
        'PERENCANAAN BERBASIS DATA (PBD) SATUAN PENDIDIKAN',
        logoUrl
      )}
      ${buildIdentityGridHtml(school)}
      <table>
        <thead>
          <tr>
            <th style="width: 34px;">No</th>
            <th style="width: 15%;">Identifikasi</th>
            <th style="width: 18%;">Akar Masalah</th>
            <th style="width: 18%;">Kegiatan Benahi</th>
            <th>Penjelasan Implementasi Kegiatan</th>
            <th style="width: 82px;">Butuh Biaya?</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows ||
            '<tr><td colspan="6" class="center muted">Belum ada data RKT.</td></tr>'
          }
        </tbody>
      </table>
      ${buildSignatureBlockHtml(school, 'RKT')}
    </section>
  `;
}

function buildArkasSectionHtml(
  school: SchoolData,
  forcePageBreak: boolean,
  logoUrl: string
): string {
  const totalBudget = calculateSchoolBudget(school.arkasList);
  const paguInfo = calculatePaguSummary(school.identity.paguBos, totalBudget);
  const rows = school.arkasList
    .map((a, idx) => {
      const sub = calculateArkasSubtotal(a.jumlah, a.hargaSatuan);
      return `
        <tr>
          <td class="center">${idx + 1}</td>
          <td>${escapeHtml(a.kegiatanBenahi)}</td>
          <td class="center mono bold">${escapeHtml(a.kodeArkas)}</td>
          <td>${escapeHtml(a.kegiatanArkas)}</td>
          <td class="bold">${escapeHtml(a.uraian)}</td>
          <td class="center">${escapeHtml(a.bulan)}</td>
          <td class="center mono">${escapeHtml(a.jumlah)}</td>
          <td class="center">${escapeHtml(a.satuan)}</td>
          <td class="right mono">${escapeHtml(formatRupiah(a.hargaSatuan))}</td>
          <td class="right mono bold">${escapeHtml(formatRupiah(sub))}</td>
        </tr>
      `;
    })
    .join('');

  const paguFooterRows =
    paguInfo.paguBos > 0
      ? `
          <tr class="pagu-row">
            <td colspan="9" class="right bold">PAGU ANGGARAN BOS (DINAS) — SERAPAN ${escapeHtml(paguInfo.persenSerapan)}%</td>
            <td class="right mono bold">${escapeHtml(formatRupiah(paguInfo.paguBos))}</td>
          </tr>
          <tr class="${paguInfo.sisaPagu < 0 ? 'over-pagu-row' : 'sisa-pagu-row'}">
            <td colspan="9" class="right bold">${
              paguInfo.sisaPagu < 0
                ? 'KELEBIHAN DARI PAGU BOS DINAS'
                : 'SISA PAGU ANGGARAN BOS (BOLEH DIKELUARKAN)'
            }</td>
            <td class="right mono bold">${escapeHtml(
              paguInfo.sisaPagu < 0
                ? `-${formatRupiah(paguInfo.kelebihanPagu)}`
                : formatRupiah(paguInfo.sisaPagu)
            )}</td>
          </tr>
        `
      : '';

  return `
    <section class="doc-section ${forcePageBreak ? 'page-break' : ''}" data-doc-section="arkas">
      ${buildDocHeaderHtml(
        'LEMBAR KERJA RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (ARKAS)',
        `${escapeHtml(school.identity.namaSekolah || '-')} — TAHUN ANGGARAN ${escapeHtml(school.identity.tahun || '2026')}`,
        logoUrl
      )}
      ${buildIdentityGridHtml(school, true)}
      <table>
        <thead>
          <tr>
            <th style="width: 30px;">No</th>
            <th style="width: 13%;">Kegiatan Benahi</th>
            <th style="width: 66px;">Kode</th>
            <th style="width: 15%;">Kegiatan ARKAS</th>
            <th style="width: 16%;">Uraian Kegiatan / Barang</th>
            <th style="width: 10%;">Bulan</th>
            <th style="width: 44px;">Vol</th>
            <th style="width: 54px;">Satuan</th>
            <th style="width: 86px;">Harga Satuan</th>
            <th style="width: 96px;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows ||
            '<tr><td colspan="10" class="center muted">Belum ada data anggaran ARKAS.</td></tr>'
          }
        </tbody>
        <tfoot>
          <tr class="total-row">
            <td colspan="9" class="right bold">JUMLAH TOTAL ANGGARAN ARKAS</td>
            <td class="right mono bold">${escapeHtml(formatRupiah(totalBudget))}</td>
          </tr>
          ${paguFooterRows}
        </tfoot>
      </table>
      ${buildSignatureBlockHtml(school, 'ARKAS')}
    </section>
  `;
}

export function buildPrintableDocumentHtml(
  school: SchoolData,
  section: PrintSectionFilter = 'all',
  fallbackLogoUrl = ''
): string {
  const titleName = school.identity.namaSekolah || 'Satuan Pendidikan';
  const tahun = school.identity.tahun || '2026';
  const effectiveLogo = sanitizeLogoUrl(school.identity.logoUrl) || sanitizeLogoUrl(fallbackLogoUrl);

  const sections: string[] = [];
  if (section === 'all' || section === 'rapor') {
    sections.push(buildRaporSectionHtml(school, effectiveLogo));
  }
  if (section === 'all' || section === 'rkt') {
    sections.push(buildRktSectionHtml(school, sections.length > 0, effectiveLogo));
  }
  if (section === 'all' || section === 'arkas') {
    sections.push(buildArkasSectionHtml(school, sections.length > 0, effectiveLogo));
  }

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Dokumen PBD RKT &amp; ARKAS - ${escapeHtml(titleName)} (${escapeHtml(tahun)})</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 12mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 10;
      background: #0f172a;
      color: #ffffff;
      padding: 10px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .toolbar-title {
      font-weight: 700;
      font-size: 13px;
    }
    .toolbar-btn {
      background: #2563eb;
      color: #ffffff;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
    }
    .toolbar-btn:hover { background: #1d4ed8; }
    .sheet {
      max-width: 1120px;
      margin: 18px auto;
      background: #ffffff;
      padding: 26px 30px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
    }
    .doc-section {
      margin-bottom: 28px;
    }
    .doc-section:last-child {
      margin-bottom: 0;
    }
    .doc-header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .doc-header.has-logo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .doc-logo {
      width: 52px;
      height: 52px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .doc-logo-spacer {
      width: 52px;
      flex-shrink: 0;
    }
    .doc-header-text {
      flex: 1;
      text-align: center;
    }
    .doc-header h1 {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.4px;
      text-transform: uppercase;
    }
    .doc-header p {
      margin: 3px 0 0;
      font-size: 11px;
      font-weight: 600;
      color: #334155;
    }
    .identity-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px 24px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 14px;
      margin-bottom: 14px;
      font-size: 11px;
    }
    .id-row {
      display: flex;
      align-items: baseline;
    }
    .id-label {
      width: 145px;
      flex-shrink: 0;
      color: #475569;
      font-weight: 600;
    }
    .id-sep { margin-right: 8px; }
    .id-val { flex: 1; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    th, td {
      border: 1px solid #1e293b;
      padding: 5px 7px;
      vertical-align: top;
    }
    thead th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
      text-align: center;
    }
    tfoot .total-row td {
      background: #f1f5f9;
      font-weight: 700;
    }
    tfoot .pagu-row td {
      background: #eff6ff;
      color: #1e3a8a;
      font-weight: 700;
    }
    tfoot .sisa-pagu-row td {
      background: #ecfdf5;
      color: #065f46;
      font-weight: 700;
    }
    tfoot .over-pagu-row td {
      background: #fee2e2;
      color: #991b1b;
      font-weight: 700;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .mono { font-family: 'Consolas', 'Courier New', monospace; }
    .muted { color: #64748b; padding: 14px !important; }
    .signature-block {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 26px;
      padding-top: 8px;
      text-align: center;
      font-size: 11px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-col p { margin: 2px 0; }
    .sig-role { font-weight: 700; }
    .sig-space { height: 64px; }
    .sig-name {
      font-weight: 700;
      text-decoration: underline;
    }
    .page-break {
      margin-top: 32px;
      padding-top: 24px;
      border-top: 2px dashed #cbd5e1;
    }
    @media print {
      body { background: #ffffff; }
      .toolbar { display: none !important; }
      .sheet {
        max-width: none;
        margin: 0;
        padding: 0;
        border: none;
        border-radius: 0;
      }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      .page-break {
        margin-top: 0;
        padding-top: 0;
        border-top: none;
        break-before: page;
        page-break-before: always;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="toolbar-title">Dokumen Siap Cetak — ${escapeHtml(titleName)} (${escapeHtml(tahun)})</span>
    <button type="button" class="toolbar-btn" onclick="window.print()">Cetak / Simpan PDF</button>
  </div>
  <div class="sheet">
    ${sections.join('\n')}
  </div>
</body>
</html>`;
}

/**
 * Prints the formatted school PBD document using a clean off-screen iframe so
 * CSS glass wrappers, sticky headers, and scrollbars never clip or break output.
 * Falls back to `window.print()` if iframe printing is blocked by the host browser.
 */
export function printSchoolDocument(
  school: SchoolData,
  section: PrintSectionFilter = 'all',
  fallbackLogoUrl = ''
): boolean {
  const html = buildPrintableDocumentHtml(school, section, fallbackLogoUrl);

  try {
    const existingFrame = document.getElementById('pbd-hidden-print-frame');
    if (existingFrame && existingFrame.parentNode) {
      existingFrame.parentNode.removeChild(existingFrame);
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'pbd-hidden-print-frame';
    iframe.title = 'Cetak Dokumen PBD';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    let printed = false;
    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup();
          window.print();
          return;
        }
        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
        window.setTimeout(cleanup, 60000);
      } catch {
        cleanup();
        try {
          window.print();
        } catch {
          // Ignore blocked print in strict sandboxed frames
        }
      }
    };

    iframe.onload = triggerPrint;
    iframe.srcdoc = html;
    document.body.appendChild(iframe);

    // Safety trigger if onload doesn't fire synchronously in some browsers
    window.setTimeout(triggerPrint, 350);
    return true;
  } catch {
    try {
      window.print();
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Downloads a standalone, self-contained HTML file ready to print or Save as PDF
 * in any browser (guaranteed fallback when embedded iframes block window.print()).
 */
export function downloadPrintableHtml(
  school: SchoolData,
  section: PrintSectionFilter = 'all',
  fallbackLogoUrl = ''
): void {
  const html = buildPrintableDocumentHtml(school, section, fallbackLogoUrl);
  const safeName = (school.identity.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9_-]/g, '_');
  const sectionSuffix = section === 'all' ? 'Lengkap' : section.toUpperCase();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Cetak_PBD_${sectionSuffix}_${safeName}_${school.identity.tahun || '2026'}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
