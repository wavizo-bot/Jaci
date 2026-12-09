# Agenda do SISS — quem realmente tem agendamento

O Jaci não usa a lista de nomes do filtro do PEC como se fosse agenda. Um nome
pode estar no filtro porque já trabalhou na unidade, mas não ter nenhum
atendimento marcado. A Agenda do Jaci só mostra profissional com **pelo menos um
agendamento com paciente**.

## Duas janelas, dois usos

| Uso | Janela | Quem entra |
| --- | --- | --- |
| Agenda do dia a dia | 30 dias antes a 30 dias depois de hoje | Quem está trabalhando agora. Férias curtas não excluem; quem nunca teve agenda ou saiu há meses fica de fora. |
| Histórico | 730 dias antes a 60 dias depois | Todos que realizaram ou agendaram alguma consulta, mesmo por um dia, para ligar consulta, falta e cancelamento ao cadastro do paciente. |

Regra de leitura do relatório: uma linha **com paciente** é agendamento. Linha
`NÃO REALIZADO` **sem paciente** é horário vago e não conta para ninguém.

## Atualizar a lista (recomendado: dentro do Jaci)

1. No SissOnline, abra **AGENDA — RELATÓRIO DE AGENDAMENTOS**.
2. Em **Serviço Prestado** e **Especialidade**, selecione **(Select All)**.
3. Em **Profissional**, selecione **TODOS**.
4. Período: de 30 dias antes até 30 dias depois da data do computador.
5. Exporte em CSV.
6. No Jaci, abra **Agenda → Buscar** (ou `SissOnline — buscar agenda`).
7. Em **Descobrir quem tem agenda**, cole o CSV e clique em
   **Descobrir quem tem agenda**.

O Jaci grava só nomes de profissionais, especialidade e contagem de
agendamentos no armazenamento local do computador. O resultado já aparece na
Agenda e continua disponível offline.

## Atualizar a lista por linha de comando

Útil para gerar o arquivo local que acompanha a instalação:

```
node tools/gerar-profissionais-agenda.js <agenda.csv> --date AAAA-MM-DD
```

Saída: `prototipo/js/data-agenda-profissionais.js`.
Esse arquivo é local e não entra no Git, no `docs/app` nem no MSIX. O pacote
instalado recebe uma versão vazia e refaz a descoberta no computador da equipe.

## Atualizar o calendário (prévia local das consultas)

O mesmo CSV alimenta o calendário da Agenda, com data, hora e situação de
cada consulta:

```
node tools/gerar-preview-agenda.js <agenda.csv>
```

Saída: `prototipo/js/data-agenda-siss.js` (todos os profissionais e todo o
período do relatório). Também é local e não entra no Git, no `docs/app` nem no
MSIX. A prévia e o que foi importado pelo Jaci são somados, não substituídos:
uma importação parcial não esconde os compromissos que já estavam no
computador.

## O que nunca é gravado

- nome, CNS ou CPF de paciente;
- texto bruto do relatório;
- senha ou desafio do SissOnline.

Somente nome do profissional (dado público do PEC), especialidade, contagens,
primeira e última data com agendamento na janela.

## Ponte nativa com o SissOnline (login automático)

O Jaci instalado expõe o objeto `jaciSiss` para a página. Ele chama a DLL
`JaciSiss.dll`, compilada a partir da MESMA fonte já validada no Acompanhamento
de Consultas (`SissCapture.cs` + `SissCsv.cs`, alvo net48):

```
MSIX/siss/JaciSiss.csproj     -> JaciSiss.dll
MSIX/siss/Host.cs            -> JaciSissBridge.CaptureParts
MSIX/src/Launcher.cs         -> JaciSissHost (objeto jaciSiss)
```

A página usa `sissNativeCapture()` em `prototipo/js/siss-bridge.js`:

1. `Start(usuário, senha, desafio, início, fim)` abre o WebView2 oculto,
   faz o login por cartão e lê o relatório de agendamentos do PEC;
2. `CaptureState()` / `CaptureInfo()` acompanham o andamento;
3. `CaptureText(offset, tamanho)` devolve o texto em partes (não estoura a
   mensagem do host);
4. o texto é convertido em compromissos e ligado ao cadastro pelo número do
   prontuário; CNS, CPF e nome ficam como reserva.

Teste real em 28/11/2026 (janela de 30 dias antes a 30 depois): 9.843
agendamentos, 21 profissionais no relatório, 3.425 pacientes, 879 KB de texto,
36 segundos. O parser gerou 3.425 compromissos em 27 ms e ligou 3.313 (97%) a
cadastros da base local. A senha e o desafio não são gravados.

## Verificação diária

Na primeira abertura do dia, `sissDailyCheck()` compara a agenda carregada com
a lista de profissionais conhecidos:

- **novo**: tem consulta agendada/realizada na janela e não estava na lista;
- **sem consultas**: não tem consulta agendada/realizada há mais de 45 dias;
- **só faltas/cancelamentos**: só aparece com falta ou cancelamento recente.

Falta e cancelamento não contam como agenda ativa. A lista conhecida e a última
data vista ficam em `state.settings` (fora do Git e do MSIX). O resultado
aparece como nota compacta na Agenda e é recalculado a cada busca no Siss.
