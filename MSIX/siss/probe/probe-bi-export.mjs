import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Testa a exportação pela API do Power BI embutido:
   lista os visuais das três páginas e tenta exportData no maior tabela.
   Usa uma janela longa no harness só para manter o navegador vivo. */

const port = 9339;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\bi-export.txt';
const csv = process.env.TEMP + '\\opencode\\bi-export.csv';
fs.writeFileSync(saida, '', 'utf8');

const child = spawn(harness, [
  process.env.SISS_CARD, process.env.SISS_PASSWORD, process.env.SISS_CHALLENGE,
  '01/01/2025', '28/12/2026', process.env.TEMP + '\\opencode\\sessao-export.json'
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
    send: (method, params, ms = 15000) => Promise.race([
      new Promise(res => {
        const myId = ++id; pending.set(myId, res);
        ws.send(JSON.stringify({ id: myId, method, params }));
      }),
      sleep(ms).then(() => null)
    ]),
    close: () => ws.close()
  };
}
async function ev(s, expression, ms = 20000) {
  const r = await s.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, ms);
  if (r && r.result && r.result.exceptionDetails) {
    return 'EXC: ' + JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || r.result.exceptionDetails.text || '');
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
reg('logado ' + new Date().toISOString());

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
const clicou = await ev(s2, `(function(){
  var trs=[].slice.call(document.querySelectorAll('tr'));
  var alvo=trs.find(function(tr){return /CADASTRO INDIVIDUAL/i.test(tr.innerText||'');});
  if(!alvo) return 'sem-linha';
  (alvo.querySelector('td')||alvo).click();
  return 'ok';
})()`);
reg('clique: ' + clicou);
await sleep(5000);

const lista = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
const bi = lista.find(t => t.type === 'page' && /ReportEmbedded/i.test(t.url || ''));
if (!bi) { reg('sem aba BI'); }
else {
  const s3 = await connect(bi.webSocketDebuggerUrl);
  await sleep(5000);
  const alvos = ['CADASTRO - ANÁLISE DETALHADA', 'INFORMAÇÕES QUESTIONÁRIO AUTO REFERIDO', 'USUÁRIO SAÚDE -  ANÁLISE DETALHADA'];
  for (const nome of alvos) {
    const info = await ev(s3, `(async function(){
      try {
        var rep = window.powerbi && window.powerbi.embeds && window.powerbi.embeds[0];
        if (!rep) return 'sem-embed';
        var pages = await rep.getPages();
        var p = pages.find(function(x){return (x.displayName||'').toUpperCase().indexOf(${JSON.stringify(nome.toUpperCase().slice(0, 18))}) >= 0;});
        if (!p) return 'sem-pagina';
        await p.setActive();
        await new Promise(function(r){setTimeout(r,1200);});
        var vis = await p.getVisuals();
        var out = [];
        for (var i=0;i<vis.length;i++){
          var v = vis[i];
          var lay = {};
          try { lay = v.layout || {}; } catch(e) {}
          out.push({t:(v.title||'').slice(0,60), type:v.type, x:lay.x, y:lay.y, w:lay.width, h:lay.height, exp:(typeof v.exportData)});
        }
        return JSON.stringify({pagina:p.displayName, visuais:out});
      } catch (err) { return 'ERRO: '+String(err && err.message || err); }
    })()`, 60000);
    reg('===== ' + nome + ' =====\n' + info);

    if (nome.indexOf('CADASTRO - AN') >= 0) {
      const exp = await ev(s3, `(async function(){
        try {
          var rep = window.powerbi.embeds[0];
          var pages = await rep.getPages();
          var p = pages.find(function(x){return (x.displayName||'').toUpperCase().indexOf('CADASTRO - AN')>=0;});
          if (!p) return 'sem-pagina';
          await p.setActive();
          await new Promise(function(r){setTimeout(r,800);});
          var vis = await p.getVisuals();
          var candidatos = vis.filter(function(v){return /table|pivot/i.test(v.type||'');});
          if (!candidatos.length) candidatos = vis.slice().sort(function(a,b){return ((b.layout||{}).width* (b.layout||{}).height) - ((a.layout||{}).width*(a.layout||{}).height);}).slice(0,2);
          var v = candidatos[0];
          var res = await v.exportData(1);
          return JSON.stringify({titulo:v.title, tipo:v.type, dados:(res&&res.data)?res.data.length:0, inicio:(res&&res.data)?res.data.slice(0,240):'', erro:(res&&res.error)||''});
        } catch (err) { return 'ERRO: '+String(err && err.message || err); }
      })()`, 120000);
      reg('===== TENTATIVA DE EXPORT =====\n' + exp);
      try {
        const obj = JSON.parse(exp);
        if (obj && obj.dados) {
          /* O conteúdo completo não veio; o tamanho já prova o caminho. */
          fs.writeFileSync(csv, String(obj.inicio || ''), 'utf8');
        }
      } catch { /* veio erro em texto */ }
    }
  }
  s3.close();
}
console.log('gravado', saida);
s.close(); s2.close(); nav.close(); child.kill();
process.exit(0);
