using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text;
using System.Text.RegularExpressions;

namespace AcompanhamentoConsultas;

/// <summary>Pedido do cmd "siss": credenciais do usuário + recorte desejado.</summary>
internal sealed class SissPedido
{
    public int Id;
    public string Cartao = "";
    public string Senha = "";
    public string DesafioTexto = "";           // cru, como o Avisador envia (longo ou compacto)
    public string DataInicial = "";            // dd/mm/aaaa
    public string DataFinal = "";              // dd/mm/aaaa
    public List<string> Profissionais = new(); // vazio = todos
    public Action<string>? Progresso;          // etapa (texto curto, sem dados)
    public Action<SissResultado>? Responder;   // resposta final (marcada pela thread de captura)
}

/// <summary>Resposta final da captura. Texto já convertido para o formato do app.</summary>
internal sealed class SissResultado
{
    public bool Ok;
    public string Texto = "";   // agenda no formato do Acompanhamento (quando Ok)
    public string Erro = "";    // mensagem para o usuário (quando !Ok)
    public string Aviso = "";   // profissionais pedidos e não encontrados no PEC (quando Ok)
    public string Usuario = ""; // nome de quem entrou, lido no menu inicial do SISS
    public int Agendamentos;
    public int Profissionais;
    public int Pacientes;
}

// Contador de ExecuteScriptAsync EM CURSO na captura do SISS. O popup do
// AG0005 nasce DENTRO de um script pendente (lin.click() -> Print ->
// window.open). A navegação re-entrante guilhotina o script igual e o
// resultado chegava como "{}" (2 car: falha real comprovada no Avisador).
// A navegação do popup só tem licença com Pendentes == 0.
internal static class SissScriptGuard
{
    internal static int Pendentes;
}

/// <summary>
/// Janela WebView2 FORA DA TELA (thread STA dedicada) usada pela captura do
/// SISS: invisível para o operador, mas com bomba de mensagens ativa
/// (Application.Run) para os scripts assíncronos seguirem.
/// 1280×860: a captura precisa do LAYOUT DESKTOP do site — janela estreita
/// empurra o site para o modo mobile e a lista de relatórios sai do DOM
/// esperado (sem a linha AG0005 como tr).
/// </summary>
internal sealed class SissJanela : Form
{
    internal readonly WebView2 Controle = new();
    internal CoreWebView2? Core;
    internal string AlvoPopup = "";

    public SissJanela()
    {
        Text = "Captura SISS (interna)";
        FormBorderStyle = FormBorderStyle.FixedToolWindow;
        StartPosition = FormStartPosition.Manual;
        Location = new Point(-3000, -3000);
        Size = new Size(1280, 860);
        ShowInTaskbar = false;
        ShowIcon = false;

        Controle.Dock = DockStyle.Fill;
        Controls.Add(Controle);
        Controle.CoreWebView2InitializationCompleted += AoControlePronto;
    }

    private void AoControlePronto(object? sender, CoreWebView2InitializationCompletedEventArgs e)
    {
        if (!e.IsSuccess || Controle.CoreWebView2 == null)
        {
            return;
        }
        Core = Controle.CoreWebView2;
        Core.Settings.AreDefaultContextMenusEnabled = false;
        Core.Settings.IsStatusBarEnabled = false;
        Core.Settings.AreDevToolsEnabled = false;
        // O relatório AG0005 abre em POPUP: intercepta e navega NESTA MESMA
        // instância — reportviewer sempre fresco.
        Core.NewWindowRequested += AoPedidoNovaJanela;
    }

    // O AG0005 dispara window.open DENTRO de um ExecuteScriptAsync pendente.
    // O destino fica marcado e um Timer navega SÓ quando NENHUM script estiver
    // pendente (SissScriptGuard.Pendentes == 0): o script termina e entrega,
    // e então esta MESMA WebView vai ao reportviewer.
    private void AoPedidoNovaJanela(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        string destino = e.Uri;
        if (string.IsNullOrEmpty(destino) || destino == "about:blank")
        {
            destino = SissCapture.UrlReportviewer;
        }
        AlvoPopup = destino;
        try
        {
            System.Windows.Forms.Timer timer = new();
            timer.Interval = 120;
            timer.Tick += delegate(object? remetente, EventArgs tickArgs)
            {
                if (SissScriptGuard.Pendentes > 0)
                {
                    return;
                }
                System.Windows.Forms.Timer t0 = (System.Windows.Forms.Timer)remetente!;
                t0.Stop();
                t0.Dispose();
                try
                {
                    Core?.Navigate(AlvoPopup);
                }
                catch (Exception)
                {
                }
            };
            timer.Start();
        }
        catch (Exception)
        {
        }
    }
}

/// <summary>
/// Motor de captura do SissOnline (porta 1:1 do SissPonte do Avisador CF2A,
/// adaptado ao Acompanhamento):
///   • login por cartão+senha+desafio (5 rodadas; célula SEM letra = ESPAÇO);
///   • menu Relatorios?357 → linha AG0005 (popup vira navegação nesta MESMA
///     instância: sempre reportviewer fresco);
///   • cascata SPLIT em dois scripts assistidos para progresso ao usuário:
///     (A) filtros ctl05/07/09/11/13/15 + datas inicial/final;
///     (B) View Report + espera de renderização + export CSV (chunked pull);
///   • filtro de profissionais em ctl09 (porta do filterCtl09 da extensão);
///   • desafio aceita os DOIS formatos: longo "1:A=X, ..." e compacto de 16
///     caracteres (o Avisador Windows só tem o longo; o compacto existe no
///     Android v1.5.13.2);
///   • intervalo de datas (dataInicial/dataFinal) no lugar do dia único;
///   • CSV é convertido por SissCsv para o formato do Acompanhamento.
/// NUNCA registra cartão/senha/desafio/conteúdo: mensagens de progresso e
/// erros trazem só etapas, contagens e códigos de célula.
/// </summary>
internal static class SissCapture
{
    internal const string UrlLogin = "https://pec.jundiai.sp.gov.br/login";
    internal const string UrlRelatorios = "https://pec.jundiai.sp.gov.br/Relatorios?357";
    internal const string UrlReportviewer = "https://pec.jundiai.sp.gov.br/reportviewer";
    /* Sonda de sessão: o GET final do login (/authentication.siss, met=get)
       responde 200 VAZIO com um script que manda para /unidades — a página
       de escolha de estabelecimento. Antes de /start é preciso escolher a
       unidade; /start sem unidade vem VAZIO (200, 0 byte). */
    internal const string UrlStart = "https://pec.jundiai.sp.gov.br/start";
    internal const string UrlUnidades = "https://pec.jundiai.sp.gov.br/unidades";

    private static int emUso;

    internal static void Disparar(SissPedido pedido)
    {
        if (Interlocked.CompareExchange(ref emUso, 1, 0) != 0)
        {
            ResponderErro(pedido, "Uma captura do SISS já está em execução — aguarde terminar.");
            return;
        }
        if (string.IsNullOrWhiteSpace(pedido.Cartao) || string.IsNullOrWhiteSpace(pedido.Senha))
        {
            SoltarEmUso();
            ResponderErro(pedido, "Cartão ou senha do SISS em branco.");
            return;
        }
        if (!DesafioValido(pedido.DesafioTexto))
        {
            SoltarEmUso();
            ResponderErro(pedido, "Desafio incompleto: as 16 células (1:A a 4:D) precisam estar preenchidas.");
            return;
        }
        if (!Regex.IsMatch(pedido.DataInicial, "^\\d{2}/\\d{2}/\\d{4}$") ||
            !Regex.IsMatch(pedido.DataFinal, "^\\d{2}/\\d{2}/\\d{4}$"))
        {
            SoltarEmUso();
            ResponderErro(pedido, "Datas inválidas: informe data inicial e final (dd/mm/aaaa).");
            return;
        }
        Thread thread = new(new ParameterizedThreadStart(Rodar));
        thread.SetApartmentState(ApartmentState.STA);
        thread.IsBackground = true;
        thread.Start(pedido);
    }

    private static void SoltarEmUso()
    {
        Interlocked.Exchange(ref emUso, 0);
    }

    private static void ResponderErro(SissPedido pedido, string erro)
    {
        try
        {
            pedido.Responder?.Invoke(new SissResultado { Ok = false, Erro = erro });
        }
        catch (Exception)
        {
        }
    }

    private static void Rodar(object? estado)
    {
        SissPedido pedido = (SissPedido)estado!;
        SissResultado resultado;
        try
        {
            resultado = Executar(pedido);
        }
        catch (Exception ex)
        {
            resultado = new SissResultado { Ok = false, Erro = Sanear(ex.Message) };
        }
        finally
        {
            SoltarEmUso();
        }
        try
        {
            pedido.Responder?.Invoke(resultado);
        }
        catch (Exception)
        {
        }
    }

    // DepoisDe: versão à prova de tensão do "texto.Substring(prefixo.Length)"
    // — se o texto for apenas o prefixo (ou mais curto), devolve "". Nunca
    // explode com startIndex > comprimento.
    private static string DepoisDe(string texto, string prefixo)
    {
        if (string.IsNullOrEmpty(texto))
        {
            return "";
        }
        return texto.Length > prefixo.Length ? texto.Substring(prefixo.Length) : "";
    }

    private static void Progresso(SissPedido pedido, string etapa)
    {
        try
        {
            pedido.Progresso?.Invoke(etapa);
        }
        catch (Exception)
        {
        }
    }

    /// <summary>Pasta de usuário própria da captura (separada da janela
    /// principal). A variável ACOMPANHAMENTO_WV2_DIR move TODO o WebView2 do
    /// app para outro lugar (uso em teste E2E — perfil temporário).</summary>
    private static string PastaUsuario()
    {
        string? overrideDir = Environment.GetEnvironmentVariable("ACOMPANHAMENTO_WV2_DIR");
        string baseDir = string.IsNullOrWhiteSpace(overrideDir)
            ? Path.Combine(Program.DiagDir, "WebView2")
            : overrideDir;
        return Path.Combine(baseDir, "siss-wv");
    }

    private static SissResultado Executar(SissPedido pedido)
    {
        Progresso(pedido, "Preparando a captura do SissOnline…");
        string? erro = null;
        string csv = "";
        string aviso = "";
        string usuario = "";
        SissJanela janela = null!;
        try
        {
            string finalCsv = "";
            string finalErro = "";
            string finalAviso = "";
            string finalUsuario = "";
            janela = new SissJanela();
            janela.Load += delegate
            {
                IniciarCaptura(janela, pedido,
                    (csvOk, erroMsg, avisoMsg, usuarioOk) =>
                    {
                        finalCsv = csvOk;
                        finalErro = erroMsg;
                        finalAviso = avisoMsg;
                        finalUsuario = usuarioOk;
                    });
            };
            System.Windows.Forms.Application.Run(janela);
            csv = finalCsv;
            erro = finalErro;
            aviso = finalAviso;
            usuario = finalUsuario;
        }
        finally
        {
            try
            {
                janela?.Dispose();
            }
            catch (Exception)
            {
            }
        }

        if (erro != null && erro.Length > 0)
        {
            return new SissResultado { Ok = false, Erro = erro };
        }
        if (csv.Length == 0)
        {
            return new SissResultado { Ok = false, Erro = "Captura do SISS falhou sem detalhes." };
        }

        Progresso(pedido, "Convertendo a agenda…");
        // csv-diag: nº de colunas + amostras de [2]/[3] (nomes de especialidade
        // e profissional, sem pacientes) para confirmar o índice da coluna.
        Program.Step("siss csv-diag: " + SissCsv.Diagnostico(csv));
        SissContagens contagens = SissCsv.Contagens(csv);
        string texto = SissCsv.Converter(csv);
        if (texto.Length == 0)
        {
            return new SissResultado
            {
                Ok = false,
                Erro = "O relatório veio vazio — confira as datas e os filtros no SissOnline."
            };
        }
        return new SissResultado
        {
            Ok = true,
            Texto = texto,
            Agendamentos = contagens.Agendamentos,
            Profissionais = contagens.Profissionais,
            Pacientes = contagens.Pacientes,
            Aviso = aviso,
            Usuario = usuario
        };
    }

    private static async void IniciarCaptura(SissJanela janela, SissPedido pedido, Action<string, string, string, string> encerrar)
    {
        string csvFinal = "";
        string erroFinal = "";
        string avisoFinal = "";
        string usuarioFinal = "";
        try
        {
            string pastaUsuario = PastaUsuario();
            Directory.CreateDirectory(pastaUsuario);

            CoreWebView2Environment ambiente =
                await CoreWebView2Environment.CreateAsync(null, pastaUsuario, null);
            /* Espera BOMBEANDO a thread STA: bloquear com .Wait() aqui
               congelaria a entrega do EnsureCoreWebView2 (a conclusão chega
               pela bomba de mensagens desta mesma thread). */
            Task inicializacao = janela.Controle.EnsureCoreWebView2Async(ambiente);
            DateTime limiteInicializacao = DateTime.UtcNow.AddMilliseconds(30000);
            while (!inicializacao.IsCompleted && DateTime.UtcNow < limiteInicializacao)
            {
                System.Windows.Forms.Application.DoEvents();
                Thread.Sleep(40);
            }
            if (!inicializacao.IsCompleted)
            {
                throw new Exception("WebView2 interna não terminou de inicializar (30s).");
            }
            CoreWebView2? core = janela.Core;
            if (core == null)
            {
                throw new Exception("WebView2 interna do SISS não inicializou.");
            }

            // Domínio restrito ao PEC (e about:, destino padrão do popup).
            core.NavigationStarting += delegate(object? s, CoreWebView2NavigationStartingEventArgs ev)
            {
                string destino = ev.Uri == null ? "" : ev.Uri;
                if (destino.StartsWith("https://pec.jundiai.sp.gov.br", StringComparison.OrdinalIgnoreCase))
                {
                    return;
                }
                if (destino.StartsWith("about:", StringComparison.OrdinalIgnoreCase))
                {
                    return;
                }
                ev.Cancel = true;
            };

            Progresso(pedido, "Entrando no SissOnline…");
            if (!NavegarSync(core, UrlLogin, 40000))
            {
                throw new Exception("A página de login do SISS não carregou (40s).");
            }

            string? mapa = MontarMapaDesafio(pedido.DesafioTexto);

            /* ENTRADA EM ESTÁGIOS (comprovado na página real com os MESMOS
               scripts): cada clique do btEntrar é um POST que RECARREGA o
               documento — o contexto JS de um script "faz tudo" morre no
               meio (r1 vazio; as esperas estouravam: "2×30s"). Agora:
               rodada 1 preenche cartão+senha e dispara; o polling decide
               (SAIU / POPUP / DESAFIO); rodadas seguintes preenchem AS
               CÉLULAS VISÍVEIS do desafio (célula SEM letra = ESPAÇO,
               validado no site real) e disparam; o desafio pode pedir
               mais de uma célula e o loop cobre (5 rodadas). */
            bool logado = false;
            string falhaLogin = "";
            string estado = "ESPERA";
            string auxAuth = "";
            string dbgLogin = "";
            for (int rodada = 1; rodada <= 5 && !logado && falhaLogin.Length == 0; rodada++)
            {
                if (rodada > 1)
                {
                    Progresso(pedido, "Entrando no SissOnline (tentativa " + rodada + " de 5)…");
                }
                if (rodada == 1)
                {
                    string rA = ScriptSync(core, ScriptLoginEnviar()
                        .Replace("__CARTAO__", Literal(pedido.Cartao))
                        .Replace("__SENHA__", Literal(pedido.Senha)), 20000);
                    if (rA.StartsWith("FALHA", StringComparison.Ordinal))
                    {
                        falhaLogin = "Preenchimento do login (rodada 1, rA:" + rA.Length + "car): " + Sanear(DepoisDe(rA, "FALHA"));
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
                    /* AUTENTICAÇÃO REAL (lida de LoginController no site):
                       as células preenchidas alimentam SÓ o controller;
                       quem autentica é o AjaxLogin.LoginCartao (AJAX do
                       próprio site) e o form final vai por GET (frmLogin
                       met=get — viewstate na query). Um 2º click de
                       btEntrar duplicava a autenticação e o documento
                       final ficava vazio (repro real no harness). */
                    if (rodada == 3)
                    {
                        /* Re-login: o GET anterior caiu em página vazia —
                           volta ao /login limpo e refaz cartão+senha. */
                        if (!NavegarSync(core, UrlLogin, 30000))
                        {
                            falhaLogin = "A página de login não recarregou no re-login (rodada 3)";
                            break;
                        }
                        string rA2 = ScriptSync(core, ScriptLoginEnviar()
                            .Replace("__CARTAO__", Literal(pedido.Cartao))
                            .Replace("__SENHA__", Literal(pedido.Senha)), 20000);
                        if (rA2.StartsWith("FALHA", StringComparison.Ordinal))
                        {
                            falhaLogin = "Preenchimento do login no re-login (rodada 3): " + Sanear(DepoisDe(rA2, "FALHA"));
                            break;
                        }
                    }
                    /* Espera o desafio ficar visível (a montagem via AJAX
                       GetChallengeFields leva ~8s na 1ª vez). */
                    DateTime limDesafio = DateTime.UtcNow.AddSeconds(20);
                    while (DateTime.UtcNow < limDesafio && !logado && falhaLogin.Length == 0)
                    {
                        estado = EstadoLoginAgora(core);
                        if (estado.StartsWith("DESAFIO", StringComparison.Ordinal) ||
                            estado.StartsWith("POPUP", StringComparison.Ordinal) ||
                            estado.StartsWith("SAIU", StringComparison.Ordinal))
                        {
                            break;
                        }
                        System.Windows.Forms.Application.DoEvents();
                        Thread.Sleep(700);
                    }
                    if (logado)
                    {
                        break;
                    }
                    if (falhaLogin.Length == 0 && estado.StartsWith("POPUP", StringComparison.Ordinal))
                    {
                        falhaLogin = "Entrada recusada pelo servidor (rodada " + rodada + "): " + Sanear(TextoPopupEFechar(core));
                        break;
                    }
                    if (falhaLogin.Length == 0 && estado.StartsWith("SAIU", StringComparison.Ordinal))
                    {
                        logado = true;
                        break;
                    }
                    if (falhaLogin.Length == 0 && !estado.StartsWith("DESAFIO", StringComparison.Ordinal))
                    {
                        falhaLogin = "Desafio não apareceu (rodada " + rodada + ", estado " + estado + "; pagina: " + MetricasPagina(core) + ").";
                        break;
                    }
                    if (falhaLogin.Length > 0)
                    {
                        break;
                    }
                    string rB = ScriptSync(core, ScriptChallengePreencher()
                        .Replace("__MAPA__", mapa ?? "{}"), 12000);
                    if (rB.StartsWith("FALHA", StringComparison.Ordinal))
                    {
                        falhaLogin = "Preenchimento do desafio (rodada " + rodada + "): " + Sanear(DepoisDe(rB, "FALHA"));
                        break;
                    }
                    string caminhoAuth;
                    string rC = ScriptAssistido(core, ScriptLoginAjax(), 20000, null, out caminhoAuth);
                    if (rC.StartsWith("FALHA", StringComparison.Ordinal))
                    {
                        falhaLogin = "Autenticação do desafio (rodada " + rodada + "): " + Sanear(DepoisDe(rC, "FALHA"));
                        break;
                    }
                    string rdb = ScriptSync(core, "(String(window.__dbg||''))", 6000);
                    dbgLogin = Sanear(rdb);
                    if (rdb.IndexOf("tokLen=0", StringComparison.Ordinal) >= 0)
                    {
                        falhaLogin = "Servidor recusou o desafio (rodada " + rodada + "): " + Sanear(rdb);
                        break;
                    }
                    /* Submit ÚNICA do form (met=get → /authentication.siss
                       com 12 params; a resposta 200-vazio é NORMAL — o
                       monitor confirma a sessão com a sonda /start). */
                    ScriptSync(core, "try{document.forms[0].submit();}catch(e){}", 6000);
                }

                /* Observa o servidor (30 s por rodada): posta de novo como
                   /start (SAIU), outro desafio (DESAFIO), popup de recusa
                   (POPUP) ou nada (ESPERA persistente). */
                DateTime limiteRodada = DateTime.UtcNow.AddSeconds(30);
                int ciclosDesafio = 0;
                int ciclosAuth = 0;
                int ciclosVazio = 0;
                while (DateTime.UtcNow < limiteRodada)
                {
                    estado = EstadoLoginAgora(core);
                    if (estado.StartsWith("SAIU", StringComparison.Ordinal))
                    {
                        logado = true;
                        break;
                    }
                    if (estado.StartsWith("POPUP", StringComparison.Ordinal))
                    {
                        falhaLogin = "Entrada recusada pelo servidor (rodada " + rodada + "): " + Sanear(TextoPopupEFechar(core));
                        break;
                    }
                    if (estado.StartsWith("AUTH", StringComparison.Ordinal))
                    {
                        /* /authentication.siss = GET final EM CURSO (met=
                           get, 12 params): responde 200 VAZIO sem redirect
                           mas a sessão fica setada no servidor. NÃO conta
                           como SAIU — o falso positivo corria o r2 no meio
                           do post. Depois de ~16s SONDA /start: se
                           renderizar, a sessão está viva. Diagnóstico
                           (MetricasPagina): só comprimentos/contagens. */
                        ciclosAuth++;
                        if (ciclosAuth == 20)
                        {
                            /* A resposta do login é uma página vazia com
                               window.location para /unidades. Em vez de
                               pular direto para /start (que vem vazio sem
                               estabelecimento escolhido), abre /unidades e
                               seleciona a primeira unidade. */
                            if (AbrirUnidadeEPaginaInicial(core, pedido))
                            {
                                logado = true;
                                break;
                            }
                            estado = EstadoLoginAgora(core);
                        }
                        if (ciclosAuth == 10 || ciclosAuth == 25)
                        {
                            auxAuth = MetricasPagina(core);
                        }
                        System.Windows.Forms.Application.DoEvents();
                        Thread.Sleep(800);
                        continue;
                    }
                    if (estado.StartsWith("UNIDADES", StringComparison.Ordinal))
                    {
                        /* Sessão autenticada, mas o SISS ainda pede a
                           unidade. Não faz re-login (o servidor recusa a
                           segunda autenticação do mesmo cartão): repete a
                           escolha do estabelecimento na sessão atual. */
                        if (AbrirUnidadeEPaginaInicial(core, pedido))
                        {
                            logado = true;
                            break;
                        }
                        System.Windows.Forms.Application.DoEvents();
                        Thread.Sleep(1200);
                        continue;
                    }
                    if (estado.StartsWith("VAZIO", StringComparison.Ordinal))
                    {
                        /* A senha passou, mas a página inicial veio em branco:
                           o servidor não abriu sessão útil para este acesso.
                           Sem isso a captura seguia para uma tela vazia e
                           acusava AG0005 — erro enganoso. */
                        ciclosVazio++;
                        if (ciclosVazio >= 3)
                        {
                            falhaLogin = "O SissOnline não abriu a página inicial (tela vazia). " +
                                "Este usuário pode não ter acesso à Emissão de Relatórios. " +
                                "Pagina: " + MetricasPagina(core) + "." +
                                (dbgLogin.Length > 0 ? " Login: " + dbgLogin + "." : "");
                            break;
                        }
                        System.Windows.Forms.Application.DoEvents();
                        Thread.Sleep(800);
                        continue;
                    }
                    ciclosVazio = 0;
                    if (estado.StartsWith("DESAFIO", StringComparison.Ordinal))
                    {
                        /* Rodada 1: o desafio acabou de montar → sai e a
                           rodada 2 preenche. Rodadas 2+: desafio PERSISTENTE
                           após o submit = o GET não andou (~8s de folga) →
                           a rodada seguinte refaz (3: re-login). NUNCA
                           re-clicar btEntrar aqui: duplicava LoginCartao
                           (repro real: dois posts a 2.2s e 2.9s). */
                        ciclosDesafio++;
                        if (rodada == 1 || ciclosDesafio >= 10)
                        {
                            break;
                        }
                        System.Windows.Forms.Application.DoEvents();
                        Thread.Sleep(800);
                        continue;
                    }
                    System.Windows.Forms.Application.DoEvents();
                    Thread.Sleep(800);
                }

                if (logado || falhaLogin.Length > 0)
                {
                    break;
                }
                /* Rodada 1 sem desafio: não há com o que preencher. */
                if (rodada == 1 && !estado.StartsWith("DESAFIO", StringComparison.Ordinal))
                {
                    falhaLogin = "Desafio não apareceu (rodada 1, estado " + Sanear(estado) + "; pagina: " + MetricasPagina(core) + ").";
                    break;
                }
                /* Rodada 4: um 2º ciclo de autenticação também parou em
                   /authentication.siss → para com diagnóstico (evita
                   marteladas que podem travar o cartão). */
                if (rodada >= 4 && estado.StartsWith("AUTH", StringComparison.Ordinal))
                {
                    falhaLogin = "Login do SISS não avançou (AUTH travado após 2 tentativas; pagina: " + MetricasPagina(core) +
                        (auxAuth.Length > 0 ? "; antes: " + auxAuth : "") + ").";
                    break;
                }
                /* Demais saídas (AUTH nas rodadas 2/3, desafio persistente):
                   a rodada seguinte refaz o que falta (3: re-login; 4/5:
                   preenche e autentica de novo). */
            }
            if (falhaLogin.Length > 0)
            {
                throw new Exception(falhaLogin);
            }
            if (!logado)
            {
                throw new Exception("Entrada no SISS não terminou em 5 rodadas.");
            }
            Thread.Sleep(1500);

            /* Depois do login o SISS pede a unidade: /unidades → escolha →
               /start. Sem isso /start responde vazio. */
            if (!AbrirUnidadeEPaginaInicial(core, pedido))
            {
                Progresso(pedido, "Abrindo a página inicial do SISS…");
                NavegarSync(core, UrlStart, 30000);
                Thread.Sleep(2000);
            }

            /* O menu inicial do SISS mostra o nome de quem entrou. Ele
               preenche a tela de identidade da primeira abertura. */
            usuarioFinal = LerUsuario(core);

            /* r2 ASSISTIDO (caminhoAlvo /Relatorios): o clique do menu
               dispara o postback do ASP.NET e a navegação destrói o
               contexto JS antes do __sissRes entregar "OK" — o caminho
               atingido prova o disparo. Sem fallback quando chegar à
               /Relatorios: o GET direto disputa com o postback e a
               lista sai vazia (trs 0, repro do harness). */
            Progresso(pedido, "Abrindo o menu de relatórios…");
            string caminhoMenu;
            string r2 = ScriptAssistido(core, ScriptClicarMenu(), 24000, "/Relatorios", out caminhoMenu);
            bool emRelatorios =
                (r2 ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0 ||
                (caminhoMenu ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0 ||
                (PathAtual(core) ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0;
            if (!emRelatorios)
            {
                /* NÃO navegar direto para UrlRelatorios (?357): o SISS trata
                   esse GET sem o CallSubmit do menu como "acesso violado" e
                   finaliza a sessão (comprovado no harness: a página cai em
                   "Sessão finalizada" e a grade fica com trs 0). Volta ao
                   início e refaz o clique do menu, que faz o POST correto. */
                NavegarSync(core, UrlStart, 25000);
                Thread.Sleep(1500);
                r2 = ScriptAssistido(core, ScriptClicarMenu(), 16000, "/Relatorios", out caminhoMenu);
                emRelatorios =
                    (r2 ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    (caminhoMenu ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    (PathAtual(core) ?? "").IndexOf("/Relatorios", StringComparison.OrdinalIgnoreCase) >= 0;
            }
            if (!emRelatorios && !EsperarUrlSync(core, "/Relatorios", 20000))
            {
                throw new Exception("Não cheguei na tela Relatorios (20s).");
            }
            Thread.Sleep(1200);

            /* r3: AG0005 na lista (grid monta DEPOIS da URL /Relatorios).
               O script emenda o window.open da página (grava a URL em
               window.__sissOpen e devolve null — nada abre fora) e o
               app vai ao destino por si; as duas tentativas entram no
               bruto de ExecuteScriptAsync (cap 40 car) para cravar a
               causa se falhar de novo. */
            Progresso(pedido, "Abrindo o relatório de agendamentos (AG0005)…");
            string bruto1, bruto2;
            string r3 = ScriptAssistido(core, ScriptClicarAG0005(), 35000, null, out bruto1);
            if (!r3.StartsWith("OK", StringComparison.Ordinal))
            {
                /* Transição/postback em andamento pode matar a 1ª leitura
                   (r3 nu "FALHA" = nada saiu do script). Repete UMA vez
                   com folga antes de desistir. */
                Thread.Sleep(2000);
                r3 = ScriptAssistido(core, ScriptClicarAG0005(), 35000, null, out bruto2);
            }
            else
            {
                bruto2 = bruto1;
            }
            if (!r3.StartsWith("OK", StringComparison.Ordinal))
            {
                throw new Exception("AG0005 não encontrado (r3:" + r3.Length +
                    "car, bruto1:" + Sanear(bruto1.Length > 40 ? bruto1.Substring(0, 40) : bruto1) +
                    ", bruto2:" + Sanear(bruto2.Length > 40 ? bruto2.Substring(0, 40) : bruto2) +
                    "): " + Sanear(DepoisDe(r3, "FALHA")));
            }
            /* URL do popup capturada DENTRO da página: 'OK|open=<url>;
               onclick=...'. Aceita relativo ('/' → prefixa o domínio).
               O app navega (35s) e confirma o reportviewer (20s). */
            string destinoPopup = "";
            int iOpen = r3.IndexOf("open=", StringComparison.Ordinal);
            if (iOpen >= 0)
            {
                destinoPopup = r3.Substring(iOpen + 5);
                int jCorte = destinoPopup.IndexOf("; onclick=", StringComparison.Ordinal);
                if (jCorte >= 0)
                {
                    destinoPopup = destinoPopup.Substring(0, jCorte);
                }
            }
            bool relativoPopup = destinoPopup.StartsWith("/", StringComparison.Ordinal);
            if (destinoPopup.Length < 6 ||
                (!relativoPopup && destinoPopup.IndexOf("pec.jundiai", StringComparison.OrdinalIgnoreCase) < 0))
            {
                throw new Exception("AG0005 clicado mas sem popup (open: '" + Sanear(destinoPopup) + "').");
            }
            if (relativoPopup)
            {
                destinoPopup = "https://pec.jundiai.sp.gov.br" + destinoPopup;
            }
            if (!NavegarSync(core, destinoPopup, 35000))
            {
                throw new Exception("O popup do AG0005 não navegou (35s).");
            }
            if (!EsperarUrlSync(core, "/reportviewer", 20000))
            {
                throw new Exception("O reportviewer do AG0005 não entrou (20s).");
            }

            /* CASCATA SPLIT — parte A: dropdowns (com filtro de
               profissionais em ctl09) + datas inicial/final. */
            Progresso(pedido, "Aplicando filtros e datas no relatório…");
            string caminhoFiltros;
            string respostaFiltros = ScriptAssistido(core,
                ScriptCascataFiltros(pedido.DataInicial, pedido.DataFinal, pedido.Profissionais),
                150000, null, out caminhoFiltros);
            if (respostaFiltros.StartsWith("FALHA", StringComparison.Ordinal))
            {
                throw new Exception("Filtros do relatório (f:" + respostaFiltros.Length + "car): " + Sanear(DepoisDe(respostaFiltros, "FALHA")));
            }
            // Aviso: profissionais pedidos que o PEC não ofereceu na lista.
            string aviso = "";
            int iFalt = respostaFiltros.IndexOf("|faltando=", StringComparison.Ordinal);
            if (iFalt >= 0)
            {
                int iDatas = respostaFiltros.IndexOf("|datas=", iFalt, StringComparison.Ordinal);
                string faltando = DepoisDe(respostaFiltros.Substring(iFalt), "|faltando=");
                if (iDatas > iFalt)
                {
                    faltando = respostaFiltros.Substring(iFalt + 10, iDatas - (iFalt + 10));
                }
                faltando = Sanear(faltando).Trim('-', ' ');
                if (faltando.Length > 0 && faltando != "-")
                {
                    aviso = "Não encontrados no PEC: " + faltando;
                }
            }
            avisoFinal = aviso;

            /* CASCATA SPLIT — parte B: View Report + renderização +
               export CSV. Com período longo o postback pode levar ~1,5min
               (timeout do script interno: 900×110ms ≈ 99s de postback +
               estabilização de até ~48s) — teto generoso no assistido. */
            Progresso(pedido, "Gerando o relatório — pode levar alguns minutos…");
            string caminhoRelatorio;
            string respostaRelatorio = ScriptAssistido(core, ScriptCascataRelatorio(), 300000, null, out caminhoRelatorio);
            if (respostaRelatorio.StartsWith("FALHA", StringComparison.Ordinal))
            {
                throw new Exception("Captura da agenda (c:" + respostaRelatorio.Length + "car): " + Sanear(DepoisDe(respostaRelatorio, "FALHA")));
            }
            if (!respostaRelatorio.StartsWith("CSV|", StringComparison.Ordinal))
            {
                throw new Exception("Resposta inesperada do relatório (" + Math.Min(respostaRelatorio.Length, 40) + "car).");
            }

            /* PUXA O CSV EM BLOCOS: o resultado fica em window.__sissCsv e
               o C# recolhe fatias de 200000 caracteres — evita trânsitos
               enormes por ExecuteScriptAsync (períodos longos chegam a
               dezenas de MB). CADA fatia é AUTO-VERIFICÁVEL: a página
               devolve "<comprimento>\u0001<conteúdo>" e qualquer
               divergência (perda silenciosa no trânsito, já observada
               em 28 MB) é repetida, isolada em fatias menores e, em
               último caso, puxada por CÓDIGOS DE CARACTERE. */
            int tamanho = 0;
            string prefixoLen = respostaRelatorio.Substring(4);
            int.TryParse(Sanear(prefixoLen).Trim(), out tamanho);
            if (tamanho <= 0 || tamanho > 60_000_000)
            {
                throw new Exception("Tamanho do CSV inválido (" + Sanear(prefixoLen) + ").");
            }
            StringBuilder csvSb = new(tamanho);
            int offset = 0;
            int anomalias = 0;
            Progresso(pedido, "Recebendo os dados da agenda…");
            while (offset < tamanho)
            {
                string fatia = PuxarFatiaCsv(core, offset, Math.Min(offset + 200000, tamanho), ref anomalias);
                if (fatia.Length == 0)
                {
                    throw new Exception("Leitura do CSV interrompida em " + offset + " de " + tamanho + " car.");
                }
                csvSb.Append(fatia);
                offset += fatia.Length;
                if (offset == tamanho || offset % (200000 * 10) < 200000)
                {
                    Progresso(pedido, "Recebendo os dados da agenda… " + ((long)offset * 100 / tamanho) + "%");
                }
            }
            /* Verificação final: o montado tem de ter o MESMO comprimento da
               string na página (o puxador por fatias já se auto-verifica;
               esta é a última barreira contra corrupção silenciosa). */
            string totalNaPagina = ScriptSync(core, "(String(window.__sissCsv||'').length)", 10000);
            if (!int.TryParse(totalNaPagina.Trim(), out int totalReal) || totalReal != offset)
            {
                throw new Exception("CSV montado (" + offset + ") difere da página (" +
                    Sanear(totalNaPagina) + ") — captura abortada para evitar dados corrompidos.");
            }
            csvFinal = csvSb.ToString();
            ScriptSync(core, "try{window.__sissCsv='';}catch(e){}", 4000);
        }
        catch (Exception ex)
        {
            erroFinal = Sanear(ex.Message);
        }
        finally
        {
            /* Close durante a própria cadeia do Load é caso esquisito no
               WinForms: adio pela bomba (BeginInvoke) para o
               Application.Run terminar limpo. */
            try
            {
                janela.BeginInvoke(new MethodInvoker(delegate()
                {
                    try { janela.Close(); }
                    catch (Exception) { }
                }));
            }
            catch (Exception)
            {
                try { janela.Close(); }
                catch (Exception) { }
            }
        }
        encerrar(csvFinal, erroFinal, avisoFinal, usuarioFinal);
    }

    /* Lê o nome do profissional logado na página inicial do SISS. Tenta os
       seletores conhecidos por alguns segundos e recusa valor numérico
       (número do cartão). Nunca registra cartão, senha nem desafio. */
    private static string LerUsuario(CoreWebView2 core)
    {
        string script =
            "(function(){var s=['#UserName','#lblUserName','#lblNomeUsuario','#NomeUsuario'," +
            "'#nomeUsuario','#UsuarioLogado','#usuarioLogado','.username','.user-name','.nome-usuario'];" +
            "for(var i=0;i<s.length;i++){var el=document.querySelector(s[i]);if(el){" +
            "var t=(el.textContent||'').replace(/\\s+/g,' ').trim();" +
            "if(t&&t.length>2&&t.length<90&&!/^[0-9]+$/.test(t)){return t;}}}return '';})()";
        DateTime ate = DateTime.UtcNow.AddSeconds(8);
        while (DateTime.UtcNow < ate)
        {
            string nome = "";
            try { nome = ScriptSync(core, script, 4000); } catch { }
            nome = (nome ?? "").Trim();
            if (nome.Length > 2)
            {
                return nome;
            }
            Thread.Sleep(600);
        }
        return "";
    }

    /* Puxa UMA fatia do CSV com AUTO-VERIFICAÇÃO: a página devolve
       "<comprimento>\u0001<conteúdo>"; se o conteúdo chegar com tamanho
       diferente do prometido (perda silenciosa no trânsito, repro real
       em 28 MB), repete a leitura; persistindo, isola a região em
       fatias de 20.000 e, em último caso, puxa por CÓDIGOS DE CARACTERE
       (JSON de inteiros — não passa pelo decodificador de strings).
       Toda anomalia vai ao log em NÚMEROS (comprimentos e códigos de
       char) — nunca conteúdo. */
    private static string PuxarFatiaCsv(CoreWebView2 core, int inicio, int fim, ref int anomalias)
    {
        for (int tentativa = 0; tentativa < 3; tentativa++)
        {
            string leitura = ScriptSync(core,
                "(function(){var s=String(window.__sissCsv||'').slice(" + inicio + "," + fim + ");" +
                "return String(s.length)+'\\u0001'+s;})()", 30000);
            int corte = leitura.IndexOf('\u0001');
            if (corte > 0 && int.TryParse(leitura.Substring(0, corte).Trim(), out int esperado))
            {
                string dados = leitura.Substring(corte + 1);
                if (dados.Length == esperado)
                {
                    return dados;
                }
                anomalias++;
                Program.Step("siss csv fatia anomalia (ini=" + inicio + ", fim=" + fim +
                    ", esperado=" + esperado + ", recebido=" + dados.Length +
                    ", tentativa=" + (tentativa + 1) + ", cauda=" + CaudasEmCodigos(dados, 12) + ")");
            }
            else
            {
                anomalias++;
                Program.Step("siss csv fatia ilegivel (ini=" + inicio + ", fim=" + fim +
                    ", leitura=" + leitura.Length + "car, tentativa=" + (tentativa + 1) + ")");
            }
        }
        /* Persistiu: isola em fatias de 20.000 (a sub-região que falhar
           cai no recurso por códigos lá embaixo). */
        Program.Step("siss csv fatia isolando (ini=" + inicio + ", fim=" + fim + ")");
        if (fim - inicio > 20000)
        {
            StringBuilder sb = new(fim - inicio);
            for (int i = inicio; i < fim; i += 20000)
            {
                sb.Append(PuxarFatiaCsv(core, i, Math.Min(i + 20000, fim), ref anomalias));
            }
            return sb.ToString();
        }
        return PuxarPorCodigos(core, inicio, fim);
    }

    /* Último recurso para uma região teimosa: devolve a fatia como array
       de charCodes (só dígitos e vírgulas no trânsito — imune a qualquer
       bug de escape/decode). Comprimento verificado contra o prometido. */
    private static string PuxarPorCodigos(CoreWebView2 core, int inicio, int fim)
    {
        for (int tentativa = 0; tentativa < 3; tentativa++)
        {
            string leitura = ScriptSync(core,
                "(function(){var s=String(window.__sissCsv||'').slice(" + inicio + "," + fim + ");" +
                "var a=[];for(var i=0;i<s.length;i++){a.push(s.charCodeAt(i));}" +
                "return String(s.length)+'\\u0001['+a.join(',')+']';})()", 30000);
            int corte = leitura.IndexOf('\u0001');
            if (corte > 0 && int.TryParse(leitura.Substring(0, corte).Trim(), out int esperado))
            {
                string corpo = leitura.Substring(corte + 1).Trim();
                if (corpo.StartsWith('[') && corpo.EndsWith(']'))
                {
                    corpo = corpo.Substring(1, corpo.Length - 2);
                }
                string[] partes = corpo.Split(',');
                if (partes.Length == esperado)
                {
                    char[] cs = new char[partes.Length];
                    bool ok = true;
                    for (int i = 0; i < partes.Length; i++)
                    {
                        if (!int.TryParse(partes[i].Trim(), out int cod) || cod < 0 || cod > 0xFFFF)
                        {
                            Program.Step("siss csv codigo invalido (ini=" + inicio + ", fim=" + fim + ", pos=" + i + ")");
                            ok = false;
                            break;
                        }
                        cs[i] = (char)cod;
                    }
                    if (ok)
                    {
                        return new string(cs);
                    }
                }
                else
                {
                    Program.Step("siss csv codigos diverge (ini=" + inicio + ", fim=" + fim +
                        ", esperado=" + esperado + ", recebido=" + partes.Length + ")");
                }
            }
        }
        return "";
    }

    private static string CaudasEmCodigos(string dados, int quantos)
    {
        int inicio = Math.Max(0, dados.Length - quantos);
        StringBuilder sb = new();
        for (int i = inicio; i < dados.Length; i++)
        {
            if (sb.Length > 0)
            {
                sb.Append(',');
            }
            sb.Append((int)dados[i]);
        }
        return sb.ToString();
    }

    /* ---- primitivas síncronas: TODAS bombear a bomba de mensagens da
       thread STA entre checagens. Bloquear com .Wait() direto congela
       a entrega dos eventos/tarefas do WebView2 (que checam por essa
       mesma bomba) e viraria deadlock até o timeout. ---- */
    private static bool NavegarSync(CoreWebView2 core, string url, int timeoutMs)
    {
        try
        {
            core.Navigate(url);
        }
        catch (Exception)
        {
            return false;
        }
        bool terminado = false;
        bool sucesso = false;
        EventHandler<CoreWebView2NavigationCompletedEventArgs> aoCompletar = null!;
        aoCompletar = delegate(object? s, CoreWebView2NavigationCompletedEventArgs ev)
        {
            terminado = true;
            sucesso = ev.IsSuccess;
            try { core.NavigationCompleted -= aoCompletar; }
            catch (Exception) { }
        };
        core.NavigationCompleted += aoCompletar;
        DateTime limite = DateTime.UtcNow.AddMilliseconds(timeoutMs);
        while (!terminado && DateTime.UtcNow < limite)
        {
            System.Windows.Forms.Application.DoEvents();
            if (terminado)
            {
                break;
            }
            Thread.Sleep(40);
        }
        try { core.NavigationCompleted -= aoCompletar; }
        catch (Exception) { }
        return terminado && sucesso;
    }

    /* Navegação síncrona usada pela janela de lançamento de visitas, que
       reaproveita a MESMA sessão/login da captura. */
    internal static bool NavegarSessao(CoreWebView2 core, string url)
    {
        return NavegarSync(core, url, 30000);
    }

    private static string ScriptSync(CoreWebView2 core, string script, int timeoutMs)
    {
        /* O conversor já desfaz o embrulho JSON UMA vez. Desfazer de novo
           tratava o texto puro como se fosse JSON: o Trim() do segundo passe
           comia o último \r/\n de cada fatia do CSV, o tamanho não batia e o
           capturador refazia a leitura em fatias de 20 mil (lento). */
        return ScriptSyncSemConverter(core, script, timeoutMs);
    }

    /* ScriptSync VERSÃO COM BRUTO: devolve o resultado convertido, e no
       OUT também o texto BRUTO do ExecuteScriptAsync (sem JSON unpack).
       O bruto revela resultados guilhotinados ("{})", "null" etc.), que
       explicam falhas "sem detalhes". */
    private static string ScriptSyncSemConverter(CoreWebView2 core, string script, int timeoutMs, out string bruto)
    {
        bruto = "(sem chamada)";
        /* Conta o script em curso: o DoEvents abaixo despacha Timers e
           BeginInvoke — se a navegação do popup sair nesse meio-tempo,
           o contexto JS é guilhotinado e o resultado vira "{}". */
        SissScriptGuard.Pendentes++;
        try
        {
            return LerScriptBruto(core, script, timeoutMs, out bruto);
        }
        finally
        {
            SissScriptGuard.Pendentes--;
        }
    }

    private static string LerScriptBruto(CoreWebView2 core, string script, int timeoutMs, out string bruto)
    {
        bruto = "(sem chamada)";
        Task<string> tarefa = core.ExecuteScriptAsync(script);
        DateTime limite = DateTime.UtcNow.AddMilliseconds(timeoutMs);
        while (true)
        {
            if (tarefa.IsCompleted)
            {
                break;
            }
            if (DateTime.UtcNow >= limite)
            {
                bruto = "(expirou " + (timeoutMs / 1000) + "s)";
                return "FALHA;tempo esgotado (" + (timeoutMs / 1000) + "s)";
            }
            System.Windows.Forms.Application.DoEvents();
            if (tarefa.IsCompleted)
            {
                break;
            }
            Thread.Sleep(40);
        }
        if (tarefa.IsFaulted)
        {
            Exception? ex = tarefa.Exception;
            while (ex != null && ex.InnerException != null)
            {
                ex = ex.InnerException;
            }
            bruto = "(abortou: " + (ex == null ? "" : ex.Message) + ")";
            return "FALHA;script abortado";
        }
        string saida;
        try
        {
            saida = tarefa.Result;
        }
        catch (Exception)
        {
            bruto = "(excecao na leitura)";
            return "FALHA;resultado indisponivel do script";
        }
        if (saida == null)
        {
            bruto = "(nulo)";
            return "FALHA;resultado nulo do script";
        }
        bruto = saida;
        return DesfazerJsonString(saida);
    }

    private static string ScriptSyncSemConverter(CoreWebView2 core, string script, int timeoutMs)
    {
        string bruto;
        return ScriptSyncSemConverter(core, script, timeoutMs, out bruto);
    }

    /* RESULTADO DE SCRIPT ASYNC: ExecuteScriptAsync NÃO resolve Promise
       (uma IIFE async é entregue como "{}" — 2 car; repro no harness do
       Avisador). O script ASYNC continua rodando no browser mesmo depois,
       então o wrapper abaixo CATA o resultado: a Promise resolve e o .then
       grava em window.__sissRes; o C# faz POLLING da variável. Enquanto
       a captura corre, Pendentes > 0 — a navegação do popup (Timer no
       AoPedidoNovaJanela) espera por ele (nada guilhotina). */
    private static string ScriptAssistido(CoreWebView2 core, string script, int timeoutMs, string? caminhoAlvo, out string ultimoCaminho)
    {
        ultimoCaminho = "";
        string disparo =
            "window.__sissRes='';(" + script +
            ").then(function(v){window.__sissRes=String(v);}," +
            "function(er){window.__sissRes='FALHA;'+String(er&&er.message||er).slice(0,110);});";
        /* Uma única chamada por ciclo: resultado + pathname separados por
           \u0001 (caractere que nunca aparece no CSV nem nos textos). */
        string leitor =
            "(function(){return '' + (window.__sissRes||'') + '\\u0001' + (location.pathname||'');})()";
        SissScriptGuard.Pendentes++;
        try
        {
            /* Dispara e ignora o "{}" da promise — a execução segue no
               browser e o .then grava o resultado. */
            ScriptSync(core, disparo, 20000);
            DateTime limite = DateTime.UtcNow.AddMilliseconds(timeoutMs);
            while (DateTime.UtcNow < limite)
            {
                System.Windows.Forms.Application.DoEvents();
                Thread.Sleep(180);
                string leitura = ScriptSync(core, leitor, 6000);
                int corte = leitura.IndexOf('\u0001');
                if (corte >= 0)
                {
                    ultimoCaminho = leitura.Substring(corte + 1);
                    if (caminhoAlvo != null && caminhoAlvo.Length > 0 &&
                        ultimoCaminho.IndexOf(caminhoAlvo, StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        /* O disparo JÁ chegou ao destino: a navegação do
                           postback destrói o contexto JS e o __sissRes
                           nunca entrega "OK" — o caminho atingido prova
                           que o clique funcionou. */
                        return "OK|caminho:" + ultimoCaminho;
                    }
                    string resposta = leitura.Substring(0, corte);
                    if (resposta.Length > 0)
                    {
                        return resposta;
                    }
                }
            }
            return "FALHA;tempo esgotado (" + (timeoutMs / 1000) + "s); ultimo caminho: " + ultimoCaminho;
        }
        finally
        {
            SissScriptGuard.Pendentes--;
        }
    }

    /* PathAtual devolve o pathname, ou NULL quando a consulta
       falhar (timeout/fault: documento em transição). */
    private static string? PathAtual(CoreWebView2 core)
    {
        try
        {
            /* Também é ExecuteScriptAsync — entra no mesmo contador
               (a navegação do popup espera TODOS os scripts terminarem). */
            string bruto;
            string valor = ScriptSyncSemConverter(core, "(location.pathname||'')", 4000, out bruto);
            if (valor.StartsWith("FALHA", StringComparison.Ordinal))
            {
                return null;
            }
            return valor;
        }
        catch (Exception)
        {
            return null;
        }
    }

    /* Métricas da página para diagnóstico: SÓ contagens/comprimentos e
       flags (jamais valores — SessionToken/Uip/CardId são token de
       sessão). Serve para ler uma resposta do servidor que não
       redireciona (ex.: ponto parado em /authentication.siss). */
    private static string MetricasPagina(CoreWebView2 core)
    {
        string s = ScriptSync(core,
            "(function(){var f=document.forms.length?document.forms[0]:null;" +
            "function l(id){var e=document.getElementById(id);return e?('len'+String(e.value||'').length):'-';}" +
            "return 'path='+(location.pathname||'')+'; body='+((document.body&&document.body.innerText||'').length)+" +
            "'; titulo='+String(document.title||'').slice(0,20)+'; inputs='+document.querySelectorAll('input').length+" +
            "'; forms='+(document.forms.length)+'; action='+(f?(f.action||'').replace(location.origin,''):'-')+" +
            "'; uip='+l('LoginUIP')+'; sess='+l('SessionToken')+'; card='+l('CardId')+" +
            "'; challenge='+document.querySelectorAll('#ChallengeFields div.challengeField').length+" +
            "'; popup='+(document.getElementById('popup_ok')?'sim':'nao');})()", 6000);
        return Sanear(s);
    }

    /* Estado atual do login, por script leve e descartável (sem await).
       Vazio/timeout do ScriptSync = "ESPERA" (nada observado). */
    private static string EstadoLoginAgora(CoreWebView2 core)
    {
        string s = ScriptSync(core, ScriptEstadoLogin(), 5000);
        if (string.IsNullOrEmpty(s))
        {
            return "ESPERA|";
        }
        return s;
    }

    /* Lê o texto do popup (ex.: recusa do login) e fecha. Só contagens
       e frase do servidor — sem credenciais nem dados de paciente. */
    private static string TextoPopupEFechar(CoreWebView2 core)
    {
        string s = ScriptSync(core,
            "(function(){" +
            "var p=document.getElementById('popup_ok');" +
            "if(!p){return '';}" +
            "var txt='';" +
            "try{var m=(document.body.innerText||'').match(/[Aa]ten[^!]{0,110}[!]/);" +
            "txt=(m?m[0]:'').replace(/\\s+/g,' ').trim();}catch(e){}" +
            "try{window.jQuery(p).trigger('click');}catch(e){}" +
            "return txt||'(sem texto)';" +
            "})()", 5000);
        return string.IsNullOrEmpty(s) ? "(sem leitura)" : s;
    }

    private static bool EsperarUrlSync(CoreWebView2 core, string trecho, int timeoutMs)
    {
        DateTime limite = DateTime.UtcNow.AddMilliseconds(timeoutMs);
        while (DateTime.UtcNow < limite)
        {
            string path = PathAtual(core) ?? "";
            if (path.IndexOf(trecho, StringComparison.OrdinalIgnoreCase) >= 0)
            {
                return true;
            }
            System.Windows.Forms.Application.DoEvents();
            Task.Delay(600).Wait();
        }
        return false;
    }

    // Resultado do ExecuteScriptAsync: devolve o valor de texto sem o
    // embrulho JSON ("..." com escapes).
    private static string DesfazerJsonString(string entrada)
    {
        if (string.IsNullOrEmpty(entrada))
        {
            return "";
        }
        string s = entrada.Trim();
        if (s.Length < 2 || s[0] != '"')
        {
            return s;            // objeto JSON cru (diagnóstico)
        }
        string corpo = s.Substring(1, s.Length - 2);
        StringBuilder saida = new(corpo.Length);
        for (int i = 0; i < corpo.Length; i++)
        {
            char c = corpo[i];
            if (c == '\\' && i + 1 < corpo.Length)
            {
                char n = corpo[++i];
                switch (n)
                {
                    case 'n': saida.Append('\n'); break;
                    case 'r': saida.Append('\r'); break;
                    case 't': saida.Append('\t'); break;
                    case 'b': saida.Append('\b'); break;
                    case 'f': saida.Append('\f'); break;
                    case '"': saida.Append('"'); break;
                    case '\\': saida.Append('\\'); break;
                    case '/': saida.Append('/'); break;
                    case 'u':
                        {
                            if (i + 4 < corpo.Length)
                            {
                                string hex = corpo.Substring(i + 1, 4);
                                if (int.TryParse(hex, System.Globalization.NumberStyles.HexNumber, System.Globalization.CultureInfo.InvariantCulture, out int codigo))
                                {
                                    saida.Append((char)codigo);
                                    i += 4;
                                }
                                else
                                {
                                    saida.Append(n);
                                }
                            }
                            else
                            {
                                saida.Append(n);
                            }
                            break;
                        }
                    default: saida.Append(n); break;
                }
            }
            else
            {
                saida.Append(c);
            }
        }
        return saida.ToString();
    }

    private static string Escapar(string valor)
    {
        if (string.IsNullOrEmpty(valor))
        {
            return string.Empty;
        }
        return valor
            .Replace("\\", "\\\\")
            .Replace("\"", "\\\"")
            .Replace("\r", "\\r")
            .Replace("\n", "\\n")
            .Replace("\t", "\\t")
            .Replace("\u2028", "\\u2028")
            .Replace("\u2029", "\\u2029");
    }

    private static string Literal(string valor)
    {
        return "\"" + Escapar(valor ?? "") + "\"";
    }

    private static string Sanear(string texto)
    {
        if (string.IsNullOrEmpty(texto))
        {
            return "sem detalhes";
        }
        return texto.Replace("\r", " ").Replace("\n", " ").Trim();
    }

    /* ---------------- mapa do desafio ---------------- */

    /* Mapa do desafio em literal JS {"1A":"X","1B":"i",...}.
       ACEITA OS DOIS FORMATOS:
         • longo: "1:A=X, 1:B=i, ..." (célula SEM letra do cartão = ESPAÇO
           — teclado virtual do site insere espaço; validado no site real);
         • compacto: 16 caracteres em ordem (1:A→1:D, 2:A→2:D, … 4:A→4:D),
           portado do Android v1.5.13.2 (futParseDesafio): vale quando o
           texto NÃO tem "="; espaços internos = células sem letra.
       Devolve null se não achar as 16 células (a validação anterior ao
       Disparar usa o mesmo critério). */
    internal static string? MontarMapaDesafio(string texto)
    {
        string s = texto ?? "";
        if (s.IndexOf('=') < 0)
        {
            // Compacto: tira só quebras/tab (espaço interno é célula sem letra).
            string dig = Regex.Replace(s, "[\\r\\n\\t]", "");
            if (dig.Length != 16)
            {
                dig = dig.Trim();
            }
            if (dig.Length == 16)
            {
                string ordem = "1A1B1C1D2A2B2C2D3A3B3C3D4A4B4C4D";
                StringBuilder sb = new("{");
                for (int i = 0; i < 16; i++)
                {
                    if (i > 0)
                    {
                        sb.Append(',');
                    }
                    sb.Append('"').Append(ordem.Substring(i * 2, 2)).Append("\":\"").Append(Escapar(dig[i].ToString())).Append('"');
                }
                sb.Append('}');
                return sb.ToString();
            }
            return null;
        }

        StringBuilder sbLongo = new("{");
        bool primeiro = true;
        int achadosTotal = 0;
        try
        {
            MatchCollection achados = Regex.Matches(s, "([1-4])\\s*:\\s*([A-Da-d])\\s*=([^\\r\\n,]*)");
            achadosTotal = achados.Count;
            foreach (Match m in achados)
            {
                string chave = m.Groups[1].Value + m.Groups[2].Value.ToUpperInvariant();
                string valor = m.Groups[3].Value.Trim().Trim('"', '\'', '`');
                if (valor.Length == 0)
                {
                    valor = " ";
                }
                if (!primeiro)
                {
                    sbLongo.Append(',');
                }
                sbLongo.Append('"').Append(chave).Append("\":\"").Append(Escapar(valor)).Append('"');
                primeiro = false;
            }
        }
        catch (Exception)
        {
        }
        sbLongo.Append('}');
        // O login precisa das 16 células: faltando alguma, o JS responderia
        // ESPAÇO em silêncio (comportamento validado só para célula SEM
        // letra). Menos de 16 = desafio incompleto → null.
        return (primeiro || achadosTotal < 16) ? null : sbLongo.ToString();
    }

    /* Validação do desafio ANTES de abrir a janela: mesmo critério do
       MontarMapaDesafio (16 células, nos dois formatos). */
    internal static bool DesafioValido(string texto)
    {
        return MontarMapaDesafio(texto) != null;
    }

    /* ---------------- scripts embutidos ---------------- */

    /* ESTÁGIO A — na página de login: preenche cartão+senha pelo
       LoginController e dispara o btEntrar. Devolve ANTES do POST (o
       POST recarrega o documento e mataria um script com await —
       comprovado na página real). Atalho: pathname já NÃO é login
       (sessão viva) devolve OK|...|ja-logado sem tocar em nada. */
    private static string ScriptLoginEnviar()
    {
        return
            "(function(){" +
            "var pa=(location.pathname||'').toLowerCase();" +
            "if(pa.indexOf('login')<0){return 'OK|'+location.pathname+'|ja-logado';}" +
            "if(!window.jQuery){return 'FALHA;página sem jQuery';}" +
            "var LC=window.LoginController;" +
            "if(!LC){return 'FALHA;sem LoginController';}" +
            "try{LC.txtCardNumber.val(__CARTAO__);LC.txtSenha.val(__SENHA__);}" +
            "catch(e){return 'FALHA;campos de login: '+String(e&&e.message||e).slice(0,60);}" +
            "try{window.jQuery('#btEntrar').trigger('click');}" +
            "catch(e){return 'FALHA;botao entrar: '+String(e&&e.message||e).slice(0,60);}" +
            "return 'OK|disparado';" +
            "})()";
    }

    /* ESTÁGIO B (fluxo REAL, lido de LoginController no site): preenche
       as células visíveis do desafio SEM disparar nada — um 2º click de
       btEntrar duplicava AjaxLogin.LoginCartao e o documento final
       ficava vazio (repro real no harness). Devolve n (nº de células) e
       os códigos pedidos ('4C' etc) — nunca letras nem tokens. */
    private static string ScriptChallengePreencher()
    {
        return
            "(function(){" +
            "var M=__MAPA__;" +
            "if(!window.jQuery){return 'FALHA;página sem jQuery';}" +
            "var capes=[].slice.call(document.querySelectorAll('#ChallengeFields div.challengeField'));" +
            "if(!capes.length){return 'FALHA;desafio nao visivel (0 campos)';}" +
            "var faltam=0;var cods=[];" +
            "capes.forEach(function(f){" +
            "var sp=f.querySelector('span');var inp=f.querySelector('input');" +
            "var raw=sp?sp.textContent.trim():'';" +
            "var cod=raw.replace(/[^0-9A-D]/gi,'').toUpperCase();cods.push(cod);" +
            "var ch=M[cod];if(typeof ch==='undefined'){ch=' ';}" +
            "try{window.jQuery(inp).val(ch);}catch(e){faltam++;}" +
            "});" +
            "if(faltam){return 'FALHA;'+faltam+' celulas sem campo de resposta';}" +
            "return 'OK|n='+capes.length+'|cods='+cods.join(',');" +
            "})()";
    }

    /* ESTÁGIO C — AUTENTICAÇÃO pelo próprio site (exatamente o que o site
       faz no handler do btEntrar): AjaxLogin.LoginCartao(ch, cartao,
       senha, vsc, callback) — o callback recebe Id/Mensagem/Uip/
       SessionToken/CardId. Id==3 ou token vazio = FALHA com a mensagem
       do servidor; senão preenche #LoginUIP/#SessionToken/#CardId e
       troca a action para /authentication.siss — NÃO submete (o form
       vai por GET com frmLogin met=get; a submit única é do C#, a
       seguir). window.__dbg guarda SÓ comprimentos e o Id — nunca
       valores (token de sessão). A promise é capturada pelo protocolo
       assistido (ScriptAssistido). */
    private static string ScriptLoginAjax()
    {
        return
            "(async function(){" +
            "var LC=window.LoginController;" +
            "if(!LC){return 'FALHA;sem LoginController';}" +
            "if(!window.AjaxLogin){return 'FALHA;sem AjaxLogin';}" +
            "var ch=LC.getChallengeFields();" +
            "if(!ch){return 'FALHA;challenge vazio';}" +
            "var vsc=null;" +
            "try{vsc=AjaxLogin.ValidateServiceCodeCiphers().value;}catch(e){vsc=null;}" +
            "return new Promise(function(resolve){" +
            "AjaxLogin.LoginCartao(ch,LC.txtCardNumber.val(),LC.txtSenha.val(),vsc,function(d){" +
            "var v=d&&d.value?d.value:d;" +
            "if(!v){resolve('FALHA;data nulo');return;}" +
            "var id=(v.Id===undefined?'-':v.Id);" +
            "var msg=String(v.Mensagem||'').slice(0,60);" +
            "var uip=String(v.Uip||''),tok=String(v.SessionToken||''),cid=String(v.CardId||'');" +
            "window.__dbg='Id='+id+'; msg='+msg+'; uipLen='+uip.length+'; tokLen='+tok.length+'; cardLen='+cid.length;" +
            "if(v.Id==3){resolve('FALHA;recusado: '+msg);return;}" +
            "if(!tok){resolve('FALHA;token vazio (Id='+id+', msg='+msg+')');return;}" +
            "try{window.jQuery('#LoginUIP').val(uip);}catch(e){}" +
            "try{window.jQuery('#SessionToken').val(tok);}catch(e){}" +
            "try{window.jQuery('#CardId').val(cid);}catch(e){}" +
            "try{window.jQuery(document.forms[0]).attr('action','/authentication.siss');}catch(e){}" +
            "resolve('OK|uip'+uip.length+'|tok'+tok.length+'|card'+cid.length);" +
            "});" +
            "});" +
            "})()";
    }

    /* LEITOR DE ESTADO do login — rápido, SEM await (cada leitura é uma
       chamada descartável):
       SAIU | pathname confirmado fora do login (/start, /Relatorios...)
       POPUP | popup_ok visível (recusa ou aviso)
       DESAFIO | N campos do #ChallengeFields visíveis
       ESPERA | em /login, nada novo ainda. */
    private static string ScriptEstadoLogin()
    {
        return
            "(function(){" +
            "var pa=(location.pathname||'').toLowerCase();" +
            "var capes=document.querySelectorAll('#ChallengeFields div.challengeField').length;" +
            "var pop=document.getElementById('popup_ok');" +
            "if(pa.indexOf('/authentication.siss')>=0){return 'AUTH|';}" +
            "if(pa.indexOf('/unidades')>=0){return 'UNIDADES|';}" +
            "if(pa.indexOf('/login')<0){" +
            /* /start sem conteúdo = a sessão NÃO ficou viva (o servidor
               devolve uma página vazia quando o acesso não foi aceito).
               Antes isso era lido como SAIU e a captura seguia para uma
               página em branco, terminando num erro enganoso de AG0005. */
            "if(document.readyState!=='complete'){return 'ESPERA|';}" +
            "var corpo='';try{corpo=((document.body&&document.body.innerText)||'');}catch(e){}" +
            "if(corpo.replace(/\\s+/g,'').length<60&&!document.querySelector('#BuscaRapida')){return 'VAZIO|'+pa;}" +
            "return 'SAIU|'+location.pathname;" +
            "}" +
            "if(pop){return 'POPUP|';}" +
            "if(capes>0){return 'DESAFIO|'+capes;}" +
            "return 'ESPERA|';" +
            "})()";
    }

    /* A página /unidades carrega o proxy AjaxPro e o RedirectToPage DEPOIS
       do HTML; clicar antes disso só esconde a lista e deixa "Carregando".
       Espera ficar pronto para então chamar SetVinculo. */
    private static string ScriptUnidadePronta()
    {
        return
            "(function(){" +
            "if(typeof SelecaoEstabelecimento==='undefined'||!SelecaoEstabelecimento)return 'WAIT';" +
            "if(typeof SelecaoEstabelecimento.SetEstabelecimento!=='function')return 'WAIT';" +
            "if(typeof RedirectToPage!=='function')return 'WAIT';" +
            "var d=document.querySelector('#lttEstabelecimentos_Table tbody tr td.ItemEstabelecimentoGrid div[onclick]')||document.querySelector('.ItemEstabelecimentoGrid div[onclick]');" +
            "return d?'READY':'WAIT';" +
            "})()";
    }

    /* Escolhe a primeira unidade da lista /unidades. O SISS autentica o
       cartão e então pede o estabelecimento; sem essa escolha a sessão não
       abre /start (que responde 200 vazio). Chama o mesmo AjaxPro do site e
       devolve a URL que ele mandaria abrir, para o C# navegar em https. */
    private static string ScriptSelecionarUnidade()
    {
        return
            "(function(){" +
            "var d=document.querySelector('#lttEstabelecimentos_Table tbody tr td.ItemEstabelecimentoGrid div[onclick]')||document.querySelector('.ItemEstabelecimentoGrid div[onclick]');" +
            "if(!d){return 'FALHA;lista de unidades nao encontrada';}" +
            "var onc=d.getAttribute('onclick')||'';" +
            "var m=onc.match(/SetVinculo\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\)/);" +
            "if(m&&typeof SelecaoEstabelecimento!=='undefined'&&SelecaoEstabelecimento&&typeof SelecaoEstabelecimento.SetEstabelecimento==='function'){" +
            "try{var r=SelecaoEstabelecimento.SetEstabelecimento(m[1],m[2]);var u=r&&r.value?String(r.value):'';" +
            "if(u){return 'OK|url='+u;}return 'FALHA;url vazia';}catch(e){return 'FALHA;'+String(e&&e.message||e).slice(0,80);}" +
            "}" +
            "try{d.click();return 'OK|click';}catch(e){return 'FALHA;'+String(e&&e.message||e).slice(0,60);}" +
            "})()";
    }

    /* /start só tem conteúdo DEPOIS da unidade escolhida. Vazio = sessão
       sem estabelecimento (ou acesso recusado). */
    private static bool CasaVazia(CoreWebView2 core)
    {
        string s = ScriptSync(core,
            "(function(){var t=((document.body&&document.body.innerText)||'').replace(/\\s+/g,'');" +
            "return (t.length<60&&!document.querySelector('#BuscaRapida'))?'VAZIO':'OK';})()", 6000);
        return s.IndexOf("VAZIO", StringComparison.Ordinal) >= 0;
    }

    /* Abre /unidades e escolhe o estabelecimento; só considera pronto
       quando /start renderiza DE FATO. /unidades também tem texto (a lista),
       então "página não vazia" ali não prova nada. */
    internal static bool AbrirUnidadeEPaginaInicial(CoreWebView2 core, SissPedido pedido)
    {
        for (int tentativa = 0; tentativa < 3; tentativa++)
        {
            string caminho = PathAtual(core) ?? "";
            if (caminho.IndexOf("/start", StringComparison.OrdinalIgnoreCase) >= 0 && !CasaVazia(core))
            {
                return true;
            }
            if (caminho.IndexOf("/unidades", StringComparison.OrdinalIgnoreCase) < 0)
            {
                if (!NavegarSync(core, UrlUnidades, 25000))
                {
                    continue;
                }
                Thread.Sleep(1500);
                caminho = PathAtual(core) ?? "";
                if (caminho.IndexOf("/start", StringComparison.OrdinalIgnoreCase) >= 0 && !CasaVazia(core))
                {
                    return true;
                }
            }
            /* O clique em SetVinculo esconde a lista e chama o AjaxPro que
               grava a unidade na sessão. Só clica quando o proxy e o
               RedirectToPage já existem; senão a lista some e fica em
               "Carregando" para sempre. */
            bool pronta = false;
            for (int espera = 0; espera < 20 && !pronta; espera++)
            {
                pronta = ScriptSync(core, ScriptUnidadePronta(), 6000)
                    .IndexOf("READY", StringComparison.Ordinal) >= 0;
                if (!pronta)
                {
                    System.Windows.Forms.Application.DoEvents();
                    Thread.Sleep(700);
                }
            }
            if (pronta)
            {
                string respostaUnidade = ScriptSync(core, ScriptSelecionarUnidade(), 15000);
                string urlUnidade = "";
                int corteUrl = respostaUnidade.IndexOf("url=", StringComparison.Ordinal);
                if (corteUrl >= 0)
                {
                    urlUnidade = respostaUnidade.Substring(corteUrl + 4).Trim();
                }
                if (urlUnidade.Length > 0)
                {
                    /* O RedirectToPage do site usa http:// e o WebView
                       cancela navegação fora de https. Vai direto na URL
                       da unidade, em https. */
                    if (urlUnidade.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
                    {
                        urlUnidade = "https://" + urlUnidade.Substring(7);
                    }
                    else if (urlUnidade.StartsWith("/", StringComparison.Ordinal))
                    {
                        urlUnidade = "https://pec.jundiai.sp.gov.br" + urlUnidade;
                    }
                    else if (urlUnidade.IndexOf("://", StringComparison.Ordinal) < 0)
                    {
                        urlUnidade = "https://pec.jundiai.sp.gov.br/" + urlUnidade;
                    }
                    /* A escolha é gravada por AJAX; navegar no mesmo instante
                       às vezes pega /start antes de o servidor confirmar a
                       unidade (vem vazio). Dá uma folga e confere /start
                       duas vezes antes de repetir a escolha. */
                    Thread.Sleep(2200);
                    NavegarSync(core, urlUnidade, 25000);
                    for (int confere = 0; confere < 2; confere++)
                    {
                        Thread.Sleep(1600);
                        if (!CasaVazia(core) &&
                            (PathAtual(core) ?? "").IndexOf("/start", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            return true;
                        }
                        NavegarSync(core, UrlStart, 25000);
                    }
                    continue;
                }
                else
                {
                    Thread.Sleep(2500);
                }
            }
        }
        return false;
    }

    /* A tela de Visita Domiciliar também é protegida: o GET direto em
       /cds/fichavisitadomiciliar é tratado pelo SISS como "acesso violado"
       e finaliza a sessão. O caminho certo é o do operador: estar em /start
       e clicar na entrada do menu, que passa pelo MenuController. */
    internal static bool AbrirFichasVisita(CoreWebView2 core, Action<string> aviso)
    {
        if (core == null) return false;
        if (EstadoFichas(core).StartsWith("ok", StringComparison.Ordinal)) return true;
        if (aviso != null) aviso("Escolhendo a unidade e a página inicial do SissOnline.");
        if (!AbrirUnidadeEPaginaInicial(core, null))
        {
            if (aviso != null) aviso("A página inicial do SissOnline não abriu.");
            return false;
        }
        if (aviso != null) aviso("Procurando a Ficha de Visita Domiciliar no menu do SissOnline.");
        ScriptSync(core, "(function(){try{sessionStorage.removeItem('jaciMenuFicha');}catch(e){}return 'ok';})()", 2000);
        string caminhoMenu;
        string clique = ScriptAssistido(core, ScriptClicarVisitaDomiciliar(), 30000,
            "/cds/fichavisitadomiciliar", out caminhoMenu);
        string entrada = ScriptSync(core,
            "(function(){try{return sessionStorage.getItem('jaciMenuFicha')||'';}catch(e){return '';}})()", 3000);
        if (aviso != null)
        {
            aviso("Menu: " + LimparResposta(clique)
                + (string.IsNullOrWhiteSpace(entrada) ? "" : " | entrada: " + LimparResposta(entrada)) + ".");
        }
        for (int i = 0; i < 30; i++)
        {
            string estado = EstadoFichas(core);
            if (estado.StartsWith("ok", StringComparison.Ordinal)) return true;
            if (estado.StartsWith("violado", StringComparison.Ordinal))
            {
                if (aviso != null) aviso("O SISS recusou a sessão ao abrir a Ficha de Visita Domiciliar.");
                return false;
            }
            if (estado.StartsWith("login", StringComparison.Ordinal))
            {
                if (aviso != null) aviso("A sessão caiu no login antes da Ficha de Visita Domiciliar.");
                return false;
            }
            if ((i == 10 || i == 20) && aviso != null)
            {
                aviso("Tela: " + LimparResposta(estado) + ".");
            }
            Application.DoEvents();
            Thread.Sleep(700);
        }
        return false;
    }

    /* Uma única leitura decide o estado da tela: fichas prontas, sessão
       recusada, login ou página ainda montando. Evita três scripts por
       volta, que disputavam a mesma WebView com o evento de navegação. */
    private static string EstadoFichas(CoreWebView2 core)
    {
        string r = ScriptSync(core,
            "(function(){" +
            "var d=document;" +
            "if(d.getElementById('txtCartaoSUS')" +
            "||d.getElementById('grdFichaVisitaDomiciliar_Table_DataTableButtonAdd')" +
            "||d.getElementById('txtFichaDataVisita')" +
            "||d.getElementById('grdVisitas'))return 'ok';" +
            "var t=((d.body&&d.body.innerText)||'');var tl=t.toLowerCase();" +
            "if(tl.indexOf('acesso violado')>=0||tl.indexOf('sessao finalizada')>=0" +
            "||tl.indexOf('sessão finalizada')>=0)return 'violado';" +
            "if((location.pathname||'').toLowerCase().indexOf('/login')>=0)return 'login';" +
            "var t2=t.replace(/\\s+/g,' ').trim();" +
            "return 'espera|'+(location.pathname||'')+'|'+d.readyState+'|'" +
            "+t.replace(/\\s+/g,'').length+'|'+(t.length<220?(t2.slice(0,90)||'-'):'longo');" +
            "})()", 2800);
        return r;
    }

    private static string LimparResposta(string texto)
    {
        if (string.IsNullOrWhiteSpace(texto)) return "sem resposta";
        string limpo = texto.Replace("\r", " ").Replace("\n", " ").Trim();
        return limpo.Length > 140 ? limpo.Substring(0, 140) + "…" : limpo;
    }

    /* Busca a entrada exata "Ficha de Visita Domiciliar" na BuscaRapida da
       página inicial e clica nela. A entrada "Visita Domiciliar e Territorial"
       é outra coisa e não serve. Reserva: menu/link com o mesmo texto exato. */
    private static string ScriptClicarVisitaDomiciliar()
    {
        return
            "(async function(){" +
            "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
            "function limpa(s){return String(s||'').replace(/\\s+/g,' ').trim();}" +
            "function certo(s){var t=limpa(s).toLowerCase();" +
            "return t.indexOf('ficha de visita')===0&&t.indexOf('territorial')<0;}" +
            "function marcar(s){try{sessionStorage.setItem('jaciMenuFicha',limpa(s));}catch(e){}}" +
            "var buscaTexto='Ficha de Visita';" +
            "var busca=null;" +
            "for(var b=0;b<40&&!busca;b++){busca=document.querySelector('#BuscaRapida');if(!busca){await dorme(300);}}" +
            "if(busca){" +
            "try{busca.value=buscaTexto;}catch(e){}" +
            "try{if(window.jQuery){jQuery(busca).val(buscaTexto).trigger('keyup').trigger('input');}" +
            "else{busca.dispatchEvent(new Event('input',{bubbles:true}));" +
            "busca.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'a',keyCode:65,which:65}));}}catch(e){}" +
            "for(var t=0;t<40;t++){" +
            "var item=null;" +
            "[].slice.call(document.querySelectorAll('#ResultadoBusca li')).forEach(function(li){" +
            "if(!item&&certo(li.innerText)){item=li;}});" +
            "if(item){try{marcar(item.innerText);item.click();return 'OK;busca;'+limpa(item.innerText).slice(0,60);}" +
            "catch(e){return 'FALHA;clique: '+String(e&&e.message||e).slice(0,60);}}" +
            "await dorme(300);" +
            "}" +
            "}" +
            "var alvo=null;" +
            "for(var t2=0;t2<20&&!alvo;t2++){" +
            "[].slice.call(document.querySelectorAll('li, a')).forEach(function(l){if(!alvo){" +
            "if(certo(l.innerText)){alvo=l;}}});" +
            "if(!alvo){await dorme(600);}}" +
            "if(!alvo){return 'FALHA;entrada Ficha de Visita nao encontrada (lis: '+document.querySelectorAll('li').length+', busca: '+(busca?'sim':'nao')+')';}" +
            "try{marcar(alvo.innerText);alvo.click();return 'OK;menu;'+limpa(alvo.innerText).slice(0,60);}catch(e){return 'FALHA;'+String(e&&e.message||e).slice(0,60);}" +
            "})()";
    }

    /* Entrada do menu Relatorios fica na pagina /start (pos-login) e
       some ao navegar. Procura com POLLING (~12s): o menu pode levar
       alguns segundos para aparecer apos /start. */
    private static string ScriptClicarMenu()
    {
        return
            "(async function(){" +
            "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
            /* Caminho do operador: na página inicial, digitar "Emissão de
               Relatórios" em #BuscaRapida e clicar no resultado. Esse clique
               passa pelo MenuController.CallSubmit e faz o POST certo; ir
               direto para Relatorios?357 é tratado como acesso violado. */
            "var busca=null;" +
            "for(var b=0;b<35&&!busca;b++){busca=document.querySelector('#BuscaRapida');if(!busca){await dorme(300);}}" +
            "if(busca){" +
            "try{busca.value='Emissão de Relatórios';}catch(e){}" +
            "try{if(window.jQuery){jQuery(busca).val('Emissão de Relatórios').trigger('keyup').trigger('input');}else{busca.dispatchEvent(new Event('input',{bubbles:true}));busca.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'s',keyCode:83,which:83}));}}catch(e){}" +
            "for(var t=0;t<40;t++){" +
            "var item=null;" +
            "[].slice.call(document.querySelectorAll('#ResultadoBusca li')).forEach(function(li){if(!item&&(li.innerText||'').indexOf('Emissão de Relatórios')>=0){item=li;}});" +
            "if(item){try{item.click();return 'OK';}catch(e){return 'FALHA;'+String(e&&e.message||e).slice(0,60);}}" +
            "await dorme(300);" +
            "}" +
            "}" +
            /* Reserva: menu lateral já montado (comportamento antigo). */
            "var alvo=null;" +
            "for(var t2=0;t2<20&&!alvo;t2++){" +
            "[].slice.call(document.querySelectorAll('li')).forEach(function(l){if(!alvo){var a=(l.getAttribute('onclick')||'');if(a.indexOf('Relatorios?')>=0){alvo=l;}}});" +
            "if(!alvo){await dorme(600);}}" +
            "if(!alvo){return 'FALHA;entrada de menu Relatorios nao encontrada (lis: '+document.querySelectorAll('li').length+', busca: '+(busca?'sim':'nao')+')';}" +
            "try{alvo.click();return 'OK';}catch(e){return 'FALHA;'+String(e&&e.message||e).slice(0,60);}" +
            "})()";
    }

    /* Linha AG0005 na lista de relatorios: o grid se monta DEPOIS da
       URL /Relatorios aparecer (postback ASP.NET em andamento). Procura
       com POLLING (~25s). O relatório abre por window.open DENTRO da
       página e o click() scriptado sozinho NÃO dispara o
       NewWindowRequested da WebView2 (nada acontece, repro real no
       harness) — patch PROTETOR: window.open grava a URL pedida
       (window.__sissOpen) e devolve null — nada abre fora — e o app
       navega ao destino por si. A URL do relatório não é credencial
       (id do relatório/parâmetros); o app não a registra. */
    private static string ScriptClicarAG0005()
    {
        return
            "(async function(){" +
            "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
            "function acha(){var lin=null;[].slice.call(document.querySelectorAll('tr')).forEach(function(tr){if(!lin&&(tr.innerText||'').indexOf('AG0005')>=0){lin=tr;}});return lin;}" +
            "var lin=acha();" +
            /* A grade de Emissão de Relatórios monta por AJAX depois da URL.
               Primeiro espera a grade/filtro existir. */
            "for(var w=0;w<25&&!lin&&!document.querySelector('#gridRelatorios_filter input');w++){await dorme(400);lin=acha();}" +
            "var filtro=document.querySelector('#gridRelatorios_filter input');" +
            /* O AG0005 pode estar em outra página da grade. Digitar no filtro
               (DataTables) deixa a linha única e visível, como faz o operador
               no SissOnline. */
            "if(filtro&&!lin){" +
            "try{if(window.jQuery){jQuery(filtro).val('AG0005').trigger('keyup').trigger('input');}else{filtro.value='AG0005';filtro.dispatchEvent(new Event('input',{bubbles:true}));filtro.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'5',keyCode:53,which:53}));}}catch(e){}" +
            "for(var t=0;t<20&&!lin;t++){await dorme(300);lin=acha();}" +
            "}" +
            /* Sem filtro (ou filtro não surtiu efeito): limpa e varre tudo. */
            "if(!lin&&filtro){" +
            "try{if(window.jQuery){jQuery(filtro).val('').trigger('keyup').trigger('input');}else{filtro.value='';filtro.dispatchEvent(new Event('input',{bubbles:true}));}}catch(e){}" +
            "for(var t2=0;t2<12&&!lin;t2++){await dorme(300);lin=acha();}" +
            "}" +
            "if(!lin){return 'FALHA;linha AG0005 nao encontrada (trs: '+document.querySelectorAll('tr').length+', filtro: '+(filtro?'sim':'nao')+', cod corpo: '+((document.body.innerText||'').indexOf('AG0005')>=0?'sim':'nao')+')';}" +
            "var onc=(lin.getAttribute('onclick')||'');" +
            "window.__sissOpen='';" +
            "var abre=window.open;" +
            "window.open=function(u){window.__sissOpen=String(u||'').slice(0,180);return null;};" +
            "try{lin.click();}catch(e){window.open=abre;return 'FALHA;'+String(e&&e.message||e).slice(0,60);}" +
            "for(var w2=0;w2<20&&!window.__sissOpen;w2++){await dorme(150);}" +
            "window.open=abre;" +
            "return 'OK|open='+(window.__sissOpen||'').slice(0,160)+'; onclick='+(onc.slice(0,80));" +
            "})()";
    }

    /* CASCATA PARTE A — dropdowns ctl05..ctl15 + datas inicial/final.
       Porta do ScriptCascata do Avisador COM o filtro de profissionais da
       extensão PEC no ctl09: quando o usuário pede profissionais, cada
       checkbox é DESMARCADO com OnValidValueClick(chk, all) (o 2º
       argumento é OBRIGATÓRIO) e os pedidos são re-marcados comparando
       rótulos normalizados (sem acento/caixa, ordem livre de palavras).
       Profissionais não encontrados voltam no resultado (aviso) — e a
       captura segue com os que foram achados. Datas: dd/mm/aaaa nos
       campos ctl17 (inicial) e ctl19 (final). */
    private static string ScriptCascataFiltros(string dataInicial, string dataFinal, List<string> profissionais)
    {
        StringBuilder pros = new("[");
        for (int i = 0; i < profissionais.Count; i++)
        {
            if (i > 0)
            {
                pros.Append(',');
            }
            pros.Append(Literal(profissionais[i]));
        }
        pros.Append(']');
        return
            "(async function(){" +
            "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
            "function $id(x){return document.getElementById(x);}" +
            "if(typeof window.Sys==='undefined'){return 'FALHA;Sys ausente (ScriptManager)';}" +
            "var prm=Sys.WebForms.PageRequestManager.getInstance();" +
            "var DI=" + Literal(dataInicial) + ";" +
            "var DF=" + Literal(dataFinal) + ";" +
            "var PROS=" + pros + ";" +
            "var ctls=['ctl05','ctl07','ctl09','ctl11','ctl13','ctl15'];" +
            "function cntOpt(ctl){var d=$id('rptViewer_ctl04_'+ctl+'_divDropDown');return d?d.querySelectorAll('input[type=checkbox]').length:0;}" +
            "async function carregar(ctl){var n=cntOpt(ctl);if(n){return n;}var b=$id('rptViewer_ctl04_'+ctl+'_ddDropDownButton');if(!b||b.disabled){return 0;}b.click();for(var t=0;t<70&&!n;t++){await dorme(110);n=cntOpt(ctl);}return n;}" +
            "async function postDe(ctl){var c=$get('rptViewer_ctl04_'+ctl).control;var fim=false;var ao=function(){fim=true;};prm.add_endRequest(ao);try{c.TriggerPostBackScript();for(var t=0;t<220&&!fim;t++){await dorme(110);}}finally{try{prm.remove_endRequest(ao);}catch(e){}}return fim;}" +
            "var norm=function(s){return String(s).toUpperCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[,-.\\/]+/g,' ').replace(/\\s+/g,' ').trim();};" +
            "var casa=function(rotN,p){var pn=norm(p);if(!pn||!rotN){return false;}if(rotN.indexOf(pn)>=0){return true;}var palavras=pn.split(' ').filter(Boolean);return palavras.length>0&&palavras.every(function(w){return rotN.indexOf(w)>=0;});};" +
            "var filtrou=false;var faltando=[];var marcados=0;" +
            "for(var i=0;i<ctls.length;i++){" +
            "var ctl=ctls[i];var n=await carregar(ctl);" +
            "if(!n&&i>0){var ok2=await postDe(ctls[i-1]);n=await carregar(ctl);if(!n){return 'FALHA;dropdown '+ctl+' sem opcoes apos postback';}}" +
            "if(!n){return 'FALHA;dropdown '+ctl+' sem opcoes';}" +
            "var drop=$id('rptViewer_ctl04_'+ctl+'_divDropDown');" +
            "var c3=$get('rptViewer_ctl04_'+ctl).control;" +
            "var all=$id('rptViewer_ctl04_'+ctl+'_divDropDown_ctl00');" +
            "if(ctl==='ctl09'&&PROS.length>0){" +
            "var checks=[].slice.call(drop.querySelectorAll('input[type=checkbox]'));" +
            "for(var u=0;u<checks.length;u++){" +
            "var chk=checks[u];if(chk===all||!chk.checked){continue;}" +
            "chk.checked=false;try{c3.OnValidValueClick(chk,all);}catch(e){}}" +
            "var semAll=[];var rotulos=[];var rotulosNorm=[];" +
            "for(var u2=0;u2<checks.length;u2++){" +
            "var chk2=checks[u2];if(chk2===all){continue;}" +
            "semAll.push(chk2);" +
            "var lbl=drop.querySelector('label[for=\"'+chk2.id+'\"]');" +
            "var rot=lbl?(lbl.innerText||''):'';" +
            "if(!rot){rot=(chk2.parentElement&&chk2.parentElement.innerText)||(chk2.nextElementSibling&&chk2.nextElementSibling.innerText)||'';}" +
            "rotulos.push(rot);rotulosNorm.push(norm(rot));}" +
            "for(var i3=0;i3<rotulosNorm.length;i3++){" +
            "var pede=false;" +
            "for(var p3=0;p3<PROS.length;p3++){if(casa(rotulosNorm[i3],PROS[p3])){pede=true;break;}}" +
            "if(pede){semAll[i3].checked=true;marcados++;}}" +
            "for(var p4=0;p4<PROS.length;p4++){" +
            "var achei=false;" +
            "for(var r4=0;r4<rotulosNorm.length;r4++){if(casa(rotulosNorm[r4],PROS[p4])){achei=true;break;}}" +
            "if(!achei){faltando.push(String(PROS[p4]).slice(0,80));}}" +
            "if(all){all.checked=false;}" +
            "if(!marcados){var amostra=rotulos.slice(0,3).map(function(r){return JSON.stringify(String(r).slice(0,50));}).join(', ');" +
            "return 'FALHA;nenhum profissional da lista foi encontrado no PEC. Exemplos de rotulos do PEC: ['+amostra+']';}" +
            "filtrou=true;" +
            "}else{if(all){all.checked=true;c3.OnSelectAllClick(all);}}" +
            "try{c3.UpdateTextBoxWithDisplayValue();}catch(e){}" +
            "if(i<ctls.length-1){var prox=await carregar(ctls[i+1]);if(!prox){var okp=await postDe(ctl);if(!okp){return 'FALHA;postback de '+ctl+' nao terminou';}}}}" +
            "var di=$id('rptViewer_ctl04_ctl17_txtValue');var df=$id('rptViewer_ctl04_ctl19_txtValue');" +
            "if(di){di.value=DI;}if(df){df.value=DF;}" +
            "return 'OK|'+(filtrou?'filtrados='+marcados+'/'+PROS.length+'|faltando='+((faltando.join('; ')).replace(/\\|/g,'/')||'-')+'|':'')+'datas='+(di?di.value:'?')+' a '+(df?df.value:'?');" +
            "})()";
    }

    /* CASCATA PARTE B — View Report + espera de renderização + export CSV.
       O CSV NÃO volta pela promise (períodos longos > 1 MB): fica em
       window.__sissCsv e o C# recolhe em fatias (LerCsvPorBlocos). */
    private static string ScriptCascataRelatorio()
    {
        return
            "(async function(){" +
            "function dorme(ms){return new Promise(function(r){setTimeout(r,ms);});}" +
            "function $id(x){return document.getElementById(x);}" +
            "if(typeof window.Sys==='undefined'){return 'FALHA;Sys ausente (ScriptManager)';}" +
            "var prm=Sys.WebForms.PageRequestManager.getInstance();" +
            "var btn=$id('rptViewer_ctl04_ctl00');" +
            "if(!btn||btn.disabled){return 'FALHA;sem botao View Report';}" +
            "var fimi=false;var aoF=function(){fimi=true;};" +
            "prm.add_endRequest(aoF);" +
            "try{btn.click();for(var t2=0;t2<900&&!fimi;t2++){await dorme(110);}}finally{try{prm.remove_endRequest(aoF);}catch(e){}}" +
            "if(!fimi){return 'FALHA;o relatorio nao terminou de carregar em 99s';}" +
            "var anterior=-1;var estavel=0;" +
            "for(var p2=0;p2<40;p2++){" +
            "await dorme(1200);" +
            "var vis=$id('VisibleReportContentrptViewer_ctl09');" +
            "var txt=vis?((vis.innerText||vis.textContent||'')||''):'';" +
            "if(/fim do relat/i.test(txt)){break;}" +
            "var linhas=(txt.match(/\\d{2}-\\d{2}-\\d{4} \\d{2}:\\d{2}/g)||[]).length;" +
            "if(linhas===anterior){estavel++;if(estavel>=2){break;}}else{estavel=0;anterior=linhas;}}" +
            "try{" +
            "var iv=window.$find('rptViewer')._getInternalViewer();" +
            "if(!iv||!iv.ExportUrlBase){return 'FALHA;ExportUrlBase indisponivel';}" +
            "var resp=await fetch(iv.ExportUrlBase+'CSV',{credentials:'same-origin'});" +
            "if(!resp.ok){return 'FALHA;CSV HTTP '+resp.status;}" +
            "var csv=await resp.text();" +
            "window.__sissCsv=csv;" +
            "return 'CSV|'+csv.length;" +
            "}catch(er){return 'FALHA;'+String(er&&er.message||er).slice(0,110);}" +
            "})()";
    }
}
