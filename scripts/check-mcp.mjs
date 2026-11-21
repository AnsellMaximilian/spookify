import { readText, projectRoot, requireNode } from './lib/project.mjs';

requireNode();
const { mcpServers } = JSON.parse(await readText(projectRoot, '.kiro/settings/mcp.json'));

async function checkRemote(name, config) {
  const configuredHeaders = Object.fromEntries(Object.entries(config.headers ?? {}).map(([key, value]) => [key, value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, variable) => {
    if (!process.env[variable]) throw new Error('Missing environment variable ' + variable);
    return process.env[variable];
  })]));
  const headers = { ...configuredHeaders, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  async function request(message) {
    const response = await fetch(config.url, { method: 'POST', headers, body: JSON.stringify(message), signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const session = response.headers.get('mcp-session-id');
    if (session) headers['Mcp-Session-Id'] = session;
    if (!message.id) { await response.body?.cancel(); return; }
    const body = await response.text();
    const replies = response.headers.get('content-type')?.includes('text/event-stream')
      ? [...body.matchAll(/^data:\s*(.+)$/gm)].map((match) => JSON.parse(match[1]))
      : [JSON.parse(body)];
    const reply = replies.find((entry) => entry.id === message.id);
    if (reply?.error) throw new Error(reply.error.message);
    if (!reply?.result) throw new Error('No MCP result returned');
    return reply.result;
  }
  const initialized = await request({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'spookify-mcp-check', version: '0.1.0' } } });
  headers['MCP-Protocol-Version'] = initialized.protocolVersion;
  await request({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const tools = await request({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  console.log(name + ': connected; ' + tools.tools.length + ' tools listed (' + tools.tools.map((tool) => tool.name).join(', ') + ')');
}

await Promise.all(Object.entries(mcpServers).map(async ([name, config]) => {
  if (config.disabled) { console.log(name + ': disabled'); return; }
  if (!config.url) { console.log(name + ': local server; verify connection in Kiro'); return; }
  try { await checkRemote(name, config); }
  catch (error) { console.error(name + ': ' + error.message); process.exitCode = 1; }
}));
