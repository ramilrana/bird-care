# Makes the secret of the account server. The owner runs it. The secret goes to a file and to the clipboard, and is never shown.
param([string]$Name = 'trial', [string]$Folder = "$HOME\bird-care-server-key", [switch]$New)
$ErrorActionPreference = 'Stop'
if ($Name -notin 'trial', 'real') { Write-Host 'The name is trial or real.' -ForegroundColor Red; exit 1 }
$file = "$Folder\$Name.txt"
if (Test-Path $file) {
  if (([System.IO.File]::ReadAllText($file)).Trim() -notmatch '^[0-9a-f]{64}$') {
    Write-Host "The file $file is damaged. Take the copy from your USB stick, and do not make a new secret: that would lock all accounts." -ForegroundColor Red
    exit 1
  }
  Write-Host 'The secret that was made before is used.' -ForegroundColor Green
} else {
  if ($Name -eq 'real' -and -not $New) {
    Write-Host 'There is no secret for real players on this laptop. If accounts are online already, take it from your USB stick: a new one locks all of them.' -ForegroundColor Yellow
    Write-Host 'Only if this is the very first time, run it again with -New at the end.'
    exit 1
  }
  New-Item -ItemType Directory -Force $Folder | Out-Null
  $bytes = New-Object byte[] 32
  $chance = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $chance.GetBytes($bytes)
  $chance.Dispose()
  [System.IO.File]::WriteAllText($file, (-join ($bytes | ForEach-Object { $_.ToString('x2') })))
  Write-Host 'A new secret was made.' -ForegroundColor Green
}
Set-Clipboard -Value ([System.IO.File]::ReadAllText($file)).Trim()
Write-Host 'It is on your clipboard now. Paste it at Cloudflare with Ctrl + V, and nowhere else.'
Write-Host "Copy this folder to your USB stick, beside the key of the app: $Folder"
Write-Host 'Afterwards copy any other word, so that the secret leaves the clipboard. If you use the clipboard history (Windows key + V), delete it there too.'
