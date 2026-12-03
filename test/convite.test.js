'use strict';
// Convite de usuario: link de uso unico, com prazo, que deixa a propria pessoa escolher a senha.
// Roda com: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const { criarBanco, subirServidor, entrar } = require('./ajuda');

const CAB = { 'Content-Type': 'application/json', 'X-Requested-With': 'kanban' };

async function criarConvite(base, cookie, dados) {
  const r = await fetch(base + '/api/convites', {
    method: 'POST',
    headers: Object.assign({ Cookie: cookie }, CAB),
    body: JSON.stringify(dados || { nome: 'Vitor', email: 'vitor@teste.local', sigla: 'VO' }),
  });
  return { status: r.status, corpo: await r.json() };
}

test('criar convite exige administrador', async () => {
  const s = await subirServidor(criarBanco(), 8141, {});
  try {
    const r = await fetch(s.base + '/api/convites', {
      method: 'POST', headers: CAB,
      body: JSON.stringify({ nome: 'Vitor', email: 'vitor@teste.local', sigla: 'VO' }),
    });
    assert.strictEqual(r.status, 401); // sem sessao
    const cookieNaoAdmin = await entrarConvidaNaoAdmin(s.base);
    const r2 = await fetch(s.base + '/api/convites', {
      method: 'POST', headers: Object.assign({ Cookie: cookieNaoAdmin }, CAB),
      body: JSON.stringify({ nome: 'Outro', email: 'outro@teste.local', sigla: 'OU' }),
    });
    assert.strictEqual(r2.status, 403); // logado, mas nao admin
  } finally { s.proc.kill(); }
});

// Cria um membro comum pela API (rota admin) e devolve o cookie dele.
async function entrarConvidaNaoAdmin(base) {
  const { subirServidor: _s, entrar: e } = require('./ajuda');
  const admin = await e(base);
  await fetch(base + '/api/usuarios', {
    method: 'POST', headers: Object.assign({ Cookie: admin }, CAB),
    body: JSON.stringify({ nome: 'Membro', email: 'membro@teste.local', sigla: 'MB', senha: 'senha-do-membro', admin: false }),
  });
  return e(base, 'membro@teste.local', 'senha-do-membro');
}

test('convite gera link, aceita senha e nao serve duas vezes', async () => {
  const s = await subirServidor(criarBanco(), 8142, {});
  try {
    const admin = await entrar(s.base);
    const criado = await criarConvite(s.base, admin);
    assert.strictEqual(criado.status, 200);
    assert.match(criado.corpo.url, /^\/#\/convite\/[A-Za-z0-9_-]{43}$/);
    const caminho = criado.corpo.url.replace('/#/convite/', '/api/convites/');

    const info = await fetch(s.base + caminho);
    assert.strictEqual(info.status, 200);
    const dados = await info.json();
    assert.strictEqual(dados.nome, 'Vitor');
    assert.strictEqual(dados.email, 'vitor@teste.local');
    assert.strictEqual(dados.sigla, 'VO');
    assert.strictEqual(dados.admin, undefined); // convite publico nao expoe papel

    const curta = await fetch(s.base + caminho, { method: 'POST', headers: CAB, body: JSON.stringify({ senha: '123' }) });
    assert.strictEqual(curta.status, 400); // senha curta demais

    const aceito = await fetch(s.base + caminho, { method: 'POST', headers: CAB, body: JSON.stringify({ senha: 'senha-do-vitor' }) });
    assert.strictEqual(aceito.status, 200);
    const corpo = await aceito.json();
    assert.strictEqual(corpo.usuario.email, 'vitor@teste.local');
    assert.strictEqual(corpo.usuario.admin, false);
    assert.strictEqual(corpo.usuario.senha_hash, undefined);

    const deNovo = await fetch(s.base + caminho, { method: 'POST', headers: CAB, body: JSON.stringify({ senha: 'outra-senha-123' }) });
    assert.strictEqual(deNovo.status, 404); // uso unico

    const login = await fetch(s.base + '/api/login', {
      method: 'POST', headers: CAB, body: JSON.stringify({ email: 'vitor@teste.local', senha: 'senha-do-vitor' }),
    });
    assert.strictEqual(login.status, 200);
  } finally { s.proc.kill(); }
});

test('convite nao aceita e-mail ja cadastrado e token invalido da 404', async () => {
  const s = await subirServidor(criarBanco(), 8143, {});
  try {
    const admin = await entrar(s.base);
    const repetido = await criarConvite(s.base, admin, { nome: 'Clone', email: 'admin@teste.local', sigla: 'CL' });
    assert.strictEqual(repetido.status, 400);

    const invalido = await fetch(s.base + '/api/convites/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    assert.strictEqual(invalido.status, 404);

    const lixo = await fetch(s.base + '/api/convites/%%%');
    assert.strictEqual(lixo.status, 400); // codificacao invalida na URL
  } finally { s.proc.kill(); }
});
