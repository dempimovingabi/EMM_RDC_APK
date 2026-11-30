// js/utils/report-export.js
// Export PDF (taille 12..24 & 14 polices), Word (.doc), raccourcis par module & persistance — EMM RD CONGO

const STORAGE_MODULE_REPORTS_KEY = 'emm_modules_reports_v1';

export const REPORT_FONT_SIZES = [12, 14, 16, 18, 20, 22, 24];

export const REPORT_FONT_FAMILIES = [
  { id: '12', label: '1. Police 12 (Arial / Sans-Serif)', css: "Arial, Helvetica, sans-serif" },
  { id: 'arial', label: '2. Arial', css: "Arial, Helvetica, sans-serif" },
  { id: 'calibri', label: '3. Calibri', css: "Calibri, 'Segoe UI', Arial, sans-serif" },
  { id: 'times', label: '4. Times New Roman', css: "'Times New Roman', Times, serif" },
  { id: 'georgia', label: '5. Georgia', css: "Georgia, serif" },
  { id: 'verdana', label: '6. Verdana', css: "Verdana, Geneva, sans-serif" },
  { id: 'tahoma', label: '7. Tahoma', css: "Tahoma, Geneva, sans-serif" },
  { id: 'trebuchet', label: '8. Trebuchet MS', css: "'Trebuchet MS', 'Segoe UI', sans-serif" },
  { id: 'segoe', label: '9. Segoe UI', css: "'Segoe UI', Roboto, Arial, sans-serif" },
  { id: 'roboto', label: '10. Roboto', css: "Roboto, 'Helvetica Neue', Arial, sans-serif" },
  { id: 'courier', label: '11. Courier New', css: "'Courier New', Courier, monospace" },
  { id: 'garamond', label: '12. Garamond', css: "Garamond, Baskerville, 'Times New Roman', serif" },
  { id: 'palatino', label: '13. Palatino Linotype', css: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
  { id: 'lucida', label: '14. Lucida Sans', css: "'Lucida Sans Unicode', 'Lucida Grande', sans-serif" }
];

export const PRINTABLE_MODULES_LIST = [
  { id: 'depouillement', label: '🧾 Dépouillement' },
  { id: 'frequences', label: '📈 Fréquences' },
  { id: 'finance', label: '💰 Suivi de versement' },
  { id: 'patrimoine', label: '🏛️ Patrimoine' },
  { id: 'archives', label: '🗂️ Archives' },
  { id: 'administration', label: '🛡️ Administration' },
  { id: 'dashboard', label: '📊 Tableau de bord' },
  { id: 'tutoriels', label: '📚 Tutoriels & Guides' }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeReportFileName(name = 'rapport_emm_rdc') {
  return (
    String(name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, '_')
      .replace(/^_+|_+$/g, '') || 'rapport_emm_rdc'
  );
}

export function getFontCss(fontChoice = '12') {
  const found = REPORT_FONT_FAMILIES.find((f) => String(f.id) === String(fontChoice));
  return found ? found.css : "Arial, Helvetica, sans-serif";
}

export function saveModuleReportSnapshot(routeId, payload = {}) {
  if (!routeId) return;
  try {
    const raw = localStorage.getItem(STORAGE_MODULE_REPORTS_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[String(routeId)] = {
      routeId: String(routeId),
      title: payload.title || routeId,
      globalHtml: payload.globalHtml || '',
      detailHtml: payload.detailHtml || '',
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_MODULE_REPORTS_KEY, JSON.stringify(map));
  } catch (_) {}
}

export function getSavedModuleReportSnapshot(routeId) {
  try {
    const raw = localStorage.getItem(STORAGE_MODULE_REPORTS_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return map[String(routeId)] || null;
  } catch (_) {
    return null;
  }
}

export function renderPrintStyleControls({
  sizeId = 'emm-print-size',
  fontId = 'emm-print-font',
  defaultSize = 12,
  defaultFont = '12'
} = {}) {
  const safeSize = REPORT_FONT_SIZES.includes(Number(defaultSize)) ? Number(defaultSize) : 12;
  const sizeOptions = REPORT_FONT_SIZES.map(
    (sz) => `<option value="${sz}" ${sz === safeSize ? 'selected' : ''}>Taille ${sz}</option>`
  ).join('');

  const fontOptions = REPORT_FONT_FAMILIES.map(
    (f) =>
      `<option value="${escapeHtml(f.id)}" ${
        String(f.id) === String(defaultFont) ? 'selected' : ''
      }>${escapeHtml(f.label)}</option>`
  ).join('');

  return `
    <select
      id="${escapeHtml(sizeId)}"
      aria-label="Taille du texte à l'impression"
      style="padding:6px 8px;border-radius:8px;border:1px solid #94a3b8;background:#ffffff;color:#0f172a;font-size:0.78rem;font-weight:700;"
    >
      ${sizeOptions}
    </select>
    <select
      id="${escapeHtml(fontId)}"
      aria-label="Police d'écriture à l'impression"
      style="padding:6px 8px;border-radius:8px;border:1px solid #94a3b8;background:#ffffff;color:#0f172a;font-size:0.78rem;font-weight:700;max-width:190px;"
    >
      ${fontOptions}
    </select>
  `;
}

export function openReportPrintPdf(
  bodyHtml,
  title = 'Rapport EMM RD CONGO',
  { fontSize = 12, fontFamily = '12' } = {}
) {
  const numericSize = Math.min(24, Math.max(12, Number(fontSize) || 12));
  const cssFont = getFontCss(fontFamily);

  const win = window.open('', '_blank', 'width=960,height=720');
  const fullHtml = `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body {
          font-family: ${cssFont};
          font-size: ${numericSize}px;
          color: #0f172a;
          background: #ffffff;
          padding: 20px;
          line-height: 1.45;
        }
        h1, h2, h3, h4 {
          color: #0a6e2c;
          margin: 14px 0 6px;
          font-size: ${Math.min(32, numericSize + 4)}px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin: 10px 0;
        }
        th, td {
          border: 1px solid #cbd5e1;
          padding: 6px 8px;
          text-align: left;
          font-size: ${numericSize}px;
        }
        .report-section {
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 12px;
          margin-bottom: 14px;
          page-break-inside: avoid;
        }
        @media print { .no-print { display: none !important; } }
      </style>
    </head>
    <body>
      ${bodyHtml}
      <script>
        window.onload = function () {
          setTimeout(function () { window.print(); }, 180);
        };
      <\/script>
    </body>
    </html>
  `;

  if (win) {
    win.document.open();
    win.document.write(fullHtml);
    win.document.close();
    return;
  }
  window.print();
}

export function downloadReportWord(
  bodyHtml,
  fileBaseName = 'rapport_emm_rdc',
  title = 'Rapport EMM RD CONGO',
  { fontSize = 12, fontFamily = '12' } = {}
) {
  const numericSize = Math.min(24, Math.max(12, Number(fontSize) || 12));
  const cssFont = getFontCss(fontFamily);

  const docHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body {
          font-family: ${cssFont};
          font-size: ${numericSize}pt;
          color: #0f172a;
        }
        h1, h2, h3, h4 { color: #0a6e2c; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; }
        th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
        .report-section { border: 1px solid #cbd5e1; padding: 10px; margin-bottom: 12px; }
      </style>
    </head>
    <body>${bodyHtml}</body>
    </html>
  `;

  const blob = new Blob(['\ufeff', docHtml], {
    type: 'application/msword;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeReportFileName(fileBaseName)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function buildModuleReportHtmlForPrint(routeId) {
  const parts = [];
  const nowStr = new Date().toLocaleString('fr-FR');
  const modMeta = PRINTABLE_MODULES_LIST.find((m) => m.id === routeId);
  const modLabel = modMeta ? modMeta.label : routeId || 'Module';

  parts.push(`
    <h1>EMM RD CONGO — ${escapeHtml(modLabel)} (Rapport Global & Détaillé)</h1>
    <p>Généré le : <strong>${escapeHtml(nowStr)}</strong></p>
  `);

  if (routeId === 'depouillement') {
    try {
      const rawDep = localStorage.getItem('emm_depouillement_seances_v3');
      const seances = rawDep ? JSON.parse(rawDep) : [];
      if (Array.isArray(seances) && seances.length > 0) {
        seances
          .filter((s) => s && !s.archived)
          .forEach((s) => {
            parts.push(`
              <div class="report-section">
                <h2>Séance : ${escapeHtml(s.mois || '')} ${escapeHtml(s.annee || '')} — ${escapeHtml(s.phase || '')}</h2>
                <p>Province : <strong>${escapeHtml(s.province || '')}</strong> • Date : <strong>${escapeHtml(s.date || '')}</strong> • Responsable : <strong>${escapeHtml(s.responsable || '—')}</strong></p>
                <pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(JSON.stringify(s, null, 2))}</pre>
              </div>
            `);
          });
      }
    } catch (_) {}
  }

  const savedSnap = getSavedModuleReportSnapshot(routeId);
  if (savedSnap?.globalHtml || savedSnap?.detailHtml) {
    if (savedSnap.globalHtml) {
      parts.push(`<div class="report-section"><h3>Relevé / Fiche Globale</h3>${savedSnap.globalHtml}</div>`);
    }
    if (savedSnap.detailHtml) {
      parts.push(`<div class="report-section"><h3>Relevé / Fiche Détaillée</h3>${savedSnap.detailHtml}</div>`);
    }
  }

  const mainEl = document.getElementById('app-main');
  if (mainEl && parts.length <= 1) {
    const clone = mainEl.cloneNode(true);
    clone.querySelectorAll('button, input, select, .no-print, .emm-global-doc-export-bar').forEach((el) => {
      el.remove();
    });
    if (clone.innerHTML.trim()) {
      parts.push(`<div class="report-section">${clone.innerHTML}</div>`);
    }
  }

  return parts.join('\n');
}

export function printModuleReportPdf(routeId, options = {}) {
  const modMeta = PRINTABLE_MODULES_LIST.find((m) => m.id === routeId);
  const label = modMeta ? modMeta.label : routeId || 'Module';
  openReportPrintPdf(buildModuleReportHtmlForPrint(routeId), `Rapport ${label} — EMM RD CONGO`, options);
}

export function downloadModuleReportWord(routeId, options = {}) {
  const modMeta = PRINTABLE_MODULES_LIST.find((m) => m.id === routeId);
  const label = modMeta ? modMeta.label : routeId || 'Module';
  downloadReportWord(
    buildModuleReportHtmlForPrint(routeId),
    `rapport_${routeId || 'module'}_emm_rdc`,
    `Rapport ${label} — EMM RD CONGO`,
    options
  );
}

export function collectAllAppReportsHtml() {
  const parts = [];
  const nowStr = new Date().toLocaleString('fr-FR');

  parts.push(`
    <h1>EMM RD CONGO — Tous les Rapports Globaux & Détaillés</h1>
    <p>Généré le : <strong>${escapeHtml(nowStr)}</strong></p>
  `);

  PRINTABLE_MODULES_LIST.forEach((m) => {
    const modContent = buildModuleReportHtmlForPrint(m.id);
    if (modContent) {
      parts.push(`<div class="report-section">${modContent}</div>`);
    }
  });

  return parts.join('\n');
}

export function printAllAppReportsPdf(options = {}) {
  openReportPrintPdf(
    collectAllAppReportsHtml(),
    'Tous les Rapports Globaux & Détaillés — EMM RD CONGO',
    options
  );
}

export function downloadAllAppReportsWord(options = {}) {
  downloadReportWord(
    collectAllAppReportsHtml(),
    'tous_rapports_globaux_et_detailles_emm_rdc',
    'Tous les Rapports Globaux & Détaillés — EMM RD CONGO',
    options
  );
}
