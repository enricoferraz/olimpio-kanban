// ── ACESSO AO SERVIDOR ──
// Todas as chamadas passam por api(). O cookie de sessao vai sozinho (HttpOnly);
// o cabecalho X-Requested-With e exigido pelo servidor em toda alteracao (protecao contra CSRF).

// O app pode rodar na raiz ou dentro de um caminho (ex.: https://advs.ia.br/kanban/).
// A base sai da pasta do index, entao serve os dois casos sem configuracao.
const BASE_APP=(()=>{const p=location.pathname||"/";return p.endsWith("/")?p:p.slice(0,p.lastIndexOf("/")+1);})();

async function api(metodo,caminho,corpo){
  const opcoes={method:metodo,credentials:"same-origin",headers:{"X-Requested-With":"kanban"}};
  if(corpo!==undefined){opcoes.headers["Content-Type"]="application/json";opcoes.body=JSON.stringify(corpo);}
  let r;
  try{r=await fetch(BASE_APP+"api"+caminho,opcoes);}
  catch(e){throw new Error("Sem conexão com o servidor");}
  const dados=await r.json().catch(()=>({}));
  if(r.status===401&&caminho!=="/login"&&caminho!=="/sessao"){sessaoExpirada();throw new Error("Sessão expirada");}
  if(!r.ok)throw new Error(dados.erro||("Erro "+r.status));
  return dados;
}

// Sessao
const apiLogin=(email,senha)=>api("POST","/login",{email,senha});
const apiLogout=()=>api("POST","/logout",{});
const apiSessao=()=>api("GET","/sessao");
const apiDados=()=>api("GET","/dados");
const apiMeuPerfil=(nome,sigla)=>api("PUT","/meu-perfil",{nome,sigla});
const apiMinhaSenha=(atual,nova)=>api("POST","/minha-senha",{atual,nova});

// Configuracoes globais
const apiSalvarColunas=()=>api("PUT","/config/colunas",{valor:COLS});
const apiSalvarEtiquetas=()=>api("PUT","/config/etiquetas",{valor:ETQS});

// Cards: o servidor devolve o card gravado; atualizamos a copia local com ele
function _trocarCard(salvo){const i=cards.findIndex(c=>c.id===salvo.id);if(i>=0)cards[i]=Object.assign(cards[i],salvo);else cards.push(salvo);return salvo;}
async function apiSalvarCard(card){return _trocarCard(await api("PUT","/cards/"+encodeURIComponent(card.id),card));}
async function apiSalvarCards(lista){if(!lista.length)return [];const r=await api("POST","/cards/lote",{cards:lista});r.cards.forEach(_trocarCard);return r.cards;}
async function apiExcluirCard(id){
  await api("DELETE","/cards/"+encodeURIComponent(id));
  cards=cards.filter(c=>c.id!==id);delete tarefasPorCard[id];delete comentariosPorCard[id];
}

// Subtarefas
async function apiSalvarTarefa(t){
  const salva=await api("PUT","/tarefas/"+encodeURIComponent(t.id),t);
  const lista=tarefasPorCard[salva.card_id]||(tarefasPorCard[salva.card_id]=[]);
  const i=lista.findIndex(x=>x.id===salva.id);if(i>=0)lista[i]=salva;else lista.push(salva);
  return salva;
}
async function apiExcluirTarefa(t){
  await api("DELETE","/tarefas/"+encodeURIComponent(t.id));
  tarefasPorCard[t.card_id]=(tarefasPorCard[t.card_id]||[]).filter(x=>x.id!==t.id);
}

// Comentarios
async function apiComentar(cardId,texto){
  const c=await api("POST","/comentarios",{card_id:cardId,texto});
  (comentariosPorCard[cardId]||(comentariosPorCard[cardId]=[])).push(c);return c;
}
async function apiEditarComentario(c,texto){const r=await api("PUT","/comentarios/"+encodeURIComponent(c.id),{texto});Object.assign(c,r);return c;}
async function apiExcluirComentario(c){
  await api("DELETE","/comentarios/"+encodeURIComponent(c.id));
  comentariosPorCard[c.card_id]=(comentariosPorCard[c.card_id]||[]).filter(x=>x.id!==c.id);
}

// Projetos e sprints
async function apiSalvarProjeto(p){
  const s=await api("PUT","/projetos/"+encodeURIComponent(p.id),p);
  const i=projetos.findIndex(x=>x.id===s.id);if(i>=0)projetos[i]=s;else projetos.push(s);return s;
}
async function apiExcluirProjeto(id){
  await api("DELETE","/projetos/"+encodeURIComponent(id));
  const ids=sprints.filter(s=>s.projeto_id===id).map(s=>s.id);
  projetos=projetos.filter(p=>p.id!==id);sprints=sprints.filter(s=>s.projeto_id!==id);
  cards.forEach(c=>{if(c.projeto_id===id)c.projeto_id=null;if(ids.includes(c.sprint_id))c.sprint_id=null;});
}
async function apiSalvarSprint(s){
  const r=await api("PUT","/sprints/"+encodeURIComponent(s.id),s);
  const i=sprints.findIndex(x=>x.id===r.id);if(i>=0)sprints[i]=r;else sprints.push(r);return r;
}
async function apiExcluirSprint(id){
  await api("DELETE","/sprints/"+encodeURIComponent(id));
  sprints=sprints.filter(s=>s.id!==id);cards.forEach(c=>{if(c.sprint_id===id)c.sprint_id=null;});
}

// Usuarios (somente administrador)
async function apiCriarUsuario(u){const r=await api("POST","/usuarios",u);usuarios.push(r);return r;}
async function apiSalvarUsuario(u){const r=await api("PUT","/usuarios/"+encodeURIComponent(u.id),u);const i=usuarios.findIndex(x=>x.id===r.id);if(i>=0)usuarios[i]=r;return r;}
// Convites: link de uso unico em que a pessoa escolhe a propria senha
const apiCriarConvite=(u)=>api("POST","/convites",u);
const apiConviteInfo=(token)=>api("GET","/convites/"+encodeURIComponent(token));
const apiAceitarConvite=(token,dados)=>api("POST","/convites/"+encodeURIComponent(token),dados);

// Conexao do Claude (OAuth): consentimento e conexoes da propria pessoa
const apiPedidoOAuth=(id)=>api("GET","/oauth/pedidos/"+encodeURIComponent(id));
const apiResponderPedido=(id,aprovar)=>api("POST","/oauth/pedidos/"+encodeURIComponent(id),{aprovar});
const apiConexoes=()=>api("GET","/conexoes");
const apiRevogarConexao=(id)=>api("DELETE","/conexoes/"+encodeURIComponent(id));
