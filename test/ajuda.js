'use strict';
// Ajuda compartilhada pelos testes: banco temporario, servidor em porta propria e login.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const RAIZ = path.join(__dirname, '..');
const SENHA = 'senha-de-teste-123';
const EMAIL = 'admin@teste.local';

// Banco de teste com um administrador. O formato do hash e exatamente o de hashSenha()
// em server.js: scrypt$sal$hash. Se esse formato mudar, este arquivo precisa mudar junto.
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

// Faz login e devolve o cookie de sessao pronto para o cabecalho Cookie.
async function entrar(base, email, senha) {
  const r = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kanban' },
    body: JSON.stringify({ email: email || EMAIL, senha: senha || SENHA }),
  });
  if (r.status !== 200) throw new Error('login falhou: ' + r.status);
  const bruto = r.headers.getSetCookie ? r.headers.getSetCookie()[0] : r.headers.get('set-cookie');
  return bruto.split(';')[0];
}

module.exports = { RAIZ, SENHA, EMAIL, criarBanco, subirServidor, login, entrar };
