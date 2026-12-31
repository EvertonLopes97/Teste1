/*
 * Liga HubLab RP — página da partida (protótipo 0.1)
 * Script clássico: abre com dois cliques no index.html. O motor 3D (three.js) chega pelo
 * evento "three-pronto"; sem internet a página continua funcionando com as bolinhas.
 */
(function () {
  'use strict';
  var Sim = window.LigaSim, LT = window.LigaTimes;
  var $ = function (id) { return document.getElementById(id); };
  var agora = function () { return performance.now(); };
  var reduzMov = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ===================== preferências =====================
  var PREF_PADRAO = { anuncios: 'importantes', voz: false, vozPatro: true, vozVel: 1.1, sons: true, bolaSonora: false, contraste: false,
                      textoGrande: false, menosMov: reduzMov, atalhos: true, cartoes: 'todos', emCima: 'destaque', visao: '3d', camera: 'tv',
                      ceu: 'noite', efeitos: 'completo' };
  var pref = (function () {
    try { return Object.assign({}, PREF_PADRAO, JSON.parse(localStorage.getItem('ligaHubLab.pref') || '{}')); }
    catch (e) { return Object.assign({}, PREF_PADRAO); }
  })();
  (function () { // com a voz gravada pronta, a narração já começa ligada (até você desligar)
    var salvo = {}; try { salvo = JSON.parse(localStorage.getItem('ligaHubLab.pref') || '{}'); } catch (e) { /* sem acesso */ }
    if (window.LigaVozManifesto && !('voz' in salvo)) pref.voz = true;
    // 07/12: o padrão passou a ser nome e foto só em quem está com a bola e nos criados pela torcida
    if (!salvo.prefV2) { if (!salvo.emCima || salvo.emCima === 'nome') pref.emCima = 'destaque'; pref.prefV2 = 1; try { localStorage.setItem('ligaHubLab.pref', JSON.stringify(pref)); } catch (e) { /* sem espaço */ } }
  })();
  function salvarPref() { try { localStorage.setItem('ligaHubLab.pref', JSON.stringify(pref)); } catch (e) { /* sem espaço */ } }

  var params = new URLSearchParams(location.search);
  if (params.get('visao') === '2d' || params.get('visao') === 'bolinhas') pref.visao = '2d';
  if (params.get('visao') === '3d') pref.visao = '3d';
  if (params.get('contraste') === '1') pref.contraste = true;
  if (params.get('narracao') === '1') pref.voz = true;
  if (params.get('camera')) pref.camera = params.get('camera');

  // ===================== estado =====================
  var app = {
    modo: 'local', partida: null, info: null, rodando: false, comecou: false, vel: 1, acum: 0, ultimoT: 0,
    fA: null, fB: null, fila: [], vistos: 0, framesVivo: [], bufferVivo: [], placar: [0, 0],
    extras: [], artes: {}, v3d: null, v2d: null, legenda: '', legendaAte: 0, tituloExtra: '',
    ultimoGol: null, golsLista: [], gravando: null, replay: null, es: null, servidor: '', ultimoAria: 0, ultimaSituacao: 0,
    proxBola: 0, fimAnunciado: false,
    eventosTodos: [], pausaAte: 0, entrevista: null, subAte: 0, intervaloSeg: 300, proxNotas: 0, proxPatro: 0, patroIdx: 0, ultimaVozPasse: 0, minutoPatro: -1
  };
  // patrocinadores DA LIGA (provisórios, trocar quando o Everton fechar): placas, faixa e narração
  function patroConfig() { return window.LIGA_PATROCINIOS_CONFIG || []; }
  // números das camisas de quem sai e de quem entra (procura no time todo, titulares e reservas)
  // gols, assistências e cartões de cada jogador na partida: viram ícones na frente do nome (placa em cima da cabeça)
  function anotarMarca(ev) {
    if (!app.marcas) app.marcas = {};
    function m(id) { return app.marcas[id] || (app.marcas[id] = { gols: 0, assist: 0, amar: 0, verm: 0 }); }
    if (ev.tipo === 'gol') {
      var feito = false;
      if (ev.id && !ev.contra) { m(ev.id).gols++; feito = true; }
      if (ev.assistId) { m(ev.assistId).assist++; feito = true; }
      return feito;
    }
    if (ev.tipo === 'cartao' && ev.id) {
      if (ev.cor === 'vermelho') m(ev.id).verm = 1; else m(ev.id).amar++;
      return true;
    }
    return false;
  }
  function iconeLanceEl(tipo) {
    var c = document.createElement('canvas'); c.width = 44; c.height = 44; c.className = 'lance-ico'; c.setAttribute('aria-hidden', 'true');
    if (window.LigaSimbolo) window.LigaSimbolo.iconeLance(c.getContext('2d'), tipo, 2, 22, 40);
    return c;
  }
  function numerosDaTroca(ev) {
    var Tm = app.info && app.info.times && app.info.times[ev.time]; if (!Tm) return { time: ev.time };
    var todos = [].concat(Tm.escalacao || [], Tm.reservas || [], Tm.saíram || []);
    function num(nome) { for (var i = 0; i < todos.length; i++) if (todos[i] && todos[i].nome === nome) return todos[i].numero; return ''; }
    var jEntra = null; for (var i = 0; i < todos.length; i++) if (todos[i] && todos[i].nome === ev.outro) { jEntra = todos[i]; break; }
    return { time: ev.time, sai: num(ev.nome), entra: num(ev.outro), jEntra: jEntra };
  }
  function patroFaixa(nome) { var c = patroConfig().filter(function (x) { return x.nome === nome; })[0]; return c && c.faixa ? c.faixa : nome; }
  function patrocinios() { return window.LIGA_PATROCINIOS && window.LIGA_PATROCINIOS.length ? window.LIGA_PATROCINIOS : ['Seu anúncio aqui', 'Patrocinador oficial', 'HubLab Agency']; }

  // ===================== anúncios (leitor de tela) =====================
  var polido = { ultimo: 0, pendente: '', timer: 0 };
  function anunciar(texto, urgente) {
    if (!texto) return;
    if (urgente) {
      var u = $('anuncio-urgente'); u.textContent = '';
      setTimeout(function () { u.textContent = texto; }, 60);
      return;
    }
    var t = agora();
    if (t - polido.ultimo > 2500) {
      polido.ultimo = t; var p = $('anuncio-polido'); p.textContent = '';
      setTimeout(function () { p.textContent = texto; }, 60);
    } else {
      polido.pendente = texto;
      if (!polido.timer) polido.timer = setTimeout(function () {
        polido.timer = 0; var x = polido.pendente; polido.pendente = ''; if (x) anunciar(x, false);
      }, 2600 - (t - polido.ultimo));
    }
  }
  function deveAnunciar(prio) {
    var nivel = { todos: 1, importantes: 2, gols: 3, nenhum: 99 }[pref.anuncios] || 2;
    return prio >= nivel;
  }

  // ===================== voz =====================
  var Voz = {
    voz: null,
    escolher: function () {
      if (!window.speechSynthesis) return;
      var vs = speechSynthesis.getVoices();
      var br = vs.filter(function (v) { return /^pt[-_]BR/i.test(v.lang); }), pt = br.length ? br : vs.filter(function (v) { return /^pt/i.test(v.lang); });
      // a voz mais natural primeiro (Edge: "Natural"/"Online"; Chrome: Google); narrador masculino quando der pra saber
      var nota = function (v) { var n = v.name || '', x = 0; if (/natural|neural|online/i.test(n)) x += 6; if (/google/i.test(n)) x += 3;
        if (/ant[ôo]nio|daniel|donato|f[áa]bio|j[úu]lio|humberto|val[ée]rio|nicolau|\bmale\b/i.test(n)) x += 2; if (!v.localService) x += 1; return x; };
      Voz.voz = pt.slice().sort(function (a, b) { return nota(b) - nota(a); })[0] || null;
    },
    falar: function (texto, prio, forcar, patro) {
      // patrocínio: fala mesmo com a narração desligada (opção "Ouvir os patrocinadores", ligada de fábrica) e entra na fila, sem ser engolido
      if ((!pref.voz && !forcar && !(patro && pref.vozPatro)) || !window.speechSynthesis || !texto) return;
      if (prio >= 3 || forcar) speechSynthesis.cancel();
      else if (speechSynthesis.speaking || speechSynthesis.pending) { if (prio < 2) return; }
      var u = new SpeechSynthesisUtterance(texto);
      u.lang = 'pt-BR'; if (Voz.voz) u.voice = Voz.voz; u.rate = pref.vozVel;
      speechSynthesis.speak(u);
    }
  };
  if (window.speechSynthesis) { Voz.escolher(); speechSynthesis.onvoiceschanged = Voz.escolher; }
  // patrocínio: a gravação com o NOME do patrocinador, se você gravou; senão a voz do aparelho fala o nome (a gravação genérica não diz o nome)
  function falarPatrocinio(texto, nome, semente) {
    var VG = window.LigaVozGravada;
    if (pref.voz && VG && VG.pronto() && VG.tem && VG.tem('patro:' + nome) && VG.tocar(['patro:' + nome], semente, 2)) return;
    Voz.falar(texto, 2, false, true);
  }
  // voz GRAVADA (a sua, do VoiceStudio): cobre os lances principais; o resto segue na voz do aparelho
  function vozGravada(grupos, semente, prio) {
    if (!pref.voz || !window.LigaVozGravada || !window.LigaVozGravada.pronto() || !grupos.length) return false;
    return window.LigaVozGravada.tocar(grupos, semente, prio);
  }

  // ===================== sons (Web Audio, sem arquivos) =====================
  var Som = {
    ctx: null, mestre: null, destRec: null,
    garantir: function () {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!Som.ctx) {
        Som.ctx = new AC(); Som.mestre = Som.ctx.createGain(); Som.mestre.gain.value = 0.55;
        Som.mestre.connect(Som.ctx.destination);
      }
      if (Som.ctx.state === 'suspended') Som.ctx.resume();
      return true;
    },
    tom: function (freq, dur, tipo, vol, pan, atraso) {
      if (!Som.ctx) return;
      var c = Som.ctx, t0 = c.currentTime + (atraso || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = tipo || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var saida = g;
      if (c.createStereoPanner) { var p = c.createStereoPanner(); p.pan.value = clamp(pan || 0, -1, 1); g.connect(p); saida = p; }
      o.connect(g); saida.connect(Som.mestre); o.start(t0); o.stop(t0 + dur + 0.05);
    },
    ruido: function (dur, vol, f1, f2) {
      if (!Som.ctx) return;
      var c = Som.ctx, n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = c.createBufferSource(); s.buffer = buf;
      var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(f1, c.currentTime); f.frequency.linearRampToValueAtTime(f2, c.currentTime + dur);
      var g = c.createGain(); g.gain.value = vol;
      s.connect(f); f.connect(g); g.connect(Som.mestre); s.start();
    },
    // apito de juiz (de bolinha): tom agudo com o trinado rápido da bolinha e um sopro por baixo
    trinado: function (dur, atraso, vol) {
      if (!Som.ctx) return;
      var c = Som.ctx, t0 = c.currentTime + (atraso || 0), v = vol || 0.09;
      var o = c.createOscillator(), lfo = c.createOscillator(), prof = c.createGain(), g = c.createGain(), am = c.createGain(), lfoA = c.createGain();
      o.type = 'sine'; o.frequency.value = 3150;
      lfo.type = 'sine'; lfo.frequency.value = 34; prof.gain.value = 190; lfo.connect(prof); prof.connect(o.frequency);
      lfoA.gain.value = 0.35; lfo.connect(lfoA); am.gain.value = 0.65; lfoA.connect(am.gain);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.025);
      g.gain.setValueAtTime(v, t0 + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(am); am.connect(g); g.connect(Som.mestre);
      o.start(t0); lfo.start(t0); o.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
      // sopro
      var n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      var src = c.createBufferSource(), f = c.createBiquadFilter(), gs = c.createGain();
      src.buffer = buf; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 4;
      gs.gain.setValueAtTime(0.0001, t0); gs.gain.exponentialRampToValueAtTime(v * 0.5, t0 + 0.02); gs.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(gs); gs.connect(Som.mestre); src.start(t0);
    },
    apitoCurto: function () { if (!pref.sons || !Som.garantir()) return; Som.trinado(0.32, 0, 0.08); },
    apito: function () { if (!pref.sons || !Som.garantir()) return; Som.trinado(0.28, 0, 0.09); Som.trinado(0.9, 0.42, 0.09); },
    apitoFim: function () { if (!pref.sons || !Som.garantir()) return; Som.trinado(0.3, 0, 0.09); Som.trinado(0.3, 0.45, 0.09); Som.trinado(1.1, 0.9, 0.09); },
    // torcida: um murmúrio que não para (ruído filtrado em loop) e ondas por cima (uuuh no lance, explosão no gol)
    torc: null,
    torcida: function (liga) {
      if (!liga) {
        if (Som.torc) { var c0 = Som.ctx, tt = Som.torc; tt.g.gain.cancelScheduledValues(c0.currentTime); tt.g.gain.setTargetAtTime(0.0001, c0.currentTime, 0.6);
          setTimeout(function () { try { tt.src.stop(); tt.src2.stop(); tt.lfo.stop(); } catch (e) { /* já parou */ } }, 3000); Som.torc = null; }
        return;
      }
      if (Som.torc || !pref.sons || !Som.garantir()) return;
      var c = Som.ctx, seg = 4, n = c.sampleRate * seg, buf = c.createBuffer(2, n, c.sampleRate);
      for (var ch = 0; ch < 2; ch++) { // ruído rosado: soa como muita gente longe, não como chiado
        var d = buf.getChannelData(ch), b0 = 0, b1 = 0, b2 = 0;
        for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2) * 0.9; }
        for (var k = 0; k < 2000; k++) { var a = k / 2000; d[k] = d[k] * a + d[n - 2000 + k] * (1 - a); } // emenda sem estalo
      }
      var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
      var bp = c.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 520; bp.gain.value = 7; bp.Q.value = 0.8;
      // vozes: o mesmo ruído com filtro de vogal ("ôôô"), que sobe junto nas ondas
      var src2 = c.createBufferSource(); src2.buffer = buf; src2.loop = true; src2.playbackRate.value = 0.93;
      var vo = c.createBiquadFilter(); vo.type = 'bandpass'; vo.frequency.value = 420; vo.Q.value = 6;
      var gv = c.createGain(); gv.gain.value = 0.0001;
      var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 0.035; // a massa respira
      var g = c.createGain(); g.gain.value = 0.0001;
      lfo.connect(lg); lg.connect(g.gain);
      src.connect(lp); lp.connect(bp); bp.connect(g); src2.connect(vo); vo.connect(gv); gv.connect(g); g.connect(Som.mestre);
      src.start(); src2.start(); lfo.start();
      Som.torc = { src: src, src2: src2, lfo: lfo, g: g, gv: gv, base: 0.16 };
      g.gain.setTargetAtTime(Som.torc.base, c.currentTime, 1.2);
    },
    torcidaBase: function (v) { // quanto a torcida faz de barulho parada (sobe com a bola perto do gol)
      var t = Som.torc; if (!t || Math.abs(t.base - v) < 0.01 || Som.ctx.currentTime < (t.ondaAte || 0)) return;
      t.base = v; t.g.gain.setTargetAtTime(v, Som.ctx.currentTime, 0.9);
    },
    torcidaOnda: function (pico, dur, vozes) { // uuuh, explosão do gol, vaia na falta
      var t = Som.torc; if (!t) return;
      var c = Som.ctx, a = c.currentTime;
      t.g.gain.cancelScheduledValues(a); t.g.gain.setTargetAtTime(pico, a, 0.12); t.g.gain.setTargetAtTime(t.base, a + dur, dur / 3);
      t.gv.gain.cancelScheduledValues(a); t.gv.gain.setTargetAtTime(vozes || 0.0001, a, 0.2); t.gv.gain.setTargetAtTime(0.0001, a + dur, dur / 3);
      t.ondaAte = a + dur;
    },
    chute: function (pan) { if (!pref.sons || !Som.garantir()) return; Som.tom(110, 0.12, 'sine', 0.35, pan); },
    gol: function () {
      if (!pref.sons || !Som.garantir()) return;
      Som.torcidaOnda(0.75, 7, 2.2);
      Som.ruido(2.2, 0.5, 600, 1800);
      Som.tom(523, 0.5, 'triangle', 0.12); Som.tom(659, 0.5, 'triangle', 0.12, 0, 0.15); Som.tom(784, 0.9, 'triangle', 0.12, 0, 0.3);
    },
    bola: function (pan, agudo, livre) {
      if (!Som.garantir()) return;
      Som.tom(livre ? 660 : (agudo ? 880 : 330), 0.06, livre ? 'triangle' : 'sine', 0.12, pan);
    }
  };

  // o navegador só deixa tocar som depois de um toque na página; no jogo ao vivo que começa sozinho no horário,
  // aparece um botão pra ligar o som (some no primeiro toque em qualquer lugar)
  function destravarSom() {
    if (!pref.sons || !Som.garantir()) return;
    var b = document.getElementById('btn-ligar-som'); if (b && Som.ctx.state === 'running') b.remove();
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, destravarSom, true); });
  function pedirSomSePreciso() {
    if (!pref.sons || (Som.ctx && Som.ctx.state === 'running') || document.getElementById('btn-ligar-som')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'btn-ligar-som'; b.className = 'botao principal';
    b.textContent = 'Ligar o som do estádio';
    b.style.cssText = 'position:fixed;left:50%;bottom:1.2rem;transform:translateX(-50%);z-index:50';
    b.addEventListener('click', function () { destravarSom(); if (Som.ctx && Som.ctx.state === 'running') b.remove(); });
    document.body.appendChild(b);
  }

  // ===================== imagens e cartões dos jogadores =====================
  var TONS_PELE = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#ffdbac'];
  function iniciais(nome) {
    var p = String(nome).trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : (p[0][1] || ''))).toUpperCase();
  }
  function corTexto(hex) {
    var h = String(hex).replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#000' : '#fff';
  }
  function imagemValida(url) {
    url = String(url || '').trim();
    if (!url) return '';
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url)) return url;
    if (/^https:\/\//i.test(url)) return url;
    if (/^blob:/i.test(url)) return url;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^\/\//.test(url)) return url; // caminho relativo do próprio site
    return '';
  }
  var cacheImg = {};
  function carregarImg(url) {
    url = imagemValida(url);
    if (!url) return Promise.resolve(null);
    if (cacheImg[url]) return cacheImg[url];
    cacheImg[url] = new Promise(function (res) {
      var im = new Image(), feito = false;
      var fim = function (ok) {
        if (feito) return; feito = true;
        if (!ok) return res(null);
        try { // a imagem não pode "sujar" o canvas, senão a gravação e o card não funcionam
          var t = document.createElement('canvas'); t.width = t.height = 2;
          var c = t.getContext('2d'); c.drawImage(im, 0, 0, 2, 2); c.getImageData(0, 0, 1, 1);
          res(im);
        } catch (e) { res(null); }
      };
      if (!/^data:|^blob:/i.test(url)) im.crossOrigin = 'anonymous';
      im.onload = function () { fim(true); }; im.onerror = function () { fim(false); };
      setTimeout(function () { fim(false); }, 9000);
      im.src = url;
    });
    return cacheImg[url];
  }
  function desenharCover(ctx, im, x, y, w, h, focoTopo) {
    var r = Math.max(w / im.width, h / im.height), sw = w / r, sh = h / r;
    var sx = (im.width - sw) / 2, sy = focoTopo ? Math.max(0, (im.height - sh) * 0.2) : (im.height - sh) / 2;
    ctx.drawImage(im, sx, sy, sw, sh, x, y, w, h);
  }
  function rostoCanvas(j, cores, im) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d');
    x.save(); x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.closePath(); x.clip();
    if (im) desenharCover(x, im, 6, 6, 116, 116, true);
    else {
      x.fillStyle = TONS_PELE[Sim.hashTexto(j.nome) % TONS_PELE.length]; x.fillRect(0, 0, 128, 128);
      x.fillStyle = cores.primaria; x.fillRect(0, 92, 128, 40);
      x.fillStyle = '#111'; x.font = 'bold 46px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(iniciais(j.nome), 64, 58);
    }
    x.restore();
    x.lineWidth = 8; x.strokeStyle = j.criado ? '#fbbf24' : cores.primaria;
    x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.stroke();
    return c;
  }
  function cartaoCanvas(j, cores, im) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 352;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 352); g.addColorStop(0, cores.primaria); g.addColorStop(1, '#0b0b0b');
    x.fillStyle = g; roundRect(x, 4, 4, 248, 344, 24); x.fill();
    x.lineWidth = j.criado ? 10 : 6; x.strokeStyle = j.criado ? '#fbbf24' : cores.secundaria; roundRect(x, 4, 4, 248, 344, 24); x.stroke();
    x.save(); roundRect(x, 24, 58, 208, 208, 16); x.clip();
    if (im) desenharCover(x, im, 24, 58, 208, 208, true);
    else { x.fillStyle = TONS_PELE[Sim.hashTexto(j.nome) % TONS_PELE.length]; x.fillRect(24, 58, 208, 208);
           x.fillStyle = '#111'; x.font = 'bold 84px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(iniciais(j.nome), 128, 162); }
    x.restore();
    x.fillStyle = corTexto(cores.primaria); x.font = 'bold 40px system-ui, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.fillText(String(j.numero || ''), 26, 46);
    x.font = 'bold 24px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText((j.ovr ? j.ovr + ' ' : '') + j.pos, 230, 44);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = 'bold ' + (j.nome.length > 14 ? 24 : 30) + 'px system-ui, sans-serif';
    x.fillText(j.nome.slice(0, 22), 128, 304);
    if (j.criado) { x.fillStyle = '#fbbf24'; x.font = 'bold 20px system-ui, sans-serif'; x.fillText('★ DA TORCIDA', 128, 334); }
    return c;
  }
  function roundRect(x, a, b, w, h, r) {
    x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }
  // arte de cada jogador em campo: rosto (128) e cartão (256x352). Começa com iniciais e troca quando a foto carrega.
  function prepararArtes(info, aoMudar) {
    info.times.forEach(function (T, t) {
      T.escalacao.concat(T.reservas).forEach(function (j) {
        var chave = j.id + '|' + j.img + '|' + t;
        if (app.artes[chave]) return;
        app.artes[chave] = { rosto: rostoCanvas(j, T.cores, null), cartao: cartaoCanvas(j, T.cores, null), versao: 0, img: null };
        if (j.img) carregarImg(j.img).then(function (im) {
          var a = app.artes[chave];
          if (!im) { if (j.criado) anunciar('Não deu pra usar a imagem de ' + j.nome + '. Ele entra com as iniciais.', false); return; }
          a.rosto = rostoCanvas(j, T.cores, im); a.cartao = cartaoCanvas(j, T.cores, im); a.img = im; a.versao++;
          if (aoMudar) aoMudar();
        });
      });
    });
  }
  function arteDe(t, s) {
    var T = app.info.times[t], j = T.escalacao[s];
    return app.artes[j.id + '|' + j.img + '|' + t];
  }

  // ===================== visão 2D (bolinhas) =====================
  function Visao2D(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.w = 0; this.h = 0; }
  Visao2D.prototype.redimensionar = function () {
    var r = this.canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(10, r.width * dpr); this.h = Math.max(10, r.height * dpr);
    this.canvas.width = this.w; this.canvas.height = this.h;
  };
  Visao2D.prototype.desenhar = function (f, info) {
    if (!f || !info) return;
    var c = this.ctx, C = info.campo, W = C.w, H = C.h, MW = W / 2, MH = H / 2, n = info.n;
    if (this.canvas.width !== this.w || !this.w) this.redimensionar();
    var esc = Math.min(this.w / (W + 6), this.h / (H + 6)), ox = this.w / 2, oy = this.h / 2;
    var X = function (x) { return ox + x * esc; }, Y = function (y) { return oy + y * esc; };
    var hc = pref.contraste;
    c.fillStyle = hc ? '#000' : '#0b3d1a'; c.fillRect(0, 0, this.w, this.h);
    if (!hc) for (var k = 0; k < 10; k++) { c.fillStyle = k % 2 ? '#1f7a35' : '#23853a'; c.fillRect(X(-MW + k * W / 10), Y(-MH), W / 10 * esc + 1, H * esc); }
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(hc ? 3 : 1.5, esc * 0.12);
    c.strokeRect(X(-MW), Y(-MH), W * esc, H * esc);
    c.beginPath(); c.moveTo(X(0), Y(-MH)); c.lineTo(X(0), Y(MH)); c.stroke();
    c.beginPath(); c.arc(X(0), Y(0), C.circulo * esc, 0, Math.PI * 2); c.stroke();
    [-1, 1].forEach(function (s) {
      var ah = Math.min(C.area * 1.22, MH);
      c.strokeRect(s < 0 ? X(-MW) : X(MW - C.area), Y(-ah), C.area * esc, ah * 2 * esc);
      c.lineWidth = Math.max(4, esc * 0.4); c.beginPath(); c.moveTo(X(s * MW), Y(-C.gol / 2)); c.lineTo(X(s * MW), Y(C.gol / 2)); c.stroke();
      c.lineWidth = Math.max(hc ? 3 : 1.5, esc * 0.12);
    });
    var raio = Math.max(9, esc * 1.05), fonte = Math.max(10, raio * 1.05);
    for (var i = 0; i < n * 2; i++) {
      var t = i < n ? 0 : 1, s = i % n, T = info.times[t], j = T.escalacao[s];
      var px = X(f[5 + i * 2]), py = Y(f[6 + i * 2]);
      var cor = hc ? (t === 0 ? '#ffd60a' : '#00e5ff') : T.cores.primaria;
      c.fillStyle = cor; c.strokeStyle = hc ? '#fff' : (t === 0 ? '#fff' : '#000'); c.lineWidth = Math.max(2, raio * 0.18);
      var a = arteDe(t, s), mostraFoto = j.criado && a && a.img;
      c.beginPath();
      if (t === 0) c.arc(px, py, raio, 0, Math.PI * 2); else c.rect(px - raio, py - raio, raio * 2, raio * 2);
      c.fill(); c.stroke();
      if (mostraFoto) {
        c.save(); c.beginPath();
        if (t === 0) c.arc(px, py, raio * 0.85, 0, Math.PI * 2); else c.rect(px - raio * 0.85, py - raio * 0.85, raio * 1.7, raio * 1.7);
        c.clip(); c.drawImage(a.rosto, px - raio, py - raio, raio * 2, raio * 2); c.restore();
      } else {
        c.fillStyle = hc ? '#000' : corTexto(cor); c.font = 'bold ' + fonte + 'px system-ui, sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(j.numero), px, py + 1);
      }
      if (j.criado) { c.strokeStyle = '#fbbf24'; c.lineWidth = Math.max(3, raio * 0.25); c.beginPath(); c.arc(px, py, raio * 1.45, 0, Math.PI * 2); c.stroke(); }
      if (f[4] === i) { c.strokeStyle = hc ? '#fff' : '#ffffffcc'; c.setLineDash([4, 4]); c.lineWidth = 2; c.beginPath(); c.arc(px, py, raio * 1.9, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); }
    }
    var ex2 = Sim.lerExtras ? Sim.lerExtras(f, n) : null;
    if (ex2) { // juiz (preto, com o cartão quando mostra) e bandeirinhas (amarelo, com a bandeira em pé no impedimento)
      var rr = Math.max(4, raio * 0.5);
      c.fillStyle = hc ? '#fff' : '#111'; c.strokeStyle = '#facc15'; c.lineWidth = 2;
      c.beginPath(); c.arc(X(ex2.arbX), Y(ex2.arbY), rr, 0, Math.PI * 2); c.fill(); c.stroke();
      if (ex2.cartao) { c.fillStyle = ex2.cartao === 2 ? '#dc2626' : '#facc15'; c.fillRect(X(ex2.arbX) + rr, Y(ex2.arbY) - rr * 2.6, rr * 1.1, rr * 1.6); }
      [[ex2.ass0X, -(MH + 1), ex2.bandeira0], [ex2.ass1X, MH + 1, ex2.bandeira1]].forEach(function (a2) {
        c.fillStyle = hc ? '#fff' : '#111'; c.strokeStyle = '#facc15';
        c.beginPath(); c.arc(X(a2[0]), Y(a2[1]), rr, 0, Math.PI * 2); c.fill(); c.stroke();
        if (a2[2]) { c.fillStyle = '#dc2626'; c.fillRect(X(a2[0]) + rr * 0.6, Y(a2[1]) - rr * (a2[2] === 1 ? 3 : 1.4), rr * 1.3, rr * 0.9); }
      });
    }
    var bz = f[3], br = Math.max(5, esc * 0.45) * (1 + bz * 0.12);
    if (bz > 0.2) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(X(f[1]) + bz * esc * 0.3, Y(f[2]) + bz * esc * 0.3, br * 0.8, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = hc ? '#fff' : '#fff'; c.strokeStyle = '#000'; c.lineWidth = Math.max(2, br * 0.3);
    c.beginPath(); c.arc(X(f[1]), Y(f[2]), br, 0, Math.PI * 2); c.fill(); c.stroke();
  };

  // A visão 3D agora mora em visao3d.js (window.LigaVisao3D): corpo inteiro, estádio, torcida, refletores e brilho.

  // ===================== montar times e jogadores da torcida =====================
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function lerExtrasGuardados() {
    try { var x = JSON.parse(localStorage.getItem('ligaHubLab.jogadores') || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; }
  }
  function guardarExtras() {
    try { localStorage.setItem('ligaHubLab.jogadores', JSON.stringify(app.extras.filter(function (j) { return j.guardar; }))); }
    catch (e) { setStatus('status-jogador', 'Não deu pra guardar no navegador (sem espaço). O jogador vale só nesta visita.', 'erro'); }
  }
  function parseJogadorParam(s) {
    var p = String(s).split(';');
    var nome = (p[0] || '').trim();
    if (!nome) return null;
    return { nome: nome.slice(0, 40), pos: Sim.normalizarPos(p[1]), img: imagemValida(p[2]), time: (p[3] || '').trim(),
             numero: parseInt(p[4], 10) || 0, alt: (p[5] || '').trim().slice(0, 300), criado: true, origem: 'link' };
  }
  function normalizarExtra(j) {
    if (!j || !j.nome) return null;
    return { nome: String(j.nome).slice(0, 40), pos: Sim.normalizarPos(j.pos), img: imagemValida(j.img || j.imagem || ''),
             time: String(j.time || '').trim(), numero: parseInt(j.numero, 10) || 0, alt: String(j.alt || j.descricao || '').slice(0, 300),
             atributos: j.atributos, criado: true, origem: j.origem || 'arquivo', guardar: !!j.guardar };
  }
  function timeDoExtra(extra, casaBase, foraBase) {
    var t = String(extra.time || '').toUpperCase();
    if (t === 'FORA' || t === foraBase.sigla || t === foraBase.nome.toUpperCase()) return 1;
    return 0;
  }
  function montarTimes(siglaCasa, siglaFora) {
    var casaBase = LT.porSigla(siglaCasa) || LT.TIMES[0], foraBase = LT.porSigla(siglaFora) || LT.TIMES[1];
    if (foraBase === casaBase) foraBase = LT.TIMES[(LT.TIMES.indexOf(casaBase) + 1) % LT.TIMES.length];
    var casa = clone(casaBase), fora = clone(foraBase);
    app.extras.forEach(function (e) {
      var alvo = timeDoExtra(e, casaBase, foraBase) === 1 ? fora : casa;
      var usados = alvo.jogadores.map(function (j) { return j.numero; });
      var num = e.numero > 0 && e.numero < 100 ? e.numero : 0;
      if (num && usados.indexOf(num) >= 0) {
        // quem criou o jogador fica com a camisa que pediu; o do elenco troca de número
        var dono = alvo.jogadores[usados.indexOf(num)];
        for (var m = 99; m > 0; m--) if (usados.indexOf(m) < 0) { dono.numero = m; usados.push(m); break; }
      }
      if (!num) for (var k = 99; k > 0; k--) if (usados.indexOf(k) < 0) { num = k; break; }
      alvo.jogadores.push({ nome: e.nome, pos: e.pos, img: e.img, alt: e.alt, numero: num, criado: true, atributos: e.atributos,
                            id: 'torcida-' + Sim.hashTexto(e.nome + e.pos + e.img).toString(36) });
    });
    return { casa: casa, fora: fora };
  }

  // ===================== começar jogo local =====================
  function preencherSelects() {
    var sc = $('sel-casa'), sf = $('sel-fora'), sj = $('j-time');
    LT.TIMES.forEach(function (T) {
      [sc, sf, sj].forEach(function (s) { var o = document.createElement('option'); o.value = T.sigla; o.textContent = T.nome; s.appendChild(o); });
    });
  }
  function novaSemente() { return 1 + Math.floor(Math.random() * 999999998); }

  function novoJogo(op) {
    op = op || {};
    if (app.mm && app.gravando) app.gravando.parar();
    pararReplay(); desconectar(true);
    var siglaCasa = op.casa || $('sel-casa').value, siglaFora = op.fora || $('sel-fora').value;
    var ts = op.times || montarTimes(siglaCasa, siglaFora);
    var semente = parseInt(op.semente || $('in-semente').value, 10) || novaSemente();
    $('in-semente').value = semente;
    app.modo = 'local';
    app.opPartida = { casa: ts.casa, fora: ts.fora, semente: semente,
      jogadoresPorTime: parseInt(op.n || $('sel-formato').value, 10), duracaoSeg: parseInt(op.duracao || $('sel-duracao').value, 10),
      comandos: op.comandos || [], regras: op.regras !== undefined ? (op.regras | 0) : (Sim.REGRAS || 2) }; // jogo de liga traz as regras dele; jogo solto usa as novas
    app.partida = Sim.criarPartida(app.opPartida);
    app.info = app.partida.info();
    app.fA = app.fB = app.partida.frames[0];
    app.acum = 0; app.vistos = 0; app.fila = []; app.placar = [0, 0]; app.golsLista = []; app.ultimoGol = null; app.fimAnunciado = false;
    app.rodando = false; app.comecou = false;
    app.eventosTodos = []; app.marcas = {}; app.pausaAte = 0; app.minutoPatro = -1; app.proxNotas = 0;
    fecharEntrevista(true); $('tv-sub').hidden = true; app.subAte = 0;
    app.intervaloSeg = parseInt(op.intervalo || ($('sel-intervalo') ? $('sel-intervalo').value : 300), 10) || 0;
    app.trava = op.trava || null; aplicarTrava();
    $('tv-intervalo').hidden = true;
    $('lances').innerHTML = '';
    montarVisual(op.manter3d);
    atualizarEscudosTV();
    puxarEventosLocais();
    processarEventos(app.fB[0], true);
    atualizarPlacar(); atualizarTreinador(); atualizarBotaoPlay();
    var e = app.info.times;
    $('situacao-texto').textContent = 'Pronto: ' + e[0].nome + ' contra ' + e[1].nome + '. Aperte Começar ou a tecla Espaço.';
  }
  function puxarEventosLocais() {
    if (!app.partida) return;
    var ev = app.partida.eventos;
    while (app.vistos < ev.length) app.fila.push(ev[app.vistos++]);
  }

  function montarVisual(manter3d) {
    var info = app.info;
    $('nome-casa').textContent = info.times[0].nome; $('nome-fora').textContent = info.times[1].nome;
    $('marca-casa').style.background = info.times[0].cores.primaria; $('marca-fora').style.background = info.times[1].cores.primaria;
    $('legenda-formas').textContent = info.times[0].nome + ' aparece como círculos e ' + info.times[1].nome + ' como quadrados.';
    prepararArtes(info, function () { if (app.v3d) app.v3d.atualizarArtes(); });
    if (app.v3d && manter3d && app.v3d.info) { app.v3d.info.times = info.times; app.v3d.atualizarArtes(); } // mesmo jogo: só troca a escalação
    else if (app.v3d) { app.v3d.montar(info); app.v3d.redimensionar(); }
    if (app.v2d) app.v2d.redimensionar();
  }

  // ===================== eventos do jogo =====================
  function processarEventos(tickAtual, silencioso) {
    while (app.fila.length && app.fila[0].k <= tickAtual) tratarEvento(app.fila.shift(), silencioso);
  }
  function narrar(ev) {
    if (!window.LigaNarrador || !app.info) return ev.texto;
    try { return window.LigaNarrador.frase(ev, { times: app.info.times, patrocinios: patrocinios(), idPartida: String(app.partida ? app.partida.semente || $('in-semente').value : 'vivo') }) || ev.texto; }
    catch (e) { return ev.texto; }
  }
  function linhaLance(minuto, texto, classe) {
    var li = document.createElement('li'); li.className = classe;
    var min = document.createElement('span'); min.className = 'min'; min.textContent = minuto + "'";
    li.appendChild(min); li.appendChild(document.createTextNode(' ' + texto));
    var lista = $('lances'); lista.insertBefore(li, lista.firstChild);
    while (lista.children.length > 200) lista.removeChild(lista.lastChild);
  }
  function tratarEvento(ev, silencioso) {
    if (ev.placar) app.placar = ev.placar.slice();
    app.eventosTodos.push(ev);
    if (anotarMarca(ev) && app.v3d) app.v3d.atualizarArtes();
    var fala = narrar(ev);
    var li = document.createElement('li');
    li.className = 'p' + ev.prio;
    var min = document.createElement('span'); min.className = 'min'; min.textContent = (ev.minTexto || ev.min) + "'";
    li.appendChild(min);
    if (ev.tipo === 'gol' && !ev.contra) { li.appendChild(iconeLanceEl('gol')); if (ev.assistId) li.appendChild(iconeLanceEl('assist')); }
    if (ev.tipo === 'cartao') { var ct = document.createElement('span'); ct.className = 'cartao-ico ' + (ev.cor === 'vermelho' ? 'verm' : 'amar'); ct.setAttribute('aria-hidden', 'true'); li.appendChild(ct); }
    li.appendChild(document.createTextNode(' ' + fala + (ev.criado ? ' ★' : '')));
    var lista = $('lances'); lista.insertBefore(li, lista.firstChild);
    while (lista.children.length > 200) lista.removeChild(lista.lastChild);
    if (ev.tipo === 'gol') {
      app.ultimoGol = { k: ev.k, texto: ev.texto, nome: ev.nome, min: ev.min };
      app.golsLista.push(ev.nome + ' aos ' + ev.min + ' minutos' + (app.info && app.info.times[ev.time] ? ' (' + app.info.times[ev.time].nome + ')' : ''));
      var pl = $('placar'); pl.classList.add('gol'); setTimeout(function () { pl.classList.remove('gol'); }, 4000);
      var tv = $('tv-placar'); tv.classList.add('gol'); setTimeout(function () { tv.classList.remove('gol'); }, 4000);
      if (app.v3d && !silencioso) app.v3d.comemorar(ev.time);
    }
    // substituição: o quarto árbitro levanta a placa com os números (e a TV mostra)
    if (ev.tipo === 'aviso_troca' && app.v3d && app.v3d.avisarTroca && !silencioso) app.v3d.avisarTroca(numerosDaTroca(ev));
    if (ev.tipo === 'substituicao' && app.v3d && app.v3d.trocaFeita && !silencioso) app.v3d.trocaFeita(ev);
    if ((ev.tipo === 'espalmada' || ev.tipo === 'penalti') && app.v3d && app.v3d.reagir && !silencioso) app.v3d.reagir();
    if (ev.tipo === 'trave' && app.v3d && !silencioso) { if (app.v3d.bateuNaTrave) app.v3d.bateuNaTrave(); else if (app.v3d.reagir) app.v3d.reagir(); }
    if (ev.tipo === 'falta' && ev.outro && app.v3d && app.v3d.falta && !silencioso) app.v3d.falta(ev);
    if (ev.tipo === 'vantagem' && ev.outro && app.v3d && app.v3d.vantagem && !silencioso) app.v3d.vantagem(ev);
    if (ev.tipo === 'finta_errada' && app.v3d && app.v3d.fintaErrada && !silencioso) app.v3d.fintaErrada(ev);
    if (ev.tipo === 'impedimento' && !silencioso) { if (app.v3d && app.v3d.linhaImpedimento && ev.linhaX !== undefined) app.v3d.linhaImpedimento(ev.linhaX); if (app.modo === 'local' || app.modo === 'aovivo') mostrarTiraTeima(ev); }
    if (ev.tipo === 'chute_fora' && !ev.desvio && app.v3d && app.v3d.bolaPraFora && !silencioso) app.v3d.bolaPraFora();
    if (ev.tipo === 'drible' && app.v3d && app.v3d.finta && !silencioso) app.v3d.finta(ev.idx, ev.alvo, ev.tipoDrible);
    if (app.v3d && app.v3d.lanceGF && !silencioso) app.v3d.lanceGF(ev); // movimentos do jogo base: defesa, espalmada, comemoração
    if (ev.tipo === 'intervalo' && app.trava && app.modo === 'local') { // ao vivo: o intervalo acaba no relógio de parede
      app.trava.t1 = ev.k;
      var resta = app.trava.ini + (ev.k / 10 + app.trava.intervaloSeg) * 1000 - Date.now();
      if (resta > 0) { app.pausaAte = agora() + resta; $('tv-intervalo').hidden = false; noticiasNoIntervalo(); }
    } else if (ev.tipo === 'intervalo' && app.modo === 'local' && !silencioso && app.intervaloSeg > 0) {
      app.pausaAte = agora() + app.intervaloSeg * 1000; $('tv-intervalo').hidden = false; noticiasNoIntervalo();
    }
    if ((ev.tipo === 'aviso_troca' || ev.tipo === 'substituicao') && !silencioso && app.info) mostrarTroca(ev);
    if (ev.tipo === 'cartao' && !silencioso && app.info) mostrarCartao(ev);
    if ((ev.tipo === 'intervalo' || ev.tipo === 'fim') && !silencioso && app.modo === 'local') {
      var momento = ev.tipo === 'fim' ? 'fim' : 'intervalo';
      setTimeout(function () { abrirEntrevista(momento); }, ev.tipo === 'fim' ? 2500 : 1200);
    }
    if (ev.tipo === 'substituicao' || ev.tipo === 'mentalidade') {
      if (app.partida) app.info = app.partida.info();
      // a tela 3D guarda a info de quando montou: passa a escalação nova pra ela trocar o boneco de quem entrou
      if (app.v3d && app.v3d.info && app.info && app.v3d.info !== app.info) app.v3d.info.times = app.info.times;
      prepararArtes(app.info, function () { if (app.v3d) app.v3d.atualizarArtes(); });
      if (app.v3d) app.v3d.atualizarArtes();
      atualizarTreinador();
    }
    if (ev.prio >= 1) { app.legenda = fala; app.legendaAte = agora() + (ev.prio >= 3 ? 6000 : 3500); }
    atualizarPlacar();
    if (silencioso) return;
    if (deveAnunciar(ev.prio)) anunciar(fala, ev.prio >= 3);
    if (ev.tipo === 'passe') { // narração de passe só no modo "todos" e sem atropelar (1 a cada ~4 s)
      var gp = window.LigaVozGravada ? window.LigaVozGravada.grupos(ev, app.info && app.info.times) : [];
      if (gp.length && agora() - app.ultimaVozPasse > 6000) { app.ultimaVozPasse = agora(); vozGravada(gp, ev.k, 1); } // fala gravada de passe: enfeite, só com o narrador livre
      else if (pref.anuncios === 'todos' && agora() - app.ultimaVozPasse > 4000) { app.ultimaVozPasse = agora(); Voz.falar(fala, 1); }
    } else if (!vozGravada(window.LigaVozGravada ? window.LigaVozGravada.grupos(ev, app.info && app.info.times) : [], ev.k, ev.tipo === 'gol' || ev.tipo === 'inicio' || ev.tipo === 'fim' ? 3 : ev.prio)) Voz.falar(fala, ev.prio);
    // chamadas dos patrocinadores: na saída de bola, aos 15, 30, no intervalo, aos 60 e 75
    var marco = ev.tipo === 'inicio' ? 0 : ev.tipo === 'intervalo' ? 45 : Math.floor(ev.min / 15) * 15;
    var chamaAgora = ev.tipo === 'inicio' ? app.minutoPatro < 0 : ev.tipo === 'intervalo' ? app.minutoPatro < 45 : (marco > 0 && marco !== 45 && marco < 90 && marco > app.minutoPatro);
    if (chamaAgora && window.LigaNarrador) {
      app.minutoPatro = marco;
      var ctxP = { patrocinios: patrocinios(), config: patroConfig() };
      var cp = window.LigaNarrador.chamadaPatrocinio(marco, ctxP);
      linhaLance(ev.min, cp, 'p1 patro');
      falarPatrocinio(cp, ctxP.escolhido, 'p' + marco);
    }
    if (ev.tipo === 'gol') Som.gol();
    else if (ev.tipo === 'inicio' || ev.tipo === 'intervalo') Som.apito();
    else if (ev.tipo === 'fim') Som.apitoFim();
    else if (ev.tipo === 'falta' || ev.tipo === 'cartao' || ev.tipo === 'impedimento' || ev.tipo === 'penalti') { Som.apitoCurto(); Som.torcidaOnda(ev.tipo === 'penalti' ? 0.5 : 0.3, 1.6, ev.tipo === 'penalti' ? 1.2 : 0.5); }
    else if (ev.tipo === 'defesa' || ev.tipo === 'chute_fora' || ev.tipo === 'trave' || ev.tipo === 'espalmada') { Som.chute(0); Som.torcidaOnda(ev.tipo === 'trave' ? 0.55 : 0.42, 2.2, 1.4); }
    if (ev.tipo === 'inicio') Som.torcida(true);
    if (ev.tipo === 'fim') setTimeout(function () { Som.torcida(false); }, 6000);
    if (ev.tipo === 'fim') aoTerminar();
  }
  function aoTerminar() {
    if (app.fimAnunciado) return;
    app.fimAnunciado = true; app.rodando = false;
    if (app.trava) { app.trava = null; aplicarTrava(); } // acabou: daqui pra frente é reprise, pode acelerar
    atualizarBotaoPlay();
    setStatus('status-export', 'Jogo encerrado. Dá pra baixar o card do placar ou gravar o replay dos gols.', 'ok');
    salvarJogoDaLiga();
  }
  // no intervalo, a TV mostra as últimas manchetes da central de notícias da liga (as coletivas primeiro)
  function noticiasNoIntervalo() {
    var el = $('tv-intervalo-noticias'); if (!el) return;
    el.textContent = '';
    var liga = ligaSalva(); if (!liga || !liga.noticias || !liga.noticias.length) return;
    var C = window.LigaColetiva, ns = liga.noticias.slice(-12).reverse();
    ns.sort(function (a, b) { return (b.tipo === 'coletiva' ? 1 : 0) - (a.tipo === 'coletiva' ? 1 : 0); });
    ns.slice(0, 3).forEach(function (n) {
      var tipo = C ? C.tipoNoticia(n) : 'geral', li = document.createElement('li');
      var b = document.createElement('b'); b.textContent = ((C && C.NOMES_TIPO[tipo]) || 'Liga') + ': ';
      li.appendChild(b); li.appendChild(document.createTextNode(n.texto)); el.appendChild(li);
    });
  }
  // jogo da liga aberto pelo painel (index.html?ligaJogo=ID): no fim, o placar vai pra liga salva neste aparelho
  function ligaSalva() { try { return JSON.parse(localStorage.getItem('ligaHubLab.liga') || 'null'); } catch (e) { return null; } }
  function noServidorAgora() { try { return localStorage.getItem('ligaHubLab.servidor') === '1'; } catch (e) { return false; } }
  function abrirJogoDaLiga(id) {
    // jogo da liga oficial: vem sempre do servidor (nunca da cópia deste aparelho, que pode estar velha ou ser a de treino)
    var qual = params.get('oficial') === '1' ? 'oficial' : (params.get('treino') === '1' ? 'treino' : (noServidorAgora() ? 'oficial' : 'treino'));
    if (qual === 'oficial') return abrirJogoOficial(id);
    var G = window.LigaGestao, liga = ligaSalva();
    if (noServidorAgora()) { try { liga = JSON.parse(localStorage.getItem('ligaHubLab.treino') || 'null'); } catch (e) { liga = null; } }
    if (!G || !liga || !liga.jogos) { setStatus('status-vivo', 'Não achei a liga neste aparelho. Abra o painel (liga.html) primeiro.', 'erro'); return false; }
    var jogo = G.acharJogo ? G.acharJogo(liga, id) : liga.jogos.filter(function (j) { return j.id === id; })[0];
    if (!jogo) { setStatus('status-vivo', 'Esse jogo não existe na liga.', 'erro'); return false; }
    var est = G.estadoHorario ? G.estadoHorario(liga, jogo) : (jogo.placar ? 'encerrado' : 'livre');
    var noServidor = false;
    // passou do horário e ninguém viu aqui: fecha o placar agora (é o mesmo jogo, mesma semente) e abre a reprise
    if (est === 'encerrado' && !jogo.placar && !noServidor && G.fecharVencidos) {
      G.fecharVencidos(liga); try { localStorage.setItem('ligaHubLab.liga', JSON.stringify(liga)); } catch (e) { /* segue */ }
    }
    // liga de treino (modo carreira): joga na hora, acelera à vontade; antes, simula o que vem antes desse jogo
    var livre = !noServidor && !!(liga.config && liga.config.livre);
    if (livre && !jogo.placar && G.simularAte && jogo.inicio && G.simularAte(liga, Date.parse(jogo.inicio)) > 0) {
      try { localStorage.setItem('ligaHubLab.liga', JSON.stringify(liga)); } catch (e) { /* segue */ }
      jogo = G.acharJogo(liga, id) || jogo;
    }
    var op = G.opcoesPartida(liga, jogo), quando = G.horaLocal ? G.horaLocal(jogo.inicio || new Date().toISOString(), liga.config.fuso) : '';
    var trava = !livre && (est === 'antes' || est === 'aovivo') ? { ini: Date.parse(jogo.inicio), intervaloSeg: liga.config.intervaloTempoSeg | 0, t1: -1, quando: quando } : null;
    novoJogo({ times: { casa: op.casa, fora: op.fora }, semente: op.semente, n: String(op.jogadoresPorTime), duracao: String(op.duracaoSeg), regras: op.regras | 0,
               comandos: op.comandos, intervalo: String(liga.config.intervaloTempoSeg | 0), trava: trava });
    app.ligaJogo = trava || (livre && !jogo.placar) ? id : null;
    app.carreira = livre ? { casa: jogo.casa, fora: jogo.fora } : null;
    var nome = jogo.oficial === false ? 'Amistoso marcado' : 'Jogo da liga, rodada ' + jogo.rodada;
    if (livre && !jogo.placar) setStatus('status-vivo', 'Liga de treino: ' + (jogo.torneio ? 'jogo do campeonato' : 'rodada ' + jogo.rodada) + '. Joga agora, pode acelerar. No fim o placar entra na tabela e aparece o próximo jogo.', 'ok');
    else if (trava) setStatus('status-vivo', nome + ', ' + quando + '. Ao vivo de verdade: passa no horário, sem acelerar e sem pular. Depois que acabar, a reprise pode acelerar.', 'ok');
    else if (jogo.placar) setStatus('status-vivo', 'Reprise: ' + jogo.casa + ' ' + jogo.placar[0] + ' x ' + jogo.placar[1] + ' ' + jogo.fora + '. Na reprise pode acelerar e pular. A tabela não muda.', 'ok');
    else setStatus('status-vivo', 'Reprise do jogo. Na reprise pode acelerar e pular.', 'ok');
    perfilNoJogoDaLiga(liga, jogo);
    return true;
  }
  // ===================== jogo da liga oficial, igual pra todo mundo =====================
  // A tela pega do servidor os times como estavam no apito e as mudanças que os treinadores fizeram durante o jogo
  // (cada uma marcada pra valer num lance), e confere de novo a cada 3 segundos. Mudou alguma coisa: refaz o jogo
  // desde o começo, sem barulho, até o lance de agora. O jogo é determinístico, então todo mundo vê o mesmo placar.
  function baseOficial() {
    var u = String(window.LIGA_OFICIAL_URL || '');
    if (!u) { try { u = localStorage.getItem('ligaHubLab.base') || ''; } catch (e) { u = ''; } }
    u = u.replace(/\/+$/, ''); return /^https:\/\/[^\s"'<>]+$/.test(u) ? u + '/' : '';
  }
  function pedirOficial(metodo, caminho, corpo) {
    var base = baseOficial(), cod = ''; try { cod = localStorage.getItem('ligaHubLab.codigo') || ''; } catch (e) { cod = ''; }
    if (!base) return Promise.reject(new Error('sem endereço'));
    return fetch(base + caminho, { method: metodo, headers: Object.assign({ Authorization: 'Bearer ' + cod }, corpo ? { 'Content-Type': 'application/json' } : {}),
                                   body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
  }
  function assinaturaJogo(op) { var s = JSON.stringify(op), h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return s.length + ':' + h; }
  function abrirJogoOficial(id) {
    if (!baseOficial()) { setStatus('status-vivo', 'Não achei o endereço da liga oficial. Abra o painel da liga primeiro.', 'erro'); return false; }
    app.oficial = { id: id, assin: '', rotaNova: true, timer: null, estado: '' };
    setStatus('status-vivo', 'Buscando o jogo no servidor da liga...', 'ok');
    puxarJogoOficial();
    return true;
  }
  function puxarJogoOficial() {
    var o = app.oficial; if (!o || o.puxando) return;
    o.puxando = true;
    var feito = function () { o.puxando = false; };
    var pelaLiga = function () { // servidor antigo (sem /liga/jogo): monta o jogo pela liga inteira do servidor
      return pedirOficial('GET', 'liga').then(function (r) {
        var G = window.LigaGestao;
        if (r.status === 401) { setStatus('status-vivo', 'Entre na liga pelo painel pra ver o jogo oficial.', 'erro'); return; }
        if (!r.liga || !G) { setStatus('status-vivo', 'O servidor da liga não respondeu direito.', 'erro'); return; }
        var jogo = G.acharJogo(r.liga, o.id); if (!jogo) { setStatus('status-vivo', 'Esse jogo não existe na liga oficial.', 'erro'); return; }
        var c = r.liga.config, eu = r.pessoa;
        usarJogoOficial({ id: jogo.id, casa: jogo.casa, fora: jogo.fora, inicio: jogo.inicio, placar: jogo.placar || null, oficial: jogo.oficial, rodada: jogo.rodada,
                          estado: G.estadoHorario(r.liga, jogo), op: G.opcoesPartida(r.liga, jogo), cfg: { intervaloTempoSeg: c.intervaloTempoSeg | 0, fuso: c.fuso },
                          meus: [jogo.casa, jogo.fora].map(function (sg) { var cl = r.liga.clubes[sg]; return !!(cl && (r.admin || cl.dono === eu)); }) });
      });
    };
    var p = o.rotaNova ? pedirOficial('GET', 'liga/jogo?id=' + encodeURIComponent(o.id)).then(function (r) {
      if (r.ok && r.jogo) return usarJogoOficial(r.jogo);
      if (r.status === 401) { setStatus('status-vivo', 'Entre na liga pelo painel pra ver o jogo oficial.', 'erro'); return; }
      if (r.status === 404 && r.erro === 'Esse jogo não existe.') { setStatus('status-vivo', 'Esse jogo não existe na liga oficial.', 'erro'); return; }
      o.rotaNova = false; return pelaLiga();
    }) : pelaLiga();
    p.then(feito, function () { feito(); if (!o.assin) setStatus('status-vivo', 'Sem conexão com o servidor da liga. Tentando de novo...', 'erro'); });
    if (!o.timer) o.timer = setInterval(function () {
      if (!app.oficial || app.oficial !== o) return;
      if (o.estado === 'encerrado' && app.fimAnunciado) { clearInterval(o.timer); o.timer = null; return; }
      puxarJogoOficial();
    }, o.rotaNova ? 3000 : 10000);
  }
  function usarJogoOficial(j) {
    var o = app.oficial, G = window.LigaGestao; if (!o || !j || !j.op) return;
    o.casa = j.casa; o.fora = j.fora; o.meus = j.meus || [false, false];
    var assin = assinaturaJogo([j.op, j.estado === 'encerrado' ? 1 : 0]);
    if (assin === o.assin) return;
    var primeira = !o.assin, comecouAntes = app.comecou, rodavaAntes = app.rodando;
    o.assin = assin; o.estado = j.estado;
    var cfg = j.cfg || {}, quando = G && G.horaLocal && j.inicio ? G.horaLocal(j.inicio, cfg.fuso) : '';
    var trava = (j.estado === 'antes' || j.estado === 'aovivo') && j.inicio ? { ini: Date.parse(j.inicio), intervaloSeg: cfg.intervaloTempoSeg | 0, t1: -1, quando: quando } : null;
    if (!primeira && trava && app.fimAnunciado) return; // já acabou aqui: não refaz
    var op = j.op;
    // só mudou comando de treinador (tática, troca, formação): refaz a simulação mas não remonta o estádio e os bonecos
    // (remontar o 3D inteiro em todo mundo que assiste era o que travava a tela quando alguém mexia na tática)
    var semCmd = {}; Object.keys(op).forEach(function (k) { if (k !== 'comandos') semCmd[k] = op[k]; });
    var assinBase = assinaturaJogo([semCmd, j.estado === 'encerrado' ? 1 : 0]), so3d = !primeira && o.assinBase === assinBase && !!app.v3d;
    o.assinBase = assinBase;
    novoJogo({ times: { casa: op.casa, fora: op.fora }, semente: op.semente, n: String(op.jogadoresPorTime), duracao: String(op.duracaoSeg), regras: op.regras | 0,
               comandos: op.comandos || [], intervalo: String(cfg.intervaloTempoSeg | 0), trava: trava, manter3d: so3d });
    app.ligaJogo = null; app.carreira = null;
    if (!primeira && trava && comecouAntes) { app.comecou = true; app.rodando = rodavaAntes; atualizarBotaoPlay(); } // refaz sem apito de novo
    var nome = j.oficial === false ? 'Amistoso marcado' : 'Jogo da liga' + (j.rodada ? ', rodada ' + j.rodada : '');
    if (!primeira) setStatus('status-vivo', 'Um treinador mudou o time: o jogo foi atualizado (igual pra todo mundo).', 'ok');
    else if (trava) setStatus('status-vivo', nome + ', ' + quando + '. Ao vivo de verdade, igual pra todo mundo: passa no horário, sem acelerar e sem pular.', 'ok');
    else if (j.placar && j.semFoto) setStatus('status-vivo', 'Placar oficial: ' + j.casa + ' ' + j.placar[0] + ' x ' + j.placar[1] + ' ' + j.fora + '. Esse jogo foi antes do servidor guardar os times do apito, então a reprise pode sair diferente. Os jogos de agora em diante repetem igualzinho.', 'erro');
    else if (j.placar) setStatus('status-vivo', 'Reprise: ' + j.casa + ' ' + j.placar[0] + ' x ' + j.placar[1] + ' ' + j.fora + '. É o mesmo jogo que aconteceu, lance por lance. Na reprise pode acelerar e pular.', 'ok');
    else setStatus('status-vivo', 'Reprise do jogo. Na reprise pode acelerar e pular.', 'ok');
    perfilNoJogoDaLiga(null, { casa: j.casa, fora: j.fora }, o.meus);
  }
  // amistoso na hora (index.html?amistoso=CASA-FORA): qualquer time contra qualquer time, fora da tabela, não salva nada
  function abrirAmistosoLivre(par) {
    var G = window.LigaGestao, liga = ligaSalva(), sig = String(par || '').toUpperCase().split('-');
    if (!G || !G.opcoesAmistosoLivre || !liga || !liga.clubes) { setStatus('status-vivo', 'Não achei a liga neste aparelho. Abra o painel da liga primeiro.', 'erro'); return false; }
    var op = G.opcoesAmistosoLivre(liga, sig[0], sig[1], novaSemente());
    if (!op) { setStatus('status-vivo', 'Esses times não estão na liga.', 'erro'); return false; }
    novoJogo({ times: { casa: op.casa, fora: op.fora }, semente: op.semente, n: String(op.jogadoresPorTime), duracao: String(op.duracaoSeg), regras: op.regras | 0,
               intervalo: String(liga.config.intervaloTempoSeg | 0), trava: null });
    app.ligaJogo = null; app.carreira = null;
    setStatus('status-vivo', 'Amistoso fora da tabela: ' + op.casa.nome + ' x ' + op.fora.nome + '. Não vale ponto nem ranking, e não cansa ninguém. Pode acelerar.', 'ok');
    perfilNoJogoDaLiga(liga, { casa: sig[0], fora: sig[1] });
    return true;
  }
  // ===================== ao vivo de verdade (jogo da liga e amistoso marcado) =====================
  // O jogo anda pelo relógio de parede: o lance que acontece aos 7 minutos de tela passa às 20h07, pra todo mundo.
  // Sem velocidade, sem pular intervalo. Pausar só congela a tela; ao voltar, pula direto pro ao vivo.
  function aplicarTrava() {
    var t = app.trava, sv = $('sel-vel'), bp = $('btn-pular-intervalo');
    if (t) { app.vel = 1; if (sv) { sv.value = '1'; sv.disabled = true; sv.title = 'Jogo ao vivo da liga: sem acelerar'; } }
    else if (sv) { sv.disabled = false; sv.title = ''; }
    if (bp) bp.hidden = !!t;
    document.body.classList.toggle('ao-vivo-travado', !!t);
  }
  function alvoTravaF(agoraMs) { // onde o jogo deve estar agora, com fração (10 ticks por segundo)
    var t = app.trava, el = (agoraMs - t.ini) / 1000;
    if (el <= 0) return 0;
    if (t.t1 < 0) return el * 10;
    if (el < t.t1 / 10 + t.intervaloSeg) return t.t1;
    return (el - t.intervaloSeg) * 10;
  }
  function alvoTrava(agoraMs) { return Math.floor(alvoTravaF(agoraMs)); } // em que tick o jogo deve estar agora
  function contagem(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60;
    if (d > 0) return d + (d > 1 ? ' dias e ' : ' dia e ') + hh + 'h';
    return (hh ? hh + 'h ' : '') + (mm < 10 && hh ? '0' : '') + mm + 'min ' + (ss < 10 ? '0' : '') + ss + 's';
  }
  function passoTrava() {
    var t = app.trava, agoraMs = Date.now();
    if (agoraMs < t.ini) {
      var txt = 'Começa ' + t.quando + ' • falta ' + contagem(t.ini - agoraMs);
      if ($('fase').textContent !== txt) $('fase').textContent = txt;
      return;
    }
    if (!app.comecou) { app.comecou = true; app.rodando = true; Som.apito(); pedirSomSePreciso(); vozGravada(['inicio'], $('in-semente').value, 3); atualizarBotaoPlay(); anunciar('Começou o jogo, ao vivo.', true); }
    if (!app.rodando || app.fimAnunciado) return;
    var alvoF = alvoTravaF(agoraMs), alvo = Math.floor(alvoF), atual = tickAtual(), falta = alvo - atual;
    // a tela mostra o jogo 1 tick atrás, deslizando de fA pra fB conforme o relógio anda: sem isso os bonecos e a bola
    // ficavam parados entre um tick e outro e davam um pulinho a cada 0,1 s (a "travadinha")
    if (falta <= 0) { app.acum = falta < 0 || (t.t1 >= 0 && alvoF === t.t1) ? 1 : clamp(alvoF - alvo, 0, 1); return; }
    // atrasado (abriu no meio do jogo, pausou a tela, viu um replay): anda sem barulho até o ao vivo
    var calado = falta > 20, guarda = 0, limite = calado ? 600 : 3;
    while (tickAtual() < alvo && guarda++ < limite && !app.partida.estado().fim && !(app.pausaAte > 0)) {
      var sabiaT1 = t.t1 >= 0;
      app.fA = app.fB; app.fB = app.partida.passo(); puxarEventosLocais();
      if (calado) processarEventos(tickAtual(), true);
      if (!sabiaT1 && t.t1 >= 0) { alvoF = alvoTravaF(agoraMs); alvo = Math.floor(alvoF); } // acabou o 1º tempo no meio do caminho: o resto depende do intervalo
    }
    if (calado) app.fA = app.fB;
    app.acum = calado ? 1 : (tickAtual() === alvo ? clamp(alvoF - alvo, 0, 1) : 1);
  }
  // num jogo da liga cada um vê o que é dele: quem só assiste vê o jogo (lances, notas, chat, opções);
  // trocar de jogo ou pôr jogador de fora não existe aqui; a tática é só do dono de um dos dois times
  function perfilNoJogoDaLiga(liga, jogo, meusDoServidor) {
    var pf = {}; try { pf = JSON.parse(localStorage.getItem('ligaHubLab.painel') || '{}') || {}; } catch (e) { pf = {}; }
    var eu = String(pf.dono || '').trim(), meus = meusDoServidor || [jogo.casa, jogo.fora].map(function (s) { var c = liga.clubes[s]; return !!(c && eu && c.dono === eu); });
    var temTatica = (meusDoServidor ? true : pf.modo === 'time') && (meus[0] || meus[1]);
    function esconder(id) { var b = document.querySelector('.abas [aria-controls="' + id + '"]'); if (b) b.hidden = true; }
    esconder('aba-jogo'); esconder('aba-jogador');
    if (!temTatica) esconder('aba-tatica');
    else { // só o próprio time no seletor do treinador
      var st = $('sel-time-treinador');
      if (st) [].forEach.call(st.options, function (o) { o.hidden = o.disabled = !meus[+o.value]; });
      if (st && !meus[+st.value]) { st.value = meus[0] ? '0' : '1'; st.dispatchEvent(new Event('change')); }
    }
    var sel = document.querySelector('.abas [aria-selected="true"]');
    if (!sel || sel.hidden) Abas.mostrar('aba-lances');
  }
  function salvarJogoDaLiga() {
    if (!app.ligaJogo || app.modo !== 'local' || !app.partida) return;
    var G = window.LigaGestao, liga = ligaSalva(), id = app.ligaJogo; app.ligaJogo = null;
    if (!G || !liga) return;
    var noServidor = false; try { noServidor = localStorage.getItem('ligaHubLab.servidor') === '1'; } catch (e) { noServidor = false; }
    if (noServidor) { setStatus('status-export', 'Fim de jogo. Nesta liga quem guarda o placar é o servidor, no horário do jogo. Se ninguém mexeu nos times aqui durante o jogo, o resultado de lá é este mesmo.', 'ok'); return; }
    var esc = null;
    try { esc = app.partida.info().times.map(function (T) { return T.escalacao.map(function (j) { return j.id; }); }); } catch (e) { esc = null; }
    var rel = G.registrarResultado(liga, id, app.partida.resumo(), esc);
    if (!rel) { setStatus('status-export', 'Esse jogo já estava com placar na liga.', 'erro'); return; }
    try { localStorage.setItem('ligaHubLab.liga', JSON.stringify(liga)); } catch (e) { setStatus('status-export', 'Não deu pra salvar o placar na liga (sem espaço).', 'erro'); return; }
    setStatus('status-export', 'Placar salvo na liga. Volte pro painel pra ver a tabela.', 'ok');
    if (app.carreira && liga.config && liga.config.livre) {
      if (G.fecharDiaDe && G.fecharDiaDe(liga, id) > 0) { try { localStorage.setItem('ligaHubLab.liga', JSON.stringify(liga)); } catch (e) { /* segue */ } }
      mostrarProximo(liga, app.partida.resumo().placar);
    }
  }
  // modo carreira: no fim, o próximo jogo do seu time (e o resto da rodada já simulado)
  function seguirSozinho() { try { return localStorage.getItem('ligaHubLab.carreiraAuto') === '1'; } catch (e) { return false; } }
  function mostrarProximo(liga, placar) {
    var G = window.LigaGestao, meu = '';
    try { meu = (JSON.parse(localStorage.getItem('ligaHubLab.painel') || '{}') || {}).sigla || ''; } catch (e) { meu = ''; }
    var c = app.carreira, sig = meu === c.fora ? c.fora : meu === c.casa ? c.casa : c.casa;
    var prox = G.proximoJogoLivre ? G.proximoJogoLivre(liga, sig) : null;
    var box = $('prox-jogo'); if (box) box.remove();
    box = document.createElement('div'); box.id = 'prox-jogo'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Próximo jogo');
    var nome = function (s) { return (liga.clubes[s] || {}).nome || s; };
    var t = document.createElement('p'); t.className = 'prox-titulo';
    t.textContent = 'Fim: ' + nome(c.casa) + ' ' + placar[0] + ' x ' + placar[1] + ' ' + nome(c.fora) + '. Placar na tabela.';
    box.appendChild(t);
    if (!prox) {
      var f = document.createElement('p'); f.textContent = 'Acabaram os jogos dessa temporada. Veja a tabela no painel.'; box.appendChild(f);
    } else {
      var p = document.createElement('p');
      p.textContent = 'Próximo: ' + nome(prox.casa) + ' x ' + nome(prox.fora) + (prox.torneio ? ' (campeonato)' : ' (rodada ' + prox.rodada + ')');
      box.appendChild(p);
      var q = new URLSearchParams(location.search); q.set('ligaJogo', prox.id); q.set('autoplay', '1'); q.delete('amistoso'); if (app.vel && app.vel !== 1) q.set('vel', String(app.vel));
      var a = document.createElement('a'); a.className = 'botao principal'; a.href = 'index.html?' + q.toString(); a.textContent = 'Jogar o próximo';
      box.appendChild(a);
      var lb = document.createElement('label'), ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = seguirSozinho();
      lb.appendChild(ck); lb.appendChild(document.createTextNode(' Ir sozinho pro próximo jogo')); box.appendChild(lb);
      var cont = document.createElement('p'); cont.setAttribute('aria-live', 'polite'); box.appendChild(cont);
      var tm = null;
      function contar(n) { if (!ck.checked) { cont.textContent = ''; return; } cont.textContent = 'Começa em ' + n + ' s'; if (n <= 0) { location.href = a.href; return; } tm = setTimeout(function () { contar(n - 1); }, 1000); }
      ck.addEventListener('change', function () { try { localStorage.setItem('ligaHubLab.carreiraAuto', ck.checked ? '1' : '0'); } catch (e) { /* ok */ } clearTimeout(tm); contar(8); });
      contar(8);
    }
    var v = document.createElement('a'); v.className = 'botao'; v.href = 'liga.html'; v.textContent = 'Ver a tabela'; box.appendChild(v);
    var x = document.createElement('button'); x.type = 'button'; x.textContent = 'Fechar'; x.addEventListener('click', function () { box.remove(); }); box.appendChild(x);
    document.body.appendChild(box);
    anunciar('Fim de jogo. ' + (prox ? 'Próximo: ' + nome(prox.casa) + ' contra ' + nome(prox.fora) + '.' : 'Acabou a temporada.'), true);
  }

  // ===================== placar, situação e descrição do campo =====================
  function tickAtual() { return app.fB ? app.fB[0] : 0; }
  // o jogo novo manda no fim de cada quadro o relógio de verdade, o tempo (1º, 2º, fim) e o acréscimo; o antigo não
  function extras(f) {
    f = f || app.fB;
    if (!f || !app.info || !Sim || !Sim.lerExtras) return null;
    try { return Sim.lerExtras(f, app.info.n); } catch (e) { return null; }
  }
  function relogioDe(tick) {
    var ex = app.fB && app.fB[0] === tick ? extras() : null;
    if (ex) return Sim.textoRelogio(ex.segJogo);
    var tot = app.info ? app.info.totalTicks : 6000, seg = Math.floor(Math.min(tick, tot) / tot * 5400);
    var mm = Math.floor(seg / 60), ss = seg % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }
  function jogoAcabou() { var ex = extras(); return app.fimAnunciado || (ex ? ex.periodo >= 2 : tickAtual() >= app.info.totalTicks); }
  function segundoTempo() { var ex = extras(); return ex ? ex.periodo >= 1 : (app.info && tickAtual() >= app.info.totalTicks / 2); }
  function acrescimoTexto() { var ex = extras(); return ex && ex.acrescimo > 0 && ex.periodo < 2 ? '+' + ex.acrescimo : ''; }
  function atualizarPlacar() {
    if (!app.info) return;
    $('gols-casa').textContent = app.placar[0]; $('gols-fora').textContent = app.placar[1];
    var tk = tickAtual(), acabou = jogoAcabou(), acr = acrescimoTexto();
    $('relogio').textContent = relogioDe(tk);
    var fase = acabou ? 'Fim de jogo' : (!app.comecou ? 'Antes do jogo' : (segundoTempo() ? '2º tempo' : '1º tempo'));
    if (acr && !acabou) fase += ' • acréscimo ' + acr;
    if (app.modo === 'aovivo') fase += ' • ao vivo';
    if (app.modo === 'replay') fase = 'Replay';
    $('fase').textContent = fase;
    $('tv-gols').textContent = app.placar[0] + ' - ' + app.placar[1];
    $('tv-relogio').textContent = acabou ? 'FIM' : (app.pausaAte > agora() ? 'INT' : relogioDe(tk));
    var ta = $('tv-acrescimo'); if (ta) { var mostra = acr && !acabou && app.pausaAte <= agora(); ta.hidden = !mostra; if (mostra) ta.textContent = acr; }
  }
  function escudoUrl(T) {
    var V = window.LigaVisual; if (!V || !V.desenharEscudo) return '';
    try {
      var cv = document.createElement('canvas'); cv.width = cv.height = 64;
      V.desenharEscudo(cv.getContext('2d'), 64, T.cores, T.sigla, T.uniforme && T.uniforme.modelo);
      return cv.toDataURL('image/png');
    } catch (e) { return ''; }
  }
  function atualizarEscudosTV() {
    if (!app.info) return;
    var T = app.info.times;
    $('tv-sig-casa').textContent = T[0].sigla || T[0].nome.slice(0, 3).toUpperCase();
    $('tv-sig-fora').textContent = T[1].sigla || T[1].nome.slice(0, 3).toUpperCase();
    var a = escudoUrl(T[0]), b = escudoUrl(T[1]);
    $('tv-esc-casa').hidden = !a; $('tv-esc-fora').hidden = !b;
    if (a) $('tv-esc-casa').src = a; if (b) $('tv-esc-fora').src = b;
  }
  function placarTelao() {
    if (!app.info) return { texto: '', sub: '' };
    var T = app.info.times, tk = tickAtual(), acr = acrescimoTexto();
    var sub = jogoAcabou() ? 'FIM DE JOGO' : (app.pausaAte > agora() ? 'INTERVALO' : (!app.comecou ? 'ANTES DO JOGO' : relogioDe(tk) + (acr ? ' ' + acr : '')));
    return { texto: (T[0].sigla || 'CAS') + ' ' + app.placar[0] + ' x ' + app.placar[1] + ' ' + (T[1].sigla || 'FOR'), sub: sub };
  }
  function direcaoAtaque(t) { // lado do gol que o time ataca agora (+1 direita, -1 esquerda)
    var seg = segundoTempo();
    return (t === 0 ? 1 : -1) * (seg ? -1 : 1);
  }
  function atualizarNotas() {
    if (!window.LigaPainel || !app.info || !$('notas')) return;
    var posse = null;
    try { if (app.modo === 'local' && app.partida) posse = app.partida.estado().posse; } catch (e) { posse = null; }
    var calc = null;
    try { calc = window.LigaPainel.calcular(app.eventosTodos, app.info); window.LigaPainel.desenhar($('notas'), calc, app.info, posse); } catch (e) { /* painel é extra */ }
    // mapa do jogo e dica de treinador (aba Tática): só pelos quadros já mostrados, então ninguém vê o futuro
    try {
      var el = $('mapa-jogo');
      if (el && window.LigaPainel.mapa && app.partida && app.partida.frames && app.modo === 'local') {
        var mp = window.LigaPainel.mapa(app.partida.frames, app.info, tickAtual(), 15);
        var pode = app.oficial ? (app.oficial.meus || [false, false]) : [true, true];
        window.LigaPainel.desenharMapa(el, mp, app.info, app.placar, calc && calc.stats, pode, function (t, cmd) { enviarComando(Object.assign({ time: t }, cmd)); });
      }
    } catch (e) { /* o mapa é extra */ }
  }
  function placarTexto() {
    var T = app.info.times;
    return T[0].nome + ' ' + app.placar[0] + ', ' + T[1].nome + ' ' + app.placar[1];
  }
  function situacao() {
    if (!app.info || !app.fB) return '';
    if (app.modo === 'local' && app.partida) return app.partida.situacao();
    var f = app.fB, info = app.info, n = info.n, C = info.campo, MW = C.w / 2, tk = f[0];
    var ex = extras(f), min = ex ? Math.max(1, Math.floor(ex.segJogo / 60) + 1) : Math.min(90, Math.floor(tk / info.totalTicks * 90) + 1);
    var minTxt = ex && ex.periodo === 0 && min > 45 ? '45 mais ' + (min - 45) : (ex && min > 90 ? '90 mais ' + (min - 90) : String(min));
    var base = minTxt + ' minutos. ' + placarTexto() + '. ';
    var dono = f[4];
    if (dono < 0) return base + 'Bola sem dono.';
    var t = dono < n ? 0 : 1, j = info.times[t].escalacao[dono % n];
    var dir = direcaoAtaque(t), x = f[5 + dono * 2] * dir;
    var zona = x < -MW / 3 ? 'no campo de defesa' : (x < MW / 3 ? 'no meio-campo' : 'no ataque');
    return base + j.nome + ', do ' + info.times[t].nome + ', está com a bola ' + zona + '.';
  }
  function falarSituacao() {
    var s = situacao(); if (!s) return;
    anunciar(s, true);
    if (pref.voz) Voz.falar(s, 3, true);
    $('situacao-texto').textContent = s;
  }

  // ===================== laço principal =====================
  function quadro(t) {
    var dt = Math.min(0.1, Math.max(0, (t - app.ultimoT) / 1000)); app.ultimoT = t;
    var emIntervalo = app.pausaAte > 0;
    if (emIntervalo) {
      var falta = Math.ceil((app.pausaAte - agora()) / 1000);
      if (falta <= 0) { app.pausaAte = 0; $('tv-intervalo').hidden = true; anunciar('Começa o segundo tempo.', true); Som.apito(); }
      else { var mm = Math.floor(falta / 60), ss = falta % 60, txt = 'Volta em ' + mm + ':' + (ss < 10 ? '0' : '') + ss;
        if ($('tv-intervalo-conta').textContent !== txt) $('tv-intervalo-conta').textContent = txt; }
    }
    if (app.entrevista) tickEntrevista();
    if (app.subAte && agora() > app.subAte) { app.subAte = 0; $('tv-sub').hidden = true; }
    if (app.cartaoAte && agora() > app.cartaoAte) { app.cartaoAte = 0; if ($('tv-cartao')) $('tv-cartao').hidden = true; }
    if (app.tiraTeima) desenharTiraTeima();
    if (app.modo === 'local' && app.trava && app.partida) {
      if (!(app.pausaAte > 0)) passoTrava();
    } else if (app.modo === 'local' && app.rodando && app.partida && !(app.pausaAte > 0) && !app.entrevista) {
      app.acum += dt * 10 * app.vel;
      var guarda = 0;
      while (app.acum >= 1 && guarda++ < 60) {
        app.acum -= 1; app.fA = app.fB; app.fB = app.partida.passo(); puxarEventosLocais();
        if (app.partida.estado().fim) { app.acum = 0; break; }
      }
    } else if (app.modo === 'aovivo') {
      if (app.rodando) {
        var nb = app.bufferVivo.length;
        if (nb > 25) { app.bufferVivo.splice(0, nb - 4); nb = 4; app.acum = 1; }
        if (!nb) app.vivoEnchendo = true;               // esvaziou: espera juntar uma folga antes de andar de novo
        if (app.vivoEnchendo && nb >= 3) app.vivoEnchendo = false;
        if (!app.vivoEnchendo) {
          var ritmo = nb > 8 ? 1.15 : (nb < 3 ? 0.9 : 1);  // folga grande: corre um tiquinho; pouca: segura um tiquinho
          app.acum += dt * 10 * ritmo;
          while (app.acum >= 1 && app.bufferVivo.length) {
            app.acum -= 1; app.fA = app.fB; app.fB = app.bufferVivo.shift();
            app.framesVivo.push(app.fB); if (app.framesVivo.length > 3000) app.framesVivo.shift();
          }
        }
        app.acum = Math.min(app.acum, 1);
      }
    } else if (app.modo === 'replay' && app.replay) {
      var r = app.replay; r.acum += dt * 10 * r.vel;
      while (r.acum >= 1 && r.i < r.frames.length - 1) { r.acum -= 1; r.i++; app.fA = r.frames[r.i - 1]; app.fB = r.frames[r.i]; }
      if (r.i >= r.frames.length - 1) { r.fimEm = r.fimEm || agora() + 800; if (agora() > r.fimEm) pararReplay(); }
    }
    if (app.modo !== 'replay') processarEventos(tickAtual(), false);
    var alfa = app.modo === 'replay' ? clamp(app.replay ? app.replay.acum : 0, 0, 1) : clamp(app.acum, 0, 1);
    if (pref.visao === '3d' && app.v3d) app.v3d.desenhar(app.fA, app.fB, alfa, dt);
    else if (app.v2d) app.v2d.desenhar(interpolar(app.fA, app.fB, alfa), app.info);
    var leg = app.modo === 'replay' ? app.tituloExtra : (agora() < app.legendaAte ? app.legenda : '');
    if ($('legenda-tela').textContent !== leg) $('legenda-tela').textContent = leg;
    if (t - app.ultimaSituacao > 1000) { atualizarPlacar(); app.ultimaSituacao = t; }
    if (t > app.proxPatro) { var ps = patrocinios(); $('tv-patrocinio').textContent = patroFaixa(ps[app.patroIdx++ % ps.length]); app.proxPatro = t + 12000; }
    if (t > app.proxNotas) { app.proxNotas = t + 2000; atualizarNotas(); }
    if (t - app.ultimoAria > 6000 && app.info) {
      app.ultimoAria = t; var s = situacao();
      var tela = pref.visao === '3d' && app.v3d ? $('tela3d') : $('tela2d');
      tela.setAttribute('aria-label', (pref.visao === '3d' ? 'Campo em 3D. ' : 'Campo visto de cima, mandante em círculos, visitante em quadrados. ') + s);
      if (app.comecou) $('situacao-texto').textContent = s;
    }
    bolaSonora(t);
    torcidaNoQuadro();
    if (app.gravando) app.gravando.quadro();
    requestAnimationFrame(quadro);
  }
  function interpolar(a, b, t) {
    if (!a || !b) return b || a; var f = b.slice();
    for (var i = 1; i < f.length; i++) if (i !== 4) f[i] = lerp(a[i], b[i], t);
    return f;
  }
  function torcidaNoQuadro() { // liga, desliga e sobe o barulho da torcida conforme o jogo
    var quer = pref.sons && app.comecou && !app.fimAnunciado && app.modo !== 'replay';
    if (!quer) { if (Som.torc && (!pref.sons || app.modo === 'replay')) Som.torcida(false); return; }
    if (!Som.torc) { if (Som.ctx && Som.ctx.state === 'running') Som.torcida(true); return; }
    if (app.pausaAte > 0) { Som.torcidaBase(0.07); return; }
    var f = app.fB, info = app.info; if (!f || !info) return;
    var MW = info.campo.w / 2, perto = clamp((Math.abs(f[1]) - MW * 0.45) / (MW * 0.5), 0, 1);
    Som.torcidaBase(0.14 + perto * 0.12);
  }
  function bolaSonora(t) {
    if (!pref.bolaSonora || !app.fB || !app.info || (!app.rodando && app.modo !== 'replay')) return;
    if (t < app.proxBola) return;
    var f = app.fB, C = app.info.campo, MW = C.w / 2, n = app.info.n;
    var perto = Math.abs(f[1]) > MW - C.area;
    app.proxBola = t + (perto ? 280 : 650);
    var dono = f[4];
    Som.bola(clamp(f[1] / MW, -1, 1), dono >= 0 && dono < n, dono < 0);
  }

  // ===================== controles =====================
  function atualizarBotaoPlay() {
    var b = $('btn-play');
    if (app.modo === 'aovivo') { b.textContent = app.rodando ? 'Pausar a tela' : 'Voltar ao vivo'; return; }
    if (app.trava && app.modo === 'local' && !app.fimAnunciado) {
      b.disabled = !app.comecou; b.textContent = !app.comecou ? 'Começa ' + app.trava.quando : (app.rodando ? 'Pausar a tela' : 'Voltar ao vivo'); return;
    }
    if (app.fimAnunciado) { b.textContent = 'Jogo encerrado'; b.disabled = true; return; }
    b.disabled = false;
    b.textContent = !app.comecou ? 'Começar' : (app.rodando ? 'Pausar' : 'Continuar');
  }
  function alternarPlay() {
    Som.garantir();
    if (app.modo === 'replay') return;
    if (app.modo === 'local' && app.fimAnunciado) return;
    if (app.trava && app.modo === 'local' && !app.comecou) { anunciar('O jogo começa ' + app.trava.quando + '. Não dá pra adiantar.', true); return; }
    app.rodando = !app.rodando;
    if (app.rodando && app.modo === 'aovivo') { app.bufferVivo.splice(0, Math.max(0, app.bufferVivo.length - 2)); }
    if (app.rodando && !app.comecou) { app.comecou = true; Som.apito(); vozGravada(['inicio'], $('in-semente').value, 3); }
    atualizarBotaoPlay(); atualizarPlacar();
    anunciar(app.trava && app.modo === 'local' ? (app.rodando ? 'De volta ao vivo.' : 'Tela pausada. O jogo continua rolando.') : (app.rodando ? 'Jogo rolando.' : 'Jogo pausado.'), false);
  }
  function aplicarPref() {
    document.body.classList.toggle('alto-contraste', pref.contraste);
    document.body.classList.toggle('texto-grande', pref.textoGrande);
    if ($('chk-vozpatro')) $('chk-vozpatro').checked = pref.vozPatro !== false;
    $('chk-voz').checked = pref.voz; $('btn-voz').setAttribute('aria-pressed', String(pref.voz));
    $('chk-sons').checked = pref.sons; $('chk-bola').checked = pref.bolaSonora;
    $('chk-contraste').checked = pref.contraste; $('chk-texto').checked = pref.textoGrande;
    $('chk-movimento').checked = pref.menosMov; $('chk-atalhos').checked = pref.atalhos;
    $('sel-anuncios').value = pref.anuncios; $('sel-cartoes').value = pref.emCima; $('sel-camera').value = pref.camera;
    $('sel-ceu').value = pref.ceu; $('sel-efeitos').value = pref.efeitos;
    $('rng-vozvel').value = pref.vozVel; $('rng-vozvel').setAttribute('aria-valuetext', String(pref.vozVel).replace('.', ','));
    var tem3d = !!app.v3d, em3d = pref.visao === '3d' && tem3d;
    $('tela3d').hidden = !em3d; $('tela2d').hidden = em3d;
    $('btn-visao').textContent = em3d ? 'Ver em bolinhas' : 'Ver em 3D';
    $('btn-visao').setAttribute('aria-pressed', String(!em3d));
    $('btn-visao').disabled = !tem3d;
    $('sel-camera').disabled = !em3d; $('sel-ceu').disabled = !em3d; $('sel-efeitos').disabled = !em3d;
    if (app.v2d) app.v2d.redimensionar(); if (app.v3d) app.v3d.redimensionar();
  }
  function mudarPref(chave, valor, aviso) {
    var estavaContraste = pref.contraste;
    pref[chave] = valor; salvarPref(); aplicarPref();
    if (chave === 'contraste' && estavaContraste !== valor && app.v3d && app.info) app.v3d.montar(app.info);
    if ((chave === 'cartoes' || chave === 'emCima' || chave === 'textoGrande') && app.v3d) app.v3d.atualizarArtes();
    if (chave === 'ceu' && app.v3d && app.info) app.v3d.montar(app.info);
    if (chave === 'efeitos' && app.v3d) { // o brilho é montado junto com o 3D: refaz
      try { app.v3d.limpar(); app.v3d.renderer.dispose(); } catch (e) { /* segue */ }
      app.v3d = null; iniciar3D();
    }
    if (aviso) anunciar(aviso, false);
  }
  function setStatus(id, texto, tipo) { var e = $(id); e.textContent = texto; e.className = 'status' + (tipo ? ' ' + tipo : ''); }

  function ligarControles() {
    $('btn-play').addEventListener('click', alternarPlay);
    $('btn-situacao').addEventListener('click', falarSituacao);
    $('btn-visao').addEventListener('click', function () {
      mudarPref('visao', pref.visao === '3d' ? '2d' : '3d', pref.visao === '3d' ? 'Visão em bolinhas.' : 'Visão em 3D.');
    });
    $('btn-voz').addEventListener('click', function () { Som.garantir(); mudarPref('voz', !pref.voz, pref.voz ? 'Narração por voz desligada.' : 'Narração por voz ligada.'); if (pref.voz) Voz.falar('Narração ligada.', 3); });
    $('btn-replay').addEventListener('click', function () { verReplay(false); });
    $('sel-vel').addEventListener('change', function () { if (app.trava && app.modo === 'local') { this.value = '1'; return; } app.vel = parseFloat(this.value) || 1; });
    $('sel-camera').addEventListener('change', function () { mudarPref('camera', this.value); });
    $('sel-ceu').addEventListener('change', function () { mudarPref('ceu', this.value, this.value === 'dia' ? 'Jogo de dia.' : 'Jogo à noite.'); });
    $('sel-efeitos').addEventListener('change', function () { mudarPref('efeitos', this.value); });
    if ($('btn-fechar-tirateima')) $('btn-fechar-tirateima').addEventListener('click', fecharTiraTeima);
    $('btn-pular-intervalo').addEventListener('click', function () { if (app.pausaAte && !app.trava) app.pausaAte = agora(); });
    $('btn-tela-cheia').addEventListener('click', alternarTelaCheia);
    $('ent-enviar').addEventListener('click', function () { responderEntrevista($('ent-texto').value, false); });
    $('ent-texto').addEventListener('input', function () { if (app.entrevista && !app.entrevista.fechaEm) app.entrevista.digitouAte = agora() + 10000; });
    $('ent-texto').addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); responderEntrevista(this.value, false); } });
    $('sel-formacao').addEventListener('change', function () {
      var f = this.value; if (!Sim.FORMACOES[f]) return;
      form.pos = Sim.FORMACOES[f].map(function (sl) { return [sl[1], sl[2]]; }); desenharCampoFormacao();
    });
    $('btn-aplicar-formacao').addEventListener('click', aplicarFormacao);
    $('btn-restaurar-formacao').addEventListener('click', function () {
      var f = Sim.FORMACOES[$('sel-formacao').value] ? $('sel-formacao').value : Object.keys(Sim.FORMACOES).filter(function (k) { return Sim.FORMACOES[k].length === app.info.n; })[0];
      $('sel-formacao').value = f; form.pos = Sim.FORMACOES[f].map(function (sl) { return [sl[1], sl[2]]; }); desenharCampoFormacao();
    });
    document.addEventListener('fullscreenchange', function () {
      var cheio = document.fullscreenElement === $('palco');
      $('btn-tela-cheia').setAttribute('aria-pressed', String(cheio || document.body.classList.contains('tela-grande')));
      $('btn-tela-cheia').textContent = cheio ? 'Sair da tela cheia' : 'Tela cheia';
      if (app.v3d) app.v3d.redimensionar(); if (app.v2d) app.v2d.redimensionar();
    });
    $('btn-novo').addEventListener('click', function () { novoJogo(); anunciar('Novo jogo pronto. Aperte Começar.', false); $('placar').focus(); });
    $('btn-sortear').addEventListener('click', function () { $('in-semente').value = novaSemente(); });
    $('sel-anuncios').addEventListener('change', function () { mudarPref('anuncios', this.value); });
    $('chk-voz').addEventListener('change', function () { mudarPref('voz', this.checked); });
    if ($('chk-vozpatro')) $('chk-vozpatro').addEventListener('change', function () { mudarPref('vozPatro', this.checked); });
    $('rng-vozvel').addEventListener('change', function () { mudarPref('vozVel', parseFloat(this.value)); Voz.falar('Velocidade da voz ajustada.', 3, true); });
    $('chk-sons').addEventListener('change', function () { Som.garantir(); mudarPref('sons', this.checked); });
    $('chk-bola').addEventListener('change', function () { Som.garantir(); mudarPref('bolaSonora', this.checked); });
    $('chk-contraste').addEventListener('change', function () { mudarPref('contraste', this.checked); });
    $('chk-texto').addEventListener('change', function () { mudarPref('textoGrande', this.checked); });
    $('chk-movimento').addEventListener('change', function () { mudarPref('menosMov', this.checked); });
    $('chk-atalhos').addEventListener('change', function () { mudarPref('atalhos', this.checked); });
    $('sel-cartoes').addEventListener('change', function () { mudarPref('emCima', this.value); });
    $('btn-ajuda').addEventListener('click', abrirAjuda);
    document.querySelectorAll('[data-copiar]').forEach(function (b) {
      b.addEventListener('click', function () { copiar($(b.getAttribute('data-copiar')).value, 'Copiado.'); });
    });
    // treinador
    $('sel-time-treinador').addEventListener('change', atualizarTreinador);
    document.querySelectorAll('input[name=ment]').forEach(function (r) {
      r.addEventListener('change', function () { if (r.checked) mudarMentalidade(r.value); });
    });
    $('btn-sub').addEventListener('click', function () {
      var t = parseInt($('sel-time-treinador').value, 10);
      enviarComando({ time: t, substituir: { sai: parseInt($('sel-sai').value, 10), entra: parseInt($('sel-entra').value, 10) } });
    });
    // jogador da torcida
    $('form-jogador').addEventListener('submit', enviarJogador);
    $('btn-link').addEventListener('click', copiarLinkConvite);
    // exportar
    $('btn-gravar').addEventListener('click', function () { gravarClipe(parseInt($('sel-clipe').value, 10)); });
    $('btn-gravar-gol').addEventListener('click', function () { verReplay(true); });
    if ($('btn-melhores')) $('btn-melhores').addEventListener('click', gravarMelhoresMomentos);
    if ($('in-musica')) $('in-musica').addEventListener('change', function () { carregarMusica(this.files && this.files[0]); });
    $('btn-card').addEventListener('click', baixarCard);
    // ao vivo
    $('btn-conectar').addEventListener('click', function () { conectar($('in-servidor').value); });
    $('btn-desconectar').addEventListener('click', function () { desconectar(false); novoJogo(); });
    document.addEventListener('keydown', atalho);
    window.addEventListener('resize', function () { if (app.v2d) app.v2d.redimensionar(); if (app.v3d) app.v3d.redimensionar(); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (app.v2d) app.v2d.redimensionar(); if (app.v3d) app.v3d.redimensionar(); }).observe($('palco'));
  }
  // ===================== substituição na tela (placa do quarto árbitro) =====================
  function jogadorPorNome(t, nome) {
    var T = app.info.times[t], r = null;
    T.escalacao.concat(T.reservas).forEach(function (j) { if (!r && j.nome === nome) r = j; });
    return r;
  }
  // cartão na tela, como na TV: cor, time, número e nome (some em 5 s)
  function mostrarCartao(ev) {
    var T = app.info.times[ev.time], box = $('tv-cartao'); if (!T || !box) return;
    var j = jogadorPorNome(ev.time, ev.nome);
    box.className = 'tv-cartao ' + (ev.cor === 'vermelho' ? 'verm' + (ev.segundo ? ' dois' : '') : 'amar');
    // o cartão aparece desenhado; o texto fica só com o time (e "expulso" no vermelho). O leitor de tela ouve a narração.
    $('tv-cartao-tipo').textContent = (T.sigla || T.nome) + (ev.cor === 'vermelho' ? ' • EXPULSO' : '');
    $('tv-cartao-nome').textContent = (j && j.numero ? j.numero + ' ' : '') + ev.nome;
    box.hidden = false; app.cartaoAte = agora() + 5000;
  }
  // ===================== tira-teima do impedimento =====================
  // quadradinho no canto da tela: o lance visto de cima, do passe até a bandeira, e depois parado no passe com a linha.
  // O jogo não para: é só uma janelinha, com os quadros que já aconteceram (igual pra todo mundo).
  function mostrarTiraTeima(ev) {
    var box = $('tv-tirateima'), cv = $('cv-tirateima');
    var fr = framesDisponiveis(), lista = [];
    if (!box || !cv || !app.info || !fr || !fr.length || ev.kPasse === undefined || ev.linhaX === undefined) return;
    for (var i = 0; i < fr.length; i++) { var f = fr[i]; if (f[0] > ev.k) break; if (f[0] >= ev.kPasse - 12) lista.push(f); }
    if (lista.length < 2) return;
    var passe = lista[0]; lista.forEach(function (f) { if (f[0] <= ev.kPasse) passe = f; });
    app.tiraTeima = { ev: ev, lista: lista, passe: passe, t0: agora(), ate: agora() + 9000 };
    box.hidden = false;
  }
  function fecharTiraTeima() { app.tiraTeima = null; if ($('tv-tirateima')) $('tv-tirateima').hidden = true; }
  function desenharTiraTeima() {
    var tt = app.tiraTeima; if (!tt) return;
    if (agora() > tt.ate || !app.info) return fecharTiraTeima();
    var cv = $('cv-tirateima'), x = cv.getContext('2d'), W = cv.width, H = cv.height, info = app.info, n = info.n;
    var C = info.campo, MW = C.w / 2, MH = C.h / 2, top = 30, mg = 10, sx = (W - 2 * mg) / C.w, sy = (H - top - mg) / C.h;
    var X = function (v) { return mg + (v + MW) * sx; }, Y = function (v) { return top + (v + MH) * sy; };
    var t = (agora() - tt.t0) / 1000, tocando = t < 5, f;
    if (tocando) f = tt.lista[Math.min(tt.lista.length - 1, Math.floor(t / 5 * tt.lista.length))];
    else f = tt.passe;
    // gramado com faixas e as linhas
    x.fillStyle = '#0b1220'; x.fillRect(0, 0, W, H);
    for (var k = 0; k < 10; k++) { x.fillStyle = k % 2 ? '#2f8a3e' : '#2a7d38'; x.fillRect(X(-MW + k * C.w / 10), Y(-MH), C.w / 10 * sx + 1, C.h * sy); }
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5;
    x.strokeRect(X(-MW), Y(-MH), C.w * sx, C.h * sy);
    x.beginPath(); x.moveTo(X(0), Y(-MH)); x.lineTo(X(0), Y(MH)); x.stroke();
    x.beginPath(); x.arc(X(0), Y(0), C.circulo * sx, 0, Math.PI * 2); x.stroke();
    [-1, 1].forEach(function (lado) { var a = C.area, aw = Math.min(C.h - 4, 40.3 * C.w / 105); x.strokeRect(lado < 0 ? X(-MW) : X(MW - a), Y(-aw / 2), a * sx, aw * sy); });
    // a linha do impedimento (do penúltimo defensor, na hora do passe)
    var lx = X(tt.ev.linhaX);
    x.save(); x.strokeStyle = '#facc15'; x.lineWidth = 3; x.setLineDash(tocando ? [6, 5] : []);
    x.beginPath(); x.moveTo(lx, Y(-MH)); x.lineTo(lx, Y(MH)); x.stroke(); x.restore();
    // jogadores e bola
    for (var i = 0; i < n * 2; i++) {
      var px = X(f[5 + i * 2]), py = Y(f[6 + i * 2]), T = info.times[i < n ? 0 : 1];
      x.fillStyle = (T.cores && T.cores.primaria) || (i < n ? '#1d4ed8' : '#dc2626');
      x.beginPath(); x.arc(px, py, 5.5, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.stroke();
      if (i === tt.ev.idx || i === tt.ev.de) {
        x.strokeStyle = i === tt.ev.idx ? '#ef4444' : '#ffffff'; x.lineWidth = 2.5;
        x.beginPath(); x.arc(px, py, 10, 0, Math.PI * 2); x.stroke();
      }
    }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(X(f[1]), Y(f[2]), 3.5, 0, Math.PI * 2); x.fill();
    // faixa de cima com o título e quanto ele estava à frente
    x.fillStyle = 'rgba(11,18,32,.95)'; x.fillRect(0, 0, W, top - 4);
    x.fillStyle = '#facc15'; x.font = '800 15px system-ui, Arial, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillText(tocando ? 'REPLAY • IMPEDIMENTO' : 'TIRA-TEIMA • NA HORA DO PASSE', 8, (top - 4) / 2);
    if (!tocando) {
      var jx = tt.passe[5 + tt.ev.idx * 2], dir = tt.ev.linhaX >= 0 ? 1 : -1, frente = Math.max(0, (jx - tt.ev.linhaX) * dir);
      x.textAlign = 'right'; x.fillStyle = '#fff'; x.font = '700 13px system-ui, Arial, sans-serif';
      x.fillText(tt.ev.nome + (frente >= 0.1 ? ' • ' + frente.toFixed(1).replace('.', ',') + ' m à frente' : ''), W - 34, (top - 4) / 2);
    }
  }
  function mostrarTroca(ev) {
    var T = app.info.times[ev.time]; if (!T) return;
    var saiNome = ev.tipo === 'aviso_troca' ? ev.nome : ev.outro, entraNome = ev.tipo === 'aviso_troca' ? ev.outro : ev.nome;
    var jS = jogadorPorNome(ev.time, saiNome) || (app.partida ? null : null), jE = jogadorPorNome(ev.time, entraNome);
    $('tv-sub-time').textContent = 'SUBSTITUIÇÃO • ' + (T.sigla || T.nome);
    $('tv-sub-sai').textContent = '▼ ' + (jS && jS.numero ? jS.numero + ' ' : '') + saiNome;
    $('tv-sub-entra').textContent = '▲ ' + (jE && jE.numero ? jE.numero + ' ' : '') + entraNome + (jE && jE.ovr ? ' • ' + jE.ovr : '');
    $('tv-sub').hidden = false; app.subAte = agora() + (ev.tipo === 'aviso_troca' ? 15000 : 5000);
  }

  // ===================== entrevista no intervalo e no fim =====================
  var PRAZO_ENTREVISTA = 45; // e o relógio para enquanto você escreve
  function abrirEntrevista(momento) {
    if (!window.LigaEntrevista || !app.info || app.modo !== 'local') return;
    var notas = null;
    try { notas = window.LigaPainel ? window.LigaPainel.calcular(app.eventosTodos, app.info) : null; } catch (e) { notas = null; }
    var E = window.LigaEntrevista.montar(momento, app.eventosTodos, app.info, notas);
    app.entrevista = { dados: E, ate: agora() + PRAZO_ENTREVISTA * 1000, t0: agora(), quemFala: 'reporter', legenda: E.pergunta, foto: null, fechaEm: 0 };
    $('tv-entrevista').classList.remove('respondido'); $('ent-resposta').textContent = '';
    var tEnt = app.info.times[E.time] || app.info.times[0];
    if (E.jogador && E.jogador.img) carregarImg(E.jogador.img).then(function (im) { if (app.entrevista && app.entrevista.dados === E) app.entrevista.foto = im; }).catch(function () {});
    if (window.LigaCenaEntrevista) $('ent-cena').setAttribute('aria-label', window.LigaCenaEntrevista.descrever(dadosCena(app.entrevista, tEnt)));
    setTimeout(function () { if (app.entrevista && app.entrevista.dados === E && app.entrevista.quemFala === 'reporter') app.entrevista.quemFala = ''; }, 4500);
    $('ent-titulo').textContent = (momento === 'fim' ? 'Entrevista no fim de jogo' : 'Entrevista no intervalo') + ' • ' + E.reporter;
    $('ent-pergunta').textContent = E.pergunta;
    var jg = E.jogador;
    $('ent-quem').textContent = 'Se você é ' + E.nome + (jg && jg.criado ? ' (jogador da torcida)' : '') + ', responda. Em ' + PRAZO_ENTREVISTA + ' segundos vai a resposta automática; enquanto você escreve, o relógio para.';
    var box = $('ent-opcoes'); box.innerHTML = '';
    E.opcoes.forEach(function (txt, k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'op'; b.textContent = txt;
      b.addEventListener('click', function () { responderEntrevista(txt, false); }); box.appendChild(b);
    });
    $('ent-texto').value = '';
    $('tv-entrevista').hidden = false;
    anunciar('Entrevista. ' + E.pergunta + ' Escolha uma resposta ou escreva a sua.', true);
    Voz.falar(E.pergunta, 3);
  }
  function dadosCena(e, T) {
    return { jogador: e.dados.jogador || { nome: e.dados.nome }, time: { nome: T.nome, sigla: T.sigla, cores: T.cores, uniforme: T.uniforme || {} }, reporter: e.dados.reporter,
             patrocinios: patroConfig(), quemFala: e.quemFala, legenda: e.legenda, t: (agora() - e.t0) / 1000, foto: e.foto, contraste: !!pref.contraste };
  }
  function tickEntrevista() {
    var e = app.entrevista;
    if (window.LigaCenaEntrevista && !$('tv-entrevista').hidden) {
      try { window.LigaCenaEntrevista.desenhar($('ent-cena'), dadosCena(e, app.info.times[e.dados.time] || app.info.times[0])); } catch (er) { /* cena é só enfeite */ }
    }
    if (e.fechaEm) { if (agora() >= e.fechaEm) fecharEntrevista(false); return; }
    var cx = $('ent-texto'), escrevendo = cx && document.activeElement === cx && cx.value.trim().length > 0;
    if (escrevendo || (e.digitouAte && agora() < e.digitouAte)) e.ate = Math.max(e.ate, agora() + 15000); // escrevendo: não corta a resposta
    var falta = Math.ceil((e.ate - agora()) / 1000);
    var txt = escrevendo ? 'Relógio parado enquanto você escreve' : falta > 0 ? 'Resposta automática em ' + falta + ' s' : '';
    if ($('ent-conta').textContent !== txt) $('ent-conta').textContent = txt;
    if (falta <= 0) responderEntrevista(e.dados.opcoes[e.dados.automatica], true);
  }
  function responderEntrevista(texto, automatica) {
    var e = app.entrevista; if (!e) return;
    var r = window.LigaEntrevista.limparResposta(texto);
    if (!r) return;
    var linha = e.dados.nome + ': "' + r + '"' + (automatica ? ' (resposta automática)' : '');
    linhaLance(e.dados.momento === 'fim' ? 90 : 45, 'Entrevista. ' + linha, 'p2');
    app.legenda = linha; app.legendaAte = agora() + 7000;
    anunciar(linha, false); Voz.falar(e.dados.nome + ' responde: ' + r, 2);
    // o jogador fala na frente do painel de patrocinadores por uns segundos e a entrevista fecha sozinha
    e.quemFala = 'jogador'; e.legenda = '"' + r + '"'; e.fechaEm = agora() + Math.min(9000, 3500 + r.length * 55);
    $('tv-entrevista').classList.add('respondido'); $('ent-resposta').textContent = linha;
    setTimeout(function () { if (app.entrevista === e) e.quemFala = ''; }, Math.min(8000, 2500 + r.length * 50));
  }
  function fecharEntrevista(silencioso) { app.entrevista = null; $('tv-entrevista').hidden = true; $('ent-conta').textContent = ''; }

  // ===================== formação: escolher e arrastar cada jogador =====================
  var form = { t: 0, pos: [] };
  function montarCampoFormacao(t) {
    if (!app.info) return;
    var T = app.info.times[t], sel = $('sel-formacao'), n = app.info.n;
    form.t = t; form.pos = (T.slots || []).map(function (sl) { return [sl[1], sl[2]]; });
    sel.innerHTML = '';
    Object.keys(Sim.FORMACOES).forEach(function (k) { if (Sim.FORMACOES[k].length !== n) return; var o = document.createElement('option'); o.value = k; o.textContent = k; sel.appendChild(o); });
    var op = document.createElement('option'); op.value = 'personalizada'; op.textContent = 'Personalizada (do seu jeito)'; sel.appendChild(op);
    sel.value = T.formacao in Sim.FORMACOES || T.formacao === 'personalizada' ? T.formacao : sel.options[0].value;
    desenharCampoFormacao();
  }
  function desenharCampoFormacao() {
    var campo = $('campo-formacao'), T = app.info.times[form.t];
    campo.innerHTML = '';
    T.escalacao.forEach(function (j, k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'peca';
      b.style.background = T.cores.primaria; b.style.color = corTexto(T.cores.primaria);
      b.textContent = j.numero + ' ' + j.ovr;
      b.setAttribute('aria-label', j.nome + ', ' + Sim.NOME_POSICAO[j.pos] + ', overall ' + j.ovr + '. ' + descreverPos(form.pos[k]));
      posicionarPeca(b, k);
      ligarArraste(b, k);
      campo.appendChild(b);
    });
  }
  function descreverPos(p) {
    if (!p) return '';
    var fundo = p[0] < 0.3 ? 'na defesa' : p[0] < 0.55 ? 'no meio' : 'no ataque';
    var lado = p[1] < 0.33 ? 'pela esquerda' : p[1] > 0.67 ? 'pela direita' : 'pelo centro';
    return fundo + ', ' + lado + '.';
  }
  function limitarPos(k, x, y) { return k === 0 ? [clamp(x, 0.02, 0.12), clamp(y, 0.35, 0.65)] : [clamp(x, 0.08, 0.85), clamp(y, 0.04, 0.96)]; }
  function posicionarPeca(b, k) { b.style.left = (form.pos[k][0] * 100) + '%'; b.style.top = (form.pos[k][1] * 100) + '%'; }
  function ligarArraste(b, k) {
    var campo = $('campo-formacao');
    b.addEventListener('pointerdown', function (e) {
      b.setPointerCapture && b.setPointerCapture(e.pointerId); b.focus();
      var mover = function (ev) {
        var r = campo.getBoundingClientRect(); if (r.width < 2) return;
        form.pos[k] = limitarPos(k, (ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height);
        posicionarPeca(b, k); $('sel-formacao').value = 'personalizada';
      };
      var soltar = function () { b.removeEventListener('pointermove', mover); b.removeEventListener('pointerup', soltar);
        b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/\. [^.]*, [^.]*\.$/, '. ') + descreverPos(form.pos[k])); };
      b.addEventListener('pointermove', mover); b.addEventListener('pointerup', soltar);
    });
    b.addEventListener('keydown', function (e) {
      var d = { ArrowRight: [0.03, 0], ArrowLeft: [-0.03, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      form.pos[k] = limitarPos(k, form.pos[k][0] + d[0], form.pos[k][1] + d[1]);
      posicionarPeca(b, k); $('sel-formacao').value = 'personalizada';
      anunciar(app.info.times[form.t].escalacao[k].nome + ' ' + descreverPos(form.pos[k]), false);
    });
  }
  function aplicarFormacao() {
    var t = form.t, f = $('sel-formacao').value;
    if (f !== 'personalizada' && Sim.FORMACOES[f]) enviarComando({ time: t, formacao: f });
    else enviarComando({ time: t, posicoes: form.pos.map(function (p) { return [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]; }) });
    setTimeout(function () { if (app.partida) app.info = app.partida.info(); if (app.v3d && app.v3d.info && app.info && app.v3d.info !== app.info) app.v3d.info.times = app.info.times; atualizarTreinador(); }, 300);
  }

  function alternarTelaCheia() {
    var palco = $('palco'), b = $('btn-tela-cheia');
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (document.body.classList.contains('tela-grande')) {
      document.body.classList.remove('tela-grande'); b.textContent = 'Tela cheia'; b.setAttribute('aria-pressed', 'false');
    } else if (palco.requestFullscreen) {
      palco.requestFullscreen().catch(function () { document.body.classList.add('tela-grande'); b.textContent = 'Janela menor'; b.setAttribute('aria-pressed', 'true'); });
    } else { document.body.classList.add('tela-grande'); b.textContent = 'Janela menor'; b.setAttribute('aria-pressed', 'true'); }
    setTimeout(function () { if (app.v3d) app.v3d.redimensionar(); if (app.v2d) app.v2d.redimensionar(); }, 120);
  }
  function abrirAjuda() { var d = $('dlg-ajuda'); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  function copiar(texto, aviso) {
    var ok = function () { anunciar(aviso, false); setStatus('status-export', aviso, 'ok'); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(texto).then(ok, function () { copiarVelho(texto); ok(); });
    else { copiarVelho(texto); ok(); }
  }
  function copiarVelho(texto) {
    var t = document.createElement('textarea'); t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) { /* ignora */ } document.body.removeChild(t);
  }
  function atalho(e) {
    if (!pref.atalhos || e.ctrlKey || e.metaKey || e.altKey) return;
    var alvo = e.target, tag = (alvo.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || alvo.isContentEditable) return;
    if ($('dlg-ajuda').open) return;
    var k = e.key;
    if (k === ' ' || k === 'Spacebar') { if (tag === 'button' || tag === 'a' || tag === 'summary') return; e.preventDefault(); alternarPlay(); }
    else if (k === 'p' || k === 'P') falarSituacao();
    else if (k === 'l' || k === 'L') { Abas.mostrar('aba-lances'); $('lances').focus(); }
    else if (k === 'n' || k === 'N') $('btn-voz').click();
    else if (k === 'b' || k === 'B') { Som.garantir(); mudarPref('bolaSonora', !pref.bolaSonora, pref.bolaSonora ? 'Som da bola desligado.' : 'Som da bola ligado.'); }
    else if (k === 'v' || k === 'V') { if (app.v3d) $('btn-visao').click(); else anunciar('A visão 3D não carregou. Seguimos nas bolinhas.', false); }
    else if (k === 'k' || k === 'K') { var cams = ['tv', 'tvaberta', 'cima', 'bola'], nomes = { tv: 'Câmera de TV, perto do lance', tvaberta: 'Câmera de TV aberta', cima: 'Câmera de cima', bola: 'Câmera atrás da bola' };
      var nova = cams[(cams.indexOf(pref.camera) + 1) % cams.length]; mudarPref('camera', nova, nomes[nova] + '.'); }
    else if (k === 'c' || k === 'C') mudarPref('contraste', !pref.contraste, pref.contraste ? 'Alto contraste desligado.' : 'Alto contraste ligado.');
    else if (k === '+' || k === '=') mudarVel(1);
    else if (k === '-' || k === '_') mudarVel(-1);
    else if (k === 'r' || k === 'R') verReplay(false);
    else if (k === '1' || k === '2' || k === '3') {
      var m = Sim.MENTALIDADES[parseInt(k, 10) - 1];
      document.querySelectorAll('input[name=ment]').forEach(function (r) { r.checked = r.value === m; });
      mudarMentalidade(m);
    }
    else if (k === '?' || k === 'h' || k === 'H') abrirAjuda();
    else if (k === 'f' || k === 'F') alternarTelaCheia();
  }
  function mudarVel(d) {
    if (app.trava && app.modo === 'local') { anunciar('Jogo ao vivo da liga: não dá pra acelerar. Na reprise dá.', false); return; }
    var ops = [0.5, 1, 2, 4, 8, 16], i = clamp(ops.indexOf(app.vel) + d, 0, ops.length - 1);
    app.vel = ops[i]; $('sel-vel').value = String(app.vel);
    anunciar('Velocidade ' + String(app.vel).replace('.', ',') + ' vezes.', false);
  }

  // ===================== treinador =====================
  function atualizarTreinador() {
    if (!app.info) return;
    var sel = $('sel-time-treinador'), t = parseInt(sel.value, 10) || 0;
    sel.options[0].textContent = app.info.times[0].nome; sel.options[1].textContent = app.info.times[1].nome;
    var T = app.info.times[t];
    document.querySelectorAll('input[name=ment]').forEach(function (r) { r.checked = r.value === T.mentalidade; });
    document.querySelectorAll('select[data-tatica]').forEach(function (s) { var k = s.getAttribute('data-tatica'); if (T[k]) s.value = T[k]; });
    var sai = $('sel-sai'), entra = $('sel-entra'); sai.innerHTML = ''; entra.innerHTML = '';
    T.escalacao.forEach(function (j, s) { var o = document.createElement('option'); o.value = s; o.textContent = j.numero + ' • ' + j.nome + ' (' + Sim.NOME_POSICAO[j.pos] + ', overall ' + j.ovr + ')' + (j.criado ? ' ★' : ''); sai.appendChild(o); });
    T.reservas.forEach(function (j, s) { var o = document.createElement('option'); o.value = s; o.textContent = j.numero + ' • ' + j.nome + ' (' + Sim.NOME_POSICAO[j.pos] + ', overall ' + j.ovr + ')' + (j.criado ? ' ★' : ''); entra.appendChild(o); });
    montarCampoFormacao(t);
    $('btn-sub').disabled = !T.reservas.length || T.subs >= 5;
    $('campo-token').hidden = app.modo !== 'aovivo';
  }
  // marcação, passe, linha e finalização durante o jogo (no jogo da liga vale pra todo mundo)
  document.querySelectorAll('select[data-tatica]').forEach(function (s) {
    s.addEventListener('change', function () {
      var c = { time: parseInt($('sel-time-treinador').value, 10) || 0 }; c[s.getAttribute('data-tatica')] = s.value; enviarComando(c);
    });
  });
  function mudarMentalidade(m) {
    enviarComando({ time: parseInt($('sel-time-treinador').value, 10) || 0, mentalidade: m });
  }
  function enviarComando(cmd) {
    if (app.oficial && app.trava && app.modo === 'local' && app.partida) {
      if (app.fimAnunciado) return setStatus('status-treinador', 'O jogo já acabou.', 'erro');
      var o = app.oficial, sig = cmd.time === 1 ? o.fora : o.casa, c2 = JSON.parse(JSON.stringify(cmd)); delete c2.time;
      // vale daqui a 2,5 s de jogo: dá tempo de chegar na tela de todo mundo antes do lance
      var tick = tickAtual() + 25;
      setStatus('status-treinador', 'Mandando pro servidor da liga...', 'ok');
      pedirOficial('POST', 'liga/acao', { fn: 'comandoAoVivo', args: [sig, o.id, c2, tick] }).then(function (r) {
        if (r.ok) { setStatus('status-treinador', 'Comando aceito: vale pra todo mundo a partir do próximo lance.', 'ok'); o.assin = o.assin + '*'; puxarJogoOficial(); }
        else if (r.erro === 'Essa ação não existe.') setStatus('status-treinador', 'O servidor da liga ainda não sabe mexer no time durante o jogo (falta atualizar o servidor). Nada mudou, pra não ficar diferente pros outros.', 'erro');
        else setStatus('status-treinador', 'O servidor recusou: ' + (r.erro || 'erro'), 'erro');
      }, function () { setStatus('status-treinador', 'Não consegui falar com o servidor da liga. Nada mudou.', 'erro'); });
      return;
    }
    if (app.modo === 'local' && app.partida) {
      if (app.fimAnunciado) return setStatus('status-treinador', 'O jogo já acabou.', 'erro');
      app.partida.comando(cmd);
      setStatus('status-treinador', 'Comando enviado. Vale a partir do próximo lance.', 'ok');
      if (!app.rodando) { app.fA = app.fB; app.fB = app.partida.passo(); puxarEventosLocais(); }
      return;
    }
    if (app.modo === 'aovivo') {
      var token = $('in-token').value;
      if (!token) return setStatus('status-treinador', 'Digite o código do treinador do servidor.', 'erro');
      fetch(new URL('comando', app.servidor), { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify(cmd) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) { setStatus('status-treinador', x.ok ? 'Comando aceito pelo servidor.' : ('O servidor recusou: ' + (x.j.erro || 'erro')), x.ok ? 'ok' : 'erro'); })
        .catch(function () { setStatus('status-treinador', 'Não consegui falar com o servidor.', 'erro'); });
    }
  }

  // ===================== jogador da torcida =====================
  function listarExtras() {
    var ul = $('lista-extras'); ul.innerHTML = '';
    if (!app.extras.length) { var li0 = document.createElement('li'); li0.textContent = 'Nenhum ainda.'; ul.appendChild(li0); return; }
    app.extras.forEach(function (e, i) {
      var li = document.createElement('li');
      var timeNome = (LT.porSigla(e.time) || {}).nome || (e.time ? e.time : 'time da casa');
      li.appendChild(document.createTextNode(e.nome + ' (' + Sim.NOME_POSICAO[e.pos] + ', ' + timeNome + ')' + (e.img ? '' : ', sem imagem') + ' '));
      var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Tirar ' + e.nome;
      b.addEventListener('click', function () { app.extras.splice(i, 1); guardarExtras(); listarExtras(); anunciar(e.nome + ' saiu da lista. Vale no próximo jogo.', false); });
      li.appendChild(b); ul.appendChild(li);
    });
  }
  function lerArquivoImagem(arq) {
    return new Promise(function (res, rej) {
      if (!arq) return res('');
      if (!/^image\//.test(arq.type)) return rej(new Error('O arquivo não é uma imagem.'));
      var url = URL.createObjectURL(arq), im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'), lado = 320; c.width = c.height = lado;
        desenharCover(c.getContext('2d'), im, 0, 0, lado, lado, true);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.86));
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Não consegui abrir essa imagem.')); };
      im.src = url;
    });
  }
  function enviarJogador(ev) {
    ev.preventDefault();
    var nome = $('j-nome').value.trim();
    if (!nome) { setStatus('status-jogador', 'Falta o nome do jogador.', 'erro'); $('j-nome').setAttribute('aria-invalid', 'true'); $('j-nome').focus(); return; }
    $('j-nome').removeAttribute('aria-invalid');
    var link = $('j-img').value.trim();
    if (link && !imagemValida(link)) { setStatus('status-jogador', 'O link da imagem precisa começar com https://', 'erro'); $('j-img').focus(); return; }
    lerArquivoImagem($('j-arquivo').files[0]).then(function (dataUrl) {
      var extra = normalizarExtra({ nome: nome, pos: $('j-pos').value, img: dataUrl || link, time: $('j-time').value,
        numero: $('j-numero').value, alt: $('j-alt').value, origem: dataUrl ? 'arquivo' : 'site', guardar: $('j-guardar').checked });
      app.extras.push(extra); guardarExtras(); listarExtras();
      var dest = LT.porSigla(extra.time);
      novoJogo({ casa: extra.time, fora: (dest && $('sel-fora').value === extra.time) ? '' : $('sel-fora').value, semente: novaSemente() });
      $('sel-casa').value = app.info.times[0].sigla; $('sel-fora').value = app.info.times[1].sigla;
      setStatus('status-jogador', nome + ' entrou no ' + app.info.times[0].nome + '. Aperte Começar pra ver a estreia.', 'ok');
      $('form-jogador').reset(); $('j-guardar').checked = true;
    }).catch(function (e) { setStatus('status-jogador', e.message, 'erro'); });
  }
  function copiarLinkConvite() {
    var u = new URL(location.href.split('?')[0]);
    if (app.info) { u.searchParams.set('casa', app.info.times[0].sigla); u.searchParams.set('fora', app.info.times[1].sigla); }
    var fora = 0;
    app.extras.forEach(function (e) {
      if (/^data:/i.test(e.img)) { fora++; return; }
      u.searchParams.append('jogador', [e.nome, e.pos, e.img, e.time, e.numero || '', e.alt].join(';'));
    });
    copiar(u.toString(), 'Link copiado.' + (fora ? ' ' + fora + ' jogador(es) com foto do aparelho ficaram de fora: a foto precisa estar num endereço https.' : ''));
    setStatus('status-jogador', 'Link copiado.' + (fora ? ' Fotos tiradas do aparelho não cabem no link: suba a imagem num endereço https.' : ''), 'ok');
  }

  // ===================== replay =====================
  function framesDisponiveis() { return app.modo === 'aovivo' || (app.replay && app.replay.voltar === 'aovivo') ? app.framesVivo : (app.partida ? app.partida.frames : []); }
  function verReplay(gravar) {
    if (app.replay) return;
    var g = app.ultimoGol;
    if (!g) { anunciar('Ainda não saiu gol nesse jogo.', true); setStatus('status-export', 'Ainda não saiu gol nesse jogo.', 'erro'); return; }
    var fr = framesDisponiveis(), idx = -1;
    for (var i = fr.length - 1; i >= 0; i--) if (fr[i][0] <= g.k) { idx = i; break; }
    if (idx < 0) { setStatus('status-export', 'O lance do gol já saiu da memória.', 'erro'); return; }
    var ini = Math.max(0, idx - 70), fim = Math.min(fr.length - 1, idx + 12);
    app.replay = { frames: fr.slice(ini, fim + 1), i: 0, acum: 0, vel: pref.menosMov ? 0.5 : 0.6, voltar: app.modo, rodava: app.rodando, gravar: gravar };
    app.fA = app.fB = app.replay.frames[0];
    app.tituloExtra = 'REPLAY • ' + g.min + "' • Gol de " + g.nome;
    app.modo = 'replay'; app.rodando = false; atualizarPlacar();
    anunciar('Replay do gol de ' + g.nome + ', aos ' + g.min + ' minutos.', true);
    if (gravar) {
      var dur = app.replay.frames.length / 10 / app.replay.vel + 1;
      gravarClipe(dur, 'replay-gol', 'REPLAY • Gol de ' + g.nome);
    }
  }
  function pararReplay() {
    var r = app.replay; if (!r) return;
    app.replay = null; app.modo = r.voltar; app.tituloExtra = '';
    if (r.voltar === 'local' && app.partida) { var fr = app.partida.frames; app.fB = fr[fr.length - 1]; app.fA = fr[fr.length - 2] || app.fB; }
    if (r.voltar === 'aovivo') { app.fB = app.framesVivo[app.framesVivo.length - 1] || app.fB; app.fA = app.fB; }
    app.rodando = r.rodava; atualizarPlacar(); atualizarBotaoPlay();
    if (app.gravando && r.gravar) app.gravando.parar();
    if (r.aoAcabar) r.aoAcabar();
  }

  // ===================== exportar: clipe vertical, card e textos =====================
  function escolherMime() {
    var op = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (var i = 0; i < op.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(op[i])) return op[i];
    return '';
  }
  function quebrarTexto(ctx, texto, larg) {
    var palavras = String(texto).split(' '), linhas = [], l = '';
    palavras.forEach(function (p) { var t = l ? l + ' ' + p : p; if (ctx.measureText(t).width > larg && l) { linhas.push(l); l = p; } else l = t; });
    if (l) linhas.push(l); return linhas;
  }
  function compor(ctx, W, H, titulo) {
    var info = app.info, T = info.times;
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, T[0].cores.primaria); g.addColorStop(0.5, '#0b0b0b'); g.addColorStop(1, T[1].cores.primaria);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#c4b5fd'; ctx.font = 'bold 44px system-ui, sans-serif'; ctx.fillText('LIGA HUBLAB RP', W / 2, 92);
    if (window.LigaSimbolo) window.LigaSimbolo.selo(ctx, 92, 92, 66);
    ctx.fillStyle = '#e5e7eb'; ctx.font = '28px system-ui, sans-serif'; ctx.fillText('Jogo simulado por IA • personagens fictícios', W / 2, 136);
    // placar
    ctx.fillStyle = 'rgba(0,0,0,.75)'; roundRect(ctx, 40, 170, W - 80, 180, 28); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.fillText(T[0].sigla, 80, 262);
    ctx.textAlign = 'right'; ctx.fillText(T[1].sigla, W - 80, 262);
    ctx.textAlign = 'center'; ctx.font = 'bold 104px system-ui, sans-serif'; ctx.fillText(app.placar[0] + ' x ' + app.placar[1], W / 2, 280);
    ctx.font = '34px system-ui, sans-serif'; ctx.fillStyle = '#fde68a'; ctx.fillText(relogioDe(tickAtual()), W / 2, 330);
    ctx.font = '26px system-ui, sans-serif'; ctx.fillStyle = '#e5e7eb';
    ctx.textAlign = 'left'; ctx.fillText(T[0].nome.slice(0, 20), 80, 312); ctx.textAlign = 'right'; ctx.fillText(T[1].nome.slice(0, 20), W - 80, 312);
    // campo (corte central da tela atual)
    var src = pref.visao === '3d' && app.v3d ? $('tela3d') : $('tela2d');
    var dy = 380, dh = 1120, sw = src.width, sh = src.height;
    if (sw > 0 && sh > 0) {
      var alvoAsp = W / dh, cw = Math.min(sw, sh * alvoAsp), ch = cw / alvoAsp;
      try { ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, dy, W, dh); } catch (e) { /* canvas indisponível */ }
    }
    if (titulo) { ctx.fillStyle = '#dc2626'; roundRect(ctx, 40, dy + 24, Math.min(W - 80, 60 + titulo.length * 22), 70, 16); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 38px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(titulo.slice(0, 40), 70, dy + 72); }
    // legenda queimada no vídeo (pra quem assiste sem som)
    var leg = agora() < app.legendaAte ? app.legenda : (situacaoCurta());
    ctx.font = 'bold 50px system-ui, sans-serif';
    var linhas = quebrarTexto(ctx, leg, W - 140).slice(0, 3);
    var alturaCaixa = 40 + linhas.length * 64;
    ctx.fillStyle = 'rgba(0,0,0,.85)'; roundRect(ctx, 40, 1530, W - 80, alturaCaixa, 24); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    linhas.forEach(function (l, i) { ctx.fillText(l, W / 2, 1590 + i * 64); });
    ctx.fillStyle = '#c4b5fd'; ctx.font = 'bold 34px system-ui, sans-serif'; ctx.fillText('#LigaHubLabRP', W / 2, H - 60);
  }
  function situacaoCurta() {
    if (!app.info || !app.fB) return '';
    var f = app.fB, n = app.info.n, d = f[4];
    if (d < 0) return 'Bola rolando';
    var t = d < n ? 0 : 1, j = app.info.times[t].escalacao[d % n];
    return j.nome + ' com a bola';
  }
  function gravarClipe(segundos, prefixo, titulo) {
    if (app.gravando) { setStatus('status-export', 'Já tem uma gravação em andamento.', 'erro'); return; }
    var cv = document.createElement('canvas');
    if (!window.MediaRecorder || !cv.captureStream) {
      setStatus('status-export', 'Este navegador não grava vídeo. Use Chrome, Edge ou Firefox no computador.', 'erro');
      if (app.replay && app.replay.gravar) app.replay.gravar = false;
      return;
    }
    cv.width = 1080; cv.height = 1920;
    var ctx = cv.getContext('2d'), stream = cv.captureStream(30);
    if (Som.garantir()) {
      if (!Som.destRec) { Som.destRec = Som.ctx.createMediaStreamDestination(); Som.mestre.connect(Som.destRec); }
      Som.destRec.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); });
    }
    var mime = escolherMime(), rec;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6000000 } : undefined); }
    catch (e) { setStatus('status-export', 'Não consegui começar a gravação: ' + e.message, 'erro'); return; }
    var pedacos = [], tipo = mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
    rec.ondataavailable = function (e) { if (e.data && e.data.size) pedacos.push(e.data); };
    rec.onstop = function () {
      var blob = new Blob(pedacos, { type: (rec.mimeType || 'video/' + tipo).split(';')[0] });
      var nome = (prefixo || 'clipe') + '-' + app.info.times[0].sigla + '-x-' + app.info.times[1].sigla + '.' + tipo;
      entregar(blob, nome, 'vídeo');
    };
    if (app.modo === 'local' && !app.rodando && !app.fimAnunciado && !app.replay) alternarPlay();
    rec.start(500); tocarMusica();
    var fimEm = agora() + segundos * 1000;
    app.gravando = {
      quadro: function () { compor(ctx, 1080, 1920, app.replay ? app.tituloExtra : titulo); if (agora() >= fimEm) this.parar(); },
      parar: function () { if (app.gravando !== this) return; app.gravando = null; pararMusica(); try { rec.stop(); } catch (e) { /* já parou */ } stream.getVideoTracks().forEach(function (t) { t.stop(); }); }
    };
    setStatus('status-export', 'Gravando ' + Math.round(segundos) + ' segundos… a gravação para sozinha.', '');
    anunciar('Gravando clipe.', false);
  }
  // ===================== música de fundo e narração gravada dentro do vídeo =====================
  // A música (MP3 do Suno ou sem direitos autorais) toca baixinha e abaixa sozinha quando o narrador fala.
  // A narração gravada (a sua voz) só entra no arquivo quando a página está aberta por http (site ou GRAVAR-VIDEOS.bat):
  // aberta direto do arquivo (file://), o navegador não deixa misturar o áudio e a voz só sai na caixa de som.
  var Musica = { buf: null, nome: '', no: null, ganho: null, vozes: 0 };
  function carregarMusica(arq) {
    if (!arq) { Musica.buf = null; Musica.nome = ''; setStatus('status-export', 'Sem música de fundo.', ''); return; }
    if (!Som.garantir()) { setStatus('status-export', 'Este navegador não toca áudio pela página.', 'erro'); return; }
    if (arq.size > 30 * 1024 * 1024) { setStatus('status-export', 'Essa música passa de 30 MB. Use um MP3 menor.', 'erro'); return; }
    var leitor = new FileReader();
    leitor.onload = function () {
      Som.ctx.decodeAudioData(leitor.result, function (buf) {
        Musica.buf = buf; Musica.nome = arq.name;
        setStatus('status-export', 'Música pronta: ' + arq.name + '. Ela entra baixinha nos vídeos que você gravar.', 'ok');
      }, function () { setStatus('status-export', 'Não consegui ler essa música. Tente um MP3.', 'erro'); });
    };
    leitor.readAsArrayBuffer(arq);
  }
  function volumeMusica() { return Musica.vozes > 0 ? 0.06 : 0.2; }
  function tocarMusica() {
    if (!Musica.buf || Musica.no || !Som.garantir()) return;
    var s = Som.ctx.createBufferSource(), g = Som.ctx.createGain();
    s.buffer = Musica.buf; s.loop = true; g.gain.value = 0;
    s.connect(g); g.connect(Som.mestre); s.start();
    g.gain.setTargetAtTime(volumeMusica(), Som.ctx.currentTime, 0.4);
    Musica.no = s; Musica.ganho = g;
  }
  function pararMusica() {
    var s = Musica.no, g = Musica.ganho; Musica.no = null; Musica.ganho = null;
    if (!s) return;
    try { g.gain.setTargetAtTime(0, Som.ctx.currentTime, 0.2); s.stop(Som.ctx.currentTime + 1); } catch (e) { try { s.stop(); } catch (e2) { /* já parou */ } }
  }
  function ajustarMusica() { if (Musica.ganho && Som.ctx) { var t = Som.ctx.currentTime; Musica.ganho.gain.cancelScheduledValues(t); Musica.ganho.gain.setTargetAtTime(volumeMusica(), t, 0.15); } }
  function podeMisturarVoz() { return /^https?:$/.test(location.protocol); }
  if (window.LigaVozGravada && window.LigaVozGravada._criador) window.LigaVozGravada._criador(function (src) {
    var a = new Audio(src), falando = false;
    function fim() { if (falando) { falando = false; Musica.vozes = Math.max(0, Musica.vozes - 1); ajustarMusica(); } }
    a.addEventListener('playing', function () { if (!falando) { falando = true; Musica.vozes++; ajustarMusica(); } });
    a.addEventListener('ended', fim); a.addEventListener('error', fim); a.addEventListener('pause', fim);
    // gravando: a voz passa pelo mesmo mixer do vídeo (e continua saindo na caixa de som)
    if (app.gravando && podeMisturarVoz() && Som.garantir()) { try { Som.ctx.createMediaElementSource(a).connect(Som.mestre); } catch (e) { /* toca normal */ } }
    return a;
  });

  // ===================== vídeo dos melhores momentos =====================
  // Capa com o placar, os gols e as melhores chances do jogo em sequência (com narração, placar e legenda) e,
  // no fim, o convite pra entrar na liga. Funciona com o jogo do aparelho: se ele ainda não acabou, o resto é
  // simulado na hora, igualzinho (mesma semente e mesmos comandos).
  function partidaCompleta() {
    if (app.modo !== 'local' || !app.partida || !app.opPartida) return null;
    var p = app.partida;
    if (!p.estado().fim) {
      p = Sim.criarPartida(Object.assign({}, app.opPartida, { comandos: (app.opPartida.comandos || []).concat(app.partida.comandosAplicados || []) }));
      p.rodarAteFim();
    }
    return { frames: p.frames, eventos: p.eventos, placar: p.estado().placar.slice() };
  }
  var TIPOS_CHANCE = { trave: 3, espalmada: 2, defesa: 1 };
  function montarLances(d) {
    var placar = [0, 0], gols = [], chances = [];
    d.eventos.forEach(function (ev) {
      if (ev.tipo === 'gol') { gols.push({ ev: ev, antes: placar.slice(), depois: (ev.placar || placar).slice() }); if (ev.placar) placar = ev.placar.slice(); }
      else if (TIPOS_CHANCE[ev.tipo] && (ev.tipo !== 'defesa' || ev.prio >= 2)) chances.push({ ev: ev, antes: placar.slice(), depois: placar.slice() });
    });
    var lances = gols.slice(0, 6), dur = 0, LIMITE = 56;
    function duracao(l) { return l.ev.tipo === 'gol' ? 10.6 : 6.9; }
    lances.forEach(function (l) { dur += duracao(l); });
    chances.sort(function (a, b) { return (TIPOS_CHANCE[b.ev.tipo] - TIPOS_CHANCE[a.ev.tipo]) || (a.ev.k - b.ev.k); });
    chances.forEach(function (l) {
      if (dur + duracao(l) > LIMITE || lances.length >= 7) return;
      if (lances.some(function (x) { return Math.abs(x.ev.k - l.ev.k) < 80; })) return; // não repete o mesmo lance
      lances.push(l); dur += duracao(l);
    });
    lances.sort(function (a, b) { return a.ev.k - b.ev.k; });
    var fr = d.frames;
    return lances.map(function (l) {
      var gol = l.ev.tipo === 'gol', idx = -1;
      for (var i = fr.length - 1; i >= 0; i--) if (fr[i][0] <= l.ev.k) { idx = i; break; }
      var ini = Math.max(0, idx - (gol ? 70 : 45)), fim = Math.min(fr.length - 1, idx + (gol ? 15 : 10));
      var min = (l.ev.minTexto || l.ev.min) + "'";
      var titulo = gol ? 'GOL • ' + min + ' • ' + (l.ev.nome || '') : (l.ev.tipo === 'trave' ? 'NA TRAVE • ' + min : 'QUE DEFESA • ' + min);
      return { ev: l.ev, antes: l.antes, depois: l.depois, frames: fr.slice(ini, fim + 1), titulo: titulo.slice(0, 40) };
    }).filter(function (l) { return l.frames.length > 5; });
  }
  function desenharFundoTimes(ctx, W, H) {
    var T = app.info.times, g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, T[0].cores.primaria); g.addColorStop(0.5, '#0b0b0b'); g.addColorStop(1, T[1].cores.primaria);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, W, H);
  }
  function desenharCapaMM(ctx, W, H, mm) {
    var T = app.info.times, p = mm.dados.placar;
    desenharFundoTimes(ctx, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (window.LigaSimbolo) window.LigaSimbolo.selo(ctx, W / 2, 230, 110);
    ctx.fillStyle = '#c4b5fd'; ctx.font = 'bold 46px system-ui, sans-serif'; ctx.fillText('LIGA HUBLAB RP', W / 2, 400);
    ctx.fillStyle = '#fde68a'; ctx.font = '900 92px system-ui, sans-serif'; ctx.fillText('MELHORES', W / 2, 560); ctx.fillText('MOMENTOS', W / 2, 660);
    ctx.fillStyle = 'rgba(0,0,0,.7)'; roundRect(ctx, 60, 760, W - 120, 330, 36); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 50px system-ui, sans-serif';
    ctx.fillText(T[0].nome.slice(0, 26), W / 2, 840); ctx.fillText(T[1].nome.slice(0, 26), W / 2, 1060);
    ctx.font = '900 150px system-ui, sans-serif'; ctx.fillText(p[0] + ' x ' + p[1], W / 2, 1000);
    var gols = mm.segs.filter(function (s) { return s.ev.tipo === 'gol'; });
    ctx.font = '38px system-ui, sans-serif'; ctx.fillStyle = '#e5e7eb';
    gols.slice(0, 6).forEach(function (s, i) { ctx.fillText('⚽ ' + (s.ev.minTexto || s.ev.min) + "' " + String(s.ev.nome || '').slice(0, 24) + ' (' + T[s.ev.time].sigla + ')', W / 2, 1200 + i * 56); });
    if (!gols.length) ctx.fillText('Sem gols, mas teve emoção', W / 2, 1200);
    ctx.fillStyle = '#c4b5fd'; ctx.font = '30px system-ui, sans-serif'; ctx.fillText('Jogo simulado • personagens fictícios', W / 2, H - 120);
    ctx.font = 'bold 34px system-ui, sans-serif'; ctx.fillText('#LigaHubLabRP', W / 2, H - 70);
  }
  function desenharConvite(ctx, W, H, mm) {
    var T = app.info.times, p = mm.dados.placar;
    desenharFundoTimes(ctx, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e5e7eb'; ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('Final: ' + T[0].sigla + ' ' + p[0] + ' x ' + p[1] + ' ' + T[1].sigla, W / 2, 200);
    if (window.LigaSimbolo) window.LigaSimbolo.selo(ctx, W / 2, 400, 120);
    ctx.fillStyle = '#fde68a'; ctx.font = '900 100px system-ui, sans-serif';
    ctx.fillText('QUER JOGAR', W / 2, 660); ctx.fillText('NA LIGA?', W / 2, 770);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('Crie seu jogador de graça', W / 2, 900);
    ctx.fillStyle = '#7c3aed'; roundRect(ctx, 120, 980, W - 240, 140, 70); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 70px system-ui, sans-serif'; ctx.fillText('hublab.agency', W / 2, 1073);
    ctx.fillStyle = 'rgba(0,0,0,.7)'; roundRect(ctx, 80, 1220, W - 160, 230, 32); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 48px system-ui, sans-serif'; ctx.fillText('Ou comenta QUERO', W / 2, 1310);
    ctx.font = '40px system-ui, sans-serif'; ctx.fillStyle = '#e5e7eb'; ctx.fillText('com o nome e a posição do seu jogador', W / 2, 1385);
    ctx.fillStyle = '#c4b5fd'; ctx.font = 'bold 34px system-ui, sans-serif'; ctx.fillText('#LigaHubLabRP', W / 2, H - 70);
  }
  function dispararLance(s) {
    var ev = s.ev, fala = narrar(ev);
    app.placar = s.depois.slice(); atualizarPlacar();
    app.legenda = fala; app.legendaAte = agora() + 5500;
    if (ev.tipo === 'gol') { Som.gol(); if (app.v3d) app.v3d.comemorar(ev.time); }
    else { Som.chute(0); Som.torcidaOnda(ev.tipo === 'trave' ? 0.55 : 0.42, 2.2, 1.4); if (app.v3d && app.v3d.reagir) app.v3d.reagir(); }
    var g = window.LigaVozGravada ? window.LigaVozGravada.grupos(ev, app.info.times) : [];
    if (!vozGravada(g, ev.k, 3)) Voz.falar(fala, 3);
  }
  function proximoLance() {
    var mm = app.mm; if (!mm) return;
    mm.i++;
    if (mm.i >= mm.segs.length) {
      mm.fase = 'convite'; mm.ate = agora() + 5000;
      app.placar = mm.dados.placar.slice(); atualizarPlacar(); Som.apitoFim();
      var gf = window.LigaVozGravada ? window.LigaVozGravada.grupos({ tipo: 'fim', placar: mm.dados.placar }, app.info.times) : [];
      vozGravada(gf, 'mm-fim', 3);
      return;
    }
    var s = mm.segs[mm.i];
    mm.fase = 'lance'; mm.disparou = false;
    app.placar = s.antes.slice();
    app.replay = { frames: s.frames, i: 0, acum: 0, vel: 0.8, voltar: 'local', rodava: false, gravar: false, aoAcabar: proximoLance };
    app.fA = app.fB = s.frames[0];
    app.tituloExtra = s.titulo; app.modo = 'replay'; app.legenda = ''; app.legendaAte = 0;
    atualizarPlacar();
  }
  function gravarMelhoresMomentos() {
    if (app.gravando) { setStatus('status-export', 'Já tem uma gravação em andamento.', 'erro'); return; }
    var cv = document.createElement('canvas');
    if (!window.MediaRecorder || !cv.captureStream) { setStatus('status-export', 'Este navegador não grava vídeo. Use Chrome, Edge ou Firefox no computador.', 'erro'); return; }
    if (app.replay) pararReplay();
    var dados = partidaCompleta();
    if (!dados) { setStatus('status-export', 'Os melhores momentos saem do jogo simulado aqui no aparelho. Comece um jogo (pode ser o da liga) e aperte de novo.', 'erro'); return; }
    var segs = montarLances(dados);
    cv.width = 1080; cv.height = 1920;
    var ctx = cv.getContext('2d'), stream = cv.captureStream(30);
    if (Som.garantir()) {
      if (!Som.destRec) { Som.destRec = Som.ctx.createMediaStreamDestination(); Som.mestre.connect(Som.destRec); }
      Som.destRec.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); });
    }
    var mime = escolherMime(), rec;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 7000000 } : undefined); }
    catch (e) { setStatus('status-export', 'Não consegui começar a gravação: ' + e.message, 'erro'); return; }
    var pedacos = [], tipo = mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm', rodava = app.rodando, placarAntes = app.placar.slice();
    var antes = { fA: app.fA, fB: app.fB };
    rec.ondataavailable = function (e) { if (e.data && e.data.size) pedacos.push(e.data); };
    rec.onstop = function () {
      var blob = new Blob(pedacos, { type: (rec.mimeType || 'video/' + tipo).split(';')[0] });
      entregar(blob, 'melhores-momentos-' + app.info.times[0].sigla + '-x-' + app.info.times[1].sigla + '.' + tipo, 'vídeo');
      $('txt-legenda').value = legendaMelhores(dados, segs);
    };
    if (app.rodando) { app.rodando = false; atualizarBotaoPlay(); }
    var mm = app.mm = { fase: 'capa', ate: agora() + 3200, segs: segs, i: -1, dados: dados };
    rec.start(500); tocarMusica(); Som.torcidaOnda(0.35, 3, 1);
    app.gravando = {
      quadro: function () {
        if (mm.fase === 'capa') { desenharCapaMM(ctx, 1080, 1920, mm); if (agora() >= mm.ate) proximoLance(); }
        else if (mm.fase === 'lance') {
          var s = mm.segs[mm.i];
          if (!mm.disparou && app.fB && app.fB[0] >= s.ev.k) { mm.disparou = true; dispararLance(s); }
          compor(ctx, 1080, 1920, s.titulo);
        } else { desenharConvite(ctx, 1080, 1920, mm); if (agora() >= mm.ate) this.parar(); }
      },
      parar: function () {
        if (app.gravando !== this) return;
        app.gravando = null; app.mm = null;
        if (app.replay) { app.replay.aoAcabar = null; pararReplay(); }
        app.placar = placarAntes; app.fA = antes.fA; app.fB = antes.fB; app.tituloExtra = ''; app.modo = 'local';
        app.rodando = rodava; atualizarPlacar(); atualizarBotaoPlay();
        pararMusica();
        try { rec.stop(); } catch (e) { /* já parou */ }
        stream.getVideoTracks().forEach(function (t) { t.stop(); });
      }
    };
    var seg = Math.round(3.2 + 5 + segs.reduce(function (a, s) { return a + s.frames.length / 8 + 0.8; }, 0));
    setStatus('status-export', 'Gravando os melhores momentos (' + segs.length + ' lances, uns ' + seg + ' segundos). Deixe esta aba aberta na frente até terminar.', '');
    anunciar('Gravando os melhores momentos.', false);
  }
  function legendaMelhores(d, segs) {
    var T = app.info.times, p = d.placar;
    var gols = segs.filter(function (s) { return s.ev.tipo === 'gol'; }).map(function (s) { return (s.ev.minTexto || s.ev.min) + "' " + s.ev.nome; });
    var criados = []; T.forEach(function (x) { x.escalacao.forEach(function (j) { if (j.criado) criados.push(j.nome); }); });
    return 'MELHORES MOMENTOS | ' + T[0].nome + ' ' + p[0] + ' x ' + p[1] + ' ' + T[1].nome + (gols.length ? '\n⚽ ' + gols.join(' | ') : '') +
      (criados.length ? '\nEm campo, jogador da torcida: ' + criados.join(', ') + '.' : '') +
      '\n\nQuer jogar na liga? Comenta QUERO com o nome e a posição do seu jogador, ou crie o seu em hublab.agency.' +
      '\nJogo simulado, times e jogadores fictícios.\n#LigaHubLabRP #futebol #simulação';
  }
  function entregar(blob, nome, tipo) {
    var a = $('link-baixar');
    if (a.href && a.href.indexOf('blob:') === 0) URL.revokeObjectURL(a.href);
    a.href = URL.createObjectURL(blob); a.download = nome; a.textContent = 'Baixar ' + nome;
    $('txt-legenda').value = legendaSugerida(); $('txt-alt').value = altSugerido(tipo);
    $('saida-export').hidden = false; $('painel-export').open = true; Abas.mostrar('aba-export');
    setStatus('status-export', 'Pronto: ' + nome + '. Use o botão Baixar logo abaixo.', 'ok');
    anunciar('Arquivo pronto pra baixar.', true);
  }
  function golsTexto() {
    return (app.golsLista || []).slice();
  }
  function legendaSugerida() {
    var T = app.info.times;
    var criados = []; T.forEach(function (x) { x.escalacao.forEach(function (j) { if (j.criado) criados.push(j.nome + ' (' + x.nome + ')'); }); });
    return 'Liga HubLab RP: ' + T[0].nome + ' ' + app.placar[0] + ' x ' + app.placar[1] + ' ' + T[1].nome + '.' +
      (criados.length ? ' Em campo, jogador da torcida: ' + criados.join(', ') + '.' : '') +
      ' Jogo simulado por IA, com times e jogadores fictícios. Crie o seu e entre na liga!\n#LigaHubLabRP #futebol #simulação';
  }
  function altSugerido(tipo) {
    var T = app.info.times, gols = golsTexto();
    var base = tipo === 'vídeo'
      ? 'Vídeo vertical de futebol simulado da Liga HubLab RP. No alto, o placar: ' + T[0].nome + ' ' + app.placar[0] + ', ' + T[1].nome + ' ' + app.placar[1] + '. No meio, o lance em campo' + (pref.visao === '3d' ? ' em 3D, com a foto de cada jogador em cima da cabeça' : ', com o mandante em círculos e o visitante em quadrados') + '. Embaixo, a legenda narra o lance.'
      : 'Card de resultado da Liga HubLab RP: ' + T[0].nome + ' ' + app.placar[0] + ' x ' + app.placar[1] + ' ' + T[1].nome + '.';
    if (gols.length) base += ' Gols: ' + gols.join('; ') + '.';
    var criados = [];
    T.forEach(function (x) { x.escalacao.forEach(function (j) { if (j.criado) criados.push(j.nome + (j.alt ? ', ' + j.alt : '')); }); });
    if (criados.length) base += ' Jogador da torcida em campo: ' + criados.join('; ') + '.';
    return base;
  }
  function baixarCard() {
    if (!app.info) return;
    var W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'), T = app.info.times;
    var g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, T[0].cores.primaria); g.addColorStop(1, T[1].cores.primaria);
    x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.62)'; x.fillRect(0, 0, W, H);
    x.textAlign = 'center'; x.fillStyle = '#c4b5fd'; x.font = 'bold 52px system-ui, sans-serif'; x.fillText('LIGA HUBLAB RP', W / 2, 100);
    if (window.LigaSimbolo) { window.LigaSimbolo.selo(x, 100, 100, 74); x.textAlign = 'center'; }
    x.fillStyle = '#e5e7eb'; x.font = '30px system-ui, sans-serif';
    x.fillText(app.fimAnunciado ? 'Resultado final' : ('Parcial • ' + relogioDe(tickAtual())), W / 2, 150);
    x.fillStyle = '#fff'; x.font = 'bold 60px system-ui, sans-serif';
    x.fillText(T[0].nome, W / 2, 270); x.font = 'bold 170px system-ui, sans-serif'; x.fillText(app.placar[0] + ' x ' + app.placar[1], W / 2, 450);
    x.font = 'bold 60px system-ui, sans-serif'; x.fillText(T[1].nome, W / 2, 540);
    var gols = golsTexto(); x.font = '34px system-ui, sans-serif'; x.fillStyle = '#fde68a';
    gols.slice(0, 6).forEach(function (l, i) { x.fillText('⚽ ' + l.replace(/^(\d+')\s.*?!\s?/, '$1 ').slice(0, 60), W / 2, 620 + i * 48); });
    var criados = [];
    T.forEach(function (tm, t) { tm.escalacao.forEach(function (j, s) { if (j.criado) criados.push(arteDe(t, s)); }); });
    if (criados.length) {
      x.fillStyle = '#fbbf24'; x.font = 'bold 36px system-ui, sans-serif'; x.fillText('★ Jogadores da torcida em campo', W / 2, 950);
      var larg = 160, esp = 30, tot = Math.min(criados.length, 5), x0 = (W - (tot * larg + (tot - 1) * esp)) / 2;
      criados.slice(0, 5).forEach(function (a, i) { if (a) x.drawImage(a.cartao, x0 + i * (larg + esp), 980, larg, larg * 352 / 256); });
    }
    var tot2 = app.partida ? app.partida.estado().posse : null;
    x.fillStyle = '#e5e7eb'; x.font = '28px system-ui, sans-serif';
    if (tot2) x.fillText('Posse de bola: ' + T[0].sigla + ' ' + tot2[0] + '% • ' + T[1].sigla + ' ' + tot2[1] + '%', W / 2, 1250);
    x.fillText('Jogo simulado por IA • personagens fictícios • #LigaHubLabRP', W / 2, 1300);
    try { c.toBlob(function (b) { if (b) entregar(b, 'card-' + T[0].sigla + '-x-' + T[1].sigla + '.png', 'imagem'); }, 'image/png'); }
    catch (e) { setStatus('status-export', 'Não deu pra gerar a imagem: alguma foto de jogador bloqueou o uso.', 'erro'); }
  }

  // ===================== ao vivo (servidor) =====================
  function conectar(url) {
    var base;
    try { base = new URL(url || '', location.href); } catch (e) { setStatus('status-vivo', 'Endereço inválido.', 'erro'); return; }
    if (!/^https?:$/.test(base.protocol)) { setStatus('status-vivo', 'Use um endereço http:// ou https://', 'erro'); return; }
    if (!/\/$/.test(base.pathname)) base.pathname += '/';
    if (!window.EventSource) { setStatus('status-vivo', 'Este navegador não recebe jogo ao vivo.', 'erro'); return; }
    desconectar(true); pararReplay();
    app.servidor = base.toString();
    setStatus('status-vivo', 'Conectando…', '');
    var es = app.es = new EventSource(new URL('ao-vivo', base));
    if (window.LigaChatVivo) window.LigaChatVivo.ligar(es, app.servidor); // quem está vendo + comentários (aovivo-chat.js)
    es.addEventListener('init', function (e) {
      var d = JSON.parse(e.data);
      app.modo = 'aovivo'; app.partida = null; app.info = d.info; app.placar = d.placar || [0, 0];
      app.fila = []; app.bufferVivo = []; app.framesVivo = []; app.ultimoGol = null; app.golsLista = []; app.fimAnunciado = false;
      app.fA = app.fB = d.quadro; app.rodando = true; app.comecou = true; app.acum = 0;
      $('lances').innerHTML = '';
      (d.eventos || []).forEach(function (ev) { tratarEvento(ev, true); });
      montarVisual(); atualizarEscudosTV(); atualizarTreinador(); atualizarBotaoPlay(); atualizarPlacar();
      $('btn-desconectar').disabled = false;
      setStatus('status-vivo', 'Ao vivo: ' + d.info.times[0].nome + ' contra ' + d.info.times[1].nome + '.', 'ok');
      anunciar('Conectado ao jogo ao vivo. ' + placarTexto() + '.', true);
    });
    es.addEventListener('quadro', function (e) { if (app.modo === 'aovivo' || app.modo === 'replay') app.bufferVivo.push(JSON.parse(e.data)); });
    es.addEventListener('evento', function (e) { app.fila.push(JSON.parse(e.data)); });
    es.addEventListener('escalacao', function (e) {
      var info = JSON.parse(e.data); if (!app.info) return;
      app.info.times = info.times; atualizarEscudosTV(); prepararArtes(app.info, function () { if (app.v3d) app.v3d.atualizarArtes(); });
      if (app.v3d) app.v3d.atualizarArtes(); atualizarTreinador();
    });
    es.addEventListener('intervalo-entre-jogos', function (e) {
      var d = JSON.parse(e.data); setStatus('status-vivo', 'Próximo jogo em ' + d.segundos + ' segundos.', 'ok');
    });
    es.onerror = function () { setStatus('status-vivo', 'Sem conexão com o servidor. Tentando de novo…', 'erro'); };
  }
  function desconectar(silencioso) {
    if (app.es) { app.es.close(); app.es = null; }
    $('btn-desconectar').disabled = true;
    if (!silencioso) setStatus('status-vivo', 'Desconectado.', '');
  }

  // ===================== início =====================
  function carregarJson(url) {
    var u = imagemValida(url) || ''; // mesmo filtro: https ou caminho relativo
    if (!u || /^data:/.test(u)) return Promise.reject(new Error('endereço precisa ser https'));
    return fetch(u, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function iniciar3D() {
    if (app.v3d || !window.THREE) return;
    try {
      if (!window.LigaVisao3D) throw new Error('visao3d.js não carregou');
      app.v3d = new window.LigaVisao3D($('tela3d'), { pref: function () { return pref; }, arteDe: arteDe, marcasDe: function (id) { return app.marcas ? app.marcas[id] : null; }, placar: placarTelao, direcaoAtaque: direcaoAtaque });
    }
    catch (e) { app.v3d = null; $('aviso-palco').textContent = 'Seu aparelho não abriu o 3D. Mostrando bolinhas.'; }
    if (app.v3d && app.info) { app.v3d.montar(app.info); }
    $('tela3d').setAttribute('aria-label', app.v3d ? 'Campo em 3D. ' + (app.info ? situacao() : '') : 'O 3D não abriu neste aparelho.');
    aplicarPref();
  }
  // ===================== abas ao lado do jogo (a página não rola; cada aba rola por dentro) =====================
  var Abas = {
    lista: function () { return [].slice.call(document.querySelectorAll('.abas [role=tab]')).filter(function (b) { return !b.hidden && getComputedStyle(b).display !== 'none'; }); },
    mostrar: function (id, focar) {
      var alvo = document.getElementById(id); if (!alvo) return;
      [].forEach.call(document.querySelectorAll('.abas [role=tab]'), function (b) {
        var sel = b.getAttribute('aria-controls') === id;
        b.setAttribute('aria-selected', sel ? 'true' : 'false'); b.tabIndex = sel ? 0 : -1;
        var pn = document.getElementById(b.getAttribute('aria-controls')); if (pn) pn.hidden = !sel;
        if (sel && focar) b.focus();
      });
      try { localStorage.setItem('ligaHubLab.aba' + (document.body.classList.contains('modo-tv') ? 'TV' : ''), id); } catch (e) { /* tudo bem */ }
    },
    liberar: function (id) { var b = document.querySelector('.abas [aria-controls="' + id + '"]'); if (b) b.hidden = false; },
    iniciar: function () {
      var tv = document.body.classList.contains('modo-tv');
      [].forEach.call(document.querySelectorAll('.aba-painel > details'), function (d) { // dentro da aba, cada painel fica aberto
        d.open = true; var s = d.querySelector('summary');
        if (s) { s.tabIndex = -1; s.addEventListener('click', function (e) { e.preventDefault(); }); }
      });
      [].forEach.call(document.querySelectorAll('.abas [role=tab]'), function (b) {
        b.addEventListener('click', function () { Abas.mostrar(b.getAttribute('aria-controls')); });
        b.addEventListener('keydown', function (e) {
          var l = Abas.lista(), i = l.indexOf(b), j = -1;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % l.length;
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + l.length) % l.length;
          else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = l.length - 1;
          if (j >= 0) { e.preventDefault(); Abas.mostrar(l[j].getAttribute('aria-controls'), true); }
        });
      });
      var salva = null; try { salva = localStorage.getItem('ligaHubLab.aba' + (tv ? 'TV' : '')); } catch (e) { salva = null; }
      var b0 = salva && document.querySelector('.abas [aria-controls="' + salva + '"]');
      Abas.mostrar(b0 && !b0.hidden && (!tv || b0.hasAttribute('data-tv')) ? salva : 'aba-lances');
    }
  };
  window.LigaAbas = Abas;
  // só pra conferir lances (?depurar=1): adianta o jogo até um tick sem desenhar no caminho
  if (/[?&]depurar=1\b/.test(location.search)) {
    window.__app = app;
    window.__pular = function (tick) {
      if (!app.partida) return -1;
      while (tickAtual() < tick && !app.partida.estado().fim) { app.fA = app.fB; app.fB = app.partida.passo(); }
      app.vistos = app.partida.eventos.length; app.fila = []; app.fA = app.fB; return tickAtual();
    };
  }
  function iniciar() {
    if (params.get('tv') === '1') document.body.classList.add('modo-tv'); // só o jogo, sem botões (link pra quem quer só assistir)
    Abas.iniciar();
    preencherSelects();
    app.v2d = new Visao2D($('tela2d'));
    app.extras = lerExtrasGuardados().map(normalizarExtra).filter(Boolean);
    params.getAll('jogador').map(parseJogadorParam).filter(Boolean).forEach(function (j) { app.extras.push(j); });
    ligarControles(); aplicarPref(); listarExtras();
    if (params.get('casa')) $('sel-casa').value = (LT.porSigla(params.get('casa')) || LT.TIMES[0]).sigla;
    if (params.get('fora')) $('sel-fora').value = (LT.porSigla(params.get('fora')) || LT.TIMES[1]).sigla; else $('sel-fora').value = LT.TIMES[1].sigla;
    if (!params.get('casa') && app.extras.length && LT.porSigla(app.extras[app.extras.length - 1].time)) $('sel-casa').value = LT.porSigla(app.extras[app.extras.length - 1].time).sigla;
    if ($('sel-fora').value === $('sel-casa').value) $('sel-fora').value = LT.TIMES[(LT.TIMES.indexOf(LT.porSigla($('sel-casa').value)) + 1) % LT.TIMES.length].sigla;
    if (params.get('n')) $('sel-formato').value = ['5', '7', '11'].indexOf(params.get('n')) >= 0 ? params.get('n') : '11';
    if (params.get('duracao')) { var d = params.get('duracao'); if ([].some.call($('sel-duracao').options, function (o) { return o.value === d; })) $('sel-duracao').value = d; }
    $('in-semente').value = parseInt(params.get('semente'), 10) || novaSemente();
    if (params.get('servidor')) $('in-servidor').value = params.get('servidor');

    var esperas = [];
    if (params.get('jogadores')) esperas.push(carregarJson(params.get('jogadores')).then(function (x) {
      var lista = Array.isArray(x) ? x : (x && x.jogadores) || [];
      lista.slice(0, 50).forEach(function (j) { var e = normalizarExtra(Object.assign({}, j, { origem: 'arquivo' })); if (e) app.extras.push(e); });
      listarExtras();
    }).catch(function (e) { setStatus('status-jogador', 'Não consegui ler a lista de jogadores do link (' + e.message + ').', 'erro'); }));
    var partidaJson = null;
    if (params.get('partida')) esperas.push(carregarJson(params.get('partida')).then(function (x) { partidaJson = x; })
      .catch(function (e) { setStatus('status-vivo', 'Não consegui abrir a partida gravada (' + e.message + ').', 'erro'); }));
    Promise.all(esperas).then(function () {
      if (partidaJson && partidaJson.casa && partidaJson.fora) {
        novoJogo({ times: { casa: partidaJson.casa, fora: partidaJson.fora }, semente: partidaJson.semente, n: String(partidaJson.jogadoresPorTime || 11), regras: partidaJson.regras | 0,
                   duracao: String(partidaJson.duracaoSeg || 1200), intervalo: String(partidaJson.intervaloTempoSeg === undefined ? 300 : partidaJson.intervaloTempoSeg), comandos: partidaJson.comandos || [] });
        setStatus('status-vivo', 'Partida gravada carregada: é o mesmo jogo, lance por lance.', 'ok');
      } else if (!(params.get('ligaJogo') && abrirJogoDaLiga(params.get('ligaJogo'))) && !(params.get('amistoso') && abrirAmistosoLivre(params.get('amistoso')))) novoJogo();
      if (params.get('aovivo')) conectar(params.get('aovivo'));
      else if (params.get('tv') === '1' && /^https?:$/.test(location.protocol)) conectar('./');
      var velP = parseFloat(params.get('vel'));
      if ([0.5, 2, 4, 8, 16].indexOf(velP) >= 0 && !app.trava) { app.vel = velP; $('sel-vel').value = String(velP); }
      if (params.get('autoplay') === '1') alternarPlay();
    });
    if (window.THREE) iniciar3D(); else window.addEventListener('three-pronto', iniciar3D);
    setTimeout(function () {
      if (!window.THREE) { $('aviso-palco').textContent = 'O 3D precisa de internet pra carregar. Mostrando bolinhas.'; aplicarPref(); }
    }, 7000);
    requestAnimationFrame(quadro);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
