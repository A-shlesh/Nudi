<#
  Deploys the Nudi backend to AWS with the same AI and voice settings as backend\.env.

  Reads (never prints) the keys from:
    backend\.env                       Gemini, Groq, ElevenLabs keys, models, AI order and the /ops/ key
    %USERPROFILE%\.nudi\push-keys.env  phone notification keys (tools\generate-push-keys.py)

  Usage (from the repository root, with the AWS CLI configured and SAM CLI installed):
    .\tools\deploy-aws.ps1            build and show the change set, do not apply it
    .\tools\deploy-aws.ps1 -Apply     build and apply it
#>
param([switch]$Apply, [string]$Stack = "nudi", [string]$Region = "ap-southeast-2")
# Not "Stop": Windows PowerShell 5.1 treats SAM's progress messages on stderr as errors.
$ErrorActionPreference = "Continue"
Set-Location (Split-Path $PSScriptRoot -Parent)

function Read-EnvFile([string]$path) {
    $values = @{}
    if (Test-Path $path) {
        foreach ($line in Get-Content $path) {
            if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { $values[$Matches[1]] = $Matches[2].Trim().Trim('"') }
        }
    }
    return $values
}

$envFile = Read-EnvFile "backend\.env"
$push = Read-EnvFile (Join-Path $env:USERPROFILE ".nudi\push-keys.env")
if (-not $push["NUDI_PUSH_PRIVATE_KEY"]) {
    Write-Warning "No push keys found: phone notifications will be off. Run tools\generate-push-keys.py first."
}

# Parameter name in template.yaml -> value. Empty values use the template's default.
$settings = [ordered]@{
    BedrockModelId    = $(if ($envFile["BEDROCK_MODEL_ID"]) { $envFile["BEDROCK_MODEL_ID"] } else { "amazon.nova-lite-v1:0" })
    AiOrder           = $envFile["AI_ORDER"]
    GeminiApiKey      = $envFile["GEMINI_API_KEY"]
    GeminiModel       = $envFile["GEMINI_MODEL"]
    GroqApiKey        = $envFile["GROQ_API_KEY"]
    GroqModel         = $envFile["GROQ_MODEL"]
    ElevenLabsApiKey  = $envFile["ELEVENLABS_API_KEY"]
    ElevenLabsVoiceId = $envFile["ELEVENLABS_VOICE_ID"]
    PushPublicKey     = $push["NUDI_PUSH_PUBLIC_KEY"]
    PushPrivateKey    = $push["NUDI_PUSH_PRIVATE_KEY"]
    PushSubject       = $push["NUDI_PUSH_SUBJECT"]
    OpsKey            = $envFile["NUDI_OPS_KEY"]
}
$overrides = @($settings.GetEnumerator() | Where-Object { $_.Value } | ForEach-Object { "$($_.Key)=$($_.Value)" })
Write-Host ("Settings passed: " + (($settings.GetEnumerator() | Where-Object { $_.Value } | ForEach-Object { $_.Key }) -join ", "))

# SAM builds for Lambda's Python 3.12, so put a local Python 3.12 first if there is one.
$python312 = Join-Path $env:LOCALAPPDATA "Programs\Python\Python312"
if (Test-Path $python312) { $env:PATH = "$python312;$python312\Scripts;$env:PATH" }
# SAM CLI from the installer, or from "pip install aws-sam-cli" into %USERPROFILE%\.sam-cli.
$samFallback = Join-Path $env:USERPROFILE ".sam-cli\Scripts\sam.exe"
function sam { if (Get-Command sam.exe -ErrorAction SilentlyContinue) { & sam.exe @args } else { & $samFallback @args } }

python backend/scripts/copy_static.py
sam build 2>&1 | ForEach-Object { "$_" } | Select-String -Pattern "Build Succeeded|Error" | ForEach-Object { $_.Line }
if ($LASTEXITCODE -ne 0) { throw "sam build failed" }

$deploy = @("deploy", "--stack-name", $Stack, "--region", $Region, "--resolve-s3", "--capabilities", "CAPABILITY_IAM",
    "--no-fail-on-empty-changeset", "--parameter-overrides") + $overrides
if ($Apply) { $deploy += "--no-confirm-changeset" } else { $deploy += "--no-execute-changeset" }
# Show only the change lines, so no setting value is ever printed.
sam @deploy 2>&1 | ForEach-Object { "$_" } | Select-String -CaseSensitive -Pattern '^\s*[\+\*\-] (Add|Modify|Delete)|Changeset created|Successfully created/updated|Error|No changes' |
    ForEach-Object { $_.Line }
if (-not $Apply) { Write-Host "Nothing applied yet. Check the changes above, then run: .\tools\deploy-aws.ps1 -Apply" }
