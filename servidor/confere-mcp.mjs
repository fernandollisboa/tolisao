// confere o MCP num endereço de verdade, falando como um cliente: node servidor/confere-mcp.mjs <url da API>
// Só lê: abre, lista as ferramentas e pergunta de um evento que não existe (o banco tem que responder). Nunca cria
// evento. O servidor.yml roda depois de subir.
import assert from 'node:assert/strict';

const url = process.argv[2];
let id = 0;
/** um pedido na era do initialize, ou na da 2026-07-28 */
async function rpc(method, params = {}, nova = false) {
  const _meta = {
    'io.modelcontextprotocol/protocolVersion': '2026-07-28',
    'io.modelcontextprotocol/clientCapabilities': {},
  };
  const r = await fetch(`${url}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...(nova ? { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': method } : {}),
      ...(nova && params.name ? { 'Mcp-Name': params.name } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params: nova ? { ...params, _meta } : params }),
  });
  const t = await r.text();
  assert.equal(r.status, 200, `${method}: ${r.status} ${t.slice(0, 300)}`);
  const { result, error } = JSON.parse(t);
  assert.ok(result, JSON.stringify(error));
  return result;
}
const usa = async (name, args, nova) => {
  const r = await rpc('tools/call', { name, arguments: args }, nova);
  return r.isError ? r.content[0].text : r.structuredContent;
};

const abre = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'confere', version: '1' } };
assert.equal((await rpc('initialize', abre)).serverInfo.name, 'tolisa');
for (const nova of [false, true]) {
  const { tools } = await rpc('tools/list', {}, nova);
  assert.deepEqual(
    tools.map((f) => f.name),
    ['criar_evento', 'anotar_gasto', 'ver_conta', 'meus_eventos'],
  );
  assert.match(
    await usa('ver_conta', { evento: 'https://tolisa.com.br/?evento=nao-existe-mesmo' }, nova),
    /^Não achei/,
  );
}
// quem conecta procura login antes: tem que ouvir que não tem (404), e não que é proibido
for (const c of ['oauth-protected-resource/mcp', 'oauth-protected-resource', 'oauth-authorization-server'])
  assert.equal((await fetch(`${url}/.well-known/${c}`)).status, 404, c);
// o código pessoal inventado não abre nada, nem pelo MCP nem pelo endereço
const inventado = 'naoexiste'.padEnd(32, '0');
assert.match(await usa('meus_eventos', { codigo: inventado }), /^Esse código não vale/);
const r = await fetch(`${url}/meus-eventos`, { headers: { Authorization: `Bearer ${inventado}` } });
assert.equal(r.status, 404);
console.log('MCP: abre, lista e lê o banco, nas duas eras do protocolo');
