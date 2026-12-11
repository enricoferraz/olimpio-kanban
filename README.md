# Olimpio Kanban

Quadro kanban para organizar rotinas de desenvolvimento de sistemas: projetos, sprints, cards com subtarefas, comentários, etiquetas e prazos. Projeto pessoal, feito para rodar numa VM própria.

- **Sem dependências**: front-end em HTML, CSS e JavaScript puros; servidor em Node.js usando só módulos nativos (`node:http`, `node:sqlite`, `node:crypto`). Não há `npm install`, build nem framework.
- **Um processo, um arquivo de banco**: o servidor entrega o site e a API; os dados ficam num único arquivo SQLite.
- **Multiusuário com login**: senhas com hash `scrypt`, sessão em cookie `HttpOnly`/`SameSite=Strict`, administradores gerenciam os usuários.
- **Convite por link**: o administrador gera um link de uso único, com prazo de 7 dias, e a própria pessoa define a senha ao abrir (nada de senha trafegando por chat ou e-mail). Nome, e-mail e sigla são opcionais no convite: o que o administrador deixa em branco a pessoa preenche; o que ele preenche fica travado e o corpo da requisição não consegue trocar.

## Funcionalidades

- Quadro com colunas configuráveis: arrastar cards e colunas, renomear (duplo clique), cor, marcar qual coluna conta como "concluído", excluir coluna vazia.
- Agrupamento alternativo por prazo (Hoje, Amanhã, Mais adiante, Sem prazo, Concluídos); arrastar entre esses grupos ajusta a data de entrega.
- Card com título, descrição, responsáveis, etiquetas, datas de início e entrega, estimativa em horas, link (PR, issue, documento), capa colorida, projeto e sprint.
- Subtarefas por card (status, responsáveis, datas, data de conclusão automática) com barra de progresso e contador no card.
- Comentários: editar só o autor; excluir o autor ou um administrador.
- Menu rápido do card (lápis ou clique direito): etiquetas, responsáveis, projeto e sprint, capa, datas, mover, copiar (com ou sem subtarefas), copiar link, arquivar.
- Arquivados: restaurar ou excluir de vez.
- Visão em lista e filtros por projeto, sprint, status, etiqueta, responsável e busca por texto.
- Página de projetos e sprints com progresso de cada sprint e atalho para ver a sprint no quadro.
- Tema escuro e claro, link direto para card (`#/card/ID`).
- **Conectar ao Claude**: cada pessoa liga o próprio Claude (site, aplicativo ou Claude Code) ao quadro e ele lê, cria, edita, move, arquiva e comenta em nome dela. Veja [Conectar ao Claude (MCP)](#conectar-ao-claude-mcp).

## Requisitos

- Node.js **22.13 ou mais novo** (recomendado: a versão LTS atual). Confira com `node --version`.
- Nada mais. O SQLite vem embutido no Node.

## Rodar localmente

```bash
git clone https://github.com/OlimpioV/olimpio-kanban.git
```

```bash
cd olimpio-kanban
```

```bash
node server.js criar-admin
```

```bash
node server.js
```

Abra `http://127.0.0.1:8080` e entre com o administrador criado. O banco fica em `dados/kanban.db` (a pasta é criada sozinha e está no `.gitignore`).

### Testes

```bash
node --test "test/*.test.js"
```

Os testes sobem o servidor em portas 8131-8133 com um banco temporário e conferem o `/healthz` e o limite de tentativas de login por IP real atrás do proxy.

## Configuração (variáveis de ambiente)

| Variável | Padrão | Para que serve |
|----------|--------|----------------|
| `PORTA` | `8080` | Porta HTTP |
| `HOST` | `127.0.0.1` | Interface de rede. Deixe `127.0.0.1` atrás de um proxy reverso; use `0.0.0.0` só em rede confiável |
| `DB_ARQUIVO` | `dados/kanban.db` | Caminho do arquivo SQLite |
| `COOKIE_SEGURO` | (vazio) | `1` adiciona `Secure` ao cookie. Ligue quando o acesso for por HTTPS |
| `TRUST_PROXY` | (vazio) | `1` faz o servidor ler o IP real do primeiro item de `X-Forwarded-For`. Ligue apenas quando houver um proxy reverso em `127.0.0.1` |
| `SESSAO_DIAS` | `14` | Validade da sessão |
| `URL_PUBLICA` | (vazio) | Endereço público do app, sem barra no fim (ex.: `https://advs.ia.br/kanban`). Liga a conexão do Claude (OAuth e MCP em `/mcp`); vazio deixa essas rotas desligadas |

## Publicar numa VM (Linux)

Roteiro testado com Ubuntu/Debian. Ajuste usuário e caminhos.

1. Instale o Node.js LTS. O `node:sqlite` exige **22.13 ou mais novo**; o exemplo abaixo usa o tarball oficial com conferência de checksum:

```bash
cd /usr/local/src
curl -fsSLO https://nodejs.org/dist/v24.14.0/node-v24.14.0-linux-x64.tar.xz
curl -fsSLO https://nodejs.org/dist/v24.14.0/SHASUMS256.txt
grep " node-v24.14.0-linux-x64.tar.xz$" SHASUMS256.txt | sha256sum -c -
sudo tar -xJf node-v24.14.0-linux-x64.tar.xz -C /usr/local --strip-components=1 --no-same-owner
node -v
```

2. Crie o usuário de sistema, copie o projeto para `/opt/olimpio-kanban` e crie o primeiro administrador:

```bash
sudo useradd --system --create-home --home-dir /opt/olimpio-kanban --shell /usr/sbin/nologin kanban
sudo -u kanban git -c core.autocrlf=false clone -b deploy/advs-kvm4 https://github.com/enricoferraz/olimpio-kanban.git /opt/olimpio-kanban
sudo -u kanban node /opt/olimpio-kanban/server.js criar-admin
```

3. Variáveis de ambiente em `/etc/olimpio-kanban/kanban.env` (modelo em `deploy/kanban.env.example`, sem segredo dentro). O banco fica em `/var/lib/olimpio-kanban/kanban.db`, criado pelo `StateDirectory` do serviço:

```bash
sudo install -d -m 0755 /etc/olimpio-kanban
sudo install -m 0600 -o root -g root /opt/olimpio-kanban/deploy/kanban.env.example /etc/olimpio-kanban/kanban.env
```

4. Serviço systemd (modelo em `deploy/olimpio-kanban.service`, já endurecido com `ProtectSystem=strict`, `CapabilityBoundingSet=` e `StateDirectory`):

```bash
sudo install -m 0644 /opt/olimpio-kanban/deploy/olimpio-kanban.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now olimpio-kanban
```

5. HTTPS com proxy reverso. O mais simples é o [Caddy](https://caddyserver.com/), que emite o certificado sozinho. Modelo em `deploy/Caddyfile`: HSTS, log próprio, sem `Server`, HTTPS na **8443** (fora da porta padrão) e a 80 usada só para o desafio ACME e o redirecionamento. Com HTTPS ativo, mantenha `COOKIE_SEGURO=1` e, atrás do proxy, `TRUST_PROXY=1`.

6. Firewall: libere 80 (ACME), 8443 (HTTPS) e SSH em porta alta. A porta da aplicação fica presa ao `127.0.0.1`; o modelo usa `47821`, fora das portas padrão. A 443 não é usada.

7. Backup diário: `deploy/kanban-backup.sh` grava em `/var/lib/olimpio-kanban/backups` e retém 14 dias. Agende em `/etc/cron.d` rodando como `kanban`.


### Backup

Cópia consistente com o servidor ligado:

```bash
node server.js backup /caminho/backup-$(date +%F).db
```

Para restaurar, pare o serviço, substitua `dados/kanban.db` pelo arquivo de backup e inicie de novo. Um `cron` diário com esse comando, mais uma cópia para fora da VM, cobre o básico.

### Atualizar

```bash
cd /opt/olimpio-kanban && sudo -u kanban git pull && sudo systemctl restart olimpio-kanban
```

## Estrutura

```
server.js            servidor HTTP, API REST, sessão, validação, OAuth e MCP, linha de comando
mcp-ferramentas.js   ferramentas que o Claude usa via MCP (só chamam as rotas da API)
schema.sql           tabelas do SQLite (rodado a cada início, só cria o que falta)
public/
  index.html         página única
  css/estilos.css    todo o CSS, com paleta --tk-* para os temas escuro e claro
  js/config.js       estado global e utilitários (escHTML, datas, toast, diálogos)
  js/api.js          chamadas à API e atualização do estado local
  js/ui.js           ícones, cabeçalho, barra de filtros, regras de card e subtarefa
  js/kanban.js       quadro, arrastar e soltar, colunas, menu do card, arquivados, lista
  js/tarefas.js      subtarefas (coluna direita do card)
  js/modal.js        modal do card e comentários
  js/paginas.js      projetos e sprints, etiquetas, usuários, meu perfil
  js/app.js          login, carga inicial e rotas por hash
deploy/              modelos de systemd e Caddy
```

## API

Todas as rotas ficam em `/api`, recebem e devolvem JSON e exigem sessão (exceto `login`). Toda chamada que altera dados precisa do cabeçalho `X-Requested-With: kanban` (proteção contra CSRF).

| Método e rota | O que faz |
|---------------|-----------|
| `POST /api/login` · `POST /api/logout` · `GET /api/sessao` | Sessão |
| `PUT /api/meu-perfil` · `POST /api/minha-senha` | Dados e senha do próprio usuário |
| `GET /api/dados` | Carga inicial (usuários, colunas, etiquetas, projetos, sprints, cards, subtarefas, comentários) |
| `PUT /api/config/colunas` · `PUT /api/config/etiquetas` | Configurações globais |
| `PUT/DELETE /api/projetos/:id` · `PUT/DELETE /api/sprints/:id` | Projetos e sprints |
| `PUT/DELETE /api/cards/:id` · `POST /api/cards/lote` | Cards (o lote é usado ao reordenar) |
| `PUT/DELETE /api/tarefas/:id` | Subtarefas |
| `POST /api/comentarios` · `PUT/DELETE /api/comentarios/:id` | Comentários |
| `POST /api/usuarios` · `PUT /api/usuarios/:id` | Usuários (só administrador) |
| `GET/POST /api/oauth/pedidos/:id` | Consentimento do Claude: ver o pedido e permitir ou recusar (tela `#/autorizar/ID`) |
| `GET /api/conexoes` · `DELETE /api/conexoes/:id` | Conexões do Claude da própria pessoa: listar e desconectar |
| `POST /api/convites` · `GET/POST /api/convites/:token` | Convite: link de uso único (7 dias) em que a pessoa cria a conta e escolhe a senha. `POST /api/convites` aceita `nome`, `email` e `sigla` opcionais; `GET` devolve também `livres: {nome, email, sigla}`; `POST` aceita `{nome, email, sigla, senha}` e usa o valor do convite quando ele existe (criar é só administrador; abrir e aceitar é público). Campo livre é guardado como texto vazio, sem mudança no `schema.sql` |

## Conectar ao Claude (MCP)

Com `URL_PUBLICA` definida, o app vira um servidor MCP remoto em `URL_PUBLICA/mcp`, protegido por OAuth 2.1. Cada pessoa conecta o próprio Claude e tudo o que ele faz fica no nome dela (autor de comentário, `criado_por` do card), com as mesmas regras da tela.

Para o usuário: menu da conta → **Conectar ao Claude**. A página mostra o endereço do conector, o passo a passo e as conexões ativas (com **Desconectar**).

- **claude.ai** (site, aplicativo do computador e do celular): Configurações → Conectores → Adicionar conector personalizado → colar `URL_PUBLICA/mcp` → Conectar → entrar no kanban → Permitir.
- **Claude Code**: `claude mcp add --transport http kanban URL_PUBLICA/mcp` e depois `/mcp` para autenticar.

O que o Claude pode fazer (`mcp-ferramentas.js`): ver o quadro, buscar e ler cards; criar, editar, mover, arquivar e excluir cards; criar, editar e excluir subtarefas e comentários; criar e editar projetos, sprints, etiquetas e colunas. Usuários, convites e senhas ficam fora. Exclusões são marcadas como destrutivas, então o Claude pede confirmação antes. Projetos, sprints, etiquetas e colunas não são excluídos por ele.

Como funciona:

| Rota (fora de `/api`) | O que faz |
|-----------------------|-----------|
| `GET /.well-known/oauth-protected-resource` | Metadata do recurso (RFC 9728): `resource` = `URL_PUBLICA/mcp` |
| `GET /.well-known/oauth-authorization-server` · `GET /.well-known/openid-configuration` | Metadata do servidor de autorização (RFC 8414), `issuer` = `URL_PUBLICA` |
| `POST /oauth/register` | Registro dinâmico (RFC 7591). Só aceita o retorno `https://claude.ai/api/mcp/auth_callback` e loopback (`http://localhost` ou `http://127.0.0.1`, porta livre); 20 por hora por IP |
| `GET /oauth/authorize` | Valida o pedido (PKCE S256 obrigatório) e manda a pessoa para `#/autorizar/ID` |
| `POST /oauth/token` | `authorization_code` (código de 5 minutos e uso único) e `refresh_token` (rotação a cada uso). Acesso vale 1 hora; refresh, 30 dias |
| `POST /mcp` | MCP Streamable HTTP sem estado (JSON-RPC, resposta em JSON). Só aceita `Authorization: Bearer`; sem token responde `401` com `WWW-Authenticate: Bearer resource_metadata=...` |

No banco ficam só hashes: `oauth_clientes`, `conexoes` (uma por autorização; desconectar apaga a linha e os tokens caem junto), `oauth_codigos` e `oauth_tokens`. Desativar um usuário ou o administrador redefinir a senha dele também derruba as conexões.

**Publicação em subcaminho** (ex.: `https://advs.ia.br/kanban/` com `handle_path /kanban/*` no Caddy): a metadata do servidor de autorização, pela RFC 8414, é procurada na raiz do domínio. Acrescente ao site do Caddy, antes do `handle` final:

```caddyfile
handle /.well-known/oauth-authorization-server/kanban {
	rewrite * /.well-known/oauth-authorization-server
	reverse_proxy 127.0.0.1:47821
}
handle /.well-known/oauth-protected-resource/kanban/mcp {
	rewrite * /.well-known/oauth-protected-resource
	reverse_proxy 127.0.0.1:47821
}
```

## Origem

Extraído e adaptado do módulo de kanban de um sistema interno de controle de demandas. O código foi reescrito para ser independente: sem marca, sem dados nem integrações do sistema original.
