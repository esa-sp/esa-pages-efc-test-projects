// 三框架共用验收：默认启动原生生产构建；指定 EFC_CONSOLE_RUNTIME_DIR 后启动最终 ZIP 的 bootstrap。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { before, after, test } from 'node:test';

const projectDir = path.resolve(process.env.EFC_CONSOLE_PROJECT_DIR);
const appDir = path.resolve(process.env.EFC_CONSOLE_APP_DIR || projectDir);
const runtimeDir = process.env.EFC_CONSOLE_RUNTIME_DIR;
const injected = Boolean(runtimeDir);
const records = [];
let receiver;
let reply = (_record, res) => res.writeHead(204).end();
let app;

async function waitFor(predicate, message, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.fail(message);
}
async function freePort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const closed = once(child, 'close');
  const kill = signal => { try { process.kill(-child.pid, signal); } catch { child.kill(signal); } };
  kill('SIGTERM');
  const timer = setTimeout(() => kill('SIGKILL'), 5000);
  try { await closed; } finally { clearTimeout(timer); }
}
async function launch(directory, key, native = false) {
  const port = await freePort();
  const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'));
  const args = !native && injected ? ['__efc_runtime-bootstrap.mjs']
    : pkg.name.includes('astro') ? ['dist/server/entry.mjs']
      : pkg.name.includes('next') && !pkg.name.includes('nuxt')
        ? ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)]
        : ['.output/server/index.mjs'];
  const child = spawn(process.execPath, args, {
    cwd: directory, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', LANG: 'en_US.UTF-8', TZ: 'UTC',
      HOST: '127.0.0.1', PORT: String(port), NITRO_HOST: '127.0.0.1', NITRO_PORT: String(port),
      NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1',
      PCG_ASTRO_LOCAL_SERVER: '1', ESA_EFC_FUNCTION_LOG_KEY: key,
      PCG_LOG_FILE: path.join(directory, 'pcg-test.log'),
    },
  });
  let stdout = '', stderr = '', spawnError;
  child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  child.on('error', error => { spawnError = error; });
  const base = `http://127.0.0.1:${port}`;
  try {
    await waitFor(async () => {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) assert.fail(`应用提前退出：${stdout}\n${stderr}`);
      try { return (await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).status === 200; }
      catch { return false; }
    }, '应用未启动', 20000);
  } catch (error) { await stop(child); throw error; }
  return { child, base, stdout: () => stdout, stderr: () => stderr };
}
before(async () => {
  assert.ok(fs.existsSync(path.join(projectDir, 'console-scenarios.mjs')), '项目尚未实现 Console 场景');
  if (injected) {
    receiver = http.createServer((req, res) => {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        if (req.url === '/gateway-logs') {
          res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"accepted":1}');
          return;
        }
        assert.equal(req.method, 'POST');
        assert.equal(req.url, '/function-logs');
        assert.equal(req.headers['x-efc-function-log-key'], 'fixture-local-test');
        assert.ok(Buffer.byteLength(body) <= 65536);
        const record = JSON.parse(body);
        assert.deepEqual(Object.keys(record).sort(), ['host', 'level', 'log', 'path', 'request_id']);
        assert.ok(Buffer.byteLength(record.log) <= 32768);
        records.push(record);
        reply(record, res);
      });
    });
    receiver.listen(44772, '127.0.0.1');
    await once(receiver, 'listening');
  }
  app = await launch(injected ? path.resolve(runtimeDir) : appDir, injected ? 'fixture-local-test' : '');
}, { timeout: 25000 });
after(async () => {
  if (app) await stop(app.child);
  if (receiver?.listening) {
    receiver.closeAllConnections();
    await new Promise(resolve => receiver.close(resolve));
  }
});
async function request(route, marker, query = '', target = app) {
  const response = await fetch(`${target.base}/__console/${route}?marker=${marker}${query}`, {
    headers: { 'eagleeye-traceid': `trace-${marker}` }, signal: AbortSignal.timeout(10000),
  });
  return { status: response.status, json: await response.json(), headers: response.headers };
}
async function captured(marker, count, route, trace) {
  // PCG 自身日志也可能含入站 trace；这里只统计应用明确输出的场景标签。
  const matches = record => record.log.includes(`[efc-console] ${marker}`);
  await waitFor(() => records.filter(matches).length >= count,
    `未收到 ${marker} 的 ${count} 条日志`);
  const found = records.filter(matches);
  assert.equal(found.length, count);
  for (const record of found) {
    assert.equal(record.request_id, trace);
    assert.equal(record.path, `/__console/${route}`);
    assert.equal(record.host, new URL(app.base).host);
  }
  return found;
}
test('健康检查、首页和默认 marker', async () => {
  assert.deepEqual(await (await fetch(app.base + '/healthz')).json(), { ok: true });
  assert.equal((await (await fetch(app.base)).json()).project, path.basename(projectDir));
  const result = await request('levels', '');
  assert.equal(result.status, 200);
  assert.match(result.json.marker, /^[a-f0-9]{32}$/);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.equal((await request('unknown', 'unknown-test')).status, 404);
  // 仅 Astro 使用动态首段承载 __console，需验证该段不会开放其他场景路径。
  // Nuxt 的默认欢迎页接管其他页面路径，不属于 Console API 的 404 契约。
  if (path.basename(projectDir) === 'Console-astro')
    assert.equal((await fetch(app.base + '/other/levels')).status, 404);
});
test('原生模块加载日志仍可观察', async () => {
  await waitFor(() => app.stdout().includes('[efc-console][startup]'), '场景模块加载日志缺失');
});
test('六种 console 方法保留输出及级别', async () => {
  const result = await request('levels', 'levels-test');
  assert.equal(result.status, 200);
  assert.deepEqual(result.json.methods, ['log', 'info', 'debug', 'warn', 'error', 'dir']);
  await waitFor(() => ['log', 'info', 'debug', 'dir'].every(method => app.stdout().includes(`levels-test:${method}`))
    && ['warn', 'error'].every(method => app.stderr().includes(`levels-test:${method}`)), '原生输出缺失');
  if (injected) {
    const found = await captured('levels-test', 6, 'levels', 'trace-levels-test');
    for (const [method, level] of [['log', 'INFO'], ['info', 'INFO'], ['dir', 'INFO'], ['debug', 'DEBUG'], ['warn', 'WARNING'], ['error', 'ERROR']])
      assert.equal(found.find(record => record.log.includes(`levels-test:${method}`)).level, level);
  }
});
test('对象、Error 和多行日志', async () => {
  assert.equal((await request('format', 'format-test')).status, 200);
  await waitFor(() => app.stdout().includes('format-test:object') && app.stdout().includes('format-test:multiline')
    && app.stderr().includes('format-test:error'), '格式化输出缺失');
  if (injected) {
    const found = await captured('format-test', 3, 'format', 'trace-format-test');
    assert.ok(found.some(record => record.log.includes('nested') && record.log.includes('中文')));
    assert.ok(found.some(record => record.level === 'ERROR' && record.log.includes('Error:')));
    assert.ok(found.some(record => record.log.includes('\n第二行\n第三行')));
  }
});
test('长中文日志原生完整、采集按 UTF-8 截断', async () => {
  const result = await request('long', 'long-test');
  assert.equal(result.status, 200);
  assert.ok(result.json.bytes > 32768);
  await waitFor(() => app.stdout().includes('long-test:END'), '长日志原生输出缺失');
  if (injected) {
    const [record] = await captured('long-test:long', 1, 'long', 'trace-long-test');
    assert.ok(!record.log.includes('long-test:END'));
    assert.ok(!record.log.includes('\uFFFD'));
  }
});
test('并发异步请求及连续请求不串 marker 或 trace', async () => {
  const results = await Promise.all([
    request('async', 'async-slow', '&delayMs=100'), request('async', 'async-fast', '&delayMs=10'),
  ]);
  assert.ok(results.every(result => result.status === 200));
  await waitFor(() => app.stdout().includes('async-slow:after') && app.stdout().includes('async-fast:after'), '异步输出缺失');
  if (injected) { await captured('async-slow', 2, 'async', 'trace-async-slow'); await captured('async-fast', 2, 'async', 'trace-async-fast'); }
  for (const marker of ['async-seq-a', 'async-seq-b']) {
    assert.equal((await request('async', marker, '&delayMs=0')).status, 200);
    if (injected) await captured(marker, 2, 'async', `trace-${marker}`);
  }
});
test('子进程独立采集且不重复打印', async () => {
  assert.equal((await request('child', 'child-test')).status, 200);
  await waitFor(() => app.stdout().includes('child-test:child-log') && app.stderr().includes('child-test:child-error'), '子进程输出缺失');
  if (injected) {
    await waitFor(() => records.filter(record => record.log.includes('child-test:child-')).length >= 2, '子进程未采集');
    const found = records.filter(record => record.log.includes('child-test:child-'));
    assert.equal(found.length, 2);
    assert.deepEqual(found.map(record => record.level).sort(), ['ERROR', 'INFO']);
    assert.equal(new Set(found.map(record => record.request_id)).size, 1);
    for (const record of found) {
      assert.match(record.request_id, /^startup-[a-f0-9]{32}$/);
      assert.equal(record.host, ''); assert.equal(record.path, '');
    }
    await captured('child-test:parent', 1, 'child', 'trace-child-test');
  }
});
test('stdout/stderr 直写不属于 console 采集', async () => {
  assert.equal((await request('raw', 'raw-test')).status, 200);
  await waitFor(() => app.stdout().includes('raw-test:stdout-write') && app.stderr().includes('raw-test:stderr-write'), '直写输出缺失');
  if (injected) {
    await captured('raw-test:control', 1, 'raw', 'trace-raw-test');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.ok(!records.some(record => /raw-test:(stdout|stderr)-write/.test(record.log)));
  }
});
test('HTTP 500 对应 console.error', async () => {
  const result = await request('error', 'error-test');
  assert.equal(result.status, 500);
  assert.equal(result.json.error, '主动触发 HTTP 500 测试');
  await waitFor(() => app.stderr().includes('error-test:http-error'), '错误日志缺失');
  if (injected) assert.equal((await captured('error-test', 1, 'error', 'trace-error-test'))[0].level, 'ERROR');
});
test('marker、重复参数及 delayMs 有界校验', async () => {
  // OpenNext rebuilds the query string before the app validates the marker.
  const invalidCharacters = path.basename(projectDir) === 'Console-next'
    ? ['bad%21marker', 'a%2Fb']
    : ['bad%0Amarker', 'a%26b'];
  for (const marker of [...invalidCharacters, 'x'.repeat(81), 'one&marker=two'])
    assert.equal((await request('levels', marker)).status, 400, `marker=${marker}`);
  for (const delay of ['-1', '1001', 'NaN', '1.5', '0&delayMs=1'])
    assert.equal((await request('async', 'invalid-delay', `&delayMs=${delay}`)).status, 400, `delayMs=${delay}`);
});
test('缺少钩子时 report 不误报成功、不泄漏密钥', { skip: injected }, async () => {
  const result = await request('report', 'report-no-hook');
  assert.equal(result.status, 200);
  assert.equal(result.json.runtime.hookLoaded, false);
  assert.equal(result.json.upload.status, 'not_installed');
  assert.equal(result.json.upload.httpSucceeded, false);
  assert.equal(result.json.upload.attempts, 0);
});
for (const [code, succeeded] of [[204, true], [401, false], [500, false]]) {
  test(`真实钩子的 HTTP ${code} 诊断准确且不递归`, { skip: !injected }, async () => {
    reply = (_record, res) => res.writeHead(code).end();
    try {
      const marker = `report-http-${code}`;
      const { json, status } = await request('report', marker);
      assert.equal(status, 200);
      assert.equal(json.runtime.hookInstalled, true);
      assert.equal(json.upload.status, 'http_response');
      assert.equal(json.upload.statusCode, code);
      assert.equal(json.upload.responseCompleted, true);
      assert.equal(json.upload.httpSucceeded, succeeded);
      assert.equal(json.upload.attempts, 1);
      assert.ok(!JSON.stringify(json).includes('fixture-local-test'));
      await captured(marker, 1, 'report', `trace-${marker}`);
      await new Promise(resolve => setTimeout(resolve, 100));
      assert.ok(!records.some(record => record.log.includes('[efc-console-report]')));
    } finally { reply = (_record, res) => res.writeHead(204).end(); }
  });
}
test('并发 report 的成功和失败独立', { skip: !injected }, async () => {
  reply = (record, res) => setTimeout(() => res.writeHead(record.log.includes('report-denied') ? 401 : 204).end(), 20);
  try {
    const [denied, accepted] = await Promise.all([request('report', 'report-denied'), request('report', 'report-accepted')]);
    assert.equal(denied.json.upload.statusCode, 401);
    assert.equal(denied.json.upload.httpSucceeded, false);
    assert.equal(accepted.json.upload.statusCode, 204);
    assert.equal(accepted.json.upload.httpSucceeded, true);
  } finally { reply = (_record, res) => res.writeHead(204).end(); }
});
for (const [label, key, present] of [['缺失', '', false], ['非法', 'bad key', true]]) {
  test(`密钥${label}时 ZIP 仍可启动且不安装钩子`, { skip: !injected }, async () => {
    const quiet = await launch(path.resolve(runtimeDir), key);
    try {
      const marker = `report-key-${present}`;
      const { json } = await request('report', marker, '', quiet);
      // 无效密钥不会传播 NODE_OPTIONS；Next 的应用子进程可完全不加载钩子。
      // 安全契约是未安装、未上报且应用可服务，而非要求每个进程加载过模块。
      assert.equal(json.runtime.hookInstalled, false);
      assert.equal(json.runtime.logKeyPresent, present);
      assert.equal(json.runtime.logKeyValid, false);
      assert.equal(json.upload.status, 'not_installed');
      assert.equal(json.upload.attempts, 0);
      assert.equal(json.upload.httpSucceeded, false);
      assert.ok(!records.some(record => record.log.includes(marker)));
      if (key) {
        assert.ok(!JSON.stringify(json).includes(key));
        assert.ok(!quiet.stdout().includes(key) && !quiet.stderr().includes(key));
      }
    } finally { await stop(quiet.child); }
  });
}
test('端口不通时 report 返回真实 ECONNREFUSED，应用仍健康', { skip: !injected }, async () => {
  receiver.closeAllConnections();
  await new Promise(resolve => receiver.close(resolve));
  try {
    const { json } = await request('report', 'report-refused');
    assert.equal(json.upload.status, 'request_error');
    assert.equal(json.upload.errorCode, 'ECONNREFUSED');
    assert.equal(json.upload.attempts, 1);
    assert.equal(json.upload.responseReceived, false);
    assert.equal(json.upload.httpSucceeded, false);
    assert.deepEqual(await (await fetch(app.base + '/healthz')).json(), { ok: true });
  } finally {
    receiver.listen(44772, '127.0.0.1');
    await once(receiver, 'listening');
  }
});
test('HTTP 200 响应未结束时不能误报成功', { skip: !injected, timeout: 15000 }, async () => {
  reply = (_record, res) => { res.writeHead(200); res.flushHeaders(); };
  try {
    const { json } = await request('report', 'report-incomplete');
    assert.equal(json.upload.status, 'request_closed');
    assert.equal(json.upload.statusCode, 200);
    assert.equal(json.upload.responseReceived, true);
    assert.equal(json.upload.responseCompleted, false);
    assert.equal(json.upload.httpSucceeded, false);
    assert.ok(json.upload.elapsedMs >= 4500 && json.upload.elapsedMs < 5500);
  } finally { reply = (_record, res) => res.writeHead(204).end(); }
});
test('诊断单测：本轮 log 未采集时不误认其他 console 的上报', { skip: !injected, timeout: 15000 }, async () => {
  // 仅此失败分支单测加载 ZIP 的真实钩子并替换 log；完整 ZIP 验收仍走原 bootstrap。
  const script = `
    require(${JSON.stringify(path.resolve(runtimeDir || '.', '__efc_runtime-hooks.cjs'))});
    console.log = new (require('node:console').Console)(process.stdout, process.stderr).log;
    (async () => {
      const { handleConsole } = await import(${JSON.stringify(pathToFileURL(path.join(projectDir, 'console-scenarios.mjs')).href)});
      const pending = handleConsole(new URL('http://127.0.0.1/__console/report?marker=report-unobserved'));
      console.info('[diagnostic-noise] unrelated console');
      const response = await pending;
      process.stdout.write('DIAGNOSTIC_RESULT ' + await response.text() + '\\n');
    })().catch(error => { process.stderr.write(error.stack); process.exitCode = 1; });
  `;
  const { stdout } = await promisify(execFile)(process.execPath, ['-e', script], {
    cwd: projectDir, timeout: 10000,
    env: { PATH: process.env.PATH, ESA_EFC_FUNCTION_LOG_KEY: 'fixture-local-test' },
  });
  const result = JSON.parse(stdout.split('\n').find(line => line.startsWith('DIAGNOSTIC_RESULT ')).slice(18));
  assert.equal(result.runtime.hookInstalled, true);
  assert.equal(result.upload.status, 'not_observed');
  assert.equal(result.upload.attempts, 0);
  assert.equal(result.upload.httpSucceeded, false);
  assert.ok(records.some(record => record.log.includes('[diagnostic-noise]')));
  assert.ok(!records.some(record => record.log.includes('report-unobserved')));
});
test('部署探针完整触发场景并提供唯一 marker', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['probe.mjs', app.base], {
    cwd: projectDir, timeout: 30000, env: { PATH: process.env.PATH, LANG: 'en_US.UTF-8' },
  });
  assert.match(stdout, /✓12 ✗0/);
  const marker = stdout.match(/marker=(efc-[a-f0-9]{32})/)?.[1];
  assert.ok(marker);
  if (injected) {
    const matches = record => record.log.includes(`[efc-console] ${marker}`);
    await waitFor(() => records.filter(matches).length >= 21, '探针场景日志不完整');
    assert.equal(records.filter(matches).length, 21);
    for (const suffix of ['async-slow', 'async-fast'])
      await captured(`${marker}-${suffix}`, 2, 'async', `${marker}-${suffix}`);
  }
});
