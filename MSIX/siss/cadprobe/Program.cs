using System;
using System.IO;
using System.Text;

namespace AcompanhamentoConsultas
{
    internal static class CadProbe
    {
        [STAThread]
        private static int Main(string[] args)
        {
            if (args.Length < 3)
            {
                Console.Error.WriteLine("uso: JaciCadProbe <cartao> <senha> <desafio> [pasta] [alvo]");
                Console.Error.WriteLine("     alvo: todos | cadastro | duplicidades");
                return 2;
            }

            string pasta = args.Length > 3
                ? args[3]
                : Path.Combine(Environment.GetFolderPath(
                    Environment.SpecialFolder.LocalApplicationData),
                    "Temp", "opencode", "cadastros");
            string alvo = args.Length > 4 ? args[4] : "todos";
            Directory.CreateDirectory(pasta);

            DateTime inicio = DateTime.UtcNow;
            JaciCadastroResultado resultado;
            string info = JaciCadastroBridge.Capture(args[0], args[1], args[2], alvo, out resultado);
            Console.WriteLine(info);

            if (!resultado.Ok)
            {
                Console.Error.WriteLine("ERRO: " + resultado.Erro);
                return 1;
            }

            foreach (JaciCadastroArquivo arquivo in resultado.Arquivos)
            {
                string caminho = Path.Combine(pasta, arquivo.Chave + ".csv");
                File.WriteAllText(caminho, arquivo.Texto, new UTF8Encoding(true));
                Console.WriteLine(arquivo.Chave + ": " + arquivo.Linhas + " linhas, "
                    + arquivo.Texto.Length + " car, " + arquivo.Relatorio
                    + " -> " + caminho);
            }
            foreach (string faltando in resultado.Faltando)
            {
                Console.WriteLine("FALTANDO: " + faltando);
            }
            Console.WriteLine("tempo: " + (int)(DateTime.UtcNow - inicio).TotalSeconds + "s");
            return 0;
        }
    }
}
