const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function runService(name, cwd, args, color) {
  const proc = spawn(npmCmd, args, {
    cwd,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin,
  });

  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  proc.stdout.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.length) process.stdout.write(prefix + line + '\n');
    }
  });
  proc.stderr.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.length) process.stderr.write(prefix + line + '\n');
    }
  });
  proc.on('exit', (code) => {
    console.log(`${prefix}exited with code ${code}`);
  });
  return proc;
}

const backend = runService('backend', path.join(root, 'backend'), ['run', 'dev'], '36');
const frontend = runService('frontend', path.join(root, 'frontend'), ['run', 'dev'], '35');

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
