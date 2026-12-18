#nullable enable annotations
using Microsoft.Web.WebView2.Core;
using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace AcompanhamentoConsultas;

/* Um único ponto de criação do WebView2 do SISS.

   Todas as janelas ocultas do SISS (keeper, agenda, cadastros e
   atendimentos) usam o MESMO perfil. O WebView2 exige que toda chamada
   CreateAsync para esse perfil use exatamente as mesmas opções: se uma
   janela abre o perfil sem --remote-debugging-port e outra tenta abrir
   com a porta (JACI_SISS_CDP), a segunda falha na inicialização com
   0x8007139F. Por isso as flags são montadas aqui uma única vez. */
internal static class SissWebView2
{
    private const string FlagsBase =
        "--disable-background-timer-throttling " +
        "--disable-backgrounding-occluded-windows " +
        "--disable-renderer-backgrounding";

    private static int _avisoCdp;

    internal static string Flags()
    {
        string flags = FlagsBase;
        string? porta = null;
        try { porta = Environment.GetEnvironmentVariable("JACI_SISS_CDP"); } catch { }
        if (!string.IsNullOrWhiteSpace(porta))
        {
            string limpa = porta.Trim();
            bool valida = limpa.Length > 0 && limpa.Length <= 5;
            if (valida)
            {
                foreach (char c in limpa)
                {
                    if (c < '0' || c > '9') { valida = false; break; }
                }
            }
            if (valida)
            {
                flags += " --remote-debugging-port=" + limpa;
                if (Interlocked.Exchange(ref _avisoCdp, 1) == 0)
                {
                    Program.Step("siss wv2: depuracao remota ativa na porta " + limpa);
                }
            }
        }
        return flags;
    }

    internal static Task<CoreWebView2Environment> CriarAmbienteAsync(string pasta)
    {
        Directory.CreateDirectory(pasta);
        return CoreWebView2Environment.CreateAsync(null, pasta,
            new CoreWebView2EnvironmentOptions(Flags()));
    }

    internal static CoreWebView2Environment CriarAmbiente(string pasta)
    {
        Task<CoreWebView2Environment> criando = CriarAmbienteAsync(pasta);
        Esperar(criando, 30000);
        return Concluir(criando, "O WebView2 não abriu o perfil em 30s.",
            "abrir o perfil do SISS");
    }

    internal static CoreWebView2 Inicializar(SissJanela janela, string pasta)
    {
        CoreWebView2Environment ambiente = CriarAmbiente(pasta);
        Task inicializacao = janela.Controle.EnsureCoreWebView2Async(ambiente);
        Esperar(inicializacao, 30000);
        Concluir(inicializacao, "O WebView2 interno não terminou de inicializar (30s).",
            "inicializar o WebView2 interno do SISS");
        DateTime limiteCore = DateTime.UtcNow.AddSeconds(15);
        while (janela.Core == null && DateTime.UtcNow < limiteCore)
        {
            Application.DoEvents();
            Thread.Sleep(50);
        }
        CoreWebView2? core = janela.Core ?? janela.Controle.CoreWebView2;
        if (core == null)
        {
            throw new Exception("O WebView2 interno não inicializou.");
        }
        return core;
    }

    private static T Concluir<T>(Task<T> tarefa, string mensagemTempo, string etapa)
    {
        if (!tarefa.IsCompleted)
        {
            string tempo = etapa + ": " + mensagemTempo;
            Program.Step("siss wv2: " + tempo);
            throw new Exception(mensagemTempo);
        }
        if (tarefa.IsFaulted)
        {
            throw Falha(etapa, tarefa.Exception);
        }
        if (tarefa.IsCanceled)
        {
            string cancelada = "A etapa de " + etapa + " foi cancelada.";
            Program.Step("siss wv2: " + cancelada);
            throw new Exception(cancelada);
        }
        return tarefa.GetAwaiter().GetResult();
    }

    private static void Concluir(Task tarefa, string mensagemTempo, string etapa)
    {
        if (!tarefa.IsCompleted)
        {
            string tempo = etapa + ": " + mensagemTempo;
            Program.Step("siss wv2: " + tempo);
            throw new Exception(mensagemTempo);
        }
        if (tarefa.IsFaulted)
        {
            throw Falha(etapa, tarefa.Exception);
        }
        if (tarefa.IsCanceled)
        {
            string cancelada = "A etapa de " + etapa + " foi cancelada.";
            Program.Step("siss wv2: " + cancelada);
            throw new Exception(cancelada);
        }
        tarefa.GetAwaiter().GetResult();
    }

    private static Exception Falha(string etapa, AggregateException? erro)
    {
        Exception? causa = erro?.GetBaseException();
        string detalhe = SissLogin.Sanear(causa?.Message ?? "");
        int hr = causa?.HResult ?? 0;
        if (hr != 0)
        {
            detalhe += " (0x" + unchecked((uint)hr).ToString("X8") + ")";
        }
        string mensagem = "Falha ao " + etapa + ": " + detalhe;
        Program.Step("siss wv2: " + mensagem);
        return new Exception(mensagem, causa);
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
