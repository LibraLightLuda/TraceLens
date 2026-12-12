$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
if (!(Test-Path -LiteralPath 'node_modules')) { npm.cmd ci; if ($LASTEXITCODE) {throw "npm ci failed"} }
npm.cmd run models
if ($LASTEXITCODE) { throw "Model verification failed" }
npm.cmd run build
if ($LASTEXITCODE) { throw "Build failed" }
node --env-file-if-exists=.env server.mjs
