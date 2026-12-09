Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$title = 'Mari AI - OpenAI API key'
$form = New-Object System.Windows.Forms.Form
$form.Text = $title
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.ClientSize = New-Object System.Drawing.Size(490, 170)
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.TopMost = $true

$label = New-Object System.Windows.Forms.Label
$label.SetBounds(18, 18, 454, 40)
$label.Text = 'Paste the NEW OpenAI secret key in this password field and select Start test.'
$form.Controls.Add($label)

$field = New-Object System.Windows.Forms.TextBox
$field.SetBounds(18, 59, 454, 28)
$field.UseSystemPasswordChar = $true
$form.Controls.Add($field)

$notice = New-Object System.Windows.Forms.Label
$notice.SetBounds(18, 91, 454, 24)
$form.Controls.Add($notice)

$cancelButton = New-Object System.Windows.Forms.Button
$cancelButton.Text = 'Cancel'
$cancelButton.DialogResult = 'Cancel'
$cancelButton.SetBounds(274, 124, 92, 30)
$form.CancelButton = $cancelButton
$form.Controls.Add($cancelButton)

$startButton = New-Object System.Windows.Forms.Button
$startButton.Text = 'Start test'
$startButton.SetBounds(374, 124, 98, 30)
$startButton.Add_Click({
    if ($field.Text.Trim() -notmatch '^sk-\S+$') {
        $notice.Text = 'Use the full secret key copied from API Keys.'
        return
    }
    $form.DialogResult = 'OK'
})
$form.AcceptButton = $startButton
$form.Controls.Add($startButton)
$form.Add_Shown({ $field.Focus() })

$previousKey = [Environment]::GetEnvironmentVariable('OPENAI_API_KEY', 'Process')
try {
    if ($form.ShowDialog() -ne 'OK') { return }
    $env:OPENAI_API_KEY = $field.Text.Trim()
    $field.Clear()
    & node (Join-Path $PSScriptRoot 'money-pilot.cjs')
    if ($LASTEXITCODE -eq 0) {
        [void][System.Windows.Forms.MessageBox]::Show('Both test journals are ready. Return to the Codex chat.', $title)
    } else {
        [void][System.Windows.Forms.MessageBox]::Show('The test stopped. Return to the Codex chat for the status.', $title)
    }
} finally {
    $field.Clear()
    $form.Dispose()
    [Environment]::SetEnvironmentVariable('OPENAI_API_KEY', $previousKey, 'Process')
}
