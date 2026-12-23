/* APRFlow · Orçamento (só administrador). Orçamentos não são gravados: só os produtos. Empresas vêm do banco, somente leitura. */
function iniciarOrcamento(DADOS, usuario){
  const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=v=>{const s=String(v??'').replace(/[^\d,.-]/g,'');const n=parseFloat(s.includes(',')?s.replace(/\./g,'').replace(',','.'):(/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,''):s));return isFinite(n)&&n>0?n:0};
  const dec=n=>n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}), r2=n=>Math.round((n+1e-9)*100)/100;
  const dg=v=>String(v||'').replace(/\D/g,'');
  /* CNPJ numérico ou alfanumérico, como nas outras páginas */
  const lc=v=>String(v||'').toUpperCase().replace(/[^0-9A-Z]/g,'');
  const mCnpj=v=>{let c=lc(v);c=(c.slice(0,12)+c.slice(12).replace(/\D/g,'')).slice(0,14);const p=[c.slice(0,2),c.slice(2,5),c.slice(5,8),c.slice(8,12),c.slice(12)];return p[0]+(p[1]&&'.'+p[1])+(p[2]&&'.'+p[2])+(p[3]&&'/'+p[3])+(p[4]&&'-'+p[4])};
  const mTel=v=>{const d=dg(v).slice(0,11);return d.length<3?d:`(${d.slice(0,2)}) `+(d.length>10?d.slice(2,7)+'-'+d.slice(7):d.length>6?d.slice(2,6)+'-'+d.slice(6):d.slice(2))};
  const mCep=v=>dg(v).slice(0,8).replace(/^(\d{5})(\d)/,'$1-$2');
  const cnpjOk=v=>{const c=lc(v);if(!/^[0-9A-Z]{12}\d{2}$/.test(c)||/^(.)\1+$/.test(c))return false;
    const w1=[5,4,3,2,9,8,7,6,5,4,3,2],dv=w=>{const r=w.reduce((a,x,i)=>a+(c.charCodeAt(i)-48)*x,0)%11;return r<2?0:11-r};return dv(w1)===+c[12]&&dv([6,...w1])===+c[13]};
  const LX='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
  const agora=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return{n:`ORC-${p.year}${p.month}${p.day}-${p.hour}${p.minute}`,d:`${p.day}/${p.month}/${p.year}`}};
  let S, sujo=false, aba='orc', edP=null, busca='', apagar=null;
  const usarEmpresa=e=>{S.emp=e?{id:e.id,nome:e.nome,cnpj:e.cnpj,tel:e.tel,email:e.email,end:e.end}:{id:'',nome:'',cnpj:'',tel:'',email:'',end:''}};
  function novo(){const a=agora();S={titulo:'PROPOSTA COMERCIAL - SEGURANÇA DO TRABALHO',numero:a.n,data:a.d,validade:'30 dias',cli:{nome:'',cnpj:'',cep:'',end:'',cid:'',contato:'',tel:'',email:''},itens:[],desconto:'',taxa:'8,00',parcelas:'',pagamento:'A COMBINAR',cond:[],ativ:[]};usarEmpresa(DADOS.empresas[0]);sujo=false}
  const get=k=>k.split('.').reduce((o,p)=>o[p],S), set=(k,v)=>{const p=k.split('.'),u=p.pop();p.reduce((o,q)=>o[q],S)[u]=v};
  const F=(l,k,c,o={})=>`<label class="fld ${c}"><span>${l}${o.req?' <b class="rq">*</b>':''}</span><input type="text" data-k="${k}" ${o.m?`data-m="${o.m}"`:''} ${o.im?`inputmode="${o.im}"`:''} value="${esc(get(k))}" placeholder="${o.ph||''}" autocomplete="off">${o.x||''}</label>`;
  const Q=(n,t,id,b)=>`<section class="box qd"><div class="qh"><span class="qn">${n}</span><h2 class="qt">${t}</h2><span class="qs" data-qs="${id}"></span></div>${b}</section>`;
  const op={ph:'Opcional'};
  /* ---- cálculo ---- */
  const lin=i=>r2(num(i.qtd)*num(i.preco));
  function totais(){const sub=r2(S.itens.reduce((s,i)=>s+lin(i),0)),dv=num(S.desconto),desc=Math.min(sub,/%/.test(S.desconto)?r2(sub*dv/100):dv),taxa=num(S.taxa),imp=r2((sub-desc)*taxa/100),total=r2(sub-desc+imp),parcelas=Math.floor(num(S.parcelas));return{sub,desc,taxa,imp,total,parcelas,parcela:parcelas>1?r2(total/parcelas):0}}
  function pend(){const c=S.cli,P={emp:[],prop:[],cli:[],it:[],val:[],at:[]};
    if(!S.emp.id)P.emp.push('emp');
    ['titulo','numero','data'].forEach(k=>S[k].trim()||P.prop.push(k)); if(!c.nome.trim())P.cli.push('cli.nome'); if(c.cnpj&&!cnpjOk(c.cnpj))P.cli.push('cli.cnpj');
    if(!S.itens.length)P.it.push('_'); S.itens.forEach((i,n)=>{if(!i.desc.trim())P.it.push(`itens.${n}.desc`);if(!num(i.qtd))P.it.push(`itens.${n}.qtd`);if(!num(i.preco))P.it.push(`itens.${n}.preco`)}); return P}
  function atualizar(){
    const t=totais(),P=pend(),tot=Object.values(P).flat();
    document.querySelectorAll('[data-qs]').forEach(e=>{const n=P[e.dataset.qs].length;e.className='qs '+(n?'pd':'ok');e.textContent=n?`${n} pendência${n>1?'s':''}`:'✓ Completo'});
    document.querySelectorAll('#vOrc [data-k]').forEach(e=>e.classList.toggle('invalid',tot.includes(e.dataset.k)));
    S.itens.forEach((i,n)=>{const e=document.querySelector(`[data-mt="${n}"]`);if(e)e.textContent=brl(lin(i));const m=document.querySelector(`[data-nm="${n}"]`);if(m)m.textContent=i.desc||'Item sem descrição'});const sem=S.itens.filter(i=>!i.ativ.trim()).length,qa=document.querySelector('[data-qs="at"]');if(sem&&qa){qa.className='qs wa';qa.textContent=`${sem} ${sem>1?'itens':'item'} sem atividade`}
    $('res').innerHTML=`<div class="tt"><span>Emitido por</span><b style="text-align:right">${esc(S.emp.nome)}</b></div><div class="tt"><span>Subtotal</span><b>${brl(t.sub)}</b></div>${t.desc?`<div class="tt"><span>Desconto</span><b>- ${brl(t.desc)}</b></div>`:''}${t.taxa?`<div class="tt"><span>Imposto (${t.taxa.toLocaleString('pt-BR')}%)</span><b>${brl(t.imp)}</b></div>`:''}<div class="tot"><span>Total</span><b>${brl(t.total)}</b></div>${t.parcela?`<p class="parc">${t.parcelas}x de <b>${brl(t.parcela)}</b></p>`:''}`;
    $('bPdf').disabled=!!tot.length; $('barV').innerHTML=`<b>${brl(t.total)}</b><span class="${tot.length?'pe':''}">${tot.length?`${tot.length>1?'Faltam':'Falta'} ${tot.length} campo${tot.length>1?'s':''}`:t.parcela?`${t.parcelas}x de ${brl(t.parcela)}`:esc(S.emp.nome)}</span>`; $('bPdf2').textContent=tot.length?'Ver o que falta':'Gerar PDF'; $('bPdf2').classList.toggle('pri',!tot.length); $('pMsg').textContent=tot.length?`${tot.length>1?'Faltam':'Falta'} ${tot.length} campo${tot.length>1?'s':''} (em vermelho) para gerar o PDF.`:'Este orçamento não fica salvo. Baixe o PDF antes de sair.';
  }
  /* ---- telas ---- */
  const txt=(k,rotulo)=>S[k].map((s,i)=>`<div class="atv"><textarea rows="2" data-k="${k}.${i}" aria-label="${rotulo} ${i+1}">${esc(s)}</textarea><button class="lx" type="button" data-a="tirar" data-l="${k}" data-i="${i}" aria-label="Remover">${LX}</button></div>`).join('');
  function telaOrc(){
    $('form').innerHTML=
     Q(1,'Minha empresa','emp',`<div class="form-grid"><label class="fld c6"><span>Empresa que emite o orçamento</span><select id="selEmp">${DADOS.empresas.map(e=>`<option value="${e.id}" ${e.id===S.emp.id?'selected':''}>${esc(e.nome)}</option>`).join('')}</select></label></div>`)
    +Q(2,'Proposta','prop',`<div class="form-grid">${F('Título do documento','titulo','c12',{req:1})}${F('Número','numero','c4',{req:1})}${F('Data','data','c4 hf',{req:1})}${F('Validade da proposta','validade','c4 hf',{ph:'Ex.: 30 dias'})}</div>`)
    +Q(3,'Cliente','cli',`<div class="form-grid">${F('Razão social','cli.nome','c8',{req:1})}${F('CNPJ','cli.cnpj','c4',{m:'cnpj',ph:'Opcional'})}${F('CEP','cli.cep','c3 hf',{m:'cep',im:'numeric',ph:'00000-000',x:'<em class="cepst" id="cepSt"></em>'})}${F('Endereço','cli.end','c6',{ph:'Rua, número e bairro'})}${F('Cidade / UF','cli.cid','c3 hf')}${F('Contato','cli.contato','c4',op)}${F('Telefone','cli.tel','c4 hf',{m:'tel',im:'tel',ph:'Opcional'})}${F('E-mail','cli.email','c4 hf',op)}</div>`)
    +Q(4,'Produtos e serviços','it',(S.itens.length?`<table class="it"><thead><tr><th>Item</th><th>Qtd.</th><th>Descrição</th><th class="r">Preço unitário</th><th class="r">Montante</th><th></th></tr></thead><tbody>${S.itens.map((x,i)=>`<tr><td style="width:40px"><span class="ni"><span class="lb">Item</span>${i+1}</span></td><td style="width:74px"><span class="lb">Qtd.</span><input type="text" inputmode="decimal" data-k="itens.${i}.qtd" value="${esc(x.qtd)}" aria-label="Quantidade"></td><td><span class="lb">Descrição</span><input type="text" data-k="itens.${i}.desc" value="${esc(x.desc)}" aria-label="Descrição"></td><td style="width:118px"><span class="lb">Preço unitário</span><input type="text" inputmode="decimal" data-m="preco" data-k="itens.${i}.preco" value="${esc(x.preco)}" style="text-align:right" aria-label="Preço unitário"></td><td class="r" style="width:124px"><span class="lb">Montante</span><span data-mt="${i}"></span></td><td style="width:34px"><button class="lx" type="button" data-a="tirarItem" data-i="${i}" aria-label="Remover item">${LX}</button></td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nenhum item ainda. Escolha um produto cadastrado ou inclua um item em branco.</div>')
      +`<div class="addp"><select id="selProd" aria-label="Produto cadastrado"><option value="">Escolher produto cadastrado…</option>${DADOS.produtos.map(p=>`<option value="${p.id}">${esc(p.nome)} · R$ ${dec(p.preco)}</option>`).join('')}</select><button class="btn pri" type="button" data-a="addProd">+ Adicionar</button><button class="btn" type="button" data-a="addBranco">+ Item em branco</button></div>`)
    +Q(5,'Valores e pagamento','val',`<div class="form-grid">${F('Desconto','desconto','c3 hf',{ph:'Ex.: 500 ou 5%'})}${F('Imposto (%)','taxa','c3 hf',{im:'decimal',ph:'Sem imposto'})}${F('Parcelas','parcelas','c3 hf',{im:'numeric',ph:'À vista'})}${F('Data de pagamento','pagamento','c3 hf')}</div><h3 class="sub" style="margin-top:16px">Condições da proposta</h3>${txt('cond','Condição')}<button class="btn" type="button" data-a="add" data-l="cond">+ Condição</button>`)
    +Q(6,'Atividades a serem executadas','at',`${S.itens.length?S.itens.map((x,i)=>`<label class="fld ait"><span class="aih"><b class="ni">${i+1}</b><span data-nm="${i}"></span></span><textarea rows="2" data-k="itens.${i}.ativ" placeholder="O que será executado neste item">${esc(x.ativ)}</textarea></label>`).join(''):'<div class="empty">Cada produto adicionado no quadro 4 aparece aqui com o mesmo número.</div>'}<h3 class="sub" style="margin-top:16px">Informações gerais (sem número)</h3><p class="hint" style="margin-bottom:10px">Para o que vale para a proposta toda, como o prazo.</p>${txt('ativ','Informação geral')}<button class="btn" type="button" data-a="add" data-l="ativ">+ Informação geral</button>`);
    atualizar();
  }
  const FD=(l,n,v,c,o={})=>`<label class="fld ${c}"><span>${l}${o.req?' <b class="rq">*</b>':''}</span>${o.area?`<textarea rows="3" name="${n}">${esc(v)}</textarea>`:`<input type="text" name="${n}" value="${esc(v)}" ${o.m?`data-m="${o.m}"`:''} placeholder="${o.ph||''}" autocomplete="off">`}</label>`;
  const acts=(l,id)=>`<td class="c-acts"><button class="btn" type="button" data-a="ed" data-l="${l}" data-id="${id}">Editar</button> ${apagar===l+id?`<button class="btn bad-o" type="button" data-a="del2" data-l="${l}" data-id="${id}">Confirmar exclusão</button>`:`<button class="lx in" type="button" data-a="del" data-l="${l}" data-id="${id}" aria-label="Excluir">${LX}</button>`}</td>`;
  const form=(l,t,b)=>`<form class="box qd" data-form="${l}" novalidate><div class="qh"><h2 class="qt">${t}</h2></div><div class="form-grid">${b}</div><div class="msg bad" data-err hidden style="margin-top:12px"></div><div class="fa"><button class="btn pri" type="submit">Salvar</button><button class="btn ghost" type="button" data-a="fechar">Cancelar</button></div></form>`;
  function telaProd(){
    const L=DADOS.produtos.filter(p=>p.nome.toLowerCase().includes(busca.toLowerCase()));
    $('vProd').innerHTML=`<p class="hint">O preço daqui entra nos próximos orçamentos. No orçamento, ele pode ser alterado sem mexer neste cadastro.</p><div class="toolbar"><input type="text" class="grow" id="bProd" placeholder="Buscar produto" aria-label="Buscar produto" value="${esc(busca)}"><button class="btn pri" type="button" data-a="ed" data-l="p" data-id="">+ Novo produto</button></div>`
     +(edP?form('p',edP.id?'Editar produto':'Novo produto',FD('Produto ou serviço','nome',edP.nome,'c8',{req:1})+FD('Preço (R$)','preco',edP.preco?dec(edP.preco):'','c4',{req:1,m:'preco'})+FD('Texto para “Atividades a serem executadas” (entra sozinho no orçamento)','texto',edP.texto,'c12',{area:1})):'')
     +(L.length?`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Produto ou serviço</th><th style="text-align:right">Preço</th><th></th></tr></thead><tbody>${L.map(p=>`<tr><td class="c-serv"><b>${esc(p.nome)}</b>${p.texto?`<div class="muted clip">${esc(p.texto)}</div>`:''}</td><td class="num" style="text-align:right">R$ ${dec(p.preco)}</td>${acts('p',p.id)}</tr>`).join('')}</tbody></table></div>`:`<div class="empty">${busca?'Nenhum produto com esse nome.':'Nenhum produto cadastrado.'}</div>`);
  }
  function ir(a){aba=a;edP=apagar=null;[['vOrc','orc'],['vProd','prod']].forEach(([i,k])=>$(i).hidden=k!==a);document.querySelectorAll('#orcTabs [data-t]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.t===a)));$('barra').hidden=a!=='orc';desenhar();document.querySelector('.scroll').scrollTop=0}
  const desenhar=()=>aba==='orc'?telaOrc():telaProd();
  /* ---- eventos ---- */
  $('orcTabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(b)ir(b.dataset.t)});
  const main=document.querySelector('main');
  main.addEventListener('input',e=>{const t=e.target,m={cnpj:mCnpj,tel:mTel,cep:mCep}[t.dataset.m]; if(m&&t.selectionStart===t.value.length)t.value=m(t.value);
    if(t.id==='bProd'){busca=t.value;telaProd();const n=$('bProd');n.focus();n.setSelectionRange(busca.length,busca.length);return}
    if(t.dataset.k){set(t.dataset.k,t.value);sujo=true;atualizar();if(t.dataset.k==='cli.cep'&&dg(t.value).length===8)cep(dg(t.value))}});
  main.addEventListener('change',e=>{const t=e.target;
    if(t.id==='selEmp'){usarEmpresa(DADOS.empresas.find(x=>x.id===t.value));sujo=true;telaOrc()}
    if(t.dataset.m==='preco'&&num(t.value)){t.value=dec(num(t.value));if(t.dataset.k){set(t.dataset.k,t.value);atualizar()}}});
  async function cep(c){const st=$('cepSt');st.textContent='Buscando…';let d=null;
    try{const r=await fetch(`https://viacep.com.br/ws/${c}/json/`);if(r.ok){const j=await r.json();d=j.erro?false:{l:j.logradouro,b:j.bairro,c:j.localidade,u:j.uf}}}catch(e){}
    if(d==null){try{const r=await fetch(`https://brasilapi.com.br/api/cep/v1/${c}`);if(r.ok){const j=await r.json();d={l:j.street,b:j.neighborhood,c:j.city,u:j.state}}}catch(e){}}
    if(dg(S.cli.cep)!==c)return;
    if(d){S.cli.end=[d.l,d.b].filter(Boolean).join(' - ');S.cli.cid=[d.c,d.u].filter(Boolean).join('/');telaOrc();$('cepSt').textContent='Complete com o número.'}
    else if($('cepSt'))$('cepSt').textContent=d===false?'CEP não encontrado.':'Sem consulta agora. Preencha à mão.'}
  main.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const {a,l,i,id}=b.dataset;
    if(a==='addProd'){const p=DADOS.produtos.find(x=>x.id===$('selProd').value);if(!p){$('selProd').focus();return}S.itens.push({qtd:'1',desc:p.nome,preco:dec(p.preco),ativ:p.texto||''});sujo=true;telaOrc()}
    if(a==='addBranco'){S.itens.push({qtd:'1',desc:'',preco:'',ativ:''});sujo=true;telaOrc();document.querySelector(`[data-k="itens.${S.itens.length-1}.desc"]`).focus()}
    if(a==='tirarItem'){S.itens.splice(+i,1);sujo=true;telaOrc()}
    if(a==='add'){S[l].push('');sujo=true;telaOrc();document.querySelector(`[data-k="${l}.${S[l].length-1}"]`).focus()}
    if(a==='tirar'){S[l].splice(+i,1);sujo=true;telaOrc()}
    if(a==='ed'){apagar=null;edP={...(DADOS.produtos.find(x=>x.id===id)||{})};desenhar();document.querySelector('[data-form] input').focus()}
    if(a==='fechar'){edP=null;desenhar()}
    if(a==='del'){apagar=l+id;desenhar()}
    if(a==='del2'){apagar=null;b.disabled=true;DADOS.excluir(l,id).then(desenhar).catch(e=>{desenhar();$('vProd').insertAdjacentHTML('afterbegin',`<div class="msg bad" style="margin-bottom:12px">${esc(e.message)}</div>`)})}
  });
  main.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,l=f.dataset.form,v=Object.fromEntries([...new FormData(f)].map(([k,x])=>[k,x.trim()])),er=[];
    if(!v.nome)er.push('Informe o nome do produto.');
    v.preco=num(v.preco);if(!v.preco)er.push('Informe o preço.');
    if(er.length){const m=f.querySelector('[data-err]');m.hidden=false;m.textContent=er.join(' ');return}
    v.id=edP.id||''; const bt=f.querySelector('[type=submit]');bt.disabled=true;
    try{await DADOS.salvar(l,v)}catch(e){bt.disabled=false;const m=f.querySelector('[data-err]');m.hidden=false;m.textContent=e.message;return}
    edP=null;desenhar()});
  $('bPdf').addEventListener('click',()=>{const t=totais(),c=S.cli;
    const d=orcPDF({titulo:S.titulo,numero:S.numero,data:S.data,validade:S.validade,pagamento:S.pagamento,desconto:t.desc,taxa:t.taxa,parcelas:t.parcelas,empresa:S.emp,
      cliente:{nome:c.nome,cnpj:c.cnpj,contato:c.contato,tel:c.tel,email:c.email,end:c.end,cid:[c.cid,c.cep].filter(Boolean).join(' - ')},
      itens:S.itens.map(i=>({qtd:num(i.qtd),desc:i.desc,preco:num(i.preco),ativ:i.ativ.trim()})),condicoes:S.cond.filter(s=>s.trim()),atividades:S.ativ.filter(s=>s.trim())});
    d.save(`${S.numero} - ${S.cli.nome}`.replace(/[^\p{L}\p{N} ._-]/gu,'').replace(/ +/g,' ').trim()+'.pdf');sujo=false;$('pMsg').textContent='PDF gerado. Confira na pasta de downloads.'});
  /* barra do celular e do tablet: gera o PDF ou leva ao primeiro campo que falta */
  $('bPdf2').addEventListener('click',()=>{const f=Object.values(pend()).flat()[0];if(!f){$('bPdf').click();return}
    const e=f==='emp'?$('selEmp'):f==='_'?$('selProd'):document.querySelector(`[data-k="${f}"]`);e.scrollIntoView({block:'center'});e.focus({preventScroll:true})});
  $('bLimpar').addEventListener('click',()=>{const b=$('bLimpar');if(b.dataset.c||!sujo&&!S.itens.length){delete b.dataset.c;b.textContent='Limpar tudo';novo();telaOrc()}else{b.dataset.c=1;b.textContent='Toque de novo para limpar';setTimeout(()=>{delete b.dataset.c;b.textContent='Limpar tudo'},4000)}});
  window.addEventListener('beforeunload',e=>{if(sujo){e.preventDefault();e.returnValue=''}});
  novo(); ir('orc');
  return {exemplo(o){Object.assign(S,o);telaOrc()}};
}

/* ---- Página publicada: login de administrador e catálogo do banco ---- */
if(window.API)(async function(){
  const el=id=>document.getElementById(id);
  let U,D;
  try{
    U=await API.exigirLogin(); if(!U)return;
    if(U.perfil!=='admin'){location.replace('app.html');return}
    el('whoNome').textContent=U.nome; el('whoInfo').textContent=API.PERFIS[U.perfil]; el('whoIni').textContent=API.iniciais(U.nome);
    el('bSair').addEventListener('click',()=>API.sair());
    API.call('cat_novas').then(n=>{el('catNovas').textContent=n;el('catNovas').hidden=!n}).catch(()=>{});
    D=await API.call('orc_catalogo');
    if(!D.empresas.length)throw new Error('Nenhuma empresa cadastrada. Rode o arquivo de dados do orçamento no Supabase.');
  }catch(e){
    const m=/function.*orc_catalogo/.test(String(e.code)+e.message)?'O orçamento ainda não foi criado no banco. Rode o arquivo sql/05_orcamento.sql no Supabase.':e.message;
    el('aviso').innerHTML=`<div class="msg bad">${API.esc(m)}</div>`; return;
  }
  const pos=id=>D.produtos.findIndex(p=>p.id===id);
  D.salvar=async(l,v)=>{const p=await API.call('orc_produto_salvar',{p_id:v.id||null,p_nome:v.nome,p_preco:v.preco,p_texto:v.texto}),i=pos(p.id);if(i>=0)D.produtos[i]=p;else D.produtos.push(p)};
  D.excluir=async(l,id)=>{await API.call('orc_produto_excluir',{p_id:id});const i=pos(id);if(i>=0)D.produtos.splice(i,1)};
  el('aviso').remove(); el('orcTabs').closest('nav').hidden=false; el('vOrc').hidden=false;
  iniciarOrcamento(D);
})();
