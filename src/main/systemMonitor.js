const os = require('os');
const { IS_WIN, execFileAsync, runPowerShell } = require('./utils');

let prevCpuInfo = null;
let prevProcCpuMap = new Map();
let prevProcSampleTime = Date.now();

function getCpuUsagePercent() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;

  for (const cpu of cpus) {
    for (const type of Object.keys(cpu.times)) {
      total += cpu.times[type];
    }
    idle += cpu.times.idle;
  }

  if (!prevCpuInfo) {
    prevCpuInfo = { idle, total };
    return 12.0;
  }

  const idleDelta = idle - prevCpuInfo.idle;
  const totalDelta = total - prevCpuInfo.total;
  prevCpuInfo = { idle, total };

  if (totalDelta <= 0) return 0;
  const usage = ((totalDelta - idleDelta) / totalDelta) * 100;
  return Math.min(100, Math.max(0, Number(usage.toFixed(1))));
}

function getMemoryMetrics() {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  return {
    totalBytes,
    freeBytes,
    usedBytes,
    usedFraction: totalBytes > 0 ? usedBytes / totalBytes : 0,
  };
}

async function getDiskMetrics() {
  if (IS_WIN) {
    const res = await runPowerShell(
      "Get-PSDrive -Name C | Select-Object @{N='Used';E={$_.Used}}, @{N='Free';E={$_.Free}} | ConvertTo-Json -Compress",
      5000
    );
    if (res.ok && res.stdout.trim()) {
      try {
        const d = JSON.parse(res.stdout.trim());
        const usedBytes = Number(d.Used) || 0;
        const freeBytes = Number(d.Free) || 0;
        const totalBytes = usedBytes + freeBytes;
        return { drive: 'C:', totalBytes, usedBytes, freeBytes };
      } catch {}
    }
    return null;
  }

  const res = await execFileAsync('df', ['-k', '/'], { timeout: 3000 });
  if (!res.ok) return null;
  const lines = res.stdout.trim().split('\n');
  if (lines.length < 2) return null;
  const parts = lines[1].trim().split(/\s+/);
  const totalBytes = (parseInt(parts[1], 10) || 0) * 1024;
  const usedBytes = (parseInt(parts[2], 10) || 0) * 1024;
  const freeBytes = (parseInt(parts[3], 10) || 0) * 1024;
  return { drive: '/', totalBytes, usedBytes, freeBytes };
}

async function getRunningProcesses() {
  if (IS_WIN) {
    const psScript = `
Get-Process | ForEach-Object {
  $path = ''
  try { $path = $_.Path } catch {}
  $cpu = 0
  try { if ($_.CPU) { $cpu = [double]$_.CPU } } catch {}
  $hasWin = ($_.MainWindowHandle -ne 0)
  [PSCustomObject]@{
    pid = $_.Id
    name = $_.ProcessName
    cpuSec = $cpu
    memoryBytes = [int64]$_.WorkingSet64
    path = if ($path) { $path } else { '' }
    isApp = $hasWin
  }
} | ConvertTo-Json -Depth 3 -Compress
`;
    const res = await runPowerShell(psScript, 10000);
    if (!res.ok || !res.stdout.trim()) return [];

    try {
      let list = JSON.parse(res.stdout.trim());
      if (!Array.isArray(list)) list = [list];

      const now = Date.now();
      const elapsedSec = Math.max(0.5, (now - prevProcSampleTime) / 1000);
      const coreCount = Math.max(1, os.cpus().length);
      const nextMap = new Map();

      const mapped = list.map((p) => {
        const prevCpu = prevProcCpuMap.get(p.pid);
        let cpuPercent = 0;
        if (typeof prevCpu === 'number' && p.cpuSec >= prevCpu) {
          cpuPercent = ((p.cpuSec - prevCpu) / (elapsedSec * coreCount)) * 100;
        }
        nextMap.set(p.pid, p.cpuSec);
        return {
          pid: p.pid,
          name: p.name,
          cpuPercent: Math.min(100, Math.max(0, Number(cpuPercent.toFixed(1)))),
          memoryBytes: p.memoryBytes || 0,
          path: p.path || p.name,
          isApp: Boolean(p.isApp),
        };
      });

      prevProcCpuMap = nextMap;
      prevProcSampleTime = now;
      return mapped;
    } catch {
      return [];
    }
  }

  // Cross-platform fallback for local preview on macOS/Linux
  const res = await execFileAsync('ps', ['-axo', 'pid,%cpu,rss,comm', '-r'], { timeout: 5000 });
  if (!res.ok) return [];
  const lines = res.stdout.split('\n').slice(1);
  const items = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/, 4);
    if (parts.length < 4) continue;
    const pid = parseInt(parts[0], 10);
    const cpuPercent = parseFloat(parts[1]) || 0;
    const memoryBytes = (parseInt(parts[2], 10) || 0) * 1024;
    const execPath = parts[3];
    const base = execPath.split('/').pop() || execPath;
    const isApp = execPath.includes('.app/Contents/MacOS/');
    items.push({
      pid,
      name: base,
      cpuPercent,
      memoryBytes,
      path: execPath,
      isApp,
    });
  }
  return items;
}

async function terminateProcess(pid, force = false) {
  if (!pid || pid <= 0) return { ok: false, error: 'PID không hợp lệ' };

  if (IS_WIN) {
    const args = force ? ['/F', '/PID', String(pid)] : ['/PID', String(pid)];
    const res = await execFileAsync('taskkill.exe', args, { timeout: 8000 });
    return { ok: res.ok, error: res.ok ? null : (res.stderr || 'Không thể dừng tiến trình') };
  }

  try {
    process.kill(pid, force ? 'SIGKILL' : 'SIGTERM');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getMonitorSnapshot() {
  const [disk, processes] = await Promise.all([
    getDiskMetrics(),
    getRunningProcesses(),
  ]);
  return {
    cpuPercent: getCpuUsagePercent(),
    memory: getMemoryMetrics(),
    disk,
    processes,
  };
}

module.exports = {
  getMonitorSnapshot,
  terminateProcess,
};
