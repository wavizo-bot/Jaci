using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Jaci
{
    /* Sessão própria de lançamento no SissOnline.
       ---------------------------------------------------------------
       Antes, o Jaci só gerava o plano.json e dependia de uma extensão
       externa no navegador para digitar as fichas. Esta janela é a
       substituição: abre uma sessão WebView2 separada (cookies próprios,
       sem tocar na sessão de captura), leva a pessoa ao SissOnline,
       injeta o motor de preenchimento e acompanha cada ficha.

       O motor é o mesmo arquivo (motor.js) absorvido pelo Jaci, copiado para o
       pacote — o Jaci não depende mais do navegador nem da extensão.
       Recarregar a página (postback do WebForms) não perde o ponto: o
       motor é reinjetado e retoma do cursor guardado aqui. */

    internal static class LancJson
    {
        public static string Esc(string value)
        {
            if (string.IsNullOrEmpty(value)) return "";
            var sb = new StringBuilder(value.Length + 16);
            foreach (char ch in value)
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

    /* A janela visível do SissOnline. Uma só, reaproveitada entre
       lançamentos; fechá-la interrompe o preenchimento no próximo limite
       seguro. */
    public class LancamentoWindow : Form
    {
        private readonly WebView2 _web = new WebView2();
        private readonly Label _faixa = new Label();
        private CoreWebView2 _core;
        private LancamentoHost _host;
        private bool _iniciando;
        private bool _pronta;
        private string _motor;
        private string _cartao = "";
        private string _senha = "";
        private string _desafio = "";
        private bool _entradaEmCurso;
        private bool _unidadeEmCurso;
        private bool _indoParaFichas;
        private bool _abertaParaPessoa;
        private int _tentativasFichas;
        private static LancamentoWindow _instancia;
        private static bool _forcarFechamento;

        private const string UrlInicio = "https://pec.jundiai.sp.gov.br/start";

        public static LancamentoWindow Garantir(LancamentoHost host)
        {
            if (_instancia != null && !_instancia.IsDisposed)
            {
                _instancia._host = host;
                return _instancia;
            }
            _instancia = new LancamentoWindow(host);
            return _instancia;
        }

        /* Recebe o acesso guardado no Jaci (cartão/senha/desafio) para entrar
           sozinho no SissOnline. Fica só na memória; é apagado assim que o
           site mostra a tela de visitas. */
        internal void ReiniciarAcesso(string cartao, string senha, string desafio)
        {
            _cartao = cartao ?? "";
            _senha = senha ?? "";
            _desafio = desafio ?? "";
            _entradaEmCurso = false;
            _unidadeEmCurso = false;
            _indoParaFichas = false;
            _tentativasFichas = 0;
        }

        public static void FecharSeAberta()
        {
            try
            {
                _forcarFechamento = true;
                if (_instancia != null && !_instancia.IsDisposed) _instancia.Close();
                _forcarFechamento = false;
            }
            catch { }
        }

        private LancamentoWindow(LancamentoHost host)
        {
            _host = host;
            Text = "Jaci — lançamento no SissOnline";
            Width = 1180;
            Height = 840;
            MinimumSize = new System.Drawing.Size(900, 640);
            /* A janela abre fora da tela: o site trabalha sem o navegador
               aparecer. Só vem para a frente quando a pessoa pede (ou quando o
               site exige login manual). */
            StartPosition = FormStartPosition.Manual;
            Location = new System.Drawing.Point(-32000, -32000);
            ShowInTaskbar = false;

            _faixa.Dock = DockStyle.Top;
            _faixa.Height = 34;
            _faixa.TextAlign = System.Drawing.ContentAlignment.MiddleLeft;
            _faixa.Padding = new Padding(10, 0, 0, 0);
            _faixa.BackColor = System.Drawing.Color.FromArgb(246, 238, 219);
            _faixa.ForeColor = System.Drawing.Color.FromArgb(51, 61, 53);
            _faixa.Text = "Sessão de lançamento do Jaci — entre no SissOnline se o site pedir; o preenchimento começa sozinho.";

            _web.Dock = DockStyle.Fill;
            Controls.Add(_web);
            Controls.Add(_faixa);

            Shown += async delegate { await IniciarAsync(); };
            FormClosing += AoFechar;
        }

        private async Task IniciarAsync()
        {
            if (_iniciando || _pronta) return;
            _iniciando = true;
            try
            {
                string baseDir = AppDomain.CurrentDomain.BaseDirectory;
                string motor = Path.Combine(baseDir, "motor.js");
                if (File.Exists(motor)) _motor = File.ReadAllText(motor, Encoding.UTF8);

                string userData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "wavizo", "Jaci", "siss-lancamento");
                /* Primeiro tenta a MESMA pasta da captura do SissOnline: o
                   login e a unidade que a pessoa já usou na agenda valem para
                   as visitas, sem digitar tudo de novo. Se a pasta estiver
                   presa por uma captura em andamento, cai para a pasta só da
                   janela de lançamento (e o login guardado entra sozinho). */
                string compartilhada = "";
                try { compartilhada = AcompanhamentoConsultas.JaciSissBridge.PastaSessaoSiss(); }
                catch { }
                CoreWebView2Environment env = null;
                if (!string.IsNullOrWhiteSpace(compartilhada))
                {
                    try
                    {
                        Directory.CreateDirectory(compartilhada);
                        env = await CoreWebView2Environment.CreateAsync(null, compartilhada, null);
                    }
                    catch { env = null; }
                }
                if (env == null)
                {
                    Directory.CreateDirectory(userData);
                    env = await CoreWebView2Environment.CreateAsync(null, userData, null);
                }
                await _web.EnsureCoreWebView2Async(env);
                _core = _web.CoreWebView2;

                _core.Settings.AreDevToolsEnabled = false;
                _core.Settings.AreDefaultContextMenusEnabled = true;
                _core.Settings.IsStatusBarEnabled = false;
                _core.Settings.AreHostObjectsAllowed = false;
                try { _core.Settings.AreBrowserAcceleratorKeysEnabled = true; } catch { }

                _core.NewWindowRequested += (s, e) =>
                {
                    /* O SISS usa popups para alguns comprovantes; abrir no
                       navegador do Windows mantém a sessão do site intacta. */
                    e.Handled = true;
                    AbrirFora(e.Uri);
                };
                _core.NavigationCompleted += async (s, e) => { await AoNavegar(e); };
                _core.WebMessageReceived += AoReceberMensagem;

                _pronta = true;
                /* Nunca abrir /cds/fichavisitadomiciliar direto: o SISS
                   finaliza a sessão ("acesso violado"). Entra pela página
                   inicial, que é o caminho do menu. */
                _core.Navigate(UrlInicio);
            }
            catch (Exception ex)
            {
                _host.DefinirErro("Não foi possível abrir a sessão do SissOnline: " + ex.Message);
            }
            finally
            {
                _iniciando = false;
            }
        }

        protected override bool ShowWithoutActivation
        {
            get { return !_abertaParaPessoa; }
        }

        /* Início invisível: o WebView2 completa o login e o preenchimento sem
           abrir janela na frente da pessoa. */
        public void AbrirOculto()
        {
            if (IsDisposed) return;
            _abertaParaPessoa = false;
            if (Visible) return;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            Location = new System.Drawing.Point(-32000, -32000);
            Show();
            /* Alguns temas do Windows reposicionam a janela no Show; repetir
               depois garante que ela fique fora da tela. */
            Location = new System.Drawing.Point(-32000, -32000);
        }

        public void Abrir()
        {
            if (IsDisposed) return;
            _abertaParaPessoa = true;
            if (!Visible) Show();
            ShowInTaskbar = true;
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            var area = Screen.FromControl(this).WorkingArea;
            Location = new System.Drawing.Point(
                area.Left + Math.Max(0, (area.Width - Width) / 2),
                area.Top + Math.Max(0, (area.Height - Height) / 2));
            Activate();
        }

        public void NavegarParaFichas()
        {
            /* A inicialização do WebView2 é assíncrona e já navega para /start
               sozinha; não abrir a janela só porque ela ainda não está pronta. */
            if (!_pronta) return;
            string atual = "";
            try { atual = _core.Source ?? ""; } catch { }
            if (atual.IndexOf("/cds/fichavisitadomiciliar", StringComparison.OrdinalIgnoreCase) < 0)
            {
                NavegarFichas();
            }
            else if (_host != null && _host.EmExecucao)
            {
                /* Já está na tela certa: tenta iniciar imediatamente. */
                var ignorar = TentarPreencher();
            }
        }

        private async Task AoNavegar(CoreWebView2NavigationCompletedEventArgs e)
        {
            string url = "";
            try { url = _core.Source ?? ""; } catch { }
            if (_host != null) _host.DefinirUrl(url);
            if (url.IndexOf("/login", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                _faixa.Text = "Entrando no SissOnline com o login guardado neste computador…";
                if (TemAcessoSalvo() && !_entradaEmCurso)
                {
                    _entradaEmCurso = true;
                    BeginInvoke(new MethodInvoker(EntrarComAcessoSalvo));
                }
                else if (!TemAcessoSalvo() && !_entradaEmCurso)
                {
                    /* Sem acesso guardado o login é manual: aí sim a janela
                       precisa aparecer. */
                    _host.DefinirLogin();
                    _faixa.Text = "Entre no SissOnline com o cartão e o desafio. O Jaci continua sozinho depois do login.";
                    Abrir();
                }
                return;
            }
            if (url.IndexOf("pec.jundiai.sp.gov.br", StringComparison.OrdinalIgnoreCase) < 0) return;
            if (url.IndexOf("/unidades", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                AgendarUnidade();
                return;
            }
            if (url.IndexOf("/start", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                AgendarFichas();
                return;
            }
            if (url.IndexOf("/cds/fichavisitadomiciliar", StringComparison.OrdinalIgnoreCase) < 0) return;
            /* Enquanto o clique do menu está em curso, quem manda é o
               AbrirFichasVisita: ele confere a tela e inicia o motor. */
            if (_indoParaFichas) return;
            if (_host == null || !_host.EmExecucao) return;

            /* Chegou na tela de visitas: o login já está valendo; os dados de
               acesso não precisam continuar na memória. */
            _cartao = _senha = _desafio = "";
            _faixa.Text = "Preenchendo as fichas de visita — não feche esta janela.";
            await EsperarTela();
        }

        private bool TemAcessoSalvo()
        {
            return !string.IsNullOrWhiteSpace(_cartao)
                && !string.IsNullOrWhiteSpace(_senha)
                && !string.IsNullOrWhiteSpace(_desafio);
        }

        /* O script de login às vezes relata falha de desafio depois de o site
           já ter aberto a sessão. Se a página atual não é mais login nem
           autenticação, não faz sentido pedir a senha de novo — basta seguir. */
        private bool JaPassouDoLogin()
        {
            string atual = "";
            try { atual = _core.Source ?? ""; } catch { }
            if (atual.IndexOf("pec.jundiai.sp.gov.br", StringComparison.OrdinalIgnoreCase) < 0) return false;
            if (atual.IndexOf("/login", StringComparison.OrdinalIgnoreCase) >= 0) return false;
            if (atual.IndexOf("authentication", StringComparison.OrdinalIgnoreCase) >= 0) return false;
            return true;
        }

        /* Login feito na própria janela, com o cartão/senha/desafio que o
           Jaci já usa para buscar a agenda. Roda fora do evento de navegação
           para poder esperar as telas do site sem reentrar no evento. */
        private void EntrarComAcessoSalvo()
        {
            if (_host == null || !_host.EmExecucao || !_pronta) { _entradaEmCurso = false; return; }
            try
            {
                string resposta = AcompanhamentoConsultas.JaciSissBridge.EntrarSessao(
                    _core, _cartao, _senha, _desafio);
                if (resposta == "ok" || resposta == "sem-unidade")
                {
                    _cartao = _senha = _desafio = "";
                    _host.RegistrarInfo("Login no SissOnline concluído. Abrindo a Ficha de Visita Domiciliar.", "ok");
                    if (resposta == "sem-unidade")
                    {
                        _host.RegistrarInfo("A unidade não foi escolhida sozinha nesta sessão.", "aviso");
                    }
                    _faixa.Text = "Login concluído. Abrindo a tela de visitas…";
                    NavegarFichas();
                }
                else
                {
                    if (JaPassouDoLogin())
                    {
                        _cartao = _senha = _desafio = "";
                        _host.RegistrarInfo("O site avisou do login depois de a sessão já ter entrado. Continuando o envio.", "aviso");
                        _faixa.Text = "Login concluído. Abrindo a tela de visitas.";
                        NavegarFichas();
                    }
                    else
                    {
                        _faixa.Text = "Entre no SissOnline com o cartão e o desafio. O Jaci continua sozinho depois do login.";
                        _host.RegistrarInfo("O login guardado não entrou sozinho: " + Motivo(resposta), "aviso");
                        _host.DefinirLogin();
                        Abrir();
                    }
                }
            }
            catch (Exception ex)
            {
                if (JaPassouDoLogin())
                {
                    _cartao = _senha = _desafio = "";
                    _host.RegistrarInfo("O site avisou do login depois de a sessão já ter entrado. Continuando o envio.", "aviso");
                    _faixa.Text = "Login concluído. Abrindo a tela de visitas.";
                    NavegarFichas();
                }
                else
                {
                    _host.RegistrarInfo("Falha no login automático: " + Limpar(ex.Message), "aviso");
                    _host.DefinirLogin();
                    _faixa.Text = "Entre no SissOnline com o cartão e o desafio. O Jaci continua sozinho depois do login.";
                    Abrir();
                }
            }
            finally
            {
                _entradaEmCurso = false;
            }
        }

        /* O site pede a unidade depois do login (inclusive no login à mão).
           Escolhe a primeira e volta para as visitas. */
        private void AgendarUnidade()
        {
            if (_unidadeEmCurso || _entradaEmCurso) return;
            if (_host == null || !_host.EmExecucao) return;
            _unidadeEmCurso = true;
            BeginInvoke(new MethodInvoker(delegate
            {
                try
                {
                    _host.RegistrarInfo("Escolhendo a unidade no SissOnline.", "info");
                    string resposta = AcompanhamentoConsultas.JaciSissBridge.EscolherUnidade(_core);
                    if (resposta != "ok")
                    {
                        _faixa.Text = "Escolha a unidade nesta janela. O Jaci continua sozinho depois.";
                        Abrir();
                        return;
                    }
                    NavegarFichas();
                }
                catch (Exception ex)
                {
                    _host.RegistrarInfo("A unidade não abriu sozinha: " + Limpar(ex.Message), "aviso");
                    _faixa.Text = "Escolha a unidade nesta janela. O Jaci continua sozinho depois.";
                    Abrir();
                }
                finally
                {
                    _unidadeEmCurso = false;
                }
            }));
        }

        /* /start é a página inicial; as visitas ficam em
           /cds/fichavisitadomiciliar. Só navega quando o login/unidade já
           terminou, para não atropelar a escolha de estabelecimento. */
        private void AgendarFichas()
        {
            if (_entradaEmCurso || _unidadeEmCurso) return;
            if (_host == null || !_host.EmExecucao || !_pronta) return;
            NavegarFichas();
        }

        private void NavegarFichas()
        {
            if (_indoParaFichas || _core == null) return;
            string atual = "";
            try { atual = _core.Source ?? ""; } catch { }
            if (atual.IndexOf("/cds/fichavisitadomiciliar", StringComparison.OrdinalIgnoreCase) >= 0) return;
            if (_host == null || !_host.EmExecucao) return;
            if (_tentativasFichas >= 4)
            {
                _faixa.Text = "Abra a Ficha de Visita Domiciliar nesta janela. O Jaci continua sozinho.";
                Abrir();
                return;
            }
            _tentativasFichas += 1;
            _indoParaFichas = true;
            /* O clique do menu é síncrono e bombeia eventos; roda fora do
               evento de navegação para não reentrar nele. */
            BeginInvoke(new MethodInvoker(delegate
            {
                try
                {
                    _faixa.Text = "Abrindo a Ficha de Visita Domiciliar pelo menu do SissOnline…";
                    bool abriu = AcompanhamentoConsultas.JaciSissBridge.AbrirFichasVisita(
                        _core, delegate(string passo)
                        {
                            if (_host != null) _host.RegistrarInfo(passo, "info");
                            _faixa.Text = passo;
                        });
                    if (!abriu)
                    {
                        _host.RegistrarInfo("A Ficha de Visita Domiciliar não abriu pelo menu do SissOnline.", "aviso");
                        _faixa.Text = "Abra a Ficha de Visita Domiciliar nesta janela. O Jaci continua sozinho.";
                        Abrir();
                    }
                    else if (_host.EmExecucao)
                    {
                        _host.RegistrarInfo("Ficha de Visita Domiciliar aberta. Começando o preenchimento.", "ok");
                        TentarPreencher();
                    }
                }
                catch (Exception ex)
                {
                    _host.RegistrarInfo("A Ficha de Visita Domiciliar não abriu: " + Limpar(ex.Message), "aviso");
                    _faixa.Text = "Abra a Ficha de Visita Domiciliar nesta janela. O Jaci continua sozinho.";
                    Abrir();
                }
                finally
                {
                    _indoParaFichas = false;
                }
            }));
        }

        /* Mensagens do site nunca devem carregar dados de acesso. */
        private static string Limpar(string texto)
        {
            if (string.IsNullOrWhiteSpace(texto)) return "sem detalhes";
            string limpo = texto.Replace("\r", " ").Replace("\n", " ").Trim();
            return limpo.Length > 160 ? limpo.Substring(0, 160) + "…" : limpo;
        }

        /* O bridge devolve {"ok":false,"erro":"..."}. A janela mostra só o
           motivo, sem o embrulho JSON. */
        private static string Motivo(string resposta)
        {
            if (string.IsNullOrWhiteSpace(resposta)) return "sem detalhes";
            try
            {
                var dados = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(resposta);
                object erro;
                if (dados != null && dados.TryGetValue("erro", out erro))
                {
                    return Limpar(Convert.ToString(erro));
                }
            }
            catch { }
            return Limpar(resposta);
        }

        /* A tela de fichas é montada por JavaScript depois do carregamento.
           Espera os controles reais aparecerem antes de injetar o motor. */
        private async Task EsperarTela()
        {
            for (int tentativa = 0; tentativa < 100; tentativa += 1)
            {
                if (_host == null || !_host.EmExecucao || IsDisposed) return;
                string pronto = "no";
                try
                {
                    string r = await _core.ExecuteScriptAsync(
                        "(function(){var a=document.getElementById('txtCartaoSUS')," +
                        "b=document.getElementById('grdFichaVisitaDomiciliar_Table_DataTableButtonAdd')," +
                        "c=document.getElementById('txtFichaDataVisita')," +
                        "d=document.getElementById('grdVisitas');" +
                        "return (a||b||c||d)?'ok':'no';})()");
                    pronto = (r ?? "").Trim('"');
                }
                catch { }
                if (pronto == "ok")
                {
                    await TentarPreencher();
                    return;
                }
                await Task.Delay(750);
            }
            string diagnostico = await DiagnosticoTela();
            _host.DefinirErro("A tela de visitas do SissOnline não carregou nesta janela"
                + (diagnostico.Length > 0 ? " (" + diagnostico + ")" : "")
                + ". Entre no site e use Continuar de onde parou.");
        }

        /* Retrato curto da página para o log. Só caminho, título e presença
           dos controles: nunca o texto da página, que pode ter dado de
           paciente. */
        private async Task<string> DiagnosticoTela()
        {
            try
            {
                string r = await _core.ExecuteScriptAsync(
                    "(function(){var t=document.body?document.body.innerText:'';" +
                    "return 'caminho='+location.pathname+'|titulo='+document.title.slice(0,50)" +
                    "+'|pronto='+document.readyState+'|texto='+t.replace(/\\s+/g,'').length" +
                    "+'|login='+(document.getElementById('txtCartaoSUS')?1:0)" +
                    "+'|lista='+(document.getElementById('grdFichaVisitaDomiciliar_Table_DataTableButtonAdd')?1:0)" +
                    "+'|data='+(document.getElementById('txtFichaDataVisita')?1:0)" +
                    "+'|grade='+(document.getElementById('grdVisitas')?1:0)" +
                    "+'|quadros='+document.querySelectorAll('iframe').length" +
                    "+'|aviso='+(t.length<220?t.replace(/\\s+/g,' ').slice(0,90):'longo');})()");
                return (r ?? "").Trim('"');
            }
            catch
            {
                return "";
            }
        }

        private async Task TentarPreencher()
        {
            if (_host == null || !_host.EmExecucao) return;
            if (string.IsNullOrEmpty(_motor))
            {
                _host.DefinirErro("O motor de preenchimento (motor.js) não está no pacote do Jaci.");
                return;
            }
            string roteiro = _host.Roteiro();
            string script = _motor + "\n" + roteiro;
            _host.RegistrarInfo("Injetando o motor na tela de visitas.", "info");
            try
            {
                string resultado = await _core.ExecuteScriptAsync(script);
                string texto = (resultado ?? "").Trim('"');
                if (texto.StartsWith("erro:", StringComparison.OrdinalIgnoreCase))
                {
                    _host.DefinirErro("O motor não iniciou: " + texto.Substring(5));
                }
                else
                {
                    _host.RegistrarInfo("Motor: " + Limpar(texto), "info");
                }
            }
            catch (Exception ex)
            {
                _host.DefinirErro("Falha ao iniciar o preenchimento: " + ex.Message);
            }
        }

        public async void Parar()
        {
            try
            {
                if (_pronta && _core != null)
                {
                    await _core.ExecuteScriptAsync(
                        "(function(){try{if(window.__sisAuto)window.__sisAuto.parar();return 'ok';}catch(e){return 'erro';}})()");
                }
            }
            catch { }
        }

        private void AoReceberMensagem(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string texto = "";
            /* O motor posta um objeto JSON; TryGetWebMessageAsString só
               aceita mensagem de texto. Ler também o JSON evita perder
               todos os eventos (o estado ficava preso em "login"). */
            try { texto = e.TryGetWebMessageAsString(); } catch { }
            if (string.IsNullOrEmpty(texto))
            {
                try { texto = e.WebMessageAsJson; } catch { }
            }
            if (string.IsNullOrEmpty(texto) || texto.IndexOf("jaciLancamento", StringComparison.Ordinal) < 0) return;
            try
            {
                var dados = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(texto);
                if (dados == null) return;
                object origem;
                if (!dados.TryGetValue("source", out origem) || Convert.ToString(origem) != "jaciLancamento") return;
                _host.Receber(dados);
            }
            catch { }
        }

        private void AoFechar(object sender, FormClosingEventArgs e)
        {
            if (_host != null && _host.EmExecucao && !_forcarFechamento)
            {
                var resposta = MessageBox.Show(
                    "O preenchimento está em andamento nesta janela. Fechar agora interrompe o lançamento no próximo limite seguro. Fechar mesmo assim?",
                    "Jaci", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
                if (resposta != DialogResult.Yes)
                {
                    e.Cancel = true;
                    return;
                }
                _host.MarcarParado();
                Parar();
            }
            _cartao = _senha = _desafio = "";
            _instancia = null;
        }

        private static void AbrirFora(string uri)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(uri)) return;
                if (uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                    uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                {
                    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(uri) { UseShellExecute = true });
                }
            }
            catch { }
        }
    }

    /* Ponte usada pela interface do Jaci (host object "jaciLancamento"). */
    [ComVisible(true)]
    [ClassInterface(ClassInterfaceType.AutoDual)]
    public class LancamentoHost
    {
        private readonly CoreWebView2 _main;
        private readonly object _trava = new object();

        private string _plano = "";
        private string _runId = "";
        private string _estado = "idle";
        private bool _execucao;
        private int _diaIdx;
        private int _indice;
        private int _diaTotal;
        private int _total;
        private readonly List<int> _pessoasPorDia = new List<int>();
        private int _ok;
        private int _puladas;
        private int _feitas;
        private readonly List<Dictionary<string, object>> _excecoes = new List<Dictionary<string, object>>();
        private readonly List<Dictionary<string, object>> _falhas = new List<Dictionary<string, object>>();
        private readonly List<string[]> _log = new List<string[]>();
        private readonly HashSet<string> _contadas = new HashSet<string>();
        private string _ultimoErro = "";
        private string _url = "";

        public LancamentoHost(CoreWebView2 main)
        {
            _main = main;
        }

        internal bool EmExecucao { get { lock (_trava) { return _execucao; } } }

        public void AbrirJanela()
        {
            try
            {
                var janela = LancamentoWindow.Garantir(this);
                janela.Abrir();
            }
            catch { }
        }

        public string Start(string planoJson, string cartao, string senha, string desafio)
        {
            if (string.IsNullOrWhiteSpace(planoJson)) return "erro: plano vazio";
            lock (_trava)
            {
                if (_execucao) return "ocupado";
                _plano = planoJson;
                _runId = DateTime.Now.ToString("yyyyMMddHHmmss") + "-" + new Random().Next(1000, 9999);
                _estado = "abrindo";
                _execucao = true;
                _diaIdx = 0;
                _indice = 0;
                _ok = 0;
                _puladas = 0;
                _feitas = 0;
                _excecoes.Clear();
                _falhas.Clear();
                _log.Clear();
                _contadas.Clear();
                _ultimoErro = "";
                _diaTotal = 0;
                _total = 0;
                _pessoasPorDia.Clear();
                JulgarTotal(planoJson);
            }
            Registrar("Sessão de lançamento aberta.", "info");

            try
            {
                var janela = LancamentoWindow.Garantir(this);
                janela.ReiniciarAcesso(cartao, senha, desafio);
                janela.AbrirOculto();
                janela.NavegarParaFichas();
            }
            catch (Exception ex)
            {
                DefinirErro("Não foi possível abrir a janela do SissOnline: " + ex.Message);
            }
            return "iniciado";
        }

        /* Conta dias e pessoas sem depender de JSON pronto: percorre o texto
           do plano pelos campos "dias" e "pessoas". Serve só para mostrar
           "x de y" no painel — o motor é quem decide o que fazer. */
        private void JulgarTotal(string planoJson)
        {
            try
            {
                var dados = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(planoJson);
                object diasObj;
                if (dados == null || !dados.TryGetValue("dias", out diasObj)) return;
                var dias = diasObj as System.Collections.IList;
                if (dias == null) return;
                int totalPessoas = 0;
                foreach (var diaObj in dias)
                {
                    var dia = diaObj as Dictionary<string, object>;
                    object pessoasObj;
                    int qtd = 0;
                    if (dia != null && dia.TryGetValue("pessoas", out pessoasObj))
                    {
                        var pessoas = pessoasObj as System.Collections.IList;
                        if (pessoas != null) qtd = pessoas.Count;
                    }
                    _pessoasPorDia.Add(qtd);
                    totalPessoas += qtd;
                }
                _diaTotal = dias.Count;
                _total = totalPessoas;
            }
            catch { }
        }

        public string State()
        {
            lock (_trava) { return _estado; }
        }

        public string Info()
        {
            lock (_trava)
            {
                var sb = new StringBuilder();
                sb.Append("{\"estado\":\"").Append(LancJson.Esc(_estado)).Append('"');
                sb.Append(",\"execucao\":").Append(_execucao ? "true" : "false");
                sb.Append(",\"diaIdx\":").Append(_diaIdx);
                sb.Append(",\"diaTotal\":").Append(_diaTotal);
                sb.Append(",\"indice\":").Append(_indice);
                sb.Append(",\"total\":").Append(_total);
                sb.Append(",\"pessoasPorDia\":[");
                for (int i = 0; i < _pessoasPorDia.Count; i += 1)
                {
                    if (i > 0) sb.Append(',');
                    sb.Append(_pessoasPorDia[i]);
                }
                sb.Append(']');
                sb.Append(",\"ok\":").Append(_ok);
                sb.Append(",\"puladas\":").Append(_puladas);
                sb.Append(",\"feitas\":").Append(_feitas);
                sb.Append(",\"excecoes\":").Append(JsonLista(_excecoes));
                sb.Append(",\"falhas\":").Append(JsonLista(_falhas));
                sb.Append(",\"ultimoErro\":\"").Append(LancJson.Esc(_ultimoErro)).Append('"');
                sb.Append(",\"url\":\"").Append(LancJson.Esc(_url)).Append('"');
                sb.Append('}');
                return sb.ToString();
            }
        }

        public string Log(int desde)
        {
            lock (_trava)
            {
                if (desde < 0) desde = 0;
                if (desde > _log.Count) desde = _log.Count;
                var sb = new StringBuilder("{\"total\":").Append(_log.Count).Append(",\"linhas\":[");
                for (int i = desde; i < _log.Count; i += 1)
                {
                    if (i > desde) sb.Append(',');
                    string[] linha = _log[i];
                    sb.Append("{\"t\":\"").Append(LancJson.Esc(linha[0])).Append("\",\"tipo\":\"")
                      .Append(LancJson.Esc(linha[1])).Append("\",\"texto\":\"")
                      .Append(LancJson.Esc(linha[2])).Append("\"}");
                }
                sb.Append("]}");
                return sb.ToString();
            }
        }

        public string Stop()
        {
            if (!EmExecucao) return "parado";
            var janela = LancamentoWindow.Garantir(this);
            janela.Parar();
            MarcarParado();
            return "parado";
        }

        public string Resume()
        {
            bool pode;
            lock (_trava) { pode = !string.IsNullOrEmpty(_plano) && !_execucao; }
            if (!pode) return _execucao ? "ocupado" : "sem-plano";
            lock (_trava)
            {
                _estado = "abrindo";
                _execucao = true;
                _ultimoErro = "";
            }
            Registrar("Retomando do ponto onde parou.", "info");
            try
            {
                var janela = LancamentoWindow.Garantir(this);
                janela.AbrirOculto();
                janela.NavegarParaFichas();
            }
            catch (Exception ex)
            {
                DefinirErro("Não foi possível retomar: " + ex.Message);
            }
            return "retomado";
        }

        public string Show()
        {
            try
            {
                var janela = LancamentoWindow.Garantir(this);
                janela.Abrir();
                return "ok";
            }
            catch { return "erro"; }
        }

        public string Close()
        {
            /* Fechar a janela também encerra o estado de execução; senão o
               host fica "ocupado" e o próximo lançamento não inicia. */
            MarcarParado();
            LancamentoWindow.FecharSeAberta();
            return "ok";
        }

        internal void MarcarParado()
        {
            lock (_trava)
            {
                if (!_execucao) return;
                _execucao = false;
                _estado = "parado";
            }
            Registrar("Lançamento interrompido. O que já foi salvo no site permanece.", "aviso");
            AvisarInterface();
        }

        internal void DefinirLogin()
        {
            lock (_trava) { _estado = "login"; }
            AvisarInterface();
        }

        internal void DefinirUrl(string url)
        {
            lock (_trava) { _url = url ?? ""; }
        }

        internal void DefinirErro(string mensagem)
        {
            lock (_trava)
            {
                _execucao = false;
                _estado = "erro";
                _ultimoErro = mensagem ?? "";
            }
            Registrar(mensagem ?? "Erro no lançamento.", "erro");
            AvisarInterface();
        }

        /* Avisos do login e da navegação entram no mesmo log do painel. */
        internal void RegistrarInfo(string texto, string tipo)
        {
            Registrar(texto, tipo);
            AvisarInterface();
        }

        /* Roteiro injetado depois do motor: cria a execução com o cursor
           atual e liga os eventos ao Jaci. */
        internal string Roteiro()
        {
            string plano;
            string runId;
            int dia;
            int indice;
            lock (_trava)
            {
                plano = _plano;
                runId = _runId;
                dia = _diaIdx;
                indice = _indice;
            }
            var sb = new StringBuilder();
            sb.Append("(function(){try{");
            sb.Append("if(window.__jaciRun==='").Append(LancJson.Esc(runId)).Append("')return 'ja';");
            sb.Append("if(window.__sisAutoRodando)return 'rodando';");
            sb.Append("if(!window.SisMotor)return 'sem-motor';");
            sb.Append("var plano=").Append(plano).Append(";");
            sb.Append("var exec=Object.assign({},plano,{runId:'").Append(LancJson.Esc(runId)).Append("',diaIdx:")
              .Append(dia).Append(",indice:").Append(indice).Append(",config:{}});");
            sb.Append("var post=function(m){try{window.chrome.webview.postMessage(m);}catch(e){}};");
            sb.Append("var ao={");
            sb.Append("log:function(t,tipo){post({source:'jaciLancamento',ev:'log',texto:String(t),tipo:tipo||'info'});},");
            sb.Append("progresso:function(i){post(Object.assign({source:'jaciLancamento',ev:'progresso'},i||{}));},");
            sb.Append("dia:function(i){post(Object.assign({source:'jaciLancamento',ev:'dia'},i||{}));},");
            sb.Append("pessoa:function(i){post(Object.assign({source:'jaciLancamento',ev:'pessoa'},i||{}));},");
            sb.Append("fim:function(r){post({source:'jaciLancamento',ev:'fim',estado:r||{}});}");
            sb.Append("};");
            sb.Append("window.__jaciRun='").Append(LancJson.Esc(runId)).Append("';");
            sb.Append("window.__sisAuto=SisMotor.criar(exec.config,ao);");
            sb.Append("window.__sisAuto.rodar(exec);");
            sb.Append("return 'iniciado';");
            sb.Append("}catch(e){return 'erro:'+(e&&e.message);}})()");
            return sb.ToString();
        }

        internal void Receber(Dictionary<string, object> dados)
        {
            string ev = Texto(dados, "ev");
            if (ev == "log")
            {
                Registrar(Texto(dados, "texto"), Texto(dados, "tipo"));
            }
            else if (ev == "progresso")
            {
                lock (_trava)
                {
                    int dia = Inteiro(dados, "diaI", 1);
                    _diaIdx = dia - 1;
                    _diaTotal = Inteiro(dados, "diaTotal", _diaTotal);
                    _indice = Math.Max(0, Inteiro(dados, "i", 1) - 1);
                    int total = Inteiro(dados, "total", 0);
                    if (total > 0 && _total <= 0) _total = total;
                    if (_estado == "login" || _estado == "abrindo") _estado = "rodando";
                }
            }
            else if (ev == "dia")
            {
                lock (_trava)
                {
                    _diaIdx = Math.Max(0, Inteiro(dados, "diaI", 1) - 1);
                    _diaTotal = Inteiro(dados, "diaTotal", _diaTotal);
                    _indice = 0;
                    int total = Inteiro(dados, "total", 0);
                    if (total > 0 && _total <= 0) _total = total;
                    _estado = "rodando";
                }
            }
            else if (ev == "pessoa")
            {
                ReceberPessoa(dados);
            }
            else if (ev == "fim")
            {
                ReceberFim(dados);
            }
            AvisarInterface();
        }

        private void ReceberPessoa(Dictionary<string, object> dados)
        {
            string resultado = Texto(dados, "resultado");
            int dia = Inteiro(dados, "diaIdx", 0);
            int indice = Inteiro(dados, "indice", 0);
            string chave = dia + ":" + indice;
            lock (_trava)
            {
                if (!_contadas.Add(chave)) return;
                if (resultado == "ok") _ok += 1;
                else if (resultado == "pulada") _puladas += 1;
                else if (resultado == "excecao") Adicionar(_excecoes, dados);
                else if (resultado == "falha") Adicionar(_falhas, dados);
                _feitas = _ok + _puladas + _excecoes.Count + _falhas.Count;
                _indice = indice + 1;
                _diaIdx = dia;
                _estado = "rodando";
            }
            string cns = Texto(dados, "cns");
            string det = Texto(dados, "det");
            if (resultado == "ok") Registrar("Ficha salva" + (cns.Length > 0 ? " (CNS " + cns + ")" : "") + ".", "ok");
            else if (resultado == "excecao" || resultado == "falha")
                Registrar("Pessoa não lançada" + (cns.Length > 0 ? " (CNS " + cns + ")" : "") + ": " + det, "aviso");
        }

        private void ReceberFim(Dictionary<string, object> dados)
        {
            bool paradoUsuario = Falso(dados, "paradoPeloUsuario");
            bool paradoErro = Falso(dados, "paradoPorErro");
            bool paradoPagina = Falso(dados, "paradoPorPagina");
            string erro = Texto(dados, "erro");
            lock (_trava)
            {
                _execucao = false;
                if (paradoUsuario) _estado = "parado";
                else if (paradoErro || paradoPagina || erro.Length > 0) { _estado = "erro"; _ultimoErro = erro; }
                else _estado = "concluido";
            }
            if (_estado == "concluido")
                Registrar("Lançamento concluído: " + _ok + " ficha(s) salva(s), " + _puladas + " pulada(s), "
                    + _excecoes.Count + " exceção(ões), " + _falhas.Count + " falha(s).", "ok");
            else if (_estado == "erro")
                Registrar("Lançamento parou: " + (erro.Length > 0 ? erro : "a página não é a esperada") + ".", "erro");
        }

        private static void Adicionar(List<Dictionary<string, object>> lista, Dictionary<string, object> origem)
        {
            if (lista.Count >= 60) return;
            lista.Add(new Dictionary<string, object>
            {
                { "cns", Texto(origem, "cns") },
                { "motivo", Texto(origem, "det") },
                { "data", Texto(origem, "data") }
            });
        }

        private void Registrar(string texto, string tipo)
        {
            if (string.IsNullOrWhiteSpace(texto)) return;
            lock (_trava)
            {
                if (_log.Count >= 500) _log.RemoveAt(0);
                _log.Add(new[] { DateTime.Now.ToString("HH:mm:ss"), tipo ?? "info", texto });
            }
        }

        private void AvisarInterface()
        {
            try
            {
                _main.PostWebMessageAsJson(
                    "{\"source\":\"jaciLancamento\",\"ev\":\"estado\",\"estado\":\"" + LancJson.Esc(_estado) + "\"}");
            }
            catch { }
        }

        private static string JsonLista(List<Dictionary<string, object>> lista)
        {
            var sb = new StringBuilder("[");
            for (int i = 0; i < lista.Count; i += 1)
            {
                if (i > 0) sb.Append(',');
                sb.Append("{\"cns\":\"").Append(LancJson.Esc(Convert.ToString(lista[i]["cns"])))
                  .Append("\",\"motivo\":\"").Append(LancJson.Esc(Convert.ToString(lista[i]["motivo"])))
                  .Append("\",\"data\":\"").Append(LancJson.Esc(Convert.ToString(lista[i]["data"]))).Append("\"}");
            }
            sb.Append(']');
            return sb.ToString();
        }

        private static string Texto(Dictionary<string, object> dados, string chave)
        {
            object valor;
            return dados != null && dados.TryGetValue(chave, out valor) && valor != null ? Convert.ToString(valor) : "";
        }

        private static int Inteiro(Dictionary<string, object> dados, string chave, int padrao)
        {
            int numero;
            return int.TryParse(Texto(dados, chave), out numero) ? numero : padrao;
        }

        private static bool Falso(Dictionary<string, object> dados, string chave)
        {
            object valor;
            if (dados == null || !dados.TryGetValue(chave, out valor) || valor == null) return false;
            if (valor is bool) return (bool)valor;
            string texto = Convert.ToString(valor);
            return texto == "true" || texto == "True" || texto == "1";
        }
    }
}
