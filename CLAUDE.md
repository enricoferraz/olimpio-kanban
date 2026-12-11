# CLAUDE.md

Orientações para o Claude Code neste repositório. Responder sempre em português do Brasil.

## Projeto

Olimpio Kanban: quadro kanban pessoal para rotinas de desenvolvimento (projetos, sprints, cards, subtarefas, comentários). Ver README.md para funcionalidades, API e publicação na VM.

- Front-end: HTML/CSS/JS puros em `public/`, sem framework, sem build. UI montada por concatenação de strings em `innerHTML`, handlers inline (`onclick="..."`).
- Servidor: `server.js`, Node.js 22.13+ só com módulos nativos (`node:http`, `node:sqlite`, `node:crypto`). Sem npm, sem dependências.
- Banco: SQLite em `dados/kanban.db` (fora do git). Estrutura em `schema.sql`.

## Rodar

```
node server.js criar-admin   # primeiro usuário
node server.js               # http://127.0.0.1:8080
```

Para testar sem mexer no banco real: `DB_ARQUIVO=/tmp/teste.db PORTA=8091 node server.js`.

## Regras de trabalho

- Rodar `node --check` em todo JS alterado antes de entregar.
- Edições cirúrgicas; não reescrever arquivo inteiro quando uma edição pontual resolve.
- Nunca adicionar dependências externas (npm, CDN, frameworks).
- Nunca usar travessão em textos da interface, comentários ou documentação.
- Ao encontrar ambiguidade, perguntar antes de implementar.

## Convenções

- Ordem dos scripts em `index.html`: config, api, ui, kanban, tarefas, modal, paginas, app. Funções são globais.
- Estado global em `public/js/config.js` (`cards`, `COLS`, `ETQS`, `projetos`, `sprints`, `usuarios`, `tarefasPorCard`, `comentariosPorCard`, `filtros`). Gravações sempre por `api.js`, que atualiza o estado local com o que o servidor devolveu.
- Campos dos objetos iguais às colunas do banco (snake_case: `data_fim`, `projeto_id`...). Não criar camada de conversão.
- Todo texto vindo do usuário passa por `escHTML()` antes de ir para o HTML. Nunca colocar texto do usuário dentro de atributos `onclick`; passar só ids gerados por `uid()`.
- Links digitados pelo usuário só viram `<a href>` se começarem com `http://` ou `https://`.
- Cores só por variáveis `--tk-*` (bloco PALETA de `estilos.css`); o tema claro redefine a paleta em `html[data-tema="claro"]`.
- Servidor: toda entrada passa pelos validadores (`txt`, `idValido`, `dataOuNulo`, `listaIds`, `cor`...) e todo SQL usa parâmetros (`?`). Rotas novas entram com `rota(metodo, padrao, fn, {admin|publica})`.
- Mudança de estrutura de tabela: acrescentar ao `schema.sql` de forma que rode de novo sem erro, e registrar no README.
- Conexão do Claude (MCP): as ferramentas ficam em `mcp-ferramentas.js` e só chamam rotas existentes via `ctx.api` (`chamarRota` no servidor), nunca SQL próprio. Rotas `publica` e `admin` ficam fora do alcance do Claude. Ferramenta nova ou mudada entra também em `test/mcp.test.js`.
