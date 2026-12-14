// A stop of the service (drain) waits for the running tool call of every engine, not only Claude Code's (R2-E3): a
// command Taskdesk's own loop runs finishes and its result is kept before the session ends for the restart. Runs the
// loop against a fake OpenAI-compatible server (no model); the command waits for a file the test writes.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { until } from './testuntil.ts';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-draintools-'));
const data = path.join(dir, 'data');
const work = path.join(dir, 'work');
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(work);
process.env.TASKDESK_DATA = data;
process.env.HOME = dir;
process.env.USERPROFILE = dir;
process.env.TASKDESK_MOBILE = '0';
process.env.TASKDESK_OWN_LOOP = '1';
process.env.TASKDESK_LOOP_CONTEXT = '100000';
process.env.TASKDESK_CRASH_RETRIES = '0';

const command = 'echo started > started; while [ ! -f release ]; do sleep 0.05; done; echo finished > finished; echo done';
/** The first chat request gets a Bash call (the command above); the next one is never answered (the model still
 *  thinks when the drain ends the session). */
let calls = 0;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const j = (body ? JSON.parse(body) : {}) as { messages?: unknown[] };
    if (!j.messages) return void res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    calls++;
    if (calls > 1) return;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (o: unknown) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    send({ id: 'g', choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'Bash', arguments: JSON.stringify({ command }) } }] } }] });
    send({ id: 'g', choices: [{ delta: {}, finish_reason: 'tool_calls' }] });
    send({ id: 'g', model: 'mock', choices: [], usage: { prompt_tokens: 10, completion_tokens: 1 } });
    res.end('data: [DONE]\n\n');
  });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

const store = await import('./store.ts');
const providers = await import('./providers.ts');
const { send, drain } = await import('./runner.ts');
after(() => {
  server.closeAllConnections();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const p = providers.addProvider({ kind: 'lmstudio', name: 'Loop', baseUrl: url, models: ['mock'] });
assert.equal(providers.engineOf(providers.getProvider(p.id)), 'loop');

test('drain waits for the tool call the own loop runs, then ends the session at that safe point (R2-E3)', async () => {
  const t = store.createTask({ prompt: 'p', cwd: work, model: 'mock', provider: p.id });
  void send(t.id, 'run the tests', 'continue', 'person');
  await until('the command runs', () => fs.existsSync(path.join(work, 'started')), 30_000, { detail: () => JSON.stringify(store.getEvents(t.id).slice(-4)) });
  let drained = false;
  const result = drain(20_000).then((r) => {
    drained = true;
    return r;
  });
  // allow: a negative wait, the drain must not end the session while its command still runs
  await new Promise((r) => setTimeout(r, 1000));
  assert.equal(drained, false, 'the drain still waits for the running command');
  fs.writeFileSync(path.join(work, 'release'), '');
  const r = await result;
  assert.ok(fs.existsSync(path.join(work, 'finished')), 'the command ran to its end');
  assert.equal(r.forced, 0, 'no session was cut off in the middle of a tool call');
  assert.equal(r.parked, 1);
  const row = store.getEvents(t.id).find((e) => e.kind === 'tool' && e.name === 'Bash') as { result?: string } | undefined;
  assert.match(row?.result ?? '', /done/, 'the command result is in the chat (and the session)');
  assert.equal(store.getTask(t.id)?.busy, true, 'the task stays busy: it goes on after the restart');
  // The loop session keeps the result, so the turn after the restart goes on from it.
  const sessions = fs.readdirSync(path.join(data, 'loop')).filter((f) => f.endsWith('.json'));
  assert.equal(sessions.length, 1);
  const kept = JSON.parse(fs.readFileSync(path.join(data, 'loop', sessions[0]), 'utf8')) as { messages: { role: string; content: unknown }[] };
  assert.ok(kept.messages.some((m) => m.role === 'tool' && /done/.test(String(m.content))), 'the tool result is in the session');
});

test('ACP: a tool call counts as running from its start until a completed or failed status (R2-E3)', async () => {
  const { Updates } = await import('./antigravity.ts');
  const open = new Set<string>();
  const u = new Updates({ text: () => {}, tool: () => {}, context: () => {} }, [], open);
  u.on({ sessionUpdate: 'tool_call', toolCallId: 'a', kind: 'execute', title: 'npm test', status: 'in_progress' });
  u.on({ sessionUpdate: 'tool_call', toolCallId: 'b', kind: 'execute', title: 'git push', status: 'pending' });
  assert.deepEqual([...open], ['a', 'b']);
  u.on({ sessionUpdate: 'tool_call_update', toolCallId: 'a', status: 'completed' });
  u.on({ sessionUpdate: 'tool_call_update', toolCallId: 'b', status: 'failed' });
  assert.equal(open.size, 0);
});

test('ACP: an update that comes after the completed or failed status does not open the call again (R2-E3 review)', async () => {
  const { Updates } = await import('./antigravity.ts');
  const open = new Set<string>();
  const u = new Updates({ text: () => {}, tool: () => {}, context: () => {} }, [], open);
  u.on({ sessionUpdate: 'tool_call', toolCallId: 'a', kind: 'execute', title: 'npm test', status: 'in_progress' });
  u.on({ sessionUpdate: 'tool_call_update', toolCallId: 'a', status: 'completed' });
  // Late output or a title after the end: drain must not wait for a call that no longer runs.
  u.on({ sessionUpdate: 'tool_call_update', toolCallId: 'a', content: [{ type: 'content', content: { type: 'text', text: 'ok' } }] });
  u.on({ sessionUpdate: 'tool_call_update', toolCallId: 'a', status: 'in_progress' });
  assert.equal(open.size, 0);
  // Another call still opens and closes as before.
  u.on({ sessionUpdate: 'tool_call', toolCallId: 'b', kind: 'execute', title: 'ls', status: 'pending' });
  assert.deepEqual([...open], ['b']);
});
