const { execFile } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

const IS_WIN = process.platform === 'win32';

function execFileAsync(cmd, args = [], options = {}) {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      {
        maxBuffer: 32 * 1024 * 1024,
        timeout: options.timeout || 20000,
        windowsHide: true,
        ...options,
      },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error ? error.code : 0,
          stdout: (stdout || '').toString(),
          stderr: (stderr || '').toString(),
          error,
        });
      }
    );
  });
}

/**
 * Run a PowerShell script cleanly with UTF-8 output encoding.
 */
async function runPowerShell(script, timeout = 25000) {
  if (!IS_WIN) {
    return { ok: false, stdout: '', stderr: 'Not running on Windows' };
  }
  const wrapped = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n${script}`;
  const encoded = Buffer.from(wrapped, 'utf16le').toString('base64');
  return execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { timeout }
  );
}

/**
 * Validate that a leftover path on Windows is strictly inside safe user/program data directories
 * and never points to Windows system folders or drive roots.
 */
function isSafeWindowsLeftoverPath(targetPath) {
  if (!IS_WIN || !targetPath || typeof targetPath !== 'string') return false;
  const resolved = path.win32.resolve(targetPath);
  const lower = resolved.toLowerCase();

  if (!fs.existsSync(resolved)) return false;

  // Never touch Windows or root directories
  const blockedPrefixes = [
    'c:\\windows',
    'c:\\program files\\windowsapps',
    'c:\\programdata\\microsoft',
  ];
  for (const blocked of blockedPrefixes) {
    if (lower === blocked || lower.startsWith(blocked + '\\')) return false;
  }

  const allowedRoots = [
    process.env.APPDATA,
    process.env.LOCALAPPDATA,
    process.env.PROGRAMDATA,
    process.env.TEMP,
    path.win32.join(os.homedir(), 'AppData', 'LocalLow'),
  ]
    .filter(Boolean)
    .map((p) => path.win32.resolve(p).toLowerCase());

  return allowedRoots.some((root) => lower.startsWith(root + '\\') && lower !== root);
}

/**
 * Parse a Windows UninstallString into executable + arguments when possible.
 */
function parseCommandLine(cmdStr) {
  const trimmed = (cmdStr || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('"')) {
    const endQuote = trimmed.indexOf('"', 1);
    if (endQuote !== -1) {
      const exe = trimmed.slice(1, endQuote);
      const rest = trimmed.slice(endQuote + 1).trim();
      return { exe, args: splitArgs(rest) };
    }
  }

  const parts = splitArgs(trimmed);
  if (parts.length === 0) return null;
  return { exe: parts[0], args: parts.slice(1) };
}

function splitArgs(str) {
  const args = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (/\s/.test(ch) && !inQuotes) {
      if (current) {
        args.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) args.push(current);
  return args;
}

module.exports = {
  IS_WIN,
  execFileAsync,
  runPowerShell,
  isSafeWindowsLeftoverPath,
  parseCommandLine,
};
