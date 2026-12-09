# Gera os assets de listagem da Microsoft Store a partir das capturas reais.
# Uso: powershell -ExecutionPolicy Bypass -File tools/gerar-assets-loja.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$loja = Join-Path $root 'entregas\windows\loja'
$capDir = Join-Path $loja 'capturas'
$artDir = Join-Path $loja 'artes'
New-Item -ItemType Directory -Force -Path $artDir | Out-Null

$cream = [System.Drawing.ColorTranslator]::FromHtml('#F6F1E7')
$paper = [System.Drawing.ColorTranslator]::FromHtml('#FFFDF8')
$green = [System.Drawing.ColorTranslator]::FromHtml('#174A3A')
$green2 = [System.Drawing.ColorTranslator]::FromHtml('#1F5C49')
$gold = [System.Drawing.ColorTranslator]::FromHtml('#D9C9A8')
$ink = [System.Drawing.ColorTranslator]::FromHtml('#25302B')
$muted = [System.Drawing.ColorTranslator]::FromHtml('#67736C')
$clay = [System.Drawing.ColorTranslator]::FromHtml('#B5623F')

function New-Canvas([int]$w, [int]$h, [System.Drawing.Color]$color) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode = 'HighQuality'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear($color)
  return @{ Bitmap = $bmp; Graphics = $g }
}

function Font([string]$name, [float]$size, [string]$style = 'Regular') {
  $s = [System.Drawing.FontStyle]::$style
  return New-Object System.Drawing.Font($name, $size, $s, [System.Drawing.GraphicsUnit]::Pixel)
}

function Draw-Centered([System.Drawing.Graphics]$g, [string]$text, [System.Drawing.Font]$font, [System.Drawing.Brush]$brush, [int]$x, [int]$y, [int]$w, [int]$h) {
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = 'Center'
  $fmt.LineAlignment = 'Center'
  $g.DrawString($text, $font, $brush, (New-Object System.Drawing.RectangleF($x, $y, $w, $h)), $fmt)
}

function Draw-Mark([System.Drawing.Graphics]$g, [int]$cx, [int]$cy, [int]$size, [System.Drawing.Color]$circle, [System.Drawing.Color]$letter) {
  $b = New-Object System.Drawing.SolidBrush($circle)
  $g.FillEllipse($b, $cx, $cy, $size, $size)
  $b.Dispose()
  $f = Font 'Georgia' ([float]($size * 0.52)) 'Bold'
  $br = New-Object System.Drawing.SolidBrush($letter)
  Draw-Centered $g 'J' $f $br $cx $cy $size $size
  $f.Dispose(); $br.Dispose()
}

function Draw-Screenshot([System.Drawing.Graphics]$g, [string]$file, [int]$x, [int]$y, [int]$w, [int]$h, [int]$pad = 6) {
  $img = [System.Drawing.Image]::FromFile($file)
  $card = New-Object System.Drawing.SolidBrush($paper)
  $shadow = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(38, 23, 74, 58))
  $g.FillRectangle($shadow, $x + 6, $y + 8, $w, $h)
  $g.FillRectangle($card, $x, $y, $w, $h)
  $g.DrawImage($img, $x + $pad, $y + $pad, $w - 2 * $pad, $h - 2 * $pad)
  $pen = New-Object System.Drawing.Pen(([System.Drawing.ColorTranslator]::FromHtml('#DDD6C7')), 2)
  $g.DrawRectangle($pen, $x, $y, $w, $h)
  $pen.Dispose(); $card.Dispose(); $shadow.Dispose(); $img.Dispose()
}

function Save([hashtable]$canvas, [string]$name) {
  $canvas.Graphics.Dispose()
  $canvas.Bitmap.Save((Join-Path $artDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $canvas.Bitmap.Dispose()
}

function New-Portrait([int]$w, [int]$h, [string]$shot, [string]$title, [string]$sub, [string]$name) {
  $c = New-Canvas $w $h $cream
  $g = $c.Graphics
  $band = New-Object System.Drawing.SolidBrush($green)
  $g.FillRectangle($band, 0, 0, $w, [int]($h * 0.18))
  $band.Dispose()
  Draw-Mark $g 40 40 96 $cream $green
  $f1 = Font 'Georgia' 52 'Bold'; $b1 = New-Object System.Drawing.SolidBrush($cream)
  $g.DrawString('Jaci', $f1, $b1, 160, 48)
  $f2 = Font 'Segoe UI' 20; $b2 = New-Object System.Drawing.SolidBrush($gold)
  $g.DrawString(('cuidado no territ{0}rio' -f [char]0x00F3), $f2, $b2, 162, 108)
  $f1.Dispose(); $b1.Dispose(); $f2.Dispose(); $b2.Dispose()

  $shotW = $w - 60
  $shotH = [int]($shotW * 768 / 1366)
  $shotY = [int]($h * 0.23)
  Draw-Screenshot $g (Join-Path $capDir $shot) 30 $shotY $shotW $shotH

  $fT = Font 'Georgia' 32 'Bold'; $bT = New-Object System.Drawing.SolidBrush($green)
  $fS = Font 'Segoe UI' 18; $bS = New-Object System.Drawing.SolidBrush($muted)
  $textY = $shotY + $shotH + 34
  $g.DrawString($title, $fT, $bT, 40, $textY)
  $g.DrawString($sub, $fS, $bS, 40, ($textY + 48))
  $fT.Dispose(); $bT.Dispose(); $fS.Dispose(); $bS.Dispose()

  $bulletFont = Font 'Segoe UI' 18
  $bulletBrush = New-Object System.Drawing.SolidBrush($ink)
  $bullets = @('Agenda do SISS por profissional', ('Gestantes, beb{0}s e domiciliados' -f [char]0x00EA), 'Cadastros, visitas e grupos')
  $by = $textY + 110
  foreach ($line in $bullets) {
    $g.DrawString([char]0x2022, $bulletFont, (New-Object System.Drawing.SolidBrush($clay)), 42, $by)
    $g.DrawString($line, $bulletFont, $bulletBrush, 66, $by)
    $by += 34
  }
  $bulletFont.Dispose(); $bulletBrush.Dispose()

  $pillFont = Font 'Segoe UI' 15 'Bold'
  $pillBrush = New-Object System.Drawing.SolidBrush($green)
  $labels = @('local-first', 'Windows 10/11', 'dados no computador')
  $px = 40
  foreach ($label in $labels) {
    $measure = $g.MeasureString($label, $pillFont)
    $pw = [int]$measure.Width + 26
    $g.FillRectangle((New-Object System.Drawing.SolidBrush($paper)), $px, ($h - 150), $pw, 34)
    $g.DrawRectangle((New-Object System.Drawing.Pen(([System.Drawing.ColorTranslator]::FromHtml('#DDD6C7')), 1)), $px, ($h - 150), $pw, 34)
    $g.DrawString($label, $pillFont, $pillBrush, ($px + 13), ($h - 144))
    $px += $pw + 10
  }
  $pillFont.Dispose(); $pillBrush.Dispose()

  $fF = Font 'Segoe UI' 13; $bF = New-Object System.Drawing.SolidBrush($muted)
  $g.DrawString(('Capturas com dados fict{0}cios de demonstra{1}o.' -f [char]0x00ED, ([char]0x00E7 + [char]0x00E3)), $fF, $bF, 40, ($h - 92))
  $fF.Dispose(); $bF.Dispose()
  Save $c $name
}

function New-Square([string]$shot, [string]$name) {
  $c = New-Canvas 1080 1080 $green
  $g = $c.Graphics
  Draw-Mark $g 64 56 104 $cream $green
  $f1 = Font 'Georgia' 64 'Bold'; $b1 = New-Object System.Drawing.SolidBrush($cream)
  $g.DrawString('Jaci', $f1, $b1, 190, 60)
  $f2 = Font 'Segoe UI' 24; $b2 = New-Object System.Drawing.SolidBrush($gold)
  $g.DrawString(('cuidado no territ{0}rio' -f [char]0x00F3), $f2, $b2, 192, 132)
  $f3 = Font 'Georgia' 38 'Bold'; $b3 = New-Object System.Drawing.SolidBrush($cream)
  $g.DrawString(('Uma equipe, um territ{0}rio,' -f [char]0x00F3), $f3, $b3, 64, 230)
  $g.DrawString(('um s{0} lugar.' -f [char]0x00F3), $f3, $b3, 64, 282)
  $f1.Dispose(); $b1.Dispose(); $f2.Dispose(); $b2.Dispose(); $f3.Dispose(); $b3.Dispose()
  Draw-Screenshot $g (Join-Path $capDir $shot) 60 400 960 540
  $f4 = Font 'Segoe UI' 20; $b4 = New-Object System.Drawing.SolidBrush($cream)
  $g.DrawString('Cadastros, agenda, visitas, grupos e listas - no computador da equipe.', $f4, $b4, 64, 990)
  $f4.Dispose(); $b4.Dispose()
  Save $c $name
}

function New-Feature([string]$name) {
  $c = New-Canvas 1024 500 $green
  $g = $c.Graphics
  Draw-Mark $g 64 150 200 $cream $green
  $f1 = Font 'Georgia' 96 'Bold'; $b1 = New-Object System.Drawing.SolidBrush($cream)
  $g.DrawString('Jaci', $f1, $b1, 310, 118)
  $f2 = Font 'Segoe UI' 32; $b2 = New-Object System.Drawing.SolidBrush($gold)
  $g.DrawString(('cuidado no territ{0}rio' -f [char]0x00F3), $f2, $b2, 316, 235)
  $f3 = Font 'Segoe UI' 20; $b3 = New-Object System.Drawing.SolidBrush($cream)
  $g.DrawString(('Cadastros, agenda, visitas e listas em um s{0} programa.' -f [char]0x00F3), $f3, $b3, 66, 385)
  $f1.Dispose(); $b1.Dispose(); $f2.Dispose(); $b2.Dispose(); $f3.Dispose(); $b3.Dispose()
  Save $c $name
}

function New-Banner([string]$name) {
  $c = New-Canvas 1080 80 $green
  $g = $c.Graphics
  Draw-Mark $g 18 12 56 $cream $green
  $f1 = Font 'Georgia' 30 'Bold'; $b1 = New-Object System.Drawing.SolidBrush($cream)
  $g.DrawString('Jaci', $f1, $b1, 88, 18)
  $f2 = Font 'Segoe UI' 18; $b2 = New-Object System.Drawing.SolidBrush($gold)
  $g.DrawString(('cuidado no territ{0}rio | Windows' -f [char]0x00F3), $f2, $b2, 190, 30)
  $f1.Dispose(); $b1.Dispose(); $f2.Dispose(); $b2.Dispose()
  Save $c $name
}

function New-Icon([int]$size, [string]$name) {
  $c = New-Canvas $size $size $cream
  $g = $c.Graphics
  $pad = [int]($size * 0.10)
  $d = $size - 2 * $pad
  $b = New-Object System.Drawing.SolidBrush($green)
  $g.FillEllipse($b, $pad, $pad, $d, $d)
  $b.Dispose()
  $f = Font 'Georgia' ([float]($d * 0.52)) 'Bold'
  $br = New-Object System.Drawing.SolidBrush($cream)
  Draw-Centered $g 'J' $f $br $pad $pad $d $d
  $f.Dispose(); $br.Dispose()
  Save $c $name
}

New-Portrait 720 1080 '02-agenda.png' 'Agenda por profissional' ('Hor{0}rios, cores e vagas no mesmo dia.' -f [char]0x00E1) 'Jaci_9x16_720x1080.png'
New-Portrait 720 1280 '02-agenda.png' 'Agenda por profissional' ('Hor{0}rios, cores e vagas no mesmo dia.' -f [char]0x00E1) 'Jaci_9x16_720x1280.png'
New-Square '02-agenda.png' 'Jaci_1x1_1080x1080.png'
New-Feature 'Jaci_feature_1024x500.png'
New-Banner 'Jaci_1080x80.png'
New-Icon 1080 'Jaci_StoreLogo_1080x1080.png'
New-Icon 512 'Jaci_icon_512.png'
Write-Host "Assets gerados em $artDir"
