# Cadastros pelo Power BI do SissOnline

Como o Jaci obtém os quatro arquivos de cadastro no SissOnline. Verificado em
28/11/2026 com sessões reais da CLINICA DA FAMILIA II ALMERINDA CHAVES VARJAO.

## Os quatro arquivos da base

| Arquivo | De onde sai | Linhas (28/11/2026) |
|---|---|---|
| Cadastro – Análise Detalhada | Power BI → `SAÚDE DA FAMÍLIA - FICHA DE CADASTRO INDIVIDUAL`, página `CADASTRO - ANÁLISE DETALHADA` | 14.773 |
| Questionário Auto Referido | mesmo relatório, página `INFORMAÇÕES QUESTIONÁRIO AUTO REFERIDO` | 14.772 |
| Usuário Saúde – Análise Detalhada | mesmo relatório, página `USUÁRIO SAÚDE - ANÁLISE DETALHADA` | 14.772 |
| Cadastros Detalhados | **outro relatório**: `CADASTROS DE USUÁRIOS DA SAÚDE`, página `CADASTROS DETALHADOS` | 15.525 |

O quarto arquivo não está no mesmo relatório: ele traz equipe, microárea,
cartão, telefones e `CADASTRO COMPLETO`, e é obrigatório — o importador exige
Cadastro **e** Cadastros Detalhados (`sissBuildBase`). A página
`INFORMAÇÕES SOCIODEMOGRAFICAS` não faz parte dos quatro.

### O filtro da unidade no relatório de cidadão

O visual `Cadastros Detalhados` (tabela `consulta_primaria_amb`) abre **sem
filtro** quando o relatório é embutido pela API: o `exportData(0)` devolve
30.000 linhas da cidade inteira, com `UNIDADE` vazia, e o Power BI corta a
exportação nesse limite. O arquivo real é o da unidade escolhida em
`/unidades`.

A captura lê o nome da unidade naquela tela (`<strong>` dentro de
`#lttEstabelecimentos`) e, antes de exportar, aplica:

```js
await report.setFilters([{
  $schema: 'http://powerbi.com/product/schema#basic',
  target: { table: 'consulta_primaria_amb', column: 'estabelecimento_nome' },
  filterType: 1, operator: 'In', values: ['CLINICA DA FAMILIA II ALMERINDA CHAVES VARJAO']
}]);
```

Também ajusta o filtro de mesmo nome no próprio visual (`visual.setFilters`),
porque os 30 filtros do painel voltam com `values: []`. Com o filtro aplicado a
exportação cai para ~15,5 mil linhas / ~5,9 milhões de caracteres, igual ao
arquivo que o usuário baixa à mão.

## A lista de relatórios depende do login

Isso é o ponto mais importante para a automação:

| Login | Relatórios | O que o Jaci tira dele |
|---|---|---|
| ACS (Maycon, 403239019) | 5 na grade | os três arquivos da Ficha de Cadastro Individual |
| Enfermeiro (461080381) | 44 na grade | os quatro arquivos: os três da Ficha **e** Cadastros Detalhados |

A grade `#gridRelatorios` **pagina de 10 em 10**. Procurar o nome só nas linhas
visíveis fazia o Jaci concluir que a Ficha de Cadastro Individual não existia no
login de enfermeiro — era só a segunda/terceira página. A captura agora, quando
não acha a linha, digita o nome na busca da grade (`#input-search`), espera a
filtragem e procura de novo. Com isso o login 461080381 baixa os quatro
arquivos numa sessão só (medido em 28/11/2026: 14.773 + 14.772 + 14.773 + 15.525
linhas).

Se ainda assim faltar relatório, o Jaci:

1. baixa primeiro com o "acesso de cadastros" (se houver) ou com o acesso da agenda;
2. se faltar relatório, tenta sozinho o outro acesso já guardado;
3. só então pede outro cartão, e baixa apenas o que faltou;
4. guarda esse segundo acesso em `localStorage["jaci-siss-cadastros-acesso"]` (opcional).

Login de teste usado para os quatro arquivos:

```
usuário 461080381
senha   123179
desafio tthMCCL$$Gwzp%8wt
```

`461080381` entra pelo vínculo **ENFERMEIRO** da Clínica da Família II Almerinda
Chaves Varjão (uma única linha em `/unidades`).

## Caminho na interface

1. **Login** (`/login`): cartão, senha e as 16 células do desafio. Alguns
   perfis passam por `/unidades` antes do menu inicial.
2. **Menu inicial** (`/start`): pesquisar "BI" → **Relatórios Power BI**.
3. **Relatórios Power BI** (`/PowerBI/RelatoriosPowerBI`): a grade
   `#gridRelatorios` lista os relatórios permitidos.
4. **Relatório embutido** (`/PowerBI/ReportEmbedded.html`): página → menu do
   visual → **Exportar dados** → **.xlsx** → **Exportar**.

A grade pagina de 10 em 10 como a do `/Relatorios`, mas o seletor
**Exibir 10/25/50/100 registros** do próprio site mostra todos de uma vez. O
Jaci usa isso para conferir acesso sem baixar nada: `alvo: "lista"` lê os
nomes das linhas e, se algum não vier na primeira leva, pesquisa o nome na
caixa da grade (`#gridRelatorios_filter input`).

Navegar direto para `/PowerBI/RelatoriosPowerBI` **não** popula a grade. O
caminho que funciona é `/start` e então
`MenuController.CallSubmit('PowerBI/RelatoriosPowerBI?10113')`.

## O que importa para automatizar

### O token do relatório vem da API da página

`RelatoriosPowerBI.js`:

```js
const objRequest = RelatoriosPowerBI.ObterRelatorio(ReportID);
if (objRequest.error == null && objRequest.value != null) {
  const resposta = objRequest.value;          // { Resultado, Mensagem, Object }
  localStorage.setItem("SissPowerBI", JSON.stringify(resposta.Object));
  window.open("ReportEmbedded.html");
}
```

O objeto devolvido por `ObterRelatorio` é o envelope `{ error, value }`; o
token está em `value.Object` (não em `.Object`, como parecia à primeira
vista). O Jaci chama direto essa função, grava o `localStorage` e navega; não
depende do `window.open` nem de popup.

### A exportação dispensa o menu e o .xlsx

```js
const rep = window.powerbi.embeds[0];
const pages = await rep.getPages();
const pagina = pages.find(p => p.displayName === "CADASTRO - ANÁLISE DETALHADA");
await pagina.setActive();
const tabela = (await pagina.getVisuals()).find(v => v.type === "tableEx");
const csv = (await tabela.exportData(0)).data;   // CSV com vírgula e cabeçalho
```

`exportData(0)` devolve CSV; `exportData(1)` falha com `ExportDataFailed`.
Medições reais por página: 5.674.943 / 5.487.061 / 4.527.461 / 3.420.489
caracteres. O relatório de cidadão, com o filtro da unidade aplicado, devolve
5.945.688 caracteres; sem o filtro, 7.780.324 (30.000 linhas, cortadas).

A página certa é escolhida pelo cabeçalho exportado: cada página declara as
colunas que a identificam (`ESTABELECIMENTO|LOGRADOURO`,
`USUÁRIO SAÚDE NOME|ÓBITO` etc.). Se a primeira tabela não tiver essas
colunas, a captura exporta a próxima.

### Duas armadilhas do WebView2 oculto

- **Timers estrangulados.** Numa janela fora da tela o Chromium estrangula
  `setTimeout`, e o `await` da exportação nunca avança. A janela da captura
  é criada com `--disable-background-timer-throttling`,
  `--disable-backgrounding-occluded-windows` e
  `--disable-renderer-backgrounding`.
- **Embed pronto ≠ relatório carregado.** `powerbi.embeds.length > 0` aparece
  antes de o modelo carregar. Esperar também por
  `document.querySelectorAll('visual-container').length` e uma pausa fixa.

`ExecuteScriptAsync` não espera Promise: o script dispara a exportação, grava
o progresso em `window.__jaciCad` e o C# sonda o estado, lendo o CSV em fatias
de 200.000 caracteres.

### O que o `/Relatorios` não tem

A Emissão de Relatórios (`/Relatorios?357`) lista 33 relatórios, nenhum de
cadastro: filtrar por "CADASTRO" devolve 0 registros.

## `.xlsx` sem conversão manual

`prototipo/js/siss-xlsx.js` lê o próprio formato: `.xlsx` é um ZIP com XML.
O ZIP é lido à mão; o DEFLATE usa `DecompressionStream('deflate-raw')`, que
já existe no WebView2. Trata `sharedStrings`, strings embutidas, células
`inlineStr` (as do Power BI), booleanos e datas (pelo estilo da célula).

Teste real com `1cf2a.xlsx` da base: 14.705 linhas, 20 colunas, datas em
dd/mm/aaaa e acentos preservados.

## Implementação no Jaci

- `MSIX/siss/CadastroCapture.cs` → `JaciCadastroBridge.Capture(cartao, senha,
  desafio, alvo)`. Usa a `SissJanela` e o login do Acompanhamento por reflexão
  (o `SissCapture.cs` dele não é alterado nem copiado).
- `MSIX/src/Launcher.cs` → `StartCadastros`, `CadastroState`, `CadastroInfo`,
  `CadastroChunk`.
- `prototipo/js/siss-bridge.js` → `sissNativeCadastros` e
  `sissNativeListaPowerBi` (só a lista, sem exportar).
- `prototipo/js/siss-download.js` → fluxo de download, segundo acesso e
  mensagens.
- `prototipo/js/import-siss.js` → importador que lê `.csv`, `.tsv`, `.txt` e
  agora `.xlsx`.

Teste isolado, sem recompilar o pacote:

```
cd MSIX\siss\cadprobe
dotnet build -c Release
bin\Release\net48\JaciCadProbe.exe <cartao> <senha> <desafio> <pasta-saida> [todos|cadastro|duplicidades]
```

Escreve `cadastro.csv`, `condicoes.csv`, `usuario.csv` e `duplicidades.csv`.
