const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const env = require('../config/env');

const JUDGE0_LANGUAGE_IDS = {
  c: 50,
  cpp: 54,
  java: 62,
  javascript: 63,
  python: 71,
};

const MAX_OUTPUT_BYTES = 64 * 1024;

function truncateOutput(text) {
  if (!text) return '';
  if (text.length <= MAX_OUTPUT_BYTES) return text;
  return text.slice(0, MAX_OUTPUT_BYTES) + '\n... [output truncated]';
}

function getExecutionProvider() {
  if (env.executionMode === 'judge0') return 'judge0';
  if (env.executionMode === 'local-worker') return 'local-worker';
  return env.judge0ApiUrl ? 'judge0' : 'local-worker';
}

/**
 * Primary production execution path: isolated Judge0 API
 */
async function executeWithJudge0({ language, code, stdin = '' }) {
  const languageId = JUDGE0_LANGUAGE_IDS[language];
  if (!languageId) {
    throw new Error(`Unsupported language: ${language}`);
  }
  if (!env.judge0ApiUrl) {
    throw new Error('JUDGE0_API_URL is not configured.');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (env.judge0ApiKey) {
    headers['X-RapidAPI-Key'] = env.judge0ApiKey;
    headers['X-RapidAPI-Host'] = env.judge0ApiHost;
  }

  const url = `${env.judge0ApiUrl}/submissions?base64_encoded=true&wait=true`;
  const payload = {
    language_id: languageId,
    source_code: Buffer.from(code, 'utf8').toString('base64'),
    stdin: Buffer.from(stdin || '', 'utf8').toString('base64'),
    cpu_time_limit: Math.max(1, Math.floor(env.executionTimeoutMs / 1000)),
    wall_time_limit: Math.max(2, Math.floor(env.executionTimeoutMs / 1000) + 2),
    memory_limit: 128000, // 128 MB
    enable_network: false,
  };

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Judge0 API error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const decode = (val) => (val ? Buffer.from(val, 'base64').toString('utf8') : '');

  const stdout = truncateOutput(decode(data.stdout));
  const stderr = truncateOutput(decode(data.stderr));
  const compileOutput = truncateOutput(decode(data.compile_output));
  const statusId = data.status?.id || 0;
  const statusDesc = data.status?.description || 'Unknown';
  const hasError = statusId !== 3 || Boolean(stderr) || Boolean(compileOutput);

  return {
    provider: 'judge0',
    language,
    stdout,
    stderr,
    compileOutput,
    errorOutput: [compileOutput, stderr].filter(Boolean).join('\n').trim(),
    status: statusDesc,
    statusId,
    hasError,
    time: data.time ? `${data.time}s` : 'N/A',
    memory: data.memory ? `${data.memory} KB` : 'N/A',
    exitCode: statusId === 3 ? 0 : 1,
  };
}

function runSubprocess(command, args, { cwd, stdin = '', timeoutMs = 5000 }) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    // Minimal sanitized environment so backend secrets (JWT/API keys) are never exposed
    const safeEnv = {
      PATH:
        process.env.PATH ||
        '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
      SYSTEMROOT: process.env.SYSTEMROOT || '',
      TEMP: cwd,
      TMP: cwd,
      PYTHONDONTWRITEBYTECODE: '1',
      PYTHONUNBUFFERED: '1',
    };

    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: safeEnv,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      resolve({
        stdout: '',
        stderr: `Failed to launch runtime '${command}': ${err.message}`,
        exitCode: 127,
        timeMs: Date.now() - startedAt,
        timedOut: false,
      });
      return;
    }

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        try { child.kill(); } catch {}
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        stdout: truncateOutput(stdout),
        stderr: `Runtime error: ${err.message}`,
        exitCode: 127,
        timeMs: Date.now() - startedAt,
        timedOut: false,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        stdout: truncateOutput(stdout),
        stderr: truncateOutput(stderr),
        exitCode: timedOut ? 124 : code ?? 1,
        timeMs: Date.now() - startedAt,
        timedOut,
      });
    });

    if (stdin) {
      try {
        child.stdin.write(stdin);
      } catch {}
    }
    try {
      child.stdin.end();
    } catch {}
  });
}

/**
 * Localhost development fallback: executes in an isolated temporary directory
 * subprocess with scrubbed environment variables and strict timeouts.
 * Production deployments should ALWAYS set EXECUTION_MODE=judge0.
 */
async function executeWithLocalWorker({ language, code, stdin = '' }) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'collabcode-'));
  const timeoutMs = env.executionTimeoutMs || 5000;

  try {
    let result;
    let compileOutput = '';

    if (language === 'python') {
      const file = path.join(workDir, 'main.py');
      fs.writeFileSync(file, code, 'utf8');
      const pyCandidates =
        process.platform === 'win32'
          ? ['python', 'py', 'python3']
          : ['python3', 'python', '/usr/bin/python3', '/usr/local/bin/python3'];
      for (const cmd of pyCandidates) {
        const args = cmd === 'py' ? ['-3', '-I', file] : ['-I', file];
        result = await runSubprocess(cmd, args, { cwd: workDir, stdin, timeoutMs });
        if (result.exitCode !== 127) break;
      }
      if (!result || result.exitCode === 127) {
        return {
          provider: 'local-worker',
          language,
          stdout: '',
          stderr: '',
          compileOutput:
            'Python runtime is not installed on this server. Configure JUDGE0_API_URL in Render/env variables, or deploy using the updated Dockerfile (which includes Python 3, GCC, G++, and Java).',
          errorOutput: 'Python runtime not installed on server. Configure JUDGE0_API_URL or use the updated Dockerfile.',
          status: 'Runtime Unavailable',
          statusId: 13,
          hasError: true,
          time: '0.000s',
          memory: 'N/A',
          exitCode: 127,
        };
      }
    } else if (language === 'javascript') {
      const file = path.join(workDir, 'main.js');
      fs.writeFileSync(file, code, 'utf8');
      result = await runSubprocess(process.execPath, ['--max-old-space-size=128', file], {
        cwd: workDir,
        stdin,
        timeoutMs,
      });
    } else if (language === 'java') {
      const file = path.join(workDir, 'Main.java');
      fs.writeFileSync(file, code, 'utf8');
      const compile = await runSubprocess('javac', ['Main.java'], { cwd: workDir, timeoutMs: 8000 });
      if (compile.exitCode === 127) {
        return {
          provider: 'local-worker',
          language,
          stdout: '',
          stderr: '',
          compileOutput:
            'Java compiler (javac) is not installed on this server. Configure JUDGE0_API_URL in env variables, or deploy using the updated Dockerfile.',
          errorOutput: 'Java compiler not installed on server. Set JUDGE0_API_URL or use the updated Dockerfile.',
          status: 'Compiler Unavailable',
          statusId: 13,
          hasError: true,
          time: '0.000s',
          memory: 'N/A',
          exitCode: 127,
        };
      }
      if (compile.exitCode !== 0) {
        return {
          provider: 'local-worker',
          language,
          stdout: '',
          stderr: '',
          compileOutput: compile.stderr || compile.stdout || 'Java compilation failed.',
          errorOutput: (compile.stderr || compile.stdout || 'Java compilation failed.').trim(),
          status: 'Compilation Error',
          statusId: 6,
          hasError: true,
          time: `${(compile.timeMs / 1000).toFixed(3)}s`,
          memory: 'Local',
          exitCode: compile.exitCode,
        };
      }
      result = await runSubprocess('java', ['-Xmx128m', 'Main'], { cwd: workDir, stdin, timeoutMs });
    } else if (language === 'c' || language === 'cpp') {
      const isCpp = language === 'cpp';
      const src = path.join(workDir, isCpp ? 'main.cpp' : 'main.c');
      const out = path.join(workDir, process.platform === 'win32' ? 'main.exe' : 'main');
      fs.writeFileSync(src, code, 'utf8');
      const compiler = isCpp ? 'g++' : 'gcc';
      const compile = await runSubprocess(compiler, [src, '-o', out], { cwd: workDir, timeoutMs: 8000 });
      if (compile.exitCode === 127) {
        return {
          provider: 'local-worker',
          language,
          stdout: '',
          stderr: '',
          compileOutput: `${compiler} compiler is not installed on localhost. Configure JUDGE0_API_URL in backend/.env to run ${language.toUpperCase()} remotely.`,
          errorOutput: `${compiler} not installed. Set JUDGE0_API_URL in backend/.env.`,
          status: 'Compiler Unavailable',
          statusId: 13,
          hasError: true,
          time: '0.000s',
          memory: 'N/A',
          exitCode: 127,
        };
      }
      if (compile.exitCode !== 0) {
        return {
          provider: 'local-worker',
          language,
          stdout: '',
          stderr: '',
          compileOutput: compile.stderr || compile.stdout || 'Compilation failed.',
          errorOutput: (compile.stderr || compile.stdout || 'Compilation failed.').trim(),
          status: 'Compilation Error',
          statusId: 6,
          hasError: true,
          time: `${(compile.timeMs / 1000).toFixed(3)}s`,
          memory: 'Local',
          exitCode: compile.exitCode,
        };
      }
      result = await runSubprocess(out, [], { cwd: workDir, stdin, timeoutMs });
    } else {
      throw new Error(`Unsupported language: ${language}`);
    }

    const timeStr = `${(result.timeMs / 1000).toFixed(3)}s`;
    if (result.timedOut) {
      return {
        provider: 'local-worker',
        language,
        stdout: result.stdout,
        stderr: `Time Limit Exceeded (${timeoutMs}ms).`,
        compileOutput,
        errorOutput: `Time Limit Exceeded (${timeoutMs}ms). Check for infinite loops or blocking input.`,
        status: 'Time Limit Exceeded',
        statusId: 5,
        hasError: true,
        time: timeStr,
        memory: 'Local',
        exitCode: 124,
      };
    }

    const hasError = result.exitCode !== 0 || Boolean(result.stderr && result.stderr.trim());
    return {
      provider: 'local-worker',
      language,
      stdout: result.stdout,
      stderr: result.stderr,
      compileOutput,
      errorOutput: [compileOutput, result.stderr].filter(Boolean).join('\n').trim(),
      status: hasError ? 'Runtime Error' : 'Accepted',
      statusId: hasError ? 11 : 3,
      hasError,
      time: timeStr,
      memory: 'Local (≤128 MB)',
      exitCode: result.exitCode,
    };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {}
  }
}

async function executeCode({ language, code, stdin = '' }) {
  const provider = getExecutionProvider();
  if (provider === 'judge0') {
    return executeWithJudge0({ language, code, stdin });
  }
  return executeWithLocalWorker({ language, code, stdin });
}

module.exports = {
  executeCode,
  getExecutionProvider,
  JUDGE0_LANGUAGE_IDS,
};
