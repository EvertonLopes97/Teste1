/*
 * Liga HubLab RP: estúdio de narração do Everton (gravar-narracao.html).
 * Mostra as falas uma a uma; ele grava pelo microfone na sequência. Cada gravação fica guardada neste aparelho
 * (IndexedDB) e, quando ele escolhe a pasta audio/narracao do projeto, vira arquivo lá junto com o manifesto.js
 * que o jogo lê (vozgravada.js). Nada sai do computador: sem servidor, sem internet, sem IA.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var BASE = window.LigaFalasNarracao || { nomes: {}, falas: [] };
  var CHAVE_EXTRAS = 'ligaHubLab.narracaoExtras', CHAVE_POS = 'ligaHubLab.narracaoPos';

  // ---------- lista de falas: base + nomes dos times da liga salva + as que ele acrescentar ----------
  function ler(k, padrao) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? padrao : v; } catch (e) { return padrao; } }
  function gravarLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem espaço: segue */ } }
  function slug(t) { return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'x'; }
  function timesDaLiga() {
    var l = ler('ligaHubLab.liga', null), r = [];
    if (l && l.ordem && l.clubes) l.ordem.forEach(function (s) { var c = l.clubes[s]; if (c) r.push({ sigla: s, nome: c.nome }); });
    return r;
  }
  var MODELOS_TIME = [
    ['nome_time', '{nome}'],
    ['gol_time', 'Gol do {nome}!'], ['gol_time', 'É do {nome}! É do {nome}!'],
    ['escanteio_time', 'Escanteio pro {nome}.'],
    ['penalti_time', 'Pênalti pro {nome}!'],
    ['vitoria_time', 'Acabou! Vitória do {nome}!']
  ];
  var NOMES_TIME = { nome_time: 'Nome do time', gol_time: 'Gol do time', escanteio_time: 'Escanteio do time', penalti_time: 'Pênalti do time', vitoria_time: 'Vitória do time' };
  function falasDosTimes() {
    var r = [];
    timesDaLiga().forEach(function (t) {
      var n = {};
      MODELOS_TIME.forEach(function (m) {
        n[m[0]] = (n[m[0]] || 0) + 1;
        r.push({ id: m[0] + '-' + slug(t.sigla) + '-' + n[m[0]], grupo: m[0] + ':' + t.sigla, texto: m[1].replace(/\{nome\}/g, t.nome), time: t.nome });
      });
    });
    return r;
  }
  function todasAsFalas() { return BASE.falas.concat(falasDosTimes(), ler(CHAVE_EXTRAS, [])); }
  function nomeGrupo(g) {
    var p = g.split(':');
    if (p.length > 1) return (NOMES_TIME[p[0]] || (p[0] === 'patro' ? 'Patrocínio' : p[0])) + ': ' + p.slice(1).join(':');
    return BASE.nomes[g] || g;
  }

  // ---------- onde guarda: IndexedDB (no aparelho) e, se ele escolher, a pasta do projeto ----------
  var memoria = {}, db = null, pasta = null;
  function abrirBanco(cb) {
    if (!window.indexedDB) return cb();
    var req; try { req = indexedDB.open('ligaHubLabNarracao', 1); } catch (e) { return cb(); }
    req.onupgradeneeded = function () { req.result.createObjectStore('falas'); };
    req.onsuccess = function () {
      db = req.result;
      var st = db.transaction('falas').objectStore('falas'), cur = st.openCursor();
      cur.onsuccess = function () { var c = cur.result; if (c) { memoria[c.key] = c.value; c.continue(); } else cb(); };
      cur.onerror = function () { cb(); };
    };
    req.onerror = function () { cb(); };
  }
  function guardar(id, reg) {
    memoria[id] = reg;
    if (db) try { db.transaction('falas', 'readwrite').objectStore('falas').put(reg, id); } catch (e) { /* segue só na memória */ }
  }
  function apagar(id) {
    delete memoria[id];
    if (db) try { db.transaction('falas', 'readwrite').objectStore('falas').delete(id); } catch (e) { /* ok */ }
  }
  function extensao(tipo) { return /mp4|aac|m4a/.test(tipo) ? '.m4a' : /ogg/.test(tipo) ? '.ogg' : /wav/.test(tipo) ? '.wav' : '.webm'; }
  function nomeArquivo(f, reg) { return 'gravada-' + slug(f.id) + extensao(reg.tipo); }
  function manifestoJS() {
    var grupos = {};
    todasAsFalas().forEach(function (f) {
      var reg = memoria[f.id]; if (!reg) return;
      (grupos[f.grupo] = grupos[f.grupo] || []).push({ arq: nomeArquivo(f, reg), texto: f.texto });
    });
    return '/* Gravado por Everton em gravar-narracao.html (' + new Date().toLocaleString('pt-BR') + '). Grave de novo por lá; não precisa editar. */\n' +
      'window.LigaVozManifesto = ' + JSON.stringify({ pasta: 'audio/narracao/', grupos: grupos }, null, 1) + ';\n';
  }
  function escreverNaPasta(nome, conteudo) {
    if (!pasta) return Promise.resolve(false);
    return pasta.getFileHandle(nome, { create: true }).then(function (fh) { return fh.createWritable(); })
      .then(function (w) { return w.write(conteudo).then(function () { return w.close(); }); }).then(function () { return true; });
  }
  function salvarTudoNaPasta() {
    if (!pasta) return Promise.resolve(0);
    var n = 0, fila = Promise.resolve();
    todasAsFalas().forEach(function (f) {
      var reg = memoria[f.id]; if (!reg) return;
      fila = fila.then(function () { return escreverNaPasta(nomeArquivo(f, reg), reg.blob); }).then(function () { n++; });
    });
    return fila.then(function () { return escreverNaPasta('manifesto.js', manifestoJS()); }).then(function () { return n; });
  }
  function baixar(nome, blob) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  // ---------- tela ----------
  var lista = [], pos = 0, filtro = 'faltam', gravador = null, pedacos = [], inicioGrav = 0, cronometro = null, tocando = null, fluxo = null;
  function aviso(t, erro) { var a = $('aviso'); a.textContent = t; a.className = erro ? 'erro' : ''; }
  function montarLista() {
    var todas = todasAsFalas();
    lista = todas.filter(function (f) {
      if (filtro === 'faltam') return !memoria[f.id];
      if (filtro === 'feitas') return !!memoria[f.id];
      if (filtro === 'times') return f.grupo.indexOf(':') > 0 && f.grupo.indexOf('patro:') !== 0;
      return true;
    });
    var feitas = todas.filter(function (f) { return memoria[f.id]; }).length;
    $('progresso').textContent = feitas + ' de ' + todas.length + ' gravadas';
    $('barra').style.width = (todas.length ? Math.round(feitas * 100 / todas.length) : 0) + '%';
    if (pos >= lista.length) pos = Math.max(0, lista.length - 1);
  }
  function atual() { return lista[pos] || null; }
  function mostrar() {
    montarLista();
    var f = atual();
    $('grupo').textContent = f ? nomeGrupo(f.grupo) : '';
    $('texto').textContent = f ? f.texto : (filtro === 'faltam' ? 'Tudo gravado! Salve na pasta do projeto pra usar no jogo.' : 'Nada aqui.');
    $('posicao').textContent = f ? 'Fala ' + (pos + 1) + ' de ' + lista.length : '';
    var reg = f && memoria[f.id];
    $('estado').textContent = reg ? 'Gravada (' + (reg.dur / 1000).toFixed(1) + ' s)' : f ? 'Ainda não gravada' : '';
    $('btn-ouvir').disabled = !reg; $('btn-apagar').disabled = !reg;
    $('btn-gravar').disabled = !f;
    $('btn-voltar').disabled = pos <= 0; $('btn-pular').disabled = !f || pos >= lista.length - 1;
    gravarLocal(CHAVE_POS, f ? f.id : '');
  }
  function irPara(id) { montarLista(); for (var i = 0; i < lista.length; i++) if (lista[i].id === id) { pos = i; return; } }

  function pedirMicrofone() {
    if (fluxo) return Promise.resolve(fluxo);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('sem microfone'));
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }).then(function (s) { fluxo = s; return s; });
  }
  function gravando() { return gravador && gravador.state === 'recording'; }
  function comecar() {
    var f = atual(); if (!f || gravando()) return;
    pedirMicrofone().then(function (s) {
      if (!window.MediaRecorder) throw new Error('sem gravador');
      pedacos = [];
      var tipo = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'].filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0];
      gravador = tipo ? new MediaRecorder(s, { mimeType: tipo }) : new MediaRecorder(s);
      var alvo = f;
      gravador.ondataavailable = function (e) { if (e.data && e.data.size) pedacos.push(e.data); };
      gravador.onstop = function () { terminou(alvo); };
      gravador.start();
      inicioGrav = Date.now();
      $('btn-gravar').textContent = '■ Parar'; $('btn-gravar').classList.add('gravando'); $('cartao-fala').classList.add('gravando');
      cronometro = setInterval(function () { $('estado').textContent = '● Gravando ' + ((Date.now() - inicioGrav) / 1000).toFixed(1) + ' s'; }, 100);
      aviso('Gravando. Fale e aperte Parar (ou espaço).');
    }).catch(function () { aviso('Não deu pra usar o microfone. Libere o microfone pra esta página no navegador e tente de novo.', true); });
  }
  function parar() { if (gravando()) gravador.stop(); }
  function terminou(f) {
    clearInterval(cronometro);
    $('btn-gravar').textContent = '● Gravar'; $('btn-gravar').classList.remove('gravando'); $('cartao-fala').classList.remove('gravando');
    var tipo = (gravador && gravador.mimeType) || (pedacos[0] && pedacos[0].type) || 'audio/webm';
    var blob = new Blob(pedacos, { type: tipo }), dur = Date.now() - inicioGrav;
    if (!blob.size || dur < 250) { aviso('Ficou curto demais. Grave de novo.', true); return mostrar(); }
    var reg = { blob: blob, tipo: tipo, dur: dur, quando: Date.now() };
    guardar(f.id, reg);
    var salvar = pasta ? escreverNaPasta(nomeArquivo(f, reg), blob).then(function () { return escreverNaPasta('manifesto.js', manifestoJS()); }) : Promise.resolve();
    salvar.then(function () { aviso('Fala gravada' + (pasta ? ' e salva na pasta.' : '. Quando terminar, salve na pasta do projeto.')); })
      .catch(function () { aviso('Gravei aqui, mas não consegui escrever na pasta. Escolha a pasta de novo.', true); });
    var id = f.id;
    if ($('ck-avancar').checked) {
      montarLista(); // a feita some do filtro "faltam": a próxima cai no mesmo lugar
      if (filtro !== 'faltam') { irPara(id); if (pos < lista.length - 1) pos++; }
    }
    mostrar();
    if ($('ck-ouvir').checked) ouvir(id);
  }
  function ouvir(id) {
    var reg = memoria[id || (atual() && atual().id)]; if (!reg) return;
    if (tocando) { try { tocando.pause(); } catch (e) { /* ok */ } }
    try { tocando = new Audio(URL.createObjectURL(reg.blob)); var p = tocando.play(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* sem áudio */ }
  }

  function escolherPasta() {
    if (!window.showDirectoryPicker) return aviso('Este navegador não deixa escolher pasta. Use o Chrome ou o Edge no PC, ou baixe os arquivos.', true);
    window.showDirectoryPicker({ id: 'narracao', mode: 'readwrite' }).then(function (d) {
      // se ele escolheu a pasta do projeto, entra em audio/narracao sozinho
      if (d.name === 'narracao') return d;
      return d.getDirectoryHandle('audio', { create: true }).then(function (a) { return a.getDirectoryHandle('narracao', { create: true }); });
    }).then(function (d) {
      pasta = d; $('pasta').textContent = 'Salvando em: …/audio/narracao';
      return salvarTudoNaPasta();
    }).then(function (n) { aviso(n + ' falas salvas na pasta, com o manifesto do jogo. Abra o jogo e ligue a narração.'); })
      .catch(function (e) { if (e && e.name === 'AbortError') return; aviso('Não consegui usar essa pasta.', true); });
  }
  function baixarTudo() {
    var n = 0;
    todasAsFalas().forEach(function (f) { var reg = memoria[f.id]; if (reg) { baixar(nomeArquivo(f, reg), reg.blob); n++; } });
    baixar('manifesto.js', new Blob([manifestoJS()], { type: 'text/javascript' }));
    aviso(n + ' falas e o manifesto.js baixados. Coloque todos em audio/narracao, na pasta do projeto.');
  }
  function acrescentar() {
    var t = $('in-nova').value.replace(/[<>]/g, '').trim().slice(0, 140), g = $('sel-novo-grupo').value;
    if (t.length < 2) return aviso('Escreva a fala nova.', true);
    var ex = ler(CHAVE_EXTRAS, []);
    var f = { id: 'minha-' + slug(g) + '-' + Date.now().toString(36), grupo: g, texto: t };
    ex.push(f); gravarLocal(CHAVE_EXTRAS, ex);
    $('in-nova').value = '';
    filtro = 'faltam'; $('sel-filtro').value = 'faltam'; irPara(f.id); mostrar();
    aviso('Fala nova na lista. Pode gravar.');
  }

  function iniciar() {
    var grupos = {}; todasAsFalas().forEach(function (f) { grupos[f.grupo] = 1; });
    Object.keys(grupos).forEach(function (g) { var o = document.createElement('option'); o.value = g; o.textContent = nomeGrupo(g); $('sel-novo-grupo').appendChild(o); });
    $('btn-gravar').onclick = function () { gravando() ? parar() : comecar(); };
    $('btn-ouvir').onclick = function () { ouvir(); };
    $('btn-apagar').onclick = function () { var f = atual(); if (f && window.confirm('Apagar a gravação desta fala?')) { apagar(f.id); mostrar(); } };
    $('btn-voltar').onclick = function () { if (pos > 0) { pos--; mostrar(); } };
    $('btn-pular').onclick = function () { if (pos < lista.length - 1) { pos++; mostrar(); } };
    $('sel-filtro').onchange = function () { var f = atual(); filtro = this.value; if (f) irPara(f.id); else pos = 0; mostrar(); };
    $('btn-pasta').onclick = escolherPasta;
    $('btn-baixar').onclick = baixarTudo;
    $('btn-acrescentar').onclick = acrescentar;
    if (!window.showDirectoryPicker) $('btn-pasta').hidden = true;
    document.addEventListener('keydown', function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
      if (e.code === 'Space') { e.preventDefault(); $('btn-gravar').click(); }
      else if (e.key === 'ArrowRight') $('btn-pular').click();
      else if (e.key === 'ArrowLeft') $('btn-voltar').click();
      else if (e.key === 'Enter') $('btn-ouvir').click();
    });
    abrirBanco(function () { irPara(ler(CHAVE_POS, '')); mostrar(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.LigaEstudioNarracao = { _falas: todasAsFalas, _manifesto: manifestoJS, _memoria: memoria };
})();
