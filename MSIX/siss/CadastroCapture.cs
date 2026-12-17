using Microsoft.Web.WebView2.Core;
using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace AcompanhamentoConsultas
{
    /* Um arquivo de cadastros baixado do Power BI do SissOnline. */
    public sealed class JaciCadastroArquivo
    {
        public string Chave = "";      // cadastro, condicoes, usuario, social, duplicidades
        public string Nome = "";       // nome da página no relatório
        public string Relatorio = "";  // relatório do Power BI de onde veio
        public string Texto = "";      // CSV (vírgula) com cabeçalho
        public int Linhas;             // linhas de dados (sem cabeçalho)
    }

    /* Um relatório que a conta vê na lista do Power BI, sem baixar nada. */
    public sealed class JaciCadastroLista
    {
        public string Chave = "";      // cadastro, duplicidades, procedimentos...
        public string Nome = "";       // nome exato usado na grade
        public bool NaLista;
    }

    public sealed class JaciCadastroResultado
    {
        public bool Ok;
        public string Erro = "";
        public List<string> Faltando = new List<string>();
        public List<JaciCadastroArquivo> Arquivos = new List<JaciCadastroArquivo>();
        public List<JaciCadastroLista> Relatorios = new List<JaciCadastroLista>();
    }

    /* Os scripts de login (cartão + desafio) e os utilitários de execução
       continuam sendo os do Acompanhamento de Consultas. Eles são privados
       naquele arquivo, e o Jaci compila a MESMA fonte dentro deste assembly;
       a fachada abaixo os alcança sem alterar nem duplicar UMA linha deles.
       Se o Acompanhamento renomear algo, o erro diz exatamente o quê. */
    internal static class SissLogin
    {
        private const BindingFlags Estatico =
            BindingFlags.NonPublic | BindingFlags.Static;

        private static readonly Dictionary<string, MethodInfo> Cache =
            new Dictionary<string, MethodInfo>();
        private static readonly object Trava = new object();

        private static MethodInfo Metodo(string nome, params Type[] tipos)
        {
            lock (Trava)
            {
                MethodInfo guardado;
                if (Cache.TryGetValue(nome, out guardado))
                {
                    return guardado;
                }
                MethodInfo achado = typeof(SissCapture).GetMethod(
                    nome, Estatico, null, tipos, null);
                if (achado == null)
                {
                    throw new InvalidOperationException(
                        "O capturador do Acompanhamento de Consultas mudou: o método '"
                        + nome + "' não existe mais. Atualize MSIX/siss/CadastroCapture.cs.");
                }
                Cache[nome] = achado;
                return achado;
            }
        }

        private static object Chamar(string nome, Type[] tipos, params object[] args)
        {
            return Metodo(nome, tipos).Invoke(null, args);
        }

        internal static string Script(CoreWebView2 core, string script, int ms)
        {
            return (string)Chamar("ScriptSync",
                new[] { typeof(CoreWebView2), typeof(string), typeof(int) },
                core, script, ms);
        }

        internal static bool Navegar(CoreWebView2 core, string url, int ms)
        {
            return (bool)Chamar("NavegarSync",
                new[] { typeof(CoreWebView2), typeof(string), typeof(int) },
                core, url, ms);
        }

        internal static string Assistido(CoreWebView2 core, string script, int ms,
            string caminhoAlvo, out string ultimoCaminho)
        {
            object[] args = { core, script, ms, caminhoAlvo, null };
            string resposta = (string)Metodo("ScriptAssistido",
                new[]
                {
                    typeof(CoreWebView2), typeof(string), typeof(int),
                    typeof(string), typeof(string).MakeByRefType()
                }).Invoke(null, args);
            ultimoCaminho = (string)args[4];
            return resposta;
        }

        internal static string Estado(CoreWebView2 core)
        {
            return (string)Chamar("EstadoLoginAgora",
                new[] { typeof(CoreWebView2) }, core);
        }

        internal static string TextoPopup(CoreWebView2 core)
        {
            return (string)Chamar("TextoPopupEFechar",
                new[] { typeof(CoreWebView2) }, core);
        }

        internal static string Metricas(CoreWebView2 core)
        {
            return (string)Chamar("MetricasPagina",
                new[] { typeof(CoreWebView2) }, core);
        }

        internal static string Literal(string valor)
        {
            return (string)Chamar("Literal",
                new[] { typeof(string) }, valor);
        }

        internal static string Sanear(string texto)
        {
            return (string)Chamar("Sanear",
                new[] { typeof(string) }, texto);
        }

        internal static string DepoisDe(string texto, string prefixo)
        {
            return (string)Chamar("DepoisDe",
                new[] { typeof(string), typeof(string) }, texto, prefixo);
        }

        internal static string PastaUsuario()
        {
            return (string)Chamar("PastaUsuario", new Type[0]);
        }

        internal static string ScriptLoginEnviar()
        {
            return (string)Chamar("ScriptLoginEnviar", new Type[0]);
        }

        internal static string ScriptChallengePreencher()
        {
            return (string)Chamar("ScriptChallengePreencher", new Type[0]);
        }

        internal static string ScriptLoginAjax()
        {
            return (string)Chamar("ScriptLoginAjax", new Type[0]);
        }

        /* Um script privado do capturador (por exemplo, o clique no menu de
           Relatórios). O Jaci usa a mesma fonte compilada aqui dentro. */
        internal static string ScriptPrivado(string nome)
        {
            return (string)Chamar(nome, new Type[0]);
        }

        /* Depois de autenticar o cartão, o SISS pede o estabelecimento; sem
           essa escolha /start responde 200 vazio. Faz a escolha e confirma a
           página inicial — o mesmo caminho que a captura da agenda usa. */
        internal static bool PrepararInicio(CoreWebView2 core)
        {
            try
            {
                return (bool)Metodo("AbrirUnidadeEPaginaInicial",
                    new[] { typeof(CoreWebView2), typeof(SissPedido) })
                    .Invoke(null, new object[] { core, null });
            }
            catch
            {
                return false;
            }
        }

        /* Preenche todos os filtros do relatório com "selecionar tudo" e o
           período nos campos de data — o mesmo preenchimento já usado e
           validado na captura da agenda (cascata de dropdowns do PEC). */
        internal static string ScriptFiltros(string dataInicial, string dataFinal)
        {
            return (string)Metodo("ScriptCascataFiltros",
                new[] { typeof(string), typeof(string), typeof(List<string>) })
                .Invoke(null, new object[] { dataInicial, dataFinal, new List<string>() });
        }

        internal static bool EsperarUrl(CoreWebView2 core, string trecho, int ms)
        {
            return (bool)Chamar("EsperarUrlSync",
                new[] { typeof(CoreWebView2), typeof(string), typeof(int) },
                core, trecho, ms);
        }

        /* Puxa uma fatia do CSV com verificação de comprimento — a mesma
           proteção contra perda silenciosa usada na agenda. */
        internal static string PuxarFatia(CoreWebView2 core, int inicio, int fim)
        {
            object[] args = { core, inicio, fim, 0 };
            return (string)Metodo("PuxarFatiaCsv",
                new[] { typeof(CoreWebView2), typeof(int), typeof(int), typeof(int).MakeByRefType() })
                .Invoke(null, args);
        }
    }

    /// <summary>
    /// Baixa os quatro arquivos de cadastro do Power BI embutido do SissOnline.
    /// Usa a MESMA janela oculta e o MESMO login por cartão/senha/desafio do
    /// Acompanhamento de Consultas.
    ///
    /// São DOIS relatórios do Power BI:
    ///  - "SAÚDE DA FAMÍLIA - FICHA DE CADASTRO INDIVIDUAL" (3 páginas úteis:
    ///    cadastro, auto referido e usuário saúde, + a sociodemográfica);
    ///  - "CADASTROS DE USUÁRIOS DA SAÚDE" (página "CADASTROS DETALHADOS",
    ///    que traz equipe, microárea, cartão e telefones).
    ///
    /// A lista de relatórios depende do login: o acesso de ACS vê 5 e não vê
    /// o de cadastros; o de enfermeiro vê 44. Por isso o resultado diz o que
    /// faltou, em vez de falhar inteiro.
    /// </summary>
    public static class JaciCadastroBridge
    {
        private const string UrlRelatoriosPowerBi =
            "https://pec.jundiai.sp.gov.br/PowerBI/RelatoriosPowerBI";

        private const string RelatorioCadastro =
            "SAÚDE DA FAMÍLIA - FICHA DE CADASTRO INDIVIDUAL";
        private const string RelatorioDuplicidades =
            "CADASTROS DE USUÁRIOS DA SAÚDE";
        private const string RelatorioProcedimentos =
            "MONITORAMENTO DE PROCEDIMENTOS LANÇADOS";
        private const string RelatorioTempoAmb =
            "MONITORAMENTO DO TEMPO DE ADMISSÃO E ATENDIMENTO - AMB";
        private const string RelatorioAdmissoes =
            "MONITORAMENTO DE ATENDIMENTOS (ADMISSÕES) - ATENÇÃO BÁSICA E ESPECIALIZADA";

        /* Cada página: chave do arquivo, nome exato, trechos proibidos e as
           colunas que identificam a tabela certa dentro da página. */        private static readonly string[][] PaginasCadastro =
        {
            new[] { "cadastro",    "CADASTRO - ANÁLISE DETALHADA", "", "ESTABELECIMENTO|LOGRADOURO" },
            new[] { "condicoes",   "INFORMAÇÕES QUESTIONÁRIO AUTO REFERIDO", "", "DOENÇA CARDÍACA|USUÁRIO SAÚDE NOME" },
            new[] { "usuario",     "USUÁRIO SAÚDE - ANÁLISE DETALHADA", "", "CADASTRO CNS|ÓBITO" }
        };

        private static readonly string[][] PaginasDuplicidades =
        {
            new[] { "duplicidades", "CADASTROS DETALHADOS", "", "CIDADÃO NOME|CNS|UNIDADE" }
        };

        /* O painel de procedimentos usa uma tabela dinâmica (pivotTable),
           não tableEx. A página única se chama PROCEDIMENTOS e o cabeçalho
           traz a ocupação de quem realizou. */
        private static readonly string[][] PaginasProcedimentos =
        {
            new[] { "procedimentos", "PROCEDIMENTOS", "", "PROCEDIMENTO|OCUPAÇÃO" }
        };

        /* O painel de tempo de admissão e atendimento (AMB) traz o tempo
           entre a chegada e o atendimento por tipo de admissão. Sem exigir
           coluna fixa: o exportador escolhe a maior tabela da página. */
        private static readonly string[][] PaginasTempoAmb =
        {
            new[] { "tempo-amb", "TEMPO DE ADMISSÃO", "", "PROFISSIONAL|ESPECIALIDADE" }
        };

        /* O painel de admissões da atenção básica e especializada. A página
           com diagnóstico, faixa etária e sexo é a que melhora o CID/CIAP2/
           CIPESC dos atendimentos. O exportador escolhe a maior tabela. */
        private static readonly string[][] PaginasAdmissoes =
        {
            new[] { "admissoes", "ATENDIMENTOS POR DIAGNÓSTICO, FAIXA ETÁRIA E SEXO", "", "FAIXA|SEXO" }
        };

        /* Relatórios do Power BI que o teste de acesso confere na lista. A
           chave é a mesma dos arquivos baixados; os trechos proibidos evitam
           confundir o relatório com a versão "consolidado" ou "domiciliar",
           que são outros relatórios. */
        private static readonly string[][] AlvosPowerBi =
        {
            new[] { "cadastro", RelatorioCadastro, "CONSOLIDADO", "DOMICILIAR" },
            new[] { "duplicidades", RelatorioDuplicidades, "", "" },
            new[] { "procedimentos", RelatorioProcedimentos, "", "" },
            new[] { "tempo-amb", RelatorioTempoAmb, "CONSOLIDADO", "" },
            new[] { "admissoes", RelatorioAdmissoes, "CONSOLIDADO", "" }
        };

        /* Cada operação roda na própria thread STA. O estado de execução
           fica nesta thread para duas leituras simultâneas (abas diferentes)
           não trocarem log, unidade ou usuário uma da outra. */
        [ThreadStatic] private static string _log;
        [ThreadStatic] private static string _unidade;
        [ThreadStatic] private static string _usuario;

        private static void Logar(string mensagem)
        {
            if (string.IsNullOrEmpty(_log)) return;
            try
            {
                File.AppendAllText(_log,
                    DateTime.Now.ToString("HH:mm:ss") + " " + mensagem + "\r\n");
            }
            catch { }
        }

        public static string Capture(string cartao, string senha, string desafio,
            out JaciCadastroResultado resultado)
        {
            return Capture(cartao, senha, desafio, "todos", out resultado);
        }

        public static string Capture(string cartao, string senha, string desafio,
            string alvo, out JaciCadastroResultado resultado)
        {
            resultado = new JaciCadastroResultado();
            _usuario = "";
            _unidade = "";
            _log = null;

            string caminhoLog = Path.Combine(Path.GetTempPath(), "jaci-cadastros.log");
            if (Environment.GetEnvironmentVariable("JACI_CAD_LOG") == "1")
            {
                _log = caminhoLog;
                try { File.WriteAllText(_log, ""); } catch { }
            }

            if (string.IsNullOrWhiteSpace(cartao) || string.IsNullOrWhiteSpace(senha))
            {
                return JsonErro("Informe usuário e senha do SissOnline.");
            }
            string mapa = SissCapture.MontarMapaDesafio(desafio);
            if (mapa == null)
            {
                return JsonErro("Informe o desafio do cartão (16 caracteres).");
            }

            SissJanela janela = null;
            IDisposable sessao = null;
            try
            {
                sessao = SissSessaoCompartilhada.Adquirir(cartao, senha, desafio);
                janela = new SissJanela();
                SissJanela form = janela;
                JaciCadastroResultado saida = resultado;
                string qual = alvo;
                form.Load += delegate { Rodar(form, cartao, senha, mapa, qual, saida); };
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
                    ? "A captura de cadastros falhou sem detalhes."
                    : resultado.Erro);
            }
            return InfoJson(resultado);
        }

        private static void Rodar(SissJanela janela, string cartao, string senha,
            string mapa, string alvo, JaciCadastroResultado resultado)
        {
            try
            {
                string pasta = SissLogin.PastaUsuario();
                Directory.CreateDirectory(pasta);
                Logar("perfil: " + pasta);

                Task<CoreWebView2Environment> criando =
                    CoreWebView2Environment.CreateAsync(null, pasta,
                        new CoreWebView2EnvironmentOptions(
                            "--disable-background-timer-throttling " +
                            "--disable-backgrounding-occluded-windows " +
                            "--disable-renderer-backgrounding"));
                Esperar(criando, 30000);
                if (!criando.IsCompleted)
                {
                    throw new Exception("O WebView2 não abriu o perfil em 30s.");
                }
                CoreWebView2Environment ambiente = criando.GetAwaiter().GetResult();

                Task inicializacao = janela.Controle.EnsureCoreWebView2Async(ambiente);
                Esperar(inicializacao, 30000);
                if (!inicializacao.IsCompleted)
                {
                    throw new Exception("O WebView2 interno não terminou de inicializar (30s).");
                }
                /* O evento CoreWebView2InitializationCompleted pode ser
                   entregue um ciclo depois do Ensure...: bombeia mais um
                   pouco e, se preciso, lê o controle direto. */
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
                    if (destino.StartsWith("https://pec.jundiai.sp.gov.br",
                            StringComparison.OrdinalIgnoreCase) ||
                        destino.StartsWith("about:", StringComparison.OrdinalIgnoreCase))
                    {
                        return;
                    }
                    ev.Cancel = true;
                };

                SissSessaoCompartilhada.Anexar(core);
                Logar("sessao anexada");

                ListarERelatorios(core, alvo, resultado);
                resultado.Ok = true;
                Logar("fim: " + resultado.Arquivos.Count + " arquivos");
            }
            catch (Exception ex)
            {
                resultado.Ok = false;
                resultado.Erro = ex.Message;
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

        /* Login por cartão + desafio: mesma sequência do Acompanhamento. */
        internal static void Entrar(CoreWebView2 core, string cartao, string senha,
            string mapa)
        {
            if (!SissLogin.Navegar(core, SissCapture.UrlLogin, 40000))
            {
                throw new Exception("A página de login do SISS não carregou (40s).");
            }
            Logar("tela de login");

            bool logado = false;
            bool precisaUnidade = false;
            string falha = "";
            string estado = "ESPERA";
            string auxAuth = "";
            for (int rodada = 1; rodada <= 5 && !logado && falha.Length == 0; rodada++)
            {
                Logar("login rodada " + rodada);
                if (rodada == 1)
                {
                    string rA = SissLogin.Script(core, SissLogin.ScriptLoginEnviar()
                        .Replace("__CARTAO__", SissLogin.Literal(cartao))
                        .Replace("__SENHA__", SissLogin.Literal(senha)), 20000);
                    if (rA.StartsWith("FALHA", StringComparison.Ordinal))
                    {
                        falha = "Preenchimento do login (rodada 1): "
                            + SissLogin.Sanear(SissLogin.DepoisDe(rA, "FALHA"));
                        break;
                    }
                    if (rA.IndexOf("ja-logado", StringComparison.Ordinal) >= 0)
                    {
                        logado = true;
                        break;
                    }
                }
                else
                {
                    DateTime limDesafio = DateTime.UtcNow.AddSeconds(20);
                    while (DateTime.UtcNow < limDesafio && !logado && falha.Length == 0)
                    {
                        estado = SissLogin.Estado(core);
                        if (estado.StartsWith("DESAFIO", StringComparison.Ordinal) ||
                            estado.StartsWith("POPUP", StringComparison.Ordinal) ||
                            estado.StartsWith("SAIU", StringComparison.Ordinal))
                        {
                            break;
                        }
                        /* Cartão aceito e desafio já respondido: /start vazio
                           (ou /unidades) quer dizer que falta escolher o
                           estabelecimento. O login terminou; a escolha vem
                           depois. */
                        if (rodada >= 2 &&
                            (estado.StartsWith("VAZIO", StringComparison.Ordinal) ||
                             estado.StartsWith("UNIDADES", StringComparison.Ordinal)))
                        {
                            logado = true;
                            precisaUnidade = true;
                            break;
                        }
                        Application.DoEvents();
                        Thread.Sleep(700);
                    }
                    if (logado) break;
                    if (estado.StartsWith("POPUP", StringComparison.Ordinal))
                    {
                        falha = "Entrada recusada pelo servidor (rodada " + rodada + "): "
                            + SissLogin.Sanear(SissLogin.TextoPopup(core));
                        break;
                    }
                    if (estado.StartsWith("SAIU", StringComparison.Ordinal))
                    {
                        logado = true;
                        break;
                    }
                    if (!estado.StartsWith("DESAFIO", StringComparison.Ordinal))
                    {
                        falha = "Desafio não apareceu (rodada " + rodada + ", estado "
                            + SissLogin.Sanear(estado) + "; página: "
                            + SissLogin.Metricas(core) + ").";
                        break;
                    }

                    string rB = SissLogin.Script(core,
                        SissLogin.ScriptChallengePreencher().Replace("__MAPA__", mapa), 12000);
                    if (rB.StartsWith("FALHA", StringComparison.Ordinal))
                    {
                        falha = "Preenchimento do desafio (rodada " + rodada + "): "
                            + SissLogin.Sanear(SissLogin.DepoisDe(rB, "FALHA"));
                        break;
                    }
                    string caminhoAuth;
                    string rC = SissLogin.Assistido(core, SissLogin.ScriptLoginAjax(),
                        20000, null, out caminhoAuth);
                    if (rC.StartsWith("FALHA", StringComparison.Ordinal))
                    {
                        string detalhe = SissLogin.Sanear(SissLogin.DepoisDe(rC, "FALHA"));
                        /* O SISS bloqueia logins seguidos: repetir na hora só
                           prolonga o bloqueio. Para e pede uma espera. */
                        if (detalhe.IndexOf("inv", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            falha = "O SISS recusou o desafio (\"Dados inválidos\"). "
                                + "Ele bloqueia tentativas de login seguidas: aguarde alguns "
                                + "minutos e tente de novo.";
                            break;
                        }
                        falha = "Autenticação do desafio (rodada " + rodada + "): " + detalhe;
                        break;
                    }
                    string rdb = SissLogin.Script(core, "(String(window.__dbg||''))", 6000);
                    if (rdb.IndexOf("tokLen=0", StringComparison.Ordinal) >= 0)
                    {
                        falha = "Servidor recusou o desafio (rodada " + rodada + "): "
                            + SissLogin.Sanear(rdb);
                        break;
                    }
                    SissLogin.Script(core,
                        "try{document.forms[0].submit();}catch(e){}", 6000);
                }

                DateTime limiteRodada = DateTime.UtcNow.AddSeconds(30);
                int ciclosDesafio = 0;
                int ciclosAuth = 0;
                while (DateTime.UtcNow < limiteRodada)
                {
                    estado = SissLogin.Estado(core);
                    if (estado.StartsWith("SAIU", StringComparison.Ordinal))
                    {
                        logado = true;
                        break;
                    }
                    if (estado.StartsWith("POPUP", StringComparison.Ordinal))
                    {
                        falha = "Entrada recusada pelo servidor (rodada " + rodada + "): "
                            + SissLogin.Sanear(SissLogin.TextoPopup(core));
                        break;
                    }
                    if (rodada >= 2 &&
                        (estado.StartsWith("VAZIO", StringComparison.Ordinal) ||
                         estado.StartsWith("UNIDADES", StringComparison.Ordinal)))
                    {
                        logado = true;
                        precisaUnidade = true;
                        break;
                    }
                    if (estado.StartsWith("AUTH", StringComparison.Ordinal))
                    {
                        ciclosAuth++;
                        if (ciclosAuth == 8)
                        {
                            SissLogin.Navegar(core, SissCapture.UrlStart, 25000);
                            estado = SissLogin.Estado(core);
                            if (estado.StartsWith("SAIU", StringComparison.Ordinal))
                            {
                                logado = true;
                                break;
                            }
                        }
                        if (ciclosAuth == 10 || ciclosAuth == 25)
                        {
                            auxAuth = SissLogin.Metricas(core);
                        }
                        Application.DoEvents();
                        Thread.Sleep(800);
                        continue;
                    }
                    if (estado.StartsWith("DESAFIO", StringComparison.Ordinal))
                    {
                        ciclosDesafio++;
                        if (rodada == 1 || ciclosDesafio >= 10)
                        {
                            break;
                        }
                        Application.DoEvents();
                        Thread.Sleep(800);
                        continue;
                    }
                    Application.DoEvents();
                    Thread.Sleep(800);
                }

                if (logado || falha.Length > 0) break;
                if (rodada == 1 && !estado.StartsWith("DESAFIO", StringComparison.Ordinal))
                {
                    falha = "Desafio não apareceu (rodada 1, estado "
                        + SissLogin.Sanear(estado) + "; página: "
                        + SissLogin.Metricas(core) + ").";
                    break;
                }
                if (rodada >= 4 && estado.StartsWith("AUTH", StringComparison.Ordinal))
                {
                    falha = "Login do SISS não avançou (AUTH travado após 2 tentativas; página: "
                        + SissLogin.Metricas(core)
                        + (auxAuth.Length > 0 ? "; antes: " + auxAuth : "") + ").";
                    break;
                }
            }

            if (falha.Length > 0) throw new Exception(falha);
            if (!logado) throw new Exception("O SISS não concluiu o login. Tente de novo em alguns minutos.");
            /* Sessão já existente pode estar sem estabelecimento escolhido:
               /start vazio (ou a tela /unidades) pede a escolha. */
            if (!precisaUnidade)
            {
                string depois = SissLogin.Estado(core);
                if (depois.StartsWith("VAZIO", StringComparison.Ordinal) ||
                    depois.StartsWith("UNIDADES", StringComparison.Ordinal))
                {
                    precisaUnidade = true;
                }
            }
            if (precisaUnidade)
            {
                Logar("escolhendo o estabelecimento");
                if (!SissLogin.PrepararInicio(core))
                {
                    throw new Exception("Entrei no SISS, mas a página inicial não abriu "
                        + "(a escolha da unidade não confirmou).");
                }
                Logar("pagina inicial pronta");
            }
            Thread.Sleep(1200);
            /* O menu inicial mostra o nome de quem entrou. Ele preenche a
               tela de identidade da primeira abertura. */
            LerUsuario(core);
        }

        /* Lê o nome do profissional logado. A página muda de layout entre
           versões do SISS, então tenta os seletores conhecidos por alguns
           segundos e recusa valor que seja só número (o cartão). */
        private static void LerUsuario(CoreWebView2 core)
        {
            DateTime ate = DateTime.UtcNow.AddSeconds(12);
            while (DateTime.UtcNow < ate && string.IsNullOrWhiteSpace(_usuario))
            {
                string script =
                    "(function(){var s=['#UserName','#lblUserName','#lblNomeUsuario','#NomeUsuario'," +
                    "'#nomeUsuario','#UsuarioLogado','#usuarioLogado','.username','.user-name','.nome-usuario'];" +
                    "for(var i=0;i<s.length;i++){var el=document.querySelector(s[i]);if(el){" +
                    "var t=(el.textContent||'').replace(/\\s+/g,' ').trim();" +
                    "if(t&&t.length>2&&t.length<90&&!/^[0-9]+$/.test(t)){return t;}}}return '';})()";
                string nome = "";
                try { nome = SissLogin.Script(core, script, 4000); } catch { }
                nome = (nome ?? "").Trim();
                if (nome.Length > 2)
                {
                    _usuario = nome;
                    Logar("usuario: " + SissLogin.Sanear(_usuario));
                    return;
                }
                Thread.Sleep(700);
            }
            if (string.IsNullOrWhiteSpace(_usuario))
            {
                try
                {
                    string ids = SissLogin.Script(core,
                        "(function(){var out=[];var els=document.querySelectorAll('[id]');" +
                        "for(var i=0;i<els.length&&out.length<12;i++){var id=els[i].id||'';" +
                        "if(/user|nome|logado/i.test(id))out.push(id);}return out.join(',');})()", 4000);
                    Logar("usuario nao encontrado; ids: " + SissLogin.Sanear(ids));
                }
                catch { }
            }
        }

        /* Abre a lista de relatórios do Power BI e baixa, em sequência, os dois
           relatórios de cadastro. A lista é refeita a cada relatório porque o
           clique troca a página para ReportEmbedded. */
        private static void ListarERelatorios(CoreWebView2 core, string alvo,
            JaciCadastroResultado resultado)
        {
            Listar(core);

            /* Pedido do teste de acesso: só lê a lista do Power BI, sem baixar
               nenhum arquivo. A grade pagina de 10 em 10, mas o seletor do
               próprio site mostra 100 de uma vez. */
            if (alvo == "lista")
            {
                ListarSomenteLista(core, resultado);
                return;
            }

            /* Pedido específico do dimensionamento: só o painel de
               procedimentos por profissional. */
            if (alvo == "procedimentos")
            {
                try
                {
                    BaixarRelatorio(core, RelatorioProcedimentos, "", "",
                        PaginasProcedimentos, resultado);
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, RelatorioProcedimentos, ex);
                }
                return;
            }

            if (alvo == "tempo-amb")
            {
                try
                {
                    BaixarRelatorio(core, RelatorioTempoAmb, "CONSOLIDADO", "",
                        PaginasTempoAmb, resultado);
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, RelatorioTempoAmb, ex);
                }
                return;
            }

            if (alvo == "admissoes")
            {
                /* O sufixo "- consolidado" é outro relatório: não pode ser
                   confundido com o de admissões da atenção básica. */
                try
                {
                    BaixarRelatorio(core, RelatorioAdmissoes, "CONSOLIDADO", "",
                        PaginasAdmissoes, resultado);
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, RelatorioAdmissoes, ex);
                }
                return;
            }

            /* Os dois relatórios novos na mesma sessão: evita um segundo
               login. Se um falhar, o outro continua e a falha fica em
               Faltando. */
            if (alvo == "extras")
            {
                try
                {
                    BaixarRelatorio(core, RelatorioTempoAmb, "CONSOLIDADO", "",
                        PaginasTempoAmb, resultado);
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, RelatorioTempoAmb, ex);
                }
                try
                {
                    Listar(core);
                    BaixarRelatorio(core, RelatorioAdmissoes, "CONSOLIDADO", "",
                        PaginasAdmissoes, resultado);
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, RelatorioAdmissoes, ex);
                }
                return;
            }

            /* Cadastro e Cadastros Detalhados são relatórios diferentes: uma
               falha em um não descarta os arquivos já obtidos do outro. */
            if (alvo != "duplicidades")
            {
                try
                {
                    BaixarRelatorio(core, RelatorioCadastro, "CONSOLIDADO", "DOMICILIAR",
                        PaginasCadastro, resultado);
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, RelatorioCadastro, ex);
                }
            }

            if (alvo != "cadastro")
            {
                try
                {
                    Listar(core);
                    BaixarRelatorio(core, RelatorioDuplicidades, "", "",
                        PaginasDuplicidades, resultado);
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, RelatorioDuplicidades, ex);
                }
            }
        }

        private static void RegistrarFalha(JaciCadastroResultado resultado,
            string relatorio, Exception ex)
        {
            string mensagem = ex != null ? ex.Message : "falha sem detalhes";
            resultado.Faltando.Add(relatorio + " (" + mensagem + ")");
            Logar("falha " + relatorio + ": " + mensagem);
        }

        /* /start → busca "BI" → Relatórios Power BI. Navegar direto para
           /PowerBI/RelatoriosPowerBI não popula a grade — e navegar DUAS vezes
           seguidas (MenuController e depois location.href) derruba a sessão
           com "Acesso violado". Então: uma navegação só, e a segunda apenas se
           a grade não aparecer. */
        private static void Listar(CoreWebView2 core)
        {
            Logar("abrir lista de relatorios");
            Logar("entrada: url=" + (core.Source ?? "")
                + " texto/titulo=" + SissLogin.Script(core,
                    "(document.body?document.body.innerText:'').length+'/'+(document.title||'')", 6000));

            /* Depois do login a página já vai para /start sozinha; ela demora
               a montar o menu. Renavegar enquanto isso derruba a sessão
               ("Acesso violado"), então espera a página atual terminar. */
            DateTime ateMenu = DateTime.UtcNow.AddSeconds(30);
            int ultimoTamanho = -1;
            DateTime proximoLog = DateTime.UtcNow.AddSeconds(5);
            while (DateTime.UtcNow < ateMenu)
            {
                string url = "";
                try { url = core.Source ?? ""; } catch { }
                string tamanho = SissLogin.Script(core,
                    "String((document.body?document.body.innerText:'').length)", 6000);
                int valor;
                int.TryParse(tamanho.Trim(), out valor);
                if (valor > 40 || url.IndexOf("/unidades", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    break;
                }
                if (DateTime.UtcNow >= proximoLog)
                {
                    Logar("menu carregando: url=" + url + " texto=" + valor);
                    proximoLog = DateTime.UtcNow.AddSeconds(5);
                }
                ultimoTamanho = valor;
                Application.DoEvents();
                Thread.Sleep(500);
            }

            /* Nesta conta o /start volta vazio: a escolha de unidade é uma
               tela à parte. */
            string urlMenu = "";
            try { urlMenu = core.Source ?? ""; } catch { }
            string textoMenu = SissLogin.Script(core,
                "String((document.body?document.body.innerText:'').length)", 6000).Trim();
            int tamanhoMenu;
            int.TryParse(textoMenu, out tamanhoMenu);
            if (tamanhoMenu <= 40
                && urlMenu.IndexOf("/unidades", StringComparison.OrdinalIgnoreCase) < 0)
            {
                Logar("start vazio; indo para /unidades");
                SissLogin.Navegar(core, "https://pec.jundiai.sp.gov.br/unidades", 40000);
                EsperarScript(core, "(document.body?document.body.innerText.length:0)+''",
                    20000, ">40");
            }

            string urlFinal = "";
            try { urlFinal = core.Source ?? ""; } catch { }
            string textoFinal = SissLogin.Script(core,
                "String((document.body?document.body.innerText:'').length)", 6000).Trim();
            int tamanhoFinal;
            int.TryParse(textoFinal, out tamanhoFinal);
            bool jaNoMenu = tamanhoFinal > 40
                && urlFinal.IndexOf("/login", StringComparison.OrdinalIgnoreCase) < 0;

            if (!jaNoMenu)
            {
                if (!SissLogin.Navegar(core, SissCapture.UrlStart, 40000))
                {
                    throw new Exception("O menu inicial do SISS não abriu (40s).");
                }
                EsperarScript(core, "(document.body?document.body.innerText.length:0)+''",
                    25000, ">40");
            }
            else
            {
                Logar("menu ja carregado: url=" + urlFinal);
            }
            if (MostrarUnidades(core))
            {
                Logar("tela de escolha de unidade");
                EscolherUnidade(core);
            }
            LerUsuario(core);

            SissLogin.Script(core,
                "try{MenuController.CallSubmit('PowerBI/RelatoriosPowerBI?10113');}catch(e){}",
                15000);

            if (!EsperarScript(core,
                    "(document.querySelectorAll('#gridRelatorios tbody tr').length) + ''",
                    30000, ">0"))
            {
                /* Só agora, e uma única vez, tenta o endereço direto. */
                string atual = "";
                try { atual = core.Source ?? ""; } catch { }
                Logar("grade nao veio por CallSubmit; url=" + atual);
                if (atual.IndexOf("RelatoriosPowerBI", StringComparison.OrdinalIgnoreCase) < 0)
                {
                    SissLogin.Script(core,
                        "try{window.location.href='/PowerBI/RelatoriosPowerBI?10113';}catch(e){}",
                        15000);
                }
                if (!EsperarScript(core,
                        "(document.querySelectorAll('#gridRelatorios tbody tr').length) + ''",
                        60000, ">0"))
                {
                    throw new Exception("A lista de relatórios do Power BI não carregou em 60s ("
                        + Diagnostico(core) + ").");
                }
            }
            Logar("lista pronta");
        }

        /* A tela de escolha de unidade é a que tem a grade
           #lttEstabelecimentos com as unidades do profissional. O menu comum
           também fala em "unidade" e tem <select>, então texto solto não serve
           de sinal. */
        private static bool MostrarUnidades(CoreWebView2 core)
        {
            string url = "";
            try { url = core.Source ?? ""; } catch { }
            if (url.IndexOf("/unidades", StringComparison.OrdinalIgnoreCase) >= 0) return true;
            string linhas = SissLogin.Script(core,
                "String(document.querySelectorAll('#lttEstabelecimentos tbody tr').length)", 8000);
            int total;
            return int.TryParse(linhas.Trim(), out total) && total > 0;
        }

        /* Escolhe o estabelecimento da equipe na tela intermediária. Ela é uma
           DataTable (#lttEstabelecimentos) com uma linha por unidade, ou um
           <select> em versões antigas. Sem achar a unidade, para em vez de
           capturar dados de outra. */
        private static void EscolherUnidade(CoreWebView2 core)
        {
            string escolha = SissLogin.Script(core,
                "(function(){" +
                "var norm=function(s){return String(s||'').normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').replace(/\\s+/g,' ').toUpperCase();};" +
                "var sels=[].slice.call(document.querySelectorAll('select'));" +
                "for(var i=0;i<sels.length;i++){var s=sels[i];" +
                " for(var j=0;j<s.options.length;j++){" +
                "  var t=norm(s.options[j].text);" +
                "  if(t.indexOf('ALMERINDA')>=0){" +
                "   s.selectedIndex=j;" +
                "   try{s.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){}" +
                "   return 'UNIDADE:'+s.options[j].text;}}}" +
                "var trs=[].slice.call(document.querySelectorAll('#lttEstabelecimentos tbody tr'));" +
                "var achadas=[];" +
                "for(var i=0;i<trs.length;i++){" +
                " var texto=norm(trs[i].innerText);" +
                " if(texto.indexOf('ALMERINDA')>=0){" +
                "  achadas.push(String(trs[i].innerText||'').replace(/\\s+/g,' ').trim());" +
                " }}" +
                "if(achadas.length){" +
                " for(var k=0;k<trs.length;k++){" +
                "  var texto=norm(trs[k].innerText);" +
                "  if(texto.indexOf('ALMERINDA')>=0){" +
                "   var comClique=trs[k].querySelector('[onclick]');" +
                "   var alvo=comClique||trs[k].querySelector('a')||trs[k];" +
                "   window.__jaciLinha=(comClique?(comClique.getAttribute('onclick')||''):'sem onclick');" +
                "   var nomeUnidade=(trs[k].cells&&trs[k].cells[0])?((trs[k].cells[0].querySelector('strong')||trs[k].cells[0]).innerText):trs[k].innerText;" +
                "   alvo.click();" +
                "   return 'LINHA:'+String(nomeUnidade||'').replace(/\\s+/g,' ').trim()" +
                "     +'|ROWS:'+achadas.length+'|'+achadas.join(' ;; ');" +
                "  }}" +
                "}" +
                "return 'SEMUNIDADE:'+trs.length+' linhas | '+[].slice.call(document.querySelectorAll('[id^=ltt],table')).slice(0,4).map(function(x){return x.id||x.className;}).join(' | ');" +
                "})()", 12000);
            _unidade = escolha.StartsWith("LINHA:", StringComparison.Ordinal)
                ? escolha.Substring(6).Split('|')[0].Trim()
                : escolha;
            Logar("unidade nome: " + SissLogin.Sanear(_unidade));
            Logar("unidade: " + SissLogin.Sanear(escolha));
            if (!escolha.StartsWith("UNIDADE", StringComparison.Ordinal)
                && !escolha.StartsWith("LINHA", StringComparison.Ordinal))
            {
                throw new Exception("A tela de escolha de unidade apareceu, mas não encontrei "
                    + "a unidade da equipe: " + SissLogin.Sanear(escolha));
            }

            if (escolha.StartsWith("UNIDADE", StringComparison.Ordinal))
            {
                string envio = SissLogin.Script(core,
                    "(function(){" +
                    "var bs=[].slice.call(document.querySelectorAll('button,input[type=submit],input[type=button],a.btn'));" +
                    "for(var i=0;i<bs.length;i++){" +
                    " var t=String(bs[i].value||bs[i].innerText||'').replace(/\\s+/g,' ').trim();" +
                    " if(/entrar|acessar|confirmar|selecionar|continuar|escolher/i.test(t)){" +
                    "  bs[i].click();return 'CLICOU:'+t;}}" +
                    "var f=document.forms[0];if(f){if(f.requestSubmit){f.requestSubmit();}else{f.submit();}return 'SUBMIT';}" +
                    "return 'SEMBOTAO';" +
                    "})()", 12000);
                Logar("unidade envio: " + SissLogin.Sanear(envio));
                if (envio.StartsWith("SEMBOTAO", StringComparison.Ordinal))
                {
                    throw new Exception("Escolhi a unidade, mas não achei como confirmar.");
                }
            }

            /* A linha abre o menu; espera a página do menu montar. */
            DateTime limite = DateTime.UtcNow.AddSeconds(40);
            while (DateTime.UtcNow < limite)
            {
                string tamanho = SissLogin.Script(core,
                    "String((document.body?document.body.innerText:'').length)", 6000);
                int valor;
                int.TryParse(tamanho.Trim(), out valor);
                if (valor > 100) return;
                Application.DoEvents();
                Thread.Sleep(600);
            }
            throw new Exception("Escolhi a unidade, mas o menu do SISS não abriu.");
        }

        private static void BaixarRelatorio(CoreWebView2 core, string nomeAlvo,
            string proibido1, string proibido2, string[][] paginas,
            JaciCadastroResultado resultado)
        {
            Logar("procurar relatorio: " + nomeAlvo);
            string abertura = SissLogin.Script(core,
                ScriptAbrirRelatorio(nomeAlvo, proibido1, proibido2), 90000);
            Logar("abertura: " + SissLogin.Sanear(abertura));

            if (abertura.StartsWith("FALTA", StringComparison.Ordinal))
            {
                /* A grade mostra só uma página (10 relatórios). Para perfis com
                   muitos relatórios, o nome procurado pode estar em outra
                   página. A busca da grade filtra todas as linhas, então o
                   relatório aparece na primeira página. */
                string busca = SissLogin.Script(core,
                    ScriptBuscarGrade(nomeAlvo), 12000);
                Logar("busca na grade: " + SissLogin.Sanear(busca));
                Application.DoEvents();
                Thread.Sleep(1200);
                abertura = SissLogin.Script(core,
                    ScriptAbrirRelatorio(nomeAlvo, proibido1, proibido2), 90000);
                Logar("abertura (apos busca): " + SissLogin.Sanear(abertura));
            }

            if (abertura.StartsWith("FALTA", StringComparison.Ordinal))
            {
                resultado.Faltando.Add(nomeAlvo);
                Logar("nao encontrado: " + nomeAlvo);
                return;
            }
            if (abertura.StartsWith("SEMAPI", StringComparison.Ordinal))
            {
                /* Sem o objeto RelatoriosPowerBI: usa o próprio clique da
                   linha (que dispara o window.open que a SissJanela converte
                   em navegação da mesma instância). */
                string clique = SissLogin.Script(core,
                    ScriptClicarRelatorio(nomeAlvo, proibido1, proibido2), 20000);
                if (!clique.StartsWith("OK", StringComparison.Ordinal))
                {
                    throw new Exception("Não consegui abrir o relatório '" + nomeAlvo + "': "
                        + SissLogin.Sanear(clique));
                }
            }
            else if (!abertura.StartsWith("TOKEN", StringComparison.Ordinal))
            {
                throw new Exception("Não consegui abrir o relatório '" + nomeAlvo + "': "
                    + SissLogin.Sanear(abertura));
            }

            string etapaPaginas = "";
            if (!EsperarModelo(core, 120000, out etapaPaginas))
            {
                throw new Exception("O relatório Power BI '" + nomeAlvo
                    + "' não abriu em 120s (" + etapaPaginas + "; "
                    + Diagnostico(core) + ").");
            }
            Logar("relatorio aberto: " + nomeAlvo + " (" + etapaPaginas + ")");
            /* O modelo responde antes de a tabela terminar de desenhar. Sem
               esta pausa o exportData(0) pode devolver ExportDataFailed. */
            Application.DoEvents();
            Thread.Sleep(4000);

            ExportarPaginas(core, nomeAlvo, paginas, resultado);
        }

        /* Lê a lista do Power BI sem baixar arquivo nenhum. A grade pagina de
           10 em 10, então pede 100 ao próprio seletor do site e, para o que
           ainda faltar, usa a caixa de pesquisa — o mesmo caminho de
           ScriptAbrirRelatorio. Devolve "OK|linhas|chave=1;chave=0". */
        private static void ListarSomenteLista(CoreWebView2 core, JaciCadastroResultado resultado)
        {
            string grade = SissLogin.Assistido(core, ScriptListaPowerBi(), 90000, null, out _);
            Logar("lista power bi: " + SissLogin.Sanear(grade));

            string[] partes = (grade ?? "").Split('|');
            if (!grade.StartsWith("OK|", StringComparison.Ordinal) || partes.Length < 3)
            {
                throw new Exception("A lista de relatórios do Power BI não abriu: "
                    + SissLogin.Sanear(grade));
            }

            Dictionary<string, bool> achados = new Dictionary<string, bool>();
            foreach (string par in partes[2].Split(';'))
            {
                int igual = par.IndexOf('=');
                if (igual <= 0) continue;
                achados[par.Substring(0, igual)] = par.Substring(igual + 1) == "1";
            }
            for (int i = 0; i < AlvosPowerBi.Length; i++)
            {
                string chave = AlvosPowerBi[i][0];
                bool naLista;
                achados.TryGetValue(chave, out naLista);
                resultado.Relatorios.Add(new JaciCadastroLista
                {
                    Chave = chave,
                    Nome = AlvosPowerBi[i][1],
                    NaLista = naLista
                });
                Logar("power bi " + chave + ": "
                    + (naLista ? "na lista" : "NAO apareceu"));
            }
        }

        private static string ScriptListaPowerBi()
        {
            StringBuilder alvos = new StringBuilder();
            for (int i = 0; i < AlvosPowerBi.Length; i++)
            {
                if (i > 0) alvos.Append(',');
                alvos.Append("[\"").Append(EscaparJs(AlvosPowerBi[i][0])).Append("\",")
                     .Append(SissLogin.Literal(AlvosPowerBi[i][1])).Append(',')
                     .Append(SissLogin.Literal(AlvosPowerBi[i][2])).Append(',')
                     .Append(SissLogin.Literal(AlvosPowerBi[i][3])).Append(']');
            }
            return
                "(async function(){" +
                "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
                "var ALVOS=[" + alvos + "];" +
                "var norm=function(s){return String(s||'').normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').replace(/\\s+/g,' ').trim().toUpperCase();};" +
                "var g=null;" +
                "for(var i=0;i<80&&!g;i++){g=document.getElementById('gridRelatorios');if(!g){await dorme(250);}}" +
                "if(!g){return 'FALHA;a lista de relatorios do Power BI nao abriu';}" +
                "function linhas(){return [].slice.call(g.querySelectorAll('tbody tr'));}" +
                "function nomes(){var ls=linhas();var out=[];" +
                "for(var i=0;i<ls.length;i++){out.push(norm(ls[i].innerText));}return out;}" +
                "function casar(achados){" +
                "var ls=nomes();" +
                "for(var i=0;i<ls.length;i++){" +
                "for(var j=0;j<ALVOS.length;j++){" +
                "var nome=norm(ALVOS[j][1]);var p1=norm(ALVOS[j][2]);var p2=norm(ALVOS[j][3]);" +
                "if(ls[i].indexOf(nome)===0&&(!p1||ls[i].indexOf(p1)<0)" +
                "&&(!p2||ls[i].indexOf(p2)<0)&&achados.indexOf(ALVOS[j][0])<0){" +
                "achados.push(ALVOS[j][0]);}}}}" +
                "for(var j=0;j<40&&!linhas().length;j++){await dorme(250);}" +
                "var achados=[];" +
                "var sel=document.querySelector('select[name=gridRelatorios_length]');" +
                "if(sel){try{sel.value='100';sel.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){}" +
                "try{if(window.jQuery){jQuery(sel).val('100').trigger('change');}}catch(e){}}" +
                "var antes=-1,parado=0;" +
                "for(var k=0;k<40;k++){" +
                "var n=linhas().length;" +
                "if(n===antes&&n>0){parado++;if(parado>=6){break;}}else{parado=0;antes=n;}" +
                "await dorme(250);}" +
                "casar(achados);" +
                "var faltam=[];" +
                "for(var x=0;x<ALVOS.length;x++){if(achados.indexOf(ALVOS[x][0])<0){faltam.push(x);}}" +
                "if(faltam.length&&linhas().length>0){" +
                "var inp=document.querySelector('#gridRelatorios_filter input');" +
                "if(inp){" +
                "for(var y=0;y<faltam.length;y++){" +
                "var alvo=ALVOS[faltam[y]];" +
                "try{inp.value=alvo[1];inp.dispatchEvent(new Event('input',{bubbles:true}));" +
                "inp.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'a'}));" +
                "if(window.jQuery){jQuery(inp).val(alvo[1]).trigger('keyup').trigger('input').trigger('change');}}" +
                "catch(e){}" +
                "for(var z=0;z<12;z++){await dorme(200);var ls=nomes();var achou=false;" +
                "var nome2=norm(alvo[1]);var p1=norm(alvo[2]);var p2=norm(alvo[3]);" +
                "for(var q=0;q<ls.length;q++){" +
                "if(ls[q].indexOf(nome2)===0&&(!p1||ls[q].indexOf(p1)<0)" +
                "&&(!p2||ls[q].indexOf(p2)<0)){achou=true;break;}}" +
                "if(achou){achados.push(alvo[0]);break;}}" +
                "}" +
                "try{inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}));" +
                "if(window.jQuery){jQuery(inp).val('').trigger('keyup').trigger('input').trigger('change');}}" +
                "catch(e){}" +
                "}" +
                "}" +
                "var partes=[];" +
                "for(var w=0;w<ALVOS.length;w++){" +
                "partes.push(ALVOS[w][0]+'='+(achados.indexOf(ALVOS[w][0])>=0?'1':'0'));}" +
                "return 'OK|'+linhas().length+'|'+partes.join(';');" +
                "})()";
        }

        /* A grade de relatórios pagina de 10 em 10. Digita o nome procurado na
           caixa de busca do DataTables para trazer a linha certa à primeira
           página, mesmo em perfis com dezenas de relatórios. */
        private static string ScriptBuscarGrade(string nome)
        {
            return "(function(){" +
                "var caixas=[].slice.call(document.querySelectorAll(" +
                "'#gridRelatorios_filter input,.dataTables_filter input," +
                "input[type=search],input[type=text]'));" +
                "if(!caixas.length) return 'SEMBUSCA';" +
                "var caixa=caixas[0];" +
                "caixa.focus();" +
                "caixa.value=" + SissLogin.Literal(nome) + ";" +
                "try{caixa.dispatchEvent(new Event('input',{bubbles:true}));}catch(e){}" +
                "try{caixa.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'a'}));}catch(e){}" +
                "try{caixa.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){}" +
                "return 'BUSCA:'+caixa.id+'|'+caixa.className+'|'+caixa.value;" +
                "})()";
        }

        /* Descobre o guid da linha pelo texto, pede o token à API do próprio
           site (RelatoriosPowerBI.ObterRelatorio), guarda em
           localStorage["SissPowerBI"] e agenda a navegação para depois de o
           script terminar. Sem window.open: a SissJanela não precisa
           interceptar popup nenhum. */
        private static string ScriptAbrirRelatorio(string nome, string proibido1,
            string proibido2)
        {
            string proibidos = "";
            if (!string.IsNullOrEmpty(proibido1))
            {
                proibidos += " && s.indexOf('" + EscaparJs(proibido1) + "')<0";
            }
            if (!string.IsNullOrEmpty(proibido2))
            {
                proibidos += " && s.indexOf('" + EscaparJs(proibido2) + "')<0";
            }
            return "(function(){" +
                "var norm=function(s){return String(s||'').normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').replace(/\\s+/g,' ').trim().toUpperCase();};" +
                "var trs=[].slice.call(document.querySelectorAll('#gridRelatorios tbody tr'));" +
                "var alvo=norm(" + SissLogin.Literal(nome) + ");" +
                "var tr=null;" +
                "for(var i=0;i<trs.length;i++){" +
                "  var s=norm(trs[i].innerText||'');" +
                "  if(s.indexOf(alvo)===0" + proibidos + "){tr=trs[i];break;}" +
                "}" +
                "if(!tr){return 'FALTA:'+trs.length+':'+trs.map(function(x){return String(x.innerText||'').replace(/\\s+/g,' ').trim();}).join(' ;; ');}" +
                "var on=tr.getAttribute('onclick')||'';" +
                "var m=on.match(/'([^']+)'/);" +
                "var g=m?m[1]:'';" +
                "var api=window.RelatoriosPowerBI;" +
                "if(!api||typeof api.ObterRelatorio!=='function'){" +
                "  return 'SEMAPI:'+(typeof api)+':'+g;" +
                "}" +
                "var resp;" +
                "try{resp=api.ObterRelatorio(g);}" +
                "catch(e){return 'ERROAPI:'+String((e&&e.message)||e);}" +
                "if(!resp){return 'SEMRESP:'+g;}" +
                "if(resp.error){return 'ERROAPI:'+String(resp.error.Message||resp.error);}" +
                "var resposta=resp.value;" +
                "if(!resposta){return 'SEMVALOR:'+Object.keys(resp).join(',')+':'+g;}" +
                "if(!resposta.Resultado){return 'RECUSADO:'+String(resposta.Mensagem||'')+':'+g;}" +
                "if(!resposta.Object){return 'SEMOBJETO:'+g;}" +
                "try{" +
                "  var texto=JSON.stringify(resposta.Object);" +
                "  localStorage.removeItem('SissPowerBI');" +
                "  localStorage.setItem('SissPowerBI',texto);" +
                "  setTimeout(function(){location.href='/PowerBI/ReportEmbedded.html';},60);" +
                "  return 'TOKEN:'+g+':'+texto.length+':'+Object.keys(resposta.Object).join(',')" +
                "    +':'+Object.keys(resposta.Object.Relatorio||{}).join(',');" +
                "}catch(e){return 'ERROSTORE:'+String((e&&e.message)||e);}" +
                "})()";
        }

        private static string ScriptClicarRelatorio(string nome, string proibido1,
            string proibido2)
        {
            string proibidos = "";
            if (!string.IsNullOrEmpty(proibido1))
            {
                proibidos += " && s.indexOf('" + EscaparJs(proibido1) + "')<0";
            }
            if (!string.IsNullOrEmpty(proibido2))
            {
                proibidos += " && s.indexOf('" + EscaparJs(proibido2) + "')<0";
            }
            return "(function(){" +
                "var norm=function(s){return String(s||'').normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').replace(/\\s+/g,' ').trim().toUpperCase();};" +
                "var trs=[].slice.call(document.querySelectorAll('#gridRelatorios tbody tr'));" +
                "var alvo=norm(" + SissLogin.Literal(nome) + ");" +
                "var tr=null;" +
                "for(var i=0;i<trs.length;i++){" +
                "  var s=norm(trs[i].innerText||'');" +
                "  if(s.indexOf(alvo)===0" + proibidos + "){tr=trs[i];break;}" +                "}" +
                "if(!tr){return 'FALTA:'+trs.length+':'+trs.map(function(x){return String(x.innerText||'').replace(/\\s+/g,' ').trim();}).join(' ;; ');}" +
                "var on=tr.getAttribute('onclick')||'';" +
                "tr.click();" +
                "return 'OK:'+(on?'clique':'sem-onclick');" +
                "})()";
        }

        private static string EscaparJs(string valor)
        {
            return (valor ?? "").Replace("\\", "\\\\").Replace("'", "\\'");
        }

        /* Dispara a exportação das páginas dentro do relatório. A API devolve
           Promise; o ExecuteScriptAsync não espera, então o progresso fica em
           window.__jaciCad e é consultado por fora. */
        private static void ExportarPaginas(CoreWebView2 core, string relatorio,
            string[][] paginas, JaciCadastroResultado resultado)
        {
            string arranque = SissLogin.Script(core, ScriptExportar(paginas, _unidade), 25000);
            if (!arranque.StartsWith("iniciado", StringComparison.Ordinal))
            {
                throw new Exception("A exportação do Power BI não iniciou: " + arranque);
            }
            Logar("exportacao iniciada: " + relatorio);

            DateTime limite = DateTime.UtcNow.AddMinutes(25);
            string estado = "";
            while (DateTime.UtcNow < limite)
            {
                estado = SissLogin.Script(core,
                    "((window.__jaciCad&&window.__jaciCad.estado)||'')+'|'+" +
                    "((window.__jaciCad&&window.__jaciCad.etapa)||'')", 15000);
                if (estado.StartsWith("pronto", StringComparison.Ordinal) ||
                    estado.StartsWith("erro", StringComparison.Ordinal))
                {
                    break;
                }
                Application.DoEvents();
                Thread.Sleep(700);
            }
            if (!estado.StartsWith("pronto", StringComparison.Ordinal))
            {
                string detalhe = estado.StartsWith("erro", StringComparison.Ordinal)
                    ? SissLogin.DepoisDe(estado, "erro|")
                    : "tempo esgotado em " + estado.Replace("|", " / ");
                throw new Exception("A exportação do relatório '" + relatorio
                    + "' não terminou: " + detalhe);
            }
            Logar("exportacao pronta: " + relatorio);

            /* Diagnóstico curto das tabelas vistas em cada página: só títulos,
               contagens e o começo do cabeçalho — nunca dados de paciente. */
            foreach (string[] pagina in paginas)
            {
                string diag = SissLogin.Script(core,
                    "((window.__jaciCad.diag[" + SissLogin.Literal(pagina[1])
                    + "]||[]).join(' // '))", 15000);
                Logar("tabelas " + pagina[0] + ": " + SissLogin.Sanear(diag));
                string filtros = SissLogin.Script(core,
                    "JSON.stringify(window.__jaciCad.filtros[" + SissLogin.Literal(pagina[1])
                    + "]||[])", 15000);
                Logar("filtros " + pagina[0] + ": " + SissLogin.Sanear(filtros));
            }

            foreach (string[] pagina in paginas)
            {
                string chave = pagina[0];
                string nome = pagina[1];
                /* Uma página com problema não descarta as demais do mesmo
                   relatório: as que já entraram ficam e a falha é anotada. */
                try
                {
                    string erro = SissLogin.Script(core,
                        "((window.__jaciCad.dados[" + SissLogin.Literal(nome) + "]||{}).erro)||''", 15000);
                    if (!string.IsNullOrEmpty(erro))
                    {
                        throw new Exception("Página '" + nome + "' do relatório '" + relatorio
                            + "': " + erro);
                    }

                    string tamanho = SissLogin.Script(core,
                        "String((((window.__jaciCad.dados[" + SissLogin.Literal(nome)
                        + "]||{}).texto)||'').length)", 15000);
                    int total;
                    if (!int.TryParse(tamanho.Trim(), out total) || total <= 0)
                    {
                        throw new Exception("A página '" + nome + "' do relatório '" + relatorio
                            + "' veio vazia.");
                    }

                    StringBuilder csv = new StringBuilder(total);
                    int offset = 0;
                    while (offset < total)
                    {
                        int fim = Math.Min(offset + 200000, total);
                        string fatia = "";
                        for (int tentativa = 1; tentativa <= 3 && fatia.Length == 0; tentativa++)
                        {
                            /* O prefixo \u0001 evita que uma fatia só de espaços ou
                               de quebra de linha volte vazia depois do JSON. */
                            string bruto = SissLogin.Script(core,
                                "\"\\u0001\"+((((window.__jaciCad.dados[" + SissLogin.Literal(nome)
                                + "]||{}).texto)||'').substring(" + offset + "," + fim + "))", 30000);
                            if (bruto.StartsWith("FALHA;", StringComparison.Ordinal))
                            {
                                Logar("fatia " + offset + " tentativa " + tentativa + ": "
                                    + SissLogin.Sanear(bruto));
                                Application.DoEvents();
                                Thread.Sleep(500);
                                continue;
                            }
                            fatia = bruto.StartsWith("\u0001", StringComparison.Ordinal)
                                ? bruto.Substring(1)
                                : bruto;
                        }
                        if (fatia.Length == 0)
                        {
                            /* Só sobraram caracteres invisíveis no fim. */
                            if (total - offset <= 4) break;
                            throw new Exception("Leitura de '" + nome + "' interrompida em "
                                + offset + " de " + total + " car.");
                        }
                        int usar = Math.Min(fatia.Length, total - offset);
                        csv.Append(fatia, 0, usar);
                        offset += usar;
                        Application.DoEvents();
                    }

                    string texto = csv.ToString();
                    resultado.Arquivos.Add(new JaciCadastroArquivo
                    {
                        Chave = chave,
                        Nome = nome,
                        Relatorio = relatorio,
                        Texto = texto,
                        Linhas = ContarLinhas(texto)
                    });
                    Logar("arquivo " + chave + ": " + ContarLinhas(texto) + " linhas");
                }
                catch (Exception ex)
                {
                    RegistrarFalha(resultado, relatorio + " / " + chave, ex);
                }
            }

            SissLogin.Script(core, "try{window.__jaciCad=null;}catch(e){}", 5000);
        }

        private static string ScriptExportar(string[][] paginas, string unidade)
        {
            var alvos = new StringBuilder("[");
            var colunas = new StringBuilder("[");
            for (int i = 0; i < paginas.Length; i++)
            {
                if (i > 0) { alvos.Append(','); colunas.Append(','); }
                alvos.Append(SissLogin.Literal(paginas[i][1]));
                colunas.Append(SissLogin.Literal(paginas[i].Length > 3 ? paginas[i][3] : ""));
            }
            alvos.Append(']');
            colunas.Append(']');

            return "(function(){" +
                "if(window.__jaciCad&&window.__jaciCad.estado==='executando'){return 'iniciado';}" +
                "window.__jaciCad={estado:'executando',etapa:'inicio',erro:'',dados:{},diag:{},filtros:{}};" +
                "var alvos=" + alvos + ";var exigidos=" + colunas + ";" +
                "var unidade=" + SissLogin.Literal(unidade ?? "") + ";" +
                "var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms);});};" +
                "var comLimite=function(p,ms){return Promise.race([p,new Promise(function(_,rej){setTimeout(function(){rej(new Error('sem resposta do Power BI em '+(ms/1000)+'s'));},ms);})]);};" +
                "var norm=function(s){return String(s||'').normalize('NFD')" +
                ".replace(/[\\u0300-\\u036f]/g,'').replace(/\\s+/g,' ').replace(/^ | $/g,'').toUpperCase();};" +
                "(async function(){try{" +
                "  var rep=window.powerbi&&window.powerbi.embeds&&window.powerbi.embeds[0];" +
                "  if(!rep){window.__jaciCad.estado='erro';window.__jaciCad.erro='sem powerbi.embeds';return;}" +
                "  var pages=await rep.getPages();" +
                "  window.__jaciCad.paginas=pages.map(function(p){return p.displayName;});" +
                "  for(var i=0;i<alvos.length;i++){" +
                "    var alvo=alvos[i];var alvoN=norm(alvo);" +
                "    var p=null;for(var j=0;j<pages.length;j++){if(norm(pages[j].displayName)===alvoN){p=pages[j];break;}}" +
                "    if(!p){for(var j=0;j<pages.length;j++){if(norm(pages[j].displayName).indexOf(alvoN)>=0){p=pages[j];break;}}}" +
                "    if(!p){var toks=alvoN.split(/[^A-Z0-9]+/).filter(function(w){return w.length>3;});" +
                "      var melhor=0;for(var j=0;j<pages.length;j++){var pg=norm(pages[j].displayName);var sc=0;" +
                "        for(var q=0;q<toks.length;q++){if(pg.indexOf(toks[q])>=0)sc++;}" +
                "        if(sc>melhor){melhor=sc;p=pages[j];}}}" +
                "    if(!p&&pages.length){window.__jaciCad.ajuste='pagina '+alvo+' nao encontrada; usando '+pages[0].displayName;p=pages[0];}" +
                "    if(!p){window.__jaciCad.dados[alvo]={erro:'página não encontrada entre '+(window.__jaciCad.paginas||[]).join(' | ')};continue;}" +
                "    window.__jaciCad.etapa=alvo;" +
                "    await p.setActive();await sleep(1500);" +
                "    var filtros=[];var descrever=function(f){return {tabela:f.target&&f.target.table,coluna:f.target&&f.target.column,tipo:f.filterType,valores:(f.values||[]).slice(0,3)};};" +
                "    try{var fr=await rep.getFilters();filtros.push({onde:'relatorio',itens:(fr||[]).map(descrever)});}catch(e){filtros.push({onde:'relatorio',erro:String((e&&e.message)||e)});}" +
                "    try{var fp=await p.getFilters();filtros.push({onde:'pagina',itens:(fp||[]).map(descrever)});}catch(e){filtros.push({onde:'pagina',erro:String((e&&e.message)||e)});}" +
                "    window.__jaciCad.filtros[alvo]=filtros;" +
                "    var vis=await p.getVisuals();" +
                "    var tabelas=[];for(var k=0;k<vis.length;k++){if(vis[k].type==='tableEx'||vis[k].type==='pivotTable'||vis[k].type==='matrix'){tabelas.push(vis[k]);}}" +
                "    if(!tabelas.length){window.__jaciCad.dados[alvo]={erro:'sem tabela'};continue;}" +
                "    tabelas.sort(function(a,b){var la=(a.layout&&a.layout.width*a.layout.height)||0;" +
                "      var lb=(b.layout&&b.layout.width*b.layout.height)||0;return lb-la;});" +
                "    var quer=String(exigidos[i]||'').split('|').filter(Boolean);" +
                "    if(unidade){" +
                "      var alvoFiltro=null;" +
                "      for(var k=0;k<tabelas.length;k++){" +
                "        try{var fs=await tabelas[k].getFilters();" +
                "          for(var q=0;q<(fs||[]).length;q++){var f=fs[q];" +
                "            if(f&&f.target&&/estabelecimento/i.test(String(f.target.column||''))&&(!f.values||!f.values.length)){" +
                "              alvoFiltro=alvoFiltro||{alvo:f.target,vis:tabelas[k],todos:fs};}}}" +
                "        catch(e){filtros.push({onde:'visual',titulo:tabelas[k].title,erro:String((e&&e.message)||e)});}" +
                "      }" +
                "      if(alvoFiltro){" +
                "        try{await rep.setFilters([{$schema:'http://powerbi.com/product/schema#basic'," +
                "          target:alvoFiltro.alvo,filterType:1,operator:'In',values:[unidade]}]);" +
                "          filtros.push({onde:'aplicado',coluna:alvoFiltro.alvo.column,valor:unidade});" +
                "        }catch(e){filtros.push({onde:'aplicado',erro:String((e&&e.message)||e)});}" +
                "        try{var ajustados=alvoFiltro.todos.map(function(f){" +
                "          if(f&&f.target&&String(f.target.column||'')===String(alvoFiltro.alvo.column||'')){" +
                "            return {$schema:'http://powerbi.com/product/schema#basic',target:f.target,filterType:1,operator:'In',values:[unidade]};}" +
                "          return f;});" +
                "          await alvoFiltro.vis.setFilters(ajustados);" +
                "        }catch(e){filtros.push({onde:'visual-aplicado',erro:String((e&&e.message)||e)});}" +
                "        await sleep(4000);" +
                "        try{var conf=await alvoFiltro.vis.getFilters();" +
                "          filtros.push({onde:'conferido',itens:(conf||[]).filter(function(f){return f&&f.target&&/estabelecimento/i.test(String(f.target.column||''));}).map(descrever)});" +
                "        }catch(e){}" +
                "      }" +
                "    }" +
                "    var diag=[];var escolhida=null;var reserva=null;" +
                "    for(var k=0;k<tabelas.length;k++){" +
                "      var t=tabelas[k];var res=null;" +
                "      try{var vf=await t.getFilters();" +
                "        var comValor=(vf||[]).filter(function(f){return f&&f.values&&f.values.length;});" +
                "        filtros.push({onde:'visual',titulo:t.title,total:(vf||[]).length,comValor:comValor.map(descrever)});" +
                "      }catch(e){filtros.push({onde:'visual',titulo:t.title,erro:String((e&&e.message)||e)});}" +
                "      try{res=await comLimite(t.exportData(0),180000);}" +
                "      catch(e){diag.push((t.title||'(sem titulo)')+'|erro '+String((e&&e.message)||e));continue;}" +
                "      if(!res||!res.data){diag.push((t.title||'(sem titulo)')+'|vazio '+String((res&&res.error)||''));continue;}" +
                "      var corte=res.data.indexOf('\\n');if(corte<0)corte=Math.min(600,res.data.length);" +
                "      var cab=res.data.slice(0,corte);var cabN=norm(cab);" +
                "      var faltam=quer.filter(function(x){return cabN.indexOf(norm(x))<0;});" +
                "      var info=(t.title||'(sem titulo)')+'|'+(res.data.split('\\n').length-1)+' linhas|'+res.data.length+' car|'+cab.slice(0,90);" +
                "      if(!faltam.length){escolhida=res;diag.push('ESCOLHIDA '+info);break;}" +
                "      diag.push('outra '+info+'|faltam '+faltam.join(','));" +
                "      if(!reserva)reserva=res;" +
                "    }" +
                "    window.__jaciCad.diag[alvo]=diag;" +
                "    if(!escolhida)escolhida=reserva;" +
                "    if(!escolhida){window.__jaciCad.dados[alvo]={erro:'exportação vazia em '+tabelas.length+' tabelas'};continue;}" +
                "    window.__jaciCad.dados[alvo]={texto:escolhida.data};" +
                "    window.__jaciCad.etapa=alvo+' '+escolhida.data.length+' car';" +
                "  }" +
                "  window.__jaciCad.estado='pronto';" +
                "}catch(e){window.__jaciCad.estado='erro';window.__jaciCad.erro=String((e&&e.message)||e);}})();" +
                "return 'iniciado';" +
                "})()";
        }

        /* O relatório do Power BI desenha dentro de um iframe próprio: os
           elementos do visual não aparecem no documento da página. Quem sabe
           se está pronto é a própria API embutida (powerbi.embeds[0]).
           getPages() devolve Promise e o ExecuteScriptAsync não a espera,
           então a sonda grava o resultado em window.__jaciPaginas.

           Uma chamada feita cedo demais (assim que o embed nasce) pode ficar
           pendente para sempre. Por isso a sonda é refeita a cada 15s: uma
           chamada nova, com o relatório já carregado, resolve na hora. */
        private static bool EsperarModelo(CoreWebView2 core, int ms, out string etapa)
        {
            etapa = "sem powerbi.embeds";
            DateTime limite = DateTime.UtcNow.AddMilliseconds(ms);
            DateTime sondarEm = DateTime.MaxValue;
            int tentativas = 0;
            while (DateTime.UtcNow < limite)
            {
                if (DateTime.UtcNow >= sondarEm)
                {
                    tentativas++;
                    string retorno = SissLogin.Script(core,
                        "window.__jaciPaginas='';" +
                        "(function(){" +
                        "var r=window.powerbi.embeds[0];if(!r){window.__jaciPaginas='erro:sem embed';return;}" +
                        "try{r.getPages().then(function(p){" +
                        "window.__jaciPaginas='ok:'+p.length;})" +
                        ".catch(function(e){window.__jaciPaginas='erro:'+" +
                        "String((e&&e.message)||e);});}" +
                        "catch(e){window.__jaciPaginas='erro:'+String((e&&e.message)||e);}})()", 10000);
                    Logar("sonda " + tentativas + ": " + SissLogin.Sanear(retorno));
                    sondarEm = DateTime.UtcNow.AddSeconds(15);
                    Application.DoEvents();
                    Thread.Sleep(400);
                    continue;
                }

                string estado = SissLogin.Script(core,
                    "String(window.__jaciPaginas||'')", 8000).Trim();
                if (estado.StartsWith("ok:", StringComparison.Ordinal))
                {
                    etapa = estado;
                    return true;
                }
                if (estado.StartsWith("erro:", StringComparison.Ordinal))
                {
                    etapa = estado;
                    if (tentativas >= 6) return false;
                    sondarEm = DateTime.UtcNow;
                    Thread.Sleep(1000);
                    continue;
                }

                if (sondarEm == DateTime.MaxValue)
                {
                    string tem = SissLogin.Script(core,
                        "String((window.powerbi&&window.powerbi.embeds&&window.powerbi.embeds.length)||0)",
                        8000);
                    int embeds;
                    if (int.TryParse(tem.Trim(), out embeds) && embeds >= 1)
                    {
                        etapa = "embed presente";
                        /* Deixa o relatório carregar antes da primeira sonda. */
                        sondarEm = DateTime.UtcNow.AddSeconds(6);
                    }
                }
                Application.DoEvents();
                Thread.Sleep(700);
            }
            return false;
        }

        /* Diagnóstico curto: nunca inclui dados de paciente. */
        private static string Diagnostico(CoreWebView2 core)
        {
            string url = "";
            try { url = core.Source ?? ""; } catch { }
            string tela = SissLogin.Script(core,
                "(document.querySelectorAll('#gridRelatorios tbody tr').length)+'/' +" +
                "(document.body?document.body.innerText.length:0)+'/'+" +
                "(document.title||'')+'/'+" +
                "((window.powerbi&&window.powerbi.embeds&&window.powerbi.embeds.length)||0)", 8000);
            return "url=" + url + "; grade/texto/titulo/embeds=" + tela;
        }

        private static int ContarLinhas(string csv)
        {
            int quebras = 0;
            for (int i = 0; i < csv.Length; i++)
            {
                if (csv[i] == '\n') quebras++;
            }
            return quebras > 0 ? quebras - 1 : 0;
        }

        private static bool EsperarScript(CoreWebView2 core, string script, int ms,
            string condicao)
        {
            DateTime limite = DateTime.UtcNow.AddMilliseconds(ms);
            while (DateTime.UtcNow < limite)
            {
                string valor = SissLogin.Script(core, script, 10000).Trim();
                if (Comparar(valor, condicao))
                {
                    return true;
                }
                Application.DoEvents();
                Thread.Sleep(350);
            }
            return false;
        }

        private static bool Comparar(string valor, string condicao)
        {
            if (condicao.StartsWith(">", StringComparison.Ordinal))
            {
                int numero;
                return int.TryParse(valor, out numero)
                    && numero > int.Parse(condicao.Substring(1));
            }
            return string.Equals(valor, condicao, StringComparison.OrdinalIgnoreCase);
        }

        /* A conclusão chega pela bomba de mensagens desta thread STA:
           bloquear com .Wait() aqui trava o WebView2. */
        private static void Esperar(Task tarefa, int ms)
        {
            DateTime limite = DateTime.UtcNow.AddMilliseconds(ms);
            while (!tarefa.IsCompleted && DateTime.UtcNow < limite)
            {
                Application.DoEvents();
                Thread.Sleep(40);
            }
        }

        private static string InfoJson(JaciCadastroResultado resultado)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"usuario\":\"").Append(Json(_usuario ?? ""));
            sb.Append("\",\"faltando\":[");
            for (int i = 0; i < resultado.Faltando.Count; i++)
            {
                if (i > 0) sb.Append(',');
                sb.Append('"').Append(Json(resultado.Faltando[i])).Append('"');
            }
            sb.Append("],\"arquivos\":[");
            for (int i = 0; i < resultado.Arquivos.Count; i++)
            {
                JaciCadastroArquivo a = resultado.Arquivos[i];
                if (i > 0) sb.Append(',');
                sb.Append("{\"chave\":\"").Append(Json(a.Chave))
                  .Append("\",\"nome\":\"").Append(Json(a.Nome))
                  .Append("\",\"relatorio\":\"").Append(Json(a.Relatorio))
                  .Append("\",\"linhas\":").Append(a.Linhas)
                  .Append(",\"chars\":").Append(a.Texto.Length).Append('}');
            }
            sb.Append("],\"relatorios\":[");
            for (int i = 0; i < resultado.Relatorios.Count; i++)
            {
                JaciCadastroLista r = resultado.Relatorios[i];
                if (i > 0) sb.Append(',');
                sb.Append("{\"chave\":\"").Append(Json(r.Chave))
                  .Append("\",\"nome\":\"").Append(Json(r.Nome))
                  .Append("\",\"nalista\":").Append(r.NaLista ? "true" : "false").Append('}');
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
                        if (ch < 32) sb.Append("\\u").Append(((int)ch).ToString("x4"));
                        else sb.Append(ch);
                        break;
                }
            }
            return sb.ToString();
        }
    }
}
