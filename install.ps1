# install.ps1 - lays the 321 skeleton into a project on Windows: init, register, doctor, and git
# init. It runs from a clone of the 321 repo, or piped from the one-liner, which clones the repo
# to a temp folder first. -Help prints the options.

$ErrorActionPreference = "Stop"

function Show-Usage {
  Write-Host @'
Usage:
  .\install.ps1 -Target ..\my-project -Name MyProject     (from a clone of the 321 repo)
  iwr -useb <raw-install-url> | iex                       (the STD321_ variables set first)

Options, each also read from its environment variable:
  -Target DIR   STD321_TARGET   where to install. Default: the current directory.
  -Name NAME    STD321_NAME     the project name: a letter or digit, then letters, digits, _ or -.
                                Default: the target folder's name.
  -Repo URL     STD321_REPO     the engine repo cloned when no local engine is found.
  -Privacy M    STD321_PRIVACY  private (the default) tracks the project's memory, auto-memory,
                                and WDDOCS. public keeps them local. The engine is tracked either way.
'@
}

$Name    = $env:STD321_NAME
$Target  = if ($env:STD321_TARGET) { $env:STD321_TARGET } else { "." }
$Repo    = if ($env:STD321_REPO)   { $env:STD321_REPO }   else { "https://github.com/WillyDrucker/321_STD.git" }
$Privacy = $env:STD321_PRIVACY

function Assert-FlagValue($flagName, $value) {
  if ($null -eq $value -or $value -like '-*') { Write-Host "Missing value for $flagName" -ForegroundColor Red; exit 1 }
}
for ($i = 0; $i -lt $args.Count; $i++) {
  switch ($args[$i]) {
    "-Name"    { $v = $args[++$i]; Assert-FlagValue "-Name"    $v; $Name    = $v }
    "-Target"  { $v = $args[++$i]; Assert-FlagValue "-Target"  $v; $Target  = $v }
    "-Repo"    { $v = $args[++$i]; Assert-FlagValue "-Repo"    $v; $Repo    = $v }
    "-Privacy" { $v = $args[++$i]; Assert-FlagValue "-Privacy" $v; $Privacy = $v }
    "-Help"    { Show-Usage; exit 0 }
    default    { Write-Host "Unknown argument: $($args[$i])" -ForegroundColor Red; exit 1 }
  }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js is required. Install from https://nodejs.org and re-run." -ForegroundColor Red; exit 1
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "git is required. Install from https://git-scm.com and re-run." -ForegroundColor Red; exit 1
}

if (-not (Test-Path $Target)) { New-Item -ItemType Directory -Path $Target -Force | Out-Null }
$Target = (Resolve-Path $Target).Path
if (-not $Name) { $Name = Split-Path -Leaf $Target }
if (-not ($Name -match '^[A-Za-z0-9][A-Za-z0-9_-]*$')) {
  Write-Host "Invalid project name: '$Name'. Start with a letter or digit, then letters / digits / _ / - only." -ForegroundColor Red
  Write-Host "Pass -Name <NAME> or rename the target directory." -ForegroundColor Yellow
  exit 1
}

# Did the target already hold project content (checked before init writes)? Then
# doctor's pre-migration findings are expected - a legacy AGENTS without the canonical
# Hard-rules, unscrubbed CHANGELOG voice - and setup reconciles them, so they report
# without failing the install. A fresh scaffold must still pass doctor cleanly.
$existing = $false
foreach ($marker in @(".claude/skills/321", "AIDOCS", "AGENTS.md", "CLAUDE.md", "package.json", "src")) {
  if (Test-Path (Join-Path $Target $marker)) { $existing = $true; break }
}

# Distinguish an existing 321 install (registry present) from a generic existing project,
# so the install can point users at the lighter -UpdateSync path for an engine-only refresh.
$existing321 = Test-Path (Join-Path $Target "AIDOCS/_index.json")

# Engine source: the repo this script ships in if it carries the engine,
# otherwise a shallow clone of Repo into a temp dir we remove afterward.
$cloneTmp = $null
$engine = $null
if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "AIDOCS/tools/engine.mjs"))) {
  $engine = $PSScriptRoot
} else {
  $cloneTmp = Join-Path ([System.IO.Path]::GetTempPath()) ("321-" + [System.Guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Path $cloneTmp -Force | Out-Null
  Write-Host "Fetching the 321 engine..."
  git clone --depth 1 --quiet $Repo $cloneTmp
  if ($LASTEXITCODE -ne 0) { Remove-Item -Recurse -Force $cloneTmp; Write-Host "Failed to clone $Repo." -ForegroundColor Red; exit 1 }
  $engine = $cloneTmp
}

Write-Host ""
Write-Host "Installing 321" -ForegroundColor Cyan
Write-Host "  Target: $Target"
Write-Host "  Name:   $Name"
Write-Host ""

if ($existing321) {
  Write-Host "Note: an existing 321 install was detected at $Target." -ForegroundColor Yellow
  Write-Host "  For an engine-only refresh, /321 -UpdateSync (from the project) is the lighter path."
  Write-Host "  Continuing with the full install - it is write-if-missing, your data files are preserved."
  Write-Host ""
}

Write-Host "Scaffolding..."
# Pass --upstream so init records the install source into engine.upstream (write-if-empty)
# in one pass. A user-customized upstream (a fork URL) survives because init only writes
# when the current value is empty.
$initArgs = @((Join-Path $engine "AIDOCS/tools/engine.mjs"), "init", $Target, "--name", $Name, "--upstream", $Repo)
if ($Privacy) { $initArgs += @("--privacy", $Privacy) }
& node @initArgs
if ($LASTEXITCODE -ne 0) {
  if ($cloneTmp) { Remove-Item -Recurse -Force $cloneTmp }
  Write-Host "Init failed." -ForegroundColor Red; exit 1
}
if ($cloneTmp) { Remove-Item -Recurse -Force $cloneTmp }

Push-Location $Target
$failed = $null
try {
  Write-Host ""; Write-Host "Registering skills..."
  & node "AIDOCS/tools/engine.mjs" sync-skills
  if ($LASTEXITCODE -ne 0) { throw "sync-skills failed" }
  Write-Host ""; Write-Host "Health check..."
  & node "AIDOCS/tools/engine.mjs" doctor
  if ($LASTEXITCODE -ne 0) {
    if ($existing) {
      Write-Host "doctor reports pre-migration issues - expected for an existing project, setup reconciles them." -ForegroundColor Yellow
      # Clear $LASTEXITCODE so the doctor warning does not leak out as the script's exit code
      # on the success path (a downstream harness reading exit code would see 20 and treat the
      # install as a failure even though the engine landed and setup will reconcile).
      $global:LASTEXITCODE = 0
    }
    else { throw "doctor failed" }
  }
  if (-not $existing -and -not (Test-Path ".git")) {
    Write-Host ""; Write-Host "Initializing git..."
    git init --quiet
    if ($LASTEXITCODE -ne 0) { throw "git init failed" }
  }
} catch {
  $failed = $_
} finally {
  Pop-Location
}
if ($failed) { Write-Host $failed -ForegroundColor Red; exit 1 }

Write-Host ""
Write-Host "321 engine installed at $Target" -ForegroundColor Green
Write-Host ""
Write-Host "Next: setup (fresh fill or migration) finishes onboarding and is part of the install."
Write-Host "  An assistant driving this install continues into INSTALL/setup.md now."
Write-Host "  Standalone: open the project and have your assistant run INSTALL/setup.md."
# Explicit success exit so a downstream harness (powershell.exe -File install.ps1, or a CI
# step reading $LASTEXITCODE) sees 0 unambiguously. Doctor's exit was already swallowed
# above on the existing-project path.
exit 0
