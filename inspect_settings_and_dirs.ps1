$files = @(
  "src\app\api\admin\settings\route.ts",
  "src\components\AdminSettings.tsx",
  "src\app\page.tsx",
  "src\components\DirectoryList.tsx"
)
foreach ($f in $files) {
  $full = Join-Path (Get-Location) $f
  if (Test-Path $full) {
    $lines = ([System.IO.File]::ReadAllText($full, [System.Text.Encoding]::UTF8)) -split "\r?\n"
    Write-Host ("=== {0} (lines: {1}) ===" -f $f, $lines.Count)
    for ($i = 0; $i -lt [Math]::Min($lines.Count, 85); $i++) {
      Write-Host ("{0,4}: {1}" -f ($i + 1), $lines[$i])
    }
  }
}
