import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Explora o BI numa ABA NOVA, sem atrapalhar a captura do harness.
   Login real -> /start em outra aba -> menu PowerBI -> primeiro relatório. */

const port = 9337;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\bi-flow.txt';
fs.writeFileSync(saida, '', 'utf8');

const child = spawn(harness, [
  process.env.SISS_CARD, process.env.SISS_PASSWORD, process.env.SISS_CHALLENGE,
  '29/10/2026', '28/12/2026', process.env.TEMP + '\\opencode\\sessao-flow.json'
], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write('[harness] ' + d.slice(0, 120)));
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
    send: (method, params, ms = 8000) => Promise.race([
      new Promise(res => {
        const myId = ++id; pending.set(myId, res);
        ws.send(JSON.stringify({ id: myId, method, params }));
      }),
      sleep(ms).then(() => null)
    ]),
    close: () => ws.close()
  };
}
async function ev(s, expression, ms = 8000) {
  const r = await s.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, ms);
  return r && r.result && r.result.result ? r.result.result.value : null;
}
function registrar(texto) {
  fs.appendFileSync(saida, texto + '\n\n', 'utf8');
}
async function dump(s, etiqueta) {
  const v = await ev(s, `JSON.stringify({
    url: location.href,
    title: document.title,
    text: ((document.body&&document.body.innerText)||'').slice(0,2200),
    links: [].slice.call(document.querySelectorAll('a,li,button')).map(function(el){
      var t=(el.innerText||'').replace(/\\s+/g,' ').trim();
      return {tag:el.tagName,text:t.slice(0,90),href:(el.getAttribute('href')||'').slice(0,160),onclick:(el.getAttribute('onclick')||'').slice(0,200)};
    }).filter(function(x){return /Power|BI|Cadastr|Relat/i.test(x.text+' '+x.onclick);}).slice(0,40),
    iframes: [].slice.call(document.querySelectorAll('iframe')).map(function(f){return {src:f.src,id:f.id};})
  }, null, 1)`);
  registrar('===== ' + etiqueta + ' =====\n' + (v || '(sem resposta)'));
}

let page = null;
const limite = Date.now() + 90000;
while (Date.now() < limite && !page) {
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  page = list.find(t => t.type === 'page' && /pec\.jundiai/.test(t.url || ''));
  if (!page) await sleep(600);
}
if (!page) { console.error('sem página'); child.kill(); process.exit(1); }
const s = await connect(page.webSocketDebuggerUrl);
let logado = false;
while (Date.now() < limite) {
  const href = await ev(s, 'location.href', 3000);
  if (href && /\/start/.test(href)) { logado = true; break; }
  await sleep(500);
}
if (!logado) { console.error('não chegou ao /start'); child.kill(); process.exit(1); }
registrar('logado em ' + new Date().toISOString());

/* Aba nova no mesmo navegador/sessão. */
const versao = await json(`http://127.0.0.1:${port}/json/version`);
const nav = await connect(versao.webSocketDebuggerUrl);
const criado = await nav.send('Target.createTarget', { url: 'https://pec.jundiai.sp.gov.br/start' });
const targetId = criado && criado.result ? criado.result.targetId : '';
registrar('nova aba: ' + targetId);

let nova = null;
for (let i = 0; i < 30 && !nova; i++) {
  await sleep(500);
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  nova = list.find(t => t.id === targetId) || list.find(t => t.type === 'page' && /\/start/.test(t.url || ''));
}
if (!nova) { console.error('aba nova não apareceu'); child.kill(); process.exit(1); }
const s2 = await connect(nova.webSocketDebuggerUrl);
for (let i = 0; i < 20; i++) {
  const href = await ev(s2, 'location.href', 3000);
  if (href && /\/start/.test(href)) break;
  await sleep(500);
}
await dump(s2, 'ABA NOVA /start');

await ev(s2, `(function(){ try { MenuController.CallSubmit('PowerBI/RelatoriosPowerBI?10113'); return 'ok'; } catch(e) { return String(e); } })()`);
let url = '';
for (let i = 0; i < 40; i++) {
  await sleep(400);
  url = await ev(s2, 'location.href', 3000);
  if (url && /RelatoriosPowerBI/i.test(url)) break;
}
await sleep(2000);
await dump(s2, 'LISTA POWER BI');

const clicou = await ev(s2, `(function(){
  var alvos=[].slice.call(document.querySelectorAll('a,li,button,div[onclick],span[onclick],td'));
  var alvo=alvos.find(function(el){return /Cadastr|Individu/i.test((el.innerText||''));});
  if(!alvo) return 'sem-alvo';
  alvo.click();
  return 'clicou:'+((alvo.innerText||'').replace(/\\s+/g,' ').slice(0,70));
})()`);
registrar('CLIQUE: ' + clicou);
await sleep(5000);

const lista2 = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
const bi = lista2.find(t => t.type === 'page' && /powerbi|ReportEmbedded/i.test(t.url || ''));
if (bi) {
  const s3 = await connect(bi.webSocketDebuggerUrl);
  await sleep(4000);
  await dump(s3, 'ABA DO POWER BI');
  s3.close();
} else {
  await dump(s2, 'MESMA ABA APÓS CLIQUE');
}
console.log('gravado', saida);
s.close(); s2.close(); nav.close(); child.kill();
process.exit(0);
