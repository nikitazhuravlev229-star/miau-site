'use strict';
/* Онлайн-запись MIAU: реальные свободные окна и защита от двойной записи.
   Система записи выбирается переменными окружения функции — код менять не нужно.

   BOOKING_PROVIDER    none | yclients | altegio | custom   (по умолчанию none — запись уходит заявкой, как сейчас)
   BOOKING_TOKEN       партнёрский токен (YCLIENTS / Altegio) или ключ своего сервера (custom)
   BOOKING_USER_TOKEN  пользовательский токен (YCLIENTS / Altegio; нужен для записи без SMS-кода)
   BOOKING_COMPANY_ID  ID филиала в системе
   BOOKING_URL         только для custom: адрес своего сервера записи
   BOOKING_SERVICES    необязательно: JSON {"Маникюр":[123],"Массаж":[456]} — иначе услуги сопоставятся по названию
   BOOKING_STAFF       необязательно: ID мастера по умолчанию (0 — любой)
   BOOKING_TZ          часовой пояс, по умолчанию Europe/Moscow

   YCLIENTS и Altegio используют одинаковый API онлайн-записи (book_services, book_times, book_check, book_record).
   Двойная запись невозможна, потому что: (1) сайт показывает только окна из системы; (2) перед записью окно
   проверяется ещё раз (book_check); (3) сама система отказывает, если время уже занято, и мы отдаём сайту
   альтернативы; (4) внутри функции одновременные попытки на одно время блокируются на 2 минуты. */

const BASES = { yclients: 'https://api.yclients.com/api/v1', altegio: 'https://api.alteg.io/api/v1' };
const ACCEPT = { yclients: 'application/vnd.yclients.v2+json', altegio: 'application/vnd.api.v2+json' };

function cfg() {
  const e = process.env;
  const provider = String(e.BOOKING_PROVIDER || 'none').toLowerCase().trim();
  let services = null;
  try { services = e.BOOKING_SERVICES ? JSON.parse(e.BOOKING_SERVICES) : null; } catch (_) { services = null; }
  return {
    provider,
    token: e.BOOKING_TOKEN || '', userToken: e.BOOKING_USER_TOKEN || '',
    company: String(e.BOOKING_COMPANY_ID || '').trim(), url: String(e.BOOKING_URL || '').replace(/\/+$/, ''),
    services, staff: Number(e.BOOKING_STAFF || 0) || 0, tz: e.BOOKING_TZ || 'Europe/Moscow',
  };
}

function enabled(c = cfg()) {
  if (c.provider === 'yclients' || c.provider === 'altegio') return Boolean(c.token && c.company);
  if (c.provider === 'custom') return Boolean(c.url);
  return false;
}

/* ---------- HTTP ---------- */
async function call(c, method, path, body) {
  let url, headers = { 'Content-Type': 'application/json' };
  if (c.provider === 'custom') {
    url = c.url + path;
    if (c.token) headers.Authorization = 'Bearer ' + c.token;
  } else {
    url = BASES[c.provider] + path;
    headers.Accept = ACCEPT[c.provider];
    headers.Authorization = 'Bearer ' + c.token + (c.userToken ? ', User ' + c.userToken : '');
  }
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal });
    let data = null; try { data = await r.json(); } catch (_) { data = null; }
    return { status: r.status, ok: r.ok && !(data && data.success === false), data };
  } finally { clearTimeout(timer); }
}

/* ---------- проверка входных данных ---------- */
const DATE = /^\d{4}-\d{2}-\d{2}$/;
function validDate(d) {
  if (!DATE.test(String(d || ''))) return false;
  const t = Date.parse(d + 'T12:00:00Z'); if (!t) return false;
  const now = Date.now(); return t > now - 2 * 864e5 && t < now + 120 * 864e5;
}
const normSvc = v => (Array.isArray(v) ? v : v ? [v] : []).map(s => String(s).trim()).filter(Boolean).slice(0, 4);

/* ---------- услуги: название на сайте → ID в системе ---------- */
let svcCache = { at: 0, list: [] };
async function serviceList(c) {
  if (Date.now() - svcCache.at < 30 * 60e3 && svcCache.list.length) return svcCache.list;
  const r = await call(c, 'GET', `/book_services/${c.company}`);
  const raw = (r.data && r.data.data && (r.data.data.services || r.data.data)) || [];
  svcCache = { at: Date.now(), list: Array.isArray(raw) ? raw.map(s => ({ id: s.id, title: String(s.title || '') })) : [] };
  return svcCache.list;
}
async function serviceIds(c, names) {
  const ids = [];
  for (const n of names) {
    if (/^\d+$/.test(n)) { ids.push(Number(n)); continue; }
    if (c.services && c.services[n]) { ids.push(...[].concat(c.services[n]).map(Number)); continue; }
    const list = await serviceList(c);
    const low = n.toLowerCase();
    const hit = list.find(s => s.title.toLowerCase() === low) || list.find(s => s.title.toLowerCase().includes(low));
    if (hit) ids.push(Number(hit.id));
  }
  return [...new Set(ids)].filter(Boolean);
}
const qs = ids => ids.map(id => 'service_ids[]=' + encodeURIComponent(id)).join('&');

/* ---------- свободные окна ---------- */
/* slots({date:'2026-12-20', svc:['Маникюр'], staff:0}) → {enabled:true, date, times:[{time:'12:00', datetime:'…'}]} */
async function slots(q = {}) {
  const c = cfg();
  if (!enabled(c)) return { enabled: false };
  if (!validDate(q.date)) return { enabled: true, error: 'date' };
  const names = normSvc(q.svc);
  const staff = Number(q.staff || c.staff || 0) || 0;
  let times = [];
  if (c.provider === 'custom') {
    const r = await call(c, 'GET', `/slots?date=${q.date}&svc=${encodeURIComponent(names.join(','))}&staff=${staff}`);
    times = (r.data && (r.data.times || r.data.data)) || [];
  } else {
    const ids = await serviceIds(c, names);
    const r = await call(c, 'GET', `/book_times/${c.company}/${staff}/${q.date}${ids.length ? '?' + qs(ids) : ''}`);
    if (!r.ok) return { enabled: true, error: 'provider', status: r.status };
    times = (r.data && r.data.data) || [];
  }
  times = (Array.isArray(times) ? times : []).map(t => ({ time: String(t.time || '').slice(0, 5), datetime: String(t.datetime || '') }))
    .filter(t => /^\d{2}:\d{2}$/.test(t.time)).slice(0, 40);
  return { enabled: true, date: q.date, times };
}

/* Дни, в которые есть окна (для календаря на сайте). */
async function dates(q = {}) {
  const c = cfg();
  if (!enabled(c)) return { enabled: false };
  if (c.provider === 'custom') { const r = await call(c, 'GET', `/dates?svc=${encodeURIComponent(normSvc(q.svc).join(','))}`); return { enabled: true, dates: (r.data && r.data.dates) || [] }; }
  const ids = await serviceIds(c, normSvc(q.svc));
  const staff = Number(q.staff || c.staff || 0) || 0;
  const params = [ids.length ? qs(ids) : '', staff ? 'staff_id=' + staff : ''].filter(Boolean).join('&');
  const r = await call(c, 'GET', `/book_dates/${c.company}${params ? '?' + params : ''}`);
  const d = (r.data && r.data.data && (r.data.data.booking_dates || r.data.data.dates)) || [];
  return { enabled: true, dates: Array.isArray(d) ? d.filter(x => DATE.test(x)).slice(0, 120) : [] };
}

/* ---------- запись ---------- */
const holds = new Map();               /* datetime → время блокировки; защищает от одновременных кликов в пределах функции */
function hold(key) {
  const now = Date.now();
  for (const [k, t] of holds) if (now - t > 120e3) holds.delete(k);
  if (holds.has(key)) return false;
  holds.set(key, now); return true;
}
const isConflict = r => r.status === 409 || (r.status === 422 && /43[3-7]|занят|busy|not available|недоступ/i.test(JSON.stringify(r.data || '')));

/* book({name, phone, svc:['Маникюр'], date:'2026-12-20', time:'15:30', staff, comment})
   → {enabled:false} | {ok:true, id} | {conflict:true, alt:[…]} | {error:'…'} */
async function book(d = {}) {
  const c = cfg();
  if (!enabled(c)) return { enabled: false };
  const phone = String(d.phone || '').replace(/[^\d+]/g, '');
  const name = String(d.name || '').trim().slice(0, 80);
  if (!name || phone.replace(/\D/g, '').length < 10) return { error: 'contact' };
  if (!validDate(d.date) || !/^\d{2}:\d{2}$/.test(String(d.time || ''))) return { error: 'slot' };
  const staff = Number(d.staff || c.staff || 0) || 0;
  const key = `${d.date} ${d.time} ${staff}`;
  if (!hold(key)) return { conflict: true, alt: (await slots({ date: d.date, svc: d.svc, staff })).times || [] };

  try {
    /* 1. окно ещё свободно? */
    const fresh = await slots({ date: d.date, svc: d.svc, staff });
    const slot = (fresh.times || []).find(t => t.time === d.time);
    if (!slot) return { conflict: true, alt: fresh.times || [] };

    const comment = ['Запись с сайта MIAU', d.comment].filter(Boolean).join('. ').slice(0, 500);
    if (c.provider === 'custom') {
      const r = await call(c, 'POST', '/book', { name, phone, svc: normSvc(d.svc), date: d.date, time: d.time, staff, comment });
      if (isConflict(r)) { holds.delete(key); return { conflict: true, alt: (await slots({ date: d.date, svc: d.svc, staff })).times || [] }; }
      return r.ok ? { ok: true, id: r.data && r.data.id } : { error: 'provider', status: r.status };
    }

    const ids = await serviceIds(c, normSvc(d.svc));
    const datetime = slot.datetime || `${d.date}T${d.time}:00`;
    const appointment = { id: 1, services: ids, staff_id: staff, datetime };

    /* 2. проверка системой записи */
    const chk = await call(c, 'POST', `/book_check/${c.company}`, { appointments: [appointment] });
    if (!chk.ok) {
      holds.delete(key);
      if (isConflict(chk)) return { conflict: true, alt: (await slots({ date: d.date, svc: d.svc, staff })).times || [] };
      return { error: 'check', status: chk.status };
    }
    /* 3. запись — система сама откажет, если время успели занять */
    const r = await call(c, 'POST', `/book_record/${c.company}`, { phone, fullname: name, email: '', comment, appointments: [appointment] });
    if (!r.ok) {
      holds.delete(key);
      if (isConflict(r)) return { conflict: true, alt: (await slots({ date: d.date, svc: d.svc, staff })).times || [] };
      return { error: 'provider', status: r.status };
    }
    const rec = r.data && r.data.data && [].concat(r.data.data)[0];
    return { ok: true, id: rec && (rec.record_id || rec.id) };
  } catch (e) {
    holds.delete(key);
    return { error: 'network' };
  }
}

/* Строка для системного промпта: реальные окна на ближайшие дни, чтобы ассистент не обещал время «на глаз». */
function slotsNote(s) {
  if (!s || !s.enabled) return '';
  if (!s.times || !s.times.length) return `\n\n[служебная пометка сайта: на ${s.date} свободных окон нет]`;
  return `\n\n[служебная пометка сайта: свободные окна на ${s.date}: ${s.times.map(t => t.time).join(', ')}]`;
}

module.exports = { enabled: () => enabled(), slots, dates, book, slotsNote, _cfg: cfg, _reset: () => { svcCache = { at: 0, list: [] }; holds.clear(); } };
