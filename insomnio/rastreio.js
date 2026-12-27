// Rastreamento da página de venda.
//
// Duas camadas, de propósito:
//
//   1. O BANCO DELA (`quiz_events`), sempre. Não depende de pixel, de bloqueador
//      de anúncio nem de cookie aceito. É a fonte de verdade do funil: quantos
//      chegaram, até onde rolaram, em que bloco pararam, em qual botão
//      clicaram e quanto tempo ficaram.
//   2. Meta Pixel e GA4, só quando os IDs existirem em `schema.rastreio`. Sem
//      ID, ficam mudos, como no quiz.
//
// Os eventos usam o MESMO `session_id` do quiz quando a pessoa veio de lá. É
// isso que permite ler o funil inteiro de uma pessoa: respondeu o quiz, abriu
// a página, rolou até a pilha, clicou.
//
// Dado de saúde (nota, faixa, classificação) NUNCA vai para Pixel nem GA4.
// No banco também não é repetido: já está em `quiz_responses`, e o
// `session_id` liga as duas tabelas.
(function(){
  var R = {}, cfg = null, sessao = '', inicio = Date.now();
  // Visita nossa, de teste. Mesma marca do quiz e mesma chave, então quem
  // abriu o quiz uma vez com `?interno=1` já chega aqui marcado: as duas
  // páginas vivem no mesmo endereço e dividem o mesmo navegador.
  var INTERNO = false;
  var visivelDesde = Date.now(), visivelTotal = 0, rolouMax = 0;
  var feitos = {};          // eventos que só podem acontecer uma vez

  function agora(){ return Date.now(); }

  // Grava no banco. `manter` usa keepalive: o envio sobrevive à página
  // fechando, que é justamente quando o tempo de permanência é mandado.
  function gravar(tipo, meta, manter){
    if (!cfg || !cfg.quizId) return;
    var m = meta || {};
    var journey = window.InstitutoJourney && window.InstitutoJourney.meta();
    if (journey) { m.aq = journey; if (journey.internal) m.interno = true; }
    if (INTERNO) m.interno = true;
    try {
      fetch(cfg.url + '/rest/v1/quiz_events', {
        method: 'POST', keepalive: !!manter,
        headers: { apikey: cfg.anon, Authorization: 'Bearer ' + cfg.anon,
                   'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ quiz_id: cfg.quizId, session_id: sessao,
                               tipo: 'tsl_' + tipo, metadata: m })
      }).catch(function(){});
    } catch (e) {}
  }

  function uma(chave, fn){ if (feitos[chave]) return; feitos[chave] = 1; fn(); }

  // ── Pixel e GA4 ─────────────────────────────────────────────────────
  function ligarPixel(id){
    if (!id || window.fbq) return;
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
    (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', id);
    window.fbq('track', 'PageView');
  }
  // Microsoft Clarity: mapa de calor, dónde tocan y grabación de la sesión.
  // El código del proyecto viene del banco (schema.rastreio.clarity); las
  // visitas de prueba (`interno`) no entran.
  function ligarClarity(id){
    if (!id || window.clarity || INTERNO || !/^[a-z0-9]{6,20}$/.test(id)) return;
    window.clarity = function(){ (window.clarity.q = window.clarity.q || []).push(arguments); };
    var t = document.createElement('script'); t.async = true;
    t.src = 'https://www.clarity.ms/tag/' + id;
    document.head.appendChild(t);
  }
  function ligarGA4(id){
    if (!id || window.gtag) return;
    var g = document.createElement('script');
    g.async = true;
    g.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(g);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function(){ window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id);
  }
  // Mesmo id de evento no pixel e no banco: é o que evita contar duas vezes
  // se um dia entrar a API de Conversões pelo servidor.
  function anunciar(metaNome, gaNome, dados){
    var eid = sessao + '-' + metaNome + '-' + agora();
    try { if (window.fbq) window.fbq('track', metaNome, dados || {}, { eventID: eid }); } catch (e) {}
    try { if (window.gtag) window.gtag('event', gaNome, dados || {}); } catch (e) {}
  }

  // ── Tempo de permanência ───────────────────────────────────────────
  // Conta só o tempo com a aba à vista: aba esquecida aberta atrás de outra
  // não é leitura. Manda a cada vez que a página some, com o total acumulado;
  // na análise vale o maior valor por sessão.
  var tempoEnviado = -1;
  function enviarTempo(){
    if (visivelDesde) { visivelTotal += agora() - visivelDesde; visivelDesde = 0; }
    // `visibilitychange` e `pagehide` disparam juntos ao fechar: um envio só.
    var seg = Math.round(visivelTotal / 1000);
    if (seg === tempoEnviado) return;
    tempoEnviado = seg;
    gravar('tempo', { segundos: seg, rolou: rolouMax }, true);
  }

  // ── Carga ───────────────────────────────────────────────────────────
  // Milisegundos desde que la persona tocó el enlace: servidor, primera imagen en pantalla (fcp), lo más grande (lcp),
  // textos listos (contenido) y comienzo de la animación (escena). Un solo registro por visita, a los 12 s o al salir.
  var lcp = 0, fallos = 0, pantalla = 0;
  try { new PerformanceObserver(function(l){ l.getEntries().forEach(function(e){ lcp = Math.round(e.startTime); }); }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (e) {}
  window.addEventListener('error', function(ev){
    if (fallos >= 5) return;
    var t = ev.target, img = t && t !== window && (t.src || t.href);
    if (img && /clarity|facebook|googletag/.test(img)) return;
    fallos++;
    gravar('fallo', { que: img ? 'archivo' : 'codigo', detalle: String(img || ev.message || '').split('?')[0].slice(0, 160), linea: ev.lineno || 0 });
  }, true);
  function medirCarga(){
    var contenido = Math.round(performance.now()), escena = 0, listo = false;
    pantalla = document.visibilityState === 'hidden' ? 1 : 0;   // abierta en segundo plano: la carga no vale para el promedio
    var cena = document.querySelector('.dn-cena');
    var vigia = cena && setInterval(function(){ if (cena.classList.contains('viva')) { escena = Math.round(performance.now()); clearInterval(vigia); } }, 100);
    function enviar(){
      if (listo) return; listo = true; clearInterval(vigia);
      var n = (performance.getEntriesByType('navigation') || [])[0] || {}, f = 0, c = navigator.connection || {};
      (performance.getEntriesByType('paint') || []).forEach(function(e){ if (e.name === 'first-contentful-paint') f = Math.round(e.startTime); });
      gravar('carga', { servidor: Math.round(n.responseStart || 0), fcp: f, lcp: lcp, contenido: contenido, escena: escena, con_escena: !!cena,
                        completa: Math.round(n.loadEventEnd || 0), red: c.effectiveType || '', segundo_plano: !!pantalla,
                        antes_de_ver: !!cena && !escena, tipo: n.type || '' }, true);
    }
    setTimeout(enviar, 12000);
    document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') enviar(); });
    window.addEventListener('pagehide', enviar);
  }

  R.iniciar = function(o){
    cfg = o || {};
    var r = cfg.resultado;
    sessao = (r && r.sessao) ||
             ('t-' + agora() + '-' + Math.random().toString(36).slice(2, 9));

    var url = new URLSearchParams(location.search);

    // Lido ANTES do primeiro registro, senão a própria chegada entraria como
    // tráfego real. `?interno=1` marca o navegador e `?interno=0` desmarca.
    try {
      if (url.get('interno') !== null) {
        if (url.get('interno') === '0') localStorage.removeItem('insonia_interno');
        else localStorage.setItem('insonia_interno', '1');
      }
      INTERNO = localStorage.getItem('insonia_interno') === '1';
    } catch (e) {}

    var utm = {};
    ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].forEach(function(k){
      if (url.get(k)) utm[k] = url.get(k);
    });

    // Chegada
    gravar('view', { origem: r ? 'quiz' : 'directo', utm: utm,
                     ref: document.referrer || '', largura: window.innerWidth });
    var rast = cfg.rastreio || {};
    ligarPixel(rast.meta_pixel);
    ligarGA4(rast.ga4);
    ligarClarity(rast.clarity);
    anunciar('ViewContent', 'view_item', { content_name: 'tsl-insonia' });

    // Rolagem: 25, 50, 75 e 100%, cada um uma vez
    function medirRolagem(){
      var h = document.documentElement.scrollHeight - window.innerHeight;
      if (h <= 0) return;
      var pct = Math.min(100, Math.round(window.scrollY / h * 100));
      if (pct > rolouMax) rolouMax = pct;
      [25, 50, 75, 100].forEach(function(m){
        if (pct >= m) uma('rolou' + m, function(){ gravar('scroll', { pct: m }); });
      });
    }
    window.addEventListener('scroll', medirRolagem, { passive: true });

    // Blocos vistos: cada seção marcada com `data-bloco`, uma vez quando metade
    // dela aparece. É o que mostra em que ponto da página as pessoas desistem.
    // Quien toca un botón que baja (`ir_a`) pasa volando por los bloques del medio: mientras dura
    // la bajada no se cuentan; al parar se cuenta solo el que quedó en pantalla.
    var enCentro = {}, saltando = false;
    function visto(b){
      uma('bloco-' + b, function(){
        gravar('bloco', { bloco: b, segundos: Math.round((agora() - inicio) / 1000) });
      });
    }
    function salto(){
      if (saltando) return;
      saltando = true;
      var antes = -1, vueltas = 0, reloj = setInterval(function(){
        var y = Math.round(window.scrollY);
        if (y !== antes && ++vueltas < 25) { antes = y; return; }
        clearInterval(reloj); saltando = false;
        Object.keys(enCentro).forEach(function(b){ if (enCentro[b]) visto(b); });
      }, 300);
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function(es){
        es.forEach(function(e){
          var b = e.target.getAttribute('data-bloco');
          enCentro[b] = e.isIntersecting;
          if (e.isIntersecting && !saltando) visto(b);
        });
      // Conta quando o bloco cruza a linha do MEIO da tela. «Metade do bloco
      // visível» nunca acontece com bloco mais alto que a tela do celular, e
      // assim herói, autor e bônus ficavam de fora.
      }, { rootMargin: '-50% 0px -50% 0px', threshold: 0 });
      document.querySelectorAll('[data-bloco]').forEach(function(n){ io.observe(n); });
    }

    // Cliques nos botões de compra: qual botão, em que bloco, quando
    document.addEventListener('click', function(ev){
      var a = ev.target.closest && ev.target.closest('a.cta, .barra-btn, .pv-cta');
      if (!a) return;
      // botão que só desce até um bloco (`ir_a`): não é ida ao checkout
      if (a.getAttribute('data-ir-a')) {
        salto();
        gravar('ir', { a: a.getAttribute('data-ir-a'), texto: (a.textContent || '').trim().slice(0, 60),
                       segundos: Math.round((agora() - inicio) / 1000), rolou: rolouMax }, true);
        return;
      }
      var onde = a.classList.contains('barra-btn') ? 'barra'
               : a.classList.contains('pv-cta') ? 'previa'
               : ((a.closest('[data-bloco]') || {}).getAttribute
                   ? a.closest('[data-bloco]').getAttribute('data-bloco') : 'desconocido');
      gravar('click', { botao: onde, texto: (a.textContent || '').trim().slice(0, 60),
                        segundos: Math.round((agora() - inicio) / 1000), rolou: rolouMax }, true);
      anunciar('InitiateCheckout', 'begin_checkout', { content_name: 'tsl-insonia', boton: onde });
    }, true);

    // Todo toque que no es de compra: preguntas abiertas, enlaces legales, hojear, flechas
    var toques = 0;
    document.addEventListener('click', function(ev){
      var a = ev.target.closest && ev.target.closest('a, button, summary');
      if (!a || toques >= 40 || a.closest('.cta, .barra-btn, .pv-cta')) return;
      toques++;
      var b = a.closest('[data-bloco]'), d = a.parentNode, u = '';
      try { if (a.href) { u = new URL(a.href, location.href); u = u.host + u.pathname; } } catch (e) {}
      gravar('toque', { que: a.tagName === 'SUMMARY' ? (d && d.open ? 'pregunta_cerrada' : 'pregunta_abierta') : a.tagName === 'A' ? 'enlace' : 'boton',
                        texto: (a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 80), destino: u.slice(0, 120),
                        bloco: b ? b.getAttribute('data-bloco') : '', segundos: Math.round((agora() - inicio) / 1000), rolou: rolouMax }, true);
    }, true);

    medirCarga();
    document.addEventListener('visibilitychange', function(){
      if (document.visibilityState === 'hidden') enviarTempo();
      else visivelDesde = agora();
    });
    window.addEventListener('pagehide', enviarTempo);
  };

  // Chamados de dentro da página
  R.pagina = function(n){ uma('previa' + n, function(){ gravar('previa', { pagina: n }); }); };
  R.evento = function(tipo, meta){ uma(tipo, function(){ gravar(tipo, meta); }); };

  window.RastreioTSL = R;
})();
