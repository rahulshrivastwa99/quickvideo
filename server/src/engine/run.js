// @ts-check
import { spawn } from 'node:child_process';

// Child processes get only harmless settings, never keys or database addresses.
const safeEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) =>
    /^(PATH|HOME|LANG|TMPDIR|LD_LIBRARY_PATH|SYSTEMROOT|TEMP|TMP|USERPROFILE|LOCALAPPDATA|.*CHROME.*|PUPPETEER_.*|PLAYWRIGHT_BROWSERS_PATH)$/i.test(
      k,
    ),
  ),
);

/** @param {string} cmd @param {string[]} args @param {{timeout?: number, cwd?: string, env?: Record<string,string>}} [o] */
export function run(cmd, args, { timeout = 120000, cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    const unix = process.platform !== 'win32';
    const p = spawn(cmd, args, {
      cwd,
      env: { ...safeEnv, ...env },
      detached: unix,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      try {
        if (unix && p.pid) process.kill(-p.pid, 'SIGKILL');
        else p.kill('SIGKILL');
      } catch {}
    }, timeout);
    p.stdout.on('data', (d) => (out = (out + d).slice(-400000)));
    p.stderr.on('data', (d) => (err = (err + d).slice(-400000)));
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ out, err });
      else
        reject(
          new Error(
            `${cmd.split('/').pop()} ${late ? 'took too long' : `stopped with code ${code}`}: ${err.slice(-600)}`,
          ),
        );
    });
  });
}
