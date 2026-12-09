# Gera os assets do MSIX em PNG a partir da identidade do Jaci.
# Uso: powershell -ExecutionPolicy Bypass -File make-assets.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$dir = Join-Path $PSScriptRoot 'staging\Assets'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

function Brush($hex) { New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($hex)) }

function New-Icon([int]$w, [int]$h, [string]$name) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#F6F1E7'))
  $side = [Math]::Min($w, $h)
  $pad = [int]($side * 0.12)
  $g.FillEllipse((Brush '#174A3A'), $pad, $pad, $side - 2 * $pad, $side - 2 * $pad)
  $fontSize = [float]($side * 0.44)
  $font = New-Object System.Drawing.Font('Georgia', $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = 'Center'
  $fmt.LineAlignment = 'Center'
  $rect = New-Object System.Drawing.RectangleF(0, ($side * 0.02), $w, $h)
  $g.DrawString('J', $font, (Brush '#F6F1E7'), $rect, $fmt)
  $g.Dispose()
  $bmp.Save((Join-Path $dir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

function New-Wide([int]$w, [int]$h, [string]$name) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#174A3A'))
  $side = [int]($h * 0.62)
  $cx = [int]($w * 0.16)
  $cy = [int](($h - $side) / 2)
  $g.FillEllipse((Brush '#F6F1E7'), $cx, $cy, $side, $side)
  $font = New-Object System.Drawing.Font('Georgia', [float]($side * 0.56), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = 'Center'
  $fmt.LineAlignment = 'Center'
  $g.DrawString('J', $font, (Brush '#174A3A'), (New-Object System.Drawing.RectangleF($cx, $cy, $side, $side)), $fmt)
  $title = New-Object System.Drawing.Font('Georgia', [float]($h * 0.30), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $sub = New-Object System.Drawing.Font('Segoe UI', [float]($h * 0.10), [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $g.DrawString('Jaci', $title, (Brush '#F6F1E7'), [float]($cx + $side + $h * 0.10), [float]($h * 0.26))
  $g.DrawString('cuidado no territorio', $sub, (Brush '#D9C9A8'), [float]($cx + $side + $h * 0.12), [float]($h * 0.58))
  $g.Dispose()
  $bmp.Save((Join-Path $dir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-Icon 44 44 'Square44x44Logo.png'
New-Icon 150 150 'Square150x150Logo.png'
New-Icon 50 50 'StoreLogo.png'
New-Wide 310 150 'Wide310x150Logo.png'
New-Wide 620 300 'SplashScreen.png'
Write-Host "Assets gerados em $dir"
