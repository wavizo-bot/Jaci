using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Jaci
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }

    /* Tela de abertura: cobre a espera do WebView2 e da base local com a
       marca, uma barra de progresso e a fase atual. Fecha quando a pÃ¡gina
       avisa que a primeira tela ficou pronta. */
    internal sealed class SplashForm : Form
    {
        private readonly System.Windows.Forms.Timer _animacao;
        private readonly SplashProgress _barra;
        private readonly Label _fase;
        private readonly System.Windows.Forms.Timer _fechar;
        private readonly PictureBox _marca;
        private Image _fundo;
        private Image _telaAtual;
        private int _progresso;
        private bool _concluindo;
        private bool _faseManual;

        public SplashForm()
        {
            Text = "Jaci";
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            ShowInTaskbar = false;
            TopMost = true;
            BackColor = System.Drawing.Color.FromArgb(0xF6, 0xF1, 0xE6);
            ClientSize = new System.Drawing.Size(620, 392);

            try
            {
                string imagem = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Assets", "SplashScreen.png");
                if (File.Exists(imagem))
                {
                    _fundo = System.Drawing.Image.FromFile(imagem);
                    /* A imagem fixa traz uma lua de exemplo. A abertura
                       reaproveita a Ãºltima lua que a prÃ³pria pÃ¡gina desenhou
                       (guardada no computador) e, assim que a pÃ¡gina manda a
                       lua de hoje, troca pela atual. Na primeira abertura
                       ainda nÃ£o hÃ¡ cache e a lua chega logo em seguida. */
                    _telaAtual = SemLuaDaAbertura(_fundo);
                    Image luaSalva = LuaDaAberturaSalva();
                    if (luaSalva != null)
                    {
                        Image comLua = ComporComLua(_fundo, luaSalva);
                        try { luaSalva.Dispose(); } catch { }
                        if (comLua != null)
                        {
                            try { _telaAtual.Dispose(); } catch { }
                            _telaAtual = comLua;
                        }
                    }
                    _marca = new PictureBox();
                    _marca.Image = _telaAtual;
                    _marca.SizeMode = PictureBoxSizeMode.Zoom;
                    _marca.SetBounds(0, 0, 620, 300);
                    Controls.Add(_marca);
                }
            }
            catch { /* sem imagem: fica o fundo da marca */ }

            Label titulo = new Label();
            titulo.Text = "Preparando o seu dia";
            titulo.ForeColor = System.Drawing.Color.FromArgb(0x1E, 0x3A, 0x2F);
            titulo.Font = new System.Drawing.Font("Segoe UI", 10.5F, System.Drawing.FontStyle.Bold);
            titulo.SetBounds(32, 310, 556, 24);
            Controls.Add(titulo);

            _fase = new Label();
            _fase.Text = "Abrindo o Jaciâ€¦";
            _fase.ForeColor = System.Drawing.Color.FromArgb(0x5B, 0x6B, 0x60);
            _fase.Font = new System.Drawing.Font("Segoe UI", 8.5F);
            _fase.SetBounds(32, 334, 556, 20);
            Controls.Add(_fase);

            _barra = new SplashProgress();
            _barra.SetBounds(32, 364, 556, 7);
            Controls.Add(_barra);

            _animacao = new System.Windows.Forms.Timer();
            _animacao.Interval = 120;
            _animacao.Tick += (s, e) =>
            {
                if (_concluindo) return;
                _progresso = Math.Min(92, _progresso + Math.Max(1, (92 - _progresso) / 14));
                _barra.Value = _progresso;
                if (!_faseManual) _fase.Text = _progresso < 32 ? "Abrindo o Jaciâ€¦" : _progresso < 68 ? "Preparando os dadosâ€¦" : "Quase prontoâ€¦";
            };
            _animacao.Start();

            _fechar = new System.Windows.Forms.Timer();
            _fechar.Interval = 240;
            _fechar.Tick += (s, e) =>
            {
                _fechar.Stop();
                try { Close(); } catch { }
            };

            FormClosing += (s, e) =>
            {
                try { _animacao.Stop(); } catch { }
                try { _fechar.Stop(); } catch { }
            };
        }

        public void Fase(string texto, int progresso)
        {
            if (_concluindo) return;
            try
            {
                if (!string.IsNullOrWhiteSpace(texto))
                {
                    _fase.Text = texto;
                    _faseManual = true;
                }
                if (progresso > 0)
                {
                    _progresso = Math.Max(_progresso, Math.Min(96, progresso));
                    _barra.Value = _progresso;
                }
            }
            catch { }
        }

        /* A abertura mostra a MESMA lua escolhida em AparÃªncia (a da marca
           lateral), nÃ£o um desenho fixo. A pÃ¡gina desenha o SVG, rasteriza e
           manda em base64; aqui ele substitui a lua da imagem de abertura,
           preservando o nome e a assinatura. */
        public void MostrarLua(string dataUrl)
        {
            try
            {
                if (string.IsNullOrEmpty(dataUrl) || _marca == null || _fundo == null) return;
                int virgula = dataUrl.IndexOf(',');
                string base64 = virgula >= 0 ? dataUrl.Substring(virgula + 1) : dataUrl;
                byte[] bytes = Convert.FromBase64String(base64);
                Image lua;
                using (System.IO.MemoryStream memoria = new System.IO.MemoryStream(bytes))
                using (Image temporaria = Image.FromStream(memoria))
                {
                    lua = new Bitmap(temporaria);
                }
                /* Guarda a lua recebida para a prÃ³xima abertura jÃ¡ comeÃ§ar
                   completa, sem o vazio no lugar da lua. */
                try
                {
                    string cache = CaminhoLuaDaAbertura();
                    Directory.CreateDirectory(Path.GetDirectoryName(cache));
                    File.WriteAllBytes(cache, bytes);
                }
                catch { /* sem permissÃ£o para guardar: segue a lua desta sessÃ£o */ }
                Image tela = ComporComLua(_fundo, lua);
                if (tela == null) { lua.Dispose(); return; }
                Image anterior = _telaAtual;
                _telaAtual = tela;
                _marca.Image = tela;
                _marca.Refresh();
                lua.Dispose();
                if (anterior != null && !ReferenceEquals(anterior, _fundo))
                {
                    try { anterior.Dispose(); } catch { }
                }
            }
            catch { /* sem lua dinÃ¢mica: fica apenas a marca com o nome */ }
        }

        /* Monta a tela da abertura com a lua escolhida no mesmo lugar da
           marca original, sem recorte de cantos arredondados. */
        private static Image ComporComLua(Image fundo, Image lua)
        {
            try
            {
                Bitmap tela = new Bitmap(620, 300);
                using (Graphics g = Graphics.FromImage(tela))
                {
                    g.Clear(Color.FromArgb(0x17, 0x4A, 0x3A));
                    /* O texto "Jaci" e a assinatura ficam Ã  direita; copiar
                       essa faixa mantÃ©m a abertura igual Ã  marca. */
                    g.DrawImage(fundo, new Rectangle(280, 0, 340, 300),
                        new Rectangle(280, 0, 340, 300), GraphicsUnit.Pixel);
                    g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
                    Rectangle areaLua = new Rectangle(74, 0, 200, 200);
                    g.DrawImage(lua, areaLua);
                }
                return tela;
            }
            catch { return null; }
        }

        private static string CaminhoLuaDaAbertura()
        {
            return Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "wavizo", "Jaci", "abertura-lua.png");
        }

        private static Image LuaDaAberturaSalva()
        {
            try
            {
                string caminho = CaminhoLuaDaAbertura();
                if (!File.Exists(caminho)) return null;
                using (System.IO.MemoryStream memoria = new System.IO.MemoryStream(File.ReadAllBytes(caminho)))
                using (Image imagem = Image.FromStream(memoria))
                {
                    return new Bitmap(imagem);
                }
            }
            catch { return null; }
        }

        /* Base da abertura sem a lua de exemplo: fundo liso Ã  esquerda e a
           faixa com "Jaci" e a assinatura Ã  direita. */
        private static Image SemLuaDaAbertura(Image fundo)
        {
            Bitmap tela = new Bitmap(620, 300);
            using (Graphics g = Graphics.FromImage(tela))
            {
                g.Clear(Color.FromArgb(0x17, 0x4A, 0x3A));
                g.DrawImage(fundo, new Rectangle(280, 0, 340, 300),
                    new Rectangle(280, 0, 340, 300), GraphicsUnit.Pixel);
            }
            return tela;
        }

        public void Concluir()
        {
            if (_concluindo) return;
            _concluindo = true;
            try { _animacao.Stop(); } catch { }
            _progresso = 100;
            _barra.Value = 100;
            _fase.Text = "Pronto.";
            _fechar.Start();
        }
    }

    /* Barra fina desenhada Ã  mÃ£o: o ProgressBar do Windows tem relevo e
       nÃ£o combina com a tela da marca. */
    internal sealed class SplashProgress : Panel
    {
        private int _valor;
        public int Value
        {
            get { return _valor; }
            set
            {
                _valor = Math.Max(0, Math.Min(100, value));
                Invalidate();
            }
        }

        public SplashProgress()
        {
            DoubleBuffered = true;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            System.Drawing.Graphics g = e.Graphics;
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            System.Drawing.Rectangle fundo = new System.Drawing.Rectangle(0, 0, Width - 1, Height - 1);
            using (System.Drawing.Drawing2D.GraphicsPath caminho = Arredondado(fundo, Height / 2))
            using (System.Drawing.SolidBrush pincel = new System.Drawing.SolidBrush(System.Drawing.Color.FromArgb(0xDC, 0xE5, 0xDA)))
            {
                g.FillPath(pincel, caminho);
            }
            int largura = (int)Math.Round((Width - 1) * (_valor / 100.0));
            if (largura > 0)
            {
                System.Drawing.Rectangle cheio = new System.Drawing.Rectangle(0, 0, Math.Max(Height, largura), Height - 1);
                using (System.Drawing.Drawing2D.GraphicsPath caminho = Arredondado(cheio, Height / 2))
                using (System.Drawing.SolidBrush pincel = new System.Drawing.SolidBrush(System.Drawing.Color.FromArgb(0x2F, 0x6B, 0x4F)))
                {
                    g.FillPath(pincel, caminho);
                }
            }
        }

        private static System.Drawing.Drawing2D.GraphicsPath Arredondado(System.Drawing.Rectangle area, int raio)
        {
            System.Drawing.Drawing2D.GraphicsPath caminho = new System.Drawing.Drawing2D.GraphicsPath();
            int diametro = raio * 2;
            if (diametro <= 0 || area.Width <= diametro || area.Height <= diametro)
            {
                caminho.AddRectangle(area);
                return caminho;
            }
            caminho.AddArc(area.X, area.Y, diametro, diametro, 180, 90);
            caminho.AddArc(area.Right - diametro, area.Y, diametro, diametro, 270, 90);
            caminho.AddArc(area.Right - diametro, area.Bottom - diametro, diametro, diametro, 0, 90);
            caminho.AddArc(area.X, area.Bottom - diametro, diametro, diametro, 90, 90);
            caminho.CloseFigure();
            return caminho;
        }
    }

    public class MainForm : Form
    {
        private readonly WebView2 _web = new WebView2();
        private readonly AppHost _host = new AppHost();
        private JaciSissHost _siss;
        private LancamentoHost _lanc;
        private GoogleSessionsHost _google;
        private SplashForm _splash;
        private System.Windows.Forms.Timer _splashFallback;
        private System.Windows.Forms.Timer _focusTimer;
        internal static MainForm Current;

        /* Barra de titulo do Windows 11: cantos arredondados e cores da marca.
           Sem o manifesto de compatibilidade (app.manifest) o Windows desenha
           a barra no estilo antigo; estes atributos completam o acabamento. */
        private const int DwmUseImmersiveDarkMode = 20;
        private const int DwmWindowCornerPreference = 33;
        private const int DwmBorderColor = 34;
        private const int DwmCaptionColor = 35;
        private const int DwmTextColor = 36;
        private const int DwmRound = 2;
        private System.Drawing.Icon _brandIcon;

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);
        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
        [DllImport("user32.dll")]
        private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")]
        private static extern bool BringWindowToTop(IntPtr hWnd);
        [DllImport("user32.dll")]
        private static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);
        [DllImport("user32.dll")]
        private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool DestroyIcon(IntPtr handle);

        /* Converte "#RRGGBB" para COLORREF (0x00BBGGRR). */
        private static int ParseColor(string hex, int fallback)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(hex)) return fallback;
                hex = hex.Trim().TrimStart('#');
                if (hex.Length == 3)
                    hex = new string(new[] { hex[0], hex[0], hex[1], hex[1], hex[2], hex[2] });
                if (hex.Length != 6) return fallback;
                int r, g, b;
                if (!int.TryParse(hex.Substring(0, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out r)) return fallback;
                if (!int.TryParse(hex.Substring(2, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out g)) return fallback;
                if (!int.TryParse(hex.Substring(4, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out b)) return fallback;
                return (b << 16) | (g << 8) | r;
            }
            catch { return fallback; }
        }

        public MainForm()
        {
            Current = this;
            Text = "Jaci";
            Width = 1280;
            Height = 860;
            MinimumSize = new System.Drawing.Size(1000, 700);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = System.Drawing.Color.FromArgb(0xF6, 0xF1, 0xE6);
            _web.Dock = DockStyle.Fill;
            Controls.Add(_web);
            Load += InitAsync;
            KeyPreview = true;
            KeyDown += OnKeyDown;
            try { Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            try
            {
                _splash = new SplashForm();
                _splash.Show();
            }
            catch { _splash = null; }

            /* Se a pÃ¡gina nÃ£o avisar (erro de script, WebView2 antigo), a
               abertura nÃ£o pode ficar presa na frente do programa. */
            _splashFallback = new System.Windows.Forms.Timer();
            _splashFallback.Interval = 30000;
            _splashFallback.Tick += (ss, ee) =>
            {
                _splashFallback.Stop();
                HideSplash();
            };
            _splashFallback.Start();

            /* A tela de abertura ainda Ã© a janela topmost por alguns
               milÃ©simos depois de "Concluir". SÃ³ depois que ela fecha Ã© que
               o Jaci pode assumir a frente de verdade. */
            _focusTimer = new System.Windows.Forms.Timer();
            _focusTimer.Interval = 450;
            _focusTimer.Tick += (ss, ee) =>
            {
                _focusTimer.Stop();
                TrazerParaFrente();
            };
        }

        internal void HideSplash()
        {
            try { if (_splashFallback != null) _splashFallback.Stop(); } catch { }
            try { if (_splash != null && !_splash.IsDisposed) _splash.Concluir(); } catch { }
            try { if (_focusTimer != null) { _focusTimer.Stop(); _focusTimer.Start(); } } catch { }
        }

        /* O Windows recusa roubo de foco de um processo em segundo plano.
           Restaurar, prender a entrada do thread da janela ativa e trazer o
           Jaci para cima Ã© o mesmo caminho que funcionou no teste manual. */
        private void TrazerParaFrente()
        {
            try
            {
                if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
                TopMost = true;
                ShowWindow(Handle, 9);
                IntPtr frente = GetForegroundWindow();
                uint threadFrente = 0;
                GetWindowThreadProcessId(frente, out threadFrente);
                uint threadAtual = GetCurrentThreadId();
                AttachThreadInput(threadAtual, threadFrente, true);
                BringWindowToTop(Handle);
                /* Um ALT sintÃ©tico faz o Windows aceitar a troca de foco
                   vinda de um processo que estava em segundo plano. */
                keybd_event(0x12, 0, 0, UIntPtr.Zero);
                SetForegroundWindow(Handle);
                keybd_event(0x12, 0, 0x0002, UIntPtr.Zero);
                AttachThreadInput(threadAtual, threadFrente, false);
                SwitchToThisWindow(Handle, true);
                Activate();
                TopMost = false;
            }
            catch
            {
                try { Activate(); } catch { }
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            ApplyWindowChrome(false);
        }

        /* Chamado pela interface quando o tema claro/escuro muda, para que a
           barra de titulo acompanhe o aplicativo. As cores vem do CSS da
           paleta escolhida; sem elas, usa o creme/verde original. */
        internal void ApplyWindowChrome(bool dark)
        {
            ApplyWindowChrome(dark, "", "", "");
        }

        internal void ApplyWindowChrome(bool dark, string captionHex, string textHex, string borderHex)
        {
            try
            {
                int darkMode = dark ? 1 : 0;
                DwmSetWindowAttribute(Handle, DwmUseImmersiveDarkMode, ref darkMode, sizeof(int));

                int round = DwmRound;
                DwmSetWindowAttribute(Handle, DwmWindowCornerPreference, ref round, sizeof(int));

                /* COLORREF = 0x00BBGGRR */
                int caption = ParseColor(captionHex, dark ? 0x00161A13 : 0x00E6F1F6);
                int text = ParseColor(textHex, dark ? 0x00DFECF1 : 0x00252A20);
                int border = ParseColor(borderHex, dark ? 0x003A4233 : 0x00C5D5DE);
                DwmSetWindowAttribute(Handle, DwmCaptionColor, ref caption, sizeof(int));
                DwmSetWindowAttribute(Handle, DwmTextColor, ref text, sizeof(int));
                DwmSetWindowAttribute(Handle, DwmBorderColor, ref border, sizeof(int));
            }
            catch
            {
                /* Windows 10 sem os atributos novos: mantem a barra padrao. */
            }
        }

        /* Troca o icone do Windows (barra de titulo e barra de tarefas) em
           tempo de execucao. O PNG de 256 px e a melhor resolucao disponivel;
           o Windows reduz para os tamanhos da barra. */
        internal void ApplyBrandIcon(byte[] png)
        {
            if (png == null || png.Length == 0) return;
            try
            {
                using (MemoryStream stream = new MemoryStream(png))
                using (System.Drawing.Bitmap bitmap = new System.Drawing.Bitmap(stream))
                {
                    IntPtr handle = bitmap.GetHicon();
                    try
                    {
                        using (System.Drawing.Icon temp = System.Drawing.Icon.FromHandle(handle))
                        {
                            System.Drawing.Icon clone = (System.Drawing.Icon)temp.Clone();
                            if (_brandIcon != null) _brandIcon.Dispose();
                            _brandIcon = clone;
                            Icon = clone;
                        }
                    }
                    finally { DestroyIcon(handle); }
                }
            }
            catch { /* mantem o icone anterior */ }
        }

        /* Gera o PDF da folha de impressão e abre no leitor padrão do Windows.
           O ShowPrintUI do WebView2 trava a página enquanto o preview está
           aberto e, em algumas máquinas, não chega a aparecer. O PDF é gerado
           pelo próprio WebView2 respeitando o @media print (só a folha pronta)
           e o usuário imprime ou salva pelo leitor, que já tem essa opção. */
        public void PrintSheet(string titulo)
        {
            try
            {
                if (_web.CoreWebView2 == null)
                {
                    LogPrint("PrintSheet: CoreWebView2 nulo");
                    return;
                }
                string dir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "wavizo", "Jaci", "impressao");
                Directory.CreateDirectory(dir);
                string nome = (titulo ?? "jaci").ToLowerInvariant()
                    .Normalize(NormalizationForm.FormD);
                StringBuilder limpo = new StringBuilder();
                foreach (char c in nome)
                {
                    if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark)
                        continue;
                    limpo.Append(c < 128 && char.IsLetterOrDigit(c) ? c : '-');
                }
                string arquivo = Path.Combine(
                    dir,
                    limpo.ToString().Trim('-') + "-" +
                    DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".pdf");
                CoreWebView2PrintSettings ajustes = _web.CoreWebView2.Environment.CreatePrintSettings();
                ajustes.ShouldPrintBackgrounds = true;
                ajustes.ShouldPrintHeaderAndFooter = false;
                ajustes.MarginTop = 0.4;
                ajustes.MarginBottom = 0.4;
                ajustes.MarginLeft = 0.4;
                ajustes.MarginRight = 0.4;
                LogPrint("PrintSheet: gerando " + arquivo);
                _web.CoreWebView2.PrintToPdfAsync(arquivo, ajustes).ContinueWith(t =>
                {
                    bool ok = false;
                    try { ok = t.Result; } catch (Exception ex) { LogPrint("PrintSheet: erro " + ex.GetType().Name + " " + ex.Message); }
                    LogPrint("PrintSheet: " + (ok ? "ok" : "falhou") + " " + arquivo);
                    if (!ok || !File.Exists(arquivo)) return;
                    try
                    {
                        Process.Start(new ProcessStartInfo(arquivo) { UseShellExecute = true });
                    }
                    catch (Exception ex)
                    {
                        LogPrint("PrintSheet: abrir " + ex.Message);
                    }
                });
            }
            catch (Exception ex)
            {
                LogPrint("PrintSheet: erro " + ex.GetType().Name + " " + ex.Message);
            }
        }

        internal static void LogPrint(string text)
        {
            try
            {
                string dir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "wavizo", "Jaci");
                Directory.CreateDirectory(dir);
                File.AppendAllText(
                    Path.Combine(dir, "print.log"),
                    DateTime.Now.ToString("HH:mm:ss.fff") + " " + text + Environment.NewLine);
            }
            catch { }
        }

        private void OnKeyDown(object sender, KeyEventArgs e)
        {
            // F11 alterna tela cheia; Ctrl+P abre a impressÃ£o do PDF interno.
            if (e.KeyCode == Keys.F11)
            {
                WindowState = WindowState == FormWindowState.Maximized
                    ? FormWindowState.Normal
                    : FormWindowState.Maximized;
                e.Handled = true;
            }
            else if (e.Control && e.KeyCode == Keys.P)
            {
                try { _web.CoreWebView2.ExecuteScriptAsync("window.jaciPrintCurrent ? window.jaciPrintCurrent() : null"); } catch { }
                e.Handled = true;
            }
            // Navegação por teclado: espelha os atalhos da página quando o
            // WebView2 repassa a tecla para a janela. O JS também escuta.
            else if (e.Alt && e.KeyCode == Keys.Left)
            {
                try { _web.CoreWebView2.ExecuteScriptAsync("window.jaciGoBack ? window.jaciGoBack() : null"); } catch { }
                e.Handled = true;
            }
            else if (e.Alt && e.KeyCode == Keys.Right)
            {
                try { _web.CoreWebView2.ExecuteScriptAsync("window.jaciGoForward ? window.jaciGoForward() : null"); } catch { }
                e.Handled = true;
            }
            else if (e.KeyCode == Keys.F1)
            {
                try { _web.CoreWebView2.ExecuteScriptAsync("window.jaciOpenHelp ? window.jaciOpenHelp() : null"); } catch { }
                e.Handled = true;
            }
        }

        private async void InitAsync(object s, EventArgs e)
        {
            try
            {
                string baseDir = AppDomain.CurrentDomain.BaseDirectory;
                string wwwFolder = Path.Combine(baseDir, "www");
                if (!Directory.Exists(wwwFolder)) wwwFolder = baseDir;

                string userData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "wavizo", "Jaci", "WebView2");
                Directory.CreateDirectory(userData);

                /* DiagnÃ³stico opcional: com JACI_CDP_PORT definido, o WebView2 abre
                   uma porta de depuraÃ§Ã£o local (127.0.0.1) para inspecionar a
                   pÃ¡gina instalada. Sem a variÃ¡vel, nada muda. */
                string cdpPort = Environment.GetEnvironmentVariable("JACI_CDP_PORT");
                CoreWebView2EnvironmentOptions options = null;
                if (!string.IsNullOrWhiteSpace(cdpPort))
                {
                    options = new CoreWebView2EnvironmentOptions(
                        "--remote-debugging-port=" + cdpPort.Trim());
                }
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, userData, options);
                await _web.EnsureCoreWebView2Async(env);

                // A base local do SISS fica em %LOCALAPPDATA% e Ã© lida pela
                // interface via host object, antes da primeira tela.
                /* O menu de contexto padrao do WebView2 trazia Compartilhar,
                   Salvar como HTML, Imprimir e Voltar/Atualizar, que nao
                   fazem sentido no Jaci (e o Imprimir padrao saia em branco).
                   A impressao do app usa as folhas proprias e o host. */
                _web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                _web.CoreWebView2.Settings.IsZoomControlEnabled = true;
                _web.CoreWebView2.Settings.AreDevToolsEnabled = false;
                _web.CoreWebView2.Settings.AreHostObjectsAllowed = true;
                _web.CoreWebView2.Settings.IsStatusBarEnabled = false;
                try { _web.CoreWebView2.Settings.AreBrowserAcceleratorKeysEnabled = false; } catch { }
                _web.CoreWebView2.PermissionRequested += DenyPermissions;

                // Links do WhatsApp e de outros sites abrem no navegador do Windows.
                _web.CoreWebView2.NewWindowRequested += (ss, ee) =>
                {
                    ee.Handled = true;
                    OpenExternal(ee.Uri);
                };
                _web.CoreWebView2.NavigationStarting += (ss, ee) =>
                {
                    if (!ee.Uri.StartsWith("https://app.jaci.local", StringComparison.OrdinalIgnoreCase))
                    {
                        ee.Cancel = true;
                        OpenExternal(ee.Uri);
                    }
                };

                _web.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    "app.jaci.local", wwwFolder, CoreWebView2HostResourceAccessKind.Allow);
                _web.CoreWebView2.AddHostObjectToScript("jaciHost", _host);
                _siss = new JaciSissHost(_web.CoreWebView2);
                _web.CoreWebView2.AddHostObjectToScript("jaciSiss", _siss);
                _lanc = new LancamentoHost(_web.CoreWebView2);
                _web.CoreWebView2.AddHostObjectToScript("jaciLancamento", _lanc);
                /* Contas do Google por parte do Jaci. Os segredos dos clientes
                   ficam no google-clients.json ao lado do executavel, gerado no
                   build e fora do Git; os tokens ficam com DPAPI. */
                _google = new GoogleSessionsHost();
                _web.CoreWebView2.AddHostObjectToScript("jaciGoogle", _google);
                /* A pÃ¡gina avisa quando a primeira tela estÃ¡ pronta; a tela de
                   abertura sÃ³ sai depois disso (ou pelo tempo limite). */
                _web.CoreWebView2.WebMessageReceived += (ss, ee) =>
                {
                    try
                    {
                        string mensagem = ee.TryGetWebMessageAsString();
                        if (string.Equals(mensagem, "jaci-ready", StringComparison.OrdinalIgnoreCase))
                        {
                            HideSplash();
                            return;
                        }
                        /* Fases reais da inicializaÃ§Ã£o: "jaci-phase|45|Lendo os
                           atendimentos do SISSâ€¦" mantÃ©m a barra honesta em vez
                           de sÃ³ animar no escuro. */
                        if (mensagem != null && mensagem.StartsWith("jaci-phase|", StringComparison.OrdinalIgnoreCase))
                        {
                            string[] partes = mensagem.Split(new[] { '|' }, 3);
                            int progresso = 0;
                            if (partes.Length > 1) int.TryParse(partes[1], out progresso);
                            string fase = partes.Length > 2 ? partes[2] : "";
                            if (_splash != null && !_splash.IsDisposed) _splash.Fase(fase, progresso);
                            return;
                        }
                        /* Lua escolhida em AparÃªncia, rasterizada pela pÃ¡gina. */
                        if (mensagem != null && mensagem.StartsWith("jaci-moon|", StringComparison.OrdinalIgnoreCase))
                        {
                            if (_splash != null && !_splash.IsDisposed)
                            {
                                _splash.MostrarLua(mensagem.Substring("jaci-moon|".Length));
                            }
                        }
                    }
                    catch { /* mensagem que nÃ£o Ã© texto: ignora */ }
                };
                // Motor do WhatsApp (absorvido do Avisador CF2A): sobe em
                // segundo plano, loopback + token por execucao.
                GatewayWa.Iniciar();
                FormClosing += (ss, ee) =>
                {
                    try { LancamentoWindow.FecharSeAberta(); } catch { }
                    try { if (_siss != null) _siss.EncerrarSessaoSiss(); } catch { }
                    try { GatewayWa.Parar(); } catch { }
                    try { if (_splash != null && !_splash.IsDisposed) _splash.Close(); } catch { }
                };
                _web.Source = new Uri("https://app.jaci.local/index.html");
            }
            catch (Exception ex)
            {
                HideSplash();
                try
                {
                    string fallback = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "www", "index.html");
                    _web.Source = new Uri(fallback);
                }
                catch { }
                MessageBox.Show("Falha ao iniciar o WebView2:\n" + ex.Message +
                    "\n\nVerifique se o Microsoft Edge WebView2 Runtime estÃ¡ instalado.",
                    "Jaci", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static void OpenExternal(string uri)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(uri)) return;
                if (uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                    uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                    uri.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase))
                {
                    Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
                }
            }
            catch { }
        }

        private static void DenyPermissions(object sender, CoreWebView2PermissionRequestedEventArgs e)
        {
            try { e.State = CoreWebView2PermissionState.Deny; e.Handled = true; } catch { }
        }
    }
    /* Motor do WhatsApp: absorve o gateway-wa.exe do Avisador CF2A.
       Sobe em 127.0.0.1 com porta livre e token aleatorio por execucao,
       anuncia {"listening":PORT} no stdout e mantem as sessoes em sqlite
       dentro de %LOCALAPPDATA%\wavizo\Jaci\wa-session. A interface fala
       HTTP com ele; o token so vive na memoria do host e da pagina. */
    internal static class GatewayWa
    {
        private const string ExeName = "gateway-wa.exe";

        private static readonly object acesso = new object();
        private static Process processo;
        private static string tokenAtual;
        private static volatile bool iniciando;
        private static int porta;
        private static string ultimoErro;

        public static bool Instalado
        {
            get { return File.Exists(ExePath()); }
        }

        private static string ExePath()
        {
            return Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ExeName);
        }

        private static string PastaDados()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "wavizo", "Jaci", "wa-session");
            Directory.CreateDirectory(dir);
            return dir;
        }

        public static void Iniciar()
        {
            lock (acesso)
            {
                if (porta > 0 || iniciando) return;
                if (!Instalado)
                {
                    ultimoErro = "O motor do WhatsApp nao esta incluido nesta instalacao.";
                    return;
                }
                iniciando = true;
                ultimoErro = null;
            }

            ThreadPool.QueueUserWorkItem(delegate
            {
                try { Rodar(); }
                finally
                {
                    lock (acesso) { iniciando = false; }
                }
            });
        }

        private static void Rodar()
        {
            string exe = ExePath();
            string tokenNovo = GerarTokenHex(24);
            string pastaDados;
            try { pastaDados = PastaDados(); }
            catch (Exception ex)
            {
                lock (acesso) { ultimoErro = "Pasta de dados do motor: " + ex.Message; }
                return;
            }

            ProcessStartInfo start = new ProcessStartInfo();
            start.FileName = exe;
            start.Arguments = "--port 0 --token " + tokenNovo + " --data \"" + pastaDados + "\" --device-name \"Jaci\"";
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            start.RedirectStandardOutput = true;
            start.RedirectStandardError = true;
            start.StandardOutputEncoding = Encoding.UTF8;
            start.StandardErrorEncoding = Encoding.UTF8;
            start.WorkingDirectory = pastaDados;

            Process p;
            try { p = Process.Start(start); }
            catch (Exception ex)
            {
                lock (acesso) { ultimoErro = "Falha ao abrir o motor: " + ex.Message; }
                return;
            }

            lock (acesso) { processo = p; }

            p.Exited += delegate
            {
                lock (acesso)
                {
                    if (porta == 0) ultimoErro = "O motor encerrou antes de ficar pronto.";
                }
            };
            p.EnableRaisingEvents = true;

            ThreadPool.QueueUserWorkItem(delegate { Drenar(p, tokenNovo, true); });
            ThreadPool.QueueUserWorkItem(delegate { Drenar(p, null, false); });
        }

        private static void Drenar(Process p, string tokenDrenado, bool saidaPadrao)
        {
            try
            {
                StreamReader leitor = saidaPadrao ? p.StandardOutput : p.StandardError;
                string linha;
                while ((linha = leitor.ReadLine()) != null)
                {
                    if (!saidaPadrao)
                    {
                        string recorte = linha.Length > 300 ? linha.Substring(0, 300) : linha;
                        lock (acesso) { ultimoErro = recorte.Trim(); }
                        continue;
                    }
                    Match m = Regex.Match(linha, "\"listening\":(?<porta>[0-9]+)");
                    if (m.Success)
                    {
                        int nova;
                        if (int.TryParse(m.Groups["porta"].Value, out nova) && nova > 0)
                        {
                            lock (acesso)
                            {
                                porta = nova;
                                tokenAtual = tokenDrenado;
                                ultimoErro = null;
                            }
                        }
                    }
                }
            }
            catch { }
        }

        private static string GerarTokenHex(int tamanhoBytes)
        {
            byte[] bytes = new byte[tamanhoBytes];
            using (var rng = new System.Security.Cryptography.RNGCryptoServiceProvider())
            {
                rng.GetBytes(bytes);
            }
            StringBuilder sb = new StringBuilder(tamanhoBytes * 2);
            foreach (byte b in bytes) sb.Append(b.ToString("x2"));
            return sb.ToString();
        }

        public static void Parar()
        {
            Process p;
            lock (acesso)
            {
                p = processo;
                processo = null;
                porta = 0;
                tokenAtual = null;
                iniciando = false;
            }
            if (p == null) return;
            try { if (!p.HasExited) p.Kill(); } catch { }
            try { p.Dispose(); } catch { }
        }

        public static string InfoJson()
        {
            int portaAtual;
            string token;
            bool subindo;
            string erro;
            lock (acesso)
            {
                portaAtual = porta;
                token = tokenAtual;
                subindo = iniciando;
                erro = ultimoErro;
            }
            bool pronto = portaAtual > 0 && !string.IsNullOrEmpty(token);
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true");
            sb.Append(",\"installed\":").Append(Instalado ? "true" : "false");
            sb.Append(",\"ready\":").Append(pronto ? "true" : "false");
            sb.Append(",\"starting\":").Append(subindo ? "true" : "false");
            sb.Append(",\"port\":").Append(portaAtual);
            sb.Append(",\"token\":\"").Append(JsonEscape(token ?? "")).Append('"');
            sb.Append(",\"error\":\"").Append(JsonEscape(erro ?? "")).Append('"');
            sb.Append('}');
            return sb.ToString();
        }

        private static string JsonEscape(string texto)
        {
            if (string.IsNullOrEmpty(texto)) return "";
            StringBuilder sb = new StringBuilder(texto.Length + 8);
            foreach (char c in texto)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < ' ') sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else sb.Append(c);
                        break;
                }
            }
            return sb.ToString();
        }
    }
    // Ponte pequena com a interface: versÃ£o instalada e base local do SISS.
    [ComVisible(true)]
    [ClassInterface(ClassInterfaceType.AutoDual)]
    public class AppHost
    {
        public static string BaseFilePath()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "wavizo", "Jaci", "base");
            Directory.CreateDirectory(dir);
            return Path.Combine(dir, "siss-base.json");
        }

        /* window.print() depende do WebView2 e nem sempre abre a impressÃ£o.
           A interface prepara a folha e pede ao host para abrir o diÃ¡logo
           nativo de impressÃ£o na thread da janela. */
        public string PrintNow(string titulo)
        {
            try
            {
                MainForm form = MainForm.Current;
                MainForm.LogPrint("PrintNow: form " + (form == null ? "nulo" : (form.IsDisposed ? "disposed" : "ok")));
                if (form == null || form.IsDisposed) return "sem-janela";
                form.BeginInvoke(new Action(delegate { form.PrintSheet(titulo); }));
                return "enviado";
            }
            catch (Exception ex)
            {
                MainForm.LogPrint("PrintNow: erro " + ex.GetType().Name + " " + ex.Message);
                return "erro " + ex.Message;
            }
        }

        public void Trace(string texto)
        {
            MainForm.LogPrint("JS " + texto);
        }

        /* Abre o WhatsApp instalado pelo protocolo whatsapp:, sem passar pelo
           navegador. Se o protocolo não estiver registrado, cai no wa.me. */
        public string OpenWhatsApp(string phone, string text)
        {
            try
            {
                string numero = (phone ?? string.Empty).Trim();
                if (numero.Length == 0) return "sem-telefone";
                string codificado = Uri.EscapeDataString(text ?? string.Empty);
                try
                {
                    Process.Start(new ProcessStartInfo(
                        "whatsapp://send?phone=" + numero + "&text=" + codificado)
                    { UseShellExecute = true });
                    return "ok";
                }
                catch (Exception)
                {
                    Process.Start(new ProcessStartInfo(
                        "https://wa.me/" + numero + "?text=" + codificado)
                    { UseShellExecute = true });
                    return "ok-navegador";
                }
            }
            catch (Exception ex)
            {
                return "erro " + ex.Message;
            }
        }

        public string GetSissBase()
        {
            try
            {
                string file = BaseFilePath();
                return File.Exists(file) ? File.ReadAllText(file) : "";
            }
            catch { return ""; }
        }

        public string SaveSissBase(string json)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(json) || !json.TrimStart().StartsWith("{")) return "invalido";
                string file = BaseFilePath();
                string temp = file + ".tmp";
                File.WriteAllText(temp, json, new System.Text.UTF8Encoding(false));
                if (File.Exists(file)) File.Delete(file);
                File.Move(temp, file);
                return "ok";
            }
            catch (Exception ex) { return "erro: " + ex.Message; }
        }

        /* "Apagar tudo" na interface também precisa remover a base que o
           host guarda FORA do perfil do WebView2. Sem isso, o arquivo
           siss-base.json voltava na primeira tela depois de reiniciar — o
           mesmo motivo pelo qual a base sobrevive a desinstalar e instalar
           de novo (a pasta %LOCALAPPDATA% não é da embalagem MSIX). */
        public string ClearSissBase()
        {
            try
            {
                string file = BaseFilePath();
                string dir = Path.GetDirectoryName(file);
                if (Directory.Exists(dir))
                {
                    foreach (string caminho in Directory.GetFiles(dir, "siss-base.json*"))
                    {
                        try { File.Delete(caminho); } catch { }
                    }
                }
                return "ok";
            }
            catch (Exception ex) { return "erro: " + ex.Message; }
        }

        /* Motor do WhatsApp: a pagina descobre porta e token por aqui e
           dispara a subida na primeira consulta. */
        public string WhatsAppInfo()
        {
            try { GatewayWa.Iniciar(); } catch { }
            return GatewayWa.InfoJson();
        }

        /* Foto do endereco: le a imagem que esta na area de transferencia do
           Windows. O botao "Colar" da ficha do endereco usa esta ponte, porque
           a leitura de clipboard do WebView2 depende de permissao e nem sempre
           abre. Devolve PNG em base64, ou vazio quando nao ha imagem. */
        public string ReadClipboardImage()
        {
            try
            {
                MainForm form = MainForm.Current;
                if (form != null && form.InvokeRequired)
                    return (string)form.Invoke(new Func<string>(ReadClipboardImageCore));
                return ReadClipboardImageCore();
            }
            catch { return ""; }
        }

        private static string ReadClipboardImageCore()
        {
            try
            {
                if (!Clipboard.ContainsImage()) return "";
                using (System.Drawing.Image image = Clipboard.GetImage())
                {
                    if (image == null) return "";
                    using (MemoryStream stream = new MemoryStream())
                    {
                        image.Save(stream, System.Drawing.Imaging.ImageFormat.Png);
                        return Convert.ToBase64String(stream.ToArray());
                    }
                }
            }
            catch { return ""; }
        }

        public string GetAppVersion()
        {
            try
            {
                string manifest = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "AppxManifest.xml");
                if (!File.Exists(manifest)) return "";
                string text = File.ReadAllText(manifest);
                Match match = Regex.Match(text, "\\bVersion=\"([0-9.]+)\"");
                if (!match.Success) return "";
                return match.Groups[1].Value;
            }
            catch { return ""; }
        }

        /* Deixa a barra de titulo do Windows no tema do aplicativo. As cores
           vem do CSS (paleta atual), em "#RRGGBB". */
        public string SetWindowTheme(string theme, string caption, string text, string border)
        {
            try
            {
                bool dark = string.Equals(theme, "dark", StringComparison.OrdinalIgnoreCase);
                MainForm form = MainForm.Current;
                if (form == null || !form.IsHandleCreated) return "sem-janela";
                if (form.InvokeRequired)
                    form.BeginInvoke(new Action(delegate { form.ApplyWindowChrome(dark, caption, text, border); }));
                else
                    form.ApplyWindowChrome(dark, caption, text, border);
                return dark ? "escuro" : "claro";
            }
            catch { return "erro"; }
        }

        /* Escolhe o simbolo da marca no Windows: "j" ou "lua". O desenho chega
           rasterizado em PNG, em varios tamanhos ("16:base64;32:base64..."). */
        public string SetWindowIcon(string kind, string frames)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(frames)) return "sem-icone";
                byte[] best = null;
                int bestSize = 0;
                string[] parts = frames.Split(';');
                for (int i = 0; i < parts.Length; i++)
                {
                    string part = parts[i];
                    int split = part.IndexOf(':');
                    if (split <= 0) continue;
                    int size;
                    if (!int.TryParse(part.Substring(0, split), out size)) continue;
                    if (size < bestSize) continue;
                    byte[] data = Convert.FromBase64String(part.Substring(split + 1));
                    if (data.Length == 0) continue;
                    best = data;
                    bestSize = size;
                }
                if (best == null) return "sem-icone";
                MainForm form = MainForm.Current;
                if (form == null || !form.IsHandleCreated) return "sem-janela";
                byte[] png = best;
                if (form.InvokeRequired)
                    form.BeginInvoke(new Action(delegate { form.ApplyBrandIcon(png); }));
                else
                    form.ApplyBrandIcon(png);
                return string.Equals(kind, "j", StringComparison.OrdinalIgnoreCase) ? "j" : "lua";
            }
            catch { return "erro"; }
        }

        /* ---------------- Google Drive (guias do Acompanha Digital) ----------------
           O login usa o mesmo cliente OAuth do Acompanha Digital no computador.
           O navegador padrao abre a tela do Google e o retorno cai num ouvinte
           local (http://127.0.0.1:porta). O codigo devolvido e trocado por um
           token na propria pagina (o segredo do cliente desktop nao e segredo). */
        private static TcpListener _googleListener;
        private static string _googleState = "idle";
        private static string _googleCode = "";
        private static string _googleError = "";
        private static string _googleRedirect = "";

        private static string JsonText(string value)
        {
            StringBuilder text = new StringBuilder();
            string source = value ?? "";
            for (int i = 0; i < source.Length; i++)
            {
                char c = source[i];
                switch (c)
                {
                    case '"': text.Append("\\\""); break;
                    case '\\': text.Append("\\\\"); break;
                    case '\n': text.Append("\\n"); break;
                    case '\r': text.Append("\\r"); break;
                    case '\t': text.Append("\\t"); break;
                    default:
                        if (c < ' ') text.Append("\\u").Append(((int)c).ToString("x4"));
                        else text.Append(c);
                        break;
                }
            }
            return text.ToString();
        }

        private static string QueryValue(string query, string name)
        {
            if (string.IsNullOrEmpty(query)) return "";
            string[] pairs = query.Split('&');
            for (int i = 0; i < pairs.Length; i++)
            {
                string pair = pairs[i];
                int split = pair.IndexOf('=');
                string key = split >= 0 ? pair.Substring(0, split) : pair;
                if (!string.Equals(Uri.UnescapeDataString(key.Replace("+", " ")), name, StringComparison.Ordinal)) continue;
                string value = split >= 0 ? pair.Substring(split + 1) : "";
                return Uri.UnescapeDataString(value.Replace("+", " "));
            }
            return "";
        }

        private static void GoogleReply(NetworkStream stream, int status, string body)
        {
            try
            {
                byte[] content = Encoding.UTF8.GetBytes(body);
                string head = "HTTP/1.1 " + status + " " + (status == 200 ? "OK" : "ERROR") + "\r\n"
                    + "Content-Type: text/html; charset=utf-8\r\n"
                    + "Content-Length: " + content.Length + "\r\n"
                    + "Connection: close\r\n\r\n";
                byte[] header = Encoding.ASCII.GetBytes(head);
                stream.Write(header, 0, header.Length);
                stream.Write(content, 0, content.Length);
                stream.Flush();
            }
            catch { }
        }

        private static void GoogleAcceptLoop(TcpListener listener, string expectedState)
        {
            try
            {
                while (true)
                {
                    TcpClient client = listener.AcceptTcpClient();
                    try
                    {
                        using (client)
                        using (NetworkStream stream = client.GetStream())
                        {
                            stream.ReadTimeout = 5000;
                            byte[] buffer = new byte[8192];
                            int read = stream.Read(buffer, 0, buffer.Length);
                            string request = Encoding.ASCII.GetString(buffer, 0, Math.Max(0, read));
                            string firstLine = request.Split('\n')[0];
                            string target = "/";
                            int space1 = firstLine.IndexOf(' ');
                            if (space1 >= 0)
                            {
                                int space2 = firstLine.IndexOf(' ', space1 + 1);
                                if (space2 > space1) target = firstLine.Substring(space1 + 1, space2 - space1 - 1);
                            }
                            if (target.StartsWith("/favicon", StringComparison.OrdinalIgnoreCase))
                            {
                                GoogleReply(stream, 404, "not found");
                                continue;
                            }
                            string query = target.IndexOf('?') >= 0 ? target.Substring(target.IndexOf('?') + 1) : "";
                            string code = QueryValue(query, "code");
                            string error = QueryValue(query, "error_description");
                            if (string.IsNullOrEmpty(error)) error = QueryValue(query, "error");
                            string stateParam = QueryValue(query, "state");
                            if (string.IsNullOrEmpty(code) && string.IsNullOrEmpty(error))
                            {
                                GoogleReply(stream, 400, "<!doctype html><meta charset=\"utf-8\"><title>Jaci</title><body style=\"font-family:Segoe UI,sans-serif;padding:2rem\"><p>Aguardando o retorno do Google. Volte ao Jaci.</p></body>");
                                continue;
                            }
                            if (!string.Equals(stateParam, expectedState, StringComparison.Ordinal))
                            {
                                _googleState = "error";
                                _googleError = "A resposta do Google nÃ£o veio desta tentativa. Tente de novo.";
                                GoogleReply(stream, 400, "<!doctype html><meta charset=\"utf-8\"><title>Jaci</title><body style=\"font-family:Segoe UI,sans-serif;padding:2rem\"><p>Resposta invÃ¡lida. Feche esta aba e tente de novo pelo Jaci.</p></body>");
                                break;
                            }
                            if (!string.IsNullOrEmpty(error))
                            {
                                _googleState = "error";
                                _googleError = error;
                                GoogleReply(stream, 200, "<!doctype html><meta charset=\"utf-8\"><title>Jaci</title><body style=\"font-family:Segoe UI,sans-serif;padding:2rem\"><p>O login nÃ£o foi concluÃ­do. Volte ao Jaci e tente de novo.</p></body>");
                            }
                            else
                            {
                                _googleCode = code;
                                _googleState = "ok";
                                GoogleReply(stream, 200, "<!doctype html><meta charset=\"utf-8\"><title>Jaci</title><body style=\"font-family:Segoe UI,sans-serif;padding:2rem;color:#174a3a\"><h2>Login concluÃ­do</h2><p>Pode fechar esta aba e voltar ao Jaci.</p></body>");
                            }
                            break;
                        }
                    }
                    catch { }
                }
            }
            catch { }
            finally
            {
                try { listener.Stop(); } catch { }
            }
        }

        public string StartGoogleLogin(string clientId)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(clientId))
                    return "{\"state\":\"error\",\"error\":\"Cliente do Google ausente.\"}";
                if (_googleListener != null)
                {
                    try { _googleListener.Stop(); } catch { }
                    _googleListener = null;
                }
                TcpListener listener = null;
                int port = 0;
                Random random = new Random();
                for (int attempt = 0; attempt < 25 && listener == null; attempt++)
                {
                    int candidate = random.Next(49152, 65535);
                    try
                    {
                        TcpListener test = new TcpListener(IPAddress.Loopback, candidate);
                        test.Start();
                        listener = test;
                        port = candidate;
                    }
                    catch { }
                }
                if (listener == null)
                    return "{\"state\":\"error\",\"error\":\"Nenhuma porta local livre para o login.\"}";
                _googleListener = listener;
                string state = Guid.NewGuid().ToString("N");
                string redirect = "http://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture);
                _googleState = "waiting";
                _googleCode = "";
                _googleError = "";
                _googleRedirect = redirect;
                string authUrl = "https://accounts.google.com/o/oauth2/v2/auth?"
                    + "client_id=" + Uri.EscapeDataString(clientId)
                    + "&redirect_uri=" + Uri.EscapeDataString(redirect)
                    + "&response_type=code"
                    + "&scope=" + Uri.EscapeDataString("openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata")
                    + "&access_type=offline&prompt=consent%20select_account&state=" + state;
                Process.Start(new ProcessStartInfo(authUrl) { UseShellExecute = true });
                string expected = state;
                Task.Run(delegate { GoogleAcceptLoop(listener, expected); });
                return "{\"state\":\"waiting\",\"redirect\":\"" + JsonText(redirect) + "\"}";
            }
            catch (Exception ex)
            {
                _googleState = "error";
                _googleError = ex.Message;
                return "{\"state\":\"error\",\"error\":\"" + JsonText(ex.Message) + "\"}";
            }
        }

        public string GetGoogleLoginResult()
        {
            return "{\"state\":\"" + JsonText(_googleState) + "\",\"code\":\"" + JsonText(_googleCode)
                + "\",\"redirect\":\"" + JsonText(_googleRedirect) + "\",\"error\":\"" + JsonText(_googleError) + "\"}";
        }
    }

    // Ponte com o SissOnline: reaproveita o capturador do Acompanhamento de
    // Consultas (JaciSiss.dll). Roda fora da thread da interface e avisa a
    // pÃ¡gina quando termina; o texto vem em partes para nÃ£o estourar mensagens.
    [ComVisible(true)]
    [ClassInterface(ClassInterfaceType.AutoDual)]
    public class JaciSissHost
    {
        private readonly CoreWebView2 _core;
        private readonly object _trava = new object();
        private readonly System.Collections.Generic.Dictionary<string, Job> _jobs =
            new System.Collections.Generic.Dictionary<string, Job>(StringComparer.Ordinal);

        private sealed class Job
        {
            public string Tipo = "";
            public string Estado = "idle";
            public string Info = "{}";
            public string Texto = "";
            public System.Collections.Generic.List<AcompanhamentoConsultas.JaciCadastroArquivo> CadArquivos =
                new System.Collections.Generic.List<AcompanhamentoConsultas.JaciCadastroArquivo>();
            public System.Collections.Generic.List<AcompanhamentoConsultas.JaciRelatorioArquivo> AtdArquivos =
                new System.Collections.Generic.List<AcompanhamentoConsultas.JaciRelatorioArquivo>();
        }

        public JaciSissHost(CoreWebView2 core)
        {
            _core = core;
        }

        private static string NormKey(string key, string padrao)
        {
            return string.IsNullOrWhiteSpace(key) ? padrao : key.Trim();
        }

        private Job Obter(string chave)
        {
            if (string.IsNullOrEmpty(chave)) chave = "agenda";
            Job job;
            if (!_jobs.TryGetValue(chave, out job))
            {
                job = new Job();
                _jobs[chave] = job;
            }
            return job;
        }

        private static string ErroInfo(string mensagem)
        {
            return "{\"ok\":false,\"erro\":\"Falha na ponte do SISS: "
                + (mensagem ?? "").Replace("\\", "/").Replace("\"", "'") + "\"}";
        }

        private void Notificar(string chave, string kind, string estado)
        {
            try
            {
                _core.PostWebMessageAsJson(
                    "{\"source\":\"jaciSiss\",\"kind\":\"" + kind + "\",\"key\":\""
                    + chave.Replace("\\", "/").Replace("\"", "'")
                    + "\",\"state\":\"" + estado + "\"}");
            }
            catch { }
        }

        /* ---------------- agenda ---------------- */

        public string Start(string user, string password, string challenge, string from, string to)
        {
            return IniciarAgenda("agenda", user, password, challenge, from, to);
        }

        public string StartAgendaJob(string key, string user, string password, string challenge, string from, string to)
        {
            return IniciarAgenda(NormKey(key, "agenda"), user, password, challenge, from, to);
        }

        private string IniciarAgenda(string chave, string user, string password, string challenge, string from, string to)
        {
            lock (_trava)
            {
                Job job = Obter(chave);
                if (job.Estado == "running") return "ocupado";
                job.Estado = "running";
                job.Tipo = "agenda";
                job.Texto = "";
                job.Info = "{}";
                job.CadArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciCadastroArquivo>();
                job.AtdArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciRelatorioArquivo>();
            }
            try
            {
                Thread thread = new Thread(delegate()
                {
                    string texto = "";
                    string info;
                    try
                    {
                        info = AcompanhamentoConsultas.JaciSissBridge.CaptureParts(
                            user, password, challenge, from, to, out texto);
                    }
                    catch (Exception ex)
                    {
                        info = ErroInfo(ex.Message);
                        texto = "";
                    }
                    string estado;
                    lock (_trava)
                    {
                        Job job = Obter(chave);
                        job.Texto = texto ?? "";
                        job.Info = info;
                        estado = job.Info.StartsWith("{\"ok\":true", StringComparison.Ordinal)
                            ? "done" : "erro";
                        job.Estado = estado;
                    }
                    Notificar(chave, "agenda", estado);
                });
                thread.SetApartmentState(ApartmentState.STA);
                thread.IsBackground = true;
                thread.Start();
                return "iniciado";
            }
            catch (Exception ex)
            {
                lock (_trava)
                {
                    Job job = Obter(chave);
                    job.Estado = "erro";
                    job.Info = "{\"ok\":false,\"erro\":\"" + ex.Message.Replace("\"", "'") + "\"}";
                }
                return "erro";
            }
        }

        public string CaptureState() { return JobState("agenda"); }
        public string CaptureInfo() { return JobInfo("agenda"); }
        public string CaptureText(int start, int length) { return JobText("agenda", start, length); }

        public void Reset()
        {
            lock (_trava)
            {
                Job job = Obter("agenda");
                if (job.Estado == "running") return;
                job.Tipo = "";
                job.Estado = "idle";
                job.Info = "{}";
                job.Texto = "";
                job.CadArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciCadastroArquivo>();
                job.AtdArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciRelatorioArquivo>();
            }
        }

        /* ---------------- cadastros / Power BI ---------------- */

        public string StartCadastros(string user, string password, string challenge, string alvo)
        {
            return IniciarCadastros("cadastros", user, password, challenge, alvo);
        }

        public string StartCadastrosJob(string key, string user, string password, string challenge, string alvo)
        {
            return IniciarCadastros(NormKey(key, "cadastros"), user, password, challenge, alvo);
        }

        private string IniciarCadastros(string chave, string user, string password, string challenge, string alvo)
        {
            if (string.IsNullOrEmpty(alvo)) alvo = "todos";
            lock (_trava)
            {
                Job job = Obter(chave);
                if (job.Estado == "running") return "ocupado";
                job.Estado = "running";
                job.Tipo = "cadastros";
                job.Texto = "";
                job.Info = "{}";
                job.CadArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciCadastroArquivo>();
                job.AtdArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciRelatorioArquivo>();
            }
            try
            {
                Thread thread = new Thread(delegate()
                {
                    string info;
                    AcompanhamentoConsultas.JaciCadastroResultado resultado = null;
                    try
                    {
                        info = AcompanhamentoConsultas.JaciCadastroBridge.Capture(
                            user, password, challenge, alvo, out resultado);
                    }
                    catch (Exception ex)
                    {
                        info = ErroInfo(ex.Message);
                    }
                    string estado;
                    lock (_trava)
                    {
                        Job job = Obter(chave);
                        job.Info = info;
                        job.CadArquivos = (resultado != null && resultado.Ok)
                            ? resultado.Arquivos
                            : new System.Collections.Generic.List<AcompanhamentoConsultas.JaciCadastroArquivo>();
                        estado = job.Info.StartsWith("{\"ok\":true", StringComparison.Ordinal)
                            ? "done" : "erro";
                        job.Estado = estado;
                    }
                    Notificar(chave, "cadastros", estado);
                });
                thread.SetApartmentState(ApartmentState.STA);
                thread.IsBackground = true;
                thread.Start();
                return "iniciado";
            }
            catch (Exception ex)
            {
                lock (_trava)
                {
                    Job job = Obter(chave);
                    job.Estado = "erro";
                    job.Info = "{\"ok\":false,\"erro\":\"" + ex.Message.Replace("\"", "'") + "\"}";
                }
                return "erro";
            }
        }

        public string CadastroState() { return JobState("cadastros"); }
        public string CadastroInfo() { return JobInfo("cadastros"); }
        public string CadastroChunk(int indice, int inicio, int tamanho)
        {
            return ChunkDe("cadastros", true, indice, inicio, tamanho);
        }

        /* ---------------- atendimentos / lista ---------------- */

        public string StartAtendimentos(string user, string password, string challenge,
            string from, string to, string codigos, string unidade)
        {
            return IniciarAtendimentos("atendimentos", user, password, challenge, from, to, codigos, unidade, false);
        }

        public string StartAtendimentosJob(string key, string user, string password, string challenge,
            string from, string to, string codigos, string unidade)
        {
            return IniciarAtendimentos(NormKey(key, "atendimentos"), user, password, challenge, from, to, codigos, unidade, false);
        }

        public string StartListaRelatorios(string user, string password, string challenge,
            string codigos)
        {
            return IniciarAtendimentos("lista", user, password, challenge, "", "", codigos, "", true);
        }

        public string StartListaRelatoriosJob(string key, string user, string password, string challenge,
            string codigos)
        {
            return IniciarAtendimentos(NormKey(key, "lista"), user, password, challenge, "", "", codigos, "", true);
        }

        private string IniciarAtendimentos(string chave, string user, string password, string challenge,
            string from, string to, string codigos, string unidade, bool somenteLista)
        {
            lock (_trava)
            {
                Job job = Obter(chave);
                if (job.Estado == "running") return "ocupado";
                job.Estado = "running";
                job.Tipo = somenteLista ? "lista" : "atendimentos";
                job.Texto = "";
                job.Info = "{}";
                job.CadArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciCadastroArquivo>();
                job.AtdArquivos = new System.Collections.Generic.List<AcompanhamentoConsultas.JaciRelatorioArquivo>();
            }
            try
            {
                Thread thread = new Thread(delegate()
                {
                    string info;
                    AcompanhamentoConsultas.JaciRelatorioResultado resultado = null;
                    try
                    {
                        info = somenteLista
                            ? AcompanhamentoConsultas.JaciAtendimentosBridge.Listar(
                                user, password, challenge, codigos, out resultado)
                            : AcompanhamentoConsultas.JaciAtendimentosBridge.Capture(
                                user, password, challenge, from, to, codigos, unidade, out resultado);
                    }
                    catch (Exception ex)
                    {
                        info = ErroInfo(ex.Message);
                    }
                    string estado;
                    lock (_trava)
                    {
                        Job job = Obter(chave);
                        job.Info = info;
                        job.AtdArquivos = (resultado != null && resultado.Ok)
                            ? resultado.Arquivos
                            : new System.Collections.Generic.List<AcompanhamentoConsultas.JaciRelatorioArquivo>();
                        estado = job.Info.StartsWith("{\"ok\":true", StringComparison.Ordinal)
                            ? "done" : "erro";
                        job.Estado = estado;
                    }
                    Notificar(chave, somenteLista ? "lista" : "atendimentos", estado);
                });
                thread.SetApartmentState(ApartmentState.STA);
                thread.IsBackground = true;
                thread.Start();
                return "iniciado";
            }
            catch (Exception ex)
            {
                lock (_trava)
                {
                    Job job = Obter(chave);
                    job.Estado = "erro";
                    job.Info = "{\"ok\":false,\"erro\":\"" + ex.Message.Replace("\"", "'") + "\"}";
                }
                return "erro";
            }
        }

        public string AtendimentosState() { return JobState("atendimentos"); }
        public string AtendimentosInfo() { return JobInfo("atendimentos"); }
        public string AtendimentosChunk(int indice, int inicio, int tamanho)
        {
            return ChunkDe("atendimentos", false, indice, inicio, tamanho);
        }

        /* ---------------- API generica por job ---------------- */

        public string JobState(string key)
        {
            lock (_trava) { return Obter(NormKey(key, "agenda")).Estado; }
        }

        public string JobInfo(string key)
        {
            lock (_trava) { return Obter(NormKey(key, "agenda")).Info; }
        }

        public string JobText(string key, int start, int length)
        {
            lock (_trava)
            {
                string texto = Obter(NormKey(key, "agenda")).Texto ?? "";
                if (start < 0) start = 0;
                if (length < 0) length = 0;
                if (start >= texto.Length) return "";
                if (start + length > texto.Length) length = texto.Length - start;
                return texto.Substring(start, length);
            }
        }

        public string JobChunk(string key, int indice, int inicio, int tamanho)
        {
            string chave = NormKey(key, "agenda");
            lock (_trava)
            {
                Job job = Obter(chave);
                bool cadastro = string.Equals(job.Tipo, "cadastros", StringComparison.Ordinal)
                    || (string.IsNullOrEmpty(job.Tipo) && job.CadArquivos != null && job.CadArquivos.Count > 0);
                return ChunkDe(chave, cadastro, indice, inicio, tamanho);
            }
        }

        private string ChunkDe(string chave, bool cadastro, int indice, int inicio, int tamanho)
        {
            lock (_trava)
            {
                Job job = Obter(chave);
                string texto;
                if (cadastro)
                {
                    if (job.CadArquivos == null || indice < 0 || indice >= job.CadArquivos.Count) return "";
                    texto = job.CadArquivos[indice].Texto ?? "";
                }
                else
                {
                    if (job.AtdArquivos == null || indice < 0 || indice >= job.AtdArquivos.Count) return "";
                    texto = job.AtdArquivos[indice].Texto ?? "";
                }
                if (inicio < 0) inicio = 0;
                if (tamanho < 0) tamanho = 0;
                if (inicio >= texto.Length) return "";
                if (inicio + tamanho > texto.Length) tamanho = texto.Length - inicio;
                return texto.Substring(inicio, tamanho);
            }
        }

        public string ReleaseJob(string key)
        {
            string chave = NormKey(key, "");
            if (chave.Length == 0) return "erro";
            lock (_trava)
            {
                Job job;
                if (!_jobs.TryGetValue(chave, out job)) return "ok";
                if (job.Estado == "running") return "ocupado";
                _jobs.Remove(chave);
            }
            return "ok";
        }

        public string EncerrarSessaoSiss()
        {
            try
            {
                return AcompanhamentoConsultas.JaciSissBridge.EncerrarSessaoSiss();
            }
            catch (Exception ex)
            {
                return "{\"ok\":false,\"erro\":\"" + ex.Message.Replace("\"", "'") + "\"}";
            }
        }

        public string GetAppVersion()
        {
            try
            {
                string manifest = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "AppxManifest.xml");
                if (!File.Exists(manifest)) return "";
                string text = File.ReadAllText(manifest);
                Match match = Regex.Match(text, "\\bVersion=\"([0-9.]+)\"");
                if (!match.Success) return "";
                return match.Groups[1].Value;
            }
            catch { return ""; }
        }
    }
}
