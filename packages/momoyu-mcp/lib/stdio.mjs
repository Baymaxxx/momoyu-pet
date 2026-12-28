import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { callTool, tools } from './momoyu.mjs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const protocols = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(request, session) {
  if (!isObject(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
    return fail(null, -32600, 'Invalid request');
  }
  const { id, method, params = {} } = request;
  if (id === undefined) {
    if (method === 'notifications/initialized' && session.protocol) session.initialized = true;
    return; // Notifications, including unknown ones, never receive a response.
  }
  if (typeof id !== 'string' && !Number.isSafeInteger(id)) return fail(null, -32600, 'Invalid id');
  const ok = result => ({ jsonrpc: '2.0', id, result });
  if (!isObject(params)) return fail(id, -32602, 'Expected an object for params');
  if (method === 'ping') return ok({});
  if (method === 'initialize') {
    if (session.protocol) return fail(id, -32600, 'Session already initialized');
    session.protocol = protocols.includes(params.protocolVersion) ? params.protocolVersion : protocols[0];
    return ok({
      protocolVersion: session.protocol, capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'momoyu', version },
    });
  }
  if (!session.protocol) return fail(id, -32002, 'Initialize first');
  if (method === 'tools/list') return ok({ tools });
  if (method !== 'tools/call') return fail(id, -32601, 'Method not found');

  const result = await callTool(params.name, params.arguments);
  if (result.status === 'invalid_arguments') return fail(id, -32602, 'Unknown tool or invalid arguments');
  const isError = ['bridge_unavailable', 'launch_failed', 'not_detected'].includes(result.status);
  return ok({ content: [{ type: 'text', text: JSON.stringify(result) }], isError });
}

export async function serve(input = process.stdin, output = process.stdout) {
  const session = {};
  async function send(response) {
    if (response && !output.write(JSON.stringify(response) + '\n')) await once(output, 'drain');
  }
  async function line(text) {
    if (!text.trim()) return;
    let request;
    try { request = JSON.parse(text); } catch { return send(fail(null, -32700, 'Parse error')); }
    try { await send(await handle(request, session)); }
    catch { await send(fail(request?.id ?? null, -32603, 'Internal error')); }
  }

  // Newline-delimited JSON. Drop oversized frames without keeping them in memory.
  let pending = '';
  let tooLong = false;
  input.setEncoding('utf8');
  for await (const chunk of input) {
    const parts = chunk.split('\n');
    for (let i = 0; i < parts.length; i++) {
      if (pending.length + parts[i].length > 1024 * 1024) tooLong = true;
      if (!tooLong) pending += parts[i];
      if (i < parts.length - 1) {
        if (tooLong) await send(fail(null, -32600, 'Request too large'));
        else await line(pending);
        pending = '';
        tooLong = false;
      }
    }
  }
  if (!tooLong && pending) await line(pending);
}
