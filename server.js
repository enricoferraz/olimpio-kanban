'use strict';
// Servidor do Olimpio Kanban.
// Um unico processo Node.js, sem dependencias externas (sem npm):
//   - serve os arquivos de public/ (o front-end)
//   - expoe a API REST em /api
//   - guarda tudo num arquivo SQLite (node:sqlite, Node 22.13 ou mais novo)
//
// Uso:
//   node server.js                 inicia o servidor
//   node server.js criar-admin     cria um usuario administrador (pergunta os dados)
//   node server.js backup ARQUIVO  grava uma copia consistente do banco em ARQUIVO

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
// node:sqlite ainda e marcado como experimental no Node 22; esconde so esse aviso
const _avisoOriginal = process.emitWarning;
process.emitWarning = function (aviso, ...resto) {
  const tipo = typeof resto[0] === 'string' ? resto[0] : (resto[0] && resto[0].type);
  if ((tipo === 'ExperimentalWarning' || (aviso && aviso.name === 'ExperimentalWarning')) && /sqlite/i.test(String(aviso && aviso.message || aviso))) return;
  return _avisoOriginal.call(process, aviso, ...resto);
};
const { DatabaseSync } = require('node:sqlite');

// ── CONFIGURACAO (variaveis de ambiente) ──
const PORTA = parseInt(process.env.PORTA || '8080', 10);
const HOST = process.env.HOST || '127.0.0.1';
const DB_ARQUIVO = process.env.DB_ARQUIVO || path.join(__dirname, 'dados', 'kanban.db');
const COOKIE_SEGURO = process.env.COOKIE_SEGURO === '1'; // ligar quando estiver atras de HTTPS
const SESSAO_DIAS = parseInt(process.env.SESSAO_DIAS || '14', 10);
const PUBLICO = path.join(__dirname, 'public');
const COOKIE = 'ok_sessao';
// Atras de um proxy reverso (Caddy) req.socket.remoteAddress e sempre 127.0.0.1,
// o que faria o limite de tentativas de login virar um balde unico para todo mundo.
// Com TRUST_PROXY=1 o IP real e o primeiro item de X-Forwarded-For.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

// ── BANCO ──
fs.mkdirSync(path.dirname(DB_ARQUIVO), { recursive: true });
const db = new DatabaseSync(DB_ARQUIVO);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

const COLUNAS_PADRAO = [
  { id: 'backlog', label: 'Backlog', cor: '#94a3b8', ordem: 0, concluida: false },
  { id: 'afazer', label: 'A fazer', cor: '#3b82f6', ordem: 1, concluida: false },
  { id: 'andamento', label: 'Em andamento', cor: '#f59e0b', ordem: 2, concluida: false },
  { id: 'revisao', label: 'Em revisão', cor: '#a855f7', ordem: 3, concluida: false },
  { id: 'concluido', label: 'Concluído', cor: '#22c55e', ordem: 4, concluida: true },
];
const ETIQUETAS_PADRAO = [
  { id: 'bug', nome: 'Bug', cor: '#c9372c' },
  { id: 'feature', nome: 'Feature', cor: '#1f845a' },
  { id: 'melhoria', nome: 'Melhoria', cor: '#0c66e4' },
  { id: 'docs', nome: 'Documentação', cor: '#8f4fbb' },
  { id: 'infra', nome: 'Infra', cor: '#a54800' },
];
function garantirConfig(chave, valor) {
  const r = db.prepare('SELECT 1 FROM config WHERE chave = ?').get(chave);
  if (!r) db.prepare('INSERT INTO config (chave, valor) VALUES (?, ?)').run(chave, JSON.stringify(valor));
}
garantirConfig('colunas', COLUNAS_PADRAO);
garantirConfig('etiquetas', ETIQUETAS_PADRAO);

function transacao(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ── UTILITARIOS ──
const agora = () => new Date().toISOString();
const novoId = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function hashSenha(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(senha, sal, 64).toString('hex');
  return 'scrypt$' + sal + '$' + h;
}
function conferirSenha(senha, guardado) {
  const p = String(guardado || '').split('$');
  if (p.length !== 3 || p[0] !== 'scrypt') return false;
  const h = crypto.scryptSync(senha, p[1], 64);
  const esperado = Buffer.from(p[2], 'hex');
  return esperado.length === h.length && crypto.timingSafeEqual(esperado, h);
}

class ErroHttp extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
const falha = (status, msg) => { throw new ErroHttp(status, msg); };

// Validadores simples: tudo que vem do navegador passa por aqui antes de ir ao banco
function txt(v, max, obrigatorio, nome) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') falha(400, 'Campo inválido: ' + nome);
  v = v.trim();
  if (obrigatorio && !v) falha(400, 'Campo obrigatório: ' + nome);
  if (v.length > max) falha(400, 'Texto longo demais: ' + nome);
  return v;
}
function txtOuNulo(v, max, nome) { const s = txt(v, max, false, nome); return s || null; }
function dataOuNulo(v, nome) {
  if (!v) return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) falha(400, 'Data inválida: ' + nome);
  return v;
}
function idValido(v, nome) {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(v)) falha(400, 'Identificador inválido: ' + (nome || 'id'));
  return v;
}
function idOuNulo(v, nome) { return v ? idValido(v, nome) : null; }
function listaIds(v, nome) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 50) falha(400, 'Lista inválida: ' + nome);
  return [...new Set(v.map((x) => idValido(x, nome)))];
}
function numOuNulo(v, nome) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e6) falha(400, 'Número inválido: ' + nome);
  return n;
}
function cor(v, nome) {
  if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) falha(400, 'Cor inválida: ' + nome);
  return v;
}
function corOuNulo(v, nome) { return v ? cor(v, nome) : null; }

// ── CONVERSAO LINHA DO BANCO -> JSON DA API ──
const jsonLista = (s) => { try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
function cardDaLinha(r) {
  return {
    id: r.id, titulo: r.titulo, descricao: r.descricao || '', status: r.status, ordem: r.ordem,
    ordem_prazo: r.ordem_prazo, projeto_id: r.projeto_id, sprint_id: r.sprint_id,
    responsaveis: jsonLista(r.responsaveis), etiquetas: jsonLista(r.etiquetas),
    data_inicio: r.data_inicio, data_fim: r.data_fim, estimativa: r.estimativa, link: r.link,
    capa: r.capa, arquivado: !!r.arquivado, arquivado_em: r.arquivado_em,
    criado_por: r.criado_por, criado_em: r.criado_em, atualizado_em: r.atualizado_em,
  };
}
function tarefaDaLinha(r) {
  return {
    id: r.id, card_id: r.card_id, texto: r.texto, responsaveis: jsonLista(r.responsaveis),
    data_inicio: r.data_inicio, data_fim: r.data_fim, status: r.status,
    concluida_em: r.concluida_em, ordem: r.ordem, criado_em: r.criado_em,
  };
}
function usuarioPublico(u) {
  return { id: u.id, nome: u.nome, email: u.email, sigla: u.sigla, admin: !!u.admin, ativo: !!u.ativo };
}
function lerConfig(chave) {
  const r = db.prepare('SELECT valor FROM config WHERE chave = ?').get(chave);
  return r ? JSON.parse(r.valor) : null;
}

// IP do cliente para o limite de tentativas de login
function ipDoCliente(req) {
  if (TRUST_PROXY) {
    const encaminhado = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (encaminhado) return encaminhado;
  }
  return req.socket.remoteAddress || '?';
}

// ── SESSAO ──
function lerCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function cookieSessao(token, maxAge) {
  return COOKIE + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (COOKIE_SEGURO ? '; Secure' : '');
}
function usuarioDaSessao(req) {
  const token = lerCookies(req)[COOKIE];
  if (!token) return null;
  const r = db.prepare(
    'SELECT u.* FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND s.expira_em > ? AND u.ativo = 1'
  ).get(sha256(token), agora());
  return r || null;
}
setInterval(() => db.prepare('DELETE FROM sessoes WHERE expira_em <= ?').run(agora()), 3600 * 1000).unref();

// Limite de tentativas de login por IP (memoria; zera ao reiniciar)
const tentativas = new Map();
function checarTentativas(ip) {
  const t = tentativas.get(ip);
  if (t && t.n >= 8 && Date.now() - t.desde < 15 * 60 * 1000) falha(429, 'Muitas tentativas. Aguarde alguns minutos.');
}
function registrarFalha(ip) {
  const t = tentativas.get(ip);
  if (!t || Date.now() - t.desde > 15 * 60 * 1000) tentativas.set(ip, { n: 1, desde: Date.now() });
  else t.n++;
}

// ── ROTAS DA API ──
const rotas = [];
function rota(metodo, padrao, fn, opcoes) {
  const chaves = [];
  const re = new RegExp('^' + padrao.replace(/:(\w+)/g, (_, k) => { chaves.push(k); return '([^/]+)'; }) + '$');
  rotas.push({ metodo, re, chaves, fn, publica: !!(opcoes && opcoes.publica), admin: !!(opcoes && opcoes.admin) });
}

// Autenticacao
rota('POST', '/api/login', (ctx) => {
  const ip = ipDoCliente(ctx.req);
  checarTentativas(ip);
  const email = txt(ctx.corpo.email, 200, true, 'e-mail').toLowerCase();
  const senha = typeof ctx.corpo.senha === 'string' ? ctx.corpo.senha : '';
  const u = db.prepare('SELECT * FROM usuarios WHERE email = ? AND ativo = 1').get(email);
  if (!u || !conferirSenha(senha, u.senha_hash)) { registrarFalha(ip); falha(401, 'E-mail ou senha incorretos.'); }
  tentativas.delete(ip);
  const token = crypto.randomBytes(32).toString('base64url');
  const expira = new Date(Date.now() + SESSAO_DIAS * 86400 * 1000).toISOString();
  db.prepare('INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)').run(sha256(token), u.id, expira);
  ctx.res.setHeader('Set-Cookie', cookieSessao(token, SESSAO_DIAS * 86400));
  return { usuario: usuarioPublico(u) };
}, { publica: true });

rota('POST', '/api/logout', (ctx) => {
  const token = lerCookies(ctx.req)[COOKIE];
  if (token) db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(sha256(token));
  ctx.res.setHeader('Set-Cookie', cookieSessao('', 0));
  return { ok: true };
}, { publica: true });

rota('GET', '/api/sessao', (ctx) => {
  const u = usuarioDaSessao(ctx.req);
  return { usuario: u ? usuarioPublico(u) : null };
}, { publica: true });

rota('PUT', '/api/meu-perfil', (ctx) => {
  const nome = txt(ctx.corpo.nome, 120, true, 'nome');
  const sigla = txt(ctx.corpo.sigla, 4, true, 'sigla').toUpperCase();
  db.prepare('UPDATE usuarios SET nome = ?, sigla = ? WHERE id = ?').run(nome, sigla, ctx.usuario.id);
  return { usuario: usuarioPublico(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(ctx.usuario.id)) };
});

rota('POST', '/api/minha-senha', (ctx) => {
  const atual = typeof ctx.corpo.atual === 'string' ? ctx.corpo.atual : '';
  const nova = typeof ctx.corpo.nova === 'string' ? ctx.corpo.nova : '';
  if (!conferirSenha(atual, ctx.usuario.senha_hash)) falha(400, 'Senha atual incorreta.');
  if (nova.length < 8) falha(400, 'A nova senha precisa ter pelo menos 8 caracteres.');
  db.prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?').run(hashSenha(nova), ctx.usuario.id);
  return { ok: true };
});

// Carga inicial: tudo que o front precisa de uma vez
rota('GET', '/api/dados', () => ({
  usuarios: db.prepare('SELECT * FROM usuarios ORDER BY nome').all().map(usuarioPublico),
  colunas: lerConfig('colunas'),
  etiquetas: lerConfig('etiquetas'),
  projetos: db.prepare('SELECT * FROM projetos ORDER BY ordem, nome').all(),
  sprints: db.prepare('SELECT * FROM sprints ORDER BY data_inicio, nome').all(),
  cards: db.prepare('SELECT * FROM cards ORDER BY ordem').all().map(cardDaLinha),
  tarefas: db.prepare('SELECT * FROM tarefas ORDER BY ordem, criado_em').all().map(tarefaDaLinha),
  comentarios: db.prepare('SELECT * FROM comentarios ORDER BY criado_em').all(),
}));

// Configuracoes globais (colunas do quadro e etiquetas)
rota('PUT', '/api/config/colunas', (ctx) => {
  const v = ctx.corpo.valor;
  if (!Array.isArray(v) || !v.length || v.length > 30) falha(400, 'Lista de colunas inválida.');
  const lista = v.map((c, i) => ({
    id: idValido(c.id, 'coluna'), label: txt(c.label, 40, true, 'nome da coluna'),
    cor: cor(c.cor, 'cor da coluna'), ordem: i, concluida: !!c.concluida,
  }));
  if (!lista.some((c) => c.concluida)) lista[lista.length - 1].concluida = true;
  db.prepare('UPDATE config SET valor = ? WHERE chave = ?').run(JSON.stringify(lista), 'colunas');
  return { valor: lista };
});
rota('PUT', '/api/config/etiquetas', (ctx) => {
  const v = ctx.corpo.valor;
  if (!Array.isArray(v) || v.length > 60) falha(400, 'Lista de etiquetas inválida.');
  const lista = v.map((e) => ({ id: idValido(e.id, 'etiqueta'), nome: txt(e.nome, 30, true, 'nome da etiqueta'), cor: cor(e.cor, 'cor da etiqueta') }));
  db.prepare('UPDATE config SET valor = ? WHERE chave = ?').run(JSON.stringify(lista), 'etiquetas');
  return { valor: lista };
});

// Projetos
rota('PUT', '/api/projetos/:id', (ctx) => {
  const id = idValido(ctx.params.id);
  const p = {
    nome: txt(ctx.corpo.nome, 80, true, 'nome'), cor: cor(ctx.corpo.cor || '#0c66e4', 'cor'),
    descricao: txtOuNulo(ctx.corpo.descricao, 2000, 'descrição'), repositorio: txtOuNulo(ctx.corpo.repositorio, 300, 'repositório'),
    ordem: numOuNulo(ctx.corpo.ordem, 'ordem') || 0, arquivado: ctx.corpo.arquivado ? 1 : 0,
  };
  db.prepare(`INSERT INTO projetos (id, nome, cor, descricao, repositorio, ordem, arquivado, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, cor = excluded.cor, descricao = excluded.descricao,
      repositorio = excluded.repositorio, ordem = excluded.ordem, arquivado = excluded.arquivado`)
    .run(id, p.nome, p.cor, p.descricao, p.repositorio, p.ordem, p.arquivado, agora());
  return db.prepare('SELECT * FROM projetos WHERE id = ?').get(id);
});
rota('DELETE', '/api/projetos/:id', (ctx) => {
  db.prepare('DELETE FROM projetos WHERE id = ?').run(idValido(ctx.params.id));
  return { ok: true };
});

// Sprints (pertencem a um projeto)
const STATUS_SPRINT = ['planejada', 'ativa', 'encerrada'];
rota('PUT', '/api/sprints/:id', (ctx) => {
  const id = idValido(ctx.params.id);
  const projeto = idValido(ctx.corpo.projeto_id, 'projeto');
  if (!db.prepare('SELECT 1 FROM projetos WHERE id = ?').get(projeto)) falha(400, 'Projeto não encontrado.');
  const status = STATUS_SPRINT.includes(ctx.corpo.status) ? ctx.corpo.status : 'planejada';
  const s = [
    projeto, txt(ctx.corpo.nome, 80, true, 'nome'), txtOuNulo(ctx.corpo.objetivo, 1000, 'objetivo'),
    dataOuNulo(ctx.corpo.data_inicio, 'início'), dataOuNulo(ctx.corpo.data_fim, 'fim'), status,
  ];
  db.prepare(`INSERT INTO sprints (id, projeto_id, nome, objetivo, data_inicio, data_fim, status, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET projeto_id = excluded.projeto_id, nome = excluded.nome, objetivo = excluded.objetivo,
      data_inicio = excluded.data_inicio, data_fim = excluded.data_fim, status = excluded.status`)
    .run(id, ...s, agora());
  return db.prepare('SELECT * FROM sprints WHERE id = ?').get(id);
});
rota('DELETE', '/api/sprints/:id', (ctx) => {
  db.prepare('DELETE FROM sprints WHERE id = ?').run(idValido(ctx.params.id));
  return { ok: true };
});

// Cards
function salvarCard(c, usuario) {
  const id = idValido(c.id);
  const projeto = idOuNulo(c.projeto_id, 'projeto');
  let sprint = idOuNulo(c.sprint_id, 'sprint');
  if (projeto && !db.prepare('SELECT 1 FROM projetos WHERE id = ?').get(projeto)) falha(400, 'Projeto não encontrado.');
  if (sprint) {
    const s = db.prepare('SELECT projeto_id FROM sprints WHERE id = ?').get(sprint);
    if (!s) falha(400, 'Sprint não encontrada.');
    if (s.projeto_id !== projeto) sprint = null; // sprint sempre do mesmo projeto do card
  }
  const v = [
    txt(c.titulo, 300, true, 'título'), txtOuNulo(c.descricao, 20000, 'descrição'), idValido(c.status, 'status'),
    numOuNulo(c.ordem, 'ordem') || 0, numOuNulo(c.ordem_prazo, 'ordem por prazo'), projeto, sprint,
    JSON.stringify(listaIds(c.responsaveis, 'responsáveis')), JSON.stringify(listaIds(c.etiquetas, 'etiquetas')),
    dataOuNulo(c.data_inicio, 'início'), dataOuNulo(c.data_fim, 'fim'), numOuNulo(c.estimativa, 'estimativa'),
    txtOuNulo(c.link, 500, 'link'), corOuNulo(c.capa, 'capa'), c.arquivado ? 1 : 0,
    c.arquivado ? (txtOuNulo(c.arquivado_em, 40, 'arquivado em') || agora()) : null,
  ];
  db.prepare(`INSERT INTO cards (id, titulo, descricao, status, ordem, ordem_prazo, projeto_id, sprint_id, responsaveis,
      etiquetas, data_inicio, data_fim, estimativa, link, capa, arquivado, arquivado_em, criado_por, criado_em, atualizado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET titulo = excluded.titulo, descricao = excluded.descricao, status = excluded.status,
      ordem = excluded.ordem, ordem_prazo = excluded.ordem_prazo, projeto_id = excluded.projeto_id,
      sprint_id = excluded.sprint_id, responsaveis = excluded.responsaveis, etiquetas = excluded.etiquetas,
      data_inicio = excluded.data_inicio, data_fim = excluded.data_fim, estimativa = excluded.estimativa,
      link = excluded.link, capa = excluded.capa, arquivado = excluded.arquivado, arquivado_em = excluded.arquivado_em,
      atualizado_em = excluded.atualizado_em`)
    .run(id, ...v, usuario.id, agora(), agora());
  return cardDaLinha(db.prepare('SELECT * FROM cards WHERE id = ?').get(id));
}
rota('PUT', '/api/cards/:id', (ctx) => salvarCard(Object.assign({}, ctx.corpo, { id: ctx.params.id }), ctx.usuario));
// Varios cards de uma vez (arrastar e soltar reordena a coluna inteira)
rota('POST', '/api/cards/lote', (ctx) => {
  const lista = ctx.corpo.cards;
  if (!Array.isArray(lista) || lista.length > 500) falha(400, 'Lote inválido.');
  return { cards: transacao(() => lista.map((c) => salvarCard(c, ctx.usuario))) };
});
rota('DELETE', '/api/cards/:id', (ctx) => {
  db.prepare('DELETE FROM cards WHERE id = ?').run(idValido(ctx.params.id));
  return { ok: true };
});

// Subtarefas
const STATUS_TAREFA = ['a_fazer', 'em_andamento', 'bloqueada', 'concluida', 'cancelada'];
rota('PUT', '/api/tarefas/:id', (ctx) => {
  const id = idValido(ctx.params.id);
  const c = ctx.corpo;
  const card = idValido(c.card_id, 'card');
  if (!db.prepare('SELECT 1 FROM cards WHERE id = ?').get(card)) falha(400, 'Card não encontrado.');
  const status = STATUS_TAREFA.includes(c.status) ? c.status : 'a_fazer';
  const antes = db.prepare('SELECT status, concluida_em FROM tarefas WHERE id = ?').get(id);
  // concluida_em e decidido aqui: marca ao concluir, limpa ao reabrir
  let concluidaEm = null;
  if (status === 'concluida') concluidaEm = antes && antes.status === 'concluida' && antes.concluida_em ? antes.concluida_em : agora().slice(0, 10);
  db.prepare(`INSERT INTO tarefas (id, card_id, texto, responsaveis, data_inicio, data_fim, status, concluida_em, ordem, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET texto = excluded.texto, responsaveis = excluded.responsaveis,
      data_inicio = excluded.data_inicio, data_fim = excluded.data_fim, status = excluded.status,
      concluida_em = excluded.concluida_em, ordem = excluded.ordem`)
    .run(id, card, txt(c.texto, 500, true, 'descrição'), JSON.stringify(listaIds(c.responsaveis, 'responsáveis')),
      dataOuNulo(c.data_inicio, 'início'), dataOuNulo(c.data_fim, 'vencimento'), status, concluidaEm,
      numOuNulo(c.ordem, 'ordem') || 0, agora());
  return tarefaDaLinha(db.prepare('SELECT * FROM tarefas WHERE id = ?').get(id));
});
rota('DELETE', '/api/tarefas/:id', (ctx) => {
  db.prepare('DELETE FROM tarefas WHERE id = ?').run(idValido(ctx.params.id));
  return { ok: true };
});

// Comentarios: editar so o autor; excluir o autor ou um administrador
rota('POST', '/api/comentarios', (ctx) => {
  const card = idValido(ctx.corpo.card_id, 'card');
  if (!db.prepare('SELECT 1 FROM cards WHERE id = ?').get(card)) falha(400, 'Card não encontrado.');
  const id = novoId();
  db.prepare('INSERT INTO comentarios (id, card_id, usuario_id, texto, criado_em) VALUES (?, ?, ?, ?, ?)')
    .run(id, card, ctx.usuario.id, txt(ctx.corpo.texto, 5000, true, 'comentário'), agora());
  return db.prepare('SELECT * FROM comentarios WHERE id = ?').get(id);
});
rota('PUT', '/api/comentarios/:id', (ctx) => {
  const id = idValido(ctx.params.id);
  const c = db.prepare('SELECT * FROM comentarios WHERE id = ?').get(id);
  if (!c) falha(404, 'Comentário não encontrado.');
  if (c.usuario_id !== ctx.usuario.id) falha(403, 'Só o autor pode editar o comentário.');
  db.prepare('UPDATE comentarios SET texto = ?, editado_em = ? WHERE id = ?').run(txt(ctx.corpo.texto, 5000, true, 'comentário'), agora(), id);
  return db.prepare('SELECT * FROM comentarios WHERE id = ?').get(id);
});
rota('DELETE', '/api/comentarios/:id', (ctx) => {
  const id = idValido(ctx.params.id);
  const c = db.prepare('SELECT * FROM comentarios WHERE id = ?').get(id);
  if (!c) return { ok: true };
  if (c.usuario_id !== ctx.usuario.id && !ctx.usuario.admin) falha(403, 'Sem permissão para excluir este comentário.');
  db.prepare('DELETE FROM comentarios WHERE id = ?').run(id);
  return { ok: true };
});

// Usuarios (somente administrador)
function checarEmailLivre(email, exceto) {
  const r = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email);
  if (r && r.id !== exceto) falha(400, 'Já existe um usuário com este e-mail.');
}
rota('POST', '/api/usuarios', (ctx) => {
  const c = ctx.corpo;
  const email = txt(c.email, 200, true, 'e-mail').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) falha(400, 'E-mail inválido.');
  checarEmailLivre(email);
  const senha = typeof c.senha === 'string' ? c.senha : '';
  if (senha.length < 8) falha(400, 'A senha precisa ter pelo menos 8 caracteres.');
  const id = novoId();
  db.prepare('INSERT INTO usuarios (id, nome, email, sigla, senha_hash, admin, ativo, criado_em) VALUES (?, ?, ?, ?, ?, ?, 1, ?)')
    .run(id, txt(c.nome, 120, true, 'nome'), email, txt(c.sigla, 4, true, 'sigla').toUpperCase(), hashSenha(senha), c.admin ? 1 : 0, agora());
  return usuarioPublico(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id));
}, { admin: true });
rota('PUT', '/api/usuarios/:id', (ctx) => {
  const id = idValido(ctx.params.id);
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!u) falha(404, 'Usuário não encontrado.');
  const c = ctx.corpo;
  const email = txt(c.email, 200, true, 'e-mail').toLowerCase();
  checarEmailLivre(email, id);
  const admin = c.admin ? 1 : 0, ativo = c.ativo === false ? 0 : 1;
  if (id === ctx.usuario.id && (!admin || !ativo)) falha(400, 'Você não pode tirar o próprio acesso de administrador.');
  db.prepare('UPDATE usuarios SET nome = ?, email = ?, sigla = ?, admin = ?, ativo = ? WHERE id = ?')
    .run(txt(c.nome, 120, true, 'nome'), email, txt(c.sigla, 4, true, 'sigla').toUpperCase(), admin, ativo, id);
  if (c.senha) {
    if (typeof c.senha !== 'string' || c.senha.length < 8) falha(400, 'A senha precisa ter pelo menos 8 caracteres.');
    db.prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?').run(hashSenha(c.senha), id);
    db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND usuario_id <> ?').run(id, ctx.usuario.id);
  }
  if (!ativo) db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(id);
  return usuarioPublico(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id));
}, { admin: true });

// Convites: o administrador gera um link de uso unico e a propria pessoa escolhe a senha
const CONVITE_DIAS = 7;
const RE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

function conviteDoToken(token) {
  const c = RE_TOKEN.test(String(token || ''))
    ? db.prepare('SELECT * FROM convites WHERE token_hash = ? AND expira_em > ?').get(sha256(token), agora())
    : null;
  if (!c) falha(404, 'Convite inválido ou expirado.');
  return c;
}

// Nome, e-mail e sigla do convite sao opcionais: vazio ('') significa "a pessoa preenche".
// As colunas continuam NOT NULL; a string vazia faz o papel de "livre", sem mudar o schema.
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function emailDoConvite(v) {
  const email = txt(v, 200, true, 'e-mail').toLowerCase();
  if (!RE_EMAIL.test(email)) falha(400, 'E-mail inválido.');
  checarEmailLivre(email);
  return email;
}

rota('POST', '/api/convites', (ctx) => {
  const nome = txt(ctx.corpo.nome, 120, false, 'nome');
  const emailBruto = txt(ctx.corpo.email, 200, false, 'e-mail');
  const email = emailBruto ? emailDoConvite(emailBruto) : '';
  const sigla = txt(ctx.corpo.sigla, 4, false, 'sigla').toUpperCase();
  const token = crypto.randomBytes(32).toString('base64url');
  const expira = new Date(Date.now() + CONVITE_DIAS * 86400 * 1000).toISOString();
  db.prepare('DELETE FROM convites WHERE expira_em <= ?').run(agora());
  db.prepare(`INSERT INTO convites (token_hash, nome, email, sigla, expira_em, criado_por, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(sha256(token), nome, email, sigla, expira, ctx.usuario.id, agora());
  return { url: '/#/convite/' + token, expira_em: expira };
}, { admin: true });

rota('GET', '/api/convites/:token', (ctx) => {
  const c = conviteDoToken(ctx.params.token);
  return {
    nome: c.nome, email: c.email, sigla: c.sigla, expira_em: c.expira_em,
    livres: { nome: !c.nome, email: !c.email, sigla: !c.sigla },
  };
}, { publica: true });

rota('POST', '/api/convites/:token', (ctx) => {
  const c = conviteDoToken(ctx.params.token);
  const corpo = ctx.corpo;
  // valor travado no convite vence; o corpo so vale para campo livre
  const nome = c.nome || txt(corpo.nome, 120, true, 'nome');
  const email = c.email || emailDoConvite(corpo.email);
  const sigla = c.sigla || txt(corpo.sigla, 4, true, 'sigla').toUpperCase();
  const senha = typeof corpo.senha === 'string' ? corpo.senha : '';
  if (senha.length < 8) falha(400, 'A senha precisa ter pelo menos 8 caracteres.');
  checarEmailLivre(email);
  const id = novoId();
  transacao(() => {
    db.prepare(`INSERT INTO usuarios (id, nome, email, sigla, senha_hash, admin, ativo, criado_em)
      VALUES (?, ?, ?, ?, ?, 0, 1, ?)`).run(id, nome, email, sigla, hashSenha(senha), agora());
    db.prepare('DELETE FROM convites WHERE token_hash = ?').run(c.token_hash);
  });
  return { usuario: usuarioPublico(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id)) };
}, { publica: true });

// ── SERVIDOR HTTP ──
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const CABECALHOS_SEGURANCA = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  // o front usa onclick="..." direto no HTML, por isso 'unsafe-inline'; nada vem de fora do proprio servidor
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

function responderJson(res, status, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, CABECALHOS_SEGURANCA));
  res.end(corpo);
}

function lerCorpo(req) {
  return new Promise((ok, erro) => {
    let tam = 0; const partes = [];
    req.on('data', (p) => {
      tam += p.length;
      if (tam > 1024 * 1024) { erro(new ErroHttp(413, 'Requisição grande demais.')); req.destroy(); return; }
      partes.push(p);
    });
    req.on('end', () => {
      if (!partes.length) return ok({});
      try { const v = JSON.parse(Buffer.concat(partes).toString('utf8')); ok(v && typeof v === 'object' ? v : {}); }
      catch { erro(new ErroHttp(400, 'JSON inválido.')); }
    });
    req.on('error', erro);
  });
}

async function tratarApi(req, res, caminho) {
  const r = rotas.find((x) => x.metodo === req.method && x.re.test(caminho));
  if (!r) return responderJson(res, 404, { erro: 'Rota não encontrada.' });
  // Protecao contra CSRF: alem do cookie SameSite=Strict, toda chamada que altera dados precisa deste cabecalho,
  // que um formulario de outro site nao consegue enviar
  if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'kanban') return responderJson(res, 403, { erro: 'Requisição recusada.' });
  const ctx = { req, res, params: {}, corpo: {}, usuario: null };
  const m = caminho.match(r.re);
  r.chaves.forEach((k, i) => {
    try { ctx.params[k] = decodeURIComponent(m[i + 1]); }
    catch { falha(400, 'Identificador inválido.'); }
  });
  if (!r.publica) {
    ctx.usuario = usuarioDaSessao(req);
    if (!ctx.usuario) return responderJson(res, 401, { erro: 'Faça login para continuar.' });
    if (r.admin && !ctx.usuario.admin) return responderJson(res, 403, { erro: 'Somente administradores.' });
  }
  if (req.method !== 'GET') ctx.corpo = await lerCorpo(req);
  const out = r.fn(ctx);
  responderJson(res, 200, out === undefined ? { ok: true } : out);
}

function servirArquivo(req, res, caminho) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let rel = caminho === '/' ? '/index.html' : caminho;
  const alvo = path.normalize(path.join(PUBLICO, rel));
  if (!alvo.startsWith(PUBLICO + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(alvo, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    const ext = path.extname(alvo).toLowerCase();
    res.writeHead(200, Object.assign({
      'Content-Type': TIPOS[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache',
    }, CABECALHOS_SEGURANCA));
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(alvo).pipe(res);
  });
}

function iniciarServidor() {
  const servidor = http.createServer(async (req, res) => {
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
    catch { res.writeHead(400); return res.end(); }
    try {
      // usado por monitoramento: nao expoe dado nenhum e nao passa pela API
      if (caminho === '/healthz') {
        res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, CABECALHOS_SEGURANCA));
        return res.end('{"ok":true}');
      }
      if (caminho.startsWith('/api/')) await tratarApi(req, res, caminho);
      else servirArquivo(req, res, caminho);
    } catch (e) {
      if (e instanceof ErroHttp) return responderJson(res, e.status, { erro: e.message });
      console.error(new Date().toISOString(), req.method, caminho, e);
      if (!res.headersSent) responderJson(res, 500, { erro: 'Erro interno no servidor.' });
    }
  });
  servidor.listen(PORTA, HOST, () => {
    console.log('Olimpio Kanban em http://' + HOST + ':' + PORTA + '  (banco: ' + DB_ARQUIVO + ')');
    if (!db.prepare('SELECT 1 FROM usuarios LIMIT 1').get()) {
      console.log('Nenhum usuário cadastrado. Rode "node server.js criar-admin" para criar o primeiro.');
    }
  });
  const parar = () => { servidor.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); };
  process.on('SIGINT', parar);
  process.on('SIGTERM', parar);
}

// ── LINHA DE COMANDO ──
function perguntar(rl, texto, oculto) {
  return new Promise((ok) => {
    if (!oculto) return rl.question(texto, (r) => ok(r.trim()));
    // senha: nao ecoa o que e digitado
    const escrever = rl._writeToOutput;
    rl._writeToOutput = (s) => { if (s.startsWith(texto)) escrever.call(rl, texto); };
    rl.question(texto, (r) => { rl._writeToOutput = escrever; process.stdout.write('\n'); ok(r); });
  });
}
async function criarAdmin() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
  try {
    const nome = await perguntar(rl, 'Nome: ');
    const email = (await perguntar(rl, 'E-mail: ')).toLowerCase();
    const sigla = (await perguntar(rl, 'Sigla (até 4 letras, aparece no avatar): ')).toUpperCase().slice(0, 4);
    const senha = await perguntar(rl, 'Senha (mínimo 8 caracteres): ', true);
    if (!nome || !email || !sigla) throw new Error('Nome, e-mail e sigla são obrigatórios.');
    if (senha.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
    if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(email)) throw new Error('Já existe um usuário com este e-mail.');
    db.prepare('INSERT INTO usuarios (id, nome, email, sigla, senha_hash, admin, ativo, criado_em) VALUES (?, ?, ?, ?, ?, 1, 1, ?)')
      .run(novoId(), nome, email, sigla, hashSenha(senha), agora());
    console.log('Administrador criado: ' + email);
  } catch (e) {
    console.error('Erro: ' + e.message);
    process.exitCode = 1;
  } finally { rl.close(); db.close(); }
}

const comando = process.argv[2];
if (comando === 'criar-admin') criarAdmin();
else if (comando === 'backup') {
  const destino = process.argv[3];
  if (!destino) { console.error('Uso: node server.js backup ARQUIVO_DESTINO'); process.exit(1); }
  if (fs.existsSync(destino)) { console.error('O arquivo de destino já existe: ' + destino); process.exit(1); }
  db.prepare('VACUUM INTO ?').run(path.resolve(destino));
  console.log('Backup gravado em ' + path.resolve(destino));
  db.close();
} else if (comando) {
  console.error('Comando desconhecido: ' + comando);
  process.exit(1);
} else iniciarServidor();
