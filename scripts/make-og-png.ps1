# 블로그 표지 SVG → PNG 사본 (카카오톡 등 링크 미리보기용). public/blog/cover-*.svg 와 인자로 준 SVG 를 public/blog/og/ 에 1200x630 PNG 로 만든다.
#   실행: powershell -File scripts/make-og-png.ps1 [추가.svg ...]
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Edge 를 찾지 못했습니다' }
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root 'public\blog\og'; New-Item -ItemType Directory -Force $out | Out-Null
$tmp = Join-Path $env:TEMP 'og-png'; New-Item -ItemType Directory -Force $tmp | Out-Null
$files = @(Get-ChildItem (Join-Path $root 'public\blog\cover-*.svg')) + @($args | ForEach-Object { Get-Item $_ })
foreach ($f in $files) {
  $png = Join-Path $out ($f.BaseName + '.png')
  $html = Join-Path $tmp ($f.BaseName + '.html')
  $svg = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  [IO.File]::WriteAllText($html, "<!doctype html><meta charset='utf-8'><style>html,body{margin:0;background:#0f1f3d}svg{display:block;width:1200px;height:630px}</style>$svg", (New-Object Text.UTF8Encoding $false))
  & $edge --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 "--screenshot=$png" "file:///$($html -replace '\\','/')" 2>$null | Out-Null
  Start-Sleep -Milliseconds 300
  if (Test-Path $png) { "OK  $($f.Name) -> og/$($f.BaseName).png ($([int]((Get-Item $png).Length/1024)) KB)" } else { "FAIL $($f.Name)" }
}
