using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace AcompanhamentoConsultas
{
    /* O capturador foi escrito para .NET 8, onde string.StartsWith(char) existe.
       No .NET Framework 4.8 só existe a versão com string; estes dois atalhos
       mantêm a MESMA fonte compilando sem alterar o código original. */
    internal static class StringCompatExtensions
    {
        public static bool StartsWith(this string value, char ch)
        {
            return value != null && value.Length > 0 && value[0] == ch;
        }

        public static bool EndsWith(this string value, char ch)
        {
            return value != null && value.Length > 0 && value[value.Length - 1] == ch;
        }
    }

    /* O capturador do Acompanhamento de Consultas grava diagnóstico em
       Program.DiagDir / Program.Step. Esta é a única parte que o Jaci
       precisa fornecer: uma pasta gravável e um log curto. */
    internal static class Program
    {
        public static string DiagDir
        {
            get
            {
                string dir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "wavizo", "Jaci", "siss");
                Directory.CreateDirectory(dir);
                return dir;
            }
        }

        public static string StepLog => Path.Combine(DiagDir, "captura.log");

        public static void Step(string message)
        {
            try
            {
                File.AppendAllText(StepLog,
                    "[" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "] " + message + Environment.NewLine);
            }
            catch { /* log nunca pode travar a captura */ }
        }
    }

    /// <summary>
    /// Fachada usada pelo Jaci.exe (host WebView2). Chama o capturador real de
    /// AcompanhamentoConsultas.SissCapture — mesma tela oculta, mesmo login por
    /// cartão/senha/desafio, mesmos filtros e mesma exportação do PEC.
    /// Devolve JSON com o texto convertido (blocos PROFISSIONAL:) e contagens.
    /// </summary>
    public static class JaciSissBridge
    {
        public static string Capture(string cartao, string senha, string desafio,
            string dataInicial, string dataFinal)
        {
            string texto;
            string info = CaptureParts(cartao, senha, desafio, dataInicial, dataFinal, out texto, null);
            if (!info.StartsWith("{\"ok\":true", StringComparison.Ordinal))
            {
                return info;
            }
            return info.Substring(0, info.Length - 1)
                + ",\"texto\":\"" + Json(texto) + "\"}";
        }

        /* Pasta de sessão do SissOnline já usada pela captura. A janela de
           lançamento de visitas abre com ela, então aproveita o login e a
           unidade que a captura já fez neste computador. */
        public static string PastaSessaoSiss()
        {
            try { return SissLogin.PastaUsuario(); }
            catch { return ""; }
        }

        /* Cria o ambiente do perfil compartilhado do SISS com as MESMAS
           opções usadas pelas capturas (inclusive a porta de depuração quando
           JACI_SISS_CDP estiver definida). Divergir as opções no mesmo perfil
           faz o WebView2 falhar com 0x8007139F. */
        public static Task<CoreWebView2Environment> CriarAmbienteSissAsync(string pasta)
        {
            return SissWebView2.CriarAmbienteAsync(pasta);
        }

        /* Fecha a janela keeper da sessão compartilhada. A próxima leitura
           faz login de novo. */
        public static string EncerrarSessaoSiss()
        {
            try
            {
                SissSessaoCompartilhada.Encerrar();
                return "ok";
            }
            catch (Exception ex)
            {
                return Erro(ex.Message);
            }
        }

        /* Entra no SissOnline na MESMA sessão WebView2 informada, usando o
           cartão/senha/desafio que o Jaci guarda neste computador, e escolhe
           a unidade quando o site pede. É o mesmo login da captura de agenda.
           Nunca registra cartão, senha nem desafio. */
        public static string EntrarSessao(CoreWebView2 core, string cartao, string senha, string desafio)
        {
            try
            {
                if (core == null) return Erro("A janela do SissOnline ainda não está pronta.");
                string mapa = SissCapture.MontarMapaDesafio(desafio);
                if (mapa == null)
                {
                    return Erro("O desafio do cartão não está completo (16 células).");
                }
                if (SissSessaoCompartilhada.AnexarSeAtiva(core, cartao, senha))
                {
                    return "ok";
                }
                JaciCadastroBridge.Entrar(core, cartao, senha, mapa);
                try { Thread.Sleep(1400); } catch { }
                bool unidade = SissCapture.AbrirUnidadeEPaginaInicial(core, null);
                if (!unidade)
                {
                    /* Sem unidade a sessão fica vazia e a tela de visitas não
                       abre: a janela mostra o aviso certo. */
                    SissCapture.NavegarSessao(core, SissCapture.UrlStart);
                    return "sem-unidade";
                }
                return "ok";
            }
            catch (Exception ex)
            {
                return Erro(ex.Message);
            }
        }

        /* Escolhe a primeira unidade da página /unidades (quando o login foi
           feito à mão na janela) e deixa a sessão na página inicial. */
        public static string EscolherUnidade(CoreWebView2 core)
        {
            try
            {
                if (core == null) return Erro("A janela do SissOnline ainda não está pronta.");
                return SissCapture.AbrirUnidadeEPaginaInicial(core, null) ? "ok" : Erro("A lista de unidades não abriu.");
            }
            catch (Exception ex)
            {
                return Erro(ex.Message);
            }
        }

        /* Abre a ficha de visita pelo menu da página inicial (nunca pela URL
           direta: o SISS trata como acesso violado e finaliza a sessão). */
        public static bool AbrirFichasVisita(CoreWebView2 core)
        {
            try { return SissCapture.AbrirFichasVisita(core, null); }
            catch { return false; }
        }

        public static bool AbrirFichasVisita(CoreWebView2 core, Action<string> aviso)
        {
            try { return SissCapture.AbrirFichasVisita(core, aviso); }
            catch { return false; }
        }

        /// <summary>
        /// Igual a Capture, mas devolve o texto separado (o host entrega em
        /// partes para a interface, sem estourar o tamanho de uma mensagem).
        /// </summary>
        public static string CaptureParts(string cartao, string senha, string desafio,
            string dataInicial, string dataFinal, out string texto,
            Action<string> progresso = null)
        {
            texto = "";
            if (string.IsNullOrWhiteSpace(cartao) || string.IsNullOrWhiteSpace(senha))
            {
                return Erro("Informe usuário e senha do SissOnline.");
            }
            if (string.IsNullOrWhiteSpace(desafio))
            {
                return Erro("Informe o desafio do cartão (16 caracteres).");
            }

            var pedido = new SissPedido
            {
                Id = 1,
                Cartao = cartao,
                Senha = senha,
                DesafioTexto = desafio,
                DataInicial = dataInicial,
                DataFinal = dataFinal
            };
            pedido.Progresso = progresso;

            SissResultado resultado = null;
            using (var concluido = new ManualResetEventSlim(false))
            {
                pedido.Responder = r =>
                {
                    resultado = r;
                    try { concluido.Set(); } catch { }
                };

                try
                {
                    SissCapture.Disparar(pedido);
                }
                catch (Exception ex)
                {
                    return Erro("Falha ao iniciar a captura: " + ex.Message);
                }

                if (!concluido.Wait(TimeSpan.FromMinutes(6)))
                {
                    return Erro("A captura do SissOnline não terminou em 6 minutos.");
                }
            }

            if (resultado == null)
            {
                return Erro("A captura terminou sem resposta.");
            }
            if (!resultado.Ok)
            {
                return Erro(string.IsNullOrWhiteSpace(resultado.Erro)
                    ? "O SissOnline recusou a captura."
                    : resultado.Erro);
            }

            texto = resultado.Texto ?? "";
            var sb = new StringBuilder();
            sb.Append("{\"ok\":true");
            sb.Append(",\"agendamentos\":").Append(resultado.Agendamentos);
            sb.Append(",\"profissionais\":").Append(resultado.Profissionais);
            sb.Append(",\"pacientes\":").Append(resultado.Pacientes);
            sb.Append(",\"chars\":").Append(texto.Length);
            sb.Append(",\"aviso\":\"").Append(Json(resultado.Aviso)).Append('"');
            sb.Append(",\"usuario\":\"").Append(Json(resultado.Usuario)).Append('"');
            sb.Append('}');
            return sb.ToString();
        }

        private static string Erro(string mensagem)
        {
            return "{\"ok\":false,\"erro\":\"" + Json(mensagem) + "\"}";
        }

        private static string Json(string value)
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
