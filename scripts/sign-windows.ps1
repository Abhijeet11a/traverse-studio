# Run from the repository root after npm ci, under the key owner's account.
$ErrorActionPreference = 'Stop'
$signRoot = Join-Path $env:LOCALAPPDATA 'Traverse\Signing'
$store = Join-Path $signRoot 'traverse-upload.p12'
if (!(Test-Path -LiteralPath $store -PathType Leaf)) { throw 'Missing upload keystore.' }
$protected = Get-Content -LiteralPath (Join-Path $signRoot 'upload.dpapi') | ConvertTo-SecureString
npm.cmd test
if ($LASTEXITCODE) { throw 'Tests failed.' }
npm.cmd run app:android
if ($LASTEXITCODE) { throw 'Android sync failed.' }
$before = @{}
foreach ($key in 'TRAVERSE_STORE_FILE','TRAVERSE_STORE_PASSWORD','TRAVERSE_KEY_ALIAS','TRAVERSE_KEY_PASSWORD') {
    $before[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
}
try {
    $env:TRAVERSE_STORE_FILE = $store
    $env:TRAVERSE_KEY_ALIAS = 'traverse-upload'
    $env:TRAVERSE_STORE_PASSWORD = [Net.NetworkCredential]::new('', $protected).Password
    $env:TRAVERSE_KEY_PASSWORD = $env:TRAVERSE_STORE_PASSWORD
    node scripts/android.mjs signed
    if ($LASTEXITCODE) { throw 'Android signing failed.' }
} finally {
    foreach ($key in $before.Keys) {
        [Environment]::SetEnvironmentVariable($key, $before[$key], 'Process')
    }
    $protected.Dispose()
}
