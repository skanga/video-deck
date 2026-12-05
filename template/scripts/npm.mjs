// Windows .cmd shims need a shell. Invoke npm's JavaScript entrypoint instead so paths
// (including cache paths passed as arguments) never pass through cmd.exe quoting.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Like Node's own npm.cmd shim: an npm installed globally (`npm install -g npm`) takes precedence
// over the copy bundled with Node. npm-prefix.js prints the global prefix that holds it.
function globalNpmCli(dir) {
  const prefixJs = path.join(dir, 'node_modules/npm/bin/npm-prefix.js');
  if (!fs.existsSync(prefixJs)) return undefined;
  try {
    const prefix = execFileSync(process.execPath, [prefixJs], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000 }).trim();
    return prefix ? path.join(prefix, 'node_modules/npm/bin/npm-cli.js') : undefined;
  } catch { return undefined; }
}

export function npmCommand({ platform = process.platform, env = process.env, executable = process.execPath } = {}) {
  if (platform !== 'win32') return { file: 'npm', args: [] };
  const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path');
  const dirs = [path.dirname(executable), ...(env[pathKey] ?? '').split(';').filter(Boolean).map(dir => dir.replace(/^"|"$/g, ''))];
  const candidates = [env.npm_execpath, ...dirs.flatMap(dir => [globalNpmCli(dir), path.join(dir, 'node_modules/npm/bin/npm-cli.js')])];
  const cli = candidates.find(file => file && path.basename(file) === 'npm-cli.js' && fs.existsSync(file));
  if (!cli) throw new Error('Cannot find npm-cli.js. Install npm alongside Node.js or add its installation directory to PATH.');
  return { file: executable, args: [cli] };
}

export function runNpm(args, { cwd, stdio = 'inherit', timeout } = {}) {
  const command = npmCommand();
  return execFileSync(command.file, [...command.args, ...args], { cwd, stdio, timeout });
}
