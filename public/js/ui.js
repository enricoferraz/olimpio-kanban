// ── ICONES (SVG inline, cor herdada do texto) ──
const _IC={
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>',
  users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  plus:'<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  tag:'<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  kanban:'<rect x="3" y="3" width="7" height="18" rx="1"/><rect x="14" y="3" width="7" height="11" rx="1"/>',
  list:'<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  edit:'<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash:'<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>',
  close:'<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  comment:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  check:'<polyline points="20 6 9 17 4 12"/>',
  palette:'<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.6 1.6 0 0 1 1.7-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/>',
  desc:'<path d="M4 6h16M4 12h16M4 18h10"/>',
  archive:'<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  link:'<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  move:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  open:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18"/>',
  restore:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  hourglass:'<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9"/>',
  chevdown:'<polyline points="6 9 12 15 18 9"/>',
  sprint:'<path d="M3 12a9 9 0 1 0 9-9"/><polyline points="12 3 12 8 16 8"/><path d="M3 4v5h5"/>',
  search:'<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
function ic(nome){const p=_IC[nome];return p?'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>':"";}
function logoSVG(cls){
  return '<svg class="'+(cls||"logo")+'" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lgG" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2b76e5"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>'
    +'<rect x="1" y="1" width="30" height="30" rx="8" fill="url(#lgG)"/><rect x="7" y="8" width="5" height="16" rx="1.5" fill="#fff"/><rect x="13.5" y="8" width="5" height="11" rx="1.5" fill="#fff" opacity=".85"/><rect x="20" y="8" width="5" height="7" rx="1.5" fill="#fff" opacity=".7"/></svg>';
}

// ── REGRAS DE CARD E SUBTAREFA ──
function colConcluidaId(){const c=COLS.find(x=>x.concluida);return c?c.id:(colunasOrdenadas().slice(-1)[0]||{}).id;}
function colAndamentoId(){
  const c=COLS.find(x=>x.id==="andamento"||/andamento/i.test(x.label||""));if(c)return c.id;
  const f=colunasOrdenadas().filter(x=>!x.concluida)[0];return f?f.id:COLS[0]&&COLS[0].id;
}
function cardConcluido(card){const col=colunaPorId(card.status);return !!(col&&col.concluida);}
function cardVencido(card){return !!(card.data_fim&&card.data_fim<hojeStr()&&!cardConcluido(card));}
function tarefasDe(card){return (tarefasPorCard[card.id]||[]).slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)||String(a.criado_em).localeCompare(String(b.criado_em)));}
function comentariosDe(card){return comentariosPorCard[card.id]||[];}
function statusTarefa(id){return STATUS_TAREFA.find(s=>s.id===id)||STATUS_TAREFA[0];}
function tarefaFeita(t){return t.status==="concluida";}
function tarefaEncerrada(t){return statusTarefa(t.status).fim;}
// Progresso ignora as canceladas
function progressoTarefas(lista){const v=lista.filter(t=>t.status!=="cancelada");return {feitas:v.filter(tarefaFeita).length,total:v.length};}

// Filtros da barra de ferramentas (arquivados nunca entram no quadro)
function getFiltered(){
  const q=filtros.busca.trim().toLowerCase();
  return cards.filter(c=>{
    if(c.arquivado)return false;
    if(filtros.projeto&&c.projeto_id!==filtros.projeto)return false;
    if(filtros.sprint&&c.sprint_id!==filtros.sprint)return false;
    if(filtros.etiqueta&&!(c.etiquetas||[]).includes(filtros.etiqueta))return false;
    if(filtros.resp&&!(c.responsaveis||[]).includes(filtros.resp))return false;
    if(filtros.status&&c.status!==filtros.status)return false;
    if(q&&!((c.titulo||"").toLowerCase().includes(q)||(c.descricao||"").toLowerCase().includes(q)))return false;
    return true;
  }).sort(porOrdem);
}
function etiquetaChipHTML(id,cls){const e=etiquetaPorId(id);if(!e)return "";return '<span class="'+(cls||"chip")+'" style="background:'+e.cor+';">'+escHTML(e.nome)+'</span>';}
// Texto "Projeto / Sprint" do card
function projetoSprintTxt(card){
  const p=projetoPorId(card.projeto_id),s=sprintPorId(card.sprint_id);
  return [p?p.nome:"",s?s.nome:""].filter(Boolean).join(" / ");
}

// ── CABECALHO ──
let _pilulaPos=null;
function _pilulaAjustar(animar){
  const p=document.getElementById("hd-pilula"),a=document.querySelector(".hd-aba.on");
  if(!p)return;
  if(!a){p.style.opacity="0";return;}
  if(!animar)p.style.transition="none";
  p.style.opacity="1";p.style.left=a.offsetLeft+"px";p.style.width=a.offsetWidth+"px";
  _pilulaPos={left:a.offsetLeft,width:a.offsetWidth};
  if(!animar){void p.offsetWidth;p.style.transition="";}
}
window.addEventListener("resize",()=>_pilulaAjustar(false));
function headerHTML(aba){
  rotaMarcar(aba);
  const item=(on,rota_,icone,txt)=>'<a class="hd-aba'+(on?' on':'')+'" href="#/'+rota_+'">'+ic(icone)+'<span>'+txt+'</span></a>';
  let abas=item(aba==="quadro"||aba==="lista",viewMode==="lista"?"lista":"quadro","kanban","Quadro")
    +item(aba==="projetos","projetos","folder","Projetos e sprints")
    +item(aba==="etiquetas","etiquetas","tag","Etiquetas");
  if(eu&&eu.admin)abas+=item(aba==="usuarios","usuarios","users","Usuários");
  const pil=_pilulaPos?' style="left:'+_pilulaPos.left+'px;width:'+_pilulaPos.width+'px;"':' style="opacity:0;"';
  const tema='<button class="hd-btn hd-tema" onclick="alternarTema()" title="Alternar tema claro/escuro" aria-label="Alternar tema">'
    +'<svg class="hd-lua" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'
    +'<svg class="hd-sol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg></button>';
  const av='<div class="hd-rel" id="hd-user-wrap"><button class="hd-av" id="hd-av" onclick="toggleUserMenu()" title="Conta" style="background:'+corAvatar(eu&&eu.id)+';">'+escHTML(eu?eu.sigla:"?")+'</button></div>';
  setTimeout(()=>_pilulaAjustar(!!_pilulaPos),0);
  return '<header class="hd"><a class="hd-marca" href="#/quadro" title="Início">'+logoSVG()+'<b>Olimpio Kanban</b></a><span class="hd-sep"></span>'
    +'<nav class="hd-abas"><span class="hd-pilula" id="hd-pilula"'+pil+'></span>'+abas+'</nav>'
    +'<div class="hd-dir">'+tema+av+'</div></header>';
}
function temaAtual(){return document.documentElement.getAttribute("data-tema")==="claro"?"claro":"escuro";}
function alternarTema(){
  const novo=temaAtual()==="claro"?"escuro":"claro";
  document.documentElement.classList.add("tema-trocando");
  if(novo==="claro")document.documentElement.setAttribute("data-tema","claro");else document.documentElement.removeAttribute("data-tema");
  try{localStorage.setItem("ok_tema",novo);}catch(_){}
  setTimeout(()=>document.documentElement.classList.remove("tema-trocando"),450);
}
function fecharMenusTopo(){const m=document.getElementById("hd-user-menu");if(m)m.remove();const b=document.getElementById("hd-av");if(b)b.classList.remove("on");}
document.addEventListener("keydown",e=>{if(e.key==="Escape")fecharMenusTopo();});
function toggleUserMenu(){
  const wrap=document.getElementById("hd-user-wrap");if(!wrap)return;
  if(document.getElementById("hd-user-menu")){fecharMenusTopo();return;}
  const m=document.createElement("div");m.id="hd-user-menu";m.className="menu";
  m.innerHTML='<div class="menu-h">'+avatarHTML(eu.id,"hd-av hd-av-g")+'<div><b>'+escHTML(eu.nome)+'</b><small>'+escHTML(eu.email)+'</small>'+(eu.admin?'<span class="menu-perfil">Administrador</span>':'')+'</div></div>'
    +'<button class="menu-item" onclick="fecharMenusTopo();abrirMeuPerfil()">'+ic("edit")+'<span>Meu perfil e senha</span></button>'
    +'<button class="menu-item" onclick="fecharMenusTopo();location.hash=\'#/claude\'">'+ic("link")+'<span>Conectar ao Claude</span></button>'
    +'<div class="menu-sep"></div>'
    +'<button class="menu-item menu-sair" onclick="fecharMenusTopo();sair()">'+ic("logout")+'<span>Sair</span></button>';
  wrap.appendChild(m);document.getElementById("hd-av").classList.add("on");
  setTimeout(()=>{document.addEventListener("click",function h(e){if(!document.body.contains(m)){document.removeEventListener("click",h,true);return;}if(!wrap.contains(e.target)){fecharMenusTopo();document.removeEventListener("click",h,true);}},true);},10);
}

// ── BARRA DE FERRAMENTAS (filtros do quadro e da lista) ──
function _opcoes(lista,sel,vazio){return '<option value="">'+escHTML(vazio)+'</option>'+lista.map(o=>'<option value="'+escHTML(o.v)+'"'+(o.v===sel?' selected':'')+'>'+escHTML(o.t)+'</option>').join("");}
function toolbarHTML(){
  const filtrados=getFiltered();
  const est=filtrados.reduce((s,c)=>s+(parseFloat(c.estimativa)||0),0);
  const pO=projetos.filter(p=>!p.arquivado||p.id===filtros.projeto).map(p=>({v:p.id,t:p.nome}));
  const sO=(filtros.projeto?sprintsDoProjeto(filtros.projeto):sprints).map(s=>({v:s.id,t:(filtros.projeto?"":(projetoPorId(s.projeto_id)||{}).nome+" / ")+s.nome+(s.status==="ativa"?" (ativa)":"")}));
  const stO=colunasOrdenadas().map(c=>({v:c.id,t:c.label}));
  const eO=ETQS.map(e=>({v:e.id,t:e.nome}));
  const rO=usuarios.filter(u=>u.ativo||u.id===filtros.resp).map(u=>({v:u.id,t:u.id===eu.id?"Eu ("+u.sigla+")":u.sigla+" - "+u.nome}));
  const temFiltro=Object.keys(filtros).some(k=>filtros[k]);
  const grupo=viewMode==="kanban"?'<div class="tb-grupo"><button class="tb-vbtn'+(agruparPor==="status"?" on":"")+'" onclick="agruparPor=\'status\';renderKanban()">Status</button><button class="tb-vbtn'+(agruparPor==="prazo"?" on":"")+'" onclick="agruparPor=\'prazo\';renderKanban()">Prazo</button></div>':"";
  return '<div class="toolbar">'
    +'<div class="tb-esq"><label class="tb-busca">'+ic("search")+'<input id="tb-busca" placeholder="Buscar cards..." value="'+escHTML(filtros.busca)+'" oninput="filtros.busca=this.value;_buscaAdiar()"/></label>'
    +'<span class="tb-info" title="Cards visíveis e soma das estimativas">'+filtrados.length+' cards'+(est?' · '+est.toFixed(1)+'h':'')+'</span></div>'
    +'<div class="tb-dir">'
    +'<select onchange="filtros.projeto=this.value;filtros.sprint=\'\';renderView()" title="Projeto">'+_opcoes(pO,filtros.projeto,"Projeto")+'</select>'
    +'<select onchange="filtros.sprint=this.value;renderView()" title="Sprint">'+_opcoes(sO,filtros.sprint,"Sprint")+'</select>'
    +'<select onchange="filtros.status=this.value;renderView()" title="Status">'+_opcoes(stO,filtros.status,"Status")+'</select>'
    +'<select onchange="filtros.etiqueta=this.value;renderView()" title="Etiqueta">'+_opcoes(eO,filtros.etiqueta,"Etiqueta")+'</select>'
    +'<select onchange="filtros.resp=this.value;renderView()" title="Responsável">'+_opcoes(rO,filtros.resp,"Responsável")+'</select>'
    +(temFiltro?'<button class="tb-limpar" onclick="limparFiltros()">Limpar</button>':'')
    +grupo
    +'<div class="tb-grupo"><button class="tb-vbtn'+(viewMode==="kanban"?" on":"")+'" title="Quadro" aria-label="Quadro" onclick="location.hash=\'#/quadro\'">'+ic("kanban")+'</button><button class="tb-vbtn'+(viewMode==="lista"?" on":"")+'" title="Lista" aria-label="Lista" onclick="location.hash=\'#/lista\'">'+ic("list")+'</button></div>'
    +'<button class="btn btn-primario btn-sm" onclick="novoCard()">'+ic("plus")+' Novo card</button>'
    +'</div></div>';
}
function limparFiltros(){Object.keys(filtros).forEach(k=>filtros[k]="");renderView();}
// Busca: redesenha depois de uma pausa na digitacao e devolve o foco ao campo
let _buscaTimer=null;
function _buscaAdiar(){
  clearTimeout(_buscaTimer);
  _buscaTimer=setTimeout(()=>{
    const el=document.getElementById("tb-busca");const pos=el?el.selectionStart:0;
    renderView();
    const n=document.getElementById("tb-busca");if(n){n.focus();n.setSelectionRange(pos,pos);}
  },250);
}
