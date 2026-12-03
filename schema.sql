-- Estrutura do banco (SQLite). Rodado a cada inicio do servidor; so cria o que nao existe.
-- Para mudar uma tabela que ja existe em producao, escreva um ALTER TABLE aqui embaixo
-- protegido contra repeticao (ou rode-o uma vez a mao) e registre no README.

CREATE TABLE IF NOT EXISTS usuarios (
  id          TEXT PRIMARY KEY,
  nome        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  sigla       TEXT NOT NULL,
  senha_hash  TEXT NOT NULL,
  admin       INTEGER NOT NULL DEFAULT 0,
  ativo       INTEGER NOT NULL DEFAULT 1,
  criado_em   TEXT NOT NULL
);

-- So o hash do token fica no banco; o token em si vive apenas no cookie do navegador
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash  TEXT PRIMARY KEY,
  usuario_id  TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira_em   TEXT NOT NULL
);

-- Configuracoes globais em JSON: "colunas" (quadro) e "etiquetas"
CREATE TABLE IF NOT EXISTS config (
  chave  TEXT PRIMARY KEY,
  valor  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projetos (
  id           TEXT PRIMARY KEY,
  nome         TEXT NOT NULL,
  cor          TEXT NOT NULL DEFAULT '#0c66e4',
  descricao    TEXT,
  repositorio  TEXT,
  ordem        INTEGER NOT NULL DEFAULT 0,
  arquivado    INTEGER NOT NULL DEFAULT 0,
  criado_em    TEXT NOT NULL
);

-- status: planejada | ativa | encerrada
CREATE TABLE IF NOT EXISTS sprints (
  id           TEXT PRIMARY KEY,
  projeto_id   TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  nome         TEXT NOT NULL,
  objetivo     TEXT,
  data_inicio  TEXT,
  data_fim     TEXT,
  status       TEXT NOT NULL DEFAULT 'planejada',
  criado_em    TEXT NOT NULL
);

-- responsaveis e etiquetas: listas JSON de ids (usuarios.id e id da etiqueta em config)
-- status: id da coluna do quadro (config "colunas")
CREATE TABLE IF NOT EXISTS cards (
  id            TEXT PRIMARY KEY,
  titulo        TEXT NOT NULL,
  descricao     TEXT,
  status        TEXT NOT NULL,
  ordem         REAL NOT NULL DEFAULT 0,
  ordem_prazo   REAL,
  projeto_id    TEXT REFERENCES projetos(id) ON DELETE SET NULL,
  sprint_id     TEXT REFERENCES sprints(id) ON DELETE SET NULL,
  responsaveis  TEXT NOT NULL DEFAULT '[]',
  etiquetas     TEXT NOT NULL DEFAULT '[]',
  data_inicio   TEXT,
  data_fim      TEXT,
  estimativa    REAL,
  link          TEXT,
  capa          TEXT,
  arquivado     INTEGER NOT NULL DEFAULT 0,
  arquivado_em  TEXT,
  criado_por    TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cards_status ON cards(status);
CREATE INDEX IF NOT EXISTS cards_sprint ON cards(sprint_id);

-- status: a_fazer | em_andamento | bloqueada | concluida | cancelada
CREATE TABLE IF NOT EXISTS tarefas (
  id            TEXT PRIMARY KEY,
  card_id       TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  texto         TEXT NOT NULL,
  responsaveis  TEXT NOT NULL DEFAULT '[]',
  data_inicio   TEXT,
  data_fim      TEXT,
  status        TEXT NOT NULL DEFAULT 'a_fazer',
  concluida_em  TEXT,
  ordem         REAL NOT NULL DEFAULT 0,
  criado_em     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tarefas_card ON tarefas(card_id);

CREATE TABLE IF NOT EXISTS comentarios (
  id          TEXT PRIMARY KEY,
  card_id     TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  usuario_id  TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  texto       TEXT NOT NULL,
  criado_em   TEXT NOT NULL,
  editado_em  TEXT
);
CREATE INDEX IF NOT EXISTS comentarios_card ON comentarios(card_id);

-- Convites: link de uso unico em que a propria pessoa cria a conta e escolhe a senha.
-- So o hash do token fica no banco; o token existe apenas no link entregue a pessoa.
CREATE TABLE IF NOT EXISTS convites (
  token_hash  TEXT PRIMARY KEY,
  nome        TEXT NOT NULL,
  email       TEXT NOT NULL,
  sigla       TEXT NOT NULL,
  expira_em   TEXT NOT NULL,
  criado_por  TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em   TEXT NOT NULL
);

