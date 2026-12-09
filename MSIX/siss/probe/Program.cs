using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

/* Uso:
     JaciSissProbe.exe <pasta-do-perfil> <url> <saida.txt>
   Abre a URL no mesmo perfil WebView2 do Jaci e grava o texto da página.
   Serve para conferir, com sessão viva, quais relatórios o PEC oferece. */
internal static class ProbeProgram
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length < 3)
        {
            Console.Error.WriteLine("Uso: JaciSissProbe <perfil> <url> <saida>");
            return 2;
        }
        string perfil = args[0];
        string url = args[1];
        string saida = args[2];

        Directory.CreateDirectory(perfil);
        /* CreateAsync completa pela bomba de mensagens desta thread STA:
           esperar com .Result/.Wait() aqui trava. */
        Task<CoreWebView2Environment> criando = CoreWebView2Environment
            .CreateAsync(null, perfil, null);
        Esperar(criando, 30000);
        if (!criando.IsCompleted)
        {
            Console.Error.WriteLine("O WebView2 não abriu o perfil em 30s.");
            return 3;
        }
        CoreWebView2Environment ambiente = criando.GetAwaiter().GetResult();

        using (var form = new Form())
        {
            form.Text = "Jaci - sonda de relatórios";
            form.Width = 1200;
            form.Height = 800;
            form.StartPosition = FormStartPosition.CenterScreen;
            var web = new WebView2 { Dock = DockStyle.Fill };
            form.Controls.Add(web);
            form.Show();

            Task inicial = web.EnsureCoreWebView2Async(ambiente);
            Esperar(inicial, 30000);
            if (!inicial.IsCompleted)
            {
                Console.Error.WriteLine("WebView2 não inicializou.");
                return 3;
            }

            web.CoreWebView2.Navigate(url);
            string texto = "";
            DateTime limite = DateTime.UtcNow.AddSeconds(75);
            while (DateTime.UtcNow < limite)
            {
                Application.DoEvents();
                Thread.Sleep(700);
                try
                {
                    string atual = Executar(web, "(document.body&&document.body.innerText)||''");
                    texto = Decodificar(atual);
                    if (texto.IndexOf("AG0005", StringComparison.Ordinal) >= 0) break;
                    if (web.CoreWebView2.Source.IndexOf("/login", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        Thread.Sleep(2500);
                        Application.DoEvents();
                        break;
                    }
                }
                catch { /* página navegando */ }
            }

            var sb = new StringBuilder();
            sb.AppendLine("URL: " + web.CoreWebView2.Source);
            sb.AppendLine("TAMANHO: " + texto.Length);
            sb.AppendLine("----------------------------------------");
            sb.AppendLine(texto);
            File.WriteAllText(saida, sb.ToString(), new UTF8Encoding(false));
            Console.WriteLine("Gravado em " + saida + " (" + texto.Length + "car)");
            return 0;
        }
    }

    /* ExecuteScriptAsync também completa pela bomba desta thread. */
    private static string Executar(WebView2 web, string script)
    {
        Task<string> tarefa = web.CoreWebView2.ExecuteScriptAsync(script);
        Esperar(tarefa, 10000);
        return tarefa.IsCompleted ? tarefa.GetAwaiter().GetResult() : "";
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

    /* ExecuteScriptAsync devolve JSON; o texto vem entre aspas com escapes. */
    private static string Decodificar(string json)
    {
        if (string.IsNullOrEmpty(json) || json == "null") return "";
        string corpo = json.Trim();
        if (corpo.Length >= 2 && corpo[0] == '"' && corpo[corpo.Length - 1] == '"')
        {
            corpo = corpo.Substring(1, corpo.Length - 2);
        }
        var sb = new StringBuilder(corpo.Length);
        for (int i = 0; i < corpo.Length; i++)
        {
            char ch = corpo[i];
            if (ch != '\\' || i + 1 >= corpo.Length)
            {
                sb.Append(ch);
                continue;
            }
            char prox = corpo[++i];
            switch (prox)
            {
                case 'n': sb.Append('\n'); break;
                case 'r': sb.Append('\r'); break;
                case 't': sb.Append('\t'); break;
                case '"': sb.Append('"'); break;
                case '\\': sb.Append('\\'); break;
                case '/': sb.Append('/'); break;
                case 'u':
                    if (i + 4 < corpo.Length &&
                        int.TryParse(corpo.Substring(i + 1, 4),
                            System.Globalization.NumberStyles.HexNumber,
                            System.Globalization.CultureInfo.InvariantCulture, out int codigo))
                    {
                        sb.Append((char)codigo);
                        i += 4;
                    }
                    break;
                default: sb.Append(prox); break;
            }
        }
        return sb.ToString();
    }
}
