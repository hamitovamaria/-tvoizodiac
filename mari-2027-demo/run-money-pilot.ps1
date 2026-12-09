param([string]$BegetModel)

$provider = 'openai'
$keyVariable = 'OPENAI_API_KEY'
if ($BegetModel) {
    $provider = 'beget'
    $keyVariable = 'BEGET_API_KEY'
}

$Host.UI.RawUI.WindowTitle = "Mari AI - $provider API key"
$previousKey = [Environment]::GetEnvironmentVariable($keyVariable, 'Process')
$previousProvider = $env:MARI_JOURNAL_PROVIDER
$previousBegetModel = $env:BEGET_MODEL
$secret = Read-Host "$provider API key (hidden input)" -AsSecureString
if ($secret.Length -eq 0) { throw 'No API key entered.' }
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    [Environment]::SetEnvironmentVariable($keyVariable, [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer), 'Process')
    $env:MARI_JOURNAL_PROVIDER = $provider
    if ($BegetModel) { $env:BEGET_MODEL = $BegetModel }
    & node (Join-Path $PSScriptRoot 'money-pilot.cjs')
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secret.Dispose()
    [Environment]::SetEnvironmentVariable($keyVariable, $previousKey, 'Process')
    $env:MARI_JOURNAL_PROVIDER = $previousProvider
    $env:BEGET_MODEL = $previousBegetModel
}
