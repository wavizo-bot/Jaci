using System;
using System.IO;
using System.Text;

/* Uso:
     JaciSissHarness.exe <cartao> <senha> <desafio> <dd/mm/aaaa> <dd/mm/aaaa> [saida.json]
   Valida a MESMA captura de agenda que o Jaci instalado executa.

     JaciSissHarness.exe atendimentos <cartao> <senha> <desafio> <dd/mm/aaaa> <dd/mm/aaaa> <codigos> [unidade] [saida.json]
   Valida os relatórios do PEC (PC0005, PC0004, AT0019...) e grava cada CSV
   ao lado do JSON. Não grava credenciais. */
internal static class HarnessProgram
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length >= 2 && args[0] == "atendimentos")
        {
            return Atendimentos(args);
        }
        if (args.Length < 5)
        {
            Console.Error.WriteLine("Uso: JaciSissHarness <cartao> <senha> <desafio> <dd/mm/aaaa> <dd/mm/aaaa> [saida.json]");
            Console.Error.WriteLine("     JaciSissHarness atendimentos <cartao> <senha> <desafio> <dd/mm/aaaa> <dd/mm/aaaa> <codigos> [unidade] [saida.json]");
            return 2;
        }

        string saida = args.Length >= 6
            ? args[5]
            : Path.Combine(Path.GetTempPath(), "jaci-siss-teste-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".json");

        Console.WriteLine("Iniciando a captura no SissOnline (pode levar até 2 minutos)…");
        string texto;
        string info = AcompanhamentoConsultas.JaciSissBridge.CaptureParts(
            args[0], args[1], args[2], args[3], args[4], out texto,
            etapa => Console.WriteLine("  · " + etapa));
        string json = info.StartsWith("{\"ok\":true", StringComparison.Ordinal)
            ? info.Substring(0, info.Length - 1) + ",\"texto\":\"" + texto.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "\\r").Replace("\n", "\\n") + "\"}"
            : info;

        File.WriteAllText(saida, json, new UTF8Encoding(false));
        bool ok = json.StartsWith("{\"ok\":true", StringComparison.Ordinal);
        Console.WriteLine((ok ? "OK" : "FALHOU") + " — resposta gravada em " + saida);
        Console.WriteLine(json.Length > 600 ? json.Substring(0, 600) + "…" : json);
        return ok ? 0 : 1;
    }

    private static int Atendimentos(string[] args)
    {
        if (args.Length < 8)
        {
            Console.Error.WriteLine("Uso: JaciSissHarness atendimentos <cartao> <senha> <desafio> <dd/mm/aaaa> <dd/mm/aaaa> <codigos> [unidade] [saida.json]");
            return 2;
        }
        string cartao = args[1];
        string senha = args[2];
        string desafio = args[3];
        string de = args[4];
        string ate = args[5];
        string codigos = args[6];
        string unidade = args.Length >= 8 ? args[7] : "";
        string saida = args.Length >= 9
            ? args[8]
            : Path.Combine(Path.GetTempPath(), "jaci-siss-atendimentos-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".json");

        Console.WriteLine("Lendo " + codigos + " no SissOnline de " + de + " a " + ate +
            (string.IsNullOrWhiteSpace(unidade) ? " (sem unidade)" : " em " + unidade) + "…");
        AcompanhamentoConsultas.JaciRelatorioResultado resultado;
        string info = AcompanhamentoConsultas.JaciAtendimentosBridge.Capture(
            cartao, senha, desafio, de, ate, codigos, unidade, out resultado);

        bool ok = info.StartsWith("{\"ok\":true", StringComparison.Ordinal);
        File.WriteAllText(saida, info, new UTF8Encoding(false));
        if (resultado != null)
        {
            foreach (AcompanhamentoConsultas.JaciRelatorioArquivo arquivo in resultado.Arquivos)
            {
                string destino = saida + "." + arquivo.Codigo + ".csv";
                File.WriteAllText(destino, arquivo.Texto ?? "", new UTF8Encoding(false));
                Console.WriteLine("  " + arquivo.Codigo + ": " + (arquivo.Texto ?? "").Length +
                    " car, " + arquivo.Linhas + " linhas, erro=" + (arquivo.Erro ?? "") + " -> " + destino);
            }
        }
        Console.WriteLine((ok ? "OK" : "FALHOU") + " — resposta gravada em " + saida);
        Console.WriteLine(info.Length > 1200 ? info.Substring(0, 1200) + "…" : info);
        return ok ? 0 : 1;
    }
}
