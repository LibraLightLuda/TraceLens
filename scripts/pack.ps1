$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
npm.cmd run build:static
if ($LASTEXITCODE) { throw 'Build failed' }
npm.cmd test
if ($LASTEXITCODE) { throw 'Unit checks failed' }
python scripts/static-zip.py
if ($LASTEXITCODE) { throw 'Archive checks failed' }
node tests/package.mjs
if ($LASTEXITCODE) { throw 'Package validation failed' }
