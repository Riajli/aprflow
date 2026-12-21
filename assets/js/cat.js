/* APRFlow · painel CAT (só administrador)
   Lista e ficha das solicitações enviadas pelo formulário cat.aprflow.com.br.
   Dados pelo banco (cat_listar, cat_obter, cat_status). Atestado e exclusão pela função de servidor "cat". */
(async function(){
  const el = id => document.getElementById(id);
  const esc = API.esc;
  const FMT_SP = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const fmtDH = s => { if(!s) return '—'; const d=new Date(s); return isNaN(d) ? '—' : FMT_SP.format(d).replace(',', ''); };
  const br = d => d ? String(d).split('-').reverse().join('/') : '—';
  const ST = { nova:'Nova', em_analise:'Em análise', emitida:'CAT emitida' };
  const FILTROS = { '':'Todas', ...ST };
  /* Códigos do eSocial (S-2210) */
  const TP_ACID = { 'Acidente de trabalho':'1 · Típico', 'Doença do trabalho':'2 · Doença', 'Acidente de trajeto':'3 · Trajeto' };
  const LATERAL = { 'Não aplicável':'0 · Não aplicável', 'Esquerdo':'1 · Esquerda', 'Direito':'2 · Direita', 'Ambos':'3 · Ambas' };
  const IC_CP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>';
  const IC_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  let U;
  try { U = await API.exigirLogin(); } catch(e){ el('lista').innerHTML = `<div class="msg bad">${esc(e.message)}</div>`; return; }
  if(!U) return;
  if(U.perfil !== 'admin'){ location.replace('app.html'); return; }
  el('whoNome').textContent = U.nome;
  el('whoInfo').textContent = API.PERFIS[U.perfil];
  el('whoIni').textContent = API.iniciais(U.nome);
  el('bSair').addEventListener('click', () => API.sair());

  /* Função de servidor "cat" (atestado e exclusão) */
  async function servidor(acao, corpo){
    const c = window.APRFLOW_CONFIG;
    let r;
    try {
      r = await fetch(`${c.SUPABASE_URL}/functions/v1/cat?acao=${acao}`, { method:'POST',
        headers: Object.assign({ apikey: c.SUPABASE_ANON_KEY, 'Content-Type':'application/json' },
          /^eyJ/.test(c.SUPABASE_ANON_KEY) ? { Authorization:`Bearer ${c.SUPABASE_ANON_KEY}` } : {}),
        body: JSON.stringify(Object.assign({ token: API.token() }, corpo)) });
    } catch(e){ throw new Error('Sem conexão com o servidor. Verifique a internet e tente de novo.'); }
    let j = null; try { j = await r.json(); } catch(e){}
    if(!r.ok){
      if(j && j.code === 'SESSAO_EXPIRADA'){ API.limpar(); location.href = 'index.html?expirou=1'; }
      throw new Error((j && j.message) || (r.status === 404 ? 'A função "cat" ainda não foi criada no Supabase.' : 'Erro no servidor.'));
    }
    return j;
  }

  async function contarNovas(){
    try { const n = await API.call('cat_novas'); el('catNovas').textContent = n; el('catNovas').hidden = !n; } catch(e){}
  }

  /* ---------- Lista ---------- */
  let filtro = '', busca = '', lista = [];
  el('filtros').innerHTML = Object.entries(FILTROS).map(([k,v]) => `<button type="button" data-f="${k}" aria-pressed="${k===''}">${v}</button>`).join('');
  el('filtros').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if(!b) return;
    filtro = b.dataset.f;
    el('filtros').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    desenharLista();
  });
  el('busca').addEventListener('input', () => { busca = el('busca').value; desenharLista(); });
  const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

  async function carregar(){
    try { lista = await API.call('cat_listar'); desenharLista(); contarNovas(); }
    catch(e){ el('lista').innerHTML = `<div class="msg bad">${esc(e.message)}</div>`; }
  }
  function desenharLista(){
    const q = norm(busca), qd = busca.replace(/\D/g,'');
    const vis = lista.filter(c => (!filtro || c.status === filtro) &&
      (!q || norm([c.protocolo, c.razao, c.acidentado].join(' ')).includes(q) || (qd.length > 3 && String(c.cnpj).replace(/\D/g,'').includes(qd))));
    if(!vis.length){
      el('lista').innerHTML = `<div class="empty">${lista.length ? 'Nenhuma solicitação com esses filtros.' : 'Nenhuma solicitação recebida ainda.'}</div>`;
      return;
    }
    el('lista').innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th>Protocolo</th><th>Empresa</th><th>Acidentado</th><th>Acidente</th><th>Situação</th><th>Recebida em</th></tr></thead><tbody>
      ${vis.map(c => `<tr data-id="${esc(c.id)}" tabindex="0">
        <td class="num">${esc(c.protocolo)}</td>
        <td class="c-serv"><div class="clip">${esc(c.razao)}</div><span class="muted" style="font-size:13px">${esc(c.cnpj)}</span></td>
        <td class="c-local">${esc(c.acidentado)}</td>
        <td class="c-dt">${br(c.dtac)}<br><span class="muted">${esc(c.tipo)}</span></td>
        <td><span class="st ${esc(c.status)}">${ST[c.status] || esc(c.status)}</span>${c.obito === 'Sim' ? '<br><span class="st-obito">Óbito</span>' : ''}</td>
        <td class="c-dt muted">${fmtDH(c.criado_em)}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  el('lista').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if(tr) location.hash = tr.dataset.id; });
  el('lista').addEventListener('keydown', e => { const tr = e.target.closest('tr[data-id]'); if(tr && e.key === 'Enter') location.hash = tr.dataset.id; });

  /* ---------- Ficha ---------- */
  let atual = null;
  const cp = (valor, extra) => valor ? `<button type="button" class="cp" data-cp="${esc(valor)}" title="Copiar">${esc(valor)}${IC_CP}</button>${extra ? ' ' + extra : ''}` : '—';
  const linha = (rot, valor, extra) => `<dt>${rot}</dt><dd>${cp(valor, extra)}</dd>`;
  const sec = (titulo, corpo, cls) => `<section class="cat-sec ${cls||''}"><h3>${titulo}</h3><dl class="cat-dl">${corpo}</dl></section>`;
  const tam = n => n > 1048576 ? (n/1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n/1024)) + ' KB';

  async function abrir(id){
    el('vLista').hidden = true; el('vFicha').hidden = false;
    el('ficha').innerHTML = '<div class="empty">Carregando…</div>';
    try { atual = await API.call('cat_obter', { p_id: id }); }
    catch(e){ atual = null; el('ficha').innerHTML = `<div class="msg bad">${esc(e.message)}</div>`; return; }
    desenharFicha();
    el('vFicha').scrollIntoView({ block:'start' });
  }
  function desenharFicha(){
    const c = atual, d = c.dados || {};
    const hhmm = d.hrtrab ? d.hrtrab.replace(':','') : '';
    el('ficha').innerHTML = `
      <div class="cat-head">
        <h2>${esc(c.protocolo)}</h2><span class="st ${esc(c.status)}">${ST[c.status]}</span>
        <div class="sp"></div>
        <div class="cat-sts" role="group" aria-label="Situação">${Object.entries(ST).map(([k,v]) => `<button type="button" data-st="${k}" aria-pressed="${c.status===k}">${v}</button>`).join('')}</div>
      </div>
      ${d.obito === 'Sim' ? `<div class="msg bad cat-alert"><b>Comunicação de óbito</b> (óbito em ${br(d.dtob)}): a CAT deve ser emitida imediatamente.</div>` : ''}
      <p class="hint" style="margin:0 0 14px">Recebida em ${fmtDH(c.criado_em)} · clique em um dado para copiar.</p>
      <div class="cat-grid">
        ${sec('Empregador', linha('CNPJ', d.cnpj) + linha('Razão social', d.razao))}
        ${sec('Trabalhador', linha('Nome', d.nome) + linha('CPF', d.cpf))}
        ${sec('Acidente <small>S-2210</small>',
          linha('Data do acidente', br(d.dtac)) + linha('Hora do acidente', d.hrac) +
          linha('Horas trabalhadas antes', d.hrtrab, `<span class="cod">${esc(hhmm)}</span>`) +
          linha('Tipo de acidente', d.tipo, `<span class="cod">${esc(TP_ACID[d.tipo]||'')}</span>`) +
          linha('Houve óbito', d.obito === 'Sim' ? 'Sim · ' + br(d.dtob) : 'Não') +
          linha('Comunicação à polícia', d.pol), 'full')}
        ${sec('Parte do corpo atingida',
          linha('Parte', d.parte) + linha('Código', d.parte_cod) +
          linha('Lateralidade', d.lado, `<span class="cod">${esc(LATERAL[d.lado]||'')}</span>`))}
        ${sec('Local do acidente',
          linha('CEP', d.cep) + linha('Logradouro', d.rua) + linha('Número', d.num) + linha('Bairro', d.bairro) +
          linha('Município', d.cidade) + linha('UF', d.uf))}
        <section class="cat-sec full"><h3>O que aconteceu</h3><dl class="cat-dl"><dt>Relato do cliente</dt><dd class="txt">${cp(d.desc)}</dd></dl></section>
        ${sec('Atendimento',
          linha('Data do atendimento', br(d.dtat)) + linha('Hora do atendimento', d.hrat) + linha('Local do atendimento', d.local) +
          `<dt>CNES, CID, médico e CRM</dt><dd style="padding:6px 0">Conferir no atestado</dd>`)}
        ${sec('Responsável pelo envio', linha('Nome', d.resp) + linha('Telefone', d.tel) + linha('E-mail', d.email))}
        <section class="cat-sec full"><h3>Atestado médico</h3>
          <div class="cat-files">${(c.arquivos||[]).map((a,i) => `<div class="cat-file">
            <b title="${esc(a.nome)}">${esc(a.nome)}</b>
            <span class="muted" style="font-size:13px">${/pdf/.test(a.tipo) ? 'PDF' : /hei[cf]/.test(a.tipo) ? 'Foto HEIC (baixe para abrir)' : 'Foto'} · ${tam(a.tamanho||0)}</span>
            <div class="acts">${/hei[cf]/.test(a.tipo) ? '' : `<button class="btn btn-sm pri" type="button" data-ver="${i}">Ver</button>`}<button class="btn btn-sm" type="button" data-baixar="${i}">Baixar</button></div>
          </div>`).join('') || '<div class="empty">Sem arquivos.</div>'}</div>
        </section>
      </div>`;
  }

  el('ficha').addEventListener('click', async e => {
    const bcp = e.target.closest('[data-cp]');
    if(bcp){
      try { await navigator.clipboard.writeText(bcp.dataset.cp); bcp.classList.add('ok'); bcp.querySelector('svg').outerHTML = IC_OK;
        setTimeout(() => { bcp.classList.remove('ok'); const s = bcp.querySelector('svg'); if(s) s.outerHTML = IC_CP; }, 1400); }
      catch(x){ API.toast('Não foi possível copiar. Selecione o texto e copie.', 'bad'); }
      return;
    }
    const bst = e.target.closest('[data-st]');
    if(bst && atual && bst.dataset.st !== atual.status){
      try { const r = await API.call('cat_status', { p_id: atual.id, p_status: bst.dataset.st }); atual.status = r.status; desenharFicha(); contarNovas();
        API.toast(`${atual.protocolo}: ${ST[r.status]}.`); }
      catch(x){ API.toast(x.message, 'bad'); }
      return;
    }
    const bver = e.target.closest('[data-ver]'), bbx = e.target.closest('[data-baixar]');
    if(bver) return verArquivo(+bver.dataset.ver, bver);
    if(bbx) return baixarArquivo(+bbx.dataset.baixar, bbx);
  });

  /* ---------- Atestado ---------- */
  let verIdx = null;
  async function verArquivo(i, b){
    const a = atual.arquivos[i];
    const pdf = /pdf/.test(a.tipo);
    const w = pdf ? window.open('', '_blank') : null;   /* aberto já no clique, para o navegador não bloquear */
    b.disabled = true;
    try {
      const { url } = await servidor('arquivo', { id: atual.id, idx: i });
      if(pdf){ if(w) w.location.href = url; else location.href = url; return; }
      verIdx = i; el('imgT').textContent = a.nome; el('imgEl').src = url; el('imgDlg').hidden = false; el('imgFechar').focus();
    } catch(x){ if(w) w.close(); API.toast(x.message, 'bad'); }
    finally { b.disabled = false; }
  }
  async function baixarArquivo(i, b){
    if(b) b.disabled = true;
    try { const { url } = await servidor('arquivo', { id: atual.id, idx: i, baixar: true }); location.href = url; }
    catch(x){ API.toast(x.message, 'bad'); }
    finally { if(b) b.disabled = false; }
  }
  const fecharImg = () => { el('imgDlg').hidden = true; el('imgEl').removeAttribute('src'); verIdx = null; };
  el('imgFechar').addEventListener('click', fecharImg);
  el('imgBaixar').addEventListener('click', () => verIdx != null && baixarArquivo(verIdx, el('imgBaixar')));
  el('imgDlg').addEventListener('click', e => { if(e.target === el('imgDlg')) fecharImg(); });

  /* ---------- Excluir ---------- */
  el('bExcluir').addEventListener('click', () => {
    if(!atual) return;
    const d = atual.dados || {};
    el('delTxt').innerHTML = `<b>${esc(atual.protocolo)}</b> · ${esc(d.razao)} · ${esc(d.nome)}<br>Os dados e o atestado serão apagados agora, sem lixeira. Não é possível desfazer.`;
    el('delConf').value = ''; el('delErro').hidden = true; el('delDlg').hidden = false; el('delConf').focus();
  });
  el('delCancelar').addEventListener('click', () => { el('delDlg').hidden = true; });
  el('fDel').addEventListener('submit', async e => {
    e.preventDefault(); el('delErro').hidden = true;
    if(el('delConf').value.trim().toUpperCase() !== 'EXCLUIR'){ el('delErro').textContent = 'Digite EXCLUIR para confirmar.'; el('delErro').hidden = false; return; }
    el('delOk').disabled = true;
    try {
      const r = await servidor('excluir', { id: atual.id, confirmacao: 'EXCLUIR' });
      el('delDlg').hidden = true;
      API.toast(r.aviso || `${r.protocolo} excluída definitivamente.`, r.aviso ? 'bad' : undefined);
      atual = null; location.hash = '';
    } catch(x){ el('delErro').textContent = x.message; el('delErro').hidden = false; }
    finally { el('delOk').disabled = false; }
  });
  document.addEventListener('keydown', e => { if(e.key !== 'Escape') return; if(!el('imgDlg').hidden) fecharImg(); else if(!el('delDlg').hidden) el('delDlg').hidden = true; });

  /* ---------- Rotas: #<id> abre a ficha ---------- */
  el('bVoltar').addEventListener('click', e => { e.preventDefault(); location.hash = ''; });
  function rota(){
    const id = location.hash.replace('#','');
    if(/^[0-9a-f-]{36}$/i.test(id)) abrir(id);
    else { el('vFicha').hidden = true; el('vLista').hidden = false; carregar(); }
  }
  addEventListener('hashchange', rota);
  rota();
})();
