'use strict';
// Testes de seguranca do servidor: /healthz e limite de login por IP real atras do proxy.
// Roda com: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const RAIZ = path.join(__dirname, '..');
const SENHA = 'senha-de-teste-123';
const EMAIL = 'admin@teste.local';

// Banco de teste com um administrador. O formato do hash e exatamente o de hashSenha()
// em server.js: scrypt$sal$hash. Se esse formato mudar, este teste precisa mudar junto.
function criarBanco() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ok-teste-'));
  const arq = path.join(dir, 'kanban.db');
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = 'scrypt$' + sal + '$' + crypto.scryptSync(SENHA, sal, 64).toString('hex');
  const db = new DatabaseSync(arq);
  db.exec(fs.readFileSync(path.join(RAIZ, 'schema.sql'), 'utf8'));
  db.prepare(`INSERT INTO usuarios (id, nome, email, sigla, senha_hash, admin, ativo, criado_em)
    VALUES (?, ?, ?, ?, ?, 1, 1, ?)`).run('u_teste', 'Admin Teste', EMAIL, 'AT', hash, new Date().toISOString());
  db.close();
  return arq;
}

async function subirServidor(banco, porta, env) {
  const proc = spawn(process.execPath, [path.join(RAIZ, 'server.js')], {
    env: Object.assign({}, process.env, { PORTA: String(porta), HOST: '127.0.0.1', DB_ARQUIVO: banco }, env),
    stdio: 'ignore',
  });
  const base = 'http://127.0.0.1:' + porta;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/api/sessao')).ok) return { proc, base }; } catch (e) { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  proc.kill();
  throw new Error('o servidor nao subiu em ' + base);
}

function login(base, xff, senha) {
  const cab = { 'Content-Type': 'application/json', 'X-Requested-With': 'kanban' };
  if (xff) cab['X-Forwarded-For'] = xff;
  return fetch(base + '/api/login', {
    method: 'POST', headers: cab, body: JSON.stringify({ email: EMAIL, senha }),
  }).then((r) => r.status);
}

test('healthz responde 200 sem sessao', async () => {
  const s = await subirServidor(criarBanco(), 8131, { TRUST_PROXY: '1' });
  try {
    const r = await fetch(s.base + '/healthz');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(await r.json(), { ok: true });
  } finally { s.proc.kill(); }
});

test('com TRUST_PROXY=1 o limite de login e por IP real', async () => {
  const s = await subirServidor(criarBanco(), 8132, { TRUST_PROXY: '1' });
  try {
    for (let i = 1; i <= 8; i++) assert.strictEqual(await login(s.base, '1.1.1.1', 'errada'), 401);
    assert.strictEqual(await login(s.base, '1.1.1.1', 'errada'), 429);   // estourou o limite deste IP
    assert.strictEqual(await login(s.base, '2.2.2.2', 'errada'), 401);   // outro IP nao foi afetado
    assert.strictEqual(await login(s.base, '2.2.2.2', SENHA), 200);      // e consegue entrar
  } finally { s.proc.kill(); }
});

test('sem TRUST_PROXY o X-Forwarded-For e ignorado', async () => {
  const s = await subirServidor(criarBanco(), 8133, {});
  try {
    for (let i = 1; i <= 8; i++) assert.strictEqual(await login(s.base, '3.3.3.' + i, 'errada'), 401);
    assert.strictEqual(await login(s.base, '3.3.3.99', 'errada'), 429); // mesmo balde 127.0.0.1
  } finally { s.proc.kill(); }
});
