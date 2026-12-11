using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Jaci
{
    /* Contas do Google por parte do Jaci.
       A pagina nunca recebe o segredo do cliente: o host le o
       google-clients.json que o build gera, troca o codigo, guarda o token
       com DPAPI e devolve so o e-mail e a data da ultima sincronizacao.
       O login abre uma janela WebView2 do proprio Jaci, com o mesmo desenho
       dos outros programas da pasta C:\\APPS.

       Nenhuma chamada de rede roda na thread da interface: tokens, renovacao
       silenciosa e conferencia do Drive acontecem em segundo plano e a pagina
       acompanha por estado (BeginToken/TokenState, Sync/SyncState). */
    [ComVisible(true)]
    [ClassInterface(ClassInterfaceType.AutoDual)]
    public class GoogleSessionsHost
    {
        private const string RedirectUri = "http://localhost:53682/";
        private const string Scopes = "openid email https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file";
        private static readonly string[] KnownSessions = new string[] {
            "agenda", "cadastros", "grupos", "avisos", "guias", "gestao"
        };

        private sealed class Client
        {
            public string Id = "";
            public string Secret = "";
        }

        private sealed class Account
        {
            public string Email = "";
            public string RefreshToken = "";
            public string AccessToken = "";
            public long ExpiresAt = 0;
            public string LastSync = "";
            public string ConnectedAt = "";
            public bool NeedsLogin = false;
        }

        private sealed class Job
        {
            public string State = "idle";
            public string Error = "";
            public string Token = "";
            public string Email = "";
            public string LastSync = "";
            public string Content = "";
            public string Name = "";
            public string Modified = "";
        }

        private sealed class DriveFile
        {
            public string Id = "";
            public string Name = "";
            public string Modified = "";
            public string Content = "";
        }

        private readonly object _gate = new object();
        private readonly object _refreshLock = new object();
        private readonly Dictionary<string, Client> _clients = new Dictionary<string, Client>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Account> _accounts = new Dictionary<string, Account>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Job> _tokenJobs = new Dictionary<string, Job>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Job> _syncJobs = new Dictionary<string, Job>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Job> _pullJobs = new Dictionary<string, Job>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Job> _pushJobs = new Dictionary<string, Job>(StringComparer.OrdinalIgnoreCase);
        private string _loginState = "idle";
        private string _loginSession = "";
        private string _loginEmail = "";
        private string _loginError = "";
        private Form _loginForm;
        private WebView2 _loginWeb;
        private System.Threading.Timer _loginTimer;
        private System.Threading.Timer _keepAlive;

        public GoogleSessionsHost()
        {
            try { LoadClients(); } catch { }
            try { LoadAccounts(); } catch { }
            /* Renova os acessos em segundo plano ao abrir o Jaci e de tempo em
               tempo enquanto ele estiver aberto. O usuario nao e incomodado e
               o login dura o maximo que o Google permitir. */
            try { Warm(); } catch { }
            try
            {
                _keepAlive = new System.Threading.Timer(delegate { try { Warm(); } catch { } },
                    null, 180000, 1500000);
            }
            catch { }
        }

        /* ------------------------------------------------------------
           Contas e clientes
           ------------------------------------------------------------ */

        private static string LocalDir()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "wavizo", "Jaci");
            Directory.CreateDirectory(dir);
            return dir;
        }

        private static string StorePath()
        {
            return Path.Combine(LocalDir(), "google-sessions.dat");
        }

        private static string ClientsPath()
        {
            return Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "google-clients.json");
        }

        private void LoadClients()
        {
            string path = ClientsPath();
            if (!File.Exists(path)) return;
            string text = File.ReadAllText(path, Encoding.UTF8);
            JavaScriptSerializer ser = new JavaScriptSerializer();
            Dictionary<string, object> root = ser.Deserialize<Dictionary<string, object>>(text);
            if (root == null) return;
            foreach (KeyValuePair<string, object> pair in root)
            {
                Dictionary<string, object> item = pair.Value as Dictionary<string, object>;
                if (item == null) continue;
                string id = DictText(item, "client_id");
                string secret = DictText(item, "client_secret");
                if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(secret)) continue;
                Client client = new Client();
                client.Id = id.Trim();
                client.Secret = secret.Trim();
                _clients[pair.Key] = client;
            }
        }

        private void LoadAccounts()
        {
            string path = StorePath();
            if (!File.Exists(path)) return;
            byte[] prot = File.ReadAllBytes(path);
            byte[] raw = ProtectedData.Unprotect(prot, null, DataProtectionScope.CurrentUser);
            string json = Encoding.UTF8.GetString(raw);
            JavaScriptSerializer ser = new JavaScriptSerializer();
            Dictionary<string, object> root = ser.Deserialize<Dictionary<string, object>>(json);
            if (root == null) return;
            foreach (KeyValuePair<string, object> pair in root)
            {
                Dictionary<string, object> item = pair.Value as Dictionary<string, object>;
                if (item == null) continue;
                Account account = new Account();
                account.Email = DictText(item, "email");
                account.RefreshToken = DictText(item, "refresh_token");
                account.AccessToken = DictText(item, "access_token");
                account.ExpiresAt = DictLong(item, "expires_at");
                account.LastSync = DictText(item, "last_sync");
                account.ConnectedAt = DictText(item, "connected_at");
                account.NeedsLogin = DictBool(item, "needs_login");
                _accounts[pair.Key] = account;
            }
        }

        private void SaveAccountsLocked()
        {
            Dictionary<string, object> root = new Dictionary<string, object>();
            foreach (KeyValuePair<string, Account> pair in _accounts)
            {
                Account account = pair.Value;
                Dictionary<string, object> item = new Dictionary<string, object>();
                item["email"] = account.Email;
                item["refresh_token"] = account.RefreshToken;
                item["access_token"] = account.AccessToken;
                item["expires_at"] = account.ExpiresAt;
                item["last_sync"] = account.LastSync;
                item["connected_at"] = account.ConnectedAt;
                item["needs_login"] = account.NeedsLogin;
                root[pair.Key] = item;
            }
            JavaScriptSerializer ser = new JavaScriptSerializer();
            string json = ser.Serialize(root);
            byte[] raw = Encoding.UTF8.GetBytes(json);
            byte[] prot = ProtectedData.Protect(raw, null, DataProtectionScope.CurrentUser);
            string path = StorePath();
            string temp = path + ".tmp";
            File.WriteAllBytes(temp, prot);
            if (File.Exists(path)) File.Delete(path);
            File.Move(temp, path);
        }

        public string ListAccounts()
        {
            List<Dictionary<string, object>> list = new List<Dictionary<string, object>>();
            lock (_gate)
            {
                foreach (string id in KnownSessions)
                {
                    Dictionary<string, object> item = new Dictionary<string, object>();
                    item["id"] = id;
                    item["configured"] = _clients.ContainsKey(id);
                    Account account;
                    bool connected = _accounts.TryGetValue(id, out account);
                    item["connected"] = connected;
                    item["email"] = connected ? account.Email : "";
                    item["lastSync"] = connected ? account.LastSync : "";
                    item["connectedAt"] = connected ? account.ConnectedAt : "";
                    item["needsLogin"] = connected && account.NeedsLogin;
                    list.Add(item);
                }
            }
            JavaScriptSerializer ser = new JavaScriptSerializer();
            return ser.Serialize(list);
        }

        public string Forget(string sessionId)
        {
            string id = CleanId(sessionId);
            lock (_gate)
            {
                _accounts.Remove(id);
                _tokenJobs.Remove(id);
                _syncJobs.Remove(id);
                _pullJobs.Remove(id);
                _pushJobs.Remove(id);
                SaveAccountsLocked();
                if (string.Equals(_loginSession, id, StringComparison.OrdinalIgnoreCase))
                {
                    _loginState = "idle";
                    _loginEmail = "";
                    _loginError = "";
                }
            }
            CloseLoginWindow();
            return OkJson();
        }

        public string MarkSync(string sessionId, string when)
        {
            string id = CleanId(sessionId);
            lock (_gate)
            {
                Account account;
                if (!_accounts.TryGetValue(id, out account)) return ErrorJson("Conecte a conta do Google primeiro.");
                account.LastSync = string.IsNullOrWhiteSpace(when) ? NowIso() : when.Trim();
                SaveAccountsLocked();
                return OkJson();
            }
        }

        /* Mantem os acessos vivos sem prender a tela. */
        public string Warm()
        {
            List<string> ids = new List<string>();
            lock (_gate)
            {
                foreach (KeyValuePair<string, Account> pair in _accounts)
                {
                    Account account = pair.Value;
                    if (account.NeedsLogin) continue;
                    if (string.IsNullOrEmpty(account.RefreshToken)) continue;
                    if (!string.IsNullOrEmpty(account.AccessToken) && account.ExpiresAt > NowMs() + 60000) continue;
                    ids.Add(pair.Key);
                }
            }
            if (ids.Count == 0) return OkJson();
            Task.Run(new Action(delegate
            {
                foreach (string id in ids)
                {
                    try
                    {
                        Account account;
                        lock (_gate) { if (!_accounts.TryGetValue(id, out account)) continue; }
                        EnsureAccessToken(id, account);
                    }
                    catch { }
                }
            }));
            return OkJson();
        }

        /* ------------------------------------------------------------
           Token em segundo plano (a pagina consulta o estado)
           ------------------------------------------------------------ */

        public string BeginToken(string sessionId)
        {
            string id = CleanId(sessionId);
            Account account;
            Job job;
            lock (_gate)
            {
                if (!_accounts.TryGetValue(id, out account)) return ErrorJson("Conecte a conta do Google primeiro.");
                if (account.NeedsLogin) return ErrorJson("A conta do Google precisa ser conectada novamente.");
                if (!string.IsNullOrEmpty(account.AccessToken) && account.ExpiresAt > NowMs() + 60000)
                    return TokenJson(account.AccessToken, account.Email);
                if (_tokenJobs.TryGetValue(id, out job) && job.State == "working") return WorkingJson();
                job = new Job();
                job.State = "working";
                _tokenJobs[id] = job;
            }
            Task.Run(new Action(delegate
            {
                try
                {
                    string token = EnsureAccessToken(id, account);
                    lock (_gate)
                    {
                        job.State = "ok";
                        job.Token = token;
                        job.Email = account.Email;
                        job.Error = "";
                    }
                }
                catch (Exception ex)
                {
                    lock (_gate)
                    {
                        job.State = "error";
                        job.Error = Friendly(ex);
                    }
                }
            }));
            return WorkingJson();
        }

        public string TokenState(string sessionId)
        {
            string id = CleanId(sessionId);
            lock (_gate)
            {
                Job job;
                if (!_tokenJobs.TryGetValue(id, out job)) return "{\"state\":\"idle\"}";
                if (job.State == "ok") return TokenJson(job.Token, job.Email);
                if (job.State == "error") return ErrorJson(job.Error);
                return WorkingJson();
            }
        }

        /* ------------------------------------------------------------
           Login com janela propria
           ------------------------------------------------------------ */

        public string StartLogin(string sessionId)
        {
            string id = CleanId(sessionId);
            Client client;
            lock (_gate)
            {
                if (!_clients.TryGetValue(id, out client))
                    return ErrorJson("Esta conta ainda nao esta configurada no Jaci.");
                _loginState = "waiting";
                _loginSession = id;
                _loginEmail = "";
                _loginError = "";
            }

            string state = Guid.NewGuid().ToString("N");
            string authUrl = "https://accounts.google.com/o/oauth2/v2/auth?"
                + "client_id=" + Uri.EscapeDataString(client.Id)
                + "&redirect_uri=" + Uri.EscapeDataString(RedirectUri)
                + "&response_type=code"
                + "&scope=" + Uri.EscapeDataString(Scopes)
                + "&access_type=offline"
                + "&include_granted_scopes=true"
                + "&prompt=" + Uri.EscapeDataString("consent select_account")
                + "&state=" + state;

            MainForm form = MainForm.Current;
            try
            {
                if (form == null || form.IsDisposed) return ErrorJson("A janela do Jaci nao esta disponivel.");
                form.BeginInvoke(new Action(delegate { OpenLoginWindow(id, authUrl, state); }));
                return WorkingJson();
            }
            catch (Exception ex)
            {
                SetLoginError(id, Friendly(ex));
                return ErrorJson(Friendly(ex));
            }
        }

        public string LoginState()
        {
            lock (_gate)
            {
                Dictionary<string, object> result = new Dictionary<string, object>();
                result["state"] = _loginState;
                result["session"] = _loginSession;
                result["email"] = _loginEmail;
                result["error"] = _loginError;
                return new JavaScriptSerializer().Serialize(result);
            }
        }

        private void OpenLoginWindow(string sessionId, string authUrl, string expectedState)
        {
            CloseLoginWindow();
            Form form = new Form();
            form.Text = "Entrar com o Google";
            form.Width = 560;
            form.Height = 720;
            form.StartPosition = FormStartPosition.CenterParent;
            form.MinimizeBox = true;
            form.MaximizeBox = false;
            form.ShowIcon = false;
            WebView2 web = new WebView2();
            web.Dock = DockStyle.Fill;
            form.Controls.Add(web);
            _loginForm = form;
            _loginWeb = web;

            bool finished = false;
            object gate = new object();
            Action<string, string> finish = null;
            finish = delegate(string code, string error)
            {
                lock (gate)
                {
                    if (finished) return;
                    finished = true;
                }
                try { if (_loginTimer != null) _loginTimer.Dispose(); } catch { }
                try
                {
                    if (!form.IsDisposed)
                    {
                        if (form.InvokeRequired) form.BeginInvoke(new Action(delegate { try { form.Close(); } catch { } }));
                        else form.Close();
                    }
                }
                catch { }
                if (!string.IsNullOrEmpty(error))
                {
                    SetLoginError(sessionId, error);
                    return;
                }
                Task.Run(new Action(delegate { CompleteLogin(sessionId, code); }));
            };

            form.FormClosed += delegate
            {
                try { if (web != null) web.Dispose(); } catch { }
                if (_loginForm == form) { _loginForm = null; _loginWeb = null; }
                finish(null, "Login cancelado.");
            };

            form.Shown += async delegate
            {
                try
                {
                    string dir = Path.Combine(LocalDir(), "WebView2-login");
                    Directory.CreateDirectory(dir);
                    CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, dir);
                    await web.EnsureCoreWebView2Async(env);
                    CoreWebView2 core = web.CoreWebView2;
                    core.Settings.AreDefaultContextMenusEnabled = false;
                    core.Settings.AreDevToolsEnabled = false;
                    core.Settings.IsStatusBarEnabled = false;
                    core.Settings.AreHostObjectsAllowed = false;
                    core.Settings.IsPasswordAutosaveEnabled = false;
                    core.Settings.IsGeneralAutofillEnabled = false;
                    core.PermissionRequested += delegate(object sender, CoreWebView2PermissionRequestedEventArgs args)
                    {
                        try { args.State = CoreWebView2PermissionState.Deny; args.Handled = true; } catch { }
                    };
                    core.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs args)
                    {
                        string uri = args.Uri ?? "";
                        if (uri.StartsWith(RedirectUri, StringComparison.OrdinalIgnoreCase)
                            || uri.StartsWith("http://127.0.0.1:53682", StringComparison.OrdinalIgnoreCase))
                        {
                            args.Cancel = true;
                            string state = QueryValue(uri, "state");
                            if (!string.Equals(state, expectedState, StringComparison.Ordinal))
                            {
                                finish(null, "A resposta do Google nao veio desta tentativa. Tente de novo.");
                                return;
                            }
                            string code = QueryValue(uri, "code");
                            string error = QueryValue(uri, "error_description");
                            if (string.IsNullOrEmpty(error)) error = QueryValue(uri, "error");
                            if (!string.IsNullOrEmpty(code)) finish(code, null);
                            else finish(null, string.IsNullOrEmpty(error) ? "Login cancelado." : Friendly(error));
                        }
                    };
                    core.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs args)
                    {
                        try
                        {
                            args.Handled = true;
                            core.Navigate(args.Uri);
                        }
                        catch { }
                    };
                    core.Navigate(authUrl);
                }
                catch
                {
                    finish(null, "Nao foi possivel abrir a janela do Google.");
                }
            };

            _loginTimer = new System.Threading.Timer(delegate
            {
                finish(null, "Tempo esgotado no login do Google.");
            }, null, 300000, Timeout.Infinite);
            if (MainForm.Current == null) form.Show();
            else form.Show(MainForm.Current);
        }

        private void CloseLoginWindow()
        {
            try
            {
                if (_loginForm != null && !_loginForm.IsDisposed)
                {
                    if (_loginForm.InvokeRequired) _loginForm.BeginInvoke(new Action(delegate { try { _loginForm.Close(); } catch { } }));
                    else _loginForm.Close();
                }
            }
            catch { }
            _loginForm = null;
            _loginWeb = null;
        }

        private void SetLoginError(string sessionId, string error)
        {
            lock (_gate)
            {
                _loginState = "error";
                _loginSession = sessionId;
                _loginError = error;
                _loginEmail = "";
            }
        }

        private void CompleteLogin(string sessionId, string code)
        {
            try
            {
                Client client;
                lock (_gate)
                {
                    if (!_clients.TryGetValue(sessionId, out client))
                        throw new Exception("Esta conta ainda nao esta configurada no Jaci.");
                }
                TokenResult tokens = ExchangeCode(client, code);
                string email = tokens.Email;
                if (string.IsNullOrEmpty(email)) email = FetchEmail(tokens.AccessToken);
                if (string.IsNullOrEmpty(email)) throw new Exception("Nao foi possivel identificar a conta do Google.");

                Account account = new Account();
                account.Email = email;
                account.RefreshToken = tokens.RefreshToken;
                account.AccessToken = tokens.AccessToken;
                account.ExpiresAt = tokens.ExpiresAt;
                account.ConnectedAt = NowIso();
                account.LastSync = "";
                account.NeedsLogin = false;
                lock (_gate)
                {
                    Account old;
                    if (_accounts.TryGetValue(sessionId, out old) && string.IsNullOrEmpty(account.RefreshToken))
                        account.RefreshToken = old.RefreshToken;
                    _accounts[sessionId] = account;
                    _tokenJobs.Remove(sessionId);
                    _syncJobs.Remove(sessionId);
                    _pullJobs.Remove(sessionId);
                    _pushJobs.Remove(sessionId);
                }
                try
                {
                    string last = SyncMetadata(sessionId, tokens.AccessToken);
                    if (!string.IsNullOrEmpty(last)) account.LastSync = last;
                }
                catch { }
                lock (_gate) SaveAccountsLocked();

                lock (_gate)
                {
                    _loginState = "ok";
                    _loginSession = sessionId;
                    _loginEmail = email;
                    _loginError = "";
                }
            }
            catch (Exception ex)
            {
                SetLoginError(sessionId, Friendly(ex));
            }
        }

        /* ------------------------------------------------------------
           Token e Drive
           ------------------------------------------------------------ */

        private sealed class TokenResult
        {
            public string AccessToken = "";
            public string RefreshToken = "";
            public string Email = "";
            public long ExpiresAt = 0;
        }

        private TokenResult ExchangeCode(Client client, string code)
        {
            Dictionary<string, string> form = new Dictionary<string, string>();
            form["code"] = code;
            form["client_id"] = client.Id;
            form["client_secret"] = client.Secret;
            form["redirect_uri"] = RedirectUri;
            form["grant_type"] = "authorization_code";
            string raw = HttpPostForm("https://oauth2.googleapis.com/token", form);
            JavaScriptSerializer ser = new JavaScriptSerializer();
            Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(raw);
            if (data == null) throw new Exception("O Google nao devolveu o acesso.");
            string access = DictText(data, "access_token");
            if (string.IsNullOrEmpty(access)) throw new Exception("O Google nao devolveu o acesso.");
            TokenResult result = new TokenResult();
            result.AccessToken = access;
            result.RefreshToken = DictText(data, "refresh_token");
            long expires = DictLong(data, "expires_in");
            if (expires <= 0) expires = 3600;
            result.ExpiresAt = NowMs() + (expires * 1000) - 60000;
            result.Email = EmailFromIdToken(DictText(data, "id_token"));
            return result;
        }

        private string EnsureAccessToken(string sessionId, Account account)
        {
            lock (_refreshLock)
            {
                if (account == null)
                    throw new Exception("A conta do Google precisa ser conectada novamente.");
                if (!string.IsNullOrEmpty(account.AccessToken) && account.ExpiresAt > NowMs() + 60000)
                    return account.AccessToken;
                if (string.IsNullOrEmpty(account.RefreshToken))
                {
                    MarkNeedsLogin(sessionId);
                    throw new Exception("A conta do Google precisa ser conectada novamente.");
                }
                Client client;
                lock (_gate)
                {
                    if (!_clients.TryGetValue(sessionId, out client))
                        throw new Exception("Esta conta ainda nao esta configurada no Jaci.");
                }
                Dictionary<string, string> form = new Dictionary<string, string>();
                form["client_id"] = client.Id;
                form["client_secret"] = client.Secret;
                form["refresh_token"] = account.RefreshToken;
                form["grant_type"] = "refresh_token";
                string raw;
                try
                {
                    raw = HttpPostForm("https://oauth2.googleapis.com/token", form);
                }
                catch (Exception ex)
                {
                    string message = (ex.Message ?? "").ToLowerInvariant();
                    if (message.Contains("invalid_grant") || message.Contains("conectada novamente"))
                    {
                        MarkNeedsLogin(sessionId);
                        throw new Exception("A conta do Google precisa ser conectada novamente.");
                    }
                    throw;
                }
                JavaScriptSerializer ser = new JavaScriptSerializer();
                Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(raw);
                string access = data == null ? "" : DictText(data, "access_token");
                if (string.IsNullOrEmpty(access))
                {
                    MarkNeedsLogin(sessionId);
                    throw new Exception("A conta do Google precisa ser conectada novamente.");
                }
                long expires = DictLong(data, "expires_in");
                if (expires <= 0) expires = 3600;
                string rotated = DictText(data, "refresh_token");
                lock (_gate)
                {
                    account.AccessToken = access;
                    account.ExpiresAt = NowMs() + (expires * 1000) - 60000;
                    if (!string.IsNullOrEmpty(rotated)) account.RefreshToken = rotated;
                    account.NeedsLogin = false;
                    SaveAccountsLocked();
                }
                return access;
            }
        }

        private void MarkNeedsLogin(string sessionId)
        {
            lock (_gate)
            {
                Account account;
                if (!_accounts.TryGetValue(sessionId, out account)) return;
                account.NeedsLogin = true;
                account.AccessToken = "";
                account.ExpiresAt = 0;
                SaveAccountsLocked();
            }
        }

        /* Conferencia de metadados, tambem em segundo plano. */
        public string Sync(string sessionId)
        {
            string id = CleanId(sessionId);
            Account account;
            Job job;
            lock (_gate)
            {
                if (!_accounts.TryGetValue(id, out account)) return ErrorJson("Conecte a conta do Google primeiro.");
                if (_syncJobs.TryGetValue(id, out job) && job.State == "working") return WorkingJson();
                job = new Job();
                job.State = "working";
                _syncJobs[id] = job;
            }
            Task.Run(new Action(delegate
            {
                try
                {
                    string token = EnsureAccessToken(id, account);
                    string last = SyncMetadata(id, token);
                    if (!string.IsNullOrEmpty(last))
                    {
                        lock (_gate) { account.LastSync = last; SaveAccountsLocked(); }
                    }
                    lock (_gate)
                    {
                        job.State = "ok";
                        job.LastSync = account.LastSync;
                        job.Email = account.Email;
                    }
                }
                catch (Exception ex)
                {
                    lock (_gate)
                    {
                        job.State = "error";
                        job.Error = Friendly(ex);
                    }
                }
            }));
            return WorkingJson();
        }

        public string SyncState(string sessionId)
        {
            string id = CleanId(sessionId);
            lock (_gate)
            {
                Job job;
                if (!_syncJobs.TryGetValue(id, out job)) return "{\"state\":\"idle\"}";
                if (job.State == "error") return ErrorJson(job.Error);
                Dictionary<string, object> result = new Dictionary<string, object>();
                result["state"] = job.State;
                result["ok"] = job.State == "ok";
                result["email"] = job.Email;
                result["lastSync"] = job.LastSync;
                result["error"] = job.Error;
                return new JavaScriptSerializer().Serialize(result);
            }
        }

        /* ------------------------------------------------------------
           Leitura e escrita do arquivo de cada parte
           ------------------------------------------------------------
           O host so transporta: baixa o JSON da pasta privada do
           aplicativo e devolve o texto; a pagina mescla e decide o que
           enviar de volta. Tudo roda em segundo plano para a janela nunca
           esperar o Google. */

        public string BeginPull(string sessionId)
        {
            string id = CleanId(sessionId);
            Account account;
            Job job;
            lock (_gate)
            {
                if (!_accounts.TryGetValue(id, out account)) return ErrorJson("Conecte a conta do Google primeiro.");
                if (account.NeedsLogin) return ErrorJson("A conta do Google precisa ser conectada novamente.");
                if (_pullJobs.TryGetValue(id, out job) && job.State == "working") return WorkingJson();
                job = new Job();
                job.State = "working";
                _pullJobs[id] = job;
            }
            Task.Run(new Action(delegate
            {
                try
                {
                    DriveFile file = PullAreaFile(id, account);
                    lock (_gate)
                    {
                        job.State = "ok";
                        job.Content = file.Content;
                        job.Name = file.Name;
                        job.Modified = file.Modified;
                        job.Email = account.Email;
                        job.Error = "";
                    }
                }
                catch (Exception ex)
                {
                    lock (_gate)
                    {
                        job.State = "error";
                        job.Error = Friendly(ex);
                    }
                }
            }));
            return WorkingJson();
        }

        public string PullState(string sessionId)
        {
            string id = CleanId(sessionId);
            lock (_gate)
            {
                Job job;
                if (!_pullJobs.TryGetValue(id, out job)) return "{\"state\":\"idle\"}";
                if (job.State == "error") return ErrorJson(job.Error);
                Dictionary<string, object> result = new Dictionary<string, object>();
                result["state"] = job.State;
                result["ok"] = job.State == "ok";
                result["email"] = job.Email;
                result["name"] = job.Name;
                result["modifiedTime"] = job.Modified;
                result["content"] = job.Content;
                result["error"] = job.Error;
                return new JavaScriptSerializer().Serialize(result);
            }
        }

        public string BeginPush(string sessionId, string content)
        {
            string id = CleanId(sessionId);
            Account account;
            Job job;
            lock (_gate)
            {
                if (!_accounts.TryGetValue(id, out account)) return ErrorJson("Conecte a conta do Google primeiro.");
                if (account.NeedsLogin) return ErrorJson("A conta do Google precisa ser conectada novamente.");
                if (_pushJobs.TryGetValue(id, out job) && job.State == "working") return WorkingJson();
                job = new Job();
                job.State = "working";
                _pushJobs[id] = job;
            }
            string text = content ?? "";
            Task.Run(new Action(delegate
            {
                try
                {
                    string name = "jaci-" + id + ".json";
                    string modified = PushAreaFile(id, account, name, text);
                    lock (_gate)
                    {
                        job.State = "ok";
                        job.Modified = modified;
                        job.Name = name;
                        job.Email = account.Email;
                        job.Error = "";
                        account.LastSync = string.IsNullOrEmpty(modified) ? NowIso() : modified;
                        SaveAccountsLocked();
                    }
                }
                catch (Exception ex)
                {
                    lock (_gate)
                    {
                        job.State = "error";
                        job.Error = Friendly(ex);
                    }
                }
            }));
            return WorkingJson();
        }

        public string PushState(string sessionId)
        {
            string id = CleanId(sessionId);
            lock (_gate)
            {
                Job job;
                if (!_pushJobs.TryGetValue(id, out job)) return "{\"state\":\"idle\"}";
                if (job.State == "error") return ErrorJson(job.Error);
                Dictionary<string, object> result = new Dictionary<string, object>();
                result["state"] = job.State;
                result["ok"] = job.State == "ok";
                result["email"] = job.Email;
                result["name"] = job.Name;
                result["modifiedTime"] = job.Modified;
                result["error"] = job.Error;
                return new JavaScriptSerializer().Serialize(result);
            }
        }

        private DriveFile PullAreaFile(string sessionId, Account account)
        {
            string token = EnsureAccessToken(sessionId, account);
            try
            {
                return FindAreaFile(sessionId, token);
            }
            catch (Exception first)
            {
                if (!IsUnauthorized(first)) throw;
                /* O acesso venceu antes da hora (relogio ou revogacao parcial):
                   renova uma vez e repete, sem pedir login de novo. */
                lock (_gate) { account.AccessToken = ""; account.ExpiresAt = 0; }
                token = EnsureAccessToken(sessionId, account);
                return FindAreaFile(sessionId, token);
            }
        }

        private string PushAreaFile(string sessionId, Account account, string name, string text)
        {
            string token = EnsureAccessToken(sessionId, account);
            try
            {
                DriveFile file = FindAreaFile(sessionId, token);
                return SaveAreaFile(token, file, name, text);
            }
            catch (Exception first)
            {
                if (!IsUnauthorized(first)) throw;
                lock (_gate) { account.AccessToken = ""; account.ExpiresAt = 0; }
                token = EnsureAccessToken(sessionId, account);
                DriveFile retry = FindAreaFile(sessionId, token);
                return SaveAreaFile(token, retry, name, text);
            }
        }

        private static bool IsUnauthorized(Exception ex)
        {
            string message = ((ex == null ? "" : ex.Message) ?? "").ToLowerInvariant();
            return message.Contains("unauthorized") || message.Contains("invalid_token")
                || message.Contains("invalid credentials") || message.Contains("401");
        }

        private DriveFile FindAreaFile(string sessionId, string token)
        {
            DriveFile result = new DriveFile();
            string name = "jaci-" + sessionId + ".json";
            string query = "name='" + name + "' and trashed=false";
            string url = "https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=5"
                + "&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)"
                + "&q=" + Uri.EscapeDataString(query);
            string raw = HttpGet(url, token);
            JavaScriptSerializer ser = new JavaScriptSerializer();
            Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(raw);
            object filesObj;
            if (data == null || !data.TryGetValue("files", out filesObj)) return result;
            object[] files = filesObj as object[];
            if (files == null || files.Length == 0) return result;
            Dictionary<string, object> file = files[0] as Dictionary<string, object>;
            if (file == null) return result;
            result.Id = DictText(file, "id");
            result.Name = DictText(file, "name");
            result.Modified = DictText(file, "modifiedTime");
            if (!string.IsNullOrEmpty(result.Id))
            {
                string media = "https://www.googleapis.com/drive/v3/files/"
                    + Uri.EscapeDataString(result.Id) + "?alt=media";
                result.Content = HttpGet(media, token);
            }
            return result;
        }

        private static string SaveAreaFile(string token, DriveFile file, string name, string text)
        {
            byte[] bytes = Encoding.UTF8.GetBytes(text ?? "");
            if (bytes.Length > 12 * 1024 * 1024)
                throw new Exception("O conteudo desta parte ficou grande demais para o Google Drive.");
            if (!string.IsNullOrEmpty(file.Id))
            {
                string url = "https://www.googleapis.com/upload/drive/v3/files/"
                    + Uri.EscapeDataString(file.Id)
                    + "?uploadType=media&fields=id,name,modifiedTime";
                string raw = HttpSend(url, "PATCH", token, "application/json; charset=UTF-8", bytes);
                JavaScriptSerializer ser = new JavaScriptSerializer();
                Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(raw);
                return data == null ? NowIso() : DictText(data, "modifiedTime");
            }
            string boundary = "jaci" + Guid.NewGuid().ToString("N");
            string metadata = "{\"name\":\"" + name + "\",\"parents\":[\"appDataFolder\"],\"mimeType\":\"application/json\"}";
            StringBuilder body = new StringBuilder();
            body.Append("--").Append(boundary).Append("\r\n");
            body.Append("Content-Type: application/json; charset=UTF-8\r\n\r\n");
            body.Append(metadata).Append("\r\n");
            body.Append("--").Append(boundary).Append("\r\n");
            body.Append("Content-Type: application/json; charset=UTF-8\r\n\r\n");
            body.Append(text ?? "");
            body.Append("\r\n--").Append(boundary).Append("--");
            byte[] multipart = Encoding.UTF8.GetBytes(body.ToString());
            string inserted = HttpSend(
                "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime",
                "POST", token, "multipart/related; boundary=" + boundary, multipart);
            JavaScriptSerializer parser = new JavaScriptSerializer();
            Dictionary<string, object> created = parser.Deserialize<Dictionary<string, object>>(inserted);
            return created == null ? NowIso() : DictText(created, "modifiedTime");
        }

        /* Le apenas metadados dos arquivos que o cliente daquela parte ja
           usa no Drive. Nada de conteudo clinico passa por aqui. */
        private string SyncMetadata(string sessionId, string token)
        {
            string[] urls = new string[] {
                "https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=100&orderBy=modifiedTime%20desc&fields=files(name,modifiedTime)&q=trashed%3Dfalse",
                "https://www.googleapis.com/drive/v3/files?pageSize=100&orderBy=modifiedTime%20desc&fields=files(name,modifiedTime)&q=trashed%3Dfalse"
            };
            string best = "";
            DateTime bestTime = DateTime.MinValue;
            JavaScriptSerializer ser = new JavaScriptSerializer();
            foreach (string url in urls)
            {
                string raw;
                try { raw = HttpGet(url, token); }
                catch { continue; }
                Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(raw);
                if (data == null) continue;
                object filesObj;
                if (!data.TryGetValue("files", out filesObj)) continue;
                object[] files = filesObj as object[];
                if (files == null) continue;
                foreach (object entry in files)
                {
                    Dictionary<string, object> file = entry as Dictionary<string, object>;
                    if (file == null) continue;
                    string name = DictText(file, "name");
                    if (!MatchesSession(sessionId, name)) continue;
                    string modified = DictText(file, "modifiedTime");
                    DateTime parsed;
                    if (!DateTime.TryParse(modified, out parsed)) continue;
                    if (parsed > bestTime)
                    {
                        bestTime = parsed;
                        best = modified;
                    }
                }
            }
            return best;
        }

        private static bool MatchesSession(string sessionId, string name)
        {
            if (string.IsNullOrEmpty(name)) return false;
            string lower = name.ToLowerInvariant();
            string id = (sessionId ?? "").ToLowerInvariant();
            if (lower.StartsWith("jaci-")) return lower == "jaci-" + id + ".json";
            switch (id)
            {
                case "agenda": return lower.StartsWith("horizonte-");
                case "cadastros": return lower == "acompanha-digital-backup.json";
                case "grupos": return lower.StartsWith("caderno-");
                case "avisos": return false;
                case "guias": return lower == "acompanha-digital-backup.json";
                case "gestao": return lower == "dimensionamento-backup.json";
            }
            return false;
        }

        private string FetchEmail(string token)
        {
            string raw = HttpGet("https://www.googleapis.com/oauth2/v3/userinfo", token);
            JavaScriptSerializer ser = new JavaScriptSerializer();
            Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(raw);
            return data == null ? "" : DictText(data, "email");
        }

        private static string EmailFromIdToken(string idToken)
        {
            try
            {
                if (string.IsNullOrEmpty(idToken)) return "";
                string[] parts = idToken.Split('.');
                if (parts.Length < 2) return "";
                string payload = parts[1].Replace('-', '+').Replace('_', '/');
                int mod = payload.Length % 4;
                if (mod == 2) payload += "==";
                else if (mod == 3) payload += "=";
                string json = Encoding.UTF8.GetString(Convert.FromBase64String(payload));
                JavaScriptSerializer ser = new JavaScriptSerializer();
                Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(json);
                return data == null ? "" : DictText(data, "email");
            }
            catch { return ""; }
        }

        /* ------------------------------------------------------------
           HTTP e utilidades
           ------------------------------------------------------------ */

        private static string HttpPostForm(string url, Dictionary<string, string> form)
        {
            StringBuilder body = new StringBuilder();
            foreach (KeyValuePair<string, string> pair in form)
            {
                if (body.Length > 0) body.Append('&');
                body.Append(Uri.EscapeDataString(pair.Key));
                body.Append('=');
                body.Append(Uri.EscapeDataString(pair.Value ?? ""));
            }
            byte[] bytes = Encoding.UTF8.GetBytes(body.ToString());
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
            request.Method = "POST";
            request.ContentType = "application/x-www-form-urlencoded";
            request.UserAgent = "Jaci/0.1";
            request.Timeout = 20000;
            request.ReadWriteTimeout = 20000;
            request.ContentLength = bytes.Length;
            using (Stream stream = request.GetRequestStream())
            {
                stream.Write(bytes, 0, bytes.Length);
            }
            return ReadResponse(request);
        }

        private static string HttpGet(string url, string token)
        {
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
            request.Method = "GET";
            request.UserAgent = "Jaci/0.1";
            request.Timeout = 20000;
            request.ReadWriteTimeout = 20000;
            request.Headers["Authorization"] = "Bearer " + token;
            return ReadResponse(request);
        }

        private static string HttpSend(string url, string method, string token, string contentType, byte[] body)
        {
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
            request.Method = method;
            request.UserAgent = "Jaci/0.1";
            request.Timeout = 30000;
            request.ReadWriteTimeout = 30000;
            if (!string.IsNullOrEmpty(token)) request.Headers["Authorization"] = "Bearer " + token;
            if (body != null)
            {
                request.ContentType = contentType;
                request.ContentLength = body.Length;
                using (Stream stream = request.GetRequestStream())
                {
                    stream.Write(body, 0, body.Length);
                }
            }
            return ReadResponse(request);
        }

        private static string ReadResponse(HttpWebRequest request)
        {
            try
            {
                using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                using (StreamReader reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                {
                    return reader.ReadToEnd();
                }
            }
            catch (WebException ex)
            {
                HttpWebResponse response = ex.Response as HttpWebResponse;
                int status = response == null ? 0 : (int)response.StatusCode;
                string body = "";
                try
                {
                    if (ex.Response != null)
                    {
                        using (StreamReader reader = new StreamReader(ex.Response.GetResponseStream(), Encoding.UTF8))
                        {
                            body = reader.ReadToEnd();
                        }
                    }
                }
                catch { }
                if (!string.IsNullOrEmpty(body))
                {
                    try
                    {
                        JavaScriptSerializer ser = new JavaScriptSerializer();
                        Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(body);
                        object errObj;
                        if (data != null && data.TryGetValue("error", out errObj))
                        {
                            Dictionary<string, object> err = errObj as Dictionary<string, object>;
                            string code = err != null ? DictText(err, "status") : Convert.ToString(errObj);
                            if (err != null && string.IsNullOrEmpty(code)) code = DictText(err, "message");
                            if (!string.IsNullOrEmpty(code)) throw new Exception(code);
                        }
                    }
                    catch (Exception parsed)
                    {
                        if (parsed.Message != "erro") throw;
                    }
                }
                if (status == 401) throw new Exception("unauthorized");
                throw new Exception("Falha de conexao com o Google.");
            }
        }

        private static string Friendly(Exception ex)
        {
            return Friendly(ex == null ? "" : ex.Message);
        }

        private static string Friendly(string message)
        {
            string text = (message ?? "").Trim();
            string lower = text.ToLowerInvariant();
            if (lower.Contains("access_denied")) return "O acesso foi cancelado.";
            if (lower.Contains("invalid_grant")) return "A conta do Google precisa ser conectada novamente.";
            if (lower.Contains("invalid_client")) return "Esta conta nao esta configurada corretamente no Jaci.";
            if (lower.Contains("deleted_client")) return "Esta conta nao esta mais disponivel no Google.";
            if (lower.Contains("unauthorized") || lower.Contains("invalid_token") || lower.Contains("invalid credentials"))
                return "A conexao com o Google expirou. Tente sincronizar de novo.";
            if (lower.Contains("storagequota") || lower.Contains("quota"))
                return "O Google Drive da conta esta sem espaco para esta parte do Jaci.";
            if (lower.Contains("timeout") || lower.Contains("tempo esgotado")) return text;
            if (text.Length == 0) return "Nao foi possivel concluir a conexao com o Google.";
            return text;
        }

        private static string CleanId(string sessionId)
        {
            return string.IsNullOrWhiteSpace(sessionId) ? "" : sessionId.Trim().ToLowerInvariant();
        }

        private static string QueryValue(string url, string key)
        {
            try
            {
                int q = url.IndexOf('?');
                if (q < 0) return "";
                string query = url.Substring(q + 1);
                foreach (string part in query.Split('&'))
                {
                    int eq = part.IndexOf('=');
                    string name = eq >= 0 ? part.Substring(0, eq) : part;
                    if (!string.Equals(Uri.UnescapeDataString(name), key, StringComparison.OrdinalIgnoreCase)) continue;
                    return eq >= 0 ? Uri.UnescapeDataString(part.Substring(eq + 1).Replace("+", " ")) : "";
                }
            }
            catch { }
            return "";
        }

        private static string DictText(Dictionary<string, object> data, string key)
        {
            object value;
            if (data == null || !data.TryGetValue(key, out value) || value == null) return "";
            return Convert.ToString(value);
        }

        private static long DictLong(Dictionary<string, object> data, string key)
        {
            object value;
            if (data == null || !data.TryGetValue(key, out value) || value == null) return 0;
            try { return Convert.ToInt64(value); } catch { return 0; }
        }

        private static bool DictBool(Dictionary<string, object> data, string key)
        {
            object value;
            if (data == null || !data.TryGetValue(key, out value) || value == null) return false;
            try { return Convert.ToBoolean(value); } catch { return false; }
        }

        private static long NowMs()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        }

        private static string NowIso()
        {
            return DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'");
        }

        private static string OkJson()
        {
            return "{\"ok\":true}";
        }

        private static string WorkingJson()
        {
            return "{\"state\":\"working\"}";
        }

        private static string TokenJson(string token, string email)
        {
            Dictionary<string, object> result = new Dictionary<string, object>();
            result["state"] = "ok";
            result["ok"] = true;
            result["token"] = token ?? "";
            result["email"] = email ?? "";
            return new JavaScriptSerializer().Serialize(result);
        }

        private static string ErrorJson(string message)
        {
            Dictionary<string, object> result = new Dictionary<string, object>();
            result["state"] = "error";
            result["ok"] = false;
            result["error"] = message ?? "";
            return new JavaScriptSerializer().Serialize(result);
        }
    }
}
