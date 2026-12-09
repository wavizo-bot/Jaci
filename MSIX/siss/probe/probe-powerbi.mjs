import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Depois do login real, abre a página do Power BI embutido numa aba nova
   do MESMO navegador e registra: URL, iframes e começo do texto.
   Serve só para saber o que a automação precisa alcançar. */

const port = 9334;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const alvo = 'https://pec.jundiai.sp.gov.br/PowerBI/ReportEmbedded.html';
const saida = process.env.TEMP + '\\opencode\\powerbi.txt';

const child = spawn(harness, [
  process.env.SISS_CARD,
  process.env.SISS_PASSWORD,
  process.env.SISS_CHALLENGE,
  '29/10/2026',
  '28/12/2026',
  process.env.TEMP + '\\opencode\\sessao-bi.json'
], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write('[harness] ' + d));
child.stderr.on('data', d => process.stderr.write('[harness!] ' + d));

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function json(url) {
  const res = await fetch(url);
  return res.json();
}
async function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  return {
    send: (method, params) => new Promise(res => {
      const myId = ++id;
      pending.set(myId, res);
      ws.send(JSON.stringify({ id: myId, method, params }));
    }),
    close: () => ws.close()
  };
}

let pagina = null;
const limite = Date.now() + 90000;
while (Date.now() < limite && !pagina) {
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  pagina = list.find(t => t.type === 'page' && /pec\.jundiai/.test(t.url || ''));
  if (!pagina) await sleep(900);
}
if (!pagina) {
  console.error('sem página do PEC');
  child.kill();
  process.exit(1);
}

const sessao = await connect(pagina.webSocketDebuggerUrl);
let logado = false;
while (Date.now() < limite) {
  const info = await sessao.send('Runtime.evaluate', {
    expression: 'location.href', returnByValue: true
  }).catch(() => null);
  const href = info && info.result && info.result.result && info.result.result.value;
  if (href && /\/start|\/Relatorios/.test(href)) { logado = true; break; }
  await sleep(800);
}
if (!logado) {
  console.error('não chegou ao /start');
  child.kill();
  process.exit(1);
}
console.log('logado; abrindo o Power BI embutido');

const versao = await json(`http://127.0.0.1:${port}/json/version`);
const navegador = await connect(versao.webSocketDebuggerUrl);
const criado = await navegador.send('Target.createTarget', { url: alvo });
console.log('target:', JSON.stringify(criado.result));

let bi = null;
for (let i = 0; i < 40 && !bi; i++) {
  await sleep(700);
  const list = await json(`http://127.0.0.1:${port}/json/list`).catch(() => []);
  bi = list.find(t => t.type === 'page' && /PowerBI|ReportEmbedded|powerbi/i.test(t.url || ''));
}
if (!bi) {
  console.error('a aba do BI não apareceu');
  navegador.close(); sessao.close(); child.kill();
  process.exit(1);
}
await sleep(9000);
const aba = await connect(bi.webSocketDebuggerUrl);
const r = await aba.send('Runtime.evaluate', {
  expression: `JSON.stringify({
    url: location.href,
    title: document.title,
    iframes: [].slice.call(document.querySelectorAll('iframe')).map(function(f){return {src:f.src,id:f.id,cls:f.className};}),
    text: ((document.body&&document.body.innerText)||'').slice(0,1200)
  })`,
  returnByValue: true
});
const conteudo = r && r.result && r.result.result ? r.result.result.value : '';
let frames = '';
try {
  const ft = await aba.send('Page.getFrameTree');
  frames = JSON.stringify(ft.result);
} catch { /* opcional */ }
fs.writeFileSync(saida, conteudo + '\n\n===== FRAMES =====\n' + frames, 'utf8');
console.log('gravado', saida);
aba.close(); navegador.close(); sessao.close(); child.kill();
