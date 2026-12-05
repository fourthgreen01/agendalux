/* Links da landing abrem as telas de empresa em /app (sem slug) */
(function(){
  try {
    var h = location.hash || '';
    /* mapeia as rotas da landing para as rotas de empresa no /app */
    var mapa = {
      'cadastro': '/app#/cadastro-empresa',
      'login': '/app#/login-empresa'
    };
    if (mapa[h]) { location.href = mapa[h]; return; }
    if(/^#\/(planos|checkout|pagamento|admin|booking|obrigado|home)$/.test(h)){
      location.href = '/app' + h;
      return;
    }
    document.querySelectorAll('a[href^="#/"]').forEach(function(a){
      a.addEventListener('click', function(e){
        e.preventDefault();
        location.href = '/app' + a.getAttribute('href');
      });
    });
    document.querySelectorAll('.lp-btn[data-plano]').forEach(function(button){
      button.addEventListener('click', function(){
        var plano = button.getAttribute('data-plano') === 'anual' ? 'anual' : 'mensal';
        location.href = '/checkout?plano=' + plano;
      });
    });
  } catch(e) { console.error('[links]', e); }
})();
