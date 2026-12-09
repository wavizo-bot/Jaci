import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Abre a ficha de cadastro individual no Power BI embutido e verifica se a
   página-mãe expõe o SDK (powerbi/report). Se expuser, a exportação pode
   ser feita por API em vez de cliques no menu. */

const port = 9338;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\bi-api.txt';
fs.writeFileSync(saida, '', 'utf8');

const child = spawn(harness, [
  process.env.SISS_CARD, process.env.SISS_PASSWORD, process.env.SISS_CHALLENGE,
  '29/10/2026', '28/12/2026', process.env.TEMP + '\\opencode\\sessao-api.json'
], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write('[harness] ' + d.slice(0, 100)));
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
function reg(t) { fs.appendFileSync(saida, t + '\n\n', 'utf8'); }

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
if (!logado) { console.error('sem login'); child.kill(); process.exit(1); }

const versao = await json(`http://127.0.0.1:${port}/json/version`);
const nav = await connect(versao.webSocketDebuggerUrl);
const criado = await nav.send('Target.createTarget', { url: 'https://pec.jundiai.sp.gov.br/start' });
const targetId = criado && criado.result ? criado.result.targetId : '';
let nova = null;
for (let i = 0; i < 30 && !nova; i++) {
  await sleep(500);
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  nova = list.find(t => t.id === targetId) || list.find(t => t.type === 'page' && /\/start/.test(t.url || ''));
}
if (!nova) { console.error('sem aba'); child.kill(); process.exit(1); }
const s2 = await connect(nova.webSocketDebuggerUrl);
for (let i = 0; i < 20; i++) {
  const href = await ev(s2, 'location.href', 3000);
  if (href && /\/start/.test(href)) break;
  await sleep(500);
}
await ev(s2, `(function(){ try { MenuController.CallSubmit('PowerBI/RelatoriosPowerBI?10113'); return 'ok'; } catch(e) { return String(e); } })()`);
for (let i = 0; i < 40; i++) {
  await sleep(400);
  const href = await ev(s2, 'location.href', 3000);
  if (href && /RelatoriosPowerBI/i.test(href)) break;
}
await sleep(1500);

const clicou = await ev(s2, `(function(){
  var trs=[].slice.call(document.querySelectorAll('tr'));
  var alvo=trs.find(function(tr){return /CADASTRO INDIVIDUAL/i.test(tr.innerText||'');});
  if(!alvo) return 'sem-linha';
  var alvoClick=alvo.querySelector('td')||alvo;
  alvoClick.click();
  return 'clicou:'+((alvo.innerText||'').replace(/\\s+/g,' ').slice(0,80));
})()`);
reg('CLIQUE: ' + clicou);
await sleep(5000);

const lista = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
const bi = lista.find(t => t.type === 'page' && /ReportEmbedded/i.test(t.url || ''));
if (!bi) { reg('sem aba do BI'); }
else {
  const s3 = await connect(bi.webSocketDebuggerUrl);
  await sleep(5000);
  const info = await ev(s3, `JSON.stringify({
    url: location.href,
    iframes: [].slice.call(document.querySelectorAll('iframe')).map(function(f){return f.src.slice(0,220);}),
    powerbi: typeof window.powerbi,
    powerbiKeys: window.powerbi ? Object.keys(window.powerbi) : [],
    embeds: window.powerbi && window.powerbi.embeds ? window.powerbi.embeds.length : null,
    candidatos: Object.keys(window).filter(function(k){return /report|embed|power|visual/i.test(k);}).slice(0,40),
    scripts: [].slice.call(document.querySelectorAll('script[src]')).map(function(s){return s.src;}).filter(function(s){return /powerbi|report/i.test(s);})
  }, null, 1)`);
  reg('===== SDK =====\n' + info);

  const paginas = await ev(s3, `(async function(){
    try {
      var e = window.powerbi && window.powerbi.embeds && window.powerbi.embeds[0];
      if (!e) return 'sem-embed';
      var pages = await e.getPages();
      var out = [];
      for (var i=0;i<pages.length;i++){
        var vis = await pages[i].getVisuals();
        out.push({name: pages[i].name, displayName: pages[i].displayName, visuals: vis.length});
      }
      return JSON.stringify(out);
    } catch (err) { return 'ERRO: '+String(err && err.message || err); }
  })()`, 25000);
  reg('===== PÁGINAS =====\n' + paginas);
  s3.close();
}
console.log('gravado', saida);
s.close(); s2.close(); nav.close(); child.kill();
process.exit(0);
