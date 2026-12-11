// ── PAGINAS: PROJETOS E SPRINTS, ETIQUETAS, USUARIOS, MEU PERFIL ──

function _pagina(aba,titulo,sub,acoes,corpo){
  const app=document.getElementById("app");app.className="modo-pagina";
  app.innerHTML=headerHTML(aba)+'<div class="pagina"><div class="pg-cab"><div><h1>'+titulo+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div><div class="pg-acoes">'+(acoes||"")+'</div></div>'+corpo+'</div>';
}
// Formulario em dialogo: campos [{id,rotulo,tipo,valor,opcoes,dica}]
function dialogoForm(titulo,campos,rotuloOk,onOk){
  const d=document.getElementById("dialogo");
  const html=campos.map(c=>{
    let el;
    if(c.tipo==="textarea")el='<textarea class="campo" id="f-'+c.id+'" rows="3">'+escHTML(c.valor||"")+'</textarea>';
    else if(c.tipo==="select")el='<select class="campo" id="f-'+c.id+'">'+c.opcoes.map(o=>'<option value="'+escHTML(o.v)+'"'+(o.v===c.valor?' selected':'')+'>'+escHTML(o.t)+'</option>').join("")+'</select>';
    else if(c.tipo==="checkbox")return '<label class="f-check"><input type="checkbox" id="f-'+c.id+'"'+(c.valor?' checked':'')+'/> '+escHTML(c.rotulo)+'</label>';
    else if(c.tipo==="cor")el='<div class="pop-cores" id="f-'+c.id+'" data-cor="'+escHTML(c.valor)+'">'+CORES.map(x=>'<button type="button" class="pop-cor'+(x===c.valor?' sel':'')+'" style="background:'+x+';" onclick="_formCor(\''+c.id+'\',\''+x+'\',this)"></button>').join("")+'</div>';
    else el='<input class="campo" id="f-'+c.id+'" type="'+(c.tipo||"text")+'" value="'+escHTML(c.valor==null?"":c.valor)+'"'+(c.max?' maxlength="'+c.max+'"':'')+(c.auto?' autocomplete="'+c.auto+'"':'')+'/>';
    return '<div class="f-campo"><label for="f-'+c.id+'">'+escHTML(c.rotulo)+'</label>'+el+(c.dica?'<div class="f-dica">'+escHTML(c.dica)+'</div>':'')+'</div>';
  }).join("");
  d.innerHTML='<div class="overlay overlay-centro" onclick="if(event.target===this)fecharDialogo()"><form class="caixa" id="f-form" onsubmit="return false"><div class="caixa-tit">'+escHTML(titulo)+'</div>'+html
    +'<div class="f-erro" id="f-erro"></div><div class="caixa-acoes"><button type="button" class="btn" onclick="fecharDialogo()">Cancelar</button><button type="submit" class="btn btn-primario" id="f-ok">'+escHTML(rotuloOk)+'</button></div></form></div>';
  const ler=()=>{const v={};campos.forEach(c=>{const el=document.getElementById("f-"+c.id);v[c.id]=c.tipo==="checkbox"?el.checked:(c.tipo==="cor"?el.getAttribute("data-cor"):el.value.trim());});return v;};
  document.getElementById("f-form").addEventListener("submit",async e=>{
    e.preventDefault();
    const btn=document.getElementById("f-ok");btn.disabled=true;
    try{await onOk(ler());fecharDialogo();}
    catch(err){document.getElementById("f-erro").textContent=err.message;btn.disabled=false;}
  });
  const prim=d.querySelector("input.campo,textarea.campo");if(prim)setTimeout(()=>prim.focus(),30);
}
function _formCor(id,cor,btn){const box=document.getElementById("f-"+id);box.setAttribute("data-cor",cor);box.querySelectorAll(".pop-cor").forEach(b=>b.classList.remove("sel"));btn.classList.add("sel");}

// ── PROJETOS E SPRINTS ──
let _verArquivados=false;
const STATUS_SPRINT={planejada:{t:"Planejada",cor:"#94a3b8"},ativa:{t:"Ativa",cor:"#2b76e5"},encerrada:{t:"Encerrada",cor:"#22c55e"}};
function _contagem(lista){const ab=lista.filter(c=>!c.arquivado);return {total:ab.length,feitos:ab.filter(cardConcluido).length};}
function renderProjetos(){
  const lista=projetos.filter(p=>_verArquivados||!p.arquivado).sort((a,b)=>(a.ordem||0)-(b.ordem||0)||a.nome.localeCompare(b.nome));
  const nArq=projetos.filter(p=>p.arquivado).length;
  const corpo=!lista.length?'<div class="vazio-grande">'+ic("folder")+'<p>Nenhum projeto ainda. Crie o primeiro para organizar os cards em sprints.</p><button class="btn btn-primario" onclick="editarProjeto()">'+ic("plus")+' Novo projeto</button></div>'
    :lista.map(p=>{
      const cnt=_contagem(cards.filter(c=>c.projeto_id===p.id));
      const sps=sprintsDoProjeto(p.id).sort((a,b)=>String(a.data_inicio||"9").localeCompare(String(b.data_inicio||"9")));
      const repoSeguro=p.repositorio&&/^https?:\/\//i.test(p.repositorio);
      const linhas=sps.map(s=>{
        const c=_contagem(cards.filter(x=>x.sprint_id===s.id));const pct=c.total?Math.round(c.feitos/c.total*100):0;
        const st=STATUS_SPRINT[s.status]||STATUS_SPRINT.planejada;
        const periodo=s.data_inicio||s.data_fim?fmtData(s.data_inicio)+" a "+fmtData(s.data_fim):"-";
        return '<tr><td><b>'+escHTML(s.nome)+'</b>'+(s.objetivo?'<div class="td-sub">'+escHTML(s.objetivo)+'</div>':'')+'</td>'
          +'<td class="nw">'+periodo+'</td><td><span class="pill"><i style="background:'+st.cor+';"></i>'+st.t+'</span></td>'
          +'<td class="td-prog"><div class="mini-barra"><i style="width:'+pct+'%;"></i></div><span>'+c.feitos+'/'+c.total+'</span></td>'
          +'<td class="td-acoes"><button class="btn btn-sm" onclick="verSprintNoQuadro(\''+p.id+'\',\''+s.id+'\')">'+ic("kanban")+' Quadro</button><button class="btn btn-sm btn-icone" title="Editar sprint" aria-label="Editar sprint" onclick="editarSprint(\''+p.id+'\',\''+s.id+'\')">'+ic("edit")+'</button><button class="btn btn-sm btn-icone btn-perigo" title="Excluir sprint" aria-label="Excluir sprint" onclick="excluirSprint(\''+s.id+'\')">'+ic("trash")+'</button></td></tr>';
      }).join("");
      return '<section class="proj'+(p.arquivado?' arquivado':'')+'" style="--proj-cor:'+p.cor+';"><div class="proj-cab"><div class="proj-info"><h2><span class="proj-ponto"></span>'+escHTML(p.nome)+(p.arquivado?' <small>(arquivado)</small>':'')+'</h2>'
        +(p.descricao?'<p>'+escHTML(p.descricao)+'</p>':'')
        +'<div class="proj-meta"><span>'+cnt.feitos+'/'+cnt.total+' cards concluídos</span>'+(p.repositorio?(repoSeguro?'<a href="'+escHTML(p.repositorio)+'" target="_blank" rel="noopener noreferrer">'+ic("link")+' Repositório</a>':'<span>'+escHTML(p.repositorio)+'</span>'):'')+'</div></div>'
        +'<div class="proj-acoes"><button class="btn btn-sm" onclick="verSprintNoQuadro(\''+p.id+'\',\'\')">'+ic("kanban")+' Ver no quadro</button><button class="btn btn-sm" onclick="editarSprint(\''+p.id+'\')">'+ic("plus")+' Sprint</button><button class="btn btn-sm btn-icone" title="Editar projeto" aria-label="Editar projeto" onclick="editarProjeto(\''+p.id+'\')">'+ic("edit")+'</button><button class="btn btn-sm btn-icone btn-perigo" title="Excluir projeto" aria-label="Excluir projeto" onclick="excluirProjeto(\''+p.id+'\')">'+ic("trash")+'</button></div></div>'
        +(sps.length?'<div class="tabela-box"><table class="tabela"><thead><tr><th>Sprint</th><th>Período</th><th>Status</th><th>Progresso</th><th></th></tr></thead><tbody>'+linhas+'</tbody></table></div>':'<div class="proj-vazio">Nenhuma sprint. Use "+ Sprint" para planejar o primeiro ciclo.</div>')
        +'</section>';
    }).join("");
  const acoes=(nArq?'<label class="f-check f-check-inline"><input type="checkbox"'+(_verArquivados?' checked':'')+' onchange="_verArquivados=this.checked;renderProjetos()"/> Mostrar arquivados ('+nArq+')</label>':'')
    +(lista.length?'<button class="btn btn-primario" onclick="editarProjeto()">'+ic("plus")+' Novo projeto</button>':'');
  _pagina("projetos","Projetos e sprints","Cada card pode pertencer a um projeto e a uma sprint desse projeto.",acoes,corpo);
}
function verSprintNoQuadro(pid,sid){Object.keys(filtros).forEach(k=>filtros[k]="");filtros.projeto=pid;filtros.sprint=sid;location.hash="#/quadro";}
function editarProjeto(id){
  const p=id?projetoPorId(id):null;
  dialogoForm(p?"Editar projeto":"Novo projeto",[
    {id:"nome",rotulo:"Nome",valor:p?p.nome:"",max:80},
    {id:"descricao",rotulo:"Descrição",tipo:"textarea",valor:p?p.descricao:""},
    {id:"repositorio",rotulo:"Repositório (URL)",valor:p?p.repositorio:"",max:300,dica:"Opcional. Ex.: https://github.com/usuario/projeto"},
    {id:"cor",rotulo:"Cor",tipo:"cor",valor:p?p.cor:CORES[projetos.length%CORES.length]},
    {id:"arquivado",rotulo:"Projeto arquivado (some dos filtros do quadro)",tipo:"checkbox",valor:p?!!p.arquivado:false},
  ],p?"Salvar":"Criar projeto",async v=>{
    if(!v.nome)throw new Error("Informe o nome do projeto.");
    await apiSalvarProjeto({id:p?p.id:uid(),nome:v.nome,descricao:v.descricao,repositorio:v.repositorio,cor:v.cor,arquivado:v.arquivado,ordem:p?p.ordem:projetos.length});
    renderProjetos();toast("Projeto salvo");
  });
}
function excluirProjeto(id){
  const p=projetoPorId(id);if(!p)return;
  const n=cards.filter(c=>c.projeto_id===id).length;
  modalConfirm('Excluir o projeto "'+p.nome+'" e as sprints dele?'+(n?' Os '+n+' cards ficam no quadro, sem projeto.':''),async()=>{
    try{await apiExcluirProjeto(id);renderProjetos();toast("Projeto excluído");}catch(e){toast("Erro ao excluir: "+e.message,true);}
  });
}
function editarSprint(pid,sid){
  const s=sid?sprintPorId(sid):null;
  const n=sprintsDoProjeto(pid).length+1;
  dialogoForm(s?"Editar sprint":"Nova sprint",[
    {id:"nome",rotulo:"Nome",valor:s?s.nome:"Sprint "+n,max:80},
    {id:"objetivo",rotulo:"Objetivo",tipo:"textarea",valor:s?s.objetivo:""},
    {id:"data_inicio",rotulo:"Início",tipo:"date",valor:s?s.data_inicio:hojeStr()},
    {id:"data_fim",rotulo:"Fim",tipo:"date",valor:s?s.data_fim:addDias(hojeStr(),13)},
    {id:"status",rotulo:"Status",tipo:"select",valor:s?s.status:"planejada",opcoes:Object.keys(STATUS_SPRINT).map(k=>({v:k,t:STATUS_SPRINT[k].t}))},
  ],s?"Salvar":"Criar sprint",async v=>{
    if(!v.nome)throw new Error("Informe o nome da sprint.");
    if(v.data_inicio&&v.data_fim&&v.data_fim<v.data_inicio)throw new Error("O fim não pode ser antes do início.");
    await apiSalvarSprint({id:s?s.id:uid(),projeto_id:pid,nome:v.nome,objetivo:v.objetivo,data_inicio:v.data_inicio||null,data_fim:v.data_fim||null,status:v.status});
    renderProjetos();toast("Sprint salva");
  });
}
function excluirSprint(id){
  const s=sprintPorId(id);if(!s)return;
  const n=cards.filter(c=>c.sprint_id===id).length;
  modalConfirm('Excluir a sprint "'+s.nome+'"?'+(n?' Os '+n+' cards continuam no projeto, sem sprint.':''),async()=>{
    try{await apiExcluirSprint(id);renderProjetos();toast("Sprint excluída");}catch(e){toast("Erro ao excluir: "+e.message,true);}
  });
}

// ── ETIQUETAS ──
function renderEtiquetas(){
  const linhas=ETQS.map(e=>{
    const n=cards.filter(c=>(c.etiquetas||[]).includes(e.id)).length;
    return '<tr><td><span class="chip" style="background:'+e.cor+';">'+escHTML(e.nome)+'</span></td><td>'+n+' card'+(n===1?'':'s')+'</td>'
      +'<td class="td-acoes"><button class="btn btn-sm btn-icone" title="Editar" aria-label="Editar etiqueta" onclick="editarEtiqueta(\''+e.id+'\')">'+ic("edit")+'</button><button class="btn btn-sm btn-icone btn-perigo" title="Excluir" aria-label="Excluir etiqueta" onclick="excluirEtiqueta(\''+e.id+'\')">'+ic("trash")+'</button></td></tr>';
  }).join("")||'<tr><td colspan="3" class="lista-vazia">Nenhuma etiqueta</td></tr>';
  _pagina("etiquetas","Etiquetas","Compartilhadas por todos os usuários. Renomear não mexe nos cards; excluir tira a etiqueta deles.",
    '<button class="btn btn-primario" onclick="editarEtiqueta()">'+ic("plus")+' Nova etiqueta</button>',
    '<div class="tabela-box tabela-estreita"><table class="tabela"><thead><tr><th>Etiqueta</th><th>Uso</th><th></th></tr></thead><tbody>'+linhas+'</tbody></table></div>');
}
function editarEtiqueta(id){
  const e=id?etiquetaPorId(id):null;
  dialogoForm(e?"Editar etiqueta":"Nova etiqueta",[
    {id:"nome",rotulo:"Nome",valor:e?e.nome:"",max:30},
    {id:"cor",rotulo:"Cor",tipo:"cor",valor:e?e.cor:CORES[ETQS.length%CORES.length]},
  ],e?"Salvar":"Criar etiqueta",async v=>{
    if(!v.nome)throw new Error("Informe o nome.");
    if(ETQS.some(x=>x.nome.toLowerCase()===v.nome.toLowerCase()&&(!e||x.id!==e.id)))throw new Error("Já existe uma etiqueta com este nome.");
    const antes=JSON.parse(JSON.stringify(ETQS));
    if(e){e.nome=v.nome;e.cor=v.cor;}else ETQS.push({id:uid(),nome:v.nome,cor:v.cor});
    try{const r=await apiSalvarEtiquetas();ETQS=r.valor;}catch(err){ETQS=antes;throw err;}
    renderEtiquetas();toast("Etiqueta salva");
  });
}
function excluirEtiqueta(id){
  const e=etiquetaPorId(id);if(!e)return;
  const afetados=cards.filter(c=>(c.etiquetas||[]).includes(id));
  modalConfirm('Excluir a etiqueta "'+e.nome+'"?'+(afetados.length?' Ela sai de '+afetados.length+' card(s).':''),async()=>{
    try{
      afetados.forEach(c=>{c.etiquetas=c.etiquetas.filter(x=>x!==id);});
      await apiSalvarCards(afetados);
      ETQS=ETQS.filter(x=>x.id!==id);await apiSalvarEtiquetas();
      if(filtros.etiqueta===id)filtros.etiqueta="";
      renderEtiquetas();toast("Etiqueta excluída");
    }catch(err){toast("Erro ao excluir: "+err.message,true);}
  });
}

// ── USUARIOS (somente administrador) ──
function renderUsuarios(){
  if(!eu.admin){location.hash="#/quadro";return;}
  const linhas=usuarios.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(u=>
    '<tr class="'+(u.ativo?'':'inativo')+'"><td><span class="lista-avs">'+avatarHTML(u.id,"lista-av")+'</span> '+escHTML(u.nome)+(u.id===eu.id?' <small>(você)</small>':'')+'</td><td>'+escHTML(u.email)+'</td><td>'+escHTML(u.sigla)+'</td>'
    +'<td>'+(u.admin?'<span class="pill"><i style="background:#8f4fbb;"></i>Administrador</span>':'Membro')+'</td><td>'+(u.ativo?'Ativo':'Desativado')+'</td>'
    +'<td class="td-acoes"><button class="btn btn-sm btn-icone" title="Editar" aria-label="Editar usuário" onclick="editarUsuario(\''+u.id+'\')">'+ic("edit")+'</button></td></tr>'
  ).join("");
  _pagina("usuarios","Usuários","Todos os usuários ativos veem e editam o mesmo quadro. Administradores também gerenciam usuários.",
    '<button class="btn" onclick="convidarUsuario()">'+ic("link")+' Convidar</button><button class="btn btn-primario" onclick="editarUsuario()">'+ic("plus")+' Novo usuário</button>',
    '<div class="tabela-box"><table class="tabela"><thead><tr><th>Nome</th><th>E-mail</th><th>Sigla</th><th>Perfil</th><th>Situação</th><th></th></tr></thead><tbody>'+linhas+'</tbody></table></div>');
}
function editarUsuario(id){
  const u=id?usuarioPorId(id):null;
  const campos=[
    {id:"nome",rotulo:"Nome",valor:u?u.nome:"",max:120},
    {id:"email",rotulo:"E-mail (login)",tipo:"email",valor:u?u.email:"",max:200,auto:"off"},
    {id:"sigla",rotulo:"Sigla (até 4 letras)",valor:u?u.sigla:"",max:4},
    {id:"senha",rotulo:u?"Nova senha (deixe em branco para manter)":"Senha inicial",tipo:"password",valor:"",auto:"new-password",dica:"Mínimo de 8 caracteres. Repasse à pessoa por um canal seguro."},
    {id:"admin",rotulo:"Administrador",tipo:"checkbox",valor:u?u.admin:false},
  ];
  if(u)campos.push({id:"ativo",rotulo:"Ativo (desmarque para bloquear o acesso)",tipo:"checkbox",valor:u.ativo});
  dialogoForm(u?"Editar usuário":"Novo usuário",campos,u?"Salvar":"Criar usuário",async v=>{
    if(u)await apiSalvarUsuario({id:u.id,nome:v.nome,email:v.email,sigla:v.sigla,senha:v.senha||undefined,admin:v.admin,ativo:v.ativo});
    else await apiCriarUsuario({nome:v.nome,email:v.email,sigla:v.sigla,senha:v.senha,admin:v.admin});
    if(u&&u.id===eu.id)Object.assign(eu,usuarioPorId(eu.id));
    renderUsuarios();toast("Usuário salvo");
  });
}

// Convite: link de uso unico para a propria pessoa criar a conta e escolher a senha
function convidarUsuario(){
  dialogoForm("Convidar usuário",[
    {id:"nome",rotulo:"Nome (em branco: a pessoa preenche)",valor:"",max:120},
    {id:"email",rotulo:"E-mail, será o login (em branco: a pessoa preenche)",tipo:"email",valor:"",max:200,auto:"off"},
    {id:"sigla",rotulo:"Sigla, até 4 letras (em branco: a pessoa preenche)",valor:"",max:4},
  ],"Gerar link",async v=>{
    const r=await apiCriarConvite({nome:v.nome,email:v.email,sigla:v.sigla});
    const aberto=!v.nome&&!v.email&&!v.sigla;
    dialogoForm("Link do convite",[
      {id:"link",rotulo:"Envie este link para a pessoa",valor:location.origin+r.url,max:400,dica:"Vale 7 dias e só funciona uma vez. A pessoa escolhe a senha ao abrir."+(aberto?" Atenção: este convite é aberto, então o link permite criar uma conta com os dados que a pessoa digitar.":"")},
    ],"Copiar link",async v2=>{copiarTexto(v2.link,"Link copiado");renderUsuarios();});
  });
}

// ── CONECTAR AO CLAUDE (MCP com OAuth; cada pessoa conecta o proprio Claude) ──
function renderClaude(){
  const url=location.origin+BASE_APP+"mcp";
  const copiavel=(id,valor,rotulo,classe)=>'<div class="cl-url"><input class="campo" id="'+id+'" readonly value="'+escHTML(valor)+'"/>'
    +'<button class="btn '+classe+'" onclick="copiarTexto(document.getElementById(\''+id+'\').value,\''+rotulo+'\')">'+ic("copy")+' Copiar</button></div>';
  _pagina("claude","Conectar ao Claude","O Claude passa a ler e editar o quadro em seu nome: cards, subtarefas, comentários, projetos e sprints.","",
    '<div class="cl-bloco"><h2>Endereço do conector</h2>'+copiavel("cl-url",url,"Endereço copiado","btn-primario")+'</div>'
    +'<div class="cl-bloco"><h2>No Claude (site, aplicativo do computador ou celular)</h2><ol class="cl-passos">'
    +'<li>Abra <b>Configurações</b> e depois <b>Conectores</b>.</li>'
    +'<li>Clique em <b>Adicionar conector personalizado</b>, dê um nome (por exemplo, Kanban) e cole o endereço acima.</li>'
    +'<li>Clique em <b>Conectar</b>, entre com o seu e-mail e senha do kanban e clique em <b>Permitir</b>.</li>'
    +'<li>Numa conversa, deixe o conector ligado e peça, por exemplo: "liste meus cards em andamento".</li></ol></div>'
    +'<div class="cl-bloco"><h2>No Claude Code</h2>'+copiavel("cl-cmd","claude mcp add --transport http kanban "+url,"Comando copiado","")
    +'<p class="cl-dica">Depois, dentro do Claude Code, rode <b>/mcp</b>, escolha o kanban e autentique.</p></div>'
    +'<div class="cl-bloco"><h2>Suas conexões</h2><div id="cl-conexoes"><p class="cl-dica">Carregando...</p></div></div>');
  apiConexoes().then(r=>{
    const box=document.getElementById("cl-conexoes");if(!box)return;
    if(!r.conexoes.length){box.innerHTML='<p class="cl-dica">Nenhuma conexão ativa.</p>';return;}
    box.innerHTML='<div class="tabela-box tabela-estreita"><table class="tabela"><thead><tr><th>Aplicativo</th><th>Conectado em</th><th>Último uso</th><th></th></tr></thead><tbody>'
      +r.conexoes.map(c=>'<tr><td>'+escHTML(c.cliente)+'</td><td>'+escHTML(fmtData(c.criado_em))+'</td><td>'+escHTML(c.ultimo_uso_em?fmtData(c.ultimo_uso_em):"nunca")+'</td>'
        +'<td class="td-acoes"><button class="btn btn-sm" onclick="desconectarClaude(\''+c.id+'\')">Desconectar</button></td></tr>').join("")
      +'</tbody></table></div>';
  }).catch(e=>{const box=document.getElementById("cl-conexoes");if(box)box.innerHTML='<p class="cl-dica">'+escHTML(e.message)+'</p>';});
}
function desconectarClaude(id){
  modalConfirm("Desconectar? O Claude perde o acesso ao kanban até você conectar de novo.",async()=>{
    try{await apiRevogarConexao(id);toast("Desconectado");renderClaude();}catch(e){toast("Erro ao desconectar: "+e.message,true);}
  },"Desconectar");
}

// ── MEU PERFIL ──
function abrirMeuPerfil(){
  dialogoForm("Meu perfil",[
    {id:"nome",rotulo:"Nome",valor:eu.nome,max:120},
    {id:"sigla",rotulo:"Sigla (até 4 letras)",valor:eu.sigla,max:4},
    {id:"atual",rotulo:"Senha atual (só para trocar a senha)",tipo:"password",valor:"",auto:"current-password"},
    {id:"nova",rotulo:"Nova senha",tipo:"password",valor:"",auto:"new-password"},
    {id:"conf",rotulo:"Confirme a nova senha",tipo:"password",valor:"",auto:"new-password"},
  ],"Salvar",async v=>{
    if(v.nova||v.atual){
      if(v.nova.length<8)throw new Error("A nova senha precisa ter pelo menos 8 caracteres.");
      if(v.nova!==v.conf)throw new Error("A confirmação não bate com a nova senha.");
      await apiMinhaSenha(v.atual,v.nova);
    }
    const r=await apiMeuPerfil(v.nome,v.sigla);
    eu=r.usuario;const i=usuarios.findIndex(x=>x.id===eu.id);if(i>=0)usuarios[i]=Object.assign(usuarios[i],eu);
    rotaIr();toast(v.nova?"Perfil e senha atualizados":"Perfil atualizado");
  });
}
