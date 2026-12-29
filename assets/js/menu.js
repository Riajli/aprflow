/* APRFlow · menu e sinais de situação.
   Carregado no <head> e chamado logo depois do menu, para o menu já aparecer completo,
   com os dados do último login. É só visual: quem confere o acesso é o banco. */
(function(){
  const NOVAS = 'aprflow-cat-novas';
  const el = id => document.getElementById(id);
  /* Sinal de cada situação: a forma muda junto com a cor, para não depender só da cor */
  const F = { liberada:'<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.700 8.300l2.300 2.300 4.300-4.700" fill="none" stroke="#fff" stroke-width="1.900"/>',
    suspensa:'<path d="M1 1h14v14H1z" fill="currentColor"/><path d="M5.800 4.500v7M10.200 4.500v7" stroke="#fff" stroke-width="2"/>',
    vencida:'<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M8 4v4.300l2.800 1.900" fill="none" stroke="#fff" stroke-width="1.800"/>',
    rascunho:'<circle cx="8" cy="8" r="6.100" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/>',
    encerrada:'<circle cx="8" cy="8" r="6.100" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M5 8.300l2.100 2.100 3.900-4.300" fill="none" stroke="currentColor" stroke-width="1.700"/>',
    cancelada:'<path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.900"/>',
    nova:'<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M8 4v4.800M8 11.200v.6" stroke="#fff" stroke-width="2"/>' };
  F.em_analise = F.rascunho; F.emitida = F.liberada;
  API.marca = s => `<svg viewBox="0 0 16 16" aria-hidden="true">${F[s] || ''}</svg>`;
  const guarda = fn => { try { return fn(); } catch(e){ return null; } };

  function mostrarNovas(n){ el('catNovas').innerHTML = `${n > 99 ? '99+' : Number(n) || 0}<i style="font-style:normal"> nova${n > 1 ? 's' : ''}</i>`; el('catNovas').hidden = !(n > 0); }

  /* Sem argumento: usa os dados guardados. Com o usuário: confirma depois da conferência do login. */
  API.menu = function(u){
    u = u || (API.token() && API.usuario());
    if(!u || !u.perfil) return;
    const admin = u.perfil === 'admin';
    el('lnkCat').hidden = el('lnkOrc').hidden = !admin;
    if(!API.pode(u, 'usuarios')){ el('lnkAdminT').textContent = 'Minha conta'; el('lnkAdmin').href = 'admin.html#senha'; }
    el('whoNome').textContent = u.nome;
    el('whoInfo').textContent = API.PERFIS[u.perfil] + (u.cliente_nome ? ', ' + u.cliente_nome : '');
    if(admin) mostrarNovas(Number(guarda(() => sessionStorage.getItem(NOVAS))) || 0);
  };

  /* Número de solicitações de CAT novas (só administrador) */
  API.menuNovas = async function(){
    try { const n = await API.call('cat_novas'); mostrarNovas(n); guarda(() => sessionStorage.setItem(NOVAS, n)); } catch(e){}
  };
})();
