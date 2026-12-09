import { spawn } from 'node:child_process';
import fs from 'node:fs';

/* Sonda do /Relatorios com sessão viva.
   Sobe o harness (login real), espera o login e lê a lista de relatórios
   pelo CDP do WebView2. Não grava credenciais: vêm do ambiente. */

const port = 9333;
const harness = 'C:\\APPS\\Jaci\\MSIX\\siss\\harness\\bin\\Release\\net48\\JaciSissHarness.exe';
const saida = process.env.TEMP + '\\opencode\\sessao-probe.json';

const child = spawn(harness, [
  process.env.SISS_CARD,
  process.env.SISS_PASSWORD,
  process.env.SISS_CHALLENGE,
  '29/10/2026',
  '28/12/2026',
  saida
], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write('[harness] ' + d));
child.stderr.on('data', d => process.stderr.write('[harness!] ' + d));

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function targets() {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`);
    return await res.json();
  } catch { return []; }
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
  const send = (method, params) => new Promise(res => {
    const myId = ++id;
    pending.set(myId, res);
    ws.send(JSON.stringify({ id: myId, method, params }));
  });
  return { ws, send };
}

async function evaluate(send, expression) {
  const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout: 20000 });
  if (out.result && out.result.exceptionDetails) return null;
  return out.result && out.result.result ? out.result.result.value : null;
}

let page = null;
const limite = Date.now() + 90000;
while (Date.now() < limite && !page) {
  const list = await targets();
  page = list.find(t => t.type === 'page' && /pec\.jundiai/.test(t.url || ''));
  if (!page) await sleep(1000);
}
if (!page) {
  console.error('O WebView2 da captura não apareceu no CDP.');
  child.kill();
  process.exit(1);
}
console.log('alvo:', page.url);

const { ws, send } = await connect(page.webSocketDebuggerUrl);
let visto = '';
let texto = '';
while (Date.now() < limite) {
  const info = await evaluate(send, `({url: location.href, t: (document.body&&document.body.innerText)||''})`);
  if (!info) { await sleep(500); continue; }
  if (info.url !== visto) { console.log('url:', info.url); visto = info.url; }
  if (/\/Relatorios/i.test(info.url) && /AG0005/.test(info.t)) {
    texto = info.t;
    break;
  }
  if (/\/Relatorios/i.test(info.url) && info.t.length > 200) {
    /* A lista pode ainda não ter o AG0005; guarda a maior versão. */
    if (info.t.length > texto.length) texto = info.t;
  }
  await sleep(700);
}
/* A lista tem 33 relatórios em 4 páginas. Em vez de paginar, usa o campo
   de pesquisa do próprio grid e lê o resultado. */
let filtro = '';
if (texto) {
  try {
    await evaluate(send, `(function(){
      var i=document.querySelector('.dataTables_filter input')||document.querySelector('input[type=search]');
      if(!i) return 'sem-campo';
      i.value='CADASTRO';
      i.dispatchEvent(new Event('input',{bubbles:true}));
      i.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'o'}));
      return 'ok';
    })()`);
    await sleep(2000);
    filtro = await evaluate(send, `(document.body&&document.body.innerText)||''`) || '';
  } catch { /* segue com a lista completa */ }
}
ws.close();
child.kill();

if (!texto) {
  console.error('Não consegui ler a lista de relatórios.');
  process.exit(1);
}
const out = process.env.TEMP + '\\opencode\\relatorios.txt';
fs.writeFileSync(out, texto + '\n\n===== FILTRO: CADASTRO =====\n' + filtro, 'utf8');
console.log('gravado', out, texto.length, '+', filtro.length, 'caracteres');
