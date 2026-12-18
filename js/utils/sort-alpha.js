// js/utils/sort-alpha.js
// Tri alphabétique cohérent (FR, sans casse ni accents) — EMM RD CONGO

export function compareAlphaFr(a, b) {
  return String(a ?? '').localeCompare(String(b ?? ''), 'fr', {
    sensitivity: 'base',
    numeric: true
  });
}

export function sortByCandidateAlpha(list = []) {
  return [...(Array.isArray(list) ? list : [])].sort((x, y) => {
    const nameX = x?.donateur ?? x?.candidat ?? x?.nom ?? '';
    const nameY = y?.donateur ?? y?.candidat ?? y?.nom ?? '';
    const byName = compareAlphaFr(nameX, nameY);
    if (byName !== 0) return byName;
    return compareAlphaFr(x?.devise ?? '', y?.devise ?? '');
  });
}

export function sortSearchResultsAlpha(list = []) {
  return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
    const byCand = compareAlphaFr(a?.candidate ?? '', b?.candidate ?? '');
    if (byCand !== 0) return byCand;
    const byProv = compareAlphaFr(a?.province ?? '', b?.province ?? '');
    if (byProv !== 0) return byProv;
    return compareAlphaFr(a?.entity ?? '', b?.entity ?? '');
  });
}
