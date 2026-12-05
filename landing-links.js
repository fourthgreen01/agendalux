/* Links #/cadastro na landing abrem a tela de cadastro do app */
(function(){
  try {
    var h = location.hash || '';
    if(/^#\/(cadastro|login|planos|checkout|pagamento|admin|booking|obrigado|home)$/.test(h)){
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
