'use strict';
// Conexao do Claude: OAuth (descoberta, registro, autorizacao, token) e as ferramentas do MCP.
// Roda com: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { criarBanco, subirServidor, entrar } = require('./ajuda');

const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';
const CAB = { 'Content-Type': 'application/json', 'X-Requested-With': 'kanban' };

const subir = (porta) => subirServidor(criarBanco(), porta, { URL_PUBLICA: 'http://127.0.0.1:' + porta });
const registrar = (base, uris) => fetch(base + '/oauth/register', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: uris }),
});
const trocar = (base, campos) => fetch(base + '/oauth/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campos),
});
function pkce() {
  const verificador = crypto.randomBytes(32).toString('base64url');
  return { verificador, desafio: crypto.createHash('sha256').update(verificador).digest('base64url') };
}

// registro -> authorize -> pedido na tela -> aprovar (ou recusar); devolve a URL de volta ao cliente
async function autorizar(base, cookie, opcoes) {
  const o = Object.assign({ redirect: CLAUDE, aprovar: true }, opcoes);
  const cli = await (await registrar(base, [o.registrar || o.redirect])).json();
  const p = pkce();
  const q = new URLSearchParams({
    response_type: 'code', client_id: cli.client_id, redirect_uri: o.redirect, code_challenge: p.desafio,
    code_challenge_method: 'S256', state: 'xyz', resource: base + '/mcp',
  });
  const r = await fetch(base + '/oauth/authorize?' + q, { redirect: 'manual' });
  assert.strictEqual(r.status, 302);
  const id = r.headers.get('location').split('#/autorizar/')[1];
  assert.ok(id, 'redireciona para o consentimento');
  const info = await fetch(base + '/api/oauth/pedidos/' + id, { headers: { Cookie: cookie } });
  assert.strictEqual(info.status, 200);
  const pedido = await info.json();
  const resp = await (await fetch(base + '/api/oauth/pedidos/' + id, {
    method: 'POST', headers: Object.assign({ Cookie: cookie }, CAB), body: JSON.stringify({ aprovar: o.aprovar }),
  })).json();
  return { client_id: cli.client_id, verificador: p.verificador, volta: new URL(resp.redirect), pedido };
}
async function conectar(base, cookie) {
  const a = await autorizar(base, cookie);
  const r = await trocar(base, {
    grant_type: 'authorization_code', code: a.volta.searchParams.get('code'), redirect_uri: CLAUDE,
    client_id: a.client_id, code_verifier: a.verificador,
  });
  assert.strictEqual(r.status, 200);
  return Object.assign(await r.json(), { client_id: a.client_id });
}

let seq = 0;
async function mcp(base, token, method, params) {
  const r = await fetch(base + '/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++seq, method, params }),
  });
  return { status: r.status, corpo: r.status === 200 ? await r.json() : null };
}
async function chamar(base, token, name, args) {
  const r = await mcp(base, token, 'tools/call', { name, arguments: args || {} });
  const res = r.corpo.result;
  return res.isError ? { erro: res.content[0].text } : JSON.parse(res.content[0].text);
}

test('descoberta OAuth e 401 do MCP apontando para a metadata', async () => {
  const s = await subir(8150);
  try {
    const recurso = await (await fetch(s.base + '/.well-known/oauth-protected-resource')).json();
    assert.strictEqual(recurso.resource, s.base + '/mcp');
    assert.deepStrictEqual(recurso.authorization_servers, [s.base]);
    const as = await (await fetch(s.base + '/.well-known/oauth-authorization-server')).json();
    assert.strictEqual(as.issuer, s.base);
    assert.strictEqual(as.registration_endpoint, s.base + '/oauth/register');
    assert.deepStrictEqual(as.code_challenge_methods_supported, ['S256']);
    assert.strictEqual(as.client_id_metadata_document_supported, undefined); // o Claude cai no registro dinamico
    assert.strictEqual((await (await fetch(s.base + '/.well-known/openid-configuration')).json()).issuer, s.base);

    const sem = await fetch(s.base + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.strictEqual(sem.status, 401);
    const desafio = sem.headers.get('www-authenticate');
    assert.ok(desafio.includes('resource_metadata="' + s.base + '/.well-known/oauth-protected-resource"'), desafio);
    assert.ok(!desafio.includes('invalid_token'));
    const lixo = await fetch(s.base + '/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + 'x'.repeat(43) }, body: '{}' });
    assert.strictEqual(lixo.status, 401);
    assert.ok(lixo.headers.get('www-authenticate').includes('error="invalid_token"'));
    assert.strictEqual((await fetch(s.base + '/mcp')).status, 405);
  } finally { s.proc.kill(); }
});

test('registro dinamico so aceita o callback do Claude e loopback', async () => {
  const s = await subir(8151);
  try {
    for (const ruim of ['https://evil.example/cb', 'http://evil.example/callback', 'http://localhost.evil.com/cb', 'https://localhost/cb']) {
      const r = await registrar(s.base, [ruim]);
      assert.strictEqual(r.status, 400, ruim);
      assert.strictEqual((await r.json()).error, 'invalid_redirect_uri');
    }
    assert.strictEqual((await registrar(s.base, [])).status, 400);
    const ok = await registrar(s.base, [CLAUDE]);
    assert.strictEqual(ok.status, 201);
    const c = await ok.json();
    assert.ok(c.client_id);
    assert.strictEqual(c.token_endpoint_auth_method, 'none');
    assert.strictEqual((await registrar(s.base, ['http://localhost:33418/callback', 'http://127.0.0.1/callback'])).status, 201);
  } finally { s.proc.kill(); }
});

test('autorizacao: fluxo completo, loopback em qualquer porta, recusa e pedidos invalidos', async () => {
  const s = await subir(8152);
  try {
    const cookie = await entrar(s.base);
    const a = await autorizar(s.base, cookie);
    assert.deepStrictEqual(a.pedido, { cliente: 'Claude', destino: 'claude.ai', local: false });
    assert.strictEqual(a.volta.origin + a.volta.pathname, CLAUDE);
    assert.strictEqual(a.volta.searchParams.get('state'), 'xyz');
    assert.strictEqual(a.volta.searchParams.get('iss'), s.base);
    const t = await trocar(s.base, {
      grant_type: 'authorization_code', code: a.volta.searchParams.get('code'), redirect_uri: CLAUDE, client_id: a.client_id, code_verifier: a.verificador,
    });
    assert.strictEqual(t.status, 200);
    const tok = await t.json();
    assert.strictEqual(tok.token_type, 'Bearer');
    assert.strictEqual(tok.expires_in, 3600);
    assert.ok(tok.access_token && tok.refresh_token);

    // Claude Code: registra loopback e volta numa porta qualquer
    const lo = await autorizar(s.base, cookie, { registrar: 'http://localhost/callback', redirect: 'http://localhost:5555/callback' });
    assert.strictEqual(lo.pedido.local, true);
    assert.strictEqual(lo.volta.host, 'localhost:5555');
    assert.strictEqual((await trocar(s.base, {
      grant_type: 'authorization_code', code: lo.volta.searchParams.get('code'), redirect_uri: 'http://localhost:5555/callback',
      client_id: lo.client_id, code_verifier: lo.verificador,
    })).status, 200);

    const nao = await autorizar(s.base, cookie, { aprovar: false });
    assert.strictEqual(nao.volta.searchParams.get('error'), 'access_denied');
    assert.strictEqual(nao.volta.searchParams.get('code'), null);
    assert.strictEqual(nao.volta.searchParams.get('state'), 'xyz');

    // retorno nao registrado: pagina de erro, nunca redireciona
    const cli = await (await registrar(s.base, [CLAUDE])).json();
    const base = { response_type: 'code', client_id: cli.client_id, code_challenge: pkce().desafio, code_challenge_method: 'S256', state: 'e' };
    const outro = await fetch(s.base + '/oauth/authorize?' + new URLSearchParams(Object.assign({}, base, { redirect_uri: 'http://localhost:9/cb' })), { redirect: 'manual' });
    assert.strictEqual(outro.status, 400);
    assert.strictEqual(outro.headers.get('location'), null);
    // sem PKCE: volta para o cliente com invalid_request
    const semPkce = await fetch(s.base + '/oauth/authorize?' + new URLSearchParams({ response_type: 'code', client_id: cli.client_id, redirect_uri: CLAUDE, state: 'e' }), { redirect: 'manual' });
    assert.strictEqual(semPkce.status, 302);
    assert.strictEqual(new URL(semPkce.headers.get('location')).searchParams.get('error'), 'invalid_request');
    // o consentimento exige sessao
    assert.strictEqual((await fetch(s.base + '/api/oauth/pedidos/qualquer')).status, 401);
  } finally { s.proc.kill(); }
});

test('token: PKCE errado, codigo reutilizado e rotacao do refresh', async () => {
  const s = await subir(8153);
  try {
    const cookie = await entrar(s.base);
    const a = await autorizar(s.base, cookie);
    const codigo = a.volta.searchParams.get('code');
    const errado = await trocar(s.base, { grant_type: 'authorization_code', code: codigo, redirect_uri: CLAUDE, client_id: a.client_id, code_verifier: pkce().verificador });
    assert.strictEqual(errado.status, 400);
    assert.strictEqual((await errado.json()).error, 'invalid_grant');
    // o codigo foi consumido mesmo na tentativa errada
    const depois = await trocar(s.base, { grant_type: 'authorization_code', code: codigo, redirect_uri: CLAUDE, client_id: a.client_id, code_verifier: a.verificador });
    assert.strictEqual((await depois.json()).error, 'invalid_grant');

    const t1 = await conectar(s.base, cookie);
    const r1 = await trocar(s.base, { grant_type: 'refresh_token', refresh_token: t1.refresh_token, client_id: t1.client_id });
    assert.strictEqual(r1.status, 200);
    const t2 = await r1.json();
    assert.notStrictEqual(t2.refresh_token, t1.refresh_token);
    const velho = await trocar(s.base, { grant_type: 'refresh_token', refresh_token: t1.refresh_token, client_id: t1.client_id });
    assert.strictEqual((await velho.json()).error, 'invalid_grant');
    assert.strictEqual((await mcp(s.base, t1.access_token, 'ping')).status, 401); // a rotacao derruba o acesso antigo
    assert.strictEqual((await mcp(s.base, t2.access_token, 'ping')).status, 200);
    const outroCliente = await trocar(s.base, { grant_type: 'refresh_token', refresh_token: t2.refresh_token, client_id: 'outro' });
    assert.strictEqual((await outroCliente.json()).error, 'invalid_grant');
    assert.strictEqual((await (await trocar(s.base, { grant_type: 'password' })).json()).error, 'unsupported_grant_type');
  } finally { s.proc.kill(); }
});

test('MCP: protocolo e ferramentas de ponta a ponta', async () => {
  const s = await subir(8154);
  try {
    const { access_token: tk } = await conectar(s.base, await entrar(s.base));
    const ini = await mcp(s.base, tk, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    assert.strictEqual(ini.corpo.result.protocolVersion, '2025-06-18');
    assert.ok(ini.corpo.result.capabilities.tools);
    assert.ok(ini.corpo.result.instructions.includes('Admin Teste'));
    assert.strictEqual((await mcp(s.base, tk, 'initialize', { protocolVersion: '1999-01-01' })).corpo.result.protocolVersion, '2025-11-25');
    const aviso = await fetch(s.base + '/mcp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    assert.strictEqual(aviso.status, 202);
    assert.strictEqual((await mcp(s.base, tk, 'nada/disso')).corpo.error.code, -32601);
    assert.strictEqual((await mcp(s.base, tk, 'tools/call', { name: 'listar_usuarios' })).corpo.error.code, -32602);

    const lista = (await mcp(s.base, tk, 'tools/list')).corpo.result.tools;
    assert.strictEqual(lista.length, 18);
    assert.ok(lista.every((f) => !/usuario|convite|senha/.test(f.name)));
    assert.ok(lista.every((f) => f.inputSchema.type === 'object' && f.annotations));
    assert.deepStrictEqual(lista.filter((f) => f.annotations.destructiveHint).map((f) => f.name).sort(), ['excluir_card', 'excluir_comentario', 'excluir_subtarefa']);

    const q = await chamar(s.base, tk, 'ver_quadro');
    assert.strictEqual(q.voce.nome, 'Admin Teste');
    assert.strictEqual(q.colunas.length, 5);

    const p = await chamar(s.base, tk, 'salvar_projeto', { nome: 'Site' });
    const sp = await chamar(s.base, tk, 'salvar_sprint', { projeto_id: p.id, nome: 'S1' });
    const c = await chamar(s.base, tk, 'criar_card', { titulo: 'Primeiro', sprint_id: sp.id, etiquetas: ['Bug'], data_fim: '2026-12-20' });
    assert.strictEqual(c.status, 'backlog');
    assert.strictEqual(c.projeto_id, p.id); // veio da sprint
    assert.deepStrictEqual(c.responsaveis, ['Admin Teste (AT)']);
    assert.deepStrictEqual(c.etiquetas, ['Bug']);

    const e = await chamar(s.base, tk, 'editar_card', { id: c.id, descricao: 'detalhe' });
    assert.strictEqual(e.titulo, 'Primeiro'); // edicao parcial nao apaga o resto
    assert.deepStrictEqual(e.etiquetas, ['Bug']);
    assert.strictEqual(e.data_fim, '2026-12-20');
    assert.strictEqual(e.sprint_id, sp.id);

    assert.strictEqual((await chamar(s.base, tk, 'mover_card', { id: c.id, status: 'Em andamento' })).status, 'andamento');
    const c2 = await chamar(s.base, tk, 'criar_card', { titulo: 'Segundo', status: 'andamento' });
    await chamar(s.base, tk, 'mover_card', { id: c2.id, status: 'andamento', posicao: 'inicio' });
    assert.deepStrictEqual((await chamar(s.base, tk, 'buscar_cards', { status: 'andamento' })).cards.map((x) => x.titulo), ['Segundo', 'Primeiro']);

    const t = await chamar(s.base, tk, 'criar_subtarefa', { card_id: c.id, texto: 'passo 1' });
    assert.strictEqual((await chamar(s.base, tk, 'editar_subtarefa', { id: t.id, status: 'concluida' })).status, 'concluida');
    const com = await chamar(s.base, tk, 'comentar', { card_id: c.id, texto: 'oi' });
    assert.strictEqual(com.usuario_id, 'u_teste');
    const v = await chamar(s.base, tk, 'ver_card', { id: c.id });
    assert.strictEqual(v.subtarefas[0].status, 'concluida');
    assert.strictEqual(v.comentarios[0].autor, 'Admin Teste (AT)');
    assert.strictEqual(v.descricao, 'detalhe');

    assert.strictEqual((await chamar(s.base, tk, 'buscar_cards', { texto: 'PRIMEIRO' })).total, 1);
    assert.strictEqual((await chamar(s.base, tk, 'buscar_cards', { prazo_ate: '2026-12-31' })).total, 1);
    assert.strictEqual((await chamar(s.base, tk, 'buscar_cards', { responsavel: 'eu' })).total, 2);
    assert.ok((await chamar(s.base, tk, 'criar_card', { titulo: 'x', status: 'inexistente' })).erro.includes('Coluna desconhecida'));
    assert.ok((await chamar(s.base, tk, 'criar_card', { titulo: 'x', responsaveis: ['ninguem'] })).erro.includes('Usuário desconhecido'));

    assert.strictEqual((await chamar(s.base, tk, 'arquivar_card', { id: c2.id })).arquivado, true);
    assert.strictEqual((await chamar(s.base, tk, 'buscar_cards', {})).total, 1);
    assert.strictEqual((await chamar(s.base, tk, 'buscar_cards', { incluir_arquivados: true })).total, 2);

    await chamar(s.base, tk, 'salvar_etiqueta', { nome: 'Urgente', cor: '#ff0000' });
    const col = await chamar(s.base, tk, 'salvar_coluna', { nome: 'Bloqueado', posicao: 1 });
    assert.strictEqual(col.colunas[1].nome, 'Bloqueado');
    const q2 = await chamar(s.base, tk, 'ver_quadro');
    assert.strictEqual(q2.etiquetas.length, 6);
    assert.strictEqual(q2.colunas.length, 6);

    await chamar(s.base, tk, 'excluir_comentario', { id: com.id });
    await chamar(s.base, tk, 'excluir_subtarefa', { id: t.id });
    const v2 = await chamar(s.base, tk, 'ver_card', { id: c.id });
    assert.strictEqual(v2.comentarios.length + v2.subtarefas.length, 0);
    assert.strictEqual((await chamar(s.base, tk, 'excluir_card', { id: c.id })).ok, true);
    assert.ok((await chamar(s.base, tk, 'ver_card', { id: c.id })).erro.includes('não encontrado'));
  } finally { s.proc.kill(); }
});

test('cada conexao age como o proprio usuario; revogar e desativar derrubam o token', async () => {
  const s = await subir(8155);
  try {
    const admin = await entrar(s.base);
    const bia = await (await fetch(s.base + '/api/usuarios', {
      method: 'POST', headers: Object.assign({ Cookie: admin }, CAB),
      body: JSON.stringify({ nome: 'Bia', email: 'bia@teste.local', sigla: 'BI', senha: 'senha-da-bia', admin: false }),
    })).json();
    const biaCookie = await entrar(s.base, 'bia@teste.local', 'senha-da-bia');
    const tkAdmin = (await conectar(s.base, admin)).access_token;
    const tkBia = (await conectar(s.base, biaCookie)).access_token;

    // regras da tela valem no MCP: a Bia nao edita comentario do admin
    const card = await chamar(s.base, tkAdmin, 'criar_card', { titulo: 'Do admin' });
    const com = await chamar(s.base, tkAdmin, 'comentar', { card_id: card.id, texto: 'meu' });
    assert.ok((await chamar(s.base, tkBia, 'editar_comentario', { id: com.id, texto: 'mudei' })).erro.includes('Só o autor'));
    assert.strictEqual((await chamar(s.base, tkBia, 'comentar', { card_id: card.id, texto: 'da Bia' })).usuario_id, bia.id);

    const conexoes = (await (await fetch(s.base + '/api/conexoes', { headers: { Cookie: biaCookie } })).json()).conexoes;
    assert.strictEqual(conexoes.length, 1);
    assert.strictEqual(conexoes[0].cliente, 'Claude');
    assert.ok(conexoes[0].ultimo_uso_em);
    // o admin nao revoga conexao alheia por esta rota
    await fetch(s.base + '/api/conexoes/' + conexoes[0].id, { method: 'DELETE', headers: Object.assign({ Cookie: admin }, CAB) });
    assert.strictEqual((await mcp(s.base, tkBia, 'ping')).status, 200);
    await fetch(s.base + '/api/conexoes/' + conexoes[0].id, { method: 'DELETE', headers: Object.assign({ Cookie: biaCookie }, CAB) });
    assert.strictEqual((await mcp(s.base, tkBia, 'ping')).status, 401);

    const tkBia2 = (await conectar(s.base, biaCookie)).access_token;
    assert.strictEqual((await mcp(s.base, tkBia2, 'ping')).status, 200);
    const desativar = await fetch(s.base + '/api/usuarios/' + bia.id, {
      method: 'PUT', headers: Object.assign({ Cookie: admin }, CAB),
      body: JSON.stringify({ nome: 'Bia', email: 'bia@teste.local', sigla: 'BI', admin: false, ativo: false }),
    });
    assert.strictEqual(desativar.status, 200);
    assert.strictEqual((await mcp(s.base, tkBia2, 'ping')).status, 401);
    assert.strictEqual((await mcp(s.base, tkAdmin, 'ping')).status, 200);
  } finally { s.proc.kill(); }
});

test('sem URL_PUBLICA a conexao do Claude nao existe', async () => {
  const s = await subirServidor(criarBanco(), 8156, { URL_PUBLICA: '' });
  try {
    assert.strictEqual((await fetch(s.base + '/.well-known/oauth-authorization-server')).status, 404);
    assert.strictEqual((await fetch(s.base + '/.well-known/oauth-protected-resource')).status, 404);
    assert.notStrictEqual((await fetch(s.base + '/mcp', { method: 'POST', body: '{}' })).status, 401);
    assert.notStrictEqual((await registrar(s.base, [CLAUDE])).status, 201);
  } finally { s.proc.kill(); }
});
