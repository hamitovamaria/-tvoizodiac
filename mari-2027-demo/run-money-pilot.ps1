$Host.UI.RawUI.WindowTitle = 'Mari AI - OpenAI API key'
$previousKey = [Environment]::GetEnvironmentVariable('OPENAI_API_KEY', 'Process')
$secret = Read-Host 'OpenAI API key (hidden input)' -AsSecureString
if ($secret.Length -eq 0) { throw 'No API key entered.' }
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $env:OPENAI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    & node (Join-Path $PSScriptRoot 'money-pilot.cjs')
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secret.Dispose()
    [Environment]::SetEnvironmentVariable('OPENAI_API_KEY', $previousKey, 'Process')
}
