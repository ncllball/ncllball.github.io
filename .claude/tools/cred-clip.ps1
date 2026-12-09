# Copies one NCLL login value from the repo's .env to the clipboard without printing it.
# Used by Claude to sign in to NCLL accounts (paste with Ctrl+V, then run with -Clear).
#   pwsh -File .claude/tools/cred-clip.ps1 NCLL_COMMS_PASSWORD
#   pwsh -File .claude/tools/cred-clip.ps1 -Clear
param(
  [string]$Name,
  [switch]$Clear
)
if ($Clear) { Set-Clipboard -Value ' '; 'clipboard cleared'; exit 0 }
if ($Name -notmatch '^((NCLL|SC|LL)_[A-Z0-9_]*|GAMECHANGER_NCLL_)(EMAIL|PASSWORD)$') {   # GAMECHANGER_NCLL = registrar@'s GC login (John OK 12/9)
  Write-Error "Only *_EMAIL / *_PASSWORD keys starting NCLL_, SC_ or LL_ (or GAMECHANGER_NCLL_) are allowed."; exit 1
}
$envFile = Join-Path $PSScriptRoot '..\..\.env'
$line = Get-Content $envFile | Where-Object { $_ -match "^$Name=" } | Select-Object -First 1
if (-not $line) { Write-Error "$Name not found in .env"; exit 1 }
$v = $line.Substring($line.IndexOf('=') + 1).Trim().Trim('"').Trim("'")
Set-Clipboard -Value $v
"copied $Name to clipboard ($($v.Length) chars)"
