'use strict';
// Testes de seguranca do servidor: /healthz e limite de login por IP real atras do proxy.
// Roda com: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const { SENHA, criarBanco, subirServidor, login } = require('./ajuda');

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
