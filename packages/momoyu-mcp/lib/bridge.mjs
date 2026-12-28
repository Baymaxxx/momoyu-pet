import { readFileSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';

// src-tauri/src/{config,lib,mcp}.rs. Never scan for a port or enable the user's switch.
export function bridgePort(profile) {
  if (!profile) return 27520;
  const path = join(profile, 'settings.json');
  try {
    const file = statSync(path);
    if (!file.isFile() || file.size > 1024 * 1024) return null;
    const { mcpEnabled, mcpPort } = JSON.parse(readFileSync(path, 'utf8'));
    if (mcpEnabled !== true) return null;
    if (mcpPort === undefined || mcpPort === 0) return 27520;
    return Number.isInteger(mcpPort) && mcpPort > 0 && mcpPort <= 65535 ? mcpPort : null;
  } catch (error) {
    // A sandboxed app can have a private profile. Only try the known default.
    return error.code === 'ENOENT' ? 27520 : null;
  }
}

function localJson(port, path, payload) {
  const body = payload && JSON.stringify(payload);
  return new Promise(resolve => {
    const req = request({
      hostname: '127.0.0.1', port, path, agent: false, signal: AbortSignal.timeout(1200),
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {},
    }, res => {
      res.on('error', () => resolve(null));
      if (res.statusCode !== 200 || !/^application\/json\b/i.test(res.headers['content-type'] ?? '')) {
        res.destroy();
        return resolve(null);
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        data += chunk;
        if (data.length > 16384) {
          res.destroy();
          resolve(null);
        }
      });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    req.end(body);
  });
}

export async function probe(port) {
  if (!port) return false;
  const info = await localJson(port, '/health');
  // The Momoyu build still advertises its upstream wire name.
  return info?.ok === true && info.name === 'kurocat' && typeof info.version === 'string'
    && info.mcpEndpoint === '/mcp' && info.hookEndpoint === '/hook'
    && info.agentEventEndpoint === '/agent/event';
}

export const actions = { celebrate: 'happy', peek: 'curious', purr: 'pet', rest: 'sleep' };
const messages = { celebrate: '好消息！一起庆祝吧！', peek: '探头看看你。', purr: '呼噜呼噜～', rest: '一起歇一会儿吧。' };

export async function react(port, reaction, message) {
  const action = actions[reaction];
  const receipt = await localJson(port, '/hook', {
    source: 'Momoyu', action, text: message ?? messages[reaction], sound: false,
  });
  return receipt?.ok === true && receipt.dispatched === true
    && receipt.event?.kind === 'action' && receipt.event.action === action;
}
