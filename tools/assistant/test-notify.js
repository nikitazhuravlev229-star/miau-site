/* Проверка письма-уведомления на поддельном SMTP-сервере (без сети). Запуск: node test-notify.js */
const assert = require('assert');
const net = require('net');
Object.assign(process.env, { SMTP_USER: 'miau-site@yandex.ru', SMTP_PASS: 'app-pass', NOTIFY_TO: 'irina@example.ru, admin@example.ru' });
const { sendMail, message } = require('./notify');

function fakeServer(failAt) {
  const got = [];
  const srv = net.createServer(s => {
    let data = false, buf = '';
    s.write('220 fake\r\n');
    s.on('data', c => {
      buf += c.toString();
      let k;
      while ((k = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, k); buf = buf.slice(k + 2);
        if (data) { if (line === '.') { data = false; got.push('<DATA END>'); s.write('250 queued\r\n'); } else got.push(line); continue; }
        got.push(line);
        if (failAt && line.startsWith(failAt)) { s.write('535 auth failed\r\n'); continue; }
        if (line.startsWith('EHLO')) s.write('250-fake\r\n250-AUTH LOGIN PLAIN\r\n250 8BITMIME\r\n');
        else if (line === 'AUTH LOGIN') s.write('334 VXNlcm5hbWU6\r\n');
        else if (got.length === 3) s.write('334 UGFzc3dvcmQ6\r\n');
        else if (got.length === 4) s.write('235 ok\r\n');
        else if (line === 'DATA') { data = true; s.write('354 go\r\n'); }
        else if (line === 'QUIT') { s.write('221 bye\r\n'); s.end(); }
        else s.write('250 ok\r\n');
      }
    });
  });
  return new Promise(r => srv.listen(0, () => r({ srv, got, port: srv.address().port })));
}

(async () => {
  const m = message('запись');
  assert(/новая заявка на запись/.test(m.text) && /console\.yandex\.cloud/.test(m.text));
  let { srv, got, port } = await fakeServer();
  await sendMail(m.subject, m.text, { connect: () => net.connect(port, '127.0.0.1') });
  srv.close();
  assert.strictEqual(got[1], 'AUTH LOGIN');
  assert.strictEqual(Buffer.from(got[2], 'base64').toString(), 'miau-site@yandex.ru');
  assert.strictEqual(Buffer.from(got[3], 'base64').toString(), 'app-pass');
  assert(got.includes('RCPT TO:<irina@example.ru>') && got.includes('RCPT TO:<admin@example.ru>'));
  const body = got.slice(got.indexOf('') + 1, got.indexOf('<DATA END>')).join('');
  assert(Buffer.from(body, 'base64').toString().includes('новая заявка'));
  assert(got.some(l => l.startsWith('Subject: =?UTF-8?B?')));
  console.log('PASS письмо уходит');
  ({ srv, got, port } = await fakeServer('YXBwLXBhc3M'));   /* отказ на пароле */
  await assert.rejects(sendMail('s', 't', { connect: () => net.connect(port, '127.0.0.1') }), /smtp step 4 code 535/);
  srv.close();
  console.log('PASS неверный пароль — понятная ошибка');
  console.log('notify: OK');
})().catch(e => { console.error('FAIL', e.message); process.exitCode = 1; });
