// js/utils/receipt-backup.js
// Numérotation automatique des reçus & Sauvegarde/Restauration JSON — EMM RD CONGO

const RECEIPT_COUNTER_KEY = 'emm_receipt_counter_v1';
const BACKUP_KEYS = [
  'emm_depouillement_seances_v3',
  'emm_archives_v1',
  'emm_modules_reports_v1',
  'emm_active_province',
  'emm_dark_mode',
  'emm_state',
  RECEIPT_COUNTER_KEY
];

function readCounters() {
  try {
    const raw = localStorage.getItem(RECEIPT_COUNTER_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeCounters(counters) {
  try {
    localStorage.setItem(RECEIPT_COUNTER_KEY, JSON.stringify(counters));
  } catch (_) {}
}

export function peekNextReceiptNumber(province = 'KASAÏ-CENTRAL', year = new Date().getFullYear()) {
  const provCode =
    String(province || 'RDC')
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'RDC';
  const key = `${year}_${provCode}`;
  const counters = readCounters();
  const nextSeq = (Number(counters[key]) || 0) + 1;
  return `EMM-${provCode}-${year}-${String(nextSeq).padStart(4, '0')}`;
}

export function generateNextReceiptNumber(province = 'KASAÏ-CENTRAL', year = new Date().getFullYear()) {
  const provCode =
    String(province || 'RDC')
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'RDC';
  const key = `${year}_${provCode}`;
  const counters = readCounters();
  const nextSeq = (Number(counters[key]) || 0) + 1;
  counters[key] = nextSeq;
  writeCounters(counters);
  return `EMM-${provCode}-${year}-${String(nextSeq).padStart(4, '0')}`;
}

export function exportFullAppBackupJson() {
  const payload = {
    app: 'EMM RD CONGO',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    data: {}
  };

  BACKUP_KEYS.forEach((key) => {
    try {
      payload.data[key] = localStorage.getItem(key);
    } catch (_) {
      payload.data[key] = null;
    }
  });

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sauvegarde_emm_rdc_${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export async function importFullAppBackupJson(file) {
  if (!file) throw new Error('Aucun fichier sélectionné.');
  const text = await file.text();
  const parsed = JSON.parse(text);
  const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;

  let restoredCount = 0;

  // Fusion sécurisée des séances de dépouillement
  if (typeof data.emm_depouillement_seances_v3 === 'string') {
    const incoming = JSON.parse(data.emm_depouillement_seances_v3 || '[]');
    const existing = JSON.parse(localStorage.getItem('emm_depouillement_seances_v3') || '[]');
    const map = new Map();
    (Array.isArray(existing) ? existing : []).forEach((s) => s?.id && map.set(String(s.id), s));
    (Array.isArray(incoming) ? incoming : []).forEach((s) => s?.id && map.set(String(s.id), s));
    localStorage.setItem('emm_depouillement_seances_v3', JSON.stringify(Array.from(map.values())));
    restoredCount += 1;
  }

  // Fusion sécurisée des archives
  if (typeof data.emm_archives_v1 === 'string') {
    const incoming = JSON.parse(data.emm_archives_v1 || '[]');
    const existing = JSON.parse(localStorage.getItem('emm_archives_v1') || '[]');
    const map = new Map();
    (Array.isArray(existing) ? existing : []).forEach((a) => a?.id && map.set(String(a.id), a));
    (Array.isArray(incoming) ? incoming : []).forEach((a) => a?.id && map.set(String(a.id), a));
    localStorage.setItem('emm_archives_v1', JSON.stringify(Array.from(map.values())));
    restoredCount += 1;
  }

  // Restauration des compteurs de reçus (en gardant le plus grand numéro)
  if (typeof data[RECEIPT_COUNTER_KEY] === 'string') {
    const incoming = JSON.parse(data[RECEIPT_COUNTER_KEY] || '{}');
    const current = readCounters();
    Object.keys(incoming || {}).forEach((k) => {
      current[k] = Math.max(Number(current[k]) || 0, Number(incoming[k]) || 0);
    });
    writeCounters(current);
    restoredCount += 1;
  }

  ['emm_modules_reports_v1', 'emm_active_province', 'emm_dark_mode'].forEach((k) => {
    if (typeof data[k] === 'string') {
      localStorage.setItem(k, data[k]);
      restoredCount += 1;
    }
  });

  return restoredCount;
}
