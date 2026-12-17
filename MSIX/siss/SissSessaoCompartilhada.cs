#nullable enable annotations
using Microsoft.Web.WebView2.Core;
using System.Security.Cryptography;
using System.Text;
using System.Windows.Forms;

namespace AcompanhamentoConsultas;

/* Erro que diz ao JavaScript que a sessão WebView2 do SISS caiu/expirou.
   Quem chama deve refazer o login e repetir a leitura em modo sequencial. */
public sealed class SissSessaoInvalidaException : Exception
{
    public SissSessaoInvalidaException(string mensagem) : base("SESSAO_INVALIDA: " + mensagem)
    {
    }
}

/* Uma sessão WebView2 compartilhada entre as leituras do SISS.

   O SISS autentica por cookie de sessão guardado no perfil WebView2. Enquanto
   UMA janela com esse perfil estiver viva, o cookie continua valendo e as
   outras janelas podem abrir relatórios sem um novo login. Fechar a última
   janela descarta o cookie — por isso existe a janela "keeper", mantida
   aberta (fora da tela) durante o lote.

   Regras:
   • um único login por lote, sempre com a mesma conta;
   • nunca dois logins simultâneos da mesma conta;
   • se outra conta for pedida com o lote em andamento, a chamada falha em
     vez de derrubar a sessão da primeira;
   • a janela keeper fecha sozinha depois de um período ocioso. */
internal static class SissSessaoCompartilhada
{
    private const int OciosidadeSegundos = 60;
    private const string Flags =
        "--disable-background-timer-throttling " +
        "--disable-backgrounding-occluded-windows " +
        "--disable-renderer-backgrounding";

    private sealed class Estado
    {
        internal string Chave = "";
        internal string Cartao = "";
        internal string Senha = "";
        internal string Desafio = "";
        internal bool Pronta;
        internal string Falha = "";
        internal int Refs;
        internal DateTime UltimoUso = DateTime.UtcNow;
        internal volatile bool Fechando;
        internal SissJanela? Janela;
    }

    private sealed class Alca : IDisposable
    {
        private Estado? _estado;
        internal Alca(Estado estado) { _estado = estado; }

        public void Dispose()
        {
            Estado? estado = _estado;
            _estado = null;
            if (estado != null)
            {
                SissSessaoCompartilhada.Soltar(estado);
            }
        }
    }

    private static readonly object Trava = new();
    private static Estado? _atual;

    /* Chave de comparação da conta. É um hash: cartão e senha nunca aparecem
       em log, arquivo ou mensagem. */
    internal static string Chave(string cartao, string senha)
    {
        using SHA256 sha = SHA256.Create();
        byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(
            (cartao ?? "") + "\n" + (senha ?? "")));
        StringBuilder sb = new(hash.Length * 2);
        foreach (byte b in hash)
        {
            sb.Append(b.ToString("x2"));
        }
        return sb.ToString();
    }

    internal static bool Ativa(string chave)
    {
        lock (Trava)
        {
            return _atual != null && !_atual.Fechando && _atual.Pronta
                && _atual.Chave == chave;
        }
    }

    internal static bool HaSessao
    {
        get
        {
            lock (Trava)
            {
                return _atual != null && !_atual.Fechando && _atual.Pronta;
            }
        }
    }

    /* Adquire a sessão para uma operação. A primeira chamada faz o login na
       janela keeper; as seguintes apenas esperam ela ficar pronta. */
    internal static IDisposable Adquirir(string cartao, string senha, string desafio)
    {
        string chave = Chave(cartao, senha);
        Estado estado;
        bool iniciar = false;
        lock (Trava)
        {
            if (_atual != null && !_atual.Fechando && _atual.Chave != chave)
            {
                throw new SissSessaoInvalidaException(
                    "Outra conta do SISS está em uso agora. Aguarde a leitura atual terminar.");
            }
            if (_atual == null || _atual.Fechando)
            {
                estado = new Estado
                {
                    Chave = chave,
                    Cartao = cartao ?? "",
                    Senha = senha ?? "",
                    Desafio = desafio ?? ""
                };
                _atual = estado;
                iniciar = true;
            }
            else
            {
                estado = _atual;
            }
            estado.Refs++;
            estado.UltimoUso = DateTime.UtcNow;
        }

        if (iniciar)
        {
            Thread thread = new(delegate () { ManterViva(estado); });
            thread.SetApartmentState(ApartmentState.STA);
            thread.IsBackground = true;
            try
            {
                thread.Start();
            }
            catch (Exception ex)
            {
                lock (Trava)
                {
                    estado.Falha = ex.Message;
                    estado.Fechando = true;
                    estado.Pronta = false;
                    estado.Cartao = "";
                    estado.Senha = "";
                    estado.Desafio = "";
                    estado.Refs = Math.Max(0, estado.Refs - 1);
                    if (ReferenceEquals(_atual, estado)) _atual = null;
                }
                throw new SissSessaoInvalidaException(
                    "Não foi possível abrir a janela do SISS: " + ex.Message);
            }
        }

        DateTime limite = DateTime.UtcNow.AddSeconds(210);
        bool expirou = false;
        while (true)
        {
            lock (Trava)
            {
                if (estado.Falha.Length > 0)
                {
                    estado.Refs = Math.Max(0, estado.Refs - 1);
                    throw new SissSessaoInvalidaException(estado.Falha);
                }
                if (estado.Pronta)
                {
                    break;
                }
                if (estado.Fechando)
                {
                    estado.Refs = Math.Max(0, estado.Refs - 1);
                    throw new SissSessaoInvalidaException(
                        "A janela do SISS fechou antes do login terminar.");
                }
            }
            if (DateTime.UtcNow > limite)
            {
                expirou = true;
                break;
            }
            Thread.Sleep(200);
        }
        if (expirou)
        {
            Invalidar(estado);
            lock (Trava)
            {
                estado.Refs = Math.Max(0, estado.Refs - 1);
                estado.Falha = "O login do SISS não terminou em 3 minutos.";
            }
            throw new SissSessaoInvalidaException(
                "O login do SISS não terminou em 3 minutos.");
        }
        return new Alca(estado);
    }

    private static void Soltar(Estado estado)
    {
        lock (Trava)
        {
            estado.Refs = Math.Max(0, estado.Refs - 1);
            estado.UltimoUso = DateTime.UtcNow;
        }
    }

    /* Leva uma janela recém-criada (mesmo perfil) para a página inicial do
       SISS usando a sessão já autenticada. Não faz login. Se a página cair no
       /login ou mostrar "sessão finalizada"/"acesso violado", a sessão do
       lote morreu e a operação precisa ser refeita. */
    internal static void Anexar(CoreWebView2 core)
    {
        if (core == null)
        {
            throw new SissSessaoInvalidaException("A janela do SISS não está pronta.");
        }
        Estado? estado;
        lock (Trava)
        {
            estado = _atual;
            if (estado == null || estado.Fechando || !estado.Pronta)
            {
                throw new SissSessaoInvalidaException("A sessão compartilhada do SISS não está ativa.");
            }
            estado.UltimoUso = DateTime.UtcNow;
        }

        if (!SissLogin.Navegar(core, SissCapture.UrlStart, 40000))
        {
            Invalidar(estado);
            throw new SissSessaoInvalidaException("A página inicial do SISS não abriu (40s).");
        }

        DateTime limite = DateTime.UtcNow.AddSeconds(25);
        bool paginaOk = false;
        while (DateTime.UtcNow < limite)
        {
            string url = "";
            try { url = core.Source ?? ""; } catch { }
            if (url.IndexOf("/login", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                Invalidar(estado);
                throw new SissSessaoInvalidaException("O SISS voltou para a tela de login.");
            }
            if (url.IndexOf("/unidades", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                if (SissLogin.PrepararInicio(core))
                {
                    paginaOk = true;
                    break;
                }
            }
            string tamanho = "";
            try
            {
                tamanho = SissLogin.Script(core,
                    "String((document.body?document.body.innerText:'').length)", 6000);
            }
            catch { }
            int valor;
            int.TryParse((tamanho ?? "").Trim(), out valor);
            if (valor > 40)
            {
                paginaOk = true;
                break;
            }
            Thread.Sleep(400);
        }
        if (!paginaOk)
        {
            Invalidar(estado);
            throw new SissSessaoInvalidaException(
                "A página inicial do SISS não confirmou a sessão (25s).");
        }

        string corpo = "";
        try
        {
            corpo = SissLogin.Script(core,
                "String((document.body?document.body.innerText:'').slice(0,500))", 6000) ?? "";
        }
        catch { }
        if (corpo.IndexOf("Sessão finalizada", StringComparison.OrdinalIgnoreCase) >= 0 ||
            corpo.IndexOf("Sessao finalizada", StringComparison.OrdinalIgnoreCase) >= 0 ||
            corpo.IndexOf("Acesso violado", StringComparison.OrdinalIgnoreCase) >= 0)
        {
            Invalidar(estado);
            throw new SissSessaoInvalidaException(
                "O SISS encerrou a sessão durante a leitura.");
        }

        lock (Trava)
        {
            estado.UltimoUso = DateTime.UtcNow;
        }
    }

    private static void Invalidar(Estado estado)
    {
        lock (Trava)
        {
            estado.Fechando = true;
            estado.Pronta = false;
            estado.Cartao = "";
            estado.Senha = "";
            estado.Desafio = "";
            if (ReferenceEquals(_atual, estado)) _atual = null;
        }
        FecharJanela(estado);
    }

    /* Se já existe uma sessão ativa da MESMA conta, leva a janela para a
       página inicial sem novo login. Devolve false quando não há sessão (quem
       chamou faz o login normal). */
    internal static bool AnexarSeAtiva(CoreWebView2 core, string cartao, string senha)
    {
        string chave = Chave(cartao, senha);
        lock (Trava)
        {
            if (_atual == null || _atual.Fechando || !_atual.Pronta)
            {
                return false;
            }
            if (_atual.Chave != chave)
            {
                throw new SissSessaoInvalidaException(
                    "Outra conta do SISS está em uso agora. Aguarde a leitura atual terminar.");
            }
        }
        Anexar(core);
        return true;
    }

    /* Encerra a sessão (usado quando o app vai fechar ou o acesso é apagado).
       A próxima leitura faz login de novo. */
    internal static void Encerrar()
    {
        Estado? estado;
        lock (Trava)
        {
            estado = _atual;
            if (estado == null) return;
            estado.Fechando = true;
            estado.Pronta = false;
            estado.Cartao = "";
            estado.Senha = "";
            estado.Desafio = "";
            _atual = null;
        }
        FecharJanela(estado);
    }

    private static void FecharJanela(Estado estado)
    {
        try
        {
            SissJanela? janela = estado.Janela;
            if (janela != null)
            {
                janela.BeginInvoke(new MethodInvoker(delegate ()
                {
                    try { janela.Close(); } catch { }
                }));
            }
        }
        catch { }
    }

    private static void ManterViva(Estado estado)
    {
        SissJanela? janela = null;
        try
        {
            janela = new SissJanela();
            estado.Janela = janela;
            SissJanela form = janela;
            form.Load += delegate
            {
                try
                {
                    Preparar(form, estado);

                    lock (Trava)
                    {
                        if (estado.Fechando)
                        {
                            try { form.Close(); } catch { }
                            return;
                        }
                    }

                    /* Timer na própria thread da janela: fecha sozinha quando
                       o lote termina e ninguém mais precisa da sessão. */
                    System.Windows.Forms.Timer ocioso = new();
                    ocioso.Interval = 10000;
                    ocioso.Tick += delegate (object? remetente, EventArgs args)
                    {
                        bool fechar = false;
                        lock (Trava)
                        {
                            if (estado.Refs <= 0 &&
                                (DateTime.UtcNow - estado.UltimoUso).TotalSeconds >= OciosidadeSegundos)
                            {
                                estado.Fechando = true;
                                estado.Pronta = false;
                                if (ReferenceEquals(_atual, estado)) _atual = null;
                                fechar = true;
                            }
                        }
                        if (fechar)
                        {
                            try
                            {
                                System.Windows.Forms.Timer t = (System.Windows.Forms.Timer)remetente!;
                                t.Stop();
                                t.Dispose();
                            }
                            catch { }
                            try { form.Close(); } catch { }
                        }
                    };
                    ocioso.Start();
                }
                catch (Exception ex)
                {
                    lock (Trava)
                    {
                        estado.Falha = SissLogin.Sanear(ex.Message);
                        estado.Fechando = true;
                        estado.Pronta = false;
                        estado.Cartao = "";
                        estado.Senha = "";
                        estado.Desafio = "";
                        if (ReferenceEquals(_atual, estado)) _atual = null;
                    }
                    try { form.BeginInvoke(new MethodInvoker(delegate () { form.Close(); })); }
                    catch { try { form.Close(); } catch { } }
                }
            };
            Application.Run(janela);
        }
        catch (Exception ex)
        {
            lock (Trava)
            {
                estado.Falha = SissLogin.Sanear(ex.Message);
            }
        }
        finally
        {
            lock (Trava)
            {
                estado.Fechando = true;
                estado.Pronta = false;
                estado.Cartao = "";
                estado.Senha = "";
                estado.Desafio = "";
                if (ReferenceEquals(_atual, estado)) _atual = null;
            }
            try { janela?.Dispose(); } catch { }
        }
    }

    private static void Preparar(SissJanela janela, Estado estado)
    {
        string cartao;
        string senha;
        string desafio;
        lock (Trava)
        {
            if (estado.Fechando)
            {
                throw new SissSessaoInvalidaException(
                    "A janela do SISS fechou antes do login terminar.");
            }
            cartao = estado.Cartao;
            senha = estado.Senha;
            desafio = estado.Desafio;
        }
        string pasta = SissLogin.PastaUsuario();
        Directory.CreateDirectory(pasta);

        Task<CoreWebView2Environment> criando =
            CoreWebView2Environment.CreateAsync(null, pasta,
                new CoreWebView2EnvironmentOptions(Flags));
        Esperar(criando, 30000);
        if (!criando.IsCompleted)
        {
            throw new Exception("O WebView2 não abriu o perfil em 30s.");
        }

        Task inicializacao = janela.Controle.EnsureCoreWebView2Async(
            criando.GetAwaiter().GetResult());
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
        janela.Core = core;

        core.NavigationStarting += delegate (object? s, CoreWebView2NavigationStartingEventArgs ev)
        {
            string destino = ev.Uri ?? "";
            if (destino.StartsWith("https://pec.jundiai.sp.gov.br", StringComparison.OrdinalIgnoreCase) ||
                destino.StartsWith("about:", StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            ev.Cancel = true;
        };

        string mapa = SissCapture.MontarMapaDesafio(desafio) ?? "{}";
        JaciCadastroBridge.Entrar(core, cartao, senha, mapa);

        lock (Trava)
        {
            /* Não guarda credenciais depois do login. */
            estado.Cartao = "";
            estado.Senha = "";
            estado.Desafio = "";
            if (estado.Fechando)
            {
                estado.Pronta = false;
                throw new SissSessaoInvalidaException(
                    "A janela do SISS fechou durante o login.");
            }
            estado.Pronta = true;
            estado.UltimoUso = DateTime.UtcNow;
        }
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
}
