// js/utils/module-search.js
// Raccourcis de recherche instantanée par Province, Entité ou Candidat — EMM RD CONGO

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function searchModuleRecords({
  query = '',
  mode = 'all', // 'all' | 'province' | 'entity' | 'candidate'
  province = ''
} = {}) {
  const q = normalizeText(query);
  const provFilter = normalizeText(province);
  const results = [];

  const pushResult = (entry) => {
    if (provFilter && normalizeText(entry.province) !== provFilter) return;
    if (!q) {
      results.push(entry);
      return;
    }

    const hayProvince = normalizeText(entry.province);
    const hayEntity = normalizeText(entry.entity);
    const hayCandidate = normalizeText(entry.candidate);
    const hayExtra = normalizeText(entry.detail);

    let matched = false;
    if (mode === 'province') matched = hayProvince.includes(q);
    else if (mode === 'entity') matched = hayEntity.includes(q);
    else if (mode === 'candidate') matched = hayCandidate.includes(q);
    else {
      matched =
        hayProvince.includes(q) ||
        hayEntity.includes(q) ||
        hayCandidate.includes(q) ||
        hayExtra.includes(q);
    }

    if (matched) results.push(entry);
  };

  // 1. Séances de dépouillement, entités et donateurs/candidats
  try {
    const seances = JSON.parse(localStorage.getItem('emm_depouillement_seances_v3') || '[]');
    if (Array.isArray(seances)) {
      seances
        .filter((s) => s && !s.archived)
        .forEach((s) => {
          const prov = s.province || 'KASAÏ-CENTRAL';
          const seanceLabel = `${s.mois || ''} ${s.annee || ''} (${s.phase || ''})`.trim();
          const entites = Array.isArray(s.entites) ? s.entites : [];

          if (entites.length === 0) {
            pushResult({
              source: 'depouillement',
              routeId: 'depouillement',
              province: prov,
              entity: seanceLabel || 'Séance',
              candidate: s.responsable || '',
              detail: `Reçu : ${s.receiptNumber || '—'} • Statut : ${s.statut || 'Ouverte'}`
            });
          }

          entites.forEach((ent) => {
            const entLabel = `${ent.typeEntite || ''} — ${ent.nomEntite || ''}`.trim();
            pushResult({
              source: 'depouillement',
              routeId: 'depouillement',
              province: prov,
              entity: entLabel,
              candidate: s.responsable || '',
              detail: `Séance : ${seanceLabel} • Enveloppes : ${ent.enveloppes || 0}`
            });

            const rubMap = ent.nominatifsParRubrique || {};
            Object.keys(rubMap).forEach((rub) => {
              const items = Array.isArray(rubMap[rub]) ? rubMap[rub] : [];
              items.forEach((it) => {
                pushResult({
                  source: 'depouillement',
                  routeId: 'depouillement',
                  province: prov,
                  entity: entLabel,
                  candidate: it.donateur || '',
                  detail: `${rub} • ${it.montant || 0} ${it.devise || 'FC'}`
                });
              });
            });
          });
        });
    }
  } catch (_) {}

  // 2. Historique des reçus / candidats / versements
  try {
    const receipts = JSON.parse(localStorage.getItem('emm_receipt_history_v1') || '[]');
    if (Array.isArray(receipts)) {
      receipts.forEach((r) => {
        pushResult({
          source: 'reçu',
          routeId: r.module === 'finance' ? 'finance' : 'depouillement',
          province: r.province || 'KASAÏ-CENTRAL',
          entity: r.module || 'Versement',
          candidate: r.label || '',
          detail: `Reçu N° ${r.receiptNumber || ''}`
        });
      });
    }
  } catch (_) {}

  return results.slice(0, 40);
}
