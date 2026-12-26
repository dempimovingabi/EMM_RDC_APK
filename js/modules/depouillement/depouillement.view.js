// js/modules/depouillement/depouillement.view.js
// Module Dépouillement des Offrandes — Ordre exact + Tri alphabétique A -> Z — EMM RD CONGO

import {
  openReportPrintPdf,
  downloadReportWord,
  renderPrintStyleControls,
  saveModuleReportSnapshot
} from '../../utils/report-export.js';
import { sortByCandidateAlpha } from '../../utils/sort-alpha.js';

export const TYPES_ENTITE_OFFRANDES = [
  'Centre de Formation',
  'Johrei Center',
  'Unité religieuse',
  'Foyer de lumière',
  'Noyau de salut'
];

export const CATEGORIES_OFFRANDES = [
  'Initiation',
  'Sorei saichi',
  'shinrei saichi',
  'Shoku',
  'Kannon',
  'Photo sacrée',
  'Goshintai familial',
  'Mitamaya'
];

const STORAGE_SEANCES_KEY = 'emm_depouillement_seances_v3';
const STORAGE_ARCHIVES_KEY = 'emm_archives_v1';
const STORAGE_DELETED_IDS_KEY = 'emm_depouillement_deleted_ids_v1';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNum(val) {
  return (Number(val) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

function formatFc(val) {
  return `${(Number(val) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} FC`;
}

function formatUsd(val) {
  return `${(Number(val) || 0).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} $`;
}

function getActiveProvinceSafe() {
  try {
    const raw = localStorage.getItem('emm_state');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.activeProvince) return parsed.activeProvince;
    }
  } catch (_) {}
  return localStorage.getItem('emm_active_province') || 'KASAÏ-CENTRAL';
}

function readLocalList(key) {
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function writeLocalList(key, arr) {
  try {
    localStorage.setItem(key, JSON.stringify(arr));
    return true;
  } catch (_) {
    return false;
  }
}

function getDeletedIdsSet() {
  return new Set(readLocalList(STORAGE_DELETED_IDS_KEY).map((x) => String(x)));
}

function markIdDeleted(id) {
  const set = getDeletedIdsSet();
  set.add(String(id));
  writeLocalList(STORAGE_DELETED_IDS_KEY, Array.from(set));
}

function unmarkIdDeleted(id) {
  const set = getDeletedIdsSet();
  set.delete(String(id));
  writeLocalList(STORAGE_DELETED_IDS_KEY, Array.from(set));
}

async function getFirestoreBridge() {
  try {
    const [constantsMod, fsMod] = await Promise.all([
      import('../../config/constants.js').catch(() => null),
      import('../../services/firestore.service.js').catch(() => null)
    ]);
    if (
      constantsMod?.COLLECTIONS &&
      fsMod?.listDocuments &&
      fsMod?.setDocument &&
      fsMod?.deleteDocument
    ) {
      return {
        COLLECTIONS: constantsMod.COLLECTIONS,
        listDocuments: fsMod.listDocuments,
        setDocument: fsMod.setDocument,
        deleteDocument: fsMod.deleteDocument
      };
    }
  } catch (_) {}
  return null;
}

function notifyUser(msg, type = 'info') {
  try {
    const toastRoot = document.getElementById('toast-root');
    if (toastRoot) {
      const el = document.createElement('div');
      el.textContent = msg;
      el.style.cssText = `
        background:${type === 'error' ? '#991b1b' : type === 'success' ? '#0a6e2c' : '#0f172a'};
        color:#ffffff;padding:10px 14px;border-radius:8px;margin-top:6px;
        font-size:0.84rem;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,0.25);
      `;
      toastRoot.appendChild(el);
      setTimeout(() => el.remove(), 3000);
      return;
    }
  } catch (_) {}
  console.log('[EMM Dépouillement]', msg);
}

function renderReportActionButtons(suffix = '', printSize = 12, printFont = '12') {
  return `
    <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      ${renderPrintStyleControls({
        sizeId: `dep-print-size-${suffix}`,
        fontId: `dep-print-font-${suffix}`,
        defaultSize: printSize,
        defaultFont: printFont
      })}
      <button type="button" class="btn-primary btn-print-pdf" data-suffix="${escapeHtml(suffix)}" style="padding:7px 11px;font-size:0.78rem;">🖨️ Imprimer PDF</button>
      <button type="button" class="btn-secondary btn-download-word" data-suffix="${escapeHtml(suffix)}" style="padding:7px 11px;font-size:0.78rem;">📝 Télécharger Word (.doc)</button>
      <button type="button" class="btn-secondary btn-archive-next" data-suffix="${escapeHtml(suffix)}" style="padding:7px 11px;font-size:0.78rem;border-color:#0a6e2c;color:#0a6e2c;font-weight:700;">🗂️ Archiver & Nouveau rapport</button>
    </div>
  `;
}

function createEmptyEntiteEntry(typeEntite = TYPES_ENTITE_OFFRANDES[0], nomEntite = '') {
  const nominatifsParRubrique = {};
  CATEGORIES_OFFRANDES.forEach((cat) => {
    nominatifsParRubrique[cat] = [];
  });
  return {
    id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    typeEntite: String(typeEntite || TYPES_ENTITE_OFFRANDES[0]).trim(),
    nomEntite: String(nomEntite || '').trim(),
    enveloppes: 0,
    constructionFc: 0,
    constructionUsd: 0,
    normalesFc: 0,
    normalesUsd: 0,
    nominatifsParRubrique,
    transportFc: 0,
    transportUsd: 0
  };
}

function computeEntiteSummary(entite) {
  const safeEnt = entite || {};
  const enveloppes = Math.max(0, Number(safeEnt.enveloppes) || 0);
  const constrFc = Math.max(0, Number(safeEnt.constructionFc) || 0);
  const constrUsd = Math.max(0, Number(safeEnt.constructionUsd) || 0);
  const normFc = Math.max(0, Number(safeEnt.normalesFc) || 0);
  const normUsd = Math.max(0, Number(safeEnt.normalesUsd) || 0);

  // 1. Sous-total : Offrandes construction + Offrandes normales
  const sousTotalCnFc = constrFc + normFc;
  const sousTotalCnUsd = constrUsd + normUsd;

  // 2. Catégories d'offrandes (nominatives, triées A -> Z) + Sous-total des catégories
  const categoriesResume = {};
  let sousTotalCategoriesFc = 0;
  let sousTotalCategoriesUsd = 0;

  CATEGORIES_OFFRANDES.forEach((cat) => {
    const rawEntries = Array.isArray(safeEnt.nominatifsParRubrique?.[cat])
      ? safeEnt.nominatifsParRubrique[cat]
      : [];
    const items = sortByCandidateAlpha(rawEntries);
    let catFc = 0;
    let catUsd = 0;
    items.forEach((item) => {
      const m = Math.max(0, Number(item?.montant) || 0);
      if (item?.devise === 'USD') catUsd += m;
      else catFc += m;
    });
    categoriesResume[cat] = { items, count: items.length, fc: catFc, usd: catUsd };
    sousTotalCategoriesFc += catFc;
    sousTotalCategoriesUsd += catUsd;
  });

  // 3. Total de toutes les offrandes (Construction + Normales + Catégories)
  const totalToutesOffrandesFc = sousTotalCnFc + sousTotalCategoriesFc;
  const totalToutesOffrandesUsd = sousTotalCnUsd + sousTotalCategoriesUsd;

  // 4. Dépense du transport
  const transportFc = Math.max(0, Number(safeEnt.transportFc) || 0);
  const transportUsd = Math.max(0, Number(safeEnt.transportUsd) || 0);

  // 5. Solde = Total de toutes les offrandes - Transport
  const soldeFc = totalToutesOffrandesFc - transportFc;
  const soldeUsd = totalToutesOffrandesUsd - transportUsd;

  return {
    enveloppes,
    constrFc,
    constrUsd,
    normFc,
    normUsd,
    sousTotalCnFc,
    sousTotalCnUsd,
    categoriesResume,
    sousTotalCategoriesFc,
    sousTotalCategoriesUsd,
    totalToutesOffrandesFc,
    totalToutesOffrandesUsd,
    transportFc,
    transportUsd,
    soldeFc,
    soldeUsd
  };
}

function computeSeanceSummary(seance) {
  const safeSeance = seance || {};
  const entites = Array.isArray(safeSeance.entites) ? safeSeance.entites : [];
  const depensesGenerales = Array.isArray(safeSeance.depensesGenerales)
    ? safeSeance.depensesGenerales
    : [];

  let totalSoldesEntitesFc = 0;
  let totalSoldesEntitesUsd = 0;
  let totalTransportFc = 0;
  let totalTransportUsd = 0;

  const entitesCalculees = entites.map((ent) => {
    const resume = computeEntiteSummary(ent);
    totalSoldesEntitesFc += resume.soldeFc;
    totalSoldesEntitesUsd += resume.soldeUsd;
    totalTransportFc += resume.transportFc;
    totalTransportUsd += resume.transportUsd;
    return { entite: ent, resume };
  });

  let totalDepGenFc = 0;
  let totalDepGenUsd = 0;
  depensesGenerales.forEach((d) => {
    const m = Math.max(0, Number(d?.montant) || 0);
    if (d?.devise === 'USD') totalDepGenUsd += m;
    else totalDepGenFc += m;
  });

  const totalDecaissementFc = totalTransportFc + totalDepGenFc;
  const totalDecaissementUsd = totalTransportUsd + totalDepGenUsd;
  const soldeBanqueFc = totalSoldesEntitesFc - totalDepGenFc;
  const soldeBanqueUsd = totalSoldesEntitesUsd - totalDepGenUsd;

  return {
    entitesCalculees,
    totalSoldesEntitesFc,
    totalSoldesEntitesUsd,
    totalTransportFc,
    totalTransportUsd,
    totalDepGenFc,
    totalDepGenUsd,
    totalDecaissementFc,
    totalDecaissementUsd,
    soldeBanqueFc,
    soldeBanqueUsd
  };
}

function buildEntiteFormDetailHtml(entite, resume, indexPrefix = '') {
  const titreEntite = `${indexPrefix}${entite.typeEntite || ''} — ${entite.nomEntite || ''}`;

  const categoriesHtml = CATEGORIES_OFFRANDES.map((cat) => {
    const info = resume.categoriesResume[cat] || { items: [], count: 0, fc: 0, usd: 0 };
    const sortedItems = sortByCandidateAlpha(info.items);
    const lines =
      sortedItems.length === 0
        ? `<div style="font-size:0.74rem;color:#64748b;padding-left:10px;">Aucun enregistrement</div>`
        : sortedItems
            .map(
              (it) => `
              <div style="font-size:0.76rem;color:#0f172a;padding-left:10px;">
                • <strong>${escapeHtml(it.donateur || 'Candidat')}</strong> : <strong>${
                it.devise === 'USD' ? formatUsd(it.montant) : formatFc(it.montant)
              }</strong>
              </div>
            `
            )
            .join('');

    return `
      <div style="margin:6px 0;padding:7px 9px;border-radius:6px;background:#f8fafc;border:1px solid #e2e8f0;color:#0f172a;">
        <div style="font-size:0.78rem;"><strong>Catégorie : ${escapeHtml(cat)}</strong> (${info.count})</div>
        ${lines}
        <div style="font-size:0.75rem;margin-top:4px;color:#0f172a;">
          Sous-total ${escapeHtml(cat)} : <strong>${formatFc(info.fc)}</strong> • <strong>${formatUsd(info.usd)}</strong>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="report-section" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:12px;background:#ffffff;color:#0f172a;">
      <strong style="font-size:0.9rem;color:#0a6e2c;">${escapeHtml(titreEntite)}</strong>
      <div style="font-size:0.78rem;margin-top:6px;line-height:1.65;color:#0f172a;">
        1. <strong>Nombre d'enveloppes :</strong> <strong>${formatNum(resume.enveloppes)}</strong><br>
        2. <strong>Offrandes construction :</strong> <strong>${formatFc(resume.constrFc)}</strong> • <strong>${formatUsd(resume.constrUsd)}</strong><br>
        3. <strong>Offrandes normales :</strong> <strong>${formatFc(resume.normFc)}</strong> • <strong>${formatUsd(resume.normUsd)}</strong><br>
        4. <strong>Sous-total (Offrandes construction + Offrandes normales) :</strong> <strong>${formatFc(resume.sousTotalCnFc)}</strong> • <strong>${formatUsd(resume.sousTotalCnUsd)}</strong>
      </div>
      <div style="margin-top:8px;">
        <strong style="font-size:0.8rem;color:#0f172a;">5. Catégories d'offrandes (ordre alphabétique A → Z) :</strong>
        ${categoriesHtml}
        <div style="font-size:0.78rem;margin-top:6px;color:#0f172a;">
          <strong>Sous-total des catégories d'offrandes :</strong> <strong>${formatFc(resume.sousTotalCategoriesFc)}</strong> • <strong>${formatUsd(resume.sousTotalCategoriesUsd)}</strong>
        </div>
      </div>
      <div style="font-size:0.78rem;line-height:1.65;border-top:1px solid #cbd5e1;padding-top:8px;margin-top:8px;color:#0f172a;">
        6. <strong>Total de toutes les offrandes (Construction + Normales + Catégories) :</strong> <strong>${formatFc(resume.totalToutesOffrandesFc)}</strong> • <strong>${formatUsd(resume.totalToutesOffrandesUsd)}</strong><br>
        7. <strong>Dépense du transport :</strong> <strong style="color:#b45309;">${formatFc(resume.transportFc)}</strong> • <strong style="color:#b45309;">${formatUsd(resume.transportUsd)}</strong><br>
        8. <strong>Solde (Total des offrandes - Transport) :</strong> <strong style="color:#0a6e2c;">${formatFc(resume.soldeFc)}</strong> • <strong style="color:#0a6e2c;">${formatUsd(resume.soldeUsd)}</strong>
      </div>
    </div>
  `;
}

export async function renderDepouillementView(container) {
  if (!container) return;

  let activeTab = 'seance';
  let selectedSeanceId = '';
  let editingSeanceId = null;
  let selectedEntiteId = '';
  let activeCategorieNom = CATEGORIES_OFFRANDES[0];
  let printSize = 12;
  let printFont = '12';

  const bridge = await getFirestoreBridge();
  const colSeances = bridge?.COLLECTIONS?.DEPOUILLEMENTS || 'depouillements';
  const colArchives = bridge?.COLLECTIONS?.ARCHIVES || 'archives';

  function getLocalSeances() {
    const deletedSet = getDeletedIdsSet();
    return readLocalList(STORAGE_SEANCES_KEY).filter(
      (s) => s && s.id && !s.archived && !deletedSet.has(String(s.id))
    );
  }

  async function loadSeances() {
    const deletedSet = getDeletedIdsSet();
    const localList = readLocalList(STORAGE_SEANCES_KEY).filter(
      (s) => s && s.id && !deletedSet.has(String(s.id))
    );
    if (!bridge) return localList.filter((s) => !s.archived);

    try {
      const remoteList = await bridge.listDocuments(colSeances);
      if (Array.isArray(remoteList)) {
        const map = new Map();
        localList.forEach((item) => {
          if (item?.id && !deletedSet.has(String(item.id))) map.set(String(item.id), item);
        });
        remoteList.forEach((item) => {
          if (item?.id && !deletedSet.has(String(item.id))) {
            const idStr = String(item.id);
            const prev = map.get(idStr) || {};
            map.set(idStr, {
              ...prev,
              ...item,
              entites:
                Array.isArray(item.entites) && item.entites.length > 0
                  ? item.entites
                  : prev.entites || []
            });
          }
        });
        const merged = Array.from(map.values()).filter((s) => s && !s.archived);
        if (merged.length > 0) writeLocalList(STORAGE_SEANCES_KEY, merged);
        return merged;
      }
    } catch (_) {}
    return localList.filter((s) => !s.archived);
  }

  async function persistSeance(seance) {
    const id = String(seance.id || `seance_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    unmarkIdDeleted(id);

    const full = {
      ...seance,
      id,
      archived: false,
      statut: seance.statut || 'Ouverte',
      entites: Array.isArray(seance.entites) ? seance.entites : [],
      depensesGenerales: Array.isArray(seance.depensesGenerales) ? seance.depensesGenerales : []
    };

    const allStored = readLocalList(STORAGE_SEANCES_KEY);
    const idx = allStored.findIndex((s) => s && String(s.id) === id);
    if (idx >= 0) allStored[idx] = { ...allStored[idx], ...full };
    else allStored.unshift(full);
    writeLocalList(STORAGE_SEANCES_KEY, allStored);

    if (bridge) {
      try {
        await bridge.setDocument(colSeances, id, full, { merge: true });
      } catch (_) {}
    }
    return full;
  }

  async function deleteSeance(id) {
    const idStr = String(id);
    markIdDeleted(idStr);
    writeLocalList(
      STORAGE_SEANCES_KEY,
      readLocalList(STORAGE_SEANCES_KEY).filter((s) => s && String(s.id) !== idStr)
    );
    if (bridge) {
      try {
        await bridge.deleteDocument(colSeances, idStr);
      } catch (_) {}
    }
  }

  async function archiveSeance(seance) {
    const idStr = String(seance.id);
    markIdDeleted(idStr);
    const summary = computeSeanceSummary(seance);
    const archivedItem = {
      id: `arch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'depouillement_seance',
      titre: `Dépouillement ${seance.mois || ''} ${seance.annee || ''} (${seance.phase || ''})`,
      province: seance.province || getActiveProvinceSafe(),
      annee: Number(seance.annee) || new Date().getFullYear(),
      dateArchivage: new Date().toISOString(),
      soldeBanqueFc: summary.soldeBanqueFc,
      soldeBanqueUsd: summary.soldeBanqueUsd,
      data: { ...seance, archived: true }
    };
    const archives = readLocalList(STORAGE_ARCHIVES_KEY);
    archives.unshift(archivedItem);
    writeLocalList(STORAGE_ARCHIVES_KEY, archives);
    writeLocalList(
      STORAGE_SEANCES_KEY,
      readLocalList(STORAGE_SEANCES_KEY).filter((s) => s && String(s.id) !== idStr)
    );
    if (bridge) {
      try {
        await bridge.setDocument(colArchives, archivedItem.id, archivedItem, { merge: true });
        await bridge.deleteDocument(colSeances, idStr);
      } catch (_) {}
    }
  }

  function readPrintOptionsFromHost(host, suffix) {
    const szEl = host.querySelector(`#dep-print-size-${suffix}`);
    const fnEl = host.querySelector(`#dep-print-font-${suffix}`);
    if (szEl) printSize = Math.min(24, Math.max(12, Number(szEl.value) || 12));
    if (fnEl) printFont = fnEl.value || '12';
    return { fontSize: printSize, fontFamily: printFont };
  }

  function bindReportActions(host, printableHtml, fileBaseName, reportTitle, activeSeance) {
    host.querySelectorAll('select[id^="dep-print-size-"]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        printSize = Math.min(24, Math.max(12, Number(e.target.value) || 12));
      });
    });
    host.querySelectorAll('select[id^="dep-print-font-"]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        printFont = e.target.value || '12';
      });
    });
    host.querySelectorAll('.btn-print-pdf').forEach((btn) => {
      btn.addEventListener('click', () => {
        const opts = readPrintOptionsFromHost(host, btn.dataset.suffix || '');
        openReportPrintPdf(printableHtml, reportTitle, opts);
        notifyUser(`Impression PDF (Taille ${opts.fontSize}, Police ${opts.fontFamily}).`, 'success');
      });
    });
    host.querySelectorAll('.btn-download-word').forEach((btn) => {
      btn.addEventListener('click', () => {
        const opts = readPrintOptionsFromHost(host, btn.dataset.suffix || '');
        downloadReportWord(printableHtml, fileBaseName, reportTitle, opts);
        notifyUser('Document Word (.doc) téléchargé.', 'success');
      });
    });
    host.querySelectorAll('.btn-archive-next').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!activeSeance || !window.confirm('Archiver ce rapport et passer au suivant ?')) return;
        await archiveSeance(activeSeance);
        selectedSeanceId = '';
        editingSeanceId = null;
        selectedEntiteId = '';
        activeTab = 'seance';
        notifyUser('Rapport archivé.', 'success');
        await render();
      });
    });
  }

  const render = async () => {
    const province = getActiveProvinceSafe();
    const allSeances = await loadSeances();
    const seances = allSeances.filter((s) => !s.province || s.province === province);

    if (selectedSeanceId && !seances.some((s) => String(s.id) === String(selectedSeanceId))) {
      selectedSeanceId = '';
    }
    if (!selectedSeanceId && seances[0]) selectedSeanceId = String(seances[0].id);

    const activeSeance =
      seances.find((s) => String(s.id) === String(selectedSeanceId)) || seances[0] || null;
    const entitesList = Array.isArray(activeSeance?.entites) ? activeSeance.entites : [];

    if (selectedEntiteId && !entitesList.some((e) => String(e.id) === String(selectedEntiteId))) {
      selectedEntiteId = '';
    }
    if (!selectedEntiteId && entitesList[0]) selectedEntiteId = String(entitesList[0].id);

    const summary = activeSeance ? computeSeanceSummary(activeSeance) : null;

    container.innerHTML = `
      <section class="module-page depouillement-page" style="background:#ffffff;color:#0f172a;padding:10px;border-radius:12px;">
        <div class="page-header"><h2 style="color:#0f172a;">🧾 Dépouillement — ${escapeHtml(province)}</h2></div>
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Entités</div><div class="kpi-value">${summary ? summary.entitesCalculees.length : 0}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total Soldes Entités</div><div class="kpi-value" style="font-size:0.92rem;">${summary ? formatFc(summary.totalSoldesEntitesFc) : '0 FC'}<br>${summary ? formatUsd(summary.totalSoldesEntitesUsd) : '0,00 $'}</div></div>
          <div class="kpi-card"><div class="kpi-label">Transport + Dép. Gén.</div><div class="kpi-value" style="font-size:0.92rem;color:#b45309;">${summary ? formatFc(summary.totalDecaissementFc) : '0 FC'}<br>${summary ? formatUsd(summary.totalDecaissementUsd) : '0,00 $'}</div></div>
          <div class="kpi-card"><div class="kpi-label">Solde Banque</div><div class="kpi-value" style="font-size:0.92rem;color:#0a6e2c;">${summary ? formatFc(summary.soldeBanqueFc) : '0 FC'}<br>${summary ? formatUsd(summary.soldeBanqueUsd) : '0,00 $'}</div></div>
        </div>
        <div class="tabs-bar" role="tablist">
          <button type="button" class="tab-btn ${activeTab === 'seance' ? 'active' : ''}" data-dtab="seance">📅 Séance & Entités</button>
          <button type="button" class="tab-btn ${activeTab === 'saisie' ? 'active' : ''}" data-dtab="saisie">✍️ Saisie par Entité</button>
          <button type="button" class="tab-btn ${activeTab === 'depenses' ? 'active' : ''}" data-dtab="depenses">💸 Dépenses Générales</button>
          <button type="button" class="tab-btn ${activeTab === 'rapport' ? 'active' : ''}" data-dtab="rapport">📄 Rapport Complet</button>
          <button type="button" class="tab-btn ${activeTab === 'detail_entite' ? 'active' : ''}" data-dtab="detail_entite">📋 Détail Entité</button>
        </div>
        <div id="dep-tab-host"></div>
      </section>
    `;

    container.querySelectorAll('[data-dtab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        activeTab = btn.dataset.dtab;
        await render();
      });
    });

    const host = container.querySelector('#dep-tab-host');
    if (!host) return;

    if (activeTab === 'seance') await renderSeanceTab(host, province, seances, activeSeance);
    else if (activeTab === 'saisie') await renderSaisieEntiteTab(host, activeSeance);
    else if (activeTab === 'depenses') await renderDepensesGeneralesTab(host, activeSeance);
    else if (activeTab === 'detail_entite') await renderDetailEntiteTab(host, province, activeSeance);
    else await renderRapportTab(host, province, activeSeance);
  };

  async function renderSeanceTab(host, province, seances, activeSeance) {
    const now = new Date();
    const editingSeance = editingSeanceId
      ? seances.find((s) => String(s.id) === String(editingSeanceId)) || null
      : null;

    host.innerHTML = `
      <div class="card">
        <h3>${editingSeance ? '✏️ Modifier la Séance' : 'Ouvrir une Séance'}</h3>
        <form id="form-new-seance" class="form-stack">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;">
            <input id="s-mois" type="text" value="${escapeHtml(editingSeance?.mois || now.toLocaleString('fr-FR', { month: 'long' }))}" required />
            <input id="s-annee" type="number" value="${escapeHtml(editingSeance?.annee || now.getFullYear())}" required />
            <input id="s-phase" type="text" value="${escapeHtml(editingSeance?.phase || 'Phase 1')}" required />
            <input id="s-date" type="date" value="${escapeHtml(editingSeance?.date || now.toISOString().slice(0, 10))}" required />
          </div>
          <input id="s-responsable" type="text" value="${escapeHtml(editingSeance?.responsable || '')}" required placeholder="Responsable" />
          <button type="submit" class="btn-primary">${editingSeance ? '💾 Enregistrer' : '➕ Créer la séance'}</button>
        </form>
      </div>
      <div class="card">
        <h3>Séances (${seances.length})</h3>
        ${
          seances
            .map(
              (s) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #e2e8f0;gap:8px;flex-wrap:wrap;">
            <div><strong>${escapeHtml(s.mois || '')} ${escapeHtml(s.annee || '')}</strong> — ${escapeHtml(s.phase || '')} (${escapeHtml(s.responsable || '—')})</div>
            <div style="display:flex;gap:4px;">
              <button type="button" class="btn-secondary btn-sel-s" data-id="${escapeHtml(s.id)}">Ouvrir</button>
              <button type="button" class="btn-secondary btn-edit-s" data-id="${escapeHtml(s.id)}">✏️</button>
              <button type="button" class="btn-icon btn-del-s" data-id="${escapeHtml(s.id)}">🗑️</button>
            </div>
          </div>
        `
            )
            .join('') || '<p>Aucune séance.</p>'
        }
      </div>
      ${
        activeSeance
          ? `
        <div class="card">
          <h3>Ajouter une entité à ${escapeHtml(activeSeance.mois || '')} ${escapeHtml(activeSeance.annee || '')}</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <select id="new-ent-type">${TYPES_ENTITE_OFFRANDES.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}</select>
            <input id="new-ent-nom" type="text" placeholder="Nom de l'entité" />
            <button type="button" id="btn-confirm-add-entite" class="btn-secondary">➕ Ajouter</button>
          </div>
          ${(activeSeance.entites || [])
            .map(
              (e) => `
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f1f5f9;">
              <span><strong>${escapeHtml(e.typeEntite || '')} — ${escapeHtml(e.nomEntite || '')}</strong></span>
              <button type="button" class="btn-primary btn-open-entite" data-id="${escapeHtml(e.id)}" style="padding:4px 8px;font-size:0.75rem;">✍️ Saisir</button>
            </div>
          `
            )
            .join('')}
        </div>
      `
          : ''
      }
    `;

    host.querySelector('#form-new-seance')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saved = await persistSeance({
        ...(editingSeance || {}),
        province,
        mois: host.querySelector('#s-mois').value.trim(),
        annee: Number(host.querySelector('#s-annee').value) || now.getFullYear(),
        phase: host.querySelector('#s-phase').value.trim(),
        date: host.querySelector('#s-date').value,
        responsable: host.querySelector('#s-responsable').value.trim(),
        entites: editingSeance?.entites || [],
        depensesGenerales: editingSeance?.depensesGenerales || []
      });
      editingSeanceId = null;
      selectedSeanceId = String(saved.id);
      notifyUser('Séance enregistrée.', 'success');
      await render();
    });

    host.querySelectorAll('.btn-sel-s').forEach((b) =>
      b.addEventListener('click', async () => {
        selectedSeanceId = String(b.dataset.id);
        await render();
      })
    );
    host.querySelectorAll('.btn-edit-s').forEach((b) =>
      b.addEventListener('click', async () => {
        editingSeanceId = String(b.dataset.id);
        await render();
      })
    );
    host.querySelectorAll('.btn-del-s').forEach((b) =>
      b.addEventListener('click', async () => {
        if (!window.confirm('Supprimer cette séance ?')) return;
        await deleteSeance(b.dataset.id);
        await render();
      })
    );

    host.querySelector('#btn-confirm-add-entite')?.addEventListener('click', async () => {
      const latest =
        getLocalSeances().find((s) => String(s.id) === String(activeSeance?.id)) || activeSeance;
      if (!latest) return;
      const nom = (host.querySelector('#new-ent-nom')?.value || '').trim();
      if (!nom) return notifyUser("Indiquez le nom de l'entité.", 'error');
      const ent = createEmptyEntiteEntry(host.querySelector('#new-ent-type')?.value, nom);
      await persistSeance({ ...latest, entites: [...(latest.entites || []), ent] });
      selectedEntiteId = String(ent.id);
      activeTab = 'saisie';
      notifyUser('Entité ajoutée.', 'success');
      await render();
    });

    host.querySelectorAll('.btn-open-entite').forEach((b) =>
      b.addEventListener('click', async () => {
        selectedEntiteId = String(b.dataset.id);
        activeTab = 'saisie';
        await render();
      })
    );
  }

  async function renderSaisieEntiteTab(host, activeSeance) {
    if (!activeSeance || !Array.isArray(activeSeance.entites) || activeSeance.entites.length === 0) {
      host.innerHTML = `<div class="card"><p>Ajoutez d'abord une entité dans Séance & Entités.</p></div>`;
      return;
    }

    const currentEntite =
      activeSeance.entites.find((e) => String(e.id) === String(selectedEntiteId)) ||
      activeSeance.entites[0];
    selectedEntiteId = String(currentEntite.id);
    const resume = computeEntiteSummary(currentEntite);
    const currentCatList = sortByCandidateAlpha(
      currentEntite.nominatifsParRubrique?.[activeCategorieNom] || []
    );

    host.innerHTML = `
      <div class="card">
        <h3>Entité active</h3>
        <select id="sel-entite-saisie" style="margin-bottom:10px;">
          ${activeSeance.entites
            .map(
              (e) =>
                `<option value="${escapeHtml(e.id)}" ${String(e.id) === String(currentEntite.id) ? 'selected' : ''}>${escapeHtml(e.typeEntite || '')} — ${escapeHtml(e.nomEntite || '')}</option>`
            )
            .join('')}
        </select>

        <form id="form-bases-entite" class="form-stack">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
            <label>1. Nombre d'enveloppes
              <input id="ent-enveloppes" type="number" min="0" value="${escapeHtml(currentEntite.enveloppes || 0)}" />
            </label>
            <label>2. Construction (FC)
              <input id="ent-constr-fc" type="number" min="0" step="0.01" value="${escapeHtml(currentEntite.constructionFc || 0)}" />
            </label>
            <label>2. Construction ($)
              <input id="ent-constr-usd" type="number" min="0" step="0.01" value="${escapeHtml(currentEntite.constructionUsd || 0)}" />
            </label>
            <label>3. Offrandes normales (FC)
              <input id="ent-norm-fc" type="number" min="0" step="0.01" value="${escapeHtml(currentEntite.normalesFc || 0)}" />
            </label>
            <label>3. Offrandes normales ($)
              <input id="ent-norm-usd" type="number" min="0" step="0.01" value="${escapeHtml(currentEntite.normalesUsd || 0)}" />
            </label>
            <label>7. Transport (FC)
              <input id="ent-trans-fc" type="number" min="0" step="0.01" value="${escapeHtml(currentEntite.transportFc || 0)}" />
            </label>
            <label>7. Transport ($)
              <input id="ent-trans-usd" type="number" min="0" step="0.01" value="${escapeHtml(currentEntite.transportUsd || 0)}" />
            </label>
          </div>
          <button type="submit" class="btn-primary">💾 Enregistrer bases & transport</button>
        </form>

        <div style="margin-top:10px;padding:10px;border-radius:8px;background:#f8fafc;border:1px solid #cbd5e1;font-size:0.82rem;line-height:1.6;">
          4. <strong>Sous-total (Construction + Normales) :</strong> ${formatFc(resume.sousTotalCnFc)} • ${formatUsd(resume.sousTotalCnUsd)}<br>
          5. <strong>Sous-total des catégories d'offrandes :</strong> ${formatFc(resume.sousTotalCategoriesFc)} • ${formatUsd(resume.sousTotalCategoriesUsd)}<br>
          6. <strong>Total de toutes les offrandes :</strong> ${formatFc(resume.totalToutesOffrandesFc)} • ${formatUsd(resume.totalToutesOffrandesUsd)}<br>
          8. <strong>Solde (Total des offrandes - Transport) :</strong> <strong style="color:#0a6e2c;">${formatFc(resume.soldeFc)} • ${formatUsd(resume.soldeUsd)}</strong>
        </div>
      </div>

      <div class="card">
        <h3>5. Catégories d'offrandes (Tri alphabétique A → Z)</h3>
        <div class="tabs-bar" style="flex-wrap:wrap;gap:6px;margin-bottom:10px;">
          ${CATEGORIES_OFFRANDES.map(
            (cat) =>
              `<button type="button" class="tab-btn ${cat === activeCategorieNom ? 'active' : ''}" data-cat="${escapeHtml(cat)}" style="font-size:0.75rem;padding:6px 10px;">${escapeHtml(cat)}</button>`
          ).join('')}
        </div>
        <form id="form-add-nominatif" class="form-stack" style="margin-bottom:10px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;">
            <input id="nom-donateur" type="text" required placeholder="Nom complet du candidat / donateur" />
            <input id="nom-montant" type="number" min="0.01" step="0.01" required placeholder="Montant" />
            <select id="nom-devise"><option value="FC">FC</option><option value="USD">USD</option></select>
          </div>
          <button type="submit" class="btn-primary">➕ Ajouter dans ${escapeHtml(activeCategorieNom)} (A → Z)</button>
        </form>
        <div class="table-responsive">
          <table>
            <thead><tr><th>Candidat / Donateur</th><th>Montant</th><th>Action</th></tr></thead>
            <tbody>
              ${
                currentCatList.length === 0
                  ? `<tr><td colspan="3" style="text-align:center;">Aucun enregistrement.</td></tr>`
                  : currentCatList
                      .map(
                        (item, idx) => `
                  <tr>
                    <td><strong>${escapeHtml(item.donateur || '')}</strong></td>
                    <td>${item.devise === 'USD' ? formatUsd(item.montant) : formatFc(item.montant)}</td>
                    <td><button type="button" class="btn-icon btn-del-nom" data-idx="${idx}">🗑️</button></td>
                  </tr>
                `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    host.querySelector('#sel-entite-saisie')?.addEventListener('change', async (e) => {
      selectedEntiteId = String(e.target.value);
      await render();
    });

    host.querySelector('#form-bases-entite')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const updatedEntites = activeSeance.entites.map((ent) => {
        if (String(ent.id) !== String(currentEntite.id)) return ent;
        return {
          ...ent,
          enveloppes: Math.max(0, Number(host.querySelector('#ent-enveloppes')?.value) || 0),
          constructionFc: Math.max(0, Number(host.querySelector('#ent-constr-fc')?.value) || 0),
          constructionUsd: Math.max(0, Number(host.querySelector('#ent-constr-usd')?.value) || 0),
          normalesFc: Math.max(0, Number(host.querySelector('#ent-norm-fc')?.value) || 0),
          normalesUsd: Math.max(0, Number(host.querySelector('#ent-norm-usd')?.value) || 0),
          transportFc: Math.max(0, Number(host.querySelector('#ent-trans-fc')?.value) || 0),
          transportUsd: Math.max(0, Number(host.querySelector('#ent-trans-usd')?.value) || 0)
        };
      });
      await persistSeance({ ...activeSeance, entites: updatedEntites });
      notifyUser('Bases et transport enregistrés.', 'success');
      await render();
    });

    host.querySelectorAll('[data-cat]').forEach((b) =>
      b.addEventListener('click', async () => {
        activeCategorieNom = b.dataset.cat;
        await render();
      })
    );

    host.querySelector('#form-add-nominatif')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const donateur = (host.querySelector('#nom-donateur')?.value || '').trim();
      const montant = Number(host.querySelector('#nom-montant')?.value) || 0;
      const devise = host.querySelector('#nom-devise')?.value || 'FC';
      if (!donateur || montant <= 0) return;

      const updatedEntites = activeSeance.entites.map((ent) => {
        if (String(ent.id) !== String(currentEntite.id)) return ent;
        const mapRub = { ...(ent.nominatifsParRubrique || {}) };
        mapRub[activeCategorieNom] = sortByCandidateAlpha([
          ...(Array.isArray(mapRub[activeCategorieNom]) ? mapRub[activeCategorieNom] : []),
          {
            id: `nom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            donateur,
            montant,
            devise
          }
        ]);
        return { ...ent, nominatifsParRubrique: mapRub };
      });
      await persistSeance({ ...activeSeance, entites: updatedEntites });
      notifyUser('Enregistrement ajouté et trié A → Z.', 'success');
      await render();
    });

    host.querySelectorAll('.btn-del-nom').forEach((b) =>
      b.addEventListener('click', async () => {
        const idx = Number(b.dataset.idx);
        const updatedEntites = activeSeance.entites.map((ent) => {
          if (String(ent.id) !== String(currentEntite.id)) return ent;
          const mapRub = { ...(ent.nominatifsParRubrique || {}) };
          const sorted = sortByCandidateAlpha(mapRub[activeCategorieNom] || []);
          sorted.splice(idx, 1);
          mapRub[activeCategorieNom] = sorted;
          return { ...ent, nominatifsParRubrique: mapRub };
        });
        await persistSeance({ ...activeSeance, entites: updatedEntites });
        await render();
      })
    );
  }

  async function renderDepensesGeneralesTab(host, activeSeance) {
    if (!activeSeance) return;
    const depenses = Array.isArray(activeSeance.depensesGenerales) ? activeSeance.depensesGenerales : [];
    host.innerHTML = `
      <div class="card">
        <h3>Dépenses Générales (${depenses.length})</h3>
        <form id="form-add-dep-gen" class="form-stack" style="margin-bottom:10px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;">
            <input id="dep-gen-motif" type="text" required placeholder="Motif" />
            <input id="dep-gen-montant" type="number" min="0.01" step="0.01" required placeholder="Montant" />
            <select id="dep-gen-devise"><option value="FC">FC</option><option value="USD">USD</option></select>
          </div>
          <button type="submit" class="btn-primary">➕ Ajouter</button>
        </form>
        ${depenses
          .map(
            (d) =>
              `<div style="padding:6px 0;border-bottom:1px solid #e2e8f0;"><strong>${escapeHtml(d.motif)}</strong> : ${d.devise === 'USD' ? formatUsd(d.montant) : formatFc(d.montant)}</div>`
          )
          .join('')}
      </div>
    `;
    host.querySelector('#form-add-dep-gen')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nextDep = [
        ...(activeSeance.depensesGenerales || []),
        {
          id: `dgen_${Date.now()}`,
          motif: (host.querySelector('#dep-gen-motif')?.value || '').trim(),
          montant: Number(host.querySelector('#dep-gen-montant')?.value) || 0,
          devise: host.querySelector('#dep-gen-devise')?.value || 'FC'
        }
      ];
      await persistSeance({ ...activeSeance, depensesGenerales: nextDep });
      await render();
    });
  }

  async function renderRapportTab(host, province, activeSeance) {
    if (!activeSeance) return;
    const summary = computeSeanceSummary(activeSeance);
    const entitesBlocksHtml = summary.entitesCalculees
      .map(({ entite, resume }, idx) => buildEntiteFormDetailHtml(entite, resume, `${idx + 1}. `))
      .join('');
    const reportTitle = `Rapport Global — ${activeSeance.mois || ''} ${activeSeance.annee || ''}`;
    const printableHtml = `<h2>${escapeHtml(reportTitle)}</h2>${entitesBlocksHtml}`;
    saveModuleReportSnapshot('depouillement', { title: reportTitle, globalHtml: printableHtml });
    host.innerHTML = `<div class="card">${renderReportActionButtons('global', printSize, printFont)}<div style="margin-top:10px;">${entitesBlocksHtml}</div></div>`;
    bindReportActions(host, printableHtml, `rapport_global_${province}`, reportTitle, activeSeance);
  }

  async function renderDetailEntiteTab(host, province, activeSeance) {
    if (!activeSeance || !activeSeance.entites?.length) return;
    const ent =
      activeSeance.entites.find((e) => String(e.id) === String(selectedEntiteId)) ||
      activeSeance.entites[0];
    const resume = computeEntiteSummary(ent);
    const detailHtml = buildEntiteFormDetailHtml(ent, resume, '');
    const reportTitle = `Rapport Détaillé — ${ent.typeEntite || ''} ${ent.nomEntite || ''}`;
    saveModuleReportSnapshot('depouillement', { title: reportTitle, detailHtml });
    host.innerHTML = `<div class="card">${renderReportActionButtons('detail', printSize, printFont)}<div style="margin-top:10px;">${detailHtml}</div></div>`;
    bindReportActions(host, detailHtml, `rapport_detaille_${province}`, reportTitle, activeSeance);
  }

  await render();
}

export const renderDepouillement = renderDepouillementView;
export const render = renderDepouillementView;
export const mount = renderDepouillementView;
export default renderDepouillementView;
