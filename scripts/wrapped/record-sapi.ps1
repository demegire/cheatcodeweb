# Record every rap text in a manifest (render-rap.py --list) with a Windows SAPI voice,
# the engine Firefox on Windows speaks with, at each rate in the manifest.
#   powershell -ExecutionPolicy Bypass -File record-sapi.ps1 [-Manifest manifest.json] [-Out clips] [-Voice "Microsoft David"] [-Pitch -2]
# Writes <Out>\NNNN_r<rate>.wav (22 kHz 16-bit mono) plus a copy of the manifest, and
# zips it all to <Out>.zip. -Pitch -2 matches the story's pitch 0.75 (Firefox maps Web
# Speech pitch p to SAPI absmiddle 10p - 10, rounded toward zero).
param([string]$Manifest = 'manifest.json', [string]$Out = 'clips', [string]$Voice = 'Microsoft David', [int]$Pitch = -2)
$ErrorActionPreference = 'Stop'
$json = Get-Content -Raw -Encoding UTF8 $Manifest
$m = $json | ConvertFrom-Json
New-Item -ItemType Directory -Force $Out | Out-Null
$outDir = (Resolve-Path $Out).Path
[IO.File]::WriteAllText((Join-Path $outDir 'manifest.json'), $json, (New-Object Text.UTF8Encoding $false))

$sp = New-Object -ComObject SAPI.SpVoice
$v = $null
foreach ($t in $sp.GetVoices()) { if ($t.GetDescription() -like "$Voice*") { $v = $t; break } }
if (-not $v) {
  $names = foreach ($t in $sp.GetVoices()) { $t.GetDescription() }
  throw "No SAPI voice named '$Voice'. Installed: $($names -join ', ')"
}
$sp.Voice = $v
$fmt = New-Object -ComObject SAPI.SpAudioFormat
$fmt.Type = 22  # SAFT22kHz16BitMono

for ($n = 0; $n -lt $m.texts.Count; $n++) {
  $text = [Security.SecurityElement]::Escape($m.texts[$n])
  foreach ($r in $m.rates) {
    $fs = New-Object -ComObject SAPI.SpFileStream
    $fs.Format = $fmt
    $fs.Open((Join-Path $outDir ('{0:D4}_r{1}.wav' -f $n, $r)), 3)  # SSFMCreateForWrite
    $sp.AudioOutputStream = $fs
    $sp.Rate = $r
    [void]$sp.Speak("<pitch absmiddle=`"$Pitch`">$text</pitch>", 8)  # SVSFIsXML
    $fs.Close()
  }
  Write-Host ('{0}/{1} {2}' -f ($n + 1), $m.texts.Count, $m.texts[$n])
}
Compress-Archive -Force -Path (Join-Path $outDir '*') -DestinationPath "$outDir.zip"
Write-Host "Done: $outDir.zip"
