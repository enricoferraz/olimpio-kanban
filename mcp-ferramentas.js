'use strict';
// Ferramentas do MCP (conexao do Claude). Cada uma chama as rotas da API que a tela ja usa, por
// ctx.api(metodo, caminho, corpo): mesma validacao, mesmas regras de autoria e nenhum SQL aqui.
// ctx = { api, eu (usuario conectado), novoId, falha }
//
// Escopo combinado: tudo o que um usuario comum faz no quadro. Usuarios, convites e senhas ficam fora.
// Exclusao permanente so de card, subtarefa e comentario; projetos, sprints, colunas e etiquetas
// podem ser criados e editados, nunca excluidos por aqui.

const enc = encodeURIComponent;
const dados = (ctx) => ctx.api('GET', '/api/dados');
const STATUS_TAREFA = ['a_fazer', 'em_andamento', 'bloqueada', 'concluida', 'cancelada'];
const STATUS_SPRINT = ['planejada', 'ativa', 'encerrada'];

// ── LOCALIZAR COISAS (aceita id ou nome, para poupar idas e vindas) ──
const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();
const colunasOrdenadas = (d) => d.colunas.slice().sort((a, b) => a.ordem - b.ordem);

function coluna(valor, d, ctx) {
  const v = norm(valor);
  const c = d.colunas.find((x) => norm(x.id) === v || norm(x.label) === v);
  if (!c) ctx.falha(400, 'Coluna desconhecida: ' + valor + '. Válidas: ' + colunasOrdenadas(d).map((x) => x.id + ' (' + x.label + ')').join(', '));
  return c;
}
function usuariosIds(lista, d, ctx) {
  if (!Array.isArray(lista)) ctx.falha(400, 'responsaveis precisa ser uma lista.');
  return [...new Set(lista.map((x) => {
    const v = norm(x);
    if (v === 'eu') return ctx.eu.id;
    const u = d.usuarios.find((y) => y.ativo && (norm(y.id) === v || norm(y.sigla) === v || norm(y.email) === v || norm(y.nome) === v));
    if (!u) ctx.falha(400, 'Usuário desconhecido: ' + x + '. Use o id, a sigla ou o e-mail (veja ver_quadro).');
    return u.id;
  }))];
}
function etiquetasIds(lista, d, ctx) {
  if (!Array.isArray(lista)) ctx.falha(400, 'etiquetas precisa ser uma lista.');
  return [...new Set(lista.map((x) => {
    const e = d.etiquetas.find((y) => norm(y.id) === norm(x) || norm(y.nome) === norm(x));
    if (!e) ctx.falha(400, 'Etiqueta desconhecida: ' + x + '. Válidas: ' + d.etiquetas.map((y) => y.nome).join(', '));
    return e.id;
  }))];
}
function acharCard(d, id, ctx) {
  const c = d.cards.find((x) => x.id === id);
  if (!c) ctx.falha(404, 'Card não encontrado: ' + id + '. Use buscar_cards para achar o id.');
  return c;
}
function acharSprint(d, id, ctx) {
  const s = d.sprints.find((x) => x.id === id);
  if (!s) ctx.falha(404, 'Sprint não encontrada: ' + id);
  return s;
}
function acharProjeto(d, id, ctx) {
  const p = d.projetos.find((x) => x.id === id);
  if (!p) ctx.falha(404, 'Projeto não encontrado: ' + id);
  return p;
}
const proximaOrdem = (lista) => lista.reduce((m, x) => Math.max(m, x.ordem || 0), -1) + 1;

// ── SAIDA PARA O CLAUDE (nomes junto dos ids) ──
const nomeUsuario = (d, id) => { const u = d.usuarios.find((x) => x.id === id); return u ? u.nome + ' (' + u.sigla + ')' : id; };
function resumoCard(c, d) {
  const col = d.colunas.find((x) => x.id === c.status);
  const proj = d.projetos.find((x) => x.id === c.projeto_id);
  const spr = d.sprints.find((x) => x.id === c.sprint_id);
  const tarefas = d.tarefas.filter((t) => t.card_id === c.id);
  return {
    id: c.id, titulo: c.titulo, coluna: col ? col.label : c.status, status: c.status,
    projeto: proj ? proj.nome : null, projeto_id: c.projeto_id, sprint: spr ? spr.nome : null, sprint_id: c.sprint_id,
    responsaveis: c.responsaveis.map((id) => nomeUsuario(d, id)),
    etiquetas: c.etiquetas.map((id) => { const e = d.etiquetas.find((x) => x.id === id); return e ? e.nome : id; }),
    data_inicio: c.data_inicio, data_fim: c.data_fim, estimativa: c.estimativa, arquivado: c.arquivado,
    subtarefas: tarefas.filter((t) => t.status === 'concluida').length + '/' + tarefas.length,
  };
}
// Depois de gravar, rele tudo para devolver o estado real
const cardSalvo = (ctx, id) => { const d = dados(ctx); return resumoCard(acharCard(d, id, ctx), d); };

// Monta o corpo do PUT /api/cards/:id a partir de um card existente (ou base) + argumentos
function aplicarCampos(card, a, d, ctx) {
  for (const k of ['titulo', 'descricao', 'data_inicio', 'data_fim', 'estimativa', 'link']) if (a[k] !== undefined) card[k] = a[k];
  if (a.projeto_id !== undefined) card.projeto_id = a.projeto_id ? acharProjeto(d, a.projeto_id, ctx).id : null;
  if (a.sprint_id !== undefined) {
    card.sprint_id = a.sprint_id || null;
    // sprint so vale dentro do proprio projeto: sem projeto informado, assume o da sprint
    if (a.sprint_id) { const s = acharSprint(d, a.sprint_id, ctx); if (a.projeto_id === undefined) card.projeto_id = s.projeto_id; }
  }
  if (a.responsaveis !== undefined) card.responsaveis = usuariosIds(a.responsaveis, d, ctx);
  if (a.etiquetas !== undefined) card.etiquetas = etiquetasIds(a.etiquetas, d, ctx);
  return card;
}

// ── PEDACOS DE JSON SCHEMA ──
const T = (description) => ({ type: 'string', description });
const DATA = (description) => ({ type: ['string', 'null'], description: description + ' (AAAA-MM-DD; null limpa)' });
const LISTA = (description) => ({ type: 'array', items: { type: 'string' }, description });
const esquema = (properties, required) => ({ type: 'object', properties, required: required || [], additionalProperties: false });
const CAMPOS_CARD = {
  descricao: T('Descrição em texto livre (markdown simples).'),
  projeto_id: { type: ['string', 'null'], description: 'Id do projeto (null tira do projeto).' },
  sprint_id: { type: ['string', 'null'], description: 'Id da sprint; sem projeto_id, o card vai para o projeto da sprint.' },
  responsaveis: LISTA('Ids, siglas ou e-mails dos responsáveis; "eu" é quem está conectado.'),
  etiquetas: LISTA('Ids ou nomes das etiquetas.'),
  data_inicio: DATA('Início'),
  data_fim: DATA('Prazo'),
  estimativa: { type: ['number', 'null'], description: 'Estimativa em horas.' },
  link: { type: ['string', 'null'], description: 'Link relacionado (http ou https).' },
};

const LEITURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const CRIACAO = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const EDICAO = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const EXCLUSAO = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };

const ferramentas = [
  // ── LEITURA ──
  {
    name: 'ver_quadro', title: 'Ver o quadro', annotations: LEITURA,
    description: 'Visão geral do quadro: colunas (com quantidade de cards), etiquetas, projetos, sprints, usuários ativos e quem está conectado. Use primeiro para obter os ids.',
    inputSchema: esquema({ incluir_arquivados: { type: 'boolean', description: 'Inclui projetos arquivados e sprints encerradas.' } }),
    executar(a, ctx) {
      const d = dados(ctx);
      const ativos = d.cards.filter((c) => !c.arquivado);
      return {
        voce: { id: ctx.eu.id, nome: ctx.eu.nome, sigla: ctx.eu.sigla },
        colunas: colunasOrdenadas(d).map((c) => ({ id: c.id, nome: c.label, concluida: c.concluida, cards: ativos.filter((x) => x.status === c.id).length })),
        etiquetas: d.etiquetas.map((e) => ({ id: e.id, nome: e.nome, cor: e.cor })),
        projetos: d.projetos.filter((p) => a.incluir_arquivados || !p.arquivado)
          .map((p) => ({ id: p.id, nome: p.nome, descricao: p.descricao, repositorio: p.repositorio, arquivado: !!p.arquivado })),
        sprints: d.sprints.filter((s) => a.incluir_arquivados || s.status !== 'encerrada')
          .map((s) => ({ id: s.id, projeto_id: s.projeto_id, nome: s.nome, objetivo: s.objetivo, status: s.status, data_inicio: s.data_inicio, data_fim: s.data_fim })),
        usuarios: d.usuarios.filter((u) => u.ativo).map((u) => ({ id: u.id, nome: u.nome, sigla: u.sigla })),
        cards_arquivados: d.cards.length - ativos.length,
      };
    },
  },
  {
    name: 'buscar_cards', title: 'Buscar cards', annotations: LEITURA,
    description: 'Lista cards com filtros combináveis. Sem filtro, devolve os cards não arquivados na ordem do quadro.',
    inputSchema: esquema({
      texto: T('Procura no título e na descrição (sem diferenciar maiúsculas).'),
      status: T('Id ou nome da coluna.'),
      projeto_id: T('Id do projeto.'),
      sprint_id: T('Id da sprint.'),
      responsavel: T('Id, sigla ou e-mail do responsável; "eu" é quem está conectado.'),
      etiqueta: T('Id ou nome da etiqueta.'),
      prazo_ate: T('Só cards com prazo até esta data (AAAA-MM-DD).'),
      incluir_arquivados: { type: 'boolean', description: 'Inclui cards arquivados.' },
      limite: { type: 'integer', minimum: 1, maximum: 200, description: 'Máximo de cards (padrão 50).' },
    }),
    executar(a, ctx) {
      const d = dados(ctx);
      let lista = d.cards.filter((c) => a.incluir_arquivados || !c.arquivado);
      if (a.status) { const col = coluna(a.status, d, ctx); lista = lista.filter((c) => c.status === col.id); }
      if (a.projeto_id) lista = lista.filter((c) => c.projeto_id === a.projeto_id);
      if (a.sprint_id) lista = lista.filter((c) => c.sprint_id === a.sprint_id);
      if (a.responsavel) { const [id] = usuariosIds([a.responsavel], d, ctx); lista = lista.filter((c) => c.responsaveis.includes(id)); }
      if (a.etiqueta) { const [id] = etiquetasIds([a.etiqueta], d, ctx); lista = lista.filter((c) => c.etiquetas.includes(id)); }
      if (a.prazo_ate) lista = lista.filter((c) => c.data_fim && c.data_fim <= a.prazo_ate);
      if (a.texto) { const t = norm(a.texto); lista = lista.filter((c) => norm(c.titulo + ' ' + c.descricao).includes(t)); }
      const posCol = {}; colunasOrdenadas(d).forEach((c, i) => { posCol[c.id] = i; });
      lista.sort((x, y) => ((posCol[x.status] ?? 99) - (posCol[y.status] ?? 99)) || (x.ordem - y.ordem));
      const limite = Math.min(Math.max(parseInt(a.limite, 10) || 50, 1), 200);
      return { total: lista.length, mostrando: Math.min(limite, lista.length), cards: lista.slice(0, limite).map((c) => resumoCard(c, d)) };
    },
  },
  {
    name: 'ver_card', title: 'Ver um card', annotations: LEITURA,
    description: 'Um card completo: descrição, subtarefas e comentários (com autor).',
    inputSchema: esquema({ id: T('Id do card.') }, ['id']),
    executar(a, ctx) {
      const d = dados(ctx);
      const c = acharCard(d, a.id, ctx);
      return Object.assign(resumoCard(c, d), {
        descricao: c.descricao, link: c.link, criado_por: c.criado_por ? nomeUsuario(d, c.criado_por) : null,
        criado_em: c.criado_em, atualizado_em: c.atualizado_em,
        subtarefas: d.tarefas.filter((t) => t.card_id === c.id).map((t) => ({
          id: t.id, texto: t.texto, status: t.status, responsaveis: t.responsaveis.map((id) => nomeUsuario(d, id)),
          data_inicio: t.data_inicio, data_fim: t.data_fim, concluida_em: t.concluida_em,
        })),
        comentarios: d.comentarios.filter((m) => m.card_id === c.id).map((m) => ({
          id: m.id, autor: m.usuario_id ? nomeUsuario(d, m.usuario_id) : null, texto: m.texto, criado_em: m.criado_em, editado_em: m.editado_em,
        })),
      });
    },
  },

  // ── CARDS ──
  {
    name: 'criar_card', title: 'Criar card', annotations: CRIACAO,
    description: 'Cria um card no fim da coluna. Sem status, vai para a primeira coluna; sem responsáveis, fica com quem está conectado.',
    inputSchema: esquema(Object.assign({ titulo: T('Título do card.'), status: T('Id ou nome da coluna.') }, CAMPOS_CARD), ['titulo']),
    executar(a, ctx) {
      const d = dados(ctx);
      const col = a.status ? coluna(a.status, d, ctx) : colunasOrdenadas(d)[0];
      const card = aplicarCampos({
        titulo: '', descricao: '', status: col.id, ordem: proximaOrdem(d.cards.filter((c) => c.status === col.id)),
        projeto_id: null, sprint_id: null, responsaveis: [ctx.eu.id], etiquetas: [],
        data_inicio: null, data_fim: null, estimativa: null, link: null, capa: null, arquivado: false,
      }, a, d, ctx);
      const id = ctx.novoId();
      ctx.api('PUT', '/api/cards/' + enc(id), card);
      return cardSalvo(ctx, id);
    },
  },
  {
    name: 'editar_card', title: 'Editar card', annotations: EDICAO,
    description: 'Altera só os campos informados de um card; o resto fica como está. Para trocar de coluna prefira mover_card.',
    inputSchema: esquema(Object.assign({ id: T('Id do card.'), titulo: T('Novo título.'), status: T('Id ou nome da coluna (vai para o fim dela).') }, CAMPOS_CARD), ['id']),
    executar(a, ctx) {
      const d = dados(ctx);
      const card = aplicarCampos(Object.assign({}, acharCard(d, a.id, ctx)), a, d, ctx);
      if (a.status !== undefined) {
        const col = coluna(a.status, d, ctx);
        if (col.id !== card.status) { card.status = col.id; card.ordem = proximaOrdem(d.cards.filter((c) => c.status === col.id)); }
      }
      ctx.api('PUT', '/api/cards/' + enc(card.id), card);
      return cardSalvo(ctx, card.id);
    },
  },
  {
    name: 'mover_card', title: 'Mover card', annotations: EDICAO,
    description: 'Move um card para uma coluna, no início ou no fim dela.',
    inputSchema: esquema({
      id: T('Id do card.'), status: T('Id ou nome da coluna de destino.'),
      posicao: { type: 'string', enum: ['inicio', 'fim'], description: 'Posição na coluna (padrão fim).' },
    }, ['id', 'status']),
    executar(a, ctx) {
      const d = dados(ctx);
      const card = Object.assign({}, acharCard(d, a.id, ctx));
      const col = coluna(a.status, d, ctx);
      const outros = d.cards.filter((c) => c.status === col.id && c.id !== card.id);
      card.status = col.id;
      if (a.posicao === 'inicio') {
        // ordem nao aceita negativo: renumera a coluna inteira, como o arrastar e soltar da tela
        const lista = [card].concat(outros.sort((x, y) => x.ordem - y.ordem).map((c) => Object.assign({}, c)));
        lista.forEach((c, i) => { c.ordem = i; });
        ctx.api('POST', '/api/cards/lote', { cards: lista });
      } else {
        card.ordem = proximaOrdem(outros);
        ctx.api('PUT', '/api/cards/' + enc(card.id), card);
      }
      return cardSalvo(ctx, card.id);
    },
  },
  {
    name: 'arquivar_card', title: 'Arquivar ou desarquivar card', annotations: EDICAO,
    description: 'Arquiva um card (some do quadro, mas continua guardado) ou desarquiva com arquivado=false.',
    inputSchema: esquema({ id: T('Id do card.'), arquivado: { type: 'boolean', description: 'true arquiva (padrão), false desarquiva.' } }, ['id']),
    executar(a, ctx) {
      const d = dados(ctx);
      const atual = acharCard(d, a.id, ctx);
      const card = Object.assign({}, atual, { arquivado: a.arquivado !== false });
      card.arquivado_em = card.arquivado && atual.arquivado ? atual.arquivado_em : null;
      ctx.api('PUT', '/api/cards/' + enc(card.id), card);
      return cardSalvo(ctx, card.id);
    },
  },
  {
    name: 'excluir_card', title: 'Excluir card', annotations: EXCLUSAO,
    description: 'Exclui um card de forma PERMANENTE, com subtarefas e comentários. Para tirar do quadro sem perder, use arquivar_card.',
    inputSchema: esquema({ id: T('Id do card.') }, ['id']),
    executar(a, ctx) {
      const c = acharCard(dados(ctx), a.id, ctx);
      ctx.api('DELETE', '/api/cards/' + enc(c.id));
      return { ok: true, excluido: { id: c.id, titulo: c.titulo } };
    },
  },

  // ── SUBTAREFAS ──
  {
    name: 'criar_subtarefa', title: 'Criar subtarefa', annotations: CRIACAO,
    description: 'Acrescenta uma subtarefa (checklist) no fim de um card.',
    inputSchema: esquema({
      card_id: T('Id do card.'), texto: T('Descrição da subtarefa (até 500 caracteres).'),
      status: { type: 'string', enum: STATUS_TAREFA, description: 'Padrão a_fazer.' },
      responsaveis: LISTA('Ids, siglas ou e-mails; "eu" é quem está conectado.'),
      data_inicio: DATA('Início'), data_fim: DATA('Vencimento'),
    }, ['card_id', 'texto']),
    executar(a, ctx) {
      const d = dados(ctx);
      const card = acharCard(d, a.card_id, ctx);
      if (a.status !== undefined && !STATUS_TAREFA.includes(a.status)) ctx.falha(400, 'Status de subtarefa inválido. Válidos: ' + STATUS_TAREFA.join(', '));
      const id = ctx.novoId();
      return ctx.api('PUT', '/api/tarefas/' + enc(id), {
        card_id: card.id, texto: a.texto, status: a.status || 'a_fazer',
        responsaveis: a.responsaveis ? usuariosIds(a.responsaveis, d, ctx) : [],
        data_inicio: a.data_inicio || null, data_fim: a.data_fim || null,
        ordem: proximaOrdem(d.tarefas.filter((t) => t.card_id === card.id)),
      });
    },
  },
  {
    name: 'editar_subtarefa', title: 'Editar subtarefa', annotations: EDICAO,
    description: 'Altera só os campos informados de uma subtarefa. Para concluir, use status concluida.',
    inputSchema: esquema({
      id: T('Id da subtarefa.'), texto: T('Nova descrição.'),
      status: { type: 'string', enum: STATUS_TAREFA },
      responsaveis: LISTA('Ids, siglas ou e-mails; "eu" é quem está conectado.'),
      data_inicio: DATA('Início'), data_fim: DATA('Vencimento'),
    }, ['id']),
    executar(a, ctx) {
      const d = dados(ctx);
      const atual = d.tarefas.find((t) => t.id === a.id);
      if (!atual) ctx.falha(404, 'Subtarefa não encontrada: ' + a.id);
      if (a.status !== undefined && !STATUS_TAREFA.includes(a.status)) ctx.falha(400, 'Status de subtarefa inválido. Válidos: ' + STATUS_TAREFA.join(', '));
      const t = Object.assign({}, atual);
      for (const k of ['texto', 'status', 'data_inicio', 'data_fim']) if (a[k] !== undefined) t[k] = a[k];
      if (a.responsaveis !== undefined) t.responsaveis = usuariosIds(a.responsaveis, d, ctx);
      return ctx.api('PUT', '/api/tarefas/' + enc(t.id), t);
    },
  },
  {
    name: 'excluir_subtarefa', title: 'Excluir subtarefa', annotations: EXCLUSAO,
    description: 'Exclui uma subtarefa de forma PERMANENTE. Para manter o histórico, use editar_subtarefa com status cancelada.',
    inputSchema: esquema({ id: T('Id da subtarefa.') }, ['id']),
    executar(a, ctx) {
      const t = dados(ctx).tarefas.find((x) => x.id === a.id);
      if (!t) ctx.falha(404, 'Subtarefa não encontrada: ' + a.id);
      ctx.api('DELETE', '/api/tarefas/' + enc(t.id));
      return { ok: true, excluida: { id: t.id, texto: t.texto } };
    },
  },

  // ── COMENTARIOS ──
  {
    name: 'comentar', title: 'Comentar em um card', annotations: CRIACAO,
    description: 'Publica um comentário num card, em nome de quem está conectado.',
    inputSchema: esquema({ card_id: T('Id do card.'), texto: T('Texto do comentário (até 5000 caracteres).') }, ['card_id', 'texto']),
    executar(a, ctx) {
      return ctx.api('POST', '/api/comentarios', { card_id: a.card_id, texto: a.texto });
    },
  },
  {
    name: 'editar_comentario', title: 'Editar comentário', annotations: EDICAO,
    description: 'Troca o texto de um comentário. Só o autor pode editar.',
    inputSchema: esquema({ id: T('Id do comentário.'), texto: T('Novo texto.') }, ['id', 'texto']),
    executar(a, ctx) {
      return ctx.api('PUT', '/api/comentarios/' + enc(a.id), { texto: a.texto });
    },
  },
  {
    name: 'excluir_comentario', title: 'Excluir comentário', annotations: EXCLUSAO,
    description: 'Exclui um comentário de forma PERMANENTE. Só o autor ou um administrador.',
    inputSchema: esquema({ id: T('Id do comentário.') }, ['id']),
    executar(a, ctx) {
      const m = dados(ctx).comentarios.find((x) => x.id === a.id);
      if (!m) ctx.falha(404, 'Comentário não encontrado: ' + a.id);
      ctx.api('DELETE', '/api/comentarios/' + enc(m.id));
      return { ok: true, excluido: { id: m.id } };
    },
  },

  // ── PROJETOS E SPRINTS (criar e editar; sem exclusao) ──
  {
    name: 'salvar_projeto', title: 'Criar ou editar projeto', annotations: CRIACAO,
    description: 'Sem id, cria um projeto. Com id, altera só os campos informados. Para tirar de uso, arquive (arquivado=true).',
    inputSchema: esquema({
      id: T('Id do projeto a editar; omita para criar.'), nome: T('Nome (até 80 caracteres).'),
      cor: T('Cor em hexadecimal, ex.: #0c66e4.'), descricao: { type: ['string', 'null'] },
      repositorio: { type: ['string', 'null'], description: 'Link do repositório.' }, arquivado: { type: 'boolean' },
    }),
    executar(a, ctx) {
      const d = dados(ctx);
      const p = a.id ? Object.assign({}, acharProjeto(d, a.id, ctx)) : { id: ctx.novoId(), cor: '#0c66e4', ordem: proximaOrdem(d.projetos), arquivado: 0 };
      if (!a.id && !a.nome) ctx.falha(400, 'Informe o nome do projeto.');
      for (const k of ['nome', 'cor', 'descricao', 'repositorio', 'arquivado']) if (a[k] !== undefined) p[k] = a[k];
      p.arquivado = !!p.arquivado;
      return ctx.api('PUT', '/api/projetos/' + enc(p.id), p);
    },
  },
  {
    name: 'salvar_sprint', title: 'Criar ou editar sprint', annotations: CRIACAO,
    description: 'Sem id, cria uma sprint (projeto_id e nome obrigatórios). Com id, altera só os campos informados.',
    inputSchema: esquema({
      id: T('Id da sprint a editar; omita para criar.'), projeto_id: T('Id do projeto dono da sprint.'), nome: T('Nome (até 80 caracteres).'),
      objetivo: { type: ['string', 'null'] }, status: { type: 'string', enum: STATUS_SPRINT },
      data_inicio: DATA('Início'), data_fim: DATA('Fim'),
    }),
    executar(a, ctx) {
      const d = dados(ctx);
      const s = a.id ? Object.assign({}, acharSprint(d, a.id, ctx)) : { id: ctx.novoId(), status: 'planejada' };
      if (!a.id && (!a.projeto_id || !a.nome)) ctx.falha(400, 'Para criar, informe projeto_id e nome.');
      if (a.status !== undefined && !STATUS_SPRINT.includes(a.status)) ctx.falha(400, 'Status de sprint inválido. Válidos: ' + STATUS_SPRINT.join(', '));
      for (const k of ['projeto_id', 'nome', 'objetivo', 'status', 'data_inicio', 'data_fim']) if (a[k] !== undefined) s[k] = a[k];
      return ctx.api('PUT', '/api/sprints/' + enc(s.id), s);
    },
  },

  // ── CONFIGURACAO DO QUADRO (criar e editar; sem remocao) ──
  {
    name: 'salvar_etiqueta', title: 'Criar ou editar etiqueta', annotations: CRIACAO,
    description: 'Sem id, cria uma etiqueta. Com id, troca nome e/ou cor.',
    inputSchema: esquema({ id: T('Id da etiqueta a editar; omita para criar.'), nome: T('Nome (até 30 caracteres).'), cor: T('Cor em hexadecimal, ex.: #1f845a.') }),
    executar(a, ctx) {
      const lista = dados(ctx).etiquetas.map((e) => Object.assign({}, e));
      let e;
      if (a.id) { e = lista.find((x) => x.id === a.id); if (!e) ctx.falha(404, 'Etiqueta não encontrada: ' + a.id); }
      else { if (!a.nome) ctx.falha(400, 'Informe o nome da etiqueta.'); e = { id: ctx.novoId(), nome: '', cor: '#0c66e4' }; lista.push(e); }
      if (a.nome !== undefined) e.nome = a.nome;
      if (a.cor !== undefined) e.cor = a.cor;
      ctx.api('PUT', '/api/config/etiquetas', { valor: lista });
      return { etiqueta: e };
    },
  },
  {
    name: 'salvar_coluna', title: 'Criar ou editar coluna', annotations: CRIACAO,
    description: 'Sem id, cria uma coluna no quadro (no fim ou na posição pedida). Com id, troca nome, cor, posição ou se ela conta como concluída.',
    inputSchema: esquema({
      id: T('Id da coluna a editar; omita para criar.'), nome: T('Nome (até 40 caracteres).'), cor: T('Cor em hexadecimal, ex.: #3b82f6.'),
      concluida: { type: 'boolean', description: 'Cards nesta coluna contam como concluídos.' },
      posicao: { type: 'integer', minimum: 0, description: 'Posição da coluna no quadro, a partir de 0.' },
    }),
    executar(a, ctx) {
      const lista = colunasOrdenadas(dados(ctx)).map((c) => Object.assign({}, c));
      let c;
      if (a.id) { c = lista.find((x) => x.id === a.id); if (!c) ctx.falha(404, 'Coluna não encontrada: ' + a.id); }
      else { if (!a.nome) ctx.falha(400, 'Informe o nome da coluna.'); c = { id: ctx.novoId(), label: '', cor: '#94a3b8', concluida: false }; lista.push(c); }
      if (a.nome !== undefined) c.label = a.nome;
      if (a.cor !== undefined) c.cor = a.cor;
      if (a.concluida !== undefined) c.concluida = !!a.concluida;
      if (a.posicao !== undefined) { lista.splice(lista.indexOf(c), 1); lista.splice(Math.min(a.posicao, lista.length), 0, c); }
      const r = ctx.api('PUT', '/api/config/colunas', { valor: lista });
      return { colunas: r.valor.map((x) => ({ id: x.id, nome: x.label, concluida: x.concluida })) };
    },
  },
];

module.exports = { ferramentas };
