// ── LOGIN, CARGA INICIAL E ROTAS ──

// ── ROTAS POR HASH ──
// #/quadro  #/lista  #/projetos  #/etiquetas  #/usuarios  #/card/ID  #/claude  #/autorizar/ID
// O card aberto usa replaceState (nao suja o historico); as abas usam links normais (#/...).
let _abaAtual="quadro";
function rotaMarcar(aba){_abaAtual=aba;}
function rotaCard(id){history.replaceState(null,"","#/card/"+encodeURIComponent(id));}
function rotaFecharCard(){history.replaceState(null,"","#/"+_abaAtual);}
function rotaIr(){
  if(_tokenConvite()){renderConvite();return;}
  if(!eu)return;
  const partes=(location.hash||"").replace(/^#\/?/,"").split("/");
  const rota=partes[0]||"quadro";
  if(rota==="card"&&partes[1]){
    const id=decodeURIComponent(partes[1]);
    if(!document.querySelector("#app.modo-quadro,#app.modo-pagina"))renderView();
    abrirCard(id);
    return;
  }
  if(modalCardId){modalCardId=null;document.getElementById("modal").innerHTML="";}
  if(rota==="lista"){viewMode="lista";renderLista();}
  else if(rota==="projetos")renderProjetos();
  else if(rota==="etiquetas")renderEtiquetas();
  else if(rota==="usuarios")renderUsuarios();
  else if(rota==="autorizar"&&partes[1])renderAutorizar(decodeURIComponent(partes[1]));
  else if(rota==="claude")renderClaude();
  else{viewMode="kanban";renderKanban();}
}
window.addEventListener("hashchange",rotaIr);

// ── LOGIN ──
function renderLogin(msg){
  eu=null;
  document.getElementById("modal").innerHTML="";document.getElementById("dialogo").innerHTML="";
  let lembrado="";try{lembrado=localStorage.getItem("ok_email")||"";}catch(_){}
  const app=document.getElementById("app");app.className="modo-login";
  app.innerHTML='<div class="lg"><form class="lg-cartao" id="lg-form" onsubmit="return false" novalidate>'
    +'<div class="lg-marca">'+logoSVG("lg-logo")+'<b>Olimpio Kanban</b><small>Rotinas de desenvolvimento</small></div>'
    +(msg?'<div class="lg-msg">'+escHTML(msg)+'</div>':'')
    +'<div class="lg-msg erro" id="lg-erro" hidden></div>'
    +'<div class="lg-campo"><label for="lg-email">E-mail</label><input id="lg-email" type="email" autocomplete="username" value="'+escHTML(lembrado)+'" required/></div>'
    +'<div class="lg-campo"><label for="lg-senha">Senha</label><div class="lg-cx"><input id="lg-senha" type="password" autocomplete="current-password" required/>'
    +'<button type="button" class="lg-olho" id="lg-olho" title="Mostrar senha" aria-label="Mostrar senha" onclick="alternarOlho()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button></div>'
    +'<div class="lg-caps" id="lg-caps">Caps Lock ligado</div></div>'
    +'<label class="lg-lembrar"><input type="checkbox" id="lg-lembrar"'+(lembrado?' checked':'')+'/> Lembrar meu e-mail</label>'
    +'<button type="submit" class="lg-entrar" id="lg-entrar">Entrar</button>'
    +'<p class="lg-rodape">Esqueceu a senha? Peça a um administrador para redefinir.</p>'
    +'</form></div>';
  const senha=document.getElementById("lg-senha");
  senha.addEventListener("keyup",e=>{document.getElementById("lg-caps").classList.toggle("on",!!(e.getModifierState&&e.getModifierState("CapsLock")));});
  document.getElementById("lg-form").addEventListener("submit",e=>{e.preventDefault();entrar();});
  (lembrado?senha:document.getElementById("lg-email")).focus();
}
function alternarOlho(){const s=document.getElementById("lg-senha");const ver=s.type==="password";s.type=ver?"text":"password";document.getElementById("lg-olho").title=ver?"Esconder senha":"Mostrar senha";s.focus();}
async function entrar(){
  const email=document.getElementById("lg-email").value.trim(),senha=document.getElementById("lg-senha").value;
  const erro=document.getElementById("lg-erro"),btn=document.getElementById("lg-entrar");
  const falhar=m=>{erro.textContent=m;erro.hidden=false;const f=document.getElementById("lg-form");f.classList.remove("sacode");void f.offsetWidth;f.classList.add("sacode");btn.classList.remove("carregando");};
  if(!email||!senha){falhar("Informe e-mail e senha.");return false;}
  btn.classList.add("carregando");
  try{
    const r=await apiLogin(email,senha);
    try{if(document.getElementById("lg-lembrar").checked)localStorage.setItem("ok_email",email);else localStorage.removeItem("ok_email");}catch(_){}
    eu=r.usuario;
    await carregar();
  }catch(e){falhar(e.message);}
  return false;
}
async function sair(){try{await apiLogout();}catch(_){}renderLogin("Você saiu.");}
function sessaoExpirada(){if(eu)renderLogin("Sua sessão expirou. Entre de novo.");}

// ── CARGA INICIAL ──
async function carregar(){
  const app=document.getElementById("app");app.className="modo-login";
  app.innerHTML='<div class="carregando"><div class="carregando-logo">'+logoSVG("lg-logo")+'</div><span>Carregando...</span></div>';
  try{
    const d=await apiDados();
    usuarios=d.usuarios;COLS=d.colunas;ETQS=d.etiquetas;projetos=d.projetos;sprints=d.sprints;cards=d.cards;
    tarefasPorCard={};d.tarefas.forEach(t=>{(tarefasPorCard[t.card_id]||(tarefasPorCard[t.card_id]=[])).push(t);});
    comentariosPorCard={};d.comentarios.forEach(c=>{(comentariosPorCard[c.card_id]||(comentariosPorCard[c.card_id]=[])).push(c);});
    const meu=usuarioPorId(eu.id);if(meu)eu=Object.assign({},meu);
    rotaIr();
  }catch(e){
    if(eu)app.innerHTML='<div class="carregando"><span>Não foi possível carregar os dados: '+escHTML(e.message)+'</span><button class="btn" onclick="carregar()">Tentar de novo</button></div>';
  }
}
// ── CONVITE (pagina publica, funciona sem sessao) ──
function _tokenConvite(){
  const m=(location.hash||"").match(/^#\/?convite\/([^/?#]+)/);
  return m?decodeURIComponent(m[1]):"";
}
function _cartaoConvite(corpo){
  const app=document.getElementById("app");app.className="modo-login";
  document.getElementById("modal").innerHTML="";document.getElementById("dialogo").innerHTML="";
  app.innerHTML='<div class="lg"><div class="lg-cartao"><div class="lg-marca">'+logoSVG("lg-logo")+'<b>Olimpio Kanban</b><small>Convite</small></div>'+corpo+'</div></div>';
}
function irParaLogin(msg){history.replaceState(null,"","#/");renderLogin(typeof msg==="string"?msg:undefined);}
// Campo travado pelo convite vira texto fixo; campo livre vira input
function _campoConvite(id,rotulo,c,tipo,max,auto){
  if(!c.livres[id])return '<div class="lg-campo"><label>'+escHTML(rotulo)+'</label><div>'+escHTML(c[id])+'</div></div>';
  return '<div class="lg-campo"><label for="cv-'+id+'">'+escHTML(rotulo)+'</label><input id="cv-'+id+'" type="'+tipo+'" maxlength="'+max+'" autocomplete="'+auto+'" required/></div>';
}
function renderConvite(){
  const token=_tokenConvite();
  _cartaoConvite('<div class="lg-msg">Carregando convite...</div>');
  const app=document.getElementById("app");
  apiConviteInfo(token).then(c=>{
    app.innerHTML='<div class="lg"><form class="lg-cartao" id="cv-form" onsubmit="return false" novalidate>'
      +'<div class="lg-marca">'+logoSVG("lg-logo")+'<b>Olimpio Kanban</b><small>Convite</small></div>'
      +'<div class="lg-msg">Crie a sua conta. '+(c.livres.nome||c.livres.email||c.livres.sigla?'Preencha os dados abaixo e escolha':'Escolha')+' a senha que você vai usar.</div>'
      +'<div class="lg-msg erro" id="cv-erro" hidden></div>'
      +_campoConvite("nome","Nome",c,"text",120,"name")
      +_campoConvite("email","E-mail (será o seu login)",c,"email",200,"username")
      +_campoConvite("sigla","Sigla (até 4 letras)",c,"text",4,"off")
      +'<div class="lg-campo"><label for="cv-senha">Senha (mínimo 8 caracteres)</label><input id="cv-senha" type="password" autocomplete="new-password" required/></div>'
      +'<div class="lg-campo"><label for="cv-conf">Confirme a senha</label><input id="cv-conf" type="password" autocomplete="new-password" required/></div>'
      +'<button type="submit" class="lg-entrar" id="cv-ok">Criar minha conta</button>'
      +'</form></div>';
    document.getElementById("cv-form").addEventListener("submit",async e=>{
      e.preventDefault();
      const senha=document.getElementById("cv-senha").value,conf=document.getElementById("cv-conf").value;
      const erro=document.getElementById("cv-erro"),btn=document.getElementById("cv-ok");
      const falhar=m=>{erro.textContent=m;erro.hidden=false;btn.disabled=false;btn.classList.remove("carregando");};
      const dados={senha};
      for(const k of ["nome","email","sigla"]){
        if(!c.livres[k])continue;
        dados[k]=document.getElementById("cv-"+k).value.trim();
      }
      if(c.livres.nome&&!dados.nome)return falhar("Informe o seu nome.");
      if(c.livres.email){
        if(!dados.email)return falhar("Informe o seu e-mail.");
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email))return falhar("E-mail inválido.");
      }
      if(c.livres.sigla&&!dados.sigla)return falhar("Informe a sua sigla.");
      if(senha.length<8)return falhar("A senha precisa ter pelo menos 8 caracteres.");
      if(senha!==conf)return falhar("A confirmação não bate com a senha.");
      btn.disabled=true;btn.classList.add("carregando");
      try{
        const r=await apiAceitarConvite(token,dados);
        try{localStorage.setItem("ok_email",r.usuario.email);}catch(_){}
        irParaLogin("Conta criada. Entre com o seu e-mail e a senha que você acabou de definir.");
      }catch(err){falhar(err.message);}
    });
    const primeiro=document.querySelector("#cv-form input:not([disabled])");if(primeiro)primeiro.focus();
  }).catch(err=>{
    _cartaoConvite('<div class="lg-msg erro">'+escHTML(err.message)+'</div>'
      +'<button type="button" class="lg-entrar" onclick="irParaLogin()">Ir para o login</button>');
  });
}

// ── AUTORIZAR O CLAUDE (consentimento do OAuth; chega aqui vindo de /oauth/authorize) ──
// Sem sessao, o login aparece antes e o hash #/autorizar/ID sobrevive ate depois de entrar.
function renderAutorizar(id){
  const app=document.getElementById("app");app.className="modo-login";
  document.getElementById("modal").innerHTML="";document.getElementById("dialogo").innerHTML="";
  const cartao=corpo=>{app.innerHTML='<div class="lg"><div class="lg-cartao"><div class="lg-marca">'+logoSVG("lg-logo")+'<b>Olimpio Kanban</b><small>Conectar ao Claude</small></div>'+corpo+'</div></div>';};
  const falhou=m=>cartao('<div class="lg-msg erro">'+escHTML(m)+'</div><button type="button" class="lg-entrar" onclick="location.hash=\'#/quadro\'">Ir para o quadro</button>');
  cartao('<div class="lg-msg">Carregando pedido...</div>');
  apiPedidoOAuth(id).then(p=>{
    cartao('<div class="lg-msg"><b>'+escHTML(p.cliente)+'</b> quer acessar o kanban em seu nome ('+escHTML(eu.nome)+').</div>'
      +'<ul class="aut-lista"><li>Ler cards, subtarefas, comentários, projetos e sprints</li><li>Criar, editar, mover e arquivar cards</li>'
      +'<li>Excluir cards, subtarefas e comentários</li><li>Criar e editar projetos, sprints, etiquetas e colunas</li></ul>'
      +(p.local
        ?'<div class="lg-msg erro">O retorno vai para um aplicativo <b>no seu computador</b> ('+escHTML(p.destino)+'), como o Claude Code. Só permita se foi você quem pediu a conexão agora.</div>'
        :'<div class="lg-msg">Depois de permitir, você volta para <b>'+escHTML(p.destino)+'</b>.</div>')
      +'<button type="button" class="lg-entrar" id="aut-ok">Permitir</button>'
      +'<button type="button" class="btn aut-nao" id="aut-nao">Recusar</button>'
      +'<p class="lg-rodape">Dá para desconectar quando quiser em "Conectar ao Claude", no menu da sua conta.</p>');
    const responder=async aprovar=>{
      document.getElementById("aut-ok").classList.add("carregando");document.getElementById("aut-nao").disabled=true;
      try{const r=await apiResponderPedido(id,aprovar);location.assign(r.redirect);}
      catch(e){falhou(e.message);}
    };
    document.getElementById("aut-ok").onclick=()=>responder(true);
    document.getElementById("aut-nao").onclick=()=>responder(false);
  }).catch(e=>falhou(e.message));
}

async function iniciar(){
  if(_tokenConvite()){renderConvite();return;}
  let r=null;
  try{r=await apiSessao();}catch(_){}
  if(r&&r.usuario){eu=r.usuario;await carregar();}
  else renderLogin();
}
iniciar();
