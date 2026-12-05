const fs = require('fs');
const path = require('path');
const os = require('os');
const {
  IS_WIN,
  execFileAsync,
  runPowerShell,
  isSafeWindowsLeftoverPath,
  parseCommandLine,
} = require('./utils');

const GENERIC_NAMES = new Set([
  'app', 'setup', 'install', 'installer', 'updater', 'update', 'helper',
  'microsoft', 'windows', 'google', 'adobe', 'common', 'shared', 'temp',
  'cache', 'data', 'logs', 'program', 'software', 'tools', 'system',
]);

const DEMO_APPS = [
  {
    id: 'demo-chrome',
    name: 'Google Chrome',
    publisher: 'Google LLC',
    version: '131.0.6778.86',
    sizeBytes: 642 * 1024 * 1024,
    installDate: '2026-09-12',
    installLocation: 'C:\\Program Files\\Google\\Chrome\\Application',
    uninstallString: '"C:\\Program Files\\Google\\Chrome\\Application\\131.0\\Installer\\setup.exe" --uninstall',
    quietUninstallString: '',
    source: 'Registry',
    packageFullName: '',
    isSystem: false,
    protected: false,
  },
  {
    id: 'demo-vscode',
    name: 'Microsoft Visual Studio Code',
    publisher: 'Microsoft Corporation',
    version: '1.96.0',
    sizeBytes: 418 * 1024 * 1024,
    installDate: '2026-10-03',
    installLocation: 'C:\\Users\\User\\AppData\\Local\\Programs\\Microsoft VS Code',
    uninstallString: '"C:\\Users\\User\\AppData\\Local\\Programs\\Microsoft VS Code\\unins000.exe"',
    quietUninstallString: '',
    source: 'Registry',
    packageFullName: '',
    isSystem: false,
    protected: false,
  },
  {
    id: 'demo-discord',
    name: 'Discord',
    publisher: 'Discord Inc.',
    version: '1.0.9168',
    sizeBytes: 512 * 1024 * 1024,
    installDate: '2026-06-20',
    installLocation: 'C:\\Users\\User\\AppData\\Local\\Discord',
    uninstallString: '"C:\\Users\\User\\AppData\\Local\\Discord\\Update.exe" --uninstall',
    quietUninstallString: '',
    source: 'Registry',
    packageFullName: '',
    isSystem: false,
    protected: false,
  },
  {
    id: 'demo-capcut',
    name: 'CapCut',
    publisher: 'Bytedance Pte. Ltd.',
    version: '4.8.0.1812',
    sizeBytes: 1890 * 1024 * 1024,
    installDate: '2026-08-14',
    installLocation: 'C:\\Users\\User\\AppData\\Local\\CapCut',
    uninstallString: '"C:\\Users\\User\\AppData\\Local\\CapCut\\uninst.exe"',
    quietUninstallString: '',
    source: 'Microsoft Store',
    packageFullName: 'Bytedance.CapCut_4.8.0_x64',
    isSystem: false,
    protected: false,
  },
  {
    id: 'demo-edge',
    name: 'Microsoft Edge',
    publisher: 'Microsoft Corporation',
    version: '131.0.2903.51',
    sizeBytes: 720 * 1024 * 1024,
    installDate: '2026-01-10',
    installLocation: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application',
    uninstallString: '',
    quietUninstallString: '',
    source: 'Windows System',
    packageFullName: '',
    isSystem: true,
    protected: true,
  },
];

async function scanInstalledApps() {
  if (!IS_WIN) {
    return {
      isDemo: true,
      apps: DEMO_APPS,
    };
  }

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$paths = @(
  'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)

$items = @()
$seen = @{}

foreach ($p in $paths) {
  Get-ItemProperty $p | ForEach-Object {
    $name = $_.DisplayName
    if ([string]::IsNullOrWhiteSpace($name)) { return }
    if ($_.SystemComponent -eq 1) { return }
    if ($_.ParentKeyName) { return }

    $key = ($name.Trim().ToLower() + '|' + ($_.DisplayVersion -as [string]))
    if ($seen.ContainsKey($key)) { return }
    $seen[$key] = $true

    $sizeBytes = 0
    if ($_.EstimatedSize) {
      $sizeBytes = [int64]$_.EstimatedSize * 1024
    }

    $rawDate = ($_.InstallDate -as [string])
    $fmtDate = ''
    if ($rawDate -match '^(\\d{4})(\\d{2})(\\d{2})$') {
      $fmtDate = "$($Matches[1])-$($Matches[2])-$($Matches[3])"
    }

    $pub = ($_.Publisher -as [string])
    $loc = ($_.InstallLocation -as [string])
    $uninst = ($_.UninstallString -as [string])
    $quiet = ($_.QuietUninstallString -as [string])

    $isSys = $false
    if ($name -match '^Microsoft Edge$' -or $name -match 'Windows Driver' -or $name -match 'Visual C\\+\\+') {
      $isSys = $true
    }

    $items += [PSCustomObject]@{
      id = $_.PSChildName + '_' + $name.GetHashCode()
      name = $name.Trim()
      publisher = if ($pub) { $pub.Trim() } else { 'Không rõ' }
      version = if ($_.DisplayVersion) { ($_.DisplayVersion -as [string]).Trim() } else { '—' }
      sizeBytes = $sizeBytes
      installDate = $fmtDate
      installLocation = if ($loc) { $loc.Trim() } else { '' }
      uninstallString = if ($uninst) { $uninst.Trim() } else { '' }
      quietUninstallString = if ($quiet) { $quiet.Trim() } else { '' }
      source = if ($isSys) { 'Windows System' } else { 'Registry' }
      packageFullName = ''
      isSystem = $isSys
      protected = $isSys
    }
  }
}

Get-AppxPackage | Where-Object { -not $_.IsFramework -and $_.SignatureKind -eq 'Store' } | ForEach-Object {
  $pkgName = $_.Name
  $displayName = $pkgName -replace '^[^\\.]+\\.', ''
  if ([string]::IsNullOrWhiteSpace($displayName)) { $displayName = $pkgName }
  $items += [PSCustomObject]@{
    id = $_.PackageFullName
    name = $displayName
    publisher = ($_.PublisherId -as [string])
    version = $_.Version.ToString()
    sizeBytes = 0
    installDate = ''
    installLocation = $_.InstallLocation
    uninstallString = ''
    quietUninstallString = ''
    source = 'Microsoft Store'
    packageFullName = $_.PackageFullName
    isSystem = $false
    protected = $false
  }
}

$items | Sort-Object -Property sizeBytes -Descending | ConvertTo-Json -Depth 4 -Compress
`;

  const res = await runPowerShell(psScript, 30000);
  if (!res.ok || !res.stdout.trim()) {
    return { isDemo: false, apps: [], error: res.stderr || 'Không thể đọc danh sách ứng dụng Windows' };
  }

  try {
    let parsed = JSON.parse(res.stdout.trim());
    if (!Array.isArray(parsed)) parsed = [parsed];
    return { isDemo: false, apps: parsed };
  } catch (err) {
    return { isDemo: false, apps: [], error: err.message };
  }
}

function getFolderSizeSync(dirPath, maxDepth = 4, depth = 0) {
  let total = 0;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isFile()) {
        try {
          total += fs.statSync(full).size;
        } catch {}
      } else if (entry.isDirectory() && depth < maxDepth) {
        total += getFolderSizeSync(full, maxDepth, depth + 1);
      }
    }
  } catch {}
  return total;
}

async function findAppLeftovers(app) {
  if (!IS_WIN) {
    return [
      {
        category: 'AppData\\Roaming',
        name: app.name,
        path: `C:\\Users\\User\\AppData\\Roaming\\${app.name}`,
        sizeBytes: 145 * 1024 * 1024,
      },
      {
        category: 'AppData\\Local',
        name: `${app.name} Cache`,
        path: `C:\\Users\\User\\AppData\\Local\\${app.name}\\Cache`,
        sizeBytes: 68 * 1024 * 1024,
      },
    ];
  }

  const searchRoots = [
    { category: 'AppData\\Roaming', dir: process.env.APPDATA },
    { category: 'AppData\\Local', dir: process.env.LOCALAPPDATA },
    { category: 'AppData\\LocalLow', dir: path.win32.join(os.homedir(), 'AppData', 'LocalLow') },
    { category: 'ProgramData', dir: process.env.PROGRAMDATA },
  ].filter((r) => r.dir && fs.existsSync(r.dir));

  const appTokens = new Set();
  const cleanName = (app.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const rawWords = (app.name || '').toLowerCase().split(/\s+/).filter((w) => w.length >= 4 && !GENERIC_NAMES.has(w));
  if (cleanName.length >= 4 && !GENERIC_NAMES.has(cleanName)) appTokens.add(cleanName);
  for (const w of rawWords) appTokens.add(w);

  const leftovers = [];
  for (const root of searchRoots) {
    let entries;
    try {
      entries = fs.readdirSync(root.dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const entryNorm = entry.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (entryNorm.length < 4 || GENERIC_NAMES.has(entryNorm)) continue;

      let matched = false;
      for (const token of appTokens) {
        if (entryNorm === token || (token.length >= 5 && entryNorm.includes(token))) {
          matched = true;
          break;
        }
      }

      if (matched) {
        const fullPath = path.win32.join(root.dir, entry.name);
        if (isSafeWindowsLeftoverPath(fullPath)) {
          leftovers.push({
            category: root.category,
            name: entry.name,
            path: fullPath,
            sizeBytes: getFolderSizeSync(fullPath, 3),
          });
        }
      }
    }
  }

  leftovers.sort((a, b) => b.sizeBytes - a.sizeBytes);
  return leftovers;
}

async function uninstallApp(app, leftoverPaths = [], electronShell) {
  if (!IS_WIN) {
    return {
      ok: false,
      error: 'Tính năng gỡ cài đặt thật chỉ hoạt động khi chạy trên Windows.',
    };
  }

  if (app.protected) {
    return { ok: false, error: 'Thành phần hệ thống Windows được bảo vệ.' };
  }

  let uninstallerRan = false;
  let errorMsg = null;

  if (app.source === 'Microsoft Store' && app.packageFullName) {
    const res = await runPowerShell(
      `Remove-AppxPackage -Package "${app.packageFullName.replace(/"/g, '')}"`,
      60000
    );
    uninstallerRan = res.ok;
    if (!res.ok) errorMsg = res.stderr || 'Không thể gỡ ứng dụng Microsoft Store';
  } else {
    const cmdStr = app.quietUninstallString || app.uninstallString;
    if (cmdStr) {
      const parsed = parseCommandLine(cmdStr);
      if (parsed) {
        const res = await execFileAsync(parsed.exe, parsed.args, { timeout: 120000 });
        uninstallerRan = res.ok;
        if (!res.ok) errorMsg = res.stderr || 'Trình gỡ cài đặt trả về lỗi hoặc đã bị huỷ.';
      }
    }
  }

  let trashedCount = 0;
  let freedBytes = 0;
  const failedLeftovers = [];

  for (const p of leftoverPaths) {
    if (!isSafeWindowsLeftoverPath(p)) continue;
    try {
      const size = getFolderSizeSync(p, 3);
      await electronShell.trashItem(p);
      trashedCount++;
      freedBytes += size;
    } catch (err) {
      failedLeftovers.push({ path: p, error: err.message });
    }
  }

  return {
    ok: uninstallerRan || trashedCount > 0,
    uninstallerRan,
    trashedCount,
    freedBytes,
    failedLeftovers,
    error: errorMsg,
  };
}

module.exports = {
  scanInstalledApps,
  findAppLeftovers,
  uninstallApp,
};
