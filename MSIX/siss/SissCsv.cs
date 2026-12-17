#nullable enable annotations
using System.Text;
using System.Text.RegularExpressions;

namespace AcompanhamentoConsultas;

/// <summary>Contagens do CSV capturado do AG0005 (só números — nada do conteúdo).</summary>
internal sealed class SissContagens
{
    public int Agendamentos { get; set; }
    public int Profissionais { get; set; }
    public int Pacientes { get; set; }
}

/// <summary>
/// Conversor puro do CSV do relatório AG0005 (SissOnline/PEC) para o texto no
/// formato que o Acompanhamento já importa por colagem — blocos iniciados por
/// "PROFISSIONAL:", data "dd-MM-aaaa HH:mm - Dia", tipo, situação, linhas
/// [CNS:]/[CPF:]/nome, prontuário e [CEL] (porta do conversor da extensão PEC
/// do Avisador CF2A, com três adaptações decididas para este app):
///   1. o nome do profissional é NORMALIZADO (o CSV traz "PROFISSIONAL: N"
///      com ou sem prefixo — um único bloco por profissional);
///   2. a especialidade do grupo ([2], rastreada pelo último valor não-vazio em
///      TODAS as linhas, com o prefixo "ESPECIALIDADE:" já embutido no CSV
///      removido) é emitida na linha seguinte ao PROFISSIONAL, dentro da seção
///      nova do parser da página (detectHeaderField casa "^especialidade\s*:\s*\S");
///   3. tipo de compromisso vazio vira "—" para o parser continuar lendo a
///      situação no bloco certo (o parser da página usa block[2]);
///   4. registro sem situação é descartado (não gera bloco quebrado).
/// Sem dependência de WebView2/WinForms: testável em console.
/// </summary>
internal static class SissCsv
{
    // [4] "dd-MM-aaaa HH:mm - Dia" — linha de data do AG0005.
    private static readonly Regex DataAgenda = new("^\\d{2}-\\d{2}-\\d{4} \\d{2}:\\d{2}", RegexOptions.Compiled);

    // [14] prontuário: 5 a 7 dígitos (o parser da página aceita 3+, aqui é mais fino como na extensão).
    private static readonly Regex Prontuario = new("^\\d{5,7}$", RegexOptions.Compiled);

    // Rótulos que o CSV do AG0005 embute nas células de grupo ([2] especialidade
    // e [3] profissional) e que o relatório REPETE dentro da mesma célula
    // ("ESPECIALIDADE: ESPECIALIDADE: X") — o strip é REPETITIVO: tira uma ou
    // mais ocorrências do rótulo no início da célula.
    private static readonly Regex PrefixoProf = new("^(?:\\s*PROFISSIONALS?\\s*:\\s*)+", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly Regex PrefixoEspec = new("^(?:\\s*ESPECIALIDADES?\\s*:\\s*)+", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    /// <summary>Converte o CSV bruto do AG0005 no texto de importação do Acompanhamento.</summary>
    public static string Converter(string csv)
    {
        List<string> saida = new();
        int pacientes = 0;
        string profAtual = "";
        string especAtual = ""; // último valor não-vazio da célula do grupo ([2])
        foreach (string[] r in ParseCsv(csv ?? ""))
        {
            // Rastreio do grupo em TODAS as linhas (as linhas de seção do CSV
            // trazem os rótulos com prefixo e as de detalhe podem repetir ou
            // vir com [2] vazio — o último não-vazio cobre os dois formatos).
            string espec = PrefixoEspec.Replace(Col(r, 2).Trim(), "").Trim();
            if (espec.Length > 0)
            {
                especAtual = espec;
            }
            string prof = PrefixoProf.Replace(Col(r, 3).Trim(), "").Trim();
            string data = Col(r, 4);
            if (!DataAgenda.IsMatch(data))
            {
                continue;
            }
            string status = Col(r, 6).Trim();
            if (status.Length == 0)
            {
                continue; // registro sem situação: descarta (não desalinha o bloco seguinte)
            }
            if (prof.Length > 0 && prof != profAtual)
            {
                profAtual = prof;
                saida.Add("PROFISSIONAL: " + prof);
                // A linha de especialidade vem DEPOIS do PROFISSIONAL para cair
                // dentro da seção nova (parseReport divide em ^PROFISSIONAL:).
                if (especAtual.Length > 0)
                {
                    saida.Add("ESPECIALIDADE: " + especAtual);
                }
            }
            saida.Add(data);
            string tipo = Col(r, 5).Trim();
            saida.Add(tipo.Length > 0 ? tipo : "—");
            saida.Add(status);
            string pac = Col(r, 12).Trim();
            if (pac.Length > 0)
            {
                foreach (string linha in pac.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
                {
                    string t = linha.Trim();
                    if (t.Length > 0)
                    {
                        saida.Add(t); // [CNS:] / [CPF:] / nome
                    }
                }
                string pront = Col(r, 14).Trim();
                if (Prontuario.IsMatch(pront))
                {
                    saida.Add(pront);
                }
                string cel = Col(r, 16).Trim();
                if (cel.Length > 0)
                {
                    saida.Add(cel);
                }
                pacientes++;
            }
        }
        return string.Join("\n", saida);
    }

    /// <summary>
    /// Contagens SÓ de números lidas direto do CSV (nada do conteúdo sai daqui):
    /// agendamentos = linhas com [4] no formato de data e situação preenchida
    /// (o MESMO filtro do conversor, para a contagem bater com o importado);
    /// profissionais = [3] distintos; pacientes = linhas com [12] preenchido.
    /// </summary>
    public static SissContagens Contagens(string csv)
    {
        int agendamentos = 0;
        int pacientes = 0;
        HashSet<string> pros = new(StringComparer.Ordinal);
        foreach (string[] r in ParseCsv(csv ?? ""))
        {
            string data = Col(r, 4).Trim();
            if (!Regex.IsMatch(data, "^\\d{2}-\\d{2}-\\d{4} \\d{2}:\\d{2}"))
            {
                continue;
            }
            if (Col(r, 6).Trim().Length == 0)
            {
                continue; // registro sem situação é descartado pelo conversor
            }
            agendamentos++;
            string pro = Col(r, 3).Trim();
            if (pro.Length > 0)
            {
                pros.Add(pro);
            }
            string pac = Col(r, 12).Trim();
            if (pac.Length > 0)
            {
                pacientes++;
            }
        }
        return new SissContagens
        {
            Agendamentos = agendamentos,
            Profissionais = pros.Count,
            Pacientes = pacientes
        };
    }

    /// <summary>
    /// Diagnóstico do CSV para o startup.log (crava a estrutura na captura
    /// real): histograma de nº de colunas + amostras de 24-30 caracteres das
    /// células [2]/[3]/[4]/[9] da PRIMEIRA linha de dados (e do cabeçalho).
    /// SAEM APENAS nomes de especialidade/profissional e datas — jamais dados
    /// de pacientes.
    /// </summary>
    public static string Diagnostico(string csv)
    {
        List<string[]> linhas = ParseCsv(csv ?? "");
        string[]? primeira = null;
        string[]? primeiroDado = null;
        int comData = 0;
        Dictionary<int, int> porColunas = new();
        foreach (string[] r in linhas)
        {
            porColunas[r.Length] = (porColunas.TryGetValue(r.Length, out int n) ? n : 0) + 1;
            if (r.Length > 4 && DataAgenda.IsMatch(Col(r, 4)))
            {
                comData++;
                if (primeiroDado == null)
                {
                    primeiroDado = r;
                }
            }
            if (primeira == null && r.Length > 0 && r.Any(c => (c ?? "").Trim().Length > 0))
            {
                primeira = r;
            }
        }
        string hist = string.Join(";", porColunas.OrderByDescending(kv => kv.Value).Take(3).Select(kv => kv.Key + "x" + kv.Value));
        if (primeiroDado == null)
        {
            string cab = primeira == null ? "nenhuma"
                : primeira.Length + "col c2=" + Amostra(Col(primeira, 2)) + " c3=" + Amostra(Col(primeira, 3));
            return "sem linha de dados; hist=" + hist + "; cabecalho=" + cab;
        }
        return "dados=" + comData + "; hist=" + hist +
               " d1c2=" + Amostra(Col(primeiroDado, 2)) +
               " d1c3=" + Amostra(Col(primeiroDado, 3)) +
               " d1c4=" + Amostra(Col(primeiroDado, 4)) +
               " d1c9=" + Amostra(Col(primeiroDado, 9));
    }

    private static string Amostra(string s)
    {
        s = (s ?? "").Trim();
        return s.Length <= 30 ? s : s.Substring(0, 30);
    }

    private static string Col(string[] linha, int indice)
    {
        return indice >= 0 && indice < linha.Length ? (linha[indice] ?? "") : "";
    }

    /// <summary>Parser CSV do relatório (aspas duplas duplicadas = aspas literal),
    /// igual ao da extensão PEC: vírgula separa, \r ignorado, \n fecha linha.</summary>
    private static List<string[]> ParseCsv(string s)
    {
        List<string[]> linhas = new();
        List<string> linha = new();
        StringBuilder campo = new();
        bool aspas = false;
        for (int i = 0; i < s.Length; i++)
        {
            char ch = s[i];
            if (aspas)
            {
                if (ch == '"')
                {
                    if (i + 1 < s.Length && s[i + 1] == '"')
                    {
                        campo.Append('"');
                        i++;
                    }
                    else
                    {
                        aspas = false;
                    }
                }
                else
                {
                    campo.Append(ch);
                }
            }
            else if (ch == '"')
            {
                aspas = true;
            }
            else if (ch == ',')
            {
                linha.Add(campo.ToString());
                campo.Clear();
            }
            else if (ch == '\r')
            {
                // ignora (quebra CRLF fecha pela linha seguinte)
            }
            else if (ch == '\n')
            {
                linha.Add(campo.ToString());
                campo.Clear();
                linhas.Add(linha.ToArray());
                linha.Clear();
            }
            else
            {
                campo.Append(ch);
            }
        }
        if (campo.Length > 0 || linha.Count > 0)
        {
            linha.Add(campo.ToString());
            linhas.Add(linha.ToArray());
        }
        return linhas;
    }
}
