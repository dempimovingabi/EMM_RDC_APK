// js/utils/receipt-backup.js
// Numérotation automatique des reçus, historique & Sauvegarde/Restauration JSON — EMM RD CONGO

const RECEIPT_COUNTER_KEY = 'emm_receipt_counter_v1';
const RECEIPT_HISTORY_KEY = 'emm_receipt_history_v1';

const BACKUP_KEYS = [
  'emm_depouillement_seances_v3',
  'emm_archives_v1',
  'emm_modules_reports_v1',
  'emm_active_province',
  'emm_dark_mode',
  'emm_state',
  RECEIPT_COUNTER_KEY,
  RECEIPT_HISTORY_KEY
];

function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

function getProvinceCode(province = 'KASAÏ-CENTRAL') {
  const cleaned = String(province || 'RDC')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  return (cleaned || 'RDC').slice(0, 3).padEnd(3, 'X');
}

function readCounters() {
  try {
    const parsed = safeJsonParse(localStorage.getItem(RECEIPT_COUNTER_KEY), {});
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

function readReceiptHistory() {
  try {
    const parsed = safeJsonParse(localStorage.getItem(RECEIPT_HISTORY_KEY), []);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function writeReceiptHistory(history) {
  try {
    localStorage.setItem(RECEIPT_HISTORY_KEY, JSON.stringify(history.slice(0, 1000)));
  } catch (_) {}
}

export function buildReceiptKey(province = 'KASAÏ-CENTRAL', year = new Date().getFullYear()) {
  const safeYear = Number(year) || new Date().getFullYear();
  return `${safeYear}_${getProvinceCode(province)}`;
}

export function peekNextReceiptNumber(province = 'KASAÏ-CENTRAL', year = new Date().getFullYear()) {
  const safeYear = Number(year) || new Date().getFullYear();
  const provCode = getProvinceCode(province);
  const key = buildReceiptKey(province, safeYear);
  const counters = readCounters();
  const nextSeq = (Number(counters[key]) || 0) + 1;
  return `EMM-${provCode}-${safeYear}-${String(nextSeq).padStart(4, '0')}`;
}

export function generateNextReceiptNumber(
  province = 'KASAÏ-CENTRAL',
  year = new Date().getFullYear(),
  meta = {}
) {
  const safeYear = Number(year) || new Date().getFullYear();
  const provCode = getProvinceCode(province);
  const key = buildReceiptKey(province, safeYear);
  const counters = readCounters();
  const nextSeq = (Number(counters[key]) || 0) + 1;
  counters[key] = nextSeq;
  writeCounters(counters);

  const receiptNumber = `EMM-${provCode}-${safeYear}-${String(nextSeq).padStart(4, '0')}`;

  const history = readReceiptHistory();
  history.unshift({
    id: `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    receiptNumber,
    province: String(province || 'KASAÏ-CENTRAL'),
    year: safeYear,
    sequence: nextSeq,
    module: String(meta?.module || 'general'),
    referenceId: String(meta?.referenceId || ''),
    label: String(meta?.label || ''),
    createdAt: new Date().toISOString()
  });
  writeReceiptHistory(history);

  return receiptNumber;
}

export function getReceiptHistory(filters = {}) {
  const list = readReceiptHistory();
  return list.filter((item) => {
    if (filters.province && String(item.province) !== String(filters.province)) return false;
    if (filters.year && Number(item.year) !== Number(filters.year)) return false;
    if (filters.module && String(item.module) !== String(filters.module)) return false;
    return true;
  });
}

export function attachReceiptToRecord(record = {}, province = 'KASAÏ-CENTRAL', meta = {}) {
  if (record && typeof record.receiptNumber === 'string' && record.receiptNumber.trim()) {
    return record;
  }
  const year = Number(record?.annee) || new Date().getFullYear();
  const receiptNumber = generateNextReceiptNumber(province, year, {
    ...meta,
    referenceId: record?.id || meta?.referenceId || ''
  });
  return {
    ...record,
    receiptNumber,
    receiptGeneratedAt: new Date().toISOString()
  };
}

export function exportFullAppBackupJson() {
  const payload = {
    app: 'EMM RD CONGO',
    version: '1.1',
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

  if (!data || typeof data !== 'object') {
    throw new Error('Format de sauvegarde JSON invalide.');
  }

  let restoredCount = 0;

  if (typeof data.emm_depouillement_seances_v3 === 'string') {
    const incoming = safeJsonParse(data.emm_depouillement_seances_v3, []);
    const existing = safeJsonParse(localStorage.getItem('emm_depouillement_seances_v3'), []);
    const map = new Map();
    (Array.isArray(existing) ? existing : []).forEach((s) => s?.id && map.set(String(s.id), s));
    (Array.isArray(incoming) ? incoming : []).forEach((s) => s?.id && map.set(String(s.id), s));
    localStorage.setItem('emm_depouillement_seances_v3', JSON.stringify(Array.from(map.values())));
    restoredCount += 1;
  }

  if (typeof data.emm_archives_v1 === 'string') {
    const incoming = safeJsonParse(data.emm_archives_v1, []);
    const existing = safeJsonParse(localStorage.getItem('emm_archives_v1'), []);
    const map = new Map();
    (Array.isArray(existing) ? existing : []).forEach((a) => a?.id && map.set(String(a.id), a));
    (Array.isArray(incoming) ? incoming : []).forEach((a) => a?.id && map.set(String(a.id), a));
    localStorage.setItem('emm_archives_v1', JSON.stringify(Array.from(map.values())));
    restoredCount += 1;
  }

  if (typeof data[RECEIPT_COUNTER_KEY] === 'string') {
    const incoming = safeJsonParse(data[RECEIPT_COUNTER_KEY], {});
    const current = readCounters();
    Object.keys(incoming || {}).forEach((k) => {
      current[k] = Math.max(Number(current[k]) || 0, Number(incoming[k]) || 0);
    });
    writeCounters(current);
    restoredCount += 1;
  }

  if (typeof data[RECEIPT_HISTORY_KEY] === 'string') {
    const incoming = safeJsonParse(data[RECEIPT_HISTORY_KEY], []);
    const current = readReceiptHistory();
    const map = new Map();
    current.forEach((r) => r?.receiptNumber && map.set(String(r.receiptNumber), r));
    (Array.isArray(incoming) ? incoming : []).forEach(
      (r) => r?.receiptNumber && map.set(String(r.receiptNumber), r)
    );
    writeReceiptHistory(Array.from(map.values()));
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
