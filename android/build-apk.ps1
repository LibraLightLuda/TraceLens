$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
function Assert-TraceStep([string]$step){
 if ($LASTEXITCODE -ne 0) {throw "$step failed with code $LASTEXITCODE"}
}
if (!(Test-Path -LiteralPath 'node_modules')) {npm.cmd ci; Assert-TraceStep 'npm ci'}
npm.cmd run models
Assert-TraceStep 'Model integrity'
npm.cmd run build
Assert-TraceStep 'Web build'
$keys=Join-Path $env:USERPROFILE '.android\TraceLens'
$store=Join-Path $keys 'release.p12'
$credential=Join-Path $keys 'password.dpapi'
New-Item -ItemType Directory -Force -Path $keys,artifacts | Out-Null
if ((Test-Path $store) -xor (Test-Path $credential)){throw 'Restore the missing signing key or DPAPI credential. Do not overwrite existing credentials.'}
try {
 if (!(Test-Path $store)){
  $random=New-Object byte[] 36
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($random)
  $env:TRACELENS_SIGN_PASSWORD=[Convert]::ToBase64String($random)
  ConvertTo-SecureString $env:TRACELENS_SIGN_PASSWORD -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $credential
  & keytool.exe -genkeypair -storetype PKCS12 -keystore $store -alias tracelens -storepass:env TRACELENS_SIGN_PASSWORD -keypass:env TRACELENS_SIGN_PASSWORD -keyalg RSA -keysize 3072 -validity 10950 -dname 'CN=TraceLens Release' -noprompt
  Assert-TraceStep 'Signing key'
 } else {
  $secure=Get-Content -LiteralPath $credential | ConvertTo-SecureString
  $env:TRACELENS_SIGN_PASSWORD=([System.Net.NetworkCredential]::new('tracelens',$secure)).Password
 }
 $env:TRACELENS_KEYSTORE=$store
 Push-Location android
 try {
  .\gradlew.bat :app:assembleRelease :app:testDebugUnitTest :app:lintRelease --console=plain
  Assert-TraceStep 'Gradle'
 }finally{Pop-Location}
}finally{
 $env:TRACELENS_SIGN_PASSWORD=$null
 $env:TRACELENS_KEYSTORE=$null
}
$apk=Join-Path (Get-Location).Path 'artifacts\TraceLens-Android-v1.0.0.apk'
Copy-Item -LiteralPath android/app/build/outputs/apk/release/app-release.apk -Destination $apk -Force
$tools=Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
& "$tools\apksigner.bat" verify --verbose --print-certs $apk
Assert-TraceStep 'Signature'
& "$tools\zipalign.exe" -c -P 16 4 $apk
Assert-TraceStep 'Alignment'
$hash=(Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash
$hash+'  '+(Split-Path -Leaf $apk) | Set-Content -Encoding ascii -LiteralPath ($apk+'.sha256')
Write-Output "$apk  SHA256 $hash"
