/* APRFlow · menu do cabeçalho.
   Carregado no <head> e chamado logo depois do cabeçalho, para o menu já aparecer completo,
   com os dados do último login. É só visual: quem confere o acesso é o banco. */
(function(){
  const NOVAS = 'aprflow-cat-novas';
  const el = id => document.getElementById(id);
  const guarda = fn => { try { return fn(); } catch(e){ return null; } };

  function mostrarNovas(n){ el('catNovas').textContent = n > 99 ? '99+' : n; el('catNovas').hidden = !(n > 0); }

  /* Sem argumento: usa os dados guardados. Com o usuário: confirma depois da conferência do login. */
  API.menu = function(u){
    u = u || (API.token() && API.usuario());
    if(!u || !u.perfil) return;
    const admin = u.perfil === 'admin';
    el('lnkCat').hidden = el('lnkOrc').hidden = !admin;
    if(!API.pode(u, 'usuarios')){ el('lnkAdminT').textContent = 'Minha conta'; el('lnkAdmin').href = 'admin.html#senha'; }
    el('whoNome').textContent = u.nome;
    el('whoInfo').textContent = API.PERFIS[u.perfil] + (u.cliente_nome ? ' · ' + u.cliente_nome : '');
    el('whoIni').textContent = API.iniciais(u.nome);
    if(admin) mostrarNovas(Number(guarda(() => sessionStorage.getItem(NOVAS))) || 0);
  };

  /* Número de solicitações de CAT novas (só administrador) */
  API.menuNovas = async function(){
    try { const n = await API.call('cat_novas'); mostrarNovas(n); guarda(() => sessionStorage.setItem(NOVAS, n)); } catch(e){}
  };
})();
