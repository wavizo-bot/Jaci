import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Olha as páginas de ANÁLISE DETALHADA e tenta exportar a tabela de
   pessoas. Devolve cabeçalho, quantidade de linhas e tamanho. */

const port = 9340;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\bi-detail.txt';
fs.writeFileSync(saida, '', 'utf8');

const child = spawn(harness, [
  process.env.SISS_CARD, process.env.SISS_PASSWORD, process.env.SISS_CHALLENGE,
  '01/01/2025', '28/12/2026', process.env.TEMP + '\\opencode\\sessao-detail.json'
], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write('[harness] ' + d.slice(0, 80)));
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
    send: (method, params, ms = 20000) => Promise.race([
      new Promise(res => {
        const myId = ++id; pending.set(myId, res);
        ws.send(JSON.stringify({ id: myId, method, params }));
      }),
      sleep(ms).then(() => null)
    ]),
    close: () => ws.close()
  };
}
async function ev(s, expression, ms = 30000) {
  const r = await s.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, ms);
  if (r && r.result && r.result.exceptionDetails) {
    return 'EXC: ' + String(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || r.result.exceptionDetails.text || '');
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
await sleep(1200);
await ev(s2, `(function(){
  var trs=[].slice.call(document.querySelectorAll('tr'));
  var alvo=trs.find(function(tr){return /CADASTRO INDIVIDUAL/i.test(tr.innerText||'');});
  if (alvo) (alvo.querySelector('td')||alvo).click();
  return 'ok';
})()`);
await sleep(5000);

const lista = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
const bi = lista.find(t => t.type === 'page' && /ReportEmbedded/i.test(t.url || ''));
if (!bi) { reg('sem aba BI'); }
else {
  const s3 = await connect(bi.webSocketDebuggerUrl);
  await sleep(6000);
  for (const alvo of ['CADASTRO - ANÁLISE DETALHADA', 'USUÁRIO SAÚDE -  ANÁLISE DETALHADA']) {
    const r = await ev(s3, `(async function(){
      try {
        var rep = window.powerbi.embeds[0];
        var pages = await rep.getPages();
        var p = pages.find(function(x){return (x.displayName||'').toUpperCase().indexOf(${JSON.stringify(alvo.toUpperCase())})>=0;});
        if (!p) return 'sem-pagina: '+pages.map(function(x){return x.displayName;}).join(' | ');
        await p.setActive();
        await new Promise(function(r){setTimeout(r,1500);});
        var vis = await p.getVisuals();
        var tabelas = [];
        for (var i=0;i<vis.length;i++){
          var v = vis[i];
          if (!/tableEx|pivotTable/i.test(v.type||'')) continue;
          var item = {titulo:v.title, tipo:v.type};
          try {
            var res = await v.exportData(1);
            item.chars = res && res.data ? res.data.length : 0;
            item.linhas = res && res.data ? res.data.split(/\\r?\\n/).length - 2 : 0;
            item.cabecalho = res && res.data ? res.data.split(/\\r?\\n/)[0].slice(0,500) : '';
            item.inicio = res && res.data ? res.data.split(/\\r?\\n/).slice(1,3).join(' || ').slice(0,500) : '';
            item.erro = (res && res.error) || '';
          } catch (err) { item.erro = String(err && err.message || err); }
          tabelas.push(item);
        }
        return JSON.stringify({pagina:p.displayName, tabelas:tabelas}, null, 1);
      } catch (err) { return 'ERRO: '+String(err && err.message || err); }
    })()`, 180000);
    reg('===== ' + alvo + ' =====\n' + r);
  }
  s3.close();
}
console.log('gravado', saida);
s.close(); s2.close(); nav.close(); child.kill();
process.exit(0);
