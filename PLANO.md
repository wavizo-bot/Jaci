# Jaci — plano do programa único de cuidado

**Versão 1.6 • 25/11/2026**  
Documento de produto, arquitetura e experiência para unificar os programas locais de cuidado em um único aplicativo Windows, com o mesmo desenho disponível para PWA e Android.

**Mudança da 1.6:** grupos e listas passaram a ser **editáveis**, com ícone escolhido, locais cadastrados pela equipe, busca de participantes na base inteira e uma recorrência coerente (semanal, quinzenal ou mensal — sem “mensal toda terça”). Gestantes, bebês e domiciliados ganharam uma **página própria de acompanhamento**, com pessoas, expectativas automáticas, agenda confirmada, regras por profissional e PDF interno. A base de teste deixou de ser fictícia: os **16.000 cadastros reais** das pastas `C:\APPS\Banco de dados` e `Dados varios formatos` são unidos com a mesma lógica do Cadastro Clínico e do Acompanha Digital (CNS, CPF e nome + nascimento). O arquivo real é local, ignorado pelo Git e não entra no MSIX.

**Mudança da 1.5:** visitas passaram a ser registradas **por endereço e por dia** — inclusive dias passados — com busca por rua, marcação separada de realizada/não realizada, dia salvo localmente e envio posterior ao SISS e/ou às Arboviroses. Grupos deixaram de ser necessariamente coletivos: uma lista pode reunir pessoas com algo em comum sem encontro coletivo, e o cuidado individual continua no Caderno de Cuidado e no Visita em Dia. O perfil deixou de pedir telefone e e-mail pessoais; números de WhatsApp ficam em Contas e canais. A captura do SISS passou a documentar os **três arquivos obrigatórios** do Power BI e o filtro de óbitos = NÃO.

**Mudança da 1.4:** o programa passou a executar o preenchimento sozinho. A pessoa escolhe os endereços; o Jaci abre Arboviroses e SissOnline já logados, preenche os campos e espera a revisão e o salvamento humano. O `plano.json` deixa de ser etapa obrigatória e fica como contrato técnico de retaguarda.

---

## 1. Resumo da decisão

O Jaci nasce de uma constatação simples: hoje o trabalho está distribuído em vários programas bons, mas cada um guarda a mesma pessoa de um jeito, em um lugar diferente. O resultado é retrabalho, cadastro duplicado, agenda fragmentada e dificuldade de enxergar o cuidado inteiro.

A proposta é reunir tudo em **um programa, uma base local e uma ficha por pessoa**:

- **Windows local-first**, sem servidor de banco de dados e sem internet obrigatória.
- **Um número de cadastro por pessoa** — o “Cadastro”, também chamado de “Número Cidadão” ou “Cadastro Cidadão”.
- **Uma linha do tempo de cuidado** por pessoa, reunindo consultas, visitas, grupos, mensagens, faltas e pendências.
- **Uma agenda única**, com capacidade, travas, recorrências e exceções.
- **Uma central de comunicação**, com consentimento, modelos, janela de envio e memória de avisos; conversas de grupo são somente WhatsApp, enviadas pelo Avisador CF2A.
- **Um catálogo único de relatórios**, alimentado pelos mesmos registros.
- **Uma central de dados** para importar BI, SissOnline, planilhas e backups antigos sem duplicar pessoas, com um cofre local para as credenciais do SissOnline e das Arboviroses.
- **Uma primeira abertura com termos e escolha de leitura**, para que consentimento, tipografia e tamanho do texto fiquem claros antes do primeiro cadastro.

O nome **Jaci** é de trabalho e pode mudar. O que não muda é o desenho: o programa deve parecer um caderno de campo bem organizado, não um conjunto de sistemas colados.

### O que o usuário ganha

1. Abre o programa e sabe **o que fazer agora**, sem procurar em cinco abas.
2. Busca uma pessoa por nome, Cadastro, CPF, CNS ou data de nascimento e chega à ficha completa.
3. Agenda, visita, avisa e relata **sem digitar o mesmo dado duas vezes**.
4. Enxerga o que está atrasado, o que está sem vaga e o que precisa de decisão humana.
5. Trabalha offline no posto, na rua e em casa; a internet só entra quando ele manda.
6. Confia que os dados são dele, ficam no dispositivo e podem ser exportados e restaurados.

---

## 2. Princípios de produto

### 2.1 Local por padrão

Nenhum dado de paciente sai do computador sem uma ação explícita do usuário. Não há login obrigatório, telemetria, anúncio ou servidor próprio. A sincronização opcional com o Google Drive é backup, não dependência.

### 2.2 Uma pessoa, um cadastro

A pessoa é a unidade central. Tudo se liga a ela por um `pessoaId` estável. CPF, CNS e nome podem mudar ou faltar; o Cadastro é o identificador interno que nunca muda. Cadastros antigos viram **aliases** após uma unificação, preservando o histórico.

### 2.3 Registrar uma vez, usar em todos os lugares

O endereço digitado na ficha aparece na visita, na agenda, no aviso e no relatório. A classificação de visita alimenta a agenda e o relatório de produção. A consulta realizada alimenta o próximo marco do Caderno de Cuidado. Não existe “base da agenda” separada da “base do cadastro”.

### 2.4 A tela inicial é uma fila de ação

“Hoje” não é um painel decorativo. É a resposta para três perguntas: **o que é urgente, o que é meu e o que eu faço agora**. Cada cartão leva a uma ação concreta.

### 2.5 Nenhum beco sem saída

Todo estado vazio explica o próximo passo. Todo erro diz o que aconteceu e como corrigir. Toda ação destrutiva pede confirmação e, quando possível, pode ser desfeita.

### 2.6 Automação com testemunha

O programa pode preparar mensagens, planos e preenchimentos, mas **quem decide e confirma é a pessoa**. Envio de WhatsApp, gravação de visita e escrita no SissOnline são atos visíveis, com revisão e registro.

### 2.7 Vocabulário de gente

“Cadastro”, “visita”, “aviso”, “grupo”, “pendência”. Sem “entidade”, “payload”, “sync”. Datas em `dd/mm/aaaa`; horários com “h” (`09h30`), nunca com dois-pontos.

### 2.8 Bonito é parte de funcionar

A estética editorial — papel creme, verde profundo, terracota, serifada nos títulos — reduz a sensação de sistema burocrático e ajuda a ler o dia. A beleza não substitui a regra, mas organiza a atenção.

---

## 3. Mapa dos programas atuais

Esta é a regra de cobertura: **nenhuma função operacional existente pode desaparecer**. A coluna “destino” mostra onde ela vive no Jaci. Funções de estudo, jogo, diário pessoal e divulgação não entram no fluxo de cuidado; ficam fora para não misturar dados.

| Programa atual | O que faz hoje | Destino no Jaci | Funções que precisam sobreviver |
|---|---|---|---|
| **Acompanha Digital** | Cadastro de moradores, visitas, guias de exame, agendamentos, calendário, métricas e avisos; relatório de Visita Domiciliar no SissOnline; offline; Drive opcional | Núcleo: Cadastros, Agenda, Visitas, Hoje, Relatórios | Cadastro de morador, guia de exame, agendamento, calendário, métricas, avisos, relatório de visita, backup opcional, regra de corte por área |
| **Cadastro Clínico** | Fichas de pacientes, território (ruas × equipes), funcionamento da unidade, OCR, importação por URL, BI, criptografia, busca | Cadastros/Ficha 360, Gestão/Território, Central de dados | Ficha completa, território, unidade, OCR, importação por URL, BI, criptografia local, busca por regras |
| **Visita em Dia** | Questionário configurável, classificação Savassi/AD1, plano de visitas, agenda por capacidade, remanejamento, registro, PDF/CSV, backup | Visitas, Agenda, Relatórios | Questionário, classificação, plano por profissional/frequência, capacidade, remanejamento, histórico, PDF/CSV, backup |
| **Caderno de Cuidado** | Gestantes e crianças de 0–2 anos; consultas, faltas, cancelamentos, expectativas, agenda confirmada, pendências; slots e exceções | Agenda, Ficha (linha do cuidado), Relatórios | Marco seguinte, tolerância de ±4 dias, faltas que não consomem marco, um evento por dia, agendas com vagas ilimitadas/fechadas/1–12 + exceções |
| **Horizonte de Cuidado** | Fila de matriciamento/triagem, atendimentos individuais e grupos, agenda de 90 dias, capacidade por tipo, faltas, reposições, lembretes, busca ativa, relatórios | Agenda, Grupos, Avisos, Relatórios | Fila/triagem, recorrência individual, grupos, horizonte de 90 dias, capacidade por tipo, reposição, busca ativa, mensagens humanas |
| **Acompanhamento de Consultas** | Cola relatório da prefeitura, faz parse, filtra, ordena, copia TSV, imprime; IndexedDB com fallback | Central de dados, Relatórios, Agenda | Colar/parsear relatório, filtros, ordenação, TSV, impressão, armazenamento local |
| **Avisador CF2A** | Gera mensagens de WhatsApp, antecipa horário, histórico, busca, CSV, temas, memória de avisos, importa BI, fila de agendas, SMS local, consentimento | Avisos/Comunicação | Modelos, link direto, histórico, memória, importação BI, unificação por pessoa, cotas/contas, janela 08h–19h, consentimento, SMS opcional; grupos usam somente WhatsApp |
| **SissAuto** | Preenche visitas no SissOnline e insere dados do Acompanha Digital nas Arboviroses; retoma após postback; progresso, log e resumo | Integrações/SissAuto + Visitas | Preenchimento assistido, retomada, progresso, log, resumo e inserção revisável; não guarda senha |
| **SissOnline** (sistema externo) | Captura AG0005 com credenciais, desafio e intervalo de datas; recebe o relatório de Visita Domiciliar | Conector único compartilhado | Captura AG0005, credenciais/desafio, intervalo, “manter atualizado” sem apagar meses antigos, relatório de visita com login compartilhado |
| **Arboviroses** (sistema externo) | Painel oficial de arboviroses da Secretaria de Saúde, aberto no Google Apps Script; recebe dados do Acompanha Digital | Integrações + Visitas | Login guardado no cofre local, abertura da URL oficial, inserção assistida pelo SissAuto e salvamento confirmado pelo usuário |
| **Telefone Chamador** | Discador Android com transcrição offline, gravação, retenção, busca, bloqueio e efeitos de voz | Companion Android “Chamador” | Ligação, transcrição, gravação, retenção, busca, bloqueio; integração por exportação local |
| **Dimensionamento de Enfermagem** | WISN/WPSN conforme COFEN 1/2024, importa planilha, revisa, exporta abas oficiais | Gestão | Importação da planilha e dos relatórios de procedimentos, dez grupos WISN, enfermeiros/técnicos, janelas, ausências, exportação Excel |
| **Kuaa** | Banco de questões e quizzes educativos | Fora do escopo operacional | Não se aplica ao cuidado; pode ser apenas um link em “Sobre” |
| **Postinho de Saúde** | Jogo/simulação de unidade | Fora do escopo operacional | Não se aplica; não compartilha dados de pacientes |
| **Diário da Naiara** | Diário pessoal offline | Fora do escopo operacional | Não se aplica; dado pessoal, não dado de cuidado |
| **Cartão de Divulgação** | Cartão promocional dos apps, QR, WhatsApp, e-mail | Fora do fluxo de cuidado | Pode divulgar o Jaci, mas não entra na navegação clínica |

### 3.1 O que fica de fora e por quê

Kuaa, Postinho, Diário da Naiara e Cartão de Divulgação não são módulos do cuidado. Misturá-los aumentaria o risco de privacidade e desviaria a atenção do fluxo diário. Se o usuário quiser, eles podem aparecer em **Configurações → Sobre → Outros programas**, como links, sem compartilhar a base de pacientes.

### 3.2 O que o Jaci acrescenta ao que já existe

- Ficha 360 com linha do tempo única e linhas de cuidado.
- Busca global com atalhos e resultados agrupados.
- Unificação de cadastros com escolha de campos e trilha de auditoria.
- Agenda com capacidade, travas e “sem vaga” em uma só tela.
- Central de consentimento e memória de avisos, com conversas de grupo somente no WhatsApp.
- **Visitas por endereço e dia** com marcação de realizada/não realizada, dia salvo localmente e envio assistido ao SISS e às Arboviroses.
- **Grupos e listas**: lista nominal de pessoas com algo em comum e, quando fizer sentido, encontros coletivos com ocorrência e presença.
- **Integrações com cofre local**: um login SissOnline compartilhado e um login das Arboviroses que nunca vão para o SissAuto nem para o backup clínico.
- Central de dados com conferência antes de importar.
- Catálogo de relatórios que não recalcula a verdade em cada tela.
- Bloqueio de tela, backup cifrado, exportação e trilha de auditoria.
- **Primeira abertura com termos versionados** e escolha de tipografia e tamanho de texto.
- Acessibilidade, tema escuro, três paletas e layout responsivo.

---

## 4. Matriz de redundância

O objetivo não é “juntar arquivos”, é **eliminar a segunda cópia da mesma verdade**. A tabela abaixo é o contrato de deduplicação.

| Informação | Onde existe hoje | Onde passa a viver | Regra de ouro |
|---|---|---|---|
| Pessoa e endereço | Acompanha Digital, Cadastro Clínico, Visita em Dia, Caderno, Horizonte | `Pessoa` | Um registro por pessoa; duplicata só por unificação |
| Cadastro/Número Cidadão | Vários apps com numeração própria | `Pessoa.cadastro` | Único, sequencial, nunca reutilizado; aliases guardam números antigos |
| CNS/CPF | Cadastro Clínico, BI, SissOnline | `Pessoa.cns`, `Pessoa.cpf` | Validados; únicos quando presentes; usados no pareamento do BI |
| Agenda | Acompanha Digital, Caderno, Horizonte, Visita em Dia, Avisador | `Evento` | Um evento por pessoa/dia/tipo; sem agenda paralela |
| Visita | Acompanha Digital, Visita em Dia, Caderno (consulta) | `Visita` | Uma visita por evento; o registro é o mesmo que alimenta relatório |
| Visitas por endereço e dia | Acompanha Digital (Acompanhamento → Visita Domiciliar) | `ConferenciaVisita` | Seleção por endereço, desfecho confirmado e envio revisado ao SISS/Arboviroses |
| Classificação de cuidado | Visita em Dia | `Visita.classificacao` | Savassi/AD1 com pontuação, regra e justificativa |
| Grupo e encontro | Horizonte, Acompanha Digital | `Grupo`, `Encontro` | Participantes são pessoas; presença é um registro por pessoa e por encontro; ocorrência fixa ou por datas |
| Aviso/campanha | Avisador, Acompanha Digital, Horizonte | `Campanha` | Um público, um modelo, uma janela, uma memória |
| Modelo de mensagem | Avisador | `Modelo` | Variáveis validadas; sem texto solto duplicado |
| Conversa | Avisador | `Conversa`/`Mensagem` | Histórico somente de WhatsApp; grupos não têm chat interno |
| Relatório | Todos | `Relatorio` (definição + execução) | Uma definição, muitas execuções; nada de planilha paralela |
| Importação | Acompanha Digital, Cadastro Clínico, Avisador, Acompanhamento | `Importacao` | Arquivo, janela, conferência, conflitos e log |
| Equipe/profissional | Todos | `Profissional`, `Equipe` | Uma equipe, uma microárea, uma agenda por profissional |
| Território | Cadastro Clínico, Acompanha Digital | `Territorio` | Rua × microárea × equipe, com exceções explícitas |
| Configuração | Todos | `Configuracao` | Uma preferência por dispositivo, com padrão seguro |
| Credencial SISS/Arboviroses | SissAuto, Acompanhamento de Consultas | `Credencial` (cofre local) | Um login SissOnline compartilhado; Arboviroses separado; nunca no backup clínico, no log ou no SissAuto |
| Backup | Vários | `Backup` | Um formato, cifrado, com restauração testada |

### 4.1 Regras de deduplicação

1. **Antes de criar, buscar.** O botão “Novo cadastro” abre a busca primeiro; se houver suspeita, mostra os candidatos lado a lado.
2. **Pareamento forte:** CNS + CPF + nome + nascimento. Quando dois desses batem, o BI não cria pessoa nova; propõe vínculo.
3. **Pareamento fraco:** nome aproximado + nascimento + telefone ou endereço. Nunca une sozinho: pede confirmação.
4. **Unificação reversível:** escolhe-se o cadastro mestre; os demais viram aliases; eventos, visitas, mensagens e grupos são transferidos; tudo fica na auditoria.
5. **Nada é apagado em cascata** sem mostrar o que será afetado.

---

## 5. Arquitetura de informação

### 5.1 Navegação principal

A barra lateral tem nove destinos, agrupados por ritmo de uso:

**Dia a dia**
1. **Hoje** — a fila de ação.
2. **Agenda** — a semana e o mês.
3. **Cadastros** — pessoas e Ficha 360.
4. **Visitas** — o livro de campo.

**Organização**
5. **Grupos** — convivência e encontros.
6. **Avisos** — campanhas, modelos, regras e conversas.
7. **Relatórios** — catálogo e Faxina.
8. **Gestão** — carga, integrações, território e dimensionamento.

**Sistema**
9. **Configurações** — perfil, equipe, aparência, comunicação, integrações, segurança, dados e registro.

O menu mostra contadores apenas quando há ação pendente: visitas do dia, avisos em rascunho, inconsistências críticas. Contador não é decoração; é chamado.

### 5.2 Casca do aplicativo

- **Seletor de espaço de trabalho** no topo da lateral: unidade, equipe e microárea. Trocar de espaço troca agenda, cadastros e relatórios, sem misturar bases.
- **Busca global** no centro da barra superior: nome, Cadastro, CPF, CNS ou data de nascimento. Atalhos `Ctrl+F` e `/`.
- **Ícone da busca** à esquerda do campo: lupa quando vazio; vira **X** clicável quando há texto. Não existe um segundo “limpar” à direita.
- **“?” à direita da busca** abre a ajuda da busca, com exemplos e regras de pareamento.
- **Novo cadastro** é a ação primária da barra superior.
- **Ajuda geral**, **notificações** e **perfil** ficam à direita.
- **Conteúdo** é a única região que rola; a lateral e a barra superior permanecem estáveis.

### 5.3 Busca global

Resultados agrupados por tipo, com o motivo do match visível:

- **Pessoas** — nome, Cadastro, CPF, CNS, nascimento, telefone, endereço.
- **Agenda** — título, pessoa, profissional, data.
- **Grupos** — nome, tipo, dia.
- **Avisos** — título, modelo, campanha.
- **Relatórios** — nome, categoria.
- **Ações** — “agendar visita”, “criar aviso”, “importar BI”.

Regras:
- Busca ignora acentos e caixa; aceita nome parcial e data em `dd/mm/aaaa` ou `aaaa-mm-dd`.
- CPF/CNS aceitam máscara ou apenas dígitos.
- O primeiro resultado é selecionável com `↓` e aberto com `Enter`.
- `Esc` fecha a busca e devolve o foco ao campo anterior.
- Quando não há resultado, a tela sugere: criar cadastro, limpar filtros ou abrir a ajuda da busca.

### 5.4 Layout responsivo

| Largura | Comportamento |
|---|---|
| Acima de 1680 px | Agenda com grade completa e trilha lateral; ficha em duas colunas |
| 1200–1680 px | Trilha da agenda desce para baixo da grade; lista de cadastros vira bloco superior |
| 1024–1200 px | Ficha em coluna única; cartões de resumo em duas colunas |
| Abaixo de 1024 px | Menu vira gaveta; barra superior compacta; uma coluna; ações em barra inferior |
| Abaixo de 720 px | Tipografia e espaçamentos reduzidos; tabelas viram cartões; impressão em uma coluna |

O layout de 1440 px é a referência de trabalho. Em 1366 px, nada pode cortar; em 1024 px, a agenda ainda mostra os sete dias; no celular, a visita é registrada com uma mão.

### 5.5 Atalhos

- `Ctrl+F` ou `/` — busca.
- `Esc` — fecha modal, gaveta ou busca.
- `↓` / `↑` — navega nos resultados.
- `Enter` — abre o resultado.
- `Ctrl+P` — imprime o relatório ou a ficha em foco.
- `Ctrl+S` — salva o formulário ativo (quando não há conflito com o navegador).

---

## 6. Módulos em detalhe

### 6.1 Hoje

**Pergunta que responde:** “O que eu faço agora?”

**Estrutura**
- Saudação curta, data por extenso e espaço de trabalho ativo.
- Quatro números: pendências para hoje, visitas domiciliares hoje, cadastros para revisar e avisos agendados. Cada número é um atalho.
- **Para resolver hoje**: lista priorizada pelo impacto no cuidado, com o motivo, as tags e o botão da ação. O primeiro item é o mais urgente.
- **Continuar de onde parou**: retoma a última ficha aberta, com o horário da atualização e o próximo compromisso.
- **Na agenda de hoje** na trilha lateral: horários, pessoa, tipo e profissional; “Ver tudo” leva à agenda.
- **Qualidade dos cadastros**: percentual de completos, quantos revisar e quantos têm pendência crítica; botão para a Faxina.
- Ações rápidas: iniciar rota e novo cadastro.

**Regras**
- Nada é inventado: todo cartão vem de um registro real.
- O que já foi concluído sai da fila, mas continua no histórico.
- “Atrasado” é calculado pelo relógio local e pelo fuso do dispositivo.
- O roteiro não duplica a agenda; é a mesma fonte, filtrada para hoje.

### 6.2 Agenda

**Pergunta que responde:** “Quando cabe, quem vai e onde?”

**Estrutura**
- Alternância **Semana / Mês / Dia**.
- Semana de segunda a domingo, com todos os sete dias visíveis em 1440 px e 1366 px.
- **Agendas do SISS**: cartão com os profissionais cuja agenda é buscada no SissOnline; a seleção é múltipla e o Jaci junta os compromissos na mesma grade. Fernanda Torres Albino (médica) e Mariana Chults Travagín Juliano (enfermeira) vêm marcadas por padrão para demonstrar a visão da Equipe Ipê.
- Cada compromisso vindo do SISS leva o selo **SISS** e a data da última busca.
- Cabeçalho com semana anterior/próxima, “Hoje” e filtros por tipo, equipe e status.
- Grade com eventos coloridos por tipo; eventos longos ou simultâneos não estouram a célula.
- Trilha lateral: resumo da semana, capacidade por profissional, pendências e ações.
- Mês com calendário brasileiro, começando no domingo.
- Detalhe do evento em gaveta: pessoa, profissional, horário, local, status, observações, série, trava e histórico.

**Ações**
- Novo compromisso: pessoa, tipo, profissional, data, início, duração, local, recorrência e observação.
- Ver pessoa, remarcar, cancelar, concluir, duplicar, bloquear dia e criar exceção de agenda.
- “Encaixar” quando há vaga; “sem vaga” quando a capacidade do dia/tipo se esgotou.
- Arrastar para outro dia/horário (fase 2), com confirmação quando houver conflito.

**Regras preservadas**
- **Capacidade**: cada profissional tem agenda ilimitada, fechada ou de 1 a 12 vagas, mais exceções por data.
- **Trava**: visita marcada como travada não é movida automaticamente pelo otimizador.
- **`notBefore`**: impede o retorno no mesmo dia.
- **Horizonte**: 90 dias para planejamento; 180 dias para o plano de visitas.
- **Um evento por dia** por pessoa/linha de cuidado, quando a regra do Caderno se aplica.
- **Consulta realizada** é o que move o próximo marco; falta ou cancelamento não consome.
- **±4 dias** de tolerância para o marco seguinte.
- **Grupo vs. individual**: recorrência de grupo não ocupa vaga individual; as duas capacidades são somadas no dia.

**Estados vazios**
- Sem eventos: “Nenhum compromisso nesta semana. Criar um ou voltar para Hoje.”
- Sem vaga: “A agenda de Ana está cheia em 26/11. Ver próximos dias ou abrir exceção.”
- Conflito: mostra os dois horários e pede decisão; nunca sobrescreve em silêncio.

### 6.3 Cadastros e Ficha 360

**Pergunta que responde:** “Quem é essa pessoa e o que já aconteceu com ela?”

**Lista de cadastros**
- Busca interna, filtros (todos, incompletos, sem visita, sem consulta, com alerta, recém-cadastrados) e ordenação.
- Cada linha mostra nome, Cadastro, idade, bairro, tags e próximo compromisso.
- A linha da pessoa aberta fica destacada e é trazida para a área visível da lista.
- Em telas estreitas, a lista vira um bloco acima da ficha e a ficha rola para o topo ao abrir.

**Base do SISS**
- Cartão no topo de Cadastros com os **três arquivos obrigatórios** que mantêm a base igual à do site oficial: **Cadastro Análise Detalhada**, **Informações Questionário Auto Referido** e **Usuário Saúde Análise Detalhada** (com óbitos = **NÃO**), mais **Duplicidades** para unificar.
- Importa o `.xlsx` exportado do Power BI e também `.csv`, `.tsv` ou `.txt` de outras origens, sempre com conferência de colunas antes de alterar a base.
- O caminho dentro do SISS fica na própria tela: **BI → Relatórios Power BI → Relatório de Cadastros Individuais → visual desejado → Exportar dados → Exportar**. O menu fica sempre no mesmo lugar, o nome do arquivo se repete e o voltar usual fica no topo direito; o Jaci reconhece o conteúdo pelo cabeçalho e junta os três arquivos no Acompanha Digital e no Cadastro Clínico.
- Nada é enviado para fora do computador: a leitura e a conferência acontecem localmente.

**Ficha 360**
- Cabeçalho: nome, nome social, Cadastro, idade, CNS, CPF, telefone, endereço, equipe, microárea, tags e alertas.
- Ações: editar, unificar, enviar mensagem, imprimir ficha, mais opções (arquivar, exportar, histórico).
- Cartões de próximo passo: próxima visita, próxima consulta, marco do Caderno, pendência de cadastro.
- Abas: **Visão geral**, **Calendário**, **Convivência**, **Mensagens**, **Anotações**.
- **Visão geral**: linha do tempo de cuidado, condições/linhas de cuidado, última visita, última consulta, exames, responsável familiar, observações.
- **Calendário**: eventos da pessoa, com passado e futuro.
- **Convivência**: grupos, encontros, presença e mensagens coletivas.
- **Mensagens**: histórico por canal, com status e campanha de origem.
- **Anotações**: texto livre estruturado, com autor e data; não substitui prontuário.

**Cadastro novo**
1. Busca primeiro (nome, CPF, CNS, nascimento) para evitar duplicata.
2. Dados obrigatórios: nome, nascimento, equipe/microárea, endereço.
3. Dados de contato: telefone (8 a 11 dígitos), WhatsApp, e-mail.
4. Documentos: CPF, CNS (regra do 7), responsável familiar.
5. Consentimento de comunicação: canal, finalidade, data e origem.
6. Tags e alertas.
7. Salvar e abrir a ficha; o Cadastro é gerado automaticamente.

**Unificação**
- Escolher o cadastro mestre.
- Comparar campo a campo; o usuário decide qual valor fica.
- Transferir eventos, visitas, mensagens, grupos e anotações.
- Registrar aliases e auditoria.
- Reverter dentro da sessão, se necessário.

**Regras**
- CNS validado pela “regra do 7”; CNS inválido não bloqueia o cadastro, mas fica marcado.
- BI liga CNS + CPF + nome + nascimento; se faltar um, pede conferência.
- A regra de corte por área vale apenas no Acompanha Digital; o Cadastro Clínico aceita todos os endereços. No Jaci, a ficha mostra a origem e a regra aplicada, sem descartar endereço.
- Telefone com 8 a 11 dígitos; máscara visual, dígitos na base.
- Idade calculada na data de referência, não fixa.

### 6.4 Visitas

**Pergunta que responde:** “O que eu visitei neste dia, em cada endereço, e o que já foi enviado?”

**Estrutura**
- **Livro de visitas por endereço e por dia**: cada dia tem uma lista de endereços; cada endereço reúne os moradores visitados e conta como um imóvel.
- **Campo de data** para o dia da visita, inclusive **datas passadas**; setas anterior/próximo e atalho “Hoje”.
- **Busca por rua, número ou morador** e filtro por rua, sem recarregar a página.
- **Marcação por endereço**: um toque em **Realizada** ou **Não realizada** vale para todos os moradores daquele endereço. O registro nunca é por pessoa isolada quando a visita é na casa.
- **Salvar o dia**: o dia inteiro fica guardado neste computador, com endereços, marcações, data e hora. Salvar não envia nada.
- **Dias salvos**: lista dos dias guardados, com contagem de endereços, realizadas, não realizadas e selos do que já foi enviado ao SISS e às Arboviroses.
- **Envio por dia**: selecionar um ou mais dias salvos e escolher **Enviar ao SISS**, **Enviar às Arboviroses** ou os dois. O envio considera o que já saiu antes e não duplica o dia inteiro.
- **Envio ao SISS**: reproduz o fluxo `Menu inicial → Acompanhamento → Visita Domiciliar`, usando o login compartilhado de Configurações → Integrações. Para cada imóvel, o Jaci abre a ficha já logada, adiciona o profissional responsável, inclui os moradores pelo CNS, preenche turno, microárea, tipo, desfecho e motivo, e salva; o relatório só sai depois da conferência e de uma confirmação humana.
- **Envio às Arboviroses**: o Jaci abre a URL oficial já autenticada, preenche unidade, agente, bairro, rua, número, complemento, data e situação e deixa o botão Enviar para a revisão humana. Um imóvel por envio. Não há arquivo intermediário obrigatório.
- **Gaveta de visita**: ficha da pessoa, questionário, sinais vitais, classificação, orientações, próxima visita e observações, aberta a partir da ficha ou do histórico.
- **Rota não é etapa obrigatória**: cada trabalhador cobre menos de dez ruas e conhece o território; o Jaci não cria rota, não ordena paradas e não pede mapa.
- **Plano de visitas**: por profissional, frequência e horizonte de 180 dias; capacidade e “sem vaga”.
- **Remanejamento**: quando uma visita falha ou o dia é bloqueado, o sistema propõe encaixes; visitas travadas ficam preservadas.
- Histórico e exportação CSV/PDF; impressão da ficha de visita.

**Regras preservadas**
- Classificação Savassi/AD1 com pontuação, regra aplicada e justificativa.
- Plano por profissional e frequência; a agenda respeita os dias de visita e a capacidade da equipe.
- `notBefore` impede retorno no mesmo dia.
- Horizonte de 180 dias para o plano; 90 dias para a agenda de cuidado.
- Visita concluída grava quem, quando, onde, o que foi feito e o próximo passo.
- Visita cancelada não apaga o registro; muda o status e libera a vaga.
- **A casa é a unidade do registro de campo**: moradores do mesmo endereço não geram registros duplicados no SISS nem nas Arboviroses.
- **Salvar é local; enviar é humano**: o dia pode ser salvo offline e enviado depois; nada vai ao SISS ou às Arboviroses sem seleção de dias, desfecho e confirmação.
- **Envio parcial é preservado**: se o dia já foi ao SISS, o selo fica visível e o próximo envio às Arboviroses continua possível sem apagar o primeiro.
- O login do SISS vem de Configurações → Integrações; cada envio gera registro em `Importacao` e no log de ações.
- O SissAuto preenche a página oficial e espera a revisão e o salvamento do usuário; ele nunca guarda a senha nem salva sozinho.
- “Sem vaga” é um estado visível, não um erro silencioso.

**Questionário**
- Configurável por tipo de visita e por primeira visita/reavaliação.
- Campos obrigatórios e condicionais.
- Pontuação e classificação calculadas, mas revisáveis pelo profissional.
- A decisão final é humana; o app não diagnostica.

### 6.5 Grupos e listas

**Pergunta que responde:** “Quem tem algo em comum, como cada pessoa é cuidada e como falo com elas?”

**Estrutura**
- **Grupo não é sinônimo de encontro coletivo.** Um grupo pode ser apenas uma **lista de pessoas com um traço comum**, atendidas individualmente ou não atendidas, usada para mensagens, busca ativa e registro.
- Dois formatos explícitos:
  - **Lista de acompanhamento individual** — sem encontro, sem presença coletiva e sem agenda própria; o cuidado de cada pessoa vive no Caderno de Cuidado ou no Visita em Dia.
  - **Encontros coletivos** ou **encontro aberto** — têm ocorrência, presença por encontro e agenda.
- Cartões com formato, vínculo de cuidado, quantidade de pessoas, próximo encontro (quando houver) e origem da regra.
- **Gaveta do grupo**: regra de cuidado, descrição, participantes, ocorrência, presença do último encontro (apenas no coletivo) e histórico de WhatsApp.
- **Criar e editar grupo**: nome, formato, ícone, descrição, capacidade e participantes. Qualquer grupo existente pode ser aberto em **Editar** no cartão ou na gaveta.
- **Recorrência coerente**: semanal usa dias da semana; quinzenal conta 14 dias a partir do primeiro encontro; mensal usa uma semana do mês (primeira a última) ou um dia fixo (1 a 28). “Datas escolhidas” substitui a recorrência. O formulário só mostra os campos que combinam com a escolha.
- **Participantes com busca**: nome, cadastro, CPF ou CNS, com resultados limitados e busca no computador — funciona com a base real de milhares de pessoas.
- **Locais editáveis**: a lista de salas, praças, escolas e domicílios é cadastrada pela equipe; um local novo fica salvo para os próximos encontros.
- **Ícone escolhido**: coração, bebê, casa, saúde mental, cuidado, território, pessoas, clínico, educação ou crônico; a cor acompanha o ícone.
- **Página própria de Gestantes, Bebês e Domiciliados**: em vez de gaveta, uma página com abas **Pessoas**, **Expectativas**, **Agenda confirmada** e **Regras e equipe**, além do **PDF interno** para imprimir.
- **Expectativas automáticas**: intervalo do Caderno de Cuidado aplicado à última consulta/visita; a consulta confirmada no Acompanhamento de Consultas prevalece. Estados: no prazo, próxima, hoje, atrasada e busca ativa.
- **Regras por profissional**: dias da semana em que cada um atende, atendimentos por dia, alternância entre profissionais e intervalos de retorno editáveis.
- **Domiciliados**: complexidade em atenção domiciliar (AD1–AD3), visitas por semana e de 1 a 4 horários fixos da semana com profissional responsável.
- **Lista de gestantes** e **lista de bebês/crianças** são acompanhamento individual; o cuidado vem do Caderno de Cuidado e do Acompanhamento de Consultas.
- **Lista de domiciliados** é acompanhamento individual; a regra vem do **Visita em Dia** (Savassi/AD1, ciclo, `notBefore`, horizonte de 180 dias).
- **Presença**: somente em encontros coletivos, com presentes, faltas e sem marcação por pessoa.
- **Mensagem ao grupo**: somente WhatsApp, preparada pelo Avisador CF2A com consentimento, janela e cota; não existe composer de chat interno.

**Regras**
- Recorrência de grupo não consome vaga individual.
- Em lista individual, a presença coletiva não se aplica; o registro aparece na ficha e no programa de origem.
- Presença em encontro coletivo é registrada por pessoa e por encontro; alimenta busca ativa, relatório de grupos e regras do Caderno de Cuidado.
- Participante que sai do grupo mantém o histórico.
- Capacidade do grupo é visível; lista de espera quando cheio.
- O texto e o histórico da conversa ficam registrados no grupo e no log de ações, mas a conversa acontece no WhatsApp.

### 6.6 Avisos e comunicação

**Pergunta que responde:** “Quem precisa saber, por qual canal e com qual permissão?”

**Estrutura em quatro abas**
1. **Campanhas** — avisos avulsos e em andamento, com status, público, canal, agendamento e resultados.
2. **Modelos** — textos reutilizáveis com variáveis (`{nome}`, `{data}`, `{hora}`, `{profissional}`, `{local}`).
3. **Regras** — automações de lembrete, confirmação, falta e busca ativa, com janela e consentimento.
4. **Conversas** — histórico somente de WhatsApp, por pessoa, grupo, campanha e conta; leitura e registro, sem chat interno.

**Composição de campanha**
- Público: pessoas filtradas por equipe, microárea, tag, consulta, visita, grupo ou seleção manual.
- Modelo e variáveis; prévia por pessoa.
- Canal: WhatsApp direto ou pelo Avisador CF2A; SMS local (opcional) ou cópia.
- **Grupo é somente WhatsApp**: o Jaci não tem conversa interna; prepara a mensagem, registra o histórico e o Avisador CF2A envia.
- Conta de envio e cota; rotação entre contas quando configurada.
- Janela de envio 08h–19h; feriados e exceções.
- Consentimento por pessoa e por canal; quem não consentiu aparece como bloqueado, com motivo.
- Revisão final: quantidade, bloqueados, duplicados e horário.
- Envio sempre confirmado por humano; o app prepara e registra, não dispara sozinho.

**Memória de avisos**
- Quem foi avisado, quando, por qual canal e em qual campanha.
- Reaviso permitido com registro; não duplica sem querer.
- Falha de envio fica marcada e pode ser reprocessada.
- Unificação por pessoa: duas consultas no mesmo dia geram uma mensagem só, quando a regra permitir.

**Regras preservadas**
- Consentimento explícito, com data e origem.
- Janela 08h–19h.
- Cotas por conta e rotação.
- Modelos com variáveis validadas.
- Histórico, busca e exportação CSV.
- SMS via servidor OpenSMS na rede local, quando configurado.
- Modo simples/completo para não assustar quem só quer o essencial.

### 6.7 Relatórios

**Pergunta que responde:** “O que aconteceu, o que está fora do padrão e o que preciso entregar?”

**Estrutura**
- Catálogo por categoria: cuidado, visitas, consultas, grupos, comunicação, cadastros, gestão.
- Busca e favoritos.
- Cada relatório tem descrição, período, filtros e última execução.
- Visualização com cartões de resumo, tabela e ações: imprimir, CSV, PDF.
- **Faxina de cadastros**: inconsistências, duplicidades, campos obrigatórios, CNS inválido, telefone inválido, endereço incompleto, sem equipe.
- Relatórios de produção, cobertura, absenteísmo, busca ativa, avisos e dimensionamento.
- “Uma base, muitos relatórios”: o rodapé explica que tudo vem dos mesmos registros.

**Regras**
- Relatório não altera dado; quando sugere correção, abre a ficha.
- Filtros ficam salvos por relatório e por dispositivo.
- Impressão em A4, com cabeçalho, período, unidade e página.
- CSV com UTF-8 e separador compatível com Excel brasileiro.
- Nenhum relatório usa dados de outro espaço de trabalho.

### 6.8 Gestão

**Pergunta que responde:** “A equipe dá conta? O que precisa de decisão?”

**Estrutura**
- Painel com carga da equipe na semana, visitas em atraso, inconsistências críticas, importações recentes e integrações.
- **Central de dados/importações**: BI, SissOnline, planilhas, backups, arquivos de outros programas.
- **Integrações**: SissOnline, Arboviroses, Google Drive, WhatsApp/Avisador CF2A, OpenSMS, extensão SissAuto, companion Android. As credenciais também ficam em Configurações → Integrações, com os mesmos formulários e status.
- **Território**: ruas × microáreas × equipes, com exceções e mapa simples.
- **Dimensionamento**: WISN/WPSN, COFEN 1/2024, importação da planilha e dos relatórios de procedimentos, revisão de tempos, ausências, quadro atual e exportação das abas oficiais.
- **Auditoria**: quem fez o quê, quando e em qual registro.

**Regras**
- Importação sempre mostra conferência antes de gravar: novos, atualizados, ignorados, conflitos.
- “Manter atualizado” do SissOnline atualiza só a janela escolhida e preserva meses antigos.
- Nenhuma importação sobrescreve campo editado à mão sem aviso.
- O login do SissOnline é único e compartilhado por Acompanhamento de Consultas, visitas por endereço e dia e SissAuto.
- O login das Arboviroses fica no cofre local do Jaci; o SissAuto usa a sessão aberta pelo usuário e nunca armazena a senha.
- Sem login salvo, os botões de envio ficam bloqueados com explicação, em vez de falhar em silêncio.
- Dimensionamento não usa dados de pacientes; usa produção, equipe e ausências.

### 6.9 Configurações

**Oito abas**
1. **Perfil** — nome, cargo, equipe, telefone, e-mail, assinatura.
2. **Equipe** — profissionais, cargos, cores, agendas, microáreas, ativos.
3. **Aparência** — tema claro/escuro, três paletas (verde, terracota, azul), tipografia **Editorial** ou **Direta**, tamanho de texto **Pequeno/Médio/Grande**, densidade e revisão dos termos.
4. **Comunicação** — contas WhatsApp, cotas, rotação, OpenSMS, janela de envio, consentimento.
5. **Integrações** — login compartilhado do SissOnline, login das Arboviroses, desafio de acesso, teste de conexão, status do SissAuto e abertura do painel oficial.
6. **Segurança** — senha, bloqueio automático, tempo de sessão, criptografia, permissões.
7. **Dados** — backup, restauração, exportação, arquivo morto, retenção, limpeza.
8. **Registro** — versão, licenças, privacidade, termos aceitos, logs, suporte, outros programas.

**Regras**
- Preferências de aparência ficam neste dispositivo; não viajam no backup clínico.
- O aceite dos termos é versionado (`1.0` nesta versão) e guardado com data; uma nova versão pede novo aceite.
- A apresentação inicial pode ser reaberta em Aparência para revisar tipografia, tamanho e termos.
- Backup é cifrado e testado antes de gravar.
- Restauração pede confirmação e mostra o que será substituído.
- Bloqueio de tela não encerra o trabalho; preserva o estado.
- “Dados neste computador” é uma promessa visível, não um detalhe escondido.

---

## 7. Fluxos-chave

### 7.1 Primeiro uso

1. Abrir o Jaci: um **modal bloqueante de Termos e Condições** aparece antes de qualquer outra tela.
2. Ler as três abas — **Uso do programa**, **Termos legais** e **Privacidade** — em áreas com altura fixa e rolagem própria.
3. Escolher **“Eu concordo”** para continuar ou **“Quero sair”** para encerrar. Não há X, `Esc` ou clique fora: o aceite é deliberado.
4. O aceite fica versionado (`1.0`) no dispositivo, com data e hora.
5. Na apresentação inicial, escolher a tipografia — **Editorial** (títulos com serifa) ou **Direta** (títulos e corpo na mesma sans) — e o tamanho do texto: **Pequeno**, **Médio** ou **Grande**.
6. Escolher unidade, equipe e microárea; informar o perfil do profissional.
7. Importar a base existente (BI, backup do Acompanha Digital, planilha ou CSV) ou começar do zero.
8. Conferir a importação: pessoas novas, atualizações, duplicatas e conflitos.
9. Definir agenda, janela de envio e contas de WhatsApp; revisar integrações quando for usar SISS ou Arboviroses.
10. Ver o “Hoje” já preenchido com os compromissos importados.

**Sucesso:** o usuário entende o que está aceitando, lê no tamanho que prefere e, em menos de uma sessão, vê a base dele no programa e reconhece os primeiros nomes.

### 7.2 Cadastro novo sem duplicar

1. Clicar em “Novo cadastro”.
2. Digitar nome, CPF, CNS ou nascimento.
3. O sistema mostra candidatos parecidos; o usuário escolhe “é a mesma pessoa” ou “criar novo”.
4. Preencher dados obrigatórios e contato.
5. Registrar consentimento de comunicação.
6. Salvar; o Cadastro é gerado e a ficha abre.
7. Se veio do BI, os campos de origem ficam marcados e a conferência é registrada.

**Sucesso:** nenhuma pessoa entra duas vezes por engano; quando entra, a unificação resolve sem perder histórico.

### 7.3 Agendar e realizar uma visita

1. Na ficha ou na agenda, escolher “Agendar visita”.
2. Selecionar tipo, profissional, data e duração.
3. O sistema verifica capacidade, trava, `notBefore` e conflito.
4. Se não houver vaga, oferece próximos dias ou exceção; se houver, confirma.
5. Em “Visitas”, escolher o **dia da visita** — hoje ou uma data passada — e filtrar por rua se precisar.
6. Para cada **endereço**, marcar **realizada** ou **não realizada**; a marcação vale para todos os moradores da casa.
7. Opcionalmente, abrir a ficha da pessoa para preencher questionário, sinais e observações.
8. Clicar em **Salvar o dia**: o dia fica guardado neste computador, sem enviar nada.
9. Quando terminar a semana, abrir **Dias salvos**, selecionar um ou mais dias e escolher **Enviar ao SISS**, **Enviar às Arboviroses** ou os dois.
10. **SISS**: o Jaci abre a Ficha de Visita Domiciliar logada, adiciona o profissional, inclui os moradores por CNS, preenche turno, microárea, tipo, desfecho e motivo, e salva após a confirmação humana.
11. **Arboviroses**: o SissAuto abre a URL oficial, insere os dados de cada imóvel e espera a revisão e o salvamento do usuário.
12. Os selos do dia mudam para “SISS” e/ou “Arboviroses”; um envio parcial não impede o outro canal.

**Sucesso:** o registro da visita é o mesmo que aparece na ficha, no relatório e no site oficial, por endereço e por dia, sem redigitação e sem envio antes da conferência.

### 7.4 Acompanhar uma consulta e o marco seguinte

1. Abrir “Central de dados” e escolher SissOnline/AG0005.
2. Informar credenciais, desafio e intervalo; capturar.
3. Conferir a lista: consultas, faltas, cancelamentos e profissionais.
4. Aplicar: consultas realizadas atualizam a linha do cuidado; faltas não consomem o marco.
5. O próximo marco é calculado a partir da última consulta realizada, com tolerância de ±4 dias.
6. Gerar aviso de lembrete, se houver consentimento e janela.
7. A consulta aparece no calendário da pessoa e no relatório de acompanhamento.

**Sucesso:** o Caderno de Cuidado continua verdadeiro sem planilha paralela; “manter atualizado” não apaga meses antigos.

### 7.5 Criar um aviso

1. Abrir “Avisos” → “Novo aviso”.
2. Escolher público por filtro ou seleção manual.
3. Escolher modelo; revisar variáveis e prévia.
4. Selecionar canal e conta; o sistema mostra cota e janela.
5. Ver bloqueados por consentimento e duplicados por pessoa.
6. Confirmar o envio; o app registra a campanha e a memória por pessoa.
7. Acompanhar status; reprocessar falhas quando fizer sentido.

**Sucesso:** ninguém recebe duas mensagens iguais; quem não consentiu não recebe; o histórico mostra o que foi enviado.

### 7.6 Grupo, lista e encontro

1. Ao criar, escolher o formato: **lista de acompanhamento individual** (sem encontro) ou **encontros coletivos** (com ocorrência).
2. Na lista individual, definir apenas nome, descrição, capacidade e participantes; o cuidado de cada pessoa continua no Caderno de Cuidado ou no Visita em Dia.
3. No formato coletivo, definir a ocorrência: **dias fixos da semana** ou **datas específicas**.
4. Abrir o grupo; conferir a regra de cuidado, os participantes e, se houver, o próximo encontro.
5. Registrar presença, faltas e tema somente no coletivo; os totais mudam na hora.
6. Salvar; a presença entra no histórico, na busca ativa e nos relatórios.
7. Preparar a mensagem no **WhatsApp** pelo Avisador CF2A, com consentimento, janela e cota; não há chat interno.
8. No coletivo, definir a próxima data; a recorrência não ocupa vaga individual.

**Sucesso:** o grupo pode ser só uma lista útil de pessoas, e o encontro coletivo só existe quando faz sentido; a conversa acontece no canal certo.

### 7.7 Fechamento do dia

1. Abrir “Hoje” e revisar o que ficou pendente.
2. Remanejar visitas não realizadas; manter as travas.
3. Registrar o que foi feito e o que precisa de retorno.
4. Conferir avisos enviados e falhas.
5. Fazer backup, se o dia teve muita alteração.
6. Ver o resumo do dia e o que já está marcado para amanhã.

**Sucesso:** o dia termina sem pilha de papel e sem dúvida sobre o próximo passo.

### 7.8 Unificar duplicatas

1. Abrir “Cadastros” → “Unificar” ou receber a sugestão da Faxina.
2. Comparar os registros lado a lado.
3. Escolher o mestre e os campos que ficam.
4. Ver o impacto: eventos, visitas, mensagens, grupos, anotações.
5. Confirmar; os registros perdedores viram aliases.
6. Revisar a auditoria; reverter se necessário.

**Sucesso:** uma pessoa, um Cadastro, todo o histórico no lugar.

### 7.9 Importar o BI

1. Abrir “Central de dados” → “BI / e-SUS”.
2. Selecionar o arquivo ou colar o conteúdo.
3. O sistema lê CNS, CPF, nome, nascimento, endereço, equipe e telefone.
4. Conferência: novos, atualizados, ignorados, conflitos.
5. Resolver conflitos (manter local, aceitar BI, unificar).
6. Aplicar; o log registra arquivo, janela e totais.

**Sucesso:** importar não duplica e não apaga edição manual sem aviso.

### 7.10 Backup e restauração

1. “Configurações” → “Dados” → “Fazer backup”.
2. Escolher destino local ou Google Drive (opcional).
3. O arquivo é cifrado com a senha/chave do dispositivo.
4. Testar a restauração em uma cópia antes de confiar.
5. Guardar a senha em local seguro; sem ela, o backup não abre.

**Sucesso:** o usuário consegue restaurar em outro computador e reconhece os dados.

---

## 8. Modelo de dados

O modelo é relacional o suficiente para não duplicar, mas simples o bastante para viver em IndexedDB. Todas as entidades têm `id`, `criadoEm`, `atualizadoEm` e `origem`.

### 8.1 Entidades principais

| Entidade | Campos essenciais | Relacionamentos |
|---|---|---|
| `Workspace` | id, nome, unidade, equipe, microárea, município, UF | profissionais, pessoas, agenda |
| `Profissional` | id, nome, cargo, equipe, telefone, e-mail, cor, ativo | agenda, visitas, grupos |
| `Pessoa` | id, cadastro, nome, nomeSocial, nascimento, sexo, cpf, cns, telefones, e-mail, endereço, bairro, microárea, equipeId, tags, alertas, consentimentos, status | eventos, visitas, mensagens, grupos, anotações |
| `PessoaAlias` | id, pessoaId, tipo, valor, origem | pessoa |
| `Familiar` | id, pessoaId, nome, parentesco, telefone, responsável | pessoa |
| `Evento` | id, tipo, título, pessoaIds, profissionalId, data, início, fim, local, status, recorrência, capacidade, trava, observação, origem | pessoa, profissional, visita |
| `Visita` | id, pessoaId, eventoId, profissionalId, data, status, questionário, classificação, sinais, notas, próximaData, motivo | pessoa, evento |
| `Grupo` | id, nome, tipo, frequência, dia, hora, local, profissionalId, capacidade, status | participantes, encontros |
| `Encontro` | id, grupoId, data, tema, presenças, faltas, notas | grupo, pessoas |
| `Campanha` | id, título, mensagem, público, filtros, modeloId, contaId, agendamento, janela, status, resultados | pessoas, mensagens |
| `Modelo` | id, título, texto, variáveis, categoria, ativo | campanhas |
| `Regra` | id, gatilho, condição, ação, janela, ativo | campanhas |
| `Conversa` | id, pessoaId, canal, últimaMensagemEm, status | mensagens |
| `Mensagem` | id, pessoaId, campanhaId, canal, direção, texto, status, conta, timestamp | pessoa, campanha |
| `Relatorio` | id, categoria, título, descrição, filtros, formato | execuções |
| `ExecucaoRelatorio` | id, relatorioId, período, filtros, geradoEm, totais | relatório |
| `Importacao` | id, fonte, arquivo, janela, novos, atualizados, ignorados, conflitos, status, log | pessoas |
| `Configuracao` | chave, valor, escopo (dispositivo/workspace) | — |
| `Auditoria` | id, ator, ação, entidade, entidadeId, antes, depois, timestamp | todas |

### 8.2 Chaves e invariantes

- `Pessoa.cadastro` é **único e imutável**. Formato sugerido: 6 dígitos com zeros à esquerda (`004833`), por workspace, sem reutilização.
- `Pessoa.cns` é único quando válido; `Pessoa.cpf` é único quando presente. Ambos podem ser nulos.
- `PessoaAlias` guarda números antigos e chaves de origem (`BI:...`, `acompanha:...`).
- `Evento.pessoaIds` permite evento de grupo/família; `Visita` sempre aponta para uma pessoa.
- `Visita.eventoId` é opcional: visita pode ser registrada sem agendamento prévio, mas o sistema sugere criar o evento.
- `Mensagem.pessoaId` é obrigatório; mensagem de grupo é expandida por pessoa para manter a memória individual.
- Exclusão é lógica (`status: 'arquivado'`), nunca física, quando há histórico.

### 8.3 Status

| Entidade | Status |
|---|---|
| Evento | `agendado`, `confirmado`, `realizado`, `faltou`, `cancelado`, `bloqueado` |
| Visita | `pendente`, `em_rota`, `concluida`, `cancelada`, `reagendada` |
| Campanha | `rascunho`, `agendada`, `enviando`, `concluida`, `pausada`, `falha` |
| Mensagem | `preparada`, `enviada`, `entregue`, `falha`, `bloqueada` |
| Importação | `lendo`, `conferencia`, `aplicando`, `concluida`, `erro` |
| Pessoa | `ativo`, `inativo`, `arquivado` |

### 8.4 Cálculos que não podem divergir

- **Idade:** data de referência menos nascimento, com ano bissexto.
- **Marco do Caderno:** última consulta realizada + intervalo previsto; tolerância ±4 dias; falta/cancelamento não consome.
- **Capacidade:** soma de eventos do profissional no dia/tipo, descontando cancelados; exceções e bloqueios mandam mais que o padrão.
- **Cobertura:** pessoas com ao menos um contato/visita/consulta no período ÷ pessoas elegíveis.
- **Atraso:** data/hora local comparada ao fim da janela, não à meia-noite.
- **Presença:** presenças ÷ (presenças + faltas), excluindo cancelamentos justificados.

---

## 9. Regras de negócio preservadas

### 9.1 Identificação e cadastro

- O **Cadastro** é o número único do cidadão no programa; “Número Cidadão” e “Cadastro Cidadão” são sinônimos na interface.
- CNS segue a **regra do 7**; CNS inválido é marcado, não apagado.
- BI liga **CNS + CPF + nome + nascimento**; com menos de dois campos fortes, pede conferência humana.
- CPF e CNS aceitam máscara ou só dígitos; a base guarda dígitos.
- Telefone aceita **8 a 11 dígitos**; o WhatsApp é derivado do telefone quando possível.
- Datas sempre `dd/mm/aaaa`; horários sempre com “h” (`09h30`).
- A regra de corte por área vale **somente** no Acompanha Digital. O Cadastro Clínico aceita todos os endereços. O Jaci não descarta endereço; mostra a regra e a origem.
- Nome social é usado na interface quando informado; o nome civil fica no cadastro.

### 9.2 Caderno de Cuidado

- Público: gestantes e crianças de 0 a 2 anos.
- O próximo marco segue a **última consulta realizada**.
- Tolerância de **±4 dias**.
- **Faltas e cancelamentos não consomem** o marco.
- **Um evento por dia** por pessoa/linha de cuidado.
- Agendas profissionais: **ilimitada**, **fechada** ou **1 a 12 vagas**, mais exceções por data.
- Expectativa, consulta confirmada, falta e pendência são estados distintos.
- **Gestantes**: o grupo de gestantes exibe o Caderno de Cuidado da Gestante; o próximo marco segue a última consulta de pré-natal realizada no SissOnline.
- **Bebês**: o grupo exibe o Caderno de Cuidado do Bebê; puericultura, vacinação e desenvolvimento seguem a idade até 2 anos, e consultas realizadas atualizam o próximo marco.
- **Domiciliados**: o grupo exibe a regra do Visita em Dia; a classificação Savassi/AD1 define frequência e prioridade, a visita realizada renova o ciclo e o `notBefore` impede retorno no mesmo dia.
- A presença registrada no grupo alimenta a busca ativa e as regras do Caderno; a regra e a origem ficam visíveis na gaveta do grupo.
- O app não decide conduta clínica; apenas organiza o acompanhamento.

### 9.3 Visita em Dia

- Classificação **Savassi/AD1** com pontuação, regra aplicada e justificativa.
- Plano de visitas por profissional e frequência.
- Agenda respeita dias de visita e capacidade da equipe.
- Remanejamento quando uma visita falha ou um dia é bloqueado.
- **Visitas travadas** não são movidas automaticamente.
- **`notBefore`** impede retorno no mesmo dia.
- Horizonte de **180 dias** para o plano.
- Estado **“sem vaga”** explícito.
- Questionário configurável na primeira visita e nas reavaliações.
- Registro de visitas passadas, PDF, CSV e backup.

### 9.4 Horizonte de Cuidado

- Fila de **matriciamento/triagem** com prioridade.
- Atendimentos individuais recorrentes ou pontuais.
- Grupos e atividades coletivas com recorrência.
- Agenda de até **90 dias**.
- Capacidade por **dia e tipo de vaga**.
- Faltas, reposições, lembretes e busca ativa.
- Mensagens prontas para WhatsApp, com envio sempre humano.
- Relatórios operacionais e planejamento de continuidade.
- O app não é prontuário, não decide diagnóstico, prescrição, risco ou internação.

### 9.5 Avisador

- Mensagens de WhatsApp com **link direto** e confirmação.
- **Consentimento** por pessoa e canal.
- Janela de envio **08h–19h**.
- Modelos com variáveis e prévia.
- **Memória de avisos**: quem, quando, canal e campanha.
- Unificação de agendamentos da mesma pessoa em uma mensagem.
- Importação de BI, fila de agendas e equipe padrão por endereço.
- **Cotas por conta** e rotação entre contas.
- SMS via **OpenSMS** na rede local, opcional.
- **Grupos conversam somente no WhatsApp**: o Avisador CF2A envia; o Jaci guarda o histórico e não oferece chat interno.
- Histórico, busca, CSV e temas claro/escuro.
- Modo simples/completo.

### 9.6 SissOnline, Arboviroses e SissAuto

- Captura **AG0005** com credenciais, desafio e intervalo de datas.
- **“Manter atualizado”** atualiza apenas a janela escolhida e preserva meses antigos.
- Um único login SissOnline, configurado em **Configurações → Integrações**, atende o Acompanhamento de Consultas, a visitas por endereço e dia e o SissAuto.
- O relatório de **Visita Domiciliar** usa o mesmo fluxo `Menu inicial → Acompanhamento → Visita Domiciliar` do Acompanha Digital e só é enviado depois da conferência.
- O **SissAuto** abre a URL oficial das Arboviroses, preenche os campos e **espera a revisão e o salvamento do usuário**.
- **O preenchimento é do programa, não do usuário.** Ele escolhe os endereços na visitas por endereço e dia; o Jaci faz o resto, um imóvel por envio, e devolve o comprovante local.
- **Arboviroses:** abre o painel já logado, preenche unidade, agente, bairro, rua, número, complemento, data e rádio Trabalhado/Fechado. Recusa, criadouros, controle mecânico/alternativo e observações continuam manuais.
- **SissOnline:** abre a Ficha de Visita Domiciliar já logada, adiciona o profissional responsável, inclui cada morador pelo CNS, preenche turno, microárea, tipo de atendimento, desfecho e motivo, adiciona à grade e salva a ficha.
- **Agenda:** o Jaci busca no SISS a agenda dos profissionais escolhidos e junta os compromissos na Agenda do Jaci. A seleção fica guardada no dispositivo e a busca não apaga meses antigos.
- **Cadastros:** a base do SISS vem de **três arquivos obrigatórios** do Power BI — **Cadastro Análise Detalhada** (identificação, endereço, microárea e vínculo), **Informações Questionário Auto Referido** (condições declaradas) e **Usuário Saúde Análise Detalhada** (atendimentos, procedimentos e equipe) — mais o relatório de **Duplicidades** para unificação. O Acompanha Digital e o Cadastro Clínico cruzam os três pelo CNS e pelo número do cadastro.
- **Caminho do Power BI:** `BI → Relatórios Power BI → Relatório de Cadastros Individuais`. O menu de exportação fica sempre no **mesmo lugar, no canto direito**, e o arquivo gerado repete o mesmo nome a cada exportação; por isso o Jaci identifica o conteúdo pelo cabeçalho, não pelo nome. Para o terceiro arquivo, marcar **NÃO** no filtro de **óbitos** antes de exportar. O botão de voltar usual fica no **topo direito**.
- O SissAuto **não guarda a senha**: a sessão é aberta pelo cofre do Jaci ou pelo navegador do usuário.
- O motor do SissAuto é único e compartilhado com a extensão.
- Retomada após postback, com cursor salvo; progresso, log e resumo final.
- Nenhuma escrita no SissOnline ou nas Arboviroses sem revisão e confirmação humana.
- Credenciais ficam cifradas no dispositivo, nunca em texto no repositório, no log ou no backup clínico.
- O conector é opcional; o programa funciona sem ele.

**O arquivo `plano.json` (v3) é o contrato técnico de retaguarda com o SissAuto**, usado quando a ponte automática não está disponível. O Jaci gera o mesmo formato que o Acompanha Digital exporta e o MaicoAuto consome, mas o fluxo normal dispensa o arquivo: o programa preenche o site diretamente.

```json
{
 "versao": 3,
 "alvo": ["arboviroses"],
 "profissional": "Nome completo do agente",
 "microarea": "06",
 "bairro": "Novo Horizonte",
 "unidade": "CLÍNICA DA FAMÍLIA ALMERINDA CHAVES",
 "dias": [
  { "data": "24/11/2026",
    "pessoas": [
      { "cns": "706007347105742", "nome": "…", "rua": "Armando Semence",
        "numero": "140", "complemento": "", "status": "realizada", "acompanhamento": [] }
    ] }
 ]
}
```

- **Um arquivo por bairro**: o formulário oficial aceita um bairro por envio; seleções com vários bairros geram um plano para cada.
- **Um imóvel por envio**: moradores da mesma casa não duplicam o registro; o SissAuto mantém a pessoa para o SissOnline.
- **Situação**: `realizada` vira **Trabalhado**; `nao` vira **Fechado**. Recusa, criadouros, controle e observações seguem manuais.
- **Dados fixos** (agente, unidade oficial, **bairro de atendimento obrigatório** e microárea) ficam em **Configurações → Integrações → Preenchimento do site oficial**; o bairro de cada casa vem da ficha. O bairro de atendimento não é opcional: ele é exigido no Acompanha Digital e é o que permite enviar as visitas às Arboviroses.
- **Sem unidade válida o robô não começa**: o motor casa a opção do `select#unidade` e para como erro estrutural antes de qualquer envio.
- O arquivo não contém senha, diagnóstico ou dado clínico além do necessário ao preenchimento.

**Caminho verificado no site oficial (24/11/2026).** Testado ao vivo com a conta de homologação; é este o trajeto que o produto precisa repetir:

| Etapa | O que acontece | Como reconhecer |
|---|---|---|
| 1. URL oficial | Abre o Web App `script.google.com/a/macros/jundiai.sp.gov.br/s/…/exec` | Sem sessão, redireciona para `jundiai.ssoone.com/GetLoginPage` |
| 2. Login SSO | Formulário “Webmail JUNDIAI” | `input[name=username]`, seletor de domínio (**precisa ser `@jundiai.sp.gov.br`**; o padrão é outro) e `input[type=password]` |
| 3. Volta do Google | `google.com/a/jundiai.sp.gov.br/acs` → `accounts.google.com` → `script.google.com` | A sessão Google do domínio é estabelecida e a página do App Script carrega |
| 4. Formulário | O formulário **não está no documento de topo**: vive em iframes aninhados | topo `script.google.com` → `…-0lu-script.googleusercontent.com/userCodeAppPanel` → iframe `userHtmlFrame` (o form real) |
| 5. Campos | Preencher unidade, agente, bairro, rua, número, complemento, data e situação | `select#unidade` (37 opções, sem a opção-placeholder) · `input#agente` · `input#bairro` · `input#rua` · `input#numero` · `input#complemento` · `input#data` (`yyyy-mm-dd`, exibe `dd/mm/aaaa`) · rádios **Trabalhado** / **Fechado** / **Recusa** |
| 6. Enviar | Botão `Enviar` dispara um **`alert`/`confirm` nativo** e depois limpa parte do formulário | O “Ok” não está no DOM; com o formulário limpo em rua/número/rádios e contexto preservado, o envio foi aceito |
| 7. Repetição | Uma casa por envio; contexto (unidade/agente/bairro/data) permanece | Moradores da mesma casa não podem gerar dois envios |

Regras aprendidas no teste real:
- **Aninhamento de frames**: qualquer automação precisa procurar o formulário no frame `userHtmlFrame`; o topo é inacessível ao script da página.
- **Setters nativos + eventos** `input`/`change` são obrigatórios; `input[type=date]` não aceita digitação tecla a tecla.
- **Unidade**: casar o texto da `<option>` (normalizado, sem acento); se não casar, o robô para antes de enviar.
- **Diálogo nativo**: precisa ser interceptado ou aceito; sem isso a página congela e a sonda pendura.
- **Campos manuais**: criadouros (3 caixas), controle mecânico/alternativo, visita de ACE, observações e **Recusa** nunca são preenchidos pelo robô.
- **Duplicidade é irreversível** pelo formulário: não existe exclusão; o cuidado é deduplicar antes.
- **Sem unidade e sem login, nada começa**; a falha é explícita e não tenta em loop.

**Registro do teste real (24/11/2026).**
- **Arboviroses:** envio aceito com o alerta “Registro inserido com sucesso.” para **Armando Semence, 140 — Novo Horizonte**, unidade **CLÍNICA DA FAMÍLIA ALMERINDA CHAVES**, situação **Trabalhado**. O endereço é o mesmo da casa usada nos dados de exemplo.
- **SissOnline:** Ficha de Visita Domiciliar **189704**, data 24/11/2026, profissional **MAYCON MARQUES DOS REIS MELLO** (CNS 705001674139859, CBO 515105, CNES 976873, INE 0002477637, ESF ALMERINDA III), microárea 06, turno Manhã, tipo Domicílio, desfecho Visita realizada, motivo Visita Periódica, com três moradores: ISABELLY (CNS 706007347105742), GUILHERME (700507352716254) e GISELE (705809497228935). Resultado: “Operação realizada com sucesso!”.
- **Seletores da ficha:** profissional em `#uProfissionalResponsavel_txtResponsavelSearch` (confirmar com `processSmartInput` + `activateCurrentSmartInputMatch` e `SalvarProfissionalSelecionado`); morador por `#grdVisitas_Table_DataTableButtonAdd`, CNS em `#txtCartaoSUS` + `blur`; **Salvar** da etapa 2 chama `visitasLib.ConfirmarGrid`; **Salvar** da etapa 1 persiste a ficha.
- **Busca de pessoa:** modal `SearchPessoa_txtNumero` com `PesquisarUsuario()`, abas CPF/RG/CNS/Nome/Prontuário/Nº Cidadão.
- **Agenda:** as agendas de **Fernanda Torres Albino** (médica) e **Mariana Chults Travagín Juliano** (enfermeira), da Equipe Ipê, são as referências visuais da seleção múltipla.
- **Cadastros:** o caminho **BI → Relatórios Power BI → Relatório de Cadastros Individuais → Exportar dados → Exportar** gera o `.xlsx` que o Jaci lê; os recortes usados no protótipo vieram de `dados11.zip`.


### 9.7 Dimensionamento

- Método **WISN/WPSN**, Parecer Normativo **COFEN 1/2024**.
- Importação da planilha oficial e dos relatórios de procedimentos.
- Dez grupos WISN; separação entre enfermeiros e técnicos.
- Janelas: ano escolar, últimos 12 meses e período anualizado.
- Tempos, atividades indiretas, ausências, quadro atual e imunizações.
- Exportação das abas oficiais em Excel.
- Não usa dados de pacientes.

### 9.8 Acompanhamento de Consultas

- Colar o texto do relatório da prefeitura e parsear.
- Filtros por situação, ordenações, cópia em TSV e impressão.
- Persistência em IndexedDB com fallback para localStorage.
- Nada é enviado para servidor.

### 9.9 Cadastro Clínico

- Ficha completa, território (ruas × equipes) e funcionamento da unidade.
- Dados cifrados localmente (AES-GCM na versão atual).
- OCR e importação por URL, quando o usuário aciona.
- Busca por regras e tolerância a acentos.
- Links de WhatsApp apenas quando o usuário clica.

---

## 10. Estratégia offline, dados e integrações

### 10.1 Camadas

| Camada | O que é | Quando usa internet |
|---|---|---|
| **0. Base local** | IndexedDB para dados; localStorage para preferências | Nunca |
| **1. Arquivos** | Importação/exportação JSON, CSV, XLSX, PDF e impressão | Nunca |
| **2. Extensão** | Ponte com SissOnline/SissAuto no navegador | Só quando o usuário abre o site |
| **3. Companion Android** | Telefone Chamador: ligações, transcrição e gravação | Nunca (modelo offline) |
| **4. Backup opcional** | Google Drive appDataFolder, cifrado | Só quando o usuário manda |

### 10.2 Política de internet

- O programa **abre e funciona sem rede**.
- Nenhuma chamada de telemetria, analytics, anúncio ou “verificação de licença”.
- A internet só é usada em ações explícitas: abrir WhatsApp, capturar SissOnline, importar URL, backup no Drive, atualizar modelo de transcrição.
- Toda ação externa mostra o que será enviado e para onde.
- Se a rede falhar, o trabalho local continua e a ação externa fica pendente.

### 10.3 Formatos de importação

- **BI/e-SUS**: arquivo ou texto colado; CNS, CPF, nome, nascimento, endereço, equipe, telefone.
- **Acompanhamento de Consultas**: texto do relatório da prefeitura.
- **Acompanha Digital / Caderno / Visita em Dia**: backup JSON próprio.
- **Planilhas**: XLSX/CSV com mapeamento de colunas.
- **SissOnline**: AG0005.
- **SISS — Power BI**: **três arquivos obrigatórios** em `.xlsx` — **Cadastro Análise Detalhada**, **Informações Questionário Auto Referido** e **Usuário Saúde Análise Detalhada** (óbitos = **NÃO**) — mais **Duplicidades** quando existir. Também `.csv`, `.tsv` e `.txt` exportados por outros programas. O menu de exportação fica sempre no mesmo lugar e o nome do arquivo se repete; o Jaci confere o cabeçalho e junta os três no Acompanha Digital/Cadastro Clínico. O protótipo abre os recortes de `dados11.zip` (TSV com tabulação, UTF-8) e confere as colunas antes de importar.
- **Backup do Jaci**: arquivo cifrado `.jaci` (JSON + anexos + manifesto).

### 10.4 SissOnline e Arboviroses: um cofre, três usos

O mesmo cofre local atende:
- **Acompanhamento de Consultas** — capturar AG0005 e acompanhar consultas.
- **Visitas por endereço e dia** — enviar o relatório de Visita Domiciliar ao SissOnline.
- **SissAuto** — preencher visitas no SissOnline e inserir dados do Acompanha Digital nas Arboviroses, sem arquivo intermediário obrigatório.

Regras:
- Um login SissOnline compartilhado; um login separado para as Arboviroses.
- Credenciais e desafio ficam cifrados no dispositivo, fora do backup clínico e dos logs.
- A captura acontece sempre dentro da janela escolhida; “manter atualizado” não apaga meses antigos.
- Log por execução, com data, intervalo e totais.
- Falha de sessão pede novo login; não tenta em loop.
- O SissAuto nunca armazena a senha e nunca salva sozinho no site oficial.
- O conector é opcional; o programa funciona sem ele.
- Sem login configurado, o envio fica bloqueado com explicação e atalho para Configurações → Integrações.
- O envio gera o **`plano.json` v3** por bairro e o entrega ao SissAuto; nenhum campo do formulário é digitado à mão de novo.
- O preenchimento é revisável antes de começar: o usuário vê unidades, imóveis, pessoas e situações no modal **Revisar preenchimento**.

### 10.5 WhatsApp e SMS

- WhatsApp direto: o app monta a mensagem e abre o link `wa.me`; o usuário confirma.
- **Grupos**: a conversa é somente WhatsApp; o Avisador CF2A prepara e envia, com histórico e memória no Jaci.
- Contas múltiplas: cota, prioridade e rotação.
- Consentimento e janela são verificados antes de montar a fila.
- SMS local via OpenSMS quando configurado; sem servidor na nuvem.
- Nenhum envio em massa sem revisão.
- O Jaci não tem chat interno: ler e registrar histórico é diferente de conversar.

### 10.6 Google Drive (opcional)

- Escopo mínimo (`drive.appdata`), pasta do app.
- Backup cifrado; a chave não vai para a nuvem.
- Sincronização por operações, com resolução de conflito.
- O usuário pode desligar a qualquer momento.
- Sem login obrigatório; sem Drive, o app é completo.

### 10.7 Companion Android

O **Telefone Chamador** continua sendo um app Android separado, porque discador, gravação e transcrição dependem de APIs do sistema. A integração é por arquivo local:

- exportar contatos/ligações/transcrições selecionadas;
- importar no Jaci como anexo da ficha ou linha do tempo;
- nunca sincronizar a agenda telefônica inteira sem escolha.

Isso preserva a função sem transformar o Jaci em um app Android de discagem.

---

## 11. Segurança, privacidade e governança

### 11.1 Princípios

1. **Minimização**: só o dado necessário para o cuidado.
2. **Finalidade**: comunicação, acompanhamento e gestão; nada de uso comercial.
3. **Transparência**: o usuário vê o que está guardado, onde e por quê.
4. **Controle**: exportar, corrigir, arquivar e apagar quando cabível.
5. **Segurança desde o desenho**: criptografia, bloqueio, auditoria e backup.

### 11.2 Proteção no dispositivo

- Dados em IndexedDB cifrados com chave derivada de senha/dispositivo (AES-GCM 256).
- Preferências em localStorage sem dado clínico.
- Bloqueio de tela por senha, PIN ou biometria do sistema; tempo configurável.
- Sessão expira por inatividade; o estado é preservado.
- Anexos e backups também cifrados.
- Chave nunca é gravada em texto no projeto; fica no cofre do sistema quando disponível.
- **Cofre de credenciais separado do backup clínico**: login do SissOnline e login das Arboviroses cifrados no dispositivo; o SissAuto nunca recebe senha persistida.

### 11.3 Papéis e permissões

| Papel | Pode |
|---|---|
| **ACS/Profissional** | Ver e editar suas pessoas, agenda, visitas e mensagens; sem configuração global |
| **Coordenação** | Ver toda a equipe, relatórios, importações e configurações de comunicação |
| **Administração local** | Equipe, permissões, backup, restauração e auditoria |
| **Leitura** | Consultar ficha e relatórios, sem editar |

Permissões são por workspace; trocar de unidade não herda acesso.

### 11.4 Auditoria

Registrar, no mínimo:
- criação, edição e unificação de pessoa;
- alteração de agenda, visita e classificação;
- importação e aplicação de dados;
- envio, falha e reenvio de mensagem;
- envio ao SissOnline e às Arboviroses, com seleção e confirmação;
- alteração de credenciais e teste de conexão;
- aceite de termos, com versão e data;
- backup, restauração, exportação e exclusão;
- mudança de permissão e configuração sensível.

A trilha mostra ator, data/hora, antes e depois. Não é um relatório de vigilância; é defesa do profissional e do paciente.

### 11.5 Retenção e arquivamento

- Pessoa inativa há muito tempo pode ser arquivada, não apagada.
- Histórico de visitas e mensagens permanece enquanto a pessoa existir.
- Backups antigos seguem a política definida pela equipe.
- Exclusão definitiva só por administração, com confirmação e registro.
- “Limpar dados locais” mostra o que será perdido e exige backup recente.

### 11.6 LGPD e consentimento

- Base legal e finalidade documentadas na política de privacidade.
- Consentimento de comunicação separado do consentimento de cuidado.
- **Termos e condições** com três abas, versão (`1.0`), aceite explícito e data; nova versão exige novo aceite.
- Registro de origem, data, canal e revogação.
- Dados sensíveis de saúde tratados com acesso restrito.
- Sem transferência internacional por padrão; Drive é escolha explícita.
- Encarregado/canal de contato visível em “Sobre”.

### 11.7 Superfícies externas

- **Extensão**: permissões mínimas por site; sem leitura de outras abas; log de execução.
- **Android**: dados no sandbox do app; transcrições e gravações com retenção configurável.
- **WhatsApp**: o app não lê conversas; monta, envia pelo Avisador e registra o que o usuário confirmou. Grupos têm histórico, não chat interno.
- **SissOnline e Arboviroses**: credenciais no cofre do dispositivo, compartilhadas entre os módulos do mesmo usuário e nunca entre usuários; o SissAuto não guarda a senha.

### 11.8 O que o Jaci não é

- Não é prontuário eletrônico oficial, sistema do SUS ou substituto do e-SUS.
- Não é dispositivo médico, não diagnostica, não prescreve, não decide risco ou internação.
- Não é canal de emergência.
- Não é serviço governamental; é um organizador local independente.
- As sugestões de agenda e classificação são apoio administrativo; a decisão final é do profissional.

---

## 12. Experiência e sistema visual

### 12.1 Linguagem

**Papel creme, verde profundo, terracota.** A referência é editorial: um caderno de campo bem impresso, com tipografia serifada nos títulos e sans-serif no corpo. Nada de azul corporativo genérico, gradiente roxo ou ícone de “dashboard”.

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| Papel | `#F6F1E7` | `#141A17` | Fundo |
| Papel profundo | `#EDE4D3` | `#1D2521` | Cartões e campos |
| Tinta | `#1E2A24` | `#F2EBDD` | Texto |
| Verde | `#174A3A` | `#7FB79F` | Ação primária, marca |
| Terracota | `#B4552D` | `#E08A5F` | Destaque, alerta |
| Âmbar | `#B07A1E` | `#E0B25C` | Pendência |
| Linha | `#DED3BF` | `#2E3A33` | Bordas |

Três paletas: **verde** (padrão), **terracota** e **azul**. A paleta muda acentos e gráficos; o papel e a hierarquia permanecem.

### 12.2 Tipografia

- Títulos: **DM Serif Display**, com tamanho generoso e entrelinha curta.
- Corpo: **Source Sans 3**, 15–16 px, entrelinha 1.5.
- Números e tabelas: Source Sans 3 com `font-variant-numeric: tabular-nums`.
- Rótulos: caixa alta, 11–12 px, tracking leve.
- Nada de texto abaixo de 12 px em conteúdo clínico.
- **Na primeira abertura**, o usuário escolhe **Editorial** (títulos com serifa) ou **Direta** (títulos e corpo na mesma sans) e o tamanho **Pequeno**, **Médio** ou **Grande**; a prévia da ficha muda na hora.
- A escolha fica no dispositivo e pode ser alterada em **Configurações → Aparência**; o tamanho base vai de 14 a 18 px.

### 12.3 Componentes

- **Cartões** com borda fina, raio 12–16 px, sombra quase imperceptível.
- **Tags** de status com cor semântica e texto; nunca só cor.
- **Chips** de filtro com estado ativo claro.
- **Abas** com sublinhado e ícone; a aba ativa é óbvia.
- **Gavetas** para detalhe sem perder o contexto.
- **Modais** para decisões e formulários longos, com foco preso.
- **Toasts** para confirmação; nunca para erro crítico.
- **Estados vazios** com uma frase e uma ação.
- **Esqueletos** apenas quando a leitura for assíncrona; no local-first, evitar espera artificial.

### 12.4 Movimento

- Transições de 150–220 ms; nada de animação decorativa longa.
- Respeitar `prefers-reduced-motion`.
- A gaveta desliza; o modal aparece com fade curto; a página entra com 8 px de deslocamento.
- Foco visível em todos os controles.

### 12.5 Acessibilidade

- Contraste mínimo AA; texto grande AAA quando possível.
- Alvos de toque de 44 × 44 px no celular.
- Navegação completa por teclado; `Esc` fecha; foco retorna ao gatilho.
- `aria-label` em ícones sem texto; `aria-current` na navegação.
- Formulários com label visível, ajuda e erro associados.
- Tabelas com cabeçalho e resumo; gráficos com equivalente textual.
- Não depender de cor para status.
- Zoom de 200% sem perda de função.

### 12.6 Voz e escrita

- Verbo no infinitivo ou imperativo curto: “Agendar visita”, “Concluir”, “Unificar”.
- Uma frase explica o que vai acontecer quando a ação é sensível.
- Erro: o que aconteceu + o que fazer. Ex.: “Não foi possível abrir o arquivo. Ele pode estar protegido por senha. Escolha outro arquivo.”
- Sucesso: confirmação específica. Ex.: “Visita de Maria concluída. Próximo marco em 22/12/2026.”
- Nunca culpar o usuário; nunca usar “inválido” sem dizer o critério.

### 12.7 Impressão

- Ficha, visita e relatório em A4.
- Cabeçalho com unidade, período, profissional e data de emissão.
- Rodapé com página e “documento local — não substitui prontuário oficial”.
- Preto e branco legível; cores apenas como reforço.
- Gráficos com tabela equivalente.

---

## 13. Roadmap de implantação

### Fase 0 — Fundação e protótipo (concluída)

- Pesquisa dos programas, manuais e regras.
- Plano de produto e arquitetura.
- Protótipo navegável offline, com dados de demonstração.
- Termos bloqueantes na primeira abertura, com aceite versionado, e escolha de tipografia e tamanho de texto.
- Integrações SissOnline/Arboviroses, visitas por endereço e dia, grupos com presença e conversas somente WhatsApp.
- Testes de navegação, formulários, busca, tema, bloqueio, importação, onboarding e visitas por endereço e dia.

**Saída:** decisão de escopo e validação visual com o usuário.

### Fase 1 — Núcleo local

- Workspace, profissionais, equipes e microáreas.
- Pessoa, Cadastro, aliases, busca e Ficha 360.
- Unificação de cadastros com auditoria.
- Importação de BI e backup dos apps atuais.
- Persistência local cifrada, bloqueio e backup.
- Faxina de cadastros.

**Saída:** uma base real migrada, sem duplicatas, com ficha completa e backup restaurável.

### Fase 2 — Agenda e visitas

- Motor de agenda com capacidade, travas, recorrência e exceções.
- Semana/mês/dia, conflitos, “sem vaga” e remanejamento.
- Visitas, questionário, classificação Savassi/AD1.
- Plano de 180 dias, `notBefore`, horizonte de 90 dias.
- Marco do Caderno de Cuidado e linhas de cuidado.
- Livro de visitas por endereço e dia, com dias salvos e envio por canal.
- Impressão da visita.

**Saída:** uma semana real de trabalho feita inteiramente no Jaci, sem planilha paralela.

### Fase 3 — Comunicação

- Campanhas, modelos, regras e conversas.
- Consentimento, janela 08h–19h, cotas e rotação.
- Memória de avisos, reenvio e falhas.
- WhatsApp direto, SMS OpenSMS opcional.
- Relatórios de comunicação.

**Saída:** uma campanha real enviada com consentimento e histórico conferido.

### Fase 4 — Gestão e integrações

- Catálogo de relatórios e Faxina.
- Central de dados e histórico de importações.
- SissOnline AG0005, relatório de Visita Domiciliar e SissAuto.
- Arboviroses: cofre de login, abertura oficial e inserção assistida.
- Território.
- Dimensionamento WISN/WPSN.
- Integração com o companion Android.

**Saída:** rotina mensal de gestão e uma captura SissOnline sem retrabalho.

### Fase 5 — Endurecimento e distribuição

- Testes de acessibilidade e teclado.
- Testes de volume (milhares de pessoas).
- Impressão, CSV e PDF em diferentes máquinas.
- Política de privacidade, termos e aviso legal.
- Empacotamento MSIX/WebView2 e PWA.
- Migração assistida e treinamento curto.

**Saída:** versão 1.0 instalável, com backup testado e manual de operação.

### Pacote alfa (MSIX 0.1.0.6)

O primeiro artefato Windows foi gerado em **25/11/2026**:

- **Host:** WinForms + WebView2 (`MSIX/src/Launcher.cs`), com o site local mapeado em `https://app.jaci.local`, perfil em `%LOCALAPPDATA%\wavizo\Jaci\WebView2` e o host `jaciHost.GetAppVersion()` para o rodapé.
- **Identidade provisória:** `wavizo.Jaci`, Publisher `CN=57BB464E-553F-45B6-A4ED-B253157408EB`, x64, versão `0.1.0.6`.
- **Assets:** logos 44, 150, 310×150, splash e StoreLogo na identidade do Jaci (`MSIX/make-assets.ps1`).
- **Build:** `MSIX/Build-MSIX.ps1` copia o protótipo, troca a base real por um stub vazio, carimba a versão, compila com `csc.exe`, empacota com `makeappx.exe` e assina com um certificado de desenvolvimento já confiável em `LocalMachine\TrustedPeople` — a mesma solução dos outros programas. O `devcert.pfx` fica como reserva e não é versionado.
- **Pacote vigente:** `entregas/windows/Jaci_0.1.0.6_x64.msix` (cerca de 905 KB), assinatura válida. As versões anteriores ficaram em `entregas/windows/arquivo/`.
- **Privacidade:** a base real de 16.000 cadastros **não entra no MSIX**; o pacote leva apenas um stub com `LARGE_BASE_META.total = 0`.
- **Teste do artefato:** instalado com `Add-AppxPackage`, aberto pelo `shell:AppsFolder` e com a janela do Jaci confirmada. Antes de cada novo envio, repetir o teste no MSIX final, não só no fonte.

Para gerar outra versão: subir `$version` no `Build-MSIX.ps1`, rodar o script, mover o MSIX anterior para `entregas/windows/arquivo/` e manter o novo na raiz.

### Stack recomendada para produção

- **Frontend:** React 19 + TypeScript + Vite, como nos projetos atuais, ou vanilla modular se a prioridade for simplicidade extrema.
- **Dados:** IndexedDB (Dexie) com criptografia; localStorage apenas para preferências.
- **Offline:** service worker e assets locais; sem CDN.
- **Windows:** host WinForms + WebView2, empacotado em MSIX.
- **Android:** PWA instalável primeiro; companion nativo apenas para telefonia.
- **Testes:** Vitest para regras; Playwright ou CDP para fluxos; dados de demonstração fixos.

O protótipo atual é vanilla para abrir com dois cliques, sem build. A produção pode adotar React sem mudar o desenho ou as regras.

---

## 14. Critérios de aceite

### 14.1 Produto

- [ ] As nove áreas abrem sem erro e sem tela vazia injustificada.
- [ ] A busca encontra por nome, Cadastro, CPF, CNS e nascimento.
- [ ] A lupa vira X e limpa a busca; o “?” abre a ajuda.
- [ ] A ficha abre em no máximo dois cliques a partir de qualquer resultado.
- [ ] A lista de cadastros mantém a pessoa aberta visível.
- [ ] Nenhuma pessoa entra duas vezes por engano; quando entra, a unificação resolve sem perder histórico.
- [ ] Nenhum cadastro novo duplica uma pessoa existente sem confirmação.
- [ ] Unificar preserva eventos, visitas, mensagens e auditoria.
- [ ] A agenda mostra os sete dias em 1366 px, sem corte.
- [ ] Conflito, trava, `notBefore`, capacidade e “sem vaga” são visíveis.
- [ ] Visita concluída atualiza ficha, agenda e relatório.
- [ ] Aviso respeita consentimento, janela e cota.
- [ ] Os termos abrem bloqueantes na primeira execução, com três abas roláveis, “Quero sair” e “Eu concordo”; não fecham por X, `Esc` ou clique fora.
- [ ] O aceite e a versão dos termos persistem no dispositivo; nova versão pede novo aceite.
- [ ] A primeira abertura permite escolher tipografia e tamanho, com prévia imediata e persistência local.
- [ ] Um mesmo login SissOnline atende Acompanhamento de Consultas, visitas e SissAuto.
- [ ] O login das Arboviroses fica no cofre local, é testável e nunca é guardado pelo SissAuto.
- [ ] Visitas são registradas por endereço e dia, inclusive datas passadas, com busca por rua, marcação realizada/não realizada e “Salvar o dia” local.
- [ ] Dias salvos mostram o que já foi enviado ao SISS e às Arboviroses e permitem enviar um canal sem apagar o outro.
- [ ] O envio ao SISS/Arboviroses só acontece após seleção de dias e confirmação humana.
- [ ] O envio gera o `plano.json` v3 por bairro, com CNS, rua, número, data e situação, sem senha e sem duplicar imóvel.
- [ ] O envio atualiza a visita, a ficha, o histórico de sincronização e o log.
- [ ] Grupos podem ser listas de acompanhamento individual, sem encontro; o formato coletivo permite ocorrência por dias fixos ou datas específicas e presença por encontro.
- [ ] Gestantes, bebês e domiciliados exibem a regra do Caderno/Visita em Dia na gaveta do grupo, sem presença coletiva quando são listas.
- [ ] Conversas de grupo são somente WhatsApp, com Avisador CF2A e sem composer interno.
- [ ] Relatório imprime e exporta CSV com acentos corretos.
- [ ] Tema, paleta, bloqueio e backup funcionam offline.
- [ ] Nenhum dado sai do dispositivo sem ação explícita.

### 14.2 Técnico

- [ ] `node --check` em todos os arquivos JS.
- [ ] Nenhum erro no console em nenhuma página.
- [ ] Nenhuma dependência de CDN ou internet.
- [ ] Persistência local com try/catch para `file://`.
- [ ] Foco, teclado, `aria` e contraste verificados.
- [ ] Layout testado em 1920, 1440, 1366, 1024 e 390 px.
- [ ] Onboarding e visitas por endereço passam no teste automatizado sem erro de console.
- [ ] Backup restaurado em uma cópia limpa.
- [ ] Base de teste com milhares de pessoas sem travar a lista.

### 14.3 Conteúdo

- [ ] Nenhuma função dos programas mapeados ficou de fora.
- [ ] Regras do Caderno, Visita em Dia, Horizonte, Avisador, SissOnline, Arboviroses e Dimensionamento estão documentadas e testáveis.
- [ ] O texto dos termos cobre uso, responsabilidades, privacidade e direitos, em linguagem clara.
- [ ] O texto não promete diagnóstico, prescrição ou emergência.
- [ ] Datas e horários seguem o padrão brasileiro.
- [ ] O Cadastro é chamado sempre pelo mesmo nome.

---

## 15. O protótipo

### 15.1 Como abrir

1. Abra `C:\APPS\Jaci\prototipo\index.html` com dois cliques.
2. Não precisa de servidor, instalação ou internet.
3. As fontes estão em `prototipo\fonts`; o app funciona offline.

### 15.2 O que está pronto

- Nove páginas: Hoje, Agenda, Cadastros, Visitas, Grupos, Avisos, Relatórios, Gestão e Configurações.
- Ficha 360 com cinco abas.
- Busca global com lupa/X, ajuda e navegação por teclado.
- **Agenda semanal completa, mensal e detalhe de evento**, com o cartão **Agendas do SISS**: seleção múltipla de profissionais, Fernanda e Mariana marcadas por padrão, busca no SissOnline e selo SISS em cada compromisso importado.
- **Cadastros com a Base do SISS**: os **três arquivos obrigatórios** do Power BI (Cadastro Análise Detalhada, Informações Questionário Auto Referido e Usuário Saúde Análise Detalhada com óbitos = NÃO), o relatório de Duplicidades, os formatos aceitos e o caminho do Power BI, além da importação com conferência.
- Formulários de cadastro, agendamento, visita, grupo, campanha, modelo, importação, unificação e configurações.
- **Termos bloqueantes na primeira abertura**, com três abas, rolagem interna, “Quero sair” e aceite versionado.
- **Primeira apresentação** com tipografia Editorial/Direta e tamanho Pequeno/Médio/Grande, com prévia da ficha.
- **Configurações → Integrações** com login compartilhado do SissOnline, login das Arboviroses, dados do **Preenchimento do site oficial** (agente, unidade oficial, **bairro de atendimento obrigatório** e microárea), testes, status e abertura do painel.
- **Configurações → Perfil** sem telefone e sem e-mail pessoais; os números de WhatsApp ficam em **Comunicação → Contas e canais**.
- **Visitas por endereço e dia**: data livre (inclusive passada), busca por rua/número/morador, marcação realizada/não realizada por casa, “Salvar o dia” local e **Dias salvos** com envio por canal e selos de enviado.
- **Preenchimento direto**: “Preencher e abrir Arboviroses” e “Enviar e salvar no SISS” executam o fluxo sem pedir arquivo ao usuário; a tela de revisão mostra imóveis, moradores e situação antes de começar.
- **Plano do SissAuto** mantido como retaguarda técnica: `plano.json` v3, um arquivo por bairro, com prévia, download e cópia; dados fixos em Configurações → Integrações.
- **Caminho verificado** do formulário oficial documentado na tela e no plano, com seletores e camadas de iframe.
- **Grupos e listas** com dois formatos: lista de acompanhamento individual (sem encontro) e encontros coletivos com ocorrência, presença e regra do Caderno; conversa somente WhatsApp.
- **Sem rota e sem organizar rota**: o campo não pede mapa, ordem de paradas ou distância; cada trabalhador conhece as poucas ruas do território.
- Central de dados com BI, SissOnline, planilhas e backup.
- Relatórios com visualização, impressão e CSV.
- Tema claro/escuro, três paletas, bloqueio de tela e backup.
- Dados de demonstração fixos na semana de **23 a 29/11/2026**, com “hoje” em **24/11/2026**.

### 15.3 Dados de demonstração e base real

- 12 pessoas de demonstração, com Cadastro, CNS, CPF, endereço, equipe e alertas.
- 39 compromissos na semana, sendo 12 da agenda buscada no SISS para Fernanda e Mariana.
- 10 visitas em estados diferentes.
- 6 grupos e listas com participantes, formato individual ou coletivo e presença apenas no coletivo.
- 6 campanhas/modelos/regras/conversas, com grupos somente WhatsApp.
- 15 relatórios em sete categorias.
- Importações e integrações de exemplo, incluindo SissOnline conectado, Arboviroses conectado e os três arquivos da base do SISS.

**Base real de teste:** `tools/importar-base-real.js` lê os relatórios TSV/TXT de cadastro, saúde, cidadão e óbito das pastas informadas — por padrão `C:\APPS\Banco de dados` e `C:\Users\Maycon\Downloads\Dados varios formatos\TXT` — e gera `prototipo/js/data-people-large.js` com **16.000 cadastros reais**, unidos por CNS (inclusive várias linhas de CNS na mesma célula), CPF e nome + nascimento — a mesma regra do Cadastro Clínico e do Acompanha Digital. O importador reconhece o relatório pelo cabeçalho, entende arquivos UTF-8 e ANSI, usa o endereço do Cadastro Análise Detalhada, a equipe/microárea dos Cadastros Detalhados e as condições do Questionário e do Usuário Saúde; óbitos são excluídos. Nenhum nome, CNS, CPF, nascimento ou endereço é inventado.

O arquivo real contém dados pessoais: fica **fora do Git** (`.gitignore`), não é publicado e **não entra no pacote MSIX**. Para testar, use `index.html?base=grande` ou Configurações → Dados neste computador → **Testar com a base real**. A interface mostra 60 pessoas por vez e busca no computador; a troca para a base pequena é imediata.

Os dados vivem em memória; recarregar a página devolve a demonstração ao início. Preferências de aparência podem ser lembradas no dispositivo.

### 15.4 O que testar primeiro

1. Abra o protótipo sem `?intro=0`: leia os três termos, teste “Quero sair” e depois aceite.
2. Na apresentação inicial, alterne Editorial/Direta e Pequeno/Médio/Grande e veja a prévia da ficha.
3. Busque “Maria” e abra a ficha; troque as cinco abas e veja a linha do tempo.
4. Volte para Hoje e percorra a fila de ações do dia.
5. Na Agenda, veja o cartão **Agendas do SISS**, desmarque e remarque profissionais, alterne semana/mês e abra um evento.
6. Em Visitas, escolha o dia, filtre por rua, marque um endereço como realizado e outro como não realizado, clique em **Salvar o dia** e confira o dia em **Dias salvos**.
7. Selecione o dia salvo, use **Enviar ao SISS** e depois **Enviar às Arboviroses**; veja a revisão de imóveis, moradores e os selos de enviado.
8. Em Grupos, abra **Gestantes** e confirme que é lista individual sem presença; abra **Saúde mental** e registre presença/falta no encontro coletivo.
9. Em Avisos, crie uma campanha e veja a prévia; em um grupo, confirme que a conversa é somente WhatsApp.
10. Em Configurações → Perfil, confirme que não há telefone nem e-mail pessoais; em **Comunicação → Contas e canais**, veja os números de WhatsApp da equipe.
11. Em Configurações → Integrações, teste o SissOnline, confira o login das Arboviroses e o **bairro de atendimento obrigatório** do preenchimento.
12. Em Cadastros, abra **Base do SISS → Como buscar no SISS** e percorra os três arquivos, o filtro de óbitos = NÃO e a importação.
13. Em Relatórios, abra a Faxina e imprima/exporte.
14. Em Configurações, troque tema/paleta, reabra a apresentação e teste o bloqueio.
15. Em Gestão, importe o BI de exemplo e abra “Unificar” em Cadastros.

### 15.5 Limites conhecidos do protótipo

- Não grava dados clínicos entre recarregamentos; é uma demonstração de fluxo. Preferências de leitura, aceite dos termos e conclusão da primeira abertura ficam no dispositivo.
- Não envia WhatsApp de verdade; monta a mensagem e o link, e usa o Avisador CF2A como referência.
- **O protótipo demonstra o preenchimento direto**, mas o arquivo offline não abre a sessão do Google nem do SISS: o envio real é feito pela extensão MaicoAuto/SissAuto ou pela ponte do produto. Os dois testes reais de 24/11/2026 (Arboviroses e Ficha 189704) mostram o trajeto que a produção precisa repetir.
- **O `plano.json` v3 continua disponível** como retaguarda técnica e para conferência; ele não é mais uma etapa do uso diário.
- Não calcula o dimensionamento completo; mostra o fluxo e o resultado resumido.
- Não substitui os testes com uma base real e com os profissionais que vão usar.

---

## 16. Riscos e decisões abertas

### 16.1 Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| SissOnline mudar de layout | Captura e preenchimento quebram | Seletores versionados, testes de fumaça, aviso claro e modo manual |
| Arboviroses mudar URL ou login | Inserção assistida falha | URL oficial configurável, cofre local, abertura manual e revisão antes de salvar |
| Vazamento de credenciais | Acesso indevido ao SISS/Arboviroses | Cofre cifrado, fora do backup e dos logs, SissAuto sem senha e teste de conexão |
| Termos desatualizados ou não aceitos | Uso sem consentimento esclarecido | Modal bloqueante, versão, data, reabertura em Aparência e novo aceite |
| WhatsApp restringir links/contas | Avisos não saem | Consentimento, janela, cotas, SMS local e cópia manual |
| Base grande demais | Lista e relatórios lentos | Índices, paginação, virtualização e testes de volume |
| Perda da senha de backup | Dados irrecuperáveis | Aviso explícito, chave de recuperação impressa e teste de restauração |
| Migração dos apps antigos | Duplicatas e perda de histórico | Importador com conferência, aliases e unificação auditada |
| Escopo crescer demais | Nada fica pronto | Fases com critério de saída; Kuaa/Postinho/Diário fora |
| Uso indevido como prontuário | Risco legal e clínico | Aviso em todas as telas sensíveis e linguagem de organização |
| Múltiplos dispositivos | Conflito de dados | Backup primeiro; sincronização opcional depois, com resolução visível |

### 16.2 Decisões que o usuário precisa confirmar

1. **Nome**: Jaci é definitivo ou apenas provisório?
2. **Distribuição**: uso interno, Microsoft Store, PWA ou os três?
3. **Migração**: qual base real será a primeira a entrar?
4. **Google Drive**: backup apenas ou sincronização entre dispositivos?
5. **Android**: PWA agora e companion depois, ou app nativo completo?
6. **Perfis**: quem pode ver toda a equipe e quem vê apenas a própria agenda?
7. **Retenção**: por quanto tempo guardar visitas, mensagens e backups?
8. **Kuaa/Postinho/Diário/Cartão**: links em “Sobre” ou fora do produto?
9. **Idioma**: apenas pt-BR ou preparar para espanhol?
10. **Identidade visual**: manter papel/verde/terracota ou testar outra paleta?
11. **Credenciais**: quem pode ver e alterar os logins do SissOnline e das Arboviroses?
12. **Arboviroses**: manter a conta de homologação separada da produção e validar o fluxo real com a equipe?

### 16.3 Recomendações

- Manter **um aplicativo** com nove áreas, não uma suíte de janelas separadas.
- Começar pela **Fase 1** com uma base real pequena; a confiança vem da migração, não da tela bonita.
- Tratar **backup como parte do produto**, não como configuração avançada.
- Deixar **sincronização entre dispositivos para depois**; o risco de conflito é maior que o benefício inicial.
- Manter o **Telefone Chamador separado** e integrado por arquivo.
- Não incluir **Kuaa, Postinho, Diário e Cartão** na navegação clínica.
- Medir sucesso por: tempo para encontrar uma pessoa, tempo para registrar uma visita, avisos sem duplicidade e relatórios que fecham sem planilha.

---

## 17. Próximo passo

1. Revisar este plano com o usuário e fechar as decisões da seção 16.2.
2. Validar o texto dos termos e a apresentação inicial com quem vai usar o programa.
3. Testar o login real das Arboviroses e a inserção assistida do SissAuto com uma conta de homologação.
4. Escolher uma base real e fazer uma migração de teste na Fase 1.
5. Validar a Ficha 360, a agenda e a visitas por endereço e dia com quem usa o programa todos os dias.
6. Congelar o escopo da versão 1.0.
7. Transformar o protótipo em produto, mantendo o desenho e as regras.

> **Resumo em uma frase:** o Jaci é um caderno de cuidado local-first que trata cada pessoa uma única vez, mostra o dia como uma fila de ação e faz cadastro, agenda, visita, aviso, relatório e integrações falarem a mesma língua.

