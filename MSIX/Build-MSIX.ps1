# Rebuild do pacote MSIX do Jaci.
# Uso: powershell -ExecutionPolicy Bypass -File Build-MSIX.ps1
$ErrorActionPreference = 'Stop'
$root    = 'C:\APPS\Jaci'
$proto   = Join-Path $root 'prototipo'
$msix    = Join-Path $root 'MSIX'
$staging = Join-Path $msix 'staging'
$www     = Join-Path $staging 'www'
$sdkBin  = 'C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64'
$version = '0.1.1.15'
$appVersion = '0.1.1.15'
$outDir  = Join-Path $root 'entregas\windows'
$out     = Join-Path $outDir "Jaci_${version}_x64.msix"
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Copy-WebView2([string]$from) {
  Copy-Item (Join-Path $from 'Microsoft.Web.WebView2.Core.dll') $staging -Force
  Copy-Item (Join-Path $from 'Microsoft.Web.WebView2.WinForms.dll') $staging -Force
  Copy-Item (Join-Path $from 'WebView2Loader.dll') $staging -Force
}

New-Item -ItemType Directory -Force -Path $outDir | Out-Null
New-Item -ItemType Directory -Force -Path $www | Out-Null
if (Test-Path $www) { Remove-Item $www -Recurse -Force }
New-Item -ItemType Directory -Force -Path $www | Out-Null
Copy-Item (Join-Path $proto '*') $www -Recurse -Force

# Dados pessoais reais NUNCA entram no pacote.
$real = Join-Path $www 'js\data-people-large.js'
if (Test-Path $real) { Remove-Item $real -Force }
$stub = @'
'use strict';
/* Pacote instalado: a base real do SISS fica neste computador e nao acompanha o MSIX.
   A interface le a base salva pelo host (GetSissBase) antes da primeira tela. */
var LARGE_BASE_META = (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && LARGE_BASE_META.total > 0)
  ? LARGE_BASE_META
  : { total: 0, real: false, packaged: true, note: 'Base real fora do pacote.' };
var LARGE_PATIENTS_COMPACT = (typeof LARGE_PATIENTS_COMPACT !== 'undefined' && Array.isArray(LARGE_PATIENTS_COMPACT))
  ? LARGE_PATIENTS_COMPACT
  : [];
'@
[System.IO.File]::WriteAllText($real, $stub, $utf8)

# A previa local das agendas reais tambem fica fora do pacote.
$sissAgenda = Join-Path $www 'js\data-agenda-siss.js'
if (Test-Path $sissAgenda) { Remove-Item $sissAgenda -Force }
$agendaStub = @'
'use strict';
/* Pacote instalado: a previa local das agendas reais fica fora do MSIX. */
const SISS_AGENDA_EVENTS = [];
'@
[System.IO.File]::WriteAllText($sissAgenda, $agendaStub, $utf8)

# A lista real de quem tem agenda (nomes de profissionais) tambem fica fora.
$sissPros = Join-Path $www 'js\data-agenda-profissionais.js'
$prosStub = @'
'use strict';
/* Pacote instalado: a lista real de profissionais com agenda fica fora do
   MSIX. A descoberta e feita de novo no SissOnline deste computador. */
const SISS_AGENDA_PROFESSIONALS = [];
const SISS_AGENDA_META = null;
'@
[System.IO.File]::WriteAllText($sissPros, $prosStub, $utf8)

# O territorio da equipe acompanha o pacote: nomes completos e ruas fazem
# parte da planilha publica da unidade, nao sao dados de paciente.
# (Nada de base de pacientes entra no MSIX.)

# Carimba a versao no rodape (o host tambem informa em tempo de execucao).
$indexPath = Join-Path $www 'index.html'
$html = [System.IO.File]::ReadAllText($indexPath, $utf8)
$html = [regex]::Replace($html, '(id="app-version">Vers[^<]*?)[0-9]+(?:\.[0-9]+){2,3}', '${1}' + $appVersion)
[System.IO.File]::WriteAllText($indexPath, $html, $utf8)

# O manifesto e a fonte da versao instalada.
$manifestPath = Join-Path $staging 'AppxManifest.xml'
$manifest = [System.IO.File]::ReadAllText($manifestPath, $utf8)
$manifest = [regex]::Replace($manifest, '(?m)^(\s*Version=")[0-9.]+(")',
    { param($m) $m.Groups[1].Value + $version + $m.Groups[2].Value })
[System.IO.File]::WriteAllText($manifestPath, $manifest, $utf8)

# WebView2: reutiliza os binarios ja validados no Caderno de Cuidado.
Copy-WebView2 'C:\APPS\Caderno de Cuidado\MSIX\staging'

# Ponte do SissOnline: compila a MESMA fonte do Acompanhamento de Consultas
# (net48) e copia a DLL para o pacote.
Push-Location (Join-Path $msix 'siss')
& dotnet build -c Release -v q
if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'Falha ao compilar JaciSiss' }
Pop-Location
Copy-Item (Join-Path $msix 'siss\bin\Release\net48\JaciSiss.dll') $staging -Force

# Motor de preenchimento de visitas: c�digo absorvido pelo Jaci.
# A janela de lan�amento o injeta na sess�o do SissOnline.
Copy-Item (Join-Path $msix 'lancamento\motor.js') $staging -Force

# Motor do WhatsApp (absorvido do Avisador CF2A): o gateway Go viaja
# apenas no pacote x64. Sem ele, a pagina mostra o recurso indisponivel.
$gateway = 'C:\APPS\Avisador de consultas CF2A\gateway-wa\gateway-wa.exe'
if (-not (Test-Path $gateway)) { throw 'gateway-wa.exe nao encontrado' }
Copy-Item $gateway $staging -Force

# Nunca empacotar cache/cookies do WebView2.
$wvData = Join-Path $staging 'Jaci.exe.WebView2'
if (Test-Path $wvData) { Remove-Item $wvData -Recurse -Force }

# ---------------------------------------------------------------- 7. Contas do Google
# Cada parte do Jaci usa o cliente OAuth Desktop do programa que ja guarda
# aquele conteudo. O arquivo gerado abaixo entra no pacote, mas nunca no Git.
# Segredos nao aparecem no codigo, no manual nem na interface.
$oauthDir = 'C:\APPS\ID.OAuth'
$googleSpecs = @(
  @{ id = 'agenda';    project = 'horizonte-de-cuidado';            file = 'C:\APPS\Horizonte de Cuidado\msix\google-client.json' },
  @{ id = 'cadastros'; project = 'project-867de143-bc3d-4510-bc3';  file = '' },
  @{ id = 'grupos';    project = 'cadernodecuidado';                file = 'C:\APPS\Caderno de Cuidado\MSIX\staging\google-client.json' },
  @{ id = 'avisos';    project = 'avisadorcf2a-513720';             file = '' },
  @{ id = 'guias';     project = 'project-867de143-bc3d-4510-bc3';  file = '' },
  @{ id = 'gestao';    project = 'redimensionamento-enfermagem';    file = 'C:\APPS\Dimensionamento de enfemagem\msix\staging\google-client.json' }
)
function Read-GoogleClient([string]$path) {
  $j = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
  $node = $j.installed
  if (-not $node) { $node = $j.web }
  if (-not $node) { return $null }
  if (-not $node.client_id -or -not $node.client_secret) { return $null }
  return @{ client_id = $node.client_id; client_secret = $node.client_secret }
}
$googleClients = @{}
foreach ($spec in $googleSpecs) {
  $found = $null
  if ($spec.file -and (Test-Path $spec.file)) { $found = Read-GoogleClient $spec.file }
  if (-not $found -and (Test-Path $oauthDir)) {
    $candidates = Get-ChildItem -LiteralPath $oauthDir -File -Filter 'client_secret_*.json' -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending
    foreach ($candidate in $candidates) {
      try {
        $j = Get-Content -LiteralPath $candidate.FullName -Raw | ConvertFrom-Json
        $node = $j.installed
        if (-not $node) { continue }
        if ($node.project_id -ne $spec.project) { continue }
        if (@($node.redirect_uris) -notcontains 'http://localhost') { continue }
        if (-not $node.client_id -or -not $node.client_secret) { continue }
        $found = @{ client_id = $node.client_id; client_secret = $node.client_secret }
        break
      } catch { }
    }
  }
  if ($found) { $googleClients[$spec.id] = $found }
  else { Write-Host "Google: cliente de $($spec.id) nao encontrado; a sessao fica sem login." -ForegroundColor Yellow }
}
if ($googleClients.Count -gt 0) {
  $googleJson = $googleClients | ConvertTo-Json -Depth 4
  [System.IO.File]::WriteAllText((Join-Path $staging 'google-clients.json'), $googleJson, $utf8)
  Write-Host "Google: $($googleClients.Count) clientes OAuth incluiram o login por conta." -ForegroundColor Yellow
}

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /target:winexe /platform:x64 `
  /out:"$staging\Jaci.exe" `
  /win32manifest:"$msix\src\app.manifest" `
  /win32icon:"$msix\src\Jaci.ico" `
  /reference:"$staging\Microsoft.Web.WebView2.WinForms.dll" `
  /reference:"$staging\Microsoft.Web.WebView2.Core.dll" `
  /reference:"$staging\JaciSiss.dll" `
  /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.dll `
  /reference:System.Security.dll `
  /reference:System.Web.Extensions.dll `
  "$msix\src\Launcher.cs" "$msix\src\Lancamento.cs" "$msix\src\GoogleSessions.cs"
if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o Launcher.cs' }
Copy-Item (Join-Path $msix 'src\Jaci.exe.config') (Join-Path $staging 'Jaci.exe.config') -Force

& "$sdkBin\makeappx.exe" pack /d $staging /p $out /nv /o
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o MSIX' }

# Assinatura: reutiliza um certificado de desenvolvimento que JA esteja em
# LocalMachine\TrustedPeople (sideload sem pedir elevacao a cada build).
# Se nenhum estiver disponivel, tenta o devcert.pfx do projeto.
$thumb = $null
foreach ($candidate in @('93F250E24074A804684F9E390D36DBB662DF27AF','28C1FE09DEE3FEAD24B8E25D4AC0E7B160CF9500')) {
  $cert = Get-ChildItem Cert:\CurrentUser\My -ErrorAction SilentlyContinue | Where-Object { $_.Thumbprint -eq $candidate -and $_.HasPrivateKey }
  if (-not $cert) { continue }
  $trusted = Get-ChildItem Cert:\LocalMachine\TrustedPeople -ErrorAction SilentlyContinue | Where-Object { $_.Thumbprint -eq $candidate }
  if ($trusted) { $thumb = $candidate; break }
}
if ($thumb) {
  & "$sdkBin\signtool.exe" sign /fd SHA256 /sha1 $thumb $out
} else {
  # O .pfx e a senha nunca entram no repositorio. O build de teste usa o
  # certificado instalado em CurrentUser\My; para o pacote da loja, a
  # Microsoft reassina e o upload nao exige este passo.
  throw 'Nenhum certificado de teste confiavel encontrado. Instale o .cer em TrustedPeople ou use o certificado de assinatura da loja.'
}
if ($LASTEXITCODE -ne 0) { throw 'Falha ao assinar o MSIX' }
Write-Host "OK: $out" -ForegroundColor Green








