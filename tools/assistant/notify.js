'use strict';
/* Сигнал администратору о новой заявке. В сигнале НЕТ данных клиента: только «новая заявка (запись/сертификат)»
   и ссылка на закрытую папку в консоли Yandex Cloud, где заявку видно после входа.

   Каналы включаются переменными окружения функции (можно оба сразу):
   • MAX:   MAX_TOKEN, MAX_CHAT (id чата или канала, куда добавлен бот), необязательно MAX_API.
   • Почта: SMTP_USER (ящик-отправитель, напр. miau-site@yandex.ru), SMTP_PASS (пароль приложения Яндекс ID),
            NOTIFY_TO (кому, можно несколько через запятую), необязательно SMTP_HOST (smtp.yandex.ru), SMTP_PORT (465).
   Нет ни одного канала — сигнал не отправляется, заявка всё равно лежит в папке. */
const tls = require('tls');

const INBOX = 'https://console.yandex.cloud/folders/b1go8917ef9p7dd5kdpr/storage/buckets/miau-leads-b1go8917';

function message(kind) {
  const what = kind === 'сертификат' ? 'заявка на сертификат' : 'заявка на запись';
  const when = new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return {
    subject: 'MIAU: новая ' + what,
    text: `MIAU: новая ${what} с сайта (${when} МСК).\nОткрыть входящие: ${INBOX}\nДанные клиента в уведомление не включаются.`
  };
}

async function send(kind) {
  const m = message(kind), jobs = [];
  if (process.env.MAX_TOKEN && process.env.MAX_CHAT) jobs.push(['max', sendMax(m.text)]);
  if (process.env.SMTP_USER && process.env.SMTP_PASS && process.env.NOTIFY_TO) jobs.push(['mail', sendMail(m.subject, m.text)]);
  const fails = [];
  for (const [name, job] of jobs) { try { await job; } catch (e) { fails.push(name + ': ' + String(e && e.message || e).slice(0, 100)); } }
  if (fails.length) throw new Error(fails.join('; '));
  return jobs.length;
}

/* MAX Bot API: POST {MAX_API}/messages?chat_id=…, токен только в заголовке Authorization.
   MAX объявлял переход на platform-api2.max.ru с сертификатом НУЦ Минцифры — тогда задать MAX_API. */
async function sendMax(text) {
  const base = (process.env.MAX_API || 'https://platform-api.max.ru').replace(/\/+$/, '');
  const r = await fetch(base + '/messages?chat_id=' + encodeURIComponent(process.env.MAX_CHAT), {
    method: 'POST',
    headers: { Authorization: process.env.MAX_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, notify: true }),
    signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) throw new Error('max ' + r.status);
}

/* Минимальный SMTP через TLS (порт 465), без внешних библиотек. */
const b64 = s => Buffer.from(String(s), 'utf8').toString('base64');
const clean = s => String(s).replace(/[\r\n<>]/g, '').trim();

function sendMail(subject, text, opts = {}) {
  const host = process.env.SMTP_HOST || 'smtp.yandex.ru';
  const port = +(process.env.SMTP_PORT || 465);
  const user = clean(process.env.SMTP_USER), pass = process.env.SMTP_PASS;
  const to = String(process.env.NOTIFY_TO).split(',').map(clean).filter(Boolean);
  const connect = opts.connect || (() => tls.connect({ host, port, servername: host }));
  const mail = [
    'From: MIAU <' + user + '>',
    'To: ' + to.join(', '),
    'Subject: =?UTF-8?B?' + b64(subject) + '?=',
    'Date: ' + new Date().toUTCString(),
    'Message-ID: <' + Date.now() + '.' + Math.random().toString(36).slice(2) + '@' + (user.split('@')[1] || 'miau') + '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(text).replace(/.{76}/g, '$&\r\n'),
    '.'
  ].join('\r\n');
  /* шаги диалога: что отправить и какой код ответа ждём */
  const steps = [
    [null, 220], ['EHLO miau', 250], ['AUTH LOGIN', 334], [b64(user), 334], [b64(pass), 235],
    ['MAIL FROM:<' + user + '>', 250], ...to.map(t => ['RCPT TO:<' + t + '>', 250]),
    ['DATA', 354], [mail, 250], ['QUIT', 221]
  ];
  return new Promise((resolve, reject) => {
    const sock = connect();
    let buf = '', i = 0, done = false;
    const fin = err => { if (done) return; done = true; clearTimeout(timer); try { sock.end(); } catch (e) {} err ? reject(err) : resolve(); };
    const timer = setTimeout(() => fin(new Error('smtp timeout')), 12000);
    const next = () => { i++; if (i >= steps.length) return fin(); sock.write(steps[i][0] + '\r\n'); };
    sock.on('error', e => fin(new Error('smtp ' + (e.code || e.message))));
    sock.on('data', chunk => {
      buf += chunk.toString('utf8');
      /* ответ закончен, когда последняя строка «ddd текст» (а не «ddd-текст») */
      const lines = buf.split('\r\n'); if (lines[lines.length - 1] !== '') return;
      const last = lines[lines.length - 2] || '';
      if (!/^\d{3} /.test(last) && !/^\d{3}$/.test(last)) return;
      buf = '';
      const code = +last.slice(0, 3);
      if (code !== steps[i][1]) return fin(new Error('smtp step ' + i + ' code ' + code));   /* текст ответа не пишем: в нём может быть адрес */
      next();
    });
  });
}

module.exports = { send, message, sendMail, sendMax };
