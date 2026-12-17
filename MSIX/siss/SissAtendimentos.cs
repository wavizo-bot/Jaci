using Microsoft.Web.WebView2.Core;
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace AcompanhamentoConsultas
{
    /* Um relatório do PEC lido pelo Jaci. O texto é o CSV exportado pelo
       próprio Report Viewer do SissOnline — a mesma exportação que o menu
       "Exportar" oferece ao operador. */
    public sealed class JaciRelatorioArquivo
    {
        public string Codigo = "";   // AT0019, PC0004, AT0056
        public string Nome = "";     // nome do relatório no SISS
        public string Texto = "";    // CSV com cabeçalho
        public int Linhas;           // linhas de dados
        public string Erro = "";     // falha só deste relatório
        public string De = "";       // período realmente pedido (dd/MM/aaaa)
        public string Ate = "";
        public bool Vazio;           // o SISS abriu o relatório sem nenhuma linha
        public bool NaLista;         // conferência: o código aparece na lista de relatórios
    }

    public sealed class JaciRelatorioResultado
    {
        public bool Ok;
        public string Erro = "";
        public List<JaciRelatorioArquivo> Arquivos = new List<JaciRelatorioArquivo>();
    }

    /// <summary>
    /// Lê os relatórios de ATENDIMENTO do SissOnline que a agenda não mostra:
    ///   AT0019 — atendimentos com profissional, cadastro, CNS, CPF, nome,
    ///            data e procedimento;
    ///   PC0004 — procedimentos por período (sem o profissional);
    ///   AT0056 — pacientes admitidos (demanda espontânea): profissional,
    ///            nome, nascimento, situação e quantidade de procedimentos;
    ///   AT0008 — ficha de atendimentos (idade, sexo, CID, descrição);
    ///   AT0005 — pacientes atendidos por serviço;
    ///   AT0000 — listagem de agendamentos;
    ///   AG0042 — listagem de agendamentos com campo de observação (uma
    ///            linha em branco para anotar à mão no papel);
    ///   AG0030 — relatório simplificado de agendamento;
    ///   AG0012 — agendamentos da fila de espera.
    ///
    /// Cada consulta tem um número de cadastro e precisa aparecer na ficha
    /// do cadastro correspondente; essas três fontes alimentam tanto a página
    /// Consultas quanto o histórico de cada pessoa.
    ///
    /// Usa a MESMA janela oculta e o MESMO login por cartão/senha/desafio do
    /// resto do Jaci (herdado do Acompanhamento de Consultas).
    /// </summary>
    public static class JaciAtendimentosBridge
    {
        /* Código -> nome que o SISS mostra na lista de relatórios. */
        private static readonly string[][] Relatorios =
        {
            new[] { "AT0019", "AT0019" },
            new[] { "PC0004", "PC0004" },
            new[] { "PC0005", "PC0005" },
            new[] { "AT0056", "AT0056" },
            new[] { "AT0008", "AT0008" },
            new[] { "AT0005", "AT0005" },
            new[] { "AT0024", "AT0024" },
            new[] { "AT0016", "AT0016" },
            new[] { "AT0000", "AT0000" },
            new[] { "AG0042", "AG0042" },
            new[] { "AG0030", "AG0030" },
            new[] { "AG0012", "AG0012" }
        };

        private static void Logar(string mensagem)
        {
            Program.Step("atendimentos: " + mensagem);
        }

        /* "16/11/2026" -> DateTime; qualquer coisa estranha vira hoje. */
        private static DateTime DataBr(string valor)
        {
            DateTime data;
            if (DateTime.TryParseExact((valor ?? "").Trim(), "dd/MM/yyyy",
                System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.None, out data))
            {
                return data;
            }
            return DateTime.Today;
        }

        public static string Capture(string cartao, string senha, string desafio,
            string dataInicial, string dataFinal, string codigos, string unidade,
            out JaciRelatorioResultado resultado)
        {
            return Executar(cartao, senha, desafio, dataInicial, dataFinal, codigos,
                unidade, false, out resultado);
        }

        /* Conferência rápida: entra no SissOnline, abre /Relatorios e diz
           quais códigos aparecem na lista da conta. Não gera relatório
           nenhum, então responde em segundos em vez de baixar todos. */
        public static string Listar(string cartao, string senha, string desafio,
            string codigos, out JaciRelatorioResultado resultado)
        {
            return Executar(cartao, senha, desafio, "", "", codigos, "", true,
                out resultado);
        }

        private static string Executar(string cartao, string senha, string desafio,
            string dataInicial, string dataFinal, string codigos, string unidade,
            bool somenteLista, out JaciRelatorioResultado resultado)
        {
            resultado = new JaciRelatorioResultado();

            if (string.IsNullOrWhiteSpace(cartao) || string.IsNullOrWhiteSpace(senha))
            {
                return JsonErro("Informe usuário e senha do SissOnline.");
            }
            string mapa = SissCapture.MontarMapaDesafio(desafio);
            if (mapa == null)
            {
                return JsonErro("Informe o desafio do cartão (16 caracteres).");
            }

            List<string[]> pedidos = new List<string[]>();
            string quais = string.IsNullOrWhiteSpace(codigos) ? "AT0019,PC0004,AT0056" : codigos;
            foreach (string codigo in quais.Split(','))
            {
                string limpo = (codigo ?? "").Trim().ToUpperInvariant();
                if (limpo.Length == 0) continue;
                bool achado = false;
                foreach (string[] par in Relatorios)
                {
                    if (par[0] == limpo) { pedidos.Add(par); achado = true; break; }
                }
                if (!achado)
                {
                    JaciRelatorioArquivo desconhecido = new JaciRelatorioArquivo();
                    desconhecido.Codigo = limpo;
                    desconhecido.Erro = "Relatório não configurado no Jaci.";
                    resultado.Arquivos.Add(desconhecido);
                }
            }

            SissJanela janela = null;
            IDisposable sessao = null;
            try
            {
                sessao = SissSessaoCompartilhada.Adquirir(cartao, senha, desafio);
                janela = new SissJanela();
                SissJanela form = janela;
                JaciRelatorioResultado saida = resultado;
                List<string[]> lista = pedidos;
                form.Load += delegate { Rodar(form, cartao, senha, mapa, dataInicial, dataFinal, unidade, lista, somenteLista, saida); };
                Application.Run(janela);
            }
            catch (Exception ex)
            {
                resultado.Ok = false;
                resultado.Erro = ex.Message;
            }
            finally
            {
                try { sessao?.Dispose(); } catch { }
                try { janela?.Dispose(); } catch { }
            }

            if (!resultado.Ok)
            {
                return JsonErro(string.IsNullOrWhiteSpace(resultado.Erro)
                    ? "A leitura dos atendimentos falhou sem detalhes."
                    : resultado.Erro);
            }
            return InfoJson(resultado);
        }

        private static void Rodar(SissJanela janela, string cartao, string senha,
            string mapa, string dataInicial, string dataFinal, string unidade,
            List<string[]> pedidos, bool somenteLista, JaciRelatorioResultado resultado)
        {
            _textoDoRelatorio = "";
            _dialogo = "";
            try
            {
                string pasta = SissLogin.PastaUsuario();
                Directory.CreateDirectory(pasta);

                string extra = "";
                try
                {
                    string porta = Environment.GetEnvironmentVariable("JACI_SISS_CDP");
                    if (!string.IsNullOrWhiteSpace(porta))
                    {
                        extra = " --remote-debugging-port=" + porta.Trim();
                    }
                }
                catch { }

                Task<CoreWebView2Environment> criando =
                    CoreWebView2Environment.CreateAsync(null, pasta,
                        new CoreWebView2EnvironmentOptions(
                            "--disable-background-timer-throttling " +
                            "--disable-backgrounding-occluded-windows " +
                            "--disable-renderer-backgrounding" + extra));
                Esperar(criando, 30000);
                if (!criando.IsCompleted)
                {
                    throw new Exception("O WebView2 não abriu o perfil em 30s.");
                }

                Task inicializacao = janela.Controle.EnsureCoreWebView2Async(criando.GetAwaiter().GetResult());
                Esperar(inicializacao, 30000);
                if (!inicializacao.IsCompleted)
                {
                    throw new Exception("O WebView2 interno não terminou de inicializar (30s).");
                }
                DateTime limiteCore = DateTime.UtcNow.AddSeconds(15);
                while (janela.Core == null && DateTime.UtcNow < limiteCore)
                {
                    Application.DoEvents();
                    Thread.Sleep(50);
                }
                CoreWebView2 core = janela.Core ?? janela.Controle.CoreWebView2;
                if (core == null)
                {
                    throw new Exception("O WebView2 interno não inicializou.");
                }

                core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs ev)
                {
                    string destino = ev.Uri ?? "";
                    if (destino.StartsWith("https://pec.jundiai.sp.gov.br", StringComparison.OrdinalIgnoreCase) ||
                        destino.StartsWith("about:", StringComparison.OrdinalIgnoreCase))
                    {
                        return;
                    }
                    ev.Cancel = true;
                };

                /* Um alert()/confirm() do SISS bloqueia TODOS os scripts
                   seguintes (ExecuteScriptAsync nunca volta). Aceita o aviso
                   e guarda o texto: ele diz o que o relatório recusou. */
                core.ScriptDialogOpening += delegate(object s, CoreWebView2ScriptDialogOpeningEventArgs ev)
                {
                    _dialogo = (ev.Message ?? "").Replace("\r", " ").Replace("\n", " ");
                    Logar("dialogo do SISS: " + SissLogin.Sanear(_dialogo));
                    ev.Accept();
                };

                SissSessaoCompartilhada.Anexar(core);
                Logar("sessão anexada");

                if (somenteLista)
                {
                    IrParaRelatorios(core);
                    StringBuilder queridos = new StringBuilder();
                    foreach (string[] pedido in pedidos)
                    {
                        if (queridos.Length > 0) queridos.Append(',');
                        queridos.Append(pedido[0]);
                    }
                    string grade = SissLogin.Assistido(core, ScriptListaRelatorios(queridos.ToString()),
                        90000, null, out _);
                    if (grade.StartsWith("FALHA", StringComparison.Ordinal))
                    {
                        throw new Exception(SissLogin.Sanear(
                            SissLogin.DepoisDe(grade, "FALHA")));
                    }
                    string achado = grade.StartsWith("OK|", StringComparison.Ordinal)
                        ? grade.Substring(3) : grade;
                    StringBuilder presentes = new StringBuilder();
                    foreach (string[] pedido in pedidos)
                    {
                        JaciRelatorioArquivo arquivo = new JaciRelatorioArquivo();
                        arquivo.Codigo = pedido[0];
                        arquivo.Nome = pedido[1];
                        arquivo.NaLista = achado.IndexOf(pedido[0],
                            StringComparison.OrdinalIgnoreCase) >= 0;
                        if (!arquivo.NaLista)
                        {
                            arquivo.Erro = "não apareceu na lista de relatórios";
                        }
                        else
                        {
                            if (presentes.Length > 0) presentes.Append(',');
                            presentes.Append(pedido[0]);
                        }
                        resultado.Arquivos.Add(arquivo);
                    }
                    Logar("lista de relatórios: " + SissLogin.Sanear(presentes.ToString()));
                    if (presentes.Length == 0)
                    {
                        throw new Exception("Nenhum dos relatórios pedidos apareceu na lista do SissOnline.");
                    }
                    resultado.Ok = true;
                    Logar("fim da lista: " + resultado.Arquivos.Count + " relatórios conferidos");
                    return;
                }

                foreach (string[] pedido in pedidos)
                {
                    JaciRelatorioArquivo arquivo = new JaciRelatorioArquivo();
                    arquivo.Codigo = pedido[0];
                    arquivo.Nome = pedido[1];
                    string di = dataInicial;
                    string df = dataFinal;
                    bool pular = false;
                    /* A listagem de agendamentos cobre TODOS os horários de
                       todos os profissionais: em dois anos vira um arquivo
                       gigante. Ela só interessa perto de hoje — o resto da
                       agenda já vem do AG0005. */
                    if (pedido[0] == "AT0000" || pedido[0] == "AG0042" || pedido[0] == "AG0030")
                    {
                        DateTime de = DataBr(dataInicial);
                        DateTime ate = DataBr(dataFinal);
                        DateTime hoje = DateTime.Today;
                        DateTime alvoDe = hoje.AddDays(-30);
                        DateTime alvoAte = hoje.AddDays(30);
                        if (de < alvoDe) de = alvoDe;
                        if (ate > alvoAte) ate = alvoAte;
                        if (de > ate)
                        {
                            pular = true;
                            arquivo.Erro = "Fora da janela da agenda (±30 dias de hoje).";
                        }
                        else
                        {
                            di = de.ToString("dd/MM/yyyy");
                            df = ate.ToString("dd/MM/yyyy");
                        }
                    }
                    arquivo.De = di;
                    arquivo.Ate = df;
                    try
                    {
                        if (!pular)
                        {
                            LerRelatorio(core, janela, pedido[0], di, df, unidade, arquivo);
                        }
                    }
                    catch (Exception ex)
                    {
                        arquivo.Erro = SissLogin.Sanear(ex.Message);
                        Logar(pedido[0] + " falhou: " + arquivo.Erro);
                    }
                    resultado.Arquivos.Add(arquivo);
                }

                bool algum = false;
                foreach (JaciRelatorioArquivo a in resultado.Arquivos)
                {
                    if (a.Texto.Length > 0 || a.Vazio) algum = true;
                }
                if (!algum)
                {
                    StringBuilder detalhes = new StringBuilder();
                    foreach (JaciRelatorioArquivo a in resultado.Arquivos)
                    {
                        if (detalhes.Length > 0) detalhes.Append(" • ");
                        detalhes.Append(a.Codigo).Append(": ").Append(a.Erro ?? "sem dados");
                    }
                    throw new Exception("Nenhum relatório de atendimento veio: " + detalhes);
                }
                resultado.Ok = true;
                Logar("fim: " + resultado.Arquivos.Count + " relatórios");
            }
            catch (Exception ex)
            {
                resultado.Ok = false;
                resultado.Erro = SissLogin.Sanear(ex.Message);
                Logar("erro: " + ex.Message);
            }
            finally
            {
                try
                {
                    janela.BeginInvoke(new MethodInvoker(delegate()
                    {
                        try { janela.Close(); } catch { }
                    }));
                }
                catch
                {
                    try { janela.Close(); } catch { }
                }
            }
        }

        /* Entra em Emissão de Relatórios, filtra pelo código, abre o relatório
           (o clique dispara window.open; a SissJanela traz para esta mesma
           janela), ajusta período, gera e exporta o CSV. */
        private static void LerRelatorio(CoreWebView2 core, SissJanela janela,
            string codigo, string dataInicial, string dataFinal, string unidade,
            JaciRelatorioArquivo arquivo)
        {
            _textoDoRelatorio = "";
            IrParaRelatorios(core);
            AbrirRelatorio(core, janela, codigo);

            if (!SissLogin.EsperarUrl(core, "/reportviewer", 30000))
            {
                throw new Exception("O relatório " + codigo + " não abriu (30s).");
            }

            /* O Report Viewer monta os parâmetros por postback; espera o
               botão "View Report" existir antes de ler/preencher. */
            DateTime ateBotao = DateTime.UtcNow.AddSeconds(45);
            while (DateTime.UtcNow < ateBotao)
            {
                string tem = SissLogin.Script(core,
                    "(document.getElementById('rptViewer_ctl04_ctl00')?'sim':'nao')", 8000);
                if (tem.IndexOf("sim", StringComparison.Ordinal) >= 0) break;
                Application.DoEvents();
                Thread.Sleep(700);
            }

            Logar(codigo + " parametros: " + SissLogin.Sanear(
                SissLogin.Script(core, ScriptDiagnosticoParametros(), 15000)));

            string resposta = SissLogin.Assistido(core, ScriptPrepararParametros(dataInicial, dataFinal, unidade, codigo),
                180000, null, out _);
            Logar(codigo + " filtros: " + SissLogin.Sanear(resposta));
            Logar(codigo + " estabelecimento: " + SissLogin.Sanear(SissLogin.Script(core,
                "(function(){var t=document.getElementById('rptViewer_ctl04_ctl03_txtValue');" +
                "var s=document.getElementById('rptViewer_ctl04_ctl03_ddValue');" +
                "if(t){return 'texto='+String(t.value||'')+' visivel='+(t.offsetParent!==null)" +
                "+' nome='+String(t.name||'')+' tipo='+String(t.type||'')" +
                "+' somenteLeitura='+(t.readOnly?'sim':'nao')+' desativado='+(t.disabled?'sim':'nao')" +
                "+' form='+String((t.form&&t.form.id)||'-');}" +
                "if(s){return 'lista='+String(s.value||'')+' opcoes='+s.options.length;}" +
                "return 'ausente';})()", 10000)));
            if (resposta.StartsWith("FALHA", StringComparison.Ordinal))
            {
                throw new Exception("Parâmetros de " + codigo + ": " +
                    SissLogin.Sanear(SissLogin.DepoisDe(resposta, "FALHA")));
            }

            GerarRelatorio(core, codigo);

            arquivo.Texto = _textoDoRelatorio ?? "";
            arquivo.Linhas = ContarLinhas(arquivo.Texto);
            if (arquivo.Texto.Length == 0)
            {
                /* Relatório aberto e exportável, mas sem linhas: o período
                   não tem movimento. Não é falha de leitura. */
                arquivo.Vazio = true;
                Logar(codigo + ": sem dados no período");
                return;
            }
            SissLogin.Script(core, "try{window.__sissCsv='';}catch(e){}", 4000);
            Logar(codigo + ": " + arquivo.Texto.Length + " car");
        }

        private static void IrParaRelatorios(CoreWebView2 core)
        {
            /* A entrada do menu (busca rápida) só existe na página inicial.
               Ao abrir um relatório a janela vai para o reportviewer; para o
               próximo relatório é preciso voltar ao /start antes de clicar. */
            string caminhoAtual = SissLogin.Script(core, "String(location.pathname||'')", 8000);
            if (caminhoAtual.IndexOf("/start", StringComparison.OrdinalIgnoreCase) < 0)
            {
                if (!SissLogin.Navegar(core, SissCapture.UrlStart, 40000))
                {
                    throw new Exception("A página inicial do SISS não abriu (40s).");
                }
                DateTime ateMenu = DateTime.UtcNow.AddSeconds(25);
                while (DateTime.UtcNow < ateMenu)
                {
                    string temBusca = SissLogin.Script(core,
                        "(document.querySelector('#BuscaRapida')?'sim':'nao')", 6000);
                    if (temBusca.IndexOf("sim", StringComparison.Ordinal) >= 0) break;
                    Application.DoEvents();
                    Thread.Sleep(500);
                }
            }

            string caminho;
            string resposta = SissLogin.Assistido(core, SissLogin.ScriptPrivado("ScriptClicarMenu"),
                24000, "/Relatorios", out caminho);
            bool dentro =
                (resposta ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0 ||
                (caminho ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0;
            if (!dentro)
            {
                resposta = SissLogin.Assistido(core, SissLogin.ScriptPrivado("ScriptClicarMenu"),
                    16000, "/Relatorios", out caminho);
                dentro =
                    (resposta ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    (caminho ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0;
            }
            if (!dentro && !SissLogin.EsperarUrl(core, "/Relatorios", 20000))
            {
                throw new Exception("Não cheguei na tela de Emissão de Relatórios.");
            }
        }

        private static void AbrirRelatorio(CoreWebView2 core, SissJanela janela, string codigo)
        {
            janela.AlvoPopup = "";
            string bruto;
            string resposta = SissLogin.Assistido(core, ScriptAbrirRelatorio(codigo), 35000, null, out bruto);
            if (resposta.StartsWith("FALHA", StringComparison.Ordinal))
            {
                /* A grade pode ter recarregado: uma segunda tentativa resolve. */
                resposta = SissLogin.Assistido(core, ScriptAbrirRelatorio(codigo), 35000, null, out bruto);
            }
            if (resposta.StartsWith("FALHA", StringComparison.Ordinal))
            {
                throw new Exception(SissLogin.Sanear(SissLogin.DepoisDe(resposta, "FALHA")));
            }

            /* O clique abre o relatório por window.open; o script guardou a
               URL. A mesma janela navega até ela (o popup de verdade não é
               disparado por click() scriptado). */
            string destino = "";
            int iOpen = resposta.IndexOf("open=", StringComparison.Ordinal);
            if (iOpen >= 0)
            {
                destino = resposta.Substring(iOpen + 5).Trim();
                int corte = destino.IndexOf(';');
                if (corte >= 0) destino = destino.Substring(0, corte).Trim();
            }
            if (destino.Length == 0)
            {
                throw new Exception("O SISS não informou o endereço do relatório " + codigo + ".");
            }
            if (destino.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
            {
                destino = "https://" + destino.Substring(7);
            }
            else if (destino.StartsWith("/", StringComparison.Ordinal))
            {
                destino = "https://pec.jundiai.sp.gov.br" + destino;
            }
            else if (destino.IndexOf("://", StringComparison.Ordinal) < 0)
            {
                destino = "https://pec.jundiai.sp.gov.br/" + destino;
            }
            if (!SissLogin.Navegar(core, destino, 60000) && !SissLogin.Navegar(core, destino, 60000))
            {
                throw new Exception("O relatório " + codigo + " não carregou (2 tentativas de 60s).");
            }
        }

        /* Lista os códigos que a conta vê em /Relatorios, sem abrir nenhum
           relatório. A grade é paginada em 10 linhas: primeiro pede 100 pelo
           seletor do próprio SISS; se não expandir, pesquisa cada código no
           campo "Pesquisar". Assim a conferência continua em segundos. */
        private static string ScriptListaRelatorios(string codigos)
        {
            return
                "(async function(){" +
                "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
                "var CODIGOS=" + SissLogin.Literal(codigos ?? "") + ".split(',');" +
                "var g=null;" +
                "for(var i=0;i<80&&!g;i++){g=document.getElementById('gridRelatorios');if(!g){await dorme(250);}}" +
                "if(!g){return 'FALHA;a lista de relatórios não abriu';}" +
                "function linhas(){return [].slice.call(g.querySelectorAll('tbody tr'));}" +
                "function marcar(achados){" +
                "var ls=linhas();" +
                "for(var i=0;i<ls.length;i++){" +
                "var c=ls[i].querySelector('td');" +
                "var t=String((c?c.innerText:ls[i].innerText)||'').trim().toUpperCase();" +
                "for(var j=0;j<CODIGOS.length;j++){" +
                "var cod=CODIGOS[j];" +
                "if(cod&&(t===cod||t.indexOf(cod)===0)&&achados.indexOf(cod)<0){achados.push(cod);}" +
                "}}}" +
                "for(var j=0;j<40&&!linhas().length;j++){await dorme(250);}" +
                "var achados=[];" +
                "var sel=document.querySelector('select[name=\"gridRelatorios_length\"]');" +
                "if(sel){try{sel.value='100';sel.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){try{if(sel.onchange)sel.onchange();}catch(e2){}}}" +
                "var antes=-1,parado=0;" +
                "for(var k=0;k<40;k++){" +
                "var n=linhas().length;" +
                "if(n===antes&&n>0){parado++;if(parado>=6){break;}}else{parado=0;antes=n;}" +
                "await dorme(250);}" +
                "marcar(achados);" +
                "var faltam=[];" +
                "for(var x=0;x<CODIGOS.length;x++){if(CODIGOS[x]&&achados.indexOf(CODIGOS[x])<0){faltam.push(CODIGOS[x]);}}" +
                "if(faltam.length&&linhas().length>0){" +
                "var inp=document.querySelector('#gridRelatorios_filter input');" +
                "if(inp){" +
                "for(var y=0;y<faltam.length;y++){" +
                "var cod=faltam[y];" +
                "try{inp.value=cod;inp.dispatchEvent(new Event('input',{bubbles:true}));" +
                "inp.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'9',keyCode:57,which:57}));" +
                "if(window.jQuery){jQuery(inp).val(cod).trigger('keyup').trigger('input').trigger('change');}}catch(e){}" +
                "for(var z=0;z<10;z++){await dorme(200);var ls=linhas();var achou=false;" +
                "for(var q=0;q<ls.length;q++){var c2=ls[q].querySelector('td');" +
                "var t2=String((c2?c2.innerText:ls[q].innerText)||'').trim().toUpperCase();" +
                "if(t2.indexOf(cod)===0){achou=true;break;}}" +
                "if(achou){achados.push(cod);break;}}" +
                "}" +
                "try{inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}));" +
                "if(window.jQuery){jQuery(inp).val('').trigger('keyup').trigger('input').trigger('change');}}catch(e){}" +
                "}" +
                "}" +
                "if(!achados.length){return 'FALHA;a lista de relatórios não mostrou nenhum dos códigos pedidos';}" +
                "return 'OK|'+achados.join(' ');" +
                "})()";
        }

        private static string ScriptAbrirRelatorio(string codigo)
        {
            string alvo = SissLogin.Literal(codigo);
            return
                "(async function(){" +
                "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
                "var CODIGO=" + alvo + ";" +
                "function acha(){" +
                "var lin=null;" +
                "[].slice.call(document.querySelectorAll('#gridRelatorios tbody tr')).forEach(function(tr){" +
                "if(lin){return;}" +
                "var c=tr.querySelector('td');" +
                "var t=((c?c.innerText:tr.innerText)||'').trim().toUpperCase();" +
                "if(t===CODIGO||t.indexOf(CODIGO)===0){lin=tr;}});" +
                "if(lin){return lin;}" +
                "[].slice.call(document.querySelectorAll('tr')).forEach(function(tr){" +
                "if(lin){return;}" +
                "if(((tr.innerText||'').toUpperCase()).indexOf(CODIGO)>=0){lin=tr;}});" +
                "return lin;}" +
                "var filtro=null;" +
                "for(var w=0;w<60&&!filtro;w++){filtro=document.querySelector('#gridRelatorios_filter input');if(!filtro){await dorme(400);}}" +
                "async function filtrar(txt){" +
                "var f=document.querySelector('#gridRelatorios_filter input');" +
                "if(f){" +
                "try{if(window.jQuery){jQuery(f).val(txt).trigger('keyup').trigger('input').trigger('change');}" +
                "else{f.value=txt;f.dispatchEvent(new Event('input',{bubbles:true}));" +
                "f.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'9',keyCode:57,which:57}));}}catch(e){}" +
                "}" +
                "try{if(window.jQuery&&jQuery.fn&&jQuery.fn.dataTable&&jQuery('#gridRelatorios').length){" +
                "jQuery('#gridRelatorios').DataTable().search(txt).draw();}}catch(e){}" +
                "return !!f;}" +
                "await filtrar(CODIGO);" +
                "var lin=null;" +
                "for(var t=0;t<40&&!lin;t++){await dorme(300);lin=acha();}" +
                /* A grade pode demorar a montar depois do login. Se o filtro
                   não achou, limpa o filtro, mostra todas as linhas e procura
                   de novo antes de desistir. */
                "if(!lin){" +
                "await filtrar('');" +
                "try{if(window.jQuery&&jQuery.fn&&jQuery.fn.dataTable&&jQuery('#gridRelatorios').length){" +
                "jQuery('#gridRelatorios').DataTable().page.len(-1).draw();}}catch(e){}" +
                "for(var t2=0;t2<40&&!lin;t2++){await dorme(300);lin=acha();}" +
                "if(!lin){await filtrar(CODIGO);for(var t3=0;t3<40&&!lin;t3++){await dorme(300);lin=acha();}}" +
                "}" +
                "if(!lin){return 'FALHA;relatório '+CODIGO+' não apareceu na lista';}" +
                "window.__sissOpen='';" +
                "var abre=window.open;" +
                "window.open=function(u){window.__sissOpen=String(u||'').slice(0,180);return null;};" +
                "var clique=null;" +
                "var cand=lin.querySelector('a,button,input[type=button],input[type=submit]');" +
                "if(cand){clique=cand;}else{clique=lin.querySelector('td')||lin;}" +
                "try{clique.click();}catch(e){window.open=abre;return 'FALHA;'+String(e&&e.message||e).slice(0,60);}" +
                "for(var w2=0;w2<30&&!window.__sissOpen;w2++){await dorme(150);}" +
                "window.open=abre;" +
                "return 'OK|open='+(window.__sissOpen||'');" +
                "})()";
        }

        /* Preenche TODOS os parâmetros do Report Viewer. O relatório só
           gera quando nenhum parâmetro fica em branco (o SISS abre um
           alert: "Please enter a value for the parameter '...'"), e os
           índices ctlNN mudam entre AT0019, PC0004 e AT0056.

           As listas de múltipla escolha carregam as opções só ao expandir
           o combo; as dependentes (Profissional, por exemplo) só aparecem
           depois do postback do parâmetro anterior — a mesma cascata que o
           capturador da agenda já usa. As datas ficam para o fim, porque o
           postback devolve esses campos vazios. */
        private static string ScriptPrepararParametros(string dataInicial, string dataFinal, string unidade, string codigo)
        {
            return
                "(async function(){" +
                "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
                "function $id(x){return document.getElementById(x);}" +
                "if(typeof window.Sys==='undefined'){return 'FALHA;Sys ausente (ScriptManager)';}" +
                "var prm=Sys.WebForms.PageRequestManager.getInstance();" +
                "var DI=" + SissLogin.Literal(dataInicial) + ";" +
                "var DF=" + SissLogin.Literal(dataFinal) + ";" +
                "var CODIGO=" + SissLogin.Literal(codigo ?? "") + ";" +
                "var UE=" + SissLogin.Literal(unidade ?? "") + ";" +
                /* O PEC compara o estabelecimento pelo valor do combo, sem
                   acento, espaço nem pontuação (ex.: CLINICADAFAMILIAII...).
                   No PC0005 o parâmetro abre como texto livre: sem este valor
                   o relatório roda para TODAS as unidades e não termina. */
                /* O Perfil guarda a unidade com a cidade no fim
                   ("... - Jundiaí/SP"); o código do SISS não tem esse trecho. */
                "var UEN=String(UE||'').replace(/\\s*[-\\u2013\\u2014]\\s*[^-\\u2013\\u2014]*\\/[A-Za-z]{2}\\s*$/,'')" +
                ".normalize('NFD').replace(/[\\u0300-\\u036f]/g,'')" +
                ".toUpperCase().replace(/[^A-Z0-9]/g,'');" +
                "var ctls=['03','05','07','09','11','13','15','17','19','21','23','25'];" +
                "function cntOpt(ctl){var d=$id('rptViewer_ctl04_ctl'+ctl+'_divDropDown');" +
                "return d?d.querySelectorAll('input[type=checkbox]').length:0;}" +
                "async function carregar(ctl){" +
                "var base='rptViewer_ctl04_ctl'+ctl;" +
                "var n=cntOpt(ctl);if(n){return n;}" +
                "/* Cada postback recria o campo: a referência antiga fica\n" +
                "   desanexada e nunca \"habilita\". Relê sempre pelo id. */\n" +
                "for(var e=0;e<260;e++){" +
                "var b=$id(base+'_ddDropDownButton');" +
                "if(!b){return 0;}" +
                "if(!b.disabled){break;}" +
                "await dorme(150);}" +
                "var b1=$id(base+'_ddDropDownButton');" +
                "if(!b1||b1.disabled){return 0;}" +
                "b1.click();" +
                "for(var t=0;t<100&&!n;t++){await dorme(150);n=cntOpt(ctl);}" +
                "if(!n){var b2=$id(base+'_ddDropDownButton');if(b2){b2.click();" +
                "for(var u=0;u<60&&!n;u++){await dorme(150);n=cntOpt(ctl);}}}" +
                "return n;}" +
                "async function postComum(disparar){" +
                "var fim=false;var ao=function(){fim=true;};" +
                "prm.add_endRequest(ao);" +
                "try{disparar();" +
                "for(var t=0;t<240&&!fim;t++){await dorme(110);}}" +
                "finally{try{prm.remove_endRequest(ao);}catch(e){}}" +
                "return fim;}" +
                "function rotulo(el){" +
                "var p=el;" +
                "for(var k=0;k<4&&p;k++){" +
                "var t=((p.innerText||p.textContent||'')+'').replace(/\\s+/g,' ').trim();" +
                "if(t&&t.length<120){return t;}" +
                "p=p.parentElement;}" +
                "return '';}" +
                "var out=[];var vazias=[];var datas=0;var horas=0;" +
                /* AT0016: a unidade é uma lista e precisa ser escolhida ANTES
                   das datas. Depois do postback das datas o servidor devolve
                   os campos vazios; por isso ela não pode ficar para o fim. */
                "var b03='rptViewer_ctl04_ctl03';var t03=$id(b03+'_txtValue');var s03=$id(b03+'_ddValue');" +
                "if(s03&&/estabelec|unidade/i.test(rotulo(s03))){" +
                "var achou03=-1;" +
                "for(var s3i=0;s3i<s03.options.length;s3i++){" +
                "var ot3=String((s03.options[s3i].text||s03.options[s3i].value||'')+'').normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');" +
                "if(UEN&&ot3.indexOf(UEN)>=0){achou03=s3i;break;}}" +
                /* Conta de apoio pode ter uma única unidade disponível e o
                   Perfil guardar outro nome. Nesse caso a escolha é óbvia. */
                "if(achou03<0){" +
                "var validas03=[];for(var v3=0;v3<s03.options.length;v3++){" +
                "if(String(s03.options[v3].value||'').trim()){validas03.push(v3);}}" +
                "if(validas03.length===1){achou03=validas03[0];}}" +
                "if(achou03>=0&&achou03!==s03.selectedIndex){" +
                "s03.selectedIndex=achou03;" +
                "if(!(await postComum(function(){__doPostBack(s03.name,'');}))){" +
                "vazias.push('03:postback');}" +
                "}else if(achou03>=0){out.push('03=unidade:'+achou03);}" +
                "}" +
                /* O Report Viewer é uma cascata: cada parâmetro só libera o
                   próximo depois do postback do anterior. A ordem é a do
                   formulário — Cargos, Especialidade, Profissional, Data
                   inicial, Data final, Hora inicial, Hora final, Tipo de
                   Compromisso — e nada é lido antes do postback terminar. */
                "for(var i=0;i<ctls.length;i++){" +
                "var ctl=ctls[i];" +
                "var base='rptViewer_ctl04_ctl'+ctl;" +
                "var txt=$id(base+'_txtValue');" +
                "var drop=$id(base+'_divDropDown');" +
                "var sel=$id(base+'_ddValue');" +
                "if(!txt&&!drop&&!sel){continue;}" +
                "var c3=null;try{c3=$get(base).control;}catch(e){}" +
                "if(txt&&!drop&&/data/i.test(rotulo(txt))){" +
                "/* datas: primeiro campo = inicial, segundo = final */" +
                "if(datas>=2){continue;}" +
                "txt.value=(datas===0?DI:DF);datas++;" +
                "if(!c3||!(await postComum(function(){c3.TriggerPostBackScript();}))){" +
                "vazias.push(ctl+':postback');}" +
                "}else if(txt&&drop){" +
                "var n=await carregar(ctl);" +
                "/* depois de carregar, o combo foi recriado: relê tudo */\n" +
                "drop=$id(base+'_divDropDown');" +
                "try{c3=$get(base).control;}catch(e){c3=null;}" +
                "if(n&&c3&&drop){" +
                "var chks=[].slice.call(drop.querySelectorAll('input[type=checkbox]'));" +
                "var escolhida=null;" +
                "if(ctl==='03'){" +
                /* ctl03 é o estabelecimento: vale só a unidade do Perfil (ou a
                   única disponível na conta de apoio). Marcar todas aqui é o
                   que fazia o PC0005 rodar para todas as unidades. */
                "for(var q=0;q<chks.length;q++){" +
                "var cq=chks[q];" +
                "var rotq=String((cq.parentElement&&cq.parentElement.innerText)||cq.value||'').replace(/\\s+/g,' ').trim();" +
                "var vq=(String(cq.value||'')+' '+rotq).normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');" +
                "if(UEN&&vq.indexOf(UEN)>=0){escolhida=cq;break;}}" +
                "if(!escolhida&&chks.length===1){escolhida=chks[0];}" +
                "}" +
                /* Demais listas (cargo, especialidade, profissional…) o SISS
                   abre vazias. Relatório com parâmetro obrigatório em branco
                   não gera: o View Report dispara um postback que nunca
                   responde e o WebView para de aceitar scripts. Marcar todas
                   é o mesmo que "Selecionar tudo" e é o que os relatórios
                   de atendimento/agendamento esperam. */
                "var todas=(ctl!=='03'&&chks.length>0);" +
                "if(todas){" +
                "var all=$id(base+'_divDropDown_ctl00');" +
                "if(all){" +
                "chks.forEach(function(c){c.checked=true;});" +
                "all.checked=true;" +
                "try{c3.OnSelectAllClick(all);}catch(e){}" +
                "}else{" +
                "chks.forEach(function(c){c.checked=true;});" +
                "try{c3.OnValidValueClick(chks[0],null);}catch(e){}" +
                "}" +
                "try{c3.UpdateTextBoxWithDisplayValue();}catch(e){}" +
                "if(!(await postComum(function(){c3.TriggerPostBackScript();}))){" +
                "vazias.push(ctl+':postback');}" +
                "}else if(escolhida){" +
                "escolhida.checked=true;" +
                "try{c3.OnValidValueClick(escolhida,null);}catch(e){}" +
                "try{c3.UpdateTextBoxWithDisplayValue();}catch(e){}" +
                "if(!(await postComum(function(){c3.TriggerPostBackScript();}))){" +
                "vazias.push(ctl+':postback');}" +
                "}else{vazias.push(ctl+':sem-correspondencia');}" +
                "}else{vazias.push(ctl);}" +
                "}else if(sel&&/estabelec|unidade/i.test(rotulo(sel))){" +
                "/* AT0016 abre o estabelecimento como lista: escolher a opção\n" +
                "   certa evita o relatório rodar para a unidade errada. Não é\n" +
                "   hora; por isso este caso vem antes do tratamento de horário. */\n" +
                "var achouSel=-1;" +
                "for(var si=0;si<sel.options.length;si++){" +
                "var ot=String((sel.options[si].text||sel.options[si].value||'')+'').normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');" +
                "if(UEN&&ot.indexOf(UEN)>=0){achouSel=si;break;}}" +
                "if(achouSel>=0&&achouSel!==sel.selectedIndex){" +
                "sel.selectedIndex=achouSel;" +
                "if(!(await postComum(function(){__doPostBack(sel.name,'');}))){" +
                "vazias.push(ctl+':postback');}" +
                "}else if(achouSel>=0){out.push(ctl+'=unidade:'+achouSel);}" +
                "}else if(sel){" +
                "/* horas: as opções só nascem do postback da data; o servidor\n" +
                "   também demora 2–3s para habilitar o campo. */\n" +
                "for(var h=0;h<80&&sel.options.length<2;h++){await dorme(150);sel=$id(base+'_ddValue');}" +
                "if(sel&&sel.options.length>1){" +
                "sel.disabled=false;" +
                "/* Alguns relatórios têm um combo que NÃO é hora (o AG0042 abre\n" +
                "   \"Grade Ativa ou Excluída\"). Nesse caso escolhe a opção de\n" +
                "   grades ativas: é a agenda real, não a excluída. */\n" +
                "var opcoes=[].slice.call(sel.options||[]);" +
                "var indiceAtiva=-1;" +
                "for(var oi=0;oi<opcoes.length;oi++){" +
                "var ot=String((opcoes[oi].text||opcoes[oi].value||'')+'').toUpperCase();" +
                "if(/GRADES?\\s*ATIV/.test(ot)&&!/EXCLU/.test(ot)){indiceAtiva=oi;break;}}" +
                "if(indiceAtiva>=0){" +
                "sel.selectedIndex=indiceAtiva;" +
                "}else{" +
                "sel.selectedIndex=(horas===0?1:sel.options.length-1);horas++;}" +
                "if(!(await postComum(function(){__doPostBack(sel.name,'');}))){" +
                "vazias.push(ctl+':postback');}" +
                "}else{vazias.push(ctl+':sem-opcoes');}" +
                "}" +
                "var atual=$id(base+'_txtValue');" +
                "var atualSel=$id(base+'_ddValue');" +
                "if(atual&&String(atual.value||'').length){out.push(ctl+'='+String(atual.value||'').length+'c');}" +
                "else if(atualSel&&atualSel.options.length){out.push(ctl+'='+atualSel.options.length+'o');}" +
                "}" +
                /* PC0005 abre o estabelecimento como texto SOMENTE LEITURA:
                   a escolha real é feita na lista de valores (checkboxes).
                   Marcar a unidade aqui, por último, é o que evita o relatório
                   rodar para todas as unidades e nunca terminar. Nos outros
                   relatórios o campo já vem escolhido (lista simples) e nada
                   é alterado. */
                "var b3='rptViewer_ctl04_ctl03';var t3=$id(b3+'_txtValue');var s3=$id(b3+'_ddValue');" +
                "if(t3&&!s3&&!/data/i.test(rotulo(t3))&&!String(t3.value||'').trim()){" +
                "if(!t3.readOnly){" +
                "t3.value=(CODIGO==='PC0005'&&UEN?UEN:UE);" +
                "try{t3.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){}" +
                "out.push('03=texto:'+String(t3.value||'').length+'c');" +
                "}else{" +
                "var n3=await carregar('03');" +
                "var d3=$id(b3+'_divDropDown');var c3u=null;try{c3u=$get(b3).control;}catch(e){}" +
                "var achou=null;" +
                "if(d3){var cxs=[].slice.call(d3.querySelectorAll('input[type=checkbox]'));" +
                "for(var k3=0;k3<cxs.length;k3++){var cx3=cxs[k3];" +
                "var rot3=String((cx3.parentElement&&cx3.parentElement.innerText)||cx3.value||'')" +
                ".replace(/\\s+/g,' ').trim();" +
                "var vn3=(String(cx3.value||'')+' '+rot3).normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');" +
                "if(!UEN||vn3.indexOf(UEN)>=0){achou=cx3;break;}}" +
                "if(!achou&&cxs.length===1){achou=cxs[0];}}" +
                "if(achou&&c3u){" +
                "achou.checked=true;" +
                "try{c3u.OnValidValueClick(achou,null);}catch(e){}" +
                "try{c3u.UpdateTextBoxWithDisplayValue();}catch(e){}" +
                "if(!(await postComum(function(){c3u.TriggerPostBackScript();}))){out.push('03=sem-postback');}" +
                "else{out.push('03=lista:'+String((($id(b3+'_txtValue')||{}).value||'')).length+'c');}" +
                "}else{" +
                "t3.value=(CODIGO==='PC0005'&&UEN?UEN:UE);" +
                "out.push('03=sem-lista');}" +
                "}}" +
                "return 'OK|datas='+datas+'|horas='+horas+'|'+out.join(',')+'|vazias='+(vazias.join(';')||'-');" +
                "})()";
        }

        /* Lista os parâmetros que o relatório abriu (ids visíveis e valores).
           Serve para o log quando um relatório novo precisa de ajuste. */
        private static string ScriptDiagnosticoParametros()
        {
            return
                "(function(){" +
                "var out=[];" +
                "[].slice.call(document.querySelectorAll('input')).forEach(function(i){" +
                "if(i.offsetParent===null){return;}" +
                "var pai=i.closest?i.closest('td,div,tr'):null;" +
                "var rot='';for(var k=0;k<3&&pai;k++){rot=((pai.innerText||'').replace(/\\s+/g,' ').trim());if(rot){break;}pai=pai.parentElement;}" +
                "rot=rot.slice(0,60);" +
                "out.push('i#'+(i.id||'-')+'['+rot+']='+String(i.value||'').slice(0,24));});" +
                "[].slice.call(document.querySelectorAll('select')).forEach(function(s){" +
                "if(s.offsetParent===null){return;}" +
                "var t=[].slice.call(s.options||[]).slice(0,3).map(function(o){return (o.text||'').trim();}).join('/');" +
                "out.push('s#'+(s.id||'-')+'('+(s.options?s.options.length:0)+')='+t);});" +
                "[3,5,7,9,11,13,15,17,19,21].forEach(function(n){" +
                "var d=document.getElementById('rptViewer_ctl04_ctl'+('0'+n).slice(-2));" +
                "if(d){out.push('ctl'+n+'='+((d.innerText||'').replace(/\\s+/g,' ').trim().slice(0,70)));}});" +
                "return out.join(' ; ').slice(0,2200);" +
                "})()";
        }

        /* Inspeção do parâmetro de estabelecimento (JACI_SISS_DIAG=1).
           No PC0005 ele abre como texto somente leitura e a escolha real é
           feita numa lista de valores; este diagnóstico mostra a lista. */
        private static string ScriptDiagnosticoUnidade()
        {
            return
                "(async function(){" +
                "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
                "var base='rptViewer_ctl04_ctl03';var out=[];" +
                "var t=document.getElementById(base+'_txtValue');" +
                "out.push('txt='+(t?('valor='+String(t.value||'')+' lido='+t.readOnly+' tipo='+t.type+' nome='+t.name):'ausente'));" +
                "var btn=document.getElementById(base+'_ddDropDownButton');" +
                "out.push('botao='+(btn?('sim desativado='+btn.disabled):'nao'));" +
                "if(btn&&!btn.disabled){try{btn.click();}catch(e){out.push('clique='+e);}await dorme(1800);}" +
                "var drop=document.getElementById(base+'_divDropDown');" +
                "out.push('drop='+(drop?('sim html='+String(drop.innerHTML||'').replace(/\\s+/g,' ').slice(0,1600)):'nao'));" +
                "var chks=drop?drop.querySelectorAll('input[type=checkbox]'):[];" +
                "out.push('caixas='+chks.length);" +
                "[].slice.call(chks).slice(0,4).forEach(function(c){" +
                "out.push('cx id='+c.id+' nome='+c.name+' valor='+String(c.value||'')" +
                "+' pai='+(c.parentElement?c.parentElement.tagName:'-')" +
                "+' texto='+String((c.parentElement&&c.parentElement.innerText)||'').replace(/\\s+/g,' ').trim().slice(0,60));});" +
                "return out.join(' ; ');" +
                "})()";
        }

        /* Clica em "View Report" e devolve na hora. Não espera o postback
           dentro do script: quando o SISS recarrega a página, o contexto
           antigo morre e a promessa nunca volta (foi o que travou a
           primeira versão por 320s). A espera é feita pelo C#, consultando
           a página de novo a cada segundo. */
        private static void GerarRelatorio(CoreWebView2 core, string codigo)
        {
            /* Apoio de manutenção: JACI_SISS_PAUSA=1 deixa a janela do SISS
               aberta nos parâmetros, para inspecionar a página. */
            string pausa = "";
            try { pausa = Environment.GetEnvironmentVariable("JACI_SISS_PAUSA") ?? ""; } catch { }
            if (pausa == "1")
            {
                Logar(codigo + " pausa de inspeção (10 min)");
                DateTime atePausa = DateTime.UtcNow.AddMinutes(10);
                while (DateTime.UtcNow < atePausa) { Application.DoEvents(); Thread.Sleep(200); }
            }
            /* Depois dos postbacks de parâmetro o SISS ainda recalcula as
               dependências e o WebView fica sem responder a scripts. Clicar
               nesse meio-tempo enfileira um postback e trava a página. Só
               clica quando a página responde a um script pequeno. */
            DateTime ateQuieto = DateTime.UtcNow.AddMinutes(6);
            int quietos = 0;
            while (DateTime.UtcNow < ateQuieto && quietos < 3)
            {
                Application.DoEvents();
                string vivo = SissLogin.Script(core, "'vivo'", 4000);
                quietos = vivo.IndexOf("vivo", StringComparison.Ordinal) >= 0 ? quietos + 1 : 0;
                if (quietos < 3) Thread.Sleep(1200);
            }
            Logar(codigo + " pagina quieta: " + (quietos >= 3 ? "sim" : "nao"));
            if (string.Equals(Environment.GetEnvironmentVariable("JACI_SISS_DIAG"), "1", StringComparison.Ordinal))
            {
                Logar(codigo + " diag-unidade: " + SissLogin.Sanear(
                    SissLogin.Assistido(core, ScriptDiagnosticoUnidade(), 25000, null, out _)));
                throw new Exception("Diagnóstico de estabelecimento solicitado (JACI_SISS_DIAG=1).");
            }

            /* Depois dos postbacks de parâmetro o botão fica desabilitado por
               alguns instantes; espera ele voltar antes de clicar. */
            DateTime ateBotao = DateTime.UtcNow.AddSeconds(90);
            string pronto = "nao";
            while (DateTime.UtcNow < ateBotao)
            {
                pronto = SissLogin.Script(core,
                    "(function(){var b=document.getElementById('rptViewer_ctl04_ctl00');" +
                    "return b?(b.disabled?'desabilitado':'pronto'):'ausente';})()", 10000);
                if (pronto.IndexOf("pronto", StringComparison.Ordinal) >= 0) break;
                Application.DoEvents();
                Thread.Sleep(900);
            }
            if (pronto.IndexOf("pronto", StringComparison.Ordinal) < 0)
            {
                throw new Exception("Geração de " + codigo + ": o botão View Report não ficou disponível ("
                    + SissLogin.Sanear(pronto) + ").");
            }

            string clique = SissLogin.Script(core, ScriptClicarGerar(), 20000);
            if (clique.StartsWith("FALHA", StringComparison.Ordinal))
            {
                throw new Exception("Geração de " + codigo + ": " +
                    SissLogin.Sanear(SissLogin.DepoisDe(clique, "FALHA")));
            }
            _dialogo = "";

            /* O relatório normal fica pronto em menos de um minuto. O PC0005
               da conta de apoio abre o Report Viewer e nunca responde: sem um
               teto curto, a captura inteira ficava presa por 20 minutos. */
            DateTime limite = DateTime.UtcNow.AddSeconds(300);
            int anterior = -1;
            int estavel = 0;
            int vazios = 0;
            DateTime falhasDesde = DateTime.MinValue;
            string ultimo = "";
            List<string> vistos = new List<string>();
            while (DateTime.UtcNow < limite)
            {
                Application.DoEvents();
                Thread.Sleep(1500);
                string estado = SissLogin.Script(core, ScriptEstadoRelatorio(), 20000);
                if (vistos.Count < 40 && !vistos.Contains(estado)) vistos.Add(estado);
                ultimo = estado;
                if (estado.StartsWith("FALHA", StringComparison.Ordinal))
                {
                    if (falhasDesde == DateTime.MinValue) falhasDesde = DateTime.UtcNow;
                    /* Cada leitura sem resposta já custou 20 s. Contar falhas
                       não serve (15 tentativas = 5 minutos): o teto é o tempo
                       real sem a página responder. 2 minutos bastam para
                       provar que o viewer travou. */
                    if ((DateTime.UtcNow - falhasDesde).TotalSeconds >= 120)
                    {
                        string url = "";
                        try { url = core.Source ?? ""; } catch { }
                        throw new Exception("Geração de " + codigo + ": o Report Viewer não respondeu em 2 minutos ("
                            + SissLogin.Sanear(url) + ").");
                    }
                }
                else
                {
                    falhasDesde = DateTime.MinValue;
                }
                if (estado.StartsWith("FALHA", StringComparison.Ordinal) &&
                    _dialogo.IndexOf("cannot be blank", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    /* O SISS recusou o relatório por parâmetro vazio; não
                       adianta esperar — devolve o motivo exato. */
                    throw new Exception("Geração de " + codigo + ": o SISS recusou — " +
                        SissLogin.Sanear(_dialogo));
                }
                if (estado.StartsWith("FALHA", StringComparison.Ordinal) && vistos.Count <= 3)
                {
                    string url = "";
                    try { url = core.Source ?? ""; } catch { }
                    string teste = SissLogin.Script(core, "'vivo'", 8000);
                    Logar(codigo + " travado: url=" + SissLogin.Sanear(url)
                        + " teste=" + SissLogin.Sanear(teste)
                        + " doc=" + SissLogin.Sanear(SissLogin.Script(core, "String(document.readyState)", 8000)));
                }
                if (estado.StartsWith("EST|", StringComparison.Ordinal))
                {
                    string[] partes = estado.Split('|');
                    int tamanho;
                    if (partes.Length >= 4 && int.TryParse(partes[1], out tamanho))
                    {
                        bool exportavel = partes[3] == "sim";
                        bool fim = partes.Length >= 3 && partes[2] == "FIM";
                        string erro = partes.Length >= 5 ? partes[4] : "";
                        if (tamanho > 0 && tamanho == anterior) estavel++;
                        else estavel = 0;
                        anterior = tamanho;
                        /* Período sem movimento: o Report Viewer abre, fica
                           exportável e não escreve nada. Sem esta saída o
                           Jaci esperava os 5 minutos inteiros e deixava a
                           sessão presa para o relatório seguinte. */
                        if (exportavel && tamanho == 0 && string.IsNullOrEmpty(erro))
                        {
                            vazios++;
                            if (vazios >= 30)
                            {
                                Logar(codigo + " sem dados: " + SissLogin.Sanear(estado));
                                _textoDoRelatorio = "";
                                return;
                            }
                        }
                        else
                        {
                            vazios = 0;
                        }
                        if (fim || (exportavel && tamanho > 0 && estavel >= 2))
                        {
                            Logar(codigo + " pronto: " + SissLogin.Sanear(estado));
                            ExportarXml(core, codigo);
                            return;
                        }
                    }
                }
                else
                {
                    /* Página trocada (login, vazio, erro do servidor): guarda
                       uma vez para o log não crescer sem limite. */
                    if (vistos.Count <= 3)
                    {
                        Logar(codigo + " estado: " + SissLogin.Sanear(estado));
                    }
                }
            }
            Logar(codigo + " vistos: " + SissLogin.Sanear(string.Join(" / ", vistos.ToArray())));
            throw new Exception("Geração de " + codigo + ": o relatório não terminou em 5 minutos ("
                + SissLogin.Sanear(ultimo) + ").");
        }

        private static void ExportarXml(CoreWebView2 core, string codigo)
        {
            string bruto;
            string gerado = SissLogin.Assistido(core, ScriptExportarXml(), 180000, null, out bruto);
            if (gerado.StartsWith("FALHA", StringComparison.Ordinal))
            {
                throw new Exception("Exportação de " + codigo + ": " +
                    SissLogin.Sanear(SissLogin.DepoisDe(gerado, "FALHA")));
            }
            if (!gerado.StartsWith("XML|", StringComparison.Ordinal))
            {
                throw new Exception("Resposta inesperada de " + codigo + ".");
            }

            int tamanho;
            string prefixo = gerado.Substring(4);
            int barra = prefixo.IndexOf('|');
            if (barra >= 0) prefixo = prefixo.Substring(0, barra);
            if (!int.TryParse(prefixo.Trim(), out tamanho) || tamanho <= 0 || tamanho > 60_000_000)
            {
                throw new Exception("Tamanho do relatório " + codigo + " inválido (" + prefixo + ").");
            }

            StringBuilder xml = new StringBuilder(tamanho);
            int offset = 0;
            while (offset < tamanho)
            {
                string fatia = SissLogin.PuxarFatia(core, offset, Math.Min(offset + 200000, tamanho));
                if (fatia.Length == 0)
                {
                    throw new Exception("Leitura de " + codigo + " interrompida em " + offset + " de " + tamanho + " car.");
                }
                xml.Append(fatia);
                offset += fatia.Length;
            }

            string totalNaPagina = SissLogin.Script(core, "(String(window.__sissCsv||'').length)", 10000);
            int totalReal;
            if (!int.TryParse(totalNaPagina.Trim(), out totalReal) || totalReal != offset)
            {
                throw new Exception("Relatório " + codigo + " montado (" + offset + ") difere da página (" +
                    SissLogin.Sanear(totalNaPagina) + ").");
            }

            _textoDoRelatorio = xml.ToString();
            SissLogin.Script(core, "try{window.__sissCsv='';}catch(e){}", 4000);
        }

        /* Estado por thread: cada leitura roda na própria STA, podendo haver
           várias abas simultâneas na mesma sessão do SISS. */
        [ThreadStatic] private static string _textoDoRelatorio;
        [ThreadStatic] private static string _dialogo;

        private static string ScriptClicarGerar()
        {
            return
                "(function(){" +
                "function $id(x){return document.getElementById(x);}" +
                "var btn=$id('rptViewer_ctl04_ctl00');" +
                "if(!btn){return 'FALHA;sem botão View Report na página';}" +
                "if(btn.disabled){return 'FALHA;botão View Report desabilitado';}" +
                /* O clique dispara o postback da página; se ele acontecer
                   dentro desta chamada, o script nunca devolve. Agenda para
                   o próximo ciclo e responde já. */
                "setTimeout(function(){try{btn.click();}catch(e){}},60);" +
                "return 'OK';" +
                "})()";
        }

        /* Estado do relatório depois do clique: tamanho do conteúdo visível,
           marca de fim e se a exportação já está disponível. */
        private static string ScriptEstadoRelatorio()
        {
            return
                "(function(){" +
                "function $id(x){return document.getElementById(x);}" +
                "var vis=$id('VisibleReportContentrptViewer_ctl09');" +
                "var txt=vis?((vis.innerText||vis.textContent||'')||''):'';" +
                "var corpo=(document.body&&document.body.innerText)||'';" +
                "var erro='';" +
                "var m=corpo.match(/(Ocorreu um erro|Erro ao executar|não foi possível|informe um valor|selecione um valor|parâmetro)[^\\n]{0,120}/i);" +
                "if(m){erro=m[0].replace(/\\s+/g,' ').slice(0,140);}" +
                "var exporta='nao';" +
                "try{var fv=window.$find&&window.$find('rptViewer');var iv=fv?fv._getInternalViewer():null;" +
                "if(iv&&iv.ExportUrlBase){exporta='sim';}}catch(e){}" +
                "return 'EST|'+txt.length+'|'+(/fim do relat/i.test(txt)?'FIM':'-')+'|'+exporta+'|'+erro+'|'+location.pathname;" +
                "})()";
        }

        private static string ScriptExportarXml()
        {
            return
                "(async function(){" +
                "try{" +
                "var iv=window.$find('rptViewer')._getInternalViewer();" +
                "if(!iv||!iv.ExportUrlBase){return 'FALHA;ExportUrlBase indisponível';}" +
                "var resp=await fetch(iv.ExportUrlBase+'XML',{credentials:'same-origin'});" +
                "if(!resp.ok){return 'FALHA;XML HTTP '+resp.status;}" +
                "var xml=await resp.text();" +
                "window.__sissCsv=xml;" +
                "return 'XML|'+xml.length;" +
                "}catch(er){return 'FALHA;'+String(er&&er.message||er).slice(0,110);}" +
                "})()";
        }

        private static int ContarLinhas(string csv)
        {
            if (string.IsNullOrEmpty(csv)) return 0;
            int linhas = 0;
            foreach (char c in csv) if (c == '\n') linhas++;
            return Math.Max(0, linhas);
        }

        private static void Esperar(Task tarefa, int ms)
        {
            DateTime limite = DateTime.UtcNow.AddMilliseconds(ms);
            while (!tarefa.IsCompleted && DateTime.UtcNow < limite)
            {
                Application.DoEvents();
                Thread.Sleep(40);
            }
        }

        private static string InfoJson(JaciRelatorioResultado resultado)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"arquivos\":[");
            for (int i = 0; i < resultado.Arquivos.Count; i++)
            {
                JaciRelatorioArquivo a = resultado.Arquivos[i];
                if (i > 0) sb.Append(',');
                sb.Append("{\"codigo\":\"").Append(Json(a.Codigo))
                  .Append("\",\"nome\":\"").Append(Json(a.Nome))
                  .Append("\",\"linhas\":").Append(a.Linhas)
                  .Append(",\"chars\":").Append(a.Texto.Length)
                  .Append(",\"de\":\"").Append(Json(a.De))
                  .Append("\",\"ate\":\"").Append(Json(a.Ate))
                  .Append("\",\"erro\":\"").Append(Json(a.Erro))
                  .Append("\",\"vazio\":").Append(a.Vazio ? "true" : "false")
                  .Append(",\"nalista\":").Append(a.NaLista ? "true" : "false").Append("}");
            }
            sb.Append("]}");
            return sb.ToString();
        }

        private static string JsonErro(string mensagem)
        {
            return "{\"ok\":false,\"erro\":\"" + Json(mensagem) + "\"}";
        }

        private static string Json(string valor)
        {
            if (string.IsNullOrEmpty(valor)) return "";
            StringBuilder sb = new StringBuilder(valor.Length + 16);
            foreach (char ch in valor)
            {
                switch (ch)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (ch < 32)
                        {
                            sb.Append("\\u").Append(((int)ch).ToString("x4"));
                        }
                        else
                        {
                            sb.Append(ch);
                        }
                        break;
                }
            }
            return sb.ToString();
        }
    }
}
