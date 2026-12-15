/* Liga HubLab RP — chat e público do jogo ao vivo.
 * Assistir não precisa de nada. Comentar precisa do código da liga (o mesmo do painel, guardado neste aparelho).
 * app.js chama LigaChatVivo.ligar(eventSource, enderecoDoServidor) quando conecta no jogo ao vivo.
 * Tudo que vem do servidor entra na tela como texto (textContent), nunca como HTML. */
(function () {
  'use strict';
  var CHAVE_CODIGO = 'ligaHubLab.codigo';
  var st = { base: '', es: null, caixa: null, admin: false, timer: null, ids: {} };

  function codigo() { try { return localStorage.getItem(CHAVE_CODIGO) || ''; } catch (e) { return ''; } }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
  function hora(iso) { var d = new Date(iso); return isNaN(d) ? '' : ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

  function pedir(caminho, corpo) {
    return fetch(new URL(caminho, st.base), {
      method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + codigo() },
      body: JSON.stringify(corpo || {})
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.erro || ('HTTP ' + r.status)); return j; }); });
  }

  function montarCaixa() {
    if (st.caixa) return st.caixa;
    var c = el('aside', 'chat-vivo'); c.setAttribute('aria-labelledby', 't-chat-vivo');
    var h = el('h2', '', 'Quem está vendo'); h.id = 't-chat-vivo'; c.appendChild(h);
    var pub = el('p', 'publico', 'Conectando…'); pub.setAttribute('aria-live', 'polite'); c.appendChild(pub);
    var nomes = el('p', 'nomes', ''); c.appendChild(nomes);
    var lista = el('ol', ''); lista.setAttribute('aria-label', 'Comentários'); lista.setAttribute('aria-live', 'polite'); lista.tabIndex = 0; c.appendChild(lista);
    var rodape = el('div', 'rodape'); c.appendChild(rodape);
    st.caixa = { raiz: c, pub: pub, nomes: nomes, lista: lista, rodape: rodape };
    montarRodape();
    var aba = document.getElementById('aba-chat'), alvo = document.querySelector('.lances-caixa');
    if (aba) { aba.appendChild(c); if (window.LigaAbas) window.LigaAbas.liberar('aba-chat'); } // tela de abas: o chat ganha a aba dele
    else if (alvo && alvo.parentNode) alvo.parentNode.insertBefore(c, alvo.nextSibling); else document.body.appendChild(c);
    return st.caixa;
  }

  function montarRodape() {
    var r = st.caixa.rodape; r.textContent = '';
    if (!codigo()) { r.appendChild(el('p', 'nomes', 'Pra comentar, entre com o seu código no painel da liga. Pra só assistir, não precisa de nada.')); return; }
    var f = el('form'); var rot = el('label', 'sr-only', 'Seu comentário'); rot.htmlFor = 'in-chat-vivo';
    var inp = el('input'); inp.id = 'in-chat-vivo'; inp.maxLength = 200; inp.autocomplete = 'off'; inp.placeholder = 'Comentar…';
    var bt = el('button', '', 'Enviar'); bt.type = 'submit';
    var aviso = el('p', 'nomes', ''); aviso.setAttribute('role', 'status');
    f.appendChild(rot); f.appendChild(inp); f.appendChild(bt); r.appendChild(f); r.appendChild(aviso);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); var t = inp.value.trim(); if (!t) return;
      bt.disabled = true;
      pedir('chat', { texto: t }).then(function () { inp.value = ''; aviso.textContent = ''; })
        .catch(function (e) { aviso.textContent = e.message; })
        .then(function () { bt.disabled = false; inp.focus(); });
    });
  }

  function botaoApagar(li) {
    if (li.querySelector('button')) return;
    var x = el('button', '', 'Apagar'); x.type = 'button'; x.setAttribute('aria-label', 'Apagar comentário de ' + li.dataset.quem);
    x.addEventListener('click', function () { pedir('chat', { apagar: Number(li.dataset.id) }).catch(function () {}); });
    li.appendChild(document.createTextNode(' ')); li.appendChild(x);
  }
  function addMsg(m) {
    if (!m || st.ids[m.id]) return; st.ids[m.id] = true;
    var li = el('li', m.admin ? 'adm' : ''); li.dataset.id = m.id;
    li.appendChild(el('b', '', (m.quem || '?') + (m.admin ? ' (organizador)' : '') + ':'));
    li.appendChild(document.createTextNode(m.texto || ''));
    var hh = hora(m.quando); if (hh) li.appendChild(el('span', 'nomes', ' ' + hh));
    li.dataset.quem = m.quem || '';
    if (st.admin) botaoApagar(li);
    var L = st.caixa.lista, embaixo = L.scrollTop + L.clientHeight >= L.scrollHeight - 30;
    L.appendChild(li); while (L.children.length > 100) L.removeChild(L.firstChild);
    if (embaixo) L.scrollTop = L.scrollHeight;
  }

  function avisarPresenca() {
    if (!codigo() || !st.base) return;
    pedir('presenca', {}).then(function (j) {
      if (j && j.admin && !st.admin) { st.admin = true; [].forEach.call(st.caixa.lista.children, botaoApagar); }
    }).catch(function () {});
  }

  function ligar(es, base) {
    st.base = base; st.es = es; montarCaixa();
    es.addEventListener('publico', function (e) {
      var d = JSON.parse(e.data); var n = d.assistindo || 0;
      st.caixa.pub.textContent = n === 1 ? '1 pessoa assistindo' : n + ' pessoas assistindo';
      st.caixa.nomes.textContent = d.nomes && d.nomes.length ? 'Da liga: ' + d.nomes.join(', ') : '';
    });
    es.addEventListener('chat-historico', function (e) { st.ids = {}; st.caixa.lista.textContent = ''; (JSON.parse(e.data) || []).forEach(addMsg); });
    es.addEventListener('chat', function (e) { addMsg(JSON.parse(e.data)); });
    es.addEventListener('chat-apagar', function (e) {
      var d = JSON.parse(e.data), li = st.caixa.lista.querySelector('li[data-id="' + Number(d.id) + '"]'); if (li) li.remove();
    });
    clearInterval(st.timer); avisarPresenca(); st.timer = setInterval(avisarPresenca, 30000);
  }

  window.LigaChatVivo = { ligar: ligar };
})();
