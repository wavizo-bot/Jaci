import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Explora o caminho real do BI depois do login:
   menu PowerBI/RelatoriosPowerBI -> o que a página mostra -> primeiro link.
   Não exporta nada e não grava credenciais. */

const port = 9336;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\bi-flow.txt';

const child = spawn(harness, [
  process.env.SISS_CARD, process.env.SISS_PASSWORD, process.env.SISS_CHALLENGE,
  '29/10/2026', '28/12/2026', process.env.TEMP + '\\opencode\\sessao-flow.json'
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
async function evalPage(s, expression) {
  const r = await s.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r && r.result && r.result.result ? r.result.result.value : null;
}
async function dump(s, etiqueta) {
  const v = await evalPage(s, `JSON.stringify({
    url: location.href,
    title: document.title,
    text: ((document.body&&document.body.innerText)||'').slice(0,2500),
    links: [].slice.call(document.querySelectorAll('a,li,button')).map(function(el){
      var t=(el.innerText||'').replace(/\\s+/g,' ').trim();
      return {tag:el.tagName,text:t.slice(0,90),href:(el.getAttribute('href')||'').slice(0,160),onclick:(el.getAttribute('onclick')||'').slice(0,200)};
    }).filter(function(x){return /Power|BI|Cadastr|Relat/i.test(x.text+' '+x.onclick);}).slice(0,40),
    iframes: [].slice.call(document.querySelectorAll('iframe')).map(function(f){return {src:f.src,id:f.id};})
  }, null, 1)`);
  return '===== ' + etiqueta + ' =====\n' + (v || '(sem resposta)') + '\n\n';
}

let page = null;
const limite = Date.now() + 90000;
while (Date.now() < limite && !page) {
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  page = list.find(t => t.type === 'page' && /pec\.jundiai/.test(t.url || ''));
  if (!page) await sleep(700);
}
if (!page) { console.error('sem página'); child.kill(); process.exit(1); }
const s = await connect(page.webSocketDebuggerUrl);
let logado = false;
while (Date.now() < limite) {
  const href = await evalPage(s, 'location.href');
  if (href && /\/start/.test(href)) { logado = true; break; }
  await sleep(600);
}
if (!logado) { console.error('não chegou ao /start'); child.kill(); process.exit(1); }

let out = '';
await evalPage(s, `MenuController.CallSubmit('PowerBI/RelatoriosPowerBI?10113'); 'ok'`);
let url = '';
for (let i = 0; i < 40; i++) {
  await sleep(400);
  url = await evalPage(s, 'location.href');
  if (url && /PowerBI/i.test(url) && !/\/start/.test(url)) break;
}
await sleep(2500);
out += await dump(s, 'LISTA POWER BI');

/* Abre o primeiro item que pareça um relatório de cadastros. */
const clicou = await evalPage(s, `(function(){
  var alvos=[].slice.call(document.querySelectorAll('a,li,button,div[onclick],span[onclick]'));
  var alvo=alvos.find(function(el){return /Cadastr|Individu/i.test((el.innerText||''));});
  if(!alvo) return 'sem-alvo';
  alvo.click();
  return 'clicou:'+((alvo.innerText||'').slice(0,60));
})()`);
out += 'CLIQUE: ' + clicou + '\n\n';
await sleep(6000);

/* Se abriu popup, pega a nova aba; senão lê a mesma. */
const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
const nova = list.find(t => t.type === 'page' && /powerbi|ReportEmbedded/i.test(t.url || '') && !/RelatoriosPowerBI/i.test(t.url || ''));
if (nova) {
  const s2 = await connect(nova.webSocketDebuggerUrl);
  await sleep(6000);
  out += await dump(s2, 'ABA DO POWER BI');
  s2.close();
} else {
  out += await dump(s, 'MESMA PÁGINA APÓS CLIQUE');
}
fs.writeFileSync(saida, out, 'utf8');
console.log('gravado', saida, out.length, 'caracteres');
s.close(); child.kill();
