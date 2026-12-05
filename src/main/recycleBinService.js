const { IS_WIN, execFileAsync, runPowerShell } = require('./utils');

const DEMO_TRASH = [
  {
    id: 'demo-trash-1',
    name: 'OldInstaller_v2.exe',
    path: 'C:\\$Recycle.Bin\\OldInstaller_v2.exe',
    originalLocation: 'C:\\Users\\User\\Downloads',
    sizeBytes: 342 * 1024 * 1024,
    dateDeleted: '2026-12-03 14:20',
    type: 'Application',
  },
  {
    id: 'demo-trash-2',
    name: 'TempVideoExport.mp4',
    path: 'C:\\$Recycle.Bin\\TempVideoExport.mp4',
    originalLocation: 'C:\\Users\\User\\Videos',
    sizeBytes: 1240 * 1024 * 1024,
    dateDeleted: '2026-12-04 09:15',
    type: 'MP4 Video',
  },
];

async function scanRecycleBin() {
  if (!IS_WIN) {
    return { isDemo: true, items: DEMO_TRASH };
  }

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$shell = New-Object -ComObject Shell.Application
$bin = $shell.NameSpace(10)
$items = @()
if ($bin) {
  foreach ($item in $bin.Items()) {
    $orig = $bin.GetDetailsOf($item, 1)
    $delDate = $bin.GetDetailsOf($item, 2)
    $sizeBytes = [int64]$item.Size
    $items += [PSCustomObject]@{
      id = $item.Path
      name = $item.Name
      path = $item.Path
      originalLocation = if ($orig) { $orig } else { '' }
      sizeBytes = $sizeBytes
      dateDeleted = if ($delDate) { $delDate } else { '' }
      type = $item.Type
    }
  }
}
$items | Sort-Object -Property sizeBytes -Descending | ConvertTo-Json -Depth 3 -Compress
`;

  const res = await runPowerShell(psScript, 25000);
  if (!res.ok) {
    return { isDemo: false, items: [], error: res.stderr || 'Không thể đọc Recycle Bin' };
  }
  const raw = res.stdout.trim();
  if (!raw) return { isDemo: false, items: [] };

  try {
    let parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) parsed = [parsed];
    return { isDemo: false, items: parsed };
  } catch {
    return { isDemo: false, items: [] };
  }
}

async function emptyRecycleBin() {
  if (!IS_WIN) {
    return { ok: false, error: 'Chỉ hỗ trợ dọn Recycle Bin trên Windows.' };
  }

  const res = await runPowerShell('Clear-RecycleBin -Force -ErrorAction Stop', 60000);
  if (res.ok) {
    return { ok: true };
  }

  // Fallback via Shell32 SHEmptyRecycleBin
  const fallbackScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class RecycleBinHelper {
  [DllImport("Shell32.dll", CharSet = CharSet.Unicode)]
  public static extern uint SHEmptyRecycleBin(IntPtr hwnd, string pszRootPath, uint dwFlags);
}
"@
[RecycleBinHelper]::SHEmptyRecycleBin([IntPtr]::Zero, $null, 7) | Out-Null
`;
  const fb = await runPowerShell(fallbackScript, 60000);
  return { ok: fb.ok, error: fb.ok ? null : (fb.stderr || res.stderr) };
}

async function openRecycleBin() {
  if (!IS_WIN) return { ok: false };
  return execFileAsync('explorer.exe', ['shell:RecycleBinFolder']);
}

module.exports = {
  scanRecycleBin,
  emptyRecycleBin,
  openRecycleBin,
};
