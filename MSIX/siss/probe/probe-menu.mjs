import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Depois do login real, lê o menu do /start: entradas de BI/Relatórios e
   os atributos que dizem para onde elas levam. Não clica em nada. */

const port = 9335;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\menu.txt';

const child = spawn(harness, [
  process.env.SISS_CARD, process.env.SISS_PASSWORD, process.env.SISS_CHALLENGE,
  '29/10/2026', '28/12/2026', process.env.TEMP + '\\opencode\\sessao-menu.json'
], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write('[harness] ' + d));
child.stderr.on('data', d => process.stderr.write('[harness!] ' + d));

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function json(url) { const r = await fetch(url); return r.json(); }
async function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  return {
    send: (method, params) => new Promise(res => {
      const myId = ++id; pending.set(myId, res);
      ws.send(JSON.stringify({ id: myId, method, params }));
    }),
    close: () => ws.close()
  };
}

let page = null;
const limite = Date.now() + 90000;
while (Date.now() < limite && !page) {
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  page = list.find(t => t.type === 'page' && /pec\.jundiai/.test(t.url || ''));
  if (!page) await sleep(900);
}
if (!page) { console.error('sem página'); child.kill(); process.exit(1); }
const s = await connect(page.webSocketDebuggerUrl);
let logado = false;
while (Date.now() < limite) {
  const r = await s.send('Runtime.evaluate', { expression: 'location.href', returnByValue: true }).catch(() => null);
  const href = r && r.result && r.result.result && r.result.result.value;
  if (href && /\/start/.test(href)) { logado = true; break; }
  await sleep(800);
}
if (!logado) { console.error('não chegou ao /start'); child.kill(); process.exit(1); }
await sleep(1500);

const r = await s.send('Runtime.evaluate', {
  expression: `JSON.stringify([].slice.call(document.querySelectorAll('a,li,button,div[onclick],span[onclick]')).map(function(el){
    var t=(el.innerText||'').replace(/\\s+/g,' ').trim();
    var o=el.getAttribute('onclick')||'';
    var h=el.getAttribute('href')||'';
    var extra=el.getAttribute('data-url')||el.getAttribute('data-href')||'';
    if(!/BI|Power|Relat/i.test(t+' '+o+' '+h+' '+extra)) return null;
    return {tag:el.tagName, id:el.id||'', cls:String(el.className||'').slice(0,60), text:t.slice(0,120), href:h.slice(0,200), onclick:o.slice(0,400), extra:extra.slice(0,200)};
  }).filter(Boolean), null, 1)`,
  returnByValue: true
});
const valor = r && r.result && r.result.result ? r.result.result.value : '';
fs.writeFileSync(saida, valor || '', 'utf8');
console.log('gravado', saida, (valor || '').length, 'caracteres');
s.close(); child.kill();
