# Signs the Android app, and makes its key the first time. The owner runs this and types the password. It is not kept anywhere.
param(
  [string]$KeyFolder = "$HOME\bird-care-app-key",
  # The proof on the website. When it is there, a key was made before.
  [string]$Proof = "$PSScriptRoot\..\public\app\assetlinks.json",
  [string]$Tools = $(if ($env:ANDROID_TOOLS) { $env:ANDROID_TOOLS } else { "$HOME\android-tools" })
)
$ErrorActionPreference = 'Stop'
$java = "$Tools\jdk\jdk-17.0.21.1+2\bin"
$app = "$Tools\bird-care-unsigned.apk"
$signed = "$Tools\bird-care-signed.apk"
$key = "$KeyFolder\bird-care.keystore"
function Stop-Kindly([string]$text) { Write-Host ''; Write-Host $text -ForegroundColor Red; exit 1 }

if (-not (Test-Path $app)) { Stop-Kindly 'The app has not been made yet. Ask Claude to make it first.' }
$new = -not (Test-Path $key)
if ($new -and (Test-Path $Proof)) { Stop-Kindly "Your key is missing. Copy the folder from your USB stick back to $KeyFolder, and run this again. Do not make a new key: phones would refuse the app." }

if ($new) {
  New-Item -ItemType Directory -Force $KeyFolder | Out-Null
  Write-Host ''
  Write-Host 'STEP 1 of 2: choose a password for your key (6 letters or more), and type it twice.' -ForegroundColor Green
  Write-Host 'Nothing shows while you type. That is normal. Press Enter after each time.'
  Write-Host ''
  # The name can be read by anyone who has the app, so it is only the name of the game.
  & "$java\keytool.exe" -genkeypair -keystore $key -alias bird-care -keyalg RSA -keysize 2048 -validity 10950 -storetype PKCS12 -dname 'CN=Bird Care'
  if ($LASTEXITCODE -or -not (Test-Path $key)) { Stop-Kindly 'No key was made. Please run this again.' }
}
Write-Host ''
Write-Host "STEP 2 of 2: type the password of your key to sign $(Get-Content "$Tools\bird-care-version.txt")." -ForegroundColor Green
Write-Host 'After a wrong password a lot of text appears. Nothing is broken then: just run this again.'
Write-Host ''
if (Test-Path $signed) { Remove-Item $signed }
& "$java\java.exe" -jar "$Tools\sdk\build-tools\36.1.0\lib\apksigner.jar" sign --ks $key --ks-key-alias bird-care --v4-signing-enabled false --out $signed $app
if ($LASTEXITCODE -or -not (Test-Path $signed)) { Stop-Kindly 'The app was not signed. Was the password right? Please run this again.' }
Write-Host ''
Write-Host 'Done. The app is signed.' -ForegroundColor Green
if (-not (Test-Path $Proof)) { Write-Host "Now copy this folder to a USB stick, and keep the password safe: $KeyFolder" -ForegroundColor Green }
Write-Host 'Then tell Claude that it is done.'
