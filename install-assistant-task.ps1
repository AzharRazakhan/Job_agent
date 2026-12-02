$ErrorActionPreference = 'Stop'
$assistantWorkspace = $PSScriptRoot
$assistantNode = (Get-Command node.exe -ErrorAction Stop).Source
$assistantControl = Join-Path $assistantWorkspace 'assistant-control.js'
if (!(Test-Path -LiteralPath $assistantControl)) { throw 'Assistant launcher not found.' }
$assistantAction = New-ScheduledTaskAction -Execute $assistantNode -Argument ('"' + $assistantControl + '" start') -WorkingDirectory $assistantWorkspace
$assistantTrigger = New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
$assistantPrincipal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'JobAgentAssistant' -Action $assistantAction -Trigger $assistantTrigger -Principal $assistantPrincipal -Description 'Start the local job assistant after Windows login.' -Force | Out-Null
Write-Output 'Installed JobAgentAssistant for the current user. It starts after Windows login, not while the PC is off.'
