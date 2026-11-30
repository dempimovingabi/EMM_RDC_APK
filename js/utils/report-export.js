// js/utils/report-export.js
// Export PDF (impression) & Word (.doc) pour tous les rapports globaux et détaillés — EMM RD CONGO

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

export function openReportPrintPdf(bodyHtml, title = 'Rapport EMM RD CONGO') {
  const win = window.open('', '_blank', 'width=960,height=720');
  const fullHtml = `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: #ffffff; padding: 20px; line-height: 1.45; }
        h1, h2, h3, h4 { color: #0a6e2c; margin: 14px 0 6px; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 12px; }
        .report-section { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin-bottom: 14px; page-break-inside: avoid; }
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

export function downloadReportWord(bodyHtml, fileBaseName = 'rapport_emm_rdc', title = 'Rapport EMM RD CONGO') {
  const docHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: Calibri, Arial, sans-serif; color: #0f172a; font-size: 11pt; }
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

/**
 * Compile tous les rapports globaux et détaillés présents dans l'application (DOM + Dépouillement local)
 */
export function collectAllAppReportsHtml() {
  const parts = [];
  const nowStr = new Date().toLocaleString('fr-FR');

  parts.push(`
    <h1>EMM RD CONGO — Tous les Rapports Globaux & Détaillés</h1>
    <p>Généré le : <strong>${escapeHtml(nowStr)}</strong></p>
  `);

  // 1. Rapports de Dépouillement enregistrés localement (globaux + détaillés par entité)
  try {
    const rawDep = localStorage.getItem('emm_depouillement_seances_v3');
    const seances = rawDep ? JSON.parse(rawDep) : [];
    if (Array.isArray(seances) && seances.length > 0) {
      seances
        .filter((s) => s && !s.archived)
        .forEach((s) => {
          parts.push(`
            <div class="report-section">
              <h2>Dépouillement Global — ${escapeHtml(s.mois || '')} ${escapeHtml(s.annee || '')} (${escapeHtml(s.phase || '')})</h2>
              <p>Province : <strong>${escapeHtml(s.province || '')}</strong> • Date : <strong>${escapeHtml(s.date || '')}</strong> • Responsable : <strong>${escapeHtml(s.responsable || '—')}</strong></p>
              <pre style="white-space:pre-wrap;font-family:inherit;font-size:12px;">${escapeHtml(JSON.stringify(s, null, 2))}</pre>
            </div>
          `);
        });
    }
  } catch (_) {}

  // 2. Vue active actuelle dans #app-main
  const mainEl = document.getElementById('app-main');
  if (mainEl) {
    const clone = mainEl.cloneNode(true);
    clone.querySelectorAll('button, input, select, .no-print, .emm-global-doc-export-bar').forEach((el) => {
      if (el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.tagName === 'SELECT') {
        el.remove();
      } else {
        el.remove();
      }
    });
    if (clone.innerHTML.trim()) {
      parts.push(`
        <div class="report-section">
          <h2>Vue / Rapport Actif Affiché</h2>
          ${clone.innerHTML}
        </div>
      `);
    }
  }

  return parts.join('\n');
}

export function printAllAppReportsPdf() {
  openReportPrintPdf(collectAllAppReportsHtml(), 'Tous les Rapports Globaux & Détaillés — EMM RD CONGO');
}

export function downloadAllAppReportsWord() {
  downloadReportWord(
    collectAllAppReportsHtml(),
    'tous_rapports_globaux_et_detailles_emm_rdc',
    'Tous les Rapports Globaux & Détaillés — EMM RD CONGO'
  );
}
