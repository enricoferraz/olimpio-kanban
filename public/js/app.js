// ── LOGIN, CARGA INICIAL E ROTAS ──

// ── ROTAS POR HASH ──
// #/quadro  #/lista  #/projetos  #/etiquetas  #/usuarios  #/card/ID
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
function irParaLogin(){history.replaceState(null,"","#/");renderLogin();}
function renderConvite(){
  const token=_tokenConvite();
  _cartaoConvite('<div class="lg-msg">Carregando convite...</div>');
  const app=document.getElementById("app");
  apiConviteInfo(token).then(c=>{
    app.innerHTML='<div class="lg"><form class="lg-cartao" id="cv-form" onsubmit="return false" novalidate>'
      +'<div class="lg-marca">'+logoSVG("lg-logo")+'<b>Olimpio Kanban</b><small>Convite</small></div>'
      +'<div class="lg-msg">Convite para <b>'+escHTML(c.nome)+'</b> ('+escHTML(c.email)+', sigla '+escHTML(c.sigla)+'). Escolha a senha que você vai usar.</div>'
      +'<div class="lg-msg erro" id="cv-erro" hidden></div>'
      +'<div class="lg-campo"><label for="cv-senha">Senha (mínimo 8 caracteres)</label><input id="cv-senha" type="password" autocomplete="new-password" required/></div>'
      +'<div class="lg-campo"><label for="cv-conf">Confirme a senha</label><input id="cv-conf" type="password" autocomplete="new-password" required/></div>'
      +'<button type="submit" class="lg-entrar" id="cv-ok">Criar minha conta</button>'
      +'</form></div>';
    document.getElementById("cv-form").addEventListener("submit",async e=>{
      e.preventDefault();
      const senha=document.getElementById("cv-senha").value,conf=document.getElementById("cv-conf").value;
      const erro=document.getElementById("cv-erro"),btn=document.getElementById("cv-ok");
      const falhar=m=>{erro.textContent=m;erro.hidden=false;btn.disabled=false;btn.classList.remove("carregando");};
      if(senha.length<8)return falhar("A senha precisa ter pelo menos 8 caracteres.");
      if(senha!==conf)return falhar("A confirmação não bate com a senha.");
      btn.disabled=true;btn.classList.add("carregando");
      try{
        await apiAceitarConvite(token,senha);
        _cartaoConvite('<div class="lg-msg">Conta criada. Entre com o seu e-mail e a senha que você acabou de definir.</div>'
          +'<button type="button" class="lg-entrar" onclick="irParaLogin()">Entrar</button>');
      }catch(err){falhar(err.message);}
    });
    document.getElementById("cv-senha").focus();
  }).catch(err=>{
    _cartaoConvite('<div class="lg-msg erro">'+escHTML(err.message)+'</div>'
      +'<button type="button" class="lg-entrar" onclick="irParaLogin()">Ir para o login</button>');
  });
}

async function iniciar(){
  if(_tokenConvite()){renderConvite();return;}
  let r=null;
  try{r=await apiSessao();}catch(_){}
  if(r&&r.usuario){eu=r.usuario;await carregar();}
  else renderLogin();
}
iniciar();
