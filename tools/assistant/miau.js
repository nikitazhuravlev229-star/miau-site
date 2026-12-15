'use strict';
/* Точка подключения доработок MIAU к функции ассистента: раскладка и синонимы, защита, правила продаж, онлайн-запись. */
const text = require('./text');
const guard = require('./guard');
const { SALES_RULES } = require('./sales');
const booking = require('./booking');

/* дописывается к systemPrompt(knowledge): сначала продажи, в самом конце — безопасность */
const RULES = SALES_RULES + guard.RULES;

/* Полный цикл чата: chatFn — существующая функция chat(messages, context). */
async function chat(messages, context, chatFn) {
  const prepared = text.prepare(messages);
  const blocked = guard.guardInput(prepared);
  if (blocked) return blocked;
  const out = await chatFn(prepared, context);
  return guard.guardOutput(out);
}

/* Запрос свободных окон с сайта: {slots:{date, svc}} */
async function slots(q) {
  q = q && typeof q === 'object' ? q : {};
  return booking.slots({ date: String(q.date || ''), svc: [].concat(q.svc || []).map(String).slice(0, 4) });
}

/* Заявка с выбранным окном: сначала записываем в систему, потом заявка уходит в Telegram как обычно.
   null — онлайн-запись не подключена или окно не выбрано; {conflict:true, alt} — время уже заняли. */
async function bookLead(p) {
  if (p && p.data) { delete p.data.health; delete p.data.healthNote; }   /* сведения о здоровье сайт не собирает — даже если их прислали */
  const d = p && p.type === 'book' && p.data;
  if (!d || !d.slot || !booking.enabled()) return null;
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(String(d.slot));
  if (!m) { delete d.slot; return null; }
  const r = await booking.book({
    name: d.name, phone: d.phone, date: m[1], time: m[2],
    svc: String(d.svc || '').split(',').map(s => s.trim()).filter(Boolean),
    comment: [d.channel && 'Связь: ' + d.channel, d.tg].filter(Boolean).join(', '),   /* здоровье в чужую систему не передаём */
  });
  if (r.conflict) return r;
  const note = r.ok ? '✅ Записано в систему записи' + (r.id ? ', № ' + r.id : '') : '⚠️ Автоматически записать не удалось — проверь время вручную';
  d.comment = [d.comment, note].filter(Boolean).join('. ');   /* попадёт в сообщение в Telegram строкой «Комментарий» */
  return r;
}

module.exports = { slots, bookLead, RULES, chat, prepare: text.prepare, guardInput: guard.guardInput, guardOutput: guard.guardOutput, booking };
