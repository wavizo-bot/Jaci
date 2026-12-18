# Jaci

Programa local de cuidado no território para Windows. Reúne cadastros, agenda, visitas, grupos e listas em um só lugar, com os dados no computador da equipe.

**Versão 0.1.23 (beta) - 18/12/2026**

![Tela Hoje do Jaci](docs/assets/screenshots/01-hoje.webp)

## O que já funciona

- Nove áreas: Hoje, Agenda, Cadastros, Visitas, Grupos e listas, Avisos, Relatórios, Gestão e Configurações.
- Busca por nome, cadastro, CPF, CNS ou data de nascimento.
- Agenda semanal e diária, compromissos, visitas por endereço, conferência, paginação de 60 endereços e envio ao SISS/Arboviroses. No SissOnline o Jaci entra com o login guardado e abre a Ficha de Visita Domiciliar pelo menu, preenchendo as fichas em segundo plano com o andamento na barra lateral; nas Arboviroses o painel oficial abre preenchido no mesmo clique, sem limpar a seleção, e os dois envios podem rodar ao mesmo tempo.
- Consultas: agenda, atendimentos e produção do SISS; filtros por período e profissional; relatórios por profissional, mês, situação e território. Diagnósticos reconhecidos em CID-10, CIAP2, CIPESC e NANDA no catálogo, nos atendimentos, na ficha, nas consultas e nos relatórios.
- Grupos e listas com edição, ícone, locais, busca de participantes, marcação em lote pelo filtro de área/busca/prioridade e recorrência semanal, quinzenal ou mensal; presença, histórico e acompanhamento de quem está abaixo da média.
- Páginas completas de Gestantes, Bebês e Domiciliados, com expectativas, agenda confirmada e regras por profissional; impressão de expectativas dos próximos 30 dias e da agenda confirmada.
- Ficha de gestante com data teórica pela primeira consulta após a DUM, últimos atendimentos de médica/enfermeira e fases M, M/E e E. DPP e DUM aparecem na lista e na ficha mesmo quando a data já passou ou está fora da janela de semanas, e editar uma recalcula a outra.
- Visitas com os endereços da base local, agrupadas por casa (rua padronizada + número, sem separar por complemento), com busca por rua, número, complemento ou morador. Com a planilha da equipe importada, só entram ruas e endereços citados nela — área e microárea nunca vêm do SISS.
- WhatsApp com sessões persistentes, leitura periódica, respostas automáticas desligadas por padrão, campanhas, cotas e histórico. Cada conta tem uma apresentação enviada uma única vez por número antes do primeiro contato, minutos de adiantamento configuráveis e um relatório por WhatsApp com os enviados e quem não recebeu. O aviso de "Cadastro mudou" tem o filtro "Onde vale" (toda a unidade, área ou microárea), número de destino próprio e escolha entre uma mensagem com todos os eventos ou uma por evento; ele avisa apenas quando uma ficha que já existia teve um dado alterado — cadastro novo ou que saiu da base não entra.
- Relatórios automáticos na primeira carga: cadastros, agenda (−2 a +1 mês), atendimentos (3 meses anteriores) e dimensionamento; arquivos parciais são mesclados entre contas e rodadas, e o que faltar é retomado sozinho a cada 6 h. O cartão de relatórios baixados conta apenas o que tem fonte real guardada, e falhas de download não bloqueiam a conta nas próximas tentativas. O histórico padrão de Consultas é de 12 meses (valores já salvos são preservados).
- Carga inicial em paralelo: depois do login/agenda, cadastros, atendimentos e dimensionamento começam juntos numa única conta (a de maior acesso) e numa única sessão do SissOnline, sem repetir login. O host mantém uma janela de sessão viva e abre até 4 abas WebView2 conforme memória/núcleos e internet; atendimentos longos são divididos em faixas/períodos e mesclados em ordem. Se uma aba falhar, fechar por memória ou a sessão ficar inválida/ocupada, o lote cai automaticamente para a fila sequencial, e ações avulsas continuam serializadas.
- Abertura e identidade: o nome de quem entrou no SissOnline é lido no menu inicial e sugere/preenche o nome do usuário no onboarding, sem duplicar nomes entre planilha, SISS e conta logada. Quem está no arquivo de equipes (como Maycon Marques dos Reis Mello, Ipê/06) é reconhecido mesmo fora da lista ativa do SISS; quem não está nunca herda equipe ou microárea 06, e o matching exige nome completo ou primeiro nome único.
- Cadastros e CNS: o número do CNS nunca é gravado ou exibido como número de cadastro; quando falta o relatório "Cadastros Detalhados (DUPLICIDADES)" — o único com cadastro, equipe, microárea e telefones — o Jaci mostra "CNS ..." identificado e explica o que falta. A agenda do SISS é indexada por paciente, e a troca de cadastro na lista deixou de levar mais de dez segundos.
- Profissionais por equipe/área/conta: cada área mostra apenas os responsáveis da própria equipe, com regras salvas migradas e sem nomes fixos de outra área.
- Teste de acesso ao SissOnline em segundos: confere os relatórios de atendimento e a lista do Power BI (cadastro, duplicidades, procedimentos, tempo de admissão e admissões) sem baixar arquivo, em cerca de 20 s por conta.
- Dimensionamento WISN/WPSN com produção do SISS, PEC, Power BI, tempos, ausências, feriados manuais e capacidade.
- Configurações na ordem Perfil, Equipe, Comunicação, Integrações, Aparência, Períodos, Segurança, Dados e Registro.
- Registro técnico em Configurações → Registro: cada linha mostra quando, o nível (erro, aviso, informação), a área, o que o Jaci tentou fazer, o resultado, a duração e os detalhes técnicos — código e mensagem do erro, relatório e período, tamanho e extensão dos arquivos, cobertura e motivos de uma etapa ter sido pulada. Tem resumo das últimas 24 h, filtros por nível, área, período e busca, linhas expansíveis, cópia e arquivo .txt com as versões do ambiente, e limpeza com confirmação. Fica neste computador (até 800 linhas) e nunca grava nomes, endereços, CNS, CPF, telefone, senha nem conteúdo de arquivos.
- A versão aparece com três casas (0.1.23) na tela e no rodapé; o pacote MSIX usa a quarta casa (0.1.23.0).
- Contas do Google Drive por área (Minha agenda, Cadastros, Grupos, Avisos, Guias de exames e Gestão) em Configurações > Integrações: o login abre numa janela do próprio Jaci, a tela mostra só o e-mail e a data da última sincronização, e o acesso fica guardado apenas neste computador. Cada área guarda o próprio conteúdo no Drive, soma o que veio de outro computador sem duplicar e envia as edições em segundo plano; Grupos, Guias de exames e Avisos (programações, regras, acompanhamento suspenso e histórico) sincronizam sozinhos após o login; as marcações de acompanhamento suspenso viajam por ficha entre computadores.
- Interface com contraste conferido, avatares com iniciais, botões Voltar e Avançar no topo (o antigo item do menu de contexto) e pelo teclado (`Alt+←`/`Alt+→`), atalhos de navegação (`Alt+Home`, `Alt+1` a `Alt+9`, `Alt+0`, `Alt+M`, `F1`, `Ctrl+F`, `/`, `Esc`), foco preso e devolvido nos diálogos, abas com setas e versão dinâmica fiel ao pacote instalado.

## Requisitos

Windows 10 (1809+) ou Windows 11, 64 bits, com Microsoft Edge WebView2 Runtime. O programa funciona sem internet para consultar e organizar os dados locais.

## Instalar (beta)

O pacote vigente fica em `entregas/windows/Jaci_0.1.23.0_x64.msix`.

```powershell
Add-AppxPackage -Path ".\entregas\windows\Jaci_0.1.23.0_x64.msix"
```

Se o Windows recusar a assinatura de desenvolvimento, importe o certificado público em `LocalMachine\TrustedPeople` (requer administrador). A Microsoft Store reassina o pacote no envio.

## Dados reais e privacidade

A base real do SISS **não acompanha este repositório nem o MSIX**. Ela é gerada localmente por `tools/importar-base-real.js` e fica em `prototipo/js/data-people-large.js`, arquivo ignorado pelo Git. O build substitui a base real, a agenda real e a lista real de profissionais por stubs vazios antes de empacotar.

O programa não mantém servidor próprio e não envia dados automaticamente. Envios ao SissOnline, Arboviroses e WhatsApp só acontecem por ação da equipe. As capturas e a versão web pública usam apenas a base fictícia de demonstração.

Documentos legais:

- [Política de Privacidade](https://wavizo-bot.github.io/Jaci/politica-de-privacidade.html)
- [Termos de Serviço](https://wavizo-bot.github.io/Jaci/termos-de-servico.html)
- [Aviso Legal](https://wavizo-bot.github.io/Jaci/aviso-legal.html)

## Página pública e demonstração

- Landing: https://wavizo-bot.github.io/Jaci/
- Demonstração web (sem base real): https://wavizo-bot.github.io/Jaci/app/

O `docs/app/` é o build de produção gerado de `prototipo/` por `node tools/gerar-docs-app.js`; ele é versionado como artefato de publicação e nunca é editado à mão.

## Estrutura de pastas

- `prototipo/` — interface web única (fonte de verdade do app).
- `docs/` — landing, documentos legais e build web em `docs/app/`.
- `MSIX/` — host C# (WinForms + WebView2), ponte do SISS, staging e build.
- `entregas/windows/` — pacote vigente, versões anteriores e assets da loja.
- `tools/` — importação, geração e verificação.
- `territorio-publico/` — planilha pública de equipes e ruas.
- `manual.txt` — manual completo para retomada do projeto.
- `log.txt` — diário de trabalho local (não versionado).

## Como rodar em desenvolvimento

A interface é um app web estático em `prototipo/`. Para abrir sem instalar:

```powershell
npx --yes serve prototipo -l 8080
```

Abra a porta indicada pelo servidor no navegador. Também é possível abrir `prototipo/index.html` diretamente; a versão web não acessa o SISS nem a base real. A ponte com o Windows (SISS, impressão e WhatsApp) só existe no host C# dentro do MSIX.

## Como gerar

```powershell
node tools/gerar-docs-app.js
powershell -ExecutionPolicy Bypass -File MSIX/Build-MSIX.ps1
```

O build exige Windows SDK (makeappx/signtool), .NET Framework 4.8 e o certificado de teste instalado. Antes de publicar, confira o pacote por unpack: identidade, versão, ausência de dados reais e ausência de perfil WebView2.

## Identidade da loja

- Pacote: `wavizo.Jaci`
- Publisher: `CN=57BB464E-553F-45B6-A4ED-B253157408EB`
- Publisher display name: `wavizo`
- PFN: `wavizo.Jaci_c5p81jb0en0bm`
- Store ID: `9NK5G8V67PHV`

## O que o Jaci não é

Não é sistema oficial, prontuário, dispositivo médico nem substitui a análise de um profissional habilitado. É uma ferramenta independente de apoio à decisão e à organização do cuidado.

## Contato

mmr05@hotmail.com — 11978831938

## In English

Jaci is a local-first Windows app for community health teams. It brings patient registries, scheduling, home visits, care groups, reports and follow-up lists for pregnant women, infants and homebound people into one place. Real patient data stays on the team computer and is never included in this repository or in the MSIX package. The public web build uses fictional demo data only. Jaci is an independent decision-support tool, not an official health record or medical device.
