import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Descobre COMO a linha "CADASTRO INDIVIDUAL" abre o Power BI:
   captura o window.open, o outerHTML da linha e a URL final.
   Não exporta dados nem grava credenciais. */

const port = 9342;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\bi-clique.txt';
fs.writeFileSync(saida, '', 'utf8');

const child = spawn(harness, [
  process.env.SISS_CARD, process.env.SISS_PASSWORD, process.env.SISS_CHALLENGE,
  '29/10/2026', '28/12/2026', process.env.TEMP + '\\opencode\\sessao-clique.json'
], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write('[harness] ' + d.slice(0, 60)));
child.stderr.on('data', d => process.stderr.write('[harness!] ' + d));

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function json(url) { const r = await fetch(url); return r.json(); }
async function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const eventos = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method) eventos.push(m);
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  return {
    send: (method, params, ms = 20000) => Promise.race([
      new Promise(res => {
        const myId = ++id; pending.set(myId, res);
        ws.send(JSON.stringify({ id: myId, method, params }));
      }),
      sleep(ms).then(() => null)
    ]),
    eventos,
    close: () => ws.close()
  };
}
async function ev(s, expression, ms = 20000) {
  const r = await s.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, ms);
  if (r && r.result && r.result.exceptionDetails) {
    return 'EXC: ' + String(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || '');
  }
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

/* Monitora criação/alteração de alvos no navegador inteiro. */
const versao = await json(`http://127.0.0.1:${port}/json/version`);
const nav = await connect(versao.webSocketDebuggerUrl);
await nav.send('Target.setDiscoverTargets', { discover: true });
await nav.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });

const criado = await nav.send('Target.createTarget', { url: 'https://pec.jundiai.sp.gov.br/start' });
const targetId = criado && criado.result ? criado.result.targetId : '';
let nova = null;
for (let i = 0; i < 30 && !nova; i++) {
  await sleep(500);
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  nova = list.find(t => t.id === targetId);
}
if (!nova) { console.error('sem aba nova'); child.kill(); process.exit(1); }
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

const linha = await ev(s2, `(function(){
  var trs=[].slice.call(document.querySelectorAll('tr'));
  var tr=trs.find(function(x){return /CADASTRO INDIVIDUAL/i.test(x.innerText||'');});
  if(!tr) return {erro:'sem-linha', total:trs.length};
  var html='';
  [].slice.call(tr.cells||[]).forEach(function(td,i){ html += 'CELL'+i+': '+td.outerHTML.slice(0,400)+'\\n'; });
  return {
    html: html,
    onclick: tr.getAttribute('onclick')||'',
    links: [].slice.call(tr.querySelectorAll('a')).map(function(a){return {href:a.getAttribute('href')||'', onclick:a.getAttribute('onclick')||'', id:a.id||''};})
  };
})()`);
reg('===== LINHA =====\n' + JSON.stringify(linha, null, 1));

/* Intercepta window.open para ver a URL real do popup. */
await ev(s2, `(function(){
  window.__jaciOpen=[];
  if(!window.__jaciOpenHook){
    window.__jaciOpenHook=true;
    var original=window.open;
    window.open=function(u,n,f){
      try{ window.__jaciOpen.push({u:String(u||''), n:String(n||''), f:String(f||'')}); }catch(e){}
      return original.apply(window, arguments);
    };
  }
  return 'hook';
})()`);

await ev(s2, `(function(){
  var trs=[].slice.call(document.querySelectorAll('tr'));
  var tr=trs.find(function(x){return /CADASTRO INDIVIDUAL/i.test(x.innerText||'');});
  if(!tr) return 'sem-linha';
  var alvo=tr.querySelector('a')||tr.cells[0]||tr;
  alvo.click();
  return 'clicou:'+alvo.tagName;
})()`);
await sleep(8000);

reg('===== WINDOW.OPEN =====\n' + JSON.stringify(await ev(s2, 'window.__jaciOpen') || [], null, 1));
reg('===== EVENTOS DE ALVO =====\n' + JSON.stringify(nav.eventos.filter(e => /Target\.(targetCreated|targetInfoChanged|targetDestroyed)/.test(e.method)).map(e => ({m: e.method, url: e.params && e.params.targetInfo ? e.params.targetInfo.url : '', type: e.params && e.params.targetInfo ? e.params.targetInfo.type : ''})), null, 1));
reg('===== URL FINAL DA ABA =====\n' + String(await ev(s2, 'location.href')));

const listafinal = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
reg('===== TARGETS =====\n' + JSON.stringify(listafinal.map(t => ({type: t.type, url: String(t.url).slice(0, 200)})), null, 1));

console.log('gravado', saida);
s.close(); s2.close(); nav.close(); child.kill();
process.exit(0);
