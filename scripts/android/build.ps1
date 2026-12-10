# Builds an Android APK on Windows and copies it into releases/android/ (and,
# with -CopyDir or APK_COPY_DIR, into that folder too - e.g. a synced folder a
# test phone installs from). The PowerShell twin of scripts/android/build.sh,
# which CI (release.yml, a Linux runner) keeps using: change one, change the
# other.
#
# Artifacts are named Hypomnema-<version>-b<build>-<variant>-<abi>.apk. The
# build number comes from releases/android/.build-number and increments per
# run: VERSION only moves on a release-worthy change, so without it a test
# device cannot tell two builds of the same version apart.
#
# Usage: scripts/android/build.ps1 [-Variant debug|release] [-CopyDir <folder>]
# Env overrides:
#   ANDROID_ABIS          space-separated ABIs (default: aarch64)
#                         one or more of: aarch64 armv7 i686 x86_64
#   ANDROID_HOME          Android SDK root (default: C:\Android\Sdk, else
#                         %LOCALAPPDATA%\Android\Sdk; a path without spaces is safer
#                         for the NDK)
#   ANDROID_NDK_HOME      NDK root (default: the newest under $ANDROID_HOME\ndk)
#   JAVA_HOME             JDK root (default: Android Studio's bundled jbr, else
#                         the java on PATH)
#   PRUNE_DAYS            build output untouched this many days is pruned first (7)
#   ANDROID_KEYSTORE      release keystore (.jks). Default: ~/.tauri/hypomnema-android.jks
#                         when it exists, its password read from the file beside it
#                         (<keystore>.password.txt) and the alias "hypomnema".
#                         Without any keystore a release is signed with the debug
#                         key: installable for testing, not as an update over a
#                         project-signed install.
#   ANDROID_KEYSTORE_PASS store password
#   ANDROID_KEY_ALIAS     key alias inside the store
#   ANDROID_KEY_PASS      key password (defaults to the store password)
#   APK_COPY_DIR          as -CopyDir
#
# One-time setup on Windows: Android Studio (it brings the SDK and a JDK), in
# its SDK Manager the NDK (side by side) and the command-line tools; Rust
# (rustup) and Node.js as for the desktop build. The Android Rust target is
# added on the first run. Windows' Developer Mode lets the Tauri CLI link the
# Rust library into the Gradle project instead of failing on the symlink.
param(
  [ValidateSet('debug', 'release')]
  [string]$Variant = 'release',
  [string]$CopyDir = $env:APK_COPY_DIR
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Write-Info { param([string]$Message) Write-Host "[INFO] $Message" -ForegroundColor Green }
function Write-WarnLog { param([string]$Message) Write-Host "[WARN] $Message" -ForegroundColor Yellow }
function Exit-WithError {
  param([string]$Message)
  Write-Host "[ERROR] $Message" -ForegroundColor Red
  exit 1
}

# $ErrorActionPreference = 'Stop' does not cover native programs: Windows
# PowerShell carries on after a failed npm, cargo or gradle. Every step that
# must succeed goes through here and stops the script on a nonzero exit.
function Invoke-Native {
  param([string]$Description, [scriptblock]$Command)
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "$Description failed (exit code $LASTEXITCODE)" }
}

# Text files of the generated project are read and written as UTF-8 without a
# BOM and with their own line endings kept: Gradle and the manifest parser take
# either, but a BOM in build.gradle.kts breaks the Kotlin script.
$Utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Text { param([string]$Path) [System.IO.File]::ReadAllText((Resolve-Path $Path).Path, $Utf8) }
function Write-Text { param([string]$Path, [string]$Text) [System.IO.File]::WriteAllText((Join-Path (Get-Location) $Path), $Text, $Utf8) }
# A path for a Java .properties file: forward slashes, since a backslash there is an escape
function ConvertTo-JavaPath { param([string]$Path) ([System.IO.Path]::GetFullPath($Path)) -replace '\\', '/' }

$Abis = if ($env:ANDROID_ABIS) { $env:ANDROID_ABIS -split '\s+' | Where-Object { $_ } } else { @('aarch64') }
$Gen = 'src-tauri/gen/android'
$Manifest = "$Gen/app/src/main/AndroidManifest.xml"
$Gradle = "$Gen/app/build.gradle.kts"

function Assert-RequiredPrograms {
  Write-Info "Checking required programs"
  $cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
  if ((Test-Path $cargoBin) -and ($env:PATH -notlike "*$cargoBin*")) { $env:PATH = "$cargoBin;$env:PATH" }
  foreach ($name in 'node', 'npm', 'cargo', 'rustup') {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) { Exit-WithError "Required program not found: $name" }
  }
}

function Resolve-AndroidSdk {
  Write-Info "Locating the Android SDK, NDK and JDK"
  if (-not $env:ANDROID_HOME) {
    # C:\Android\Sdk first: Android Studio's default under %LOCALAPPDATA% has the
    # user name in it, and a space there breaks the NDK's tools
    $candidates = @('C:\Android\Sdk', (Join-Path $env:LOCALAPPDATA 'Android\Sdk'))
    $found = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($found) { $env:ANDROID_HOME = $found }
    else { Exit-WithError "ANDROID_HOME is not set and there is no SDK at $($candidates -join ' or '); install it with Android Studio or set ANDROID_HOME" }
  }
  if ($env:ANDROID_HOME.Contains(' ')) {
    Write-WarnLog "The SDK path has a space in it ($env:ANDROID_HOME): the NDK's tools may fail on it; C:\Android\Sdk is safer"
  }
  if (-not (Test-Path $env:ANDROID_HOME)) { Exit-WithError "ANDROID_HOME does not exist: $env:ANDROID_HOME" }
  Write-Info "ANDROID_HOME: $env:ANDROID_HOME"

  if (-not $env:ANDROID_NDK_HOME -and -not $env:NDK_HOME) {
    $ndk = Get-ChildItem (Join-Path $env:ANDROID_HOME 'ndk') -Directory -ErrorAction SilentlyContinue |
      Sort-Object { [version]($_.Name -replace '[^\d.].*$', '') } | Select-Object -Last 1
    if (-not $ndk) { Exit-WithError "No NDK under $env:ANDROID_HOME\ndk; install one in Android Studio > SDK Manager > SDK Tools > NDK (Side by side)" }
    $env:ANDROID_NDK_HOME = $ndk.FullName
  }
  if (-not $env:NDK_HOME) { $env:NDK_HOME = $env:ANDROID_NDK_HOME }
  if (-not $env:ANDROID_NDK_HOME) { $env:ANDROID_NDK_HOME = $env:NDK_HOME }
  Write-Info "ANDROID_NDK_HOME: $env:ANDROID_NDK_HOME"

  if (-not $env:JAVA_HOME) {
    $studioJbr = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
    $java = Get-Command java -ErrorAction SilentlyContinue
    if (Test-Path (Join-Path $studioJbr 'bin\java.exe')) { $env:JAVA_HOME = $studioJbr }
    elseif ($java) { $env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $java.Source) }
    else { Exit-WithError "No JDK: set JAVA_HOME, or install Android Studio (its bundled jbr is used)" }
  }
  $env:PATH = "$(Join-Path $env:JAVA_HOME 'bin');$env:PATH"
  Write-Info "JAVA_HOME: $env:JAVA_HOME"
}

function Test-DeveloperMode {
  $key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
  $on = (Get-ItemProperty -Path $key -Name AllowDevelopmentWithoutDevLicense -ErrorAction SilentlyContinue).AllowDevelopmentWithoutDevLicense -eq 1
  if (-not $on) {
    Write-WarnLog "Windows Developer Mode is off: the Tauri CLI may fail to symlink the Rust library into the Gradle project."
    Write-WarnLog "Turn it on in Settings > Update & Security > For developers if the build stops there."
  }
}

# Cargo keeps every old build of every unit; drop the ones untouched for
# PRUNE_DAYS before adding a new one. Best effort.
function Invoke-PruneTarget {
  Write-Info "Pruning stale build output from the Cargo target dir"
  & node scripts/general/prune-target.mjs
  if ($LASTEXITCODE -ne 0) { Write-WarnLog "Pruning the target dir failed; continuing with the build" }
}

function Test-DiskSpace {
  $drive = (Get-Item (Get-Location)).PSDrive
  $freeGb = [math]::Floor($drive.Free / 1GB)
  if ($freeGb -lt 5) {
    Write-WarnLog "Only ${freeGb}GB free on $($drive.Name):; an Android build can add several GB (Rust target dir + Gradle caches)"
    Write-WarnLog "Consider setting CARGO_TARGET_DIR to a roomier drive"
  }
}

function Install-RustTargets {
  Write-Info "Checking the Android Rust targets ($($Abis -join ' '))"
  $installed = & rustup target list --installed
  foreach ($abi in $Abis) {
    $target = switch ($abi) {
      'aarch64' { 'aarch64-linux-android' }
      'armv7' { 'armv7-linux-androideabi' }
      'i686' { 'i686-linux-android' }
      'x86_64' { 'x86_64-linux-android' }
      default { Exit-WithError "Unknown ABI '$abi' (expected: aarch64, armv7, i686, x86_64)" }
    }
    if ($installed -notcontains $target) {
      Write-Info "Installing the missing Rust target $target"
      Invoke-Native "rustup target add $target" { rustup target add $target }
    }
  }
}

# The same check as scripts/windows/build.ps1: the Windows native binaries,
# with the Tauri CLI's as the proxy, and the packages matching the lockfile.
function Install-FrontendDependencies {
  $reason = $null
  if (-not (Test-Path 'node_modules/@tauri-apps/cli-win32-x64-msvc')) {
    $reason = 'node_modules is missing or was installed for another OS'
  }
  else {
    $output = & node scripts/general/node-modules-current.mjs
    if ($LASTEXITCODE -ne 0) { $reason = "$output" }
  }
  if (-not $reason) { Write-Info "node_modules is up to date for Windows; skipping npm ci"; return }
  Write-Info "Installing frontend dependencies (npm ci): $reason"
  Invoke-Native 'npm ci' { npm ci }
}

function Initialize-AndroidProject {
  if (Test-Path $Gen) { Write-Info "$Gen already exists"; return }
  Write-Info "Generating $Gen (tauri android init)"
  Invoke-Native 'tauri android init' { npx tauri android init }
}

# src-tauri/icons/android holds the launcher icons `npx tauri icon` writes into
# gen/android, which is regenerated and never committed.
function Sync-LauncherIcons {
  $res = "$Gen/app/src/main/res"
  if (-not (Test-Path $res)) { Exit-WithError "Expected $res to exist after 'tauri android init'" }
  Copy-Item -Path 'src-tauri/icons/android/*' -Destination $res -Recurse -Force
  Write-Info "Launcher icons copied into $res"
}

# Re-applied on every run, as the signing config: gen/android is regenerated by
# 'tauri android init', so a hand-edit in there is one rebuild away from being
# gone. MANAGE_EXTERNAL_STORAGE is granted by hand, once, in Settings > Apps >
# Special app access > All files access; the in-app browser needs it to leave
# the app's own folders.
function Set-StoragePermission {
  if (-not (Test-Path $Manifest)) { Exit-WithError "Expected $Manifest to exist after 'tauri android init'" }
  $source = Read-Text $Manifest
  if ($source.Contains('MANAGE_EXTERNAL_STORAGE')) { Write-Info "Storage permissions already declared"; return }
  $nl = if ($source.Contains("`r`n")) { "`r`n" } else { "`n" }
  $anchor = '<uses-permission android:name="android.permission.INTERNET" />'
  if (-not $source.Contains($anchor)) { Exit-WithError "AndroidManifest.xml has no INTERNET permission to anchor to" }
  $block = @(
    $anchor, '',
    '    <!-- Injected by scripts/android/build.ps1 (or build.sh): the vault can live',
    '         in an ordinary folder, and browsing to one needs shared storage.',
    '         MANAGE_EXTERNAL_STORAGE is granted by hand in Settings > Apps >',
    '         Special app access > All files access. -->',
    '    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />',
    '    <uses-permission',
    '        android:name="android.permission.READ_EXTERNAL_STORAGE"',
    '        android:maxSdkVersion="29" />',
    '    <uses-permission',
    '        android:name="android.permission.WRITE_EXTERNAL_STORAGE"',
    '        android:maxSdkVersion="29" />'
  ) -join $nl
  $source = ([regex]::new([regex]::Escape($anchor))).Replace($source, $block, 1)
  # Android 10 predates MANAGE_EXTERNAL_STORAGE and needs the scoped-storage opt-out instead
  $app = "    <application$nl"
  $source = ([regex]::new([regex]::Escape($app))).Replace($source, "$app        android:requestLegacyExternalStorage=`"true`"$nl", 1)
  Write-Text $Manifest $source
  Write-Info "Storage permissions injected"
}

# Android's Auto Backup copies the app's files - the default vault included -
# to the user's Google backup unless the manifest says otherwise. A journal
# must not leave the device behind the user's back, and a restored device-id
# would give a new phone the old one's identity in the sync log.
function Set-BackupOff {
  $source = Read-Text $Manifest
  if ($source.Contains('android:allowBackup')) { Write-Info "Backup already turned off"; return }
  $nl = if ($source.Contains("`r`n")) { "`r`n" } else { "`n" }
  $app = "    <application$nl"
  if (-not $source.Contains($app)) { Exit-WithError "AndroidManifest.xml has no <application> element to patch" }
  $source = ([regex]::new([regex]::Escape($app))).Replace($source, "$app        android:allowBackup=`"false`"$nl        android:fullBackupContent=`"false`"$nl", 1)
  Write-Text $Manifest $source
  Write-Info "Backup turned off"
}

# The project's key from ~/.tauri when nothing else is given: the phone has the
# project-signed app, and Android refuses an update signed with another key.
function Resolve-Keystore {
  if ($env:ANDROID_KEYSTORE) { return }
  $default = Join-Path $HOME '.tauri\hypomnema-android.jks'
  $passFile = "$default.password.txt"
  if ((Test-Path $default) -and (Test-Path $passFile)) {
    $env:ANDROID_KEYSTORE = $default
    if (-not $env:ANDROID_KEYSTORE_PASS) { $env:ANDROID_KEYSTORE_PASS = ((Get-Content -Raw $passFile) -replace '[\r\n]', '') }
    if (-not $env:ANDROID_KEY_ALIAS) { $env:ANDROID_KEY_ALIAS = 'hypomnema' }
    Write-Info "Signing with the project key $default"
  }
}

function Set-Signing {
  if ($Variant -ne 'release') { Write-Info "Debug build; Gradle signs it with the debug key"; return }
  Resolve-Keystore
  if (-not $env:ANDROID_KEYSTORE) {
    Write-WarnLog "No release keystore: this release APK is signed with the DEBUG key - it installs for testing,"
    Write-WarnLog "but not as an update over a project-signed install. See the header of this script."
    Set-ReleaseSigningConfig 'debug'
    return
  }
  if (-not (Test-Path $env:ANDROID_KEYSTORE)) { Exit-WithError "ANDROID_KEYSTORE does not exist: $env:ANDROID_KEYSTORE" }
  foreach ($name in 'ANDROID_KEYSTORE_PASS', 'ANDROID_KEY_ALIAS') {
    if (-not [Environment]::GetEnvironmentVariable($name)) { Exit-WithError "$name must be set alongside ANDROID_KEYSTORE" }
  }
  # Written on every run, never committed (gen/android is ignored and
  # regenerated). An absolute path: Gradle resolves a relative one against the
  # module directory, several levels below the repo root.
  $keyPass = if ($env:ANDROID_KEY_PASS) { $env:ANDROID_KEY_PASS } else { $env:ANDROID_KEYSTORE_PASS }
  $properties = @(
    "storeFile=$(ConvertTo-JavaPath $env:ANDROID_KEYSTORE)",
    "storePassword=$env:ANDROID_KEYSTORE_PASS",
    "keyAlias=$env:ANDROID_KEY_ALIAS",
    "keyPassword=$keyPass"
  ) -join "`n"
  Write-Text "$Gen/keystore.properties" "$properties`n"
  Write-Info "Wrote $Gen/keystore.properties (ignored by git)"
  Add-SigningConfig
  Set-ReleaseSigningConfig 'release'
}

# Points the release build type at a signing config, every run: the template's
# release block names none (Tauri CLI 2.12), which leaves a release APK unsigned.
# A line an earlier run wrote is replaced rather than added to.
function Set-ReleaseSigningConfig {
  param([string]$Config)
  $source = Read-Text $Gradle
  $line = "signingConfig = signingConfigs.getByName(`"$Config`")"
  $head = 'getByName("release") {'
  $start = $source.IndexOf($head)
  if ($start -lt 0) { Exit-WithError "build.gradle.kts has no release build type" }
  $open = $start + $head.Length
  $blockEnd = $source.IndexOf("`n        }", $open)
  $match = [regex]::new('signingConfig = signingConfigs\.getByName\("[a-z]+"\)').Match($source, $open)
  if ($match.Success -and $match.Index -lt $blockEnd) {
    $source = $source.Substring(0, $match.Index) + $line + $source.Substring($match.Index + $match.Length)
  }
  else {
    $source = $source.Substring(0, $open) + "`n            " + $line + $source.Substring($open)
  }
  Write-Text $Gradle $source
  Write-Info "Release build type signs with the $Config config"
}

function Add-SigningConfig {
  if (-not (Test-Path $Gradle)) { Exit-WithError "Expected $Gradle to exist after 'tauri android init'" }
  $source = Read-Text $Gradle
  if ($source.Contains('hypomnemaReleaseSigning')) { Write-Info "Release signing config already present in build.gradle.kts"; return }
  # Plain `Properties`, imported, as the template's own tauriProperties does:
  # in a Kotlin build script `java` names the project's java extension.
  $block = @'

// hypomnemaReleaseSigning - injected by scripts/android/build.ps1 (or build.sh).
// gen/android is regenerated by `tauri android init`, so this is applied
// on every build rather than committed.
val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        keystorePropertiesFile.inputStream().use { load(it) }
    }
}
'@
  $signing = @'

    signingConfigs {
        create("release") {
            if (keystoreProperties.containsKey("storeFile")) {
                storeFile = file(keystoreProperties["storeFile"] as String)
                storePassword = keystoreProperties["storePassword"] as String
                keyAlias = keystoreProperties["keyAlias"] as String
                keyPassword = keystoreProperties["keyPassword"] as String
            }
        }
    }
'@
  $block = $block -replace "`r`n", "`n"
  $signing = $signing -replace "`r`n", "`n"
  if (-not $source.Contains('import java.util.Properties')) { $source = "import java.util.Properties`n" + $source }
  $marker = 'android {'
  $index = $source.IndexOf($marker)
  $source = $source.Substring(0, $index) + $block + "`n" + $source.Substring($index)
  $index = $source.IndexOf($marker, $source.IndexOf('hypomnemaReleaseSigning')) + $marker.Length
  $source = $source.Substring(0, $index) + $signing + $source.Substring($index)
  Write-Text $Gradle $source
  Write-Info "Release signing config injected"
}

# With no input changed Gradle calls packaging up to date and leaves the old
# APK in place, which Publish-Artifacts would refuse as not this run's.
function Clear-PreviousApks {
  Get-ChildItem "$Gen/app/build/outputs/apk" -Recurse -Filter '*.apk' -ErrorAction SilentlyContinue |
    Where-Object { $_.Directory.Name -eq $Variant } | Remove-Item -Force
}

function Invoke-ApkBuild {
  Write-Info "tauri android build ($Variant, $($Abis -join ' '))"
  $tauriArgs = @('tauri', 'android', 'build')
  if ($Variant -eq 'debug') { $tauriArgs += '-d' }
  foreach ($abi in $Abis) { $tauriArgs += @('-t', $abi) }
  $tauriArgs += '--apk'
  Invoke-Native 'tauri android build' { npx @tauriArgs }
}

# notices/android-libraries.txt must list exactly the libraries of the release
# runtime classpath; after the build, when Gradle can evaluate the project.
function Test-AndroidNotices {
  Write-Info "Comparing notices/android-libraries.txt with the release runtime classpath"
  Push-Location $Gen
  try {
    $tree = & .\gradlew.bat -q :app:dependencies --configuration universalReleaseRuntimeClasspath
    if ($LASTEXITCODE -ne 0) { throw "gradle dependencies failed (exit code $LASTEXITCODE)" }
  }
  finally { Pop-Location }
  # one coordinate per line: "a:b:1.0 -> 1.2" resolves to 1.2, "(c)" and "(*)"
  # keep theirs, "(n)" and project modules are not libraries, BOMs ship no code
  $resolved = foreach ($raw in $tree) {
    if ($raw -notmatch '^[|+\\ -]*--- (.*)$') { continue }
    $line = $Matches[1]
    if ($line -like 'project *' -or $line -match '\(n\)$') { continue }
    $line = $line -replace ' \([*c]\)$', ''
    if ($line.Contains(' -> ')) {
      $halves = $line -split ' -> ', 2
      $parts = $halves[0] -split ':'
      $line = "$($parts[0]):$($parts[1]):$($halves[1])"
    }
    if ($line -notmatch '^[^:]+:[^:]+:[^:]+$' -or $line -match '-bom:') { continue }
    $line
  }
  $resolved = @($resolved | Sort-Object -Unique)
  if (-not $resolved.Count) { Exit-WithError "Gradle reported no resolved libraries; the classpath configuration name may have changed" }
  $listed = @(Get-Content 'scripts/general/notices/android-libraries.txt' |
    Where-Object { $_ -notmatch '^#' -and $_.Trim() } | ForEach-Object { ($_ -split "`t")[0] } | Sort-Object -Unique)
  $missing = @($resolved | Where-Object { $listed -notcontains $_ })
  $extra = @($listed | Where-Object { $resolved -notcontains $_ })
  if ($missing.Count -or $extra.Count) {
    Write-Host "[ERROR] scripts/general/notices/android-libraries.txt does not match the release runtime classpath" -ForegroundColor Red
    if ($missing.Count) { Write-Host "In the APK but not in the list (add with the license its POM declares):"; $missing | ForEach-Object { Write-Host "  $_" } }
    if ($extra.Count) { Write-Host "In the list but not in the APK (remove):"; $extra | ForEach-Object { Write-Host "  $_" } }
    Exit-WithError "Then run: node scripts/general/third-party-licenses.mjs"
  }
  Write-Info "android-libraries.txt matches the classpath ($($resolved.Count) libraries)"
}

# The signer's certificate, so a build signed with the wrong key shows before
# it reaches the phone (which refuses it as "App not installed").
function Show-Signer {
  param([string]$Apk)
  $signer = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [version]($_.Name -replace '[^\d.].*$', '') } | Select-Object -Last 1 |
    ForEach-Object { Join-Path $_.FullName 'apksigner.bat' }
  if (-not $signer -or -not (Test-Path $signer)) { Write-WarnLog "apksigner not found under build-tools; signer not checked"; return }
  # Java warns on stderr ("A restricted method ... has been called"), which Windows
  # PowerShell turns into a terminating error under Stop: read it as plain text
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $digest = & $signer verify --print-certs $Apk 2>&1 | ForEach-Object { "$_" } | Select-String 'SHA-256 digest' | Select-Object -First 1 }
  finally { $ErrorActionPreference = $prev }
  if ($digest) { Write-Info "Signer: $($digest.Line.Trim())" } else { Write-WarnLog "apksigner could not read the APK's signer" }
}

# Gradle keeps every variant it has built under outputs/apk/<abi>/<variant>/, so
# only this variant's APKs written after the build started are taken: an older
# one once went to a test device under the new build's name.
function Publish-Artifacts {
  param([datetime]$BuildStartedAt)
  $version = (Get-Content -Raw 'VERSION').Trim()
  $outDir = 'releases/android'
  New-Item -ItemType Directory -Path $outDir -Force | Out-Null
  if ($CopyDir) { New-Item -ItemType Directory -Path $CopyDir -Force | Out-Null }

  $counterFile = Join-Path $outDir '.build-number'
  $buildNo = 1 + $(if (Test-Path $counterFile) { [int](Get-Content -Raw $counterFile).Trim() } else { 0 })
  [System.IO.File]::WriteAllText((Join-Path (Get-Location) $counterFile), "$buildNo`n", $Utf8)
  Write-Info "Build number: b$buildNo"

  $found = $false
  foreach ($apk in Get-ChildItem "$Gen/app/build/outputs/apk" -Recurse -Filter '*.apk' -ErrorAction SilentlyContinue | Where-Object { $_.Directory.Name -eq $Variant }) {
    if ($apk.LastWriteTime -lt $BuildStartedAt) { Write-WarnLog "Skipping a stale APK not produced by this run: $($apk.FullName)"; continue }
    $found = $true
    # named from the file's own path, never from the requested variant
    $name = "Hypomnema-$version-b$buildNo-$($apk.Directory.Name)-$($apk.Directory.Parent.Name).apk"
    $dest = Join-Path $outDir $name
    Copy-Item $apk.FullName $dest -Force
    Write-Info "Artifact: $(Resolve-Path $dest)"
    Show-Signer $dest
    if ($CopyDir) {
      Copy-Item $apk.FullName (Join-Path $CopyDir $name) -Force
      Write-Info "Copied to: $(Join-Path $CopyDir $name)"
    }
  }
  if (-not $found) { Exit-WithError "No APK produced by this run under $Gen/app/build/outputs/apk" }
}

function Main {
  try {
    $buildStartedAt = Get-Date
    Set-Location (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
    Write-Info "Building a Hypomnema Android APK ($Variant)"
    Assert-RequiredPrograms
    Resolve-AndroidSdk
    Test-DeveloperMode
    Invoke-PruneTarget
    Test-DiskSpace
    Install-RustTargets
    Install-FrontendDependencies
    Initialize-AndroidProject
    Sync-LauncherIcons
    Set-StoragePermission
    Set-BackupOff
    Set-Signing
    Clear-PreviousApks
    Invoke-ApkBuild
    # after the build: Gradle cannot evaluate a fresh gen/android until the
    # Tauri CLI has written tauri.settings.gradle; before the copy, so a
    # mismatch ships no APK
    Test-AndroidNotices
    Publish-Artifacts -BuildStartedAt $buildStartedAt
    Write-Info "Build finished"
  }
  catch {
    Stop-GradleDaemon
    Exit-WithError $_.Exception.Message
  }
  Stop-GradleDaemon
}

# The Gradle daemon the build started outlives the script and keeps its
# console handles open, so whatever ran the script (a terminal pipe, a
# background job) waits on it forever. Stopped at the end, built or not;
# the next build starts a new one.
function Stop-GradleDaemon {
  if (-not (Test-Path "$Gen/gradlew.bat")) { return }
  Push-Location $Gen
  try {
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    & .\gradlew.bat --stop *> $null
    $ErrorActionPreference = $prev
  }
  finally { Pop-Location }
}

Main
