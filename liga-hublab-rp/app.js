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
  var PREF_PADRAO = { anuncios: 'importantes', voz: false, vozVel: 1.1, sons: true, bolaSonora: false, contraste: false,
                      textoGrande: false, menosMov: reduzMov, atalhos: true, cartoes: 'todos', visao: '3d', camera: 'tv' };
  var pref = (function () {
    try { return Object.assign({}, PREF_PADRAO, JSON.parse(localStorage.getItem('ligaHubLab.pref') || '{}')); }
    catch (e) { return Object.assign({}, PREF_PADRAO); }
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
    proxBola: 0, fimAnunciado: false
  };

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
      Voz.voz = vs.filter(function (v) { return /^pt[-_]BR/i.test(v.lang); })[0] || vs.filter(function (v) { return /^pt/i.test(v.lang); })[0] || null;
    },
    falar: function (texto, prio, forcar) {
      if ((!pref.voz && !forcar) || !window.speechSynthesis || !texto) return;
      if (prio >= 3 || forcar) speechSynthesis.cancel();
      else if (speechSynthesis.speaking || speechSynthesis.pending) { if (prio < 2) return; }
      var u = new SpeechSynthesisUtterance(texto);
      u.lang = 'pt-BR'; if (Voz.voz) u.voice = Voz.voz; u.rate = pref.vozVel;
      speechSynthesis.speak(u);
    }
  };
  if (window.speechSynthesis) { Voz.escolher(); speechSynthesis.onvoiceschanged = Voz.escolher; }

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
    apito: function () { if (!pref.sons || !Som.garantir()) return; Som.tom(2900, 0.22, 'square', 0.05); Som.tom(2900, 0.5, 'square', 0.05, 0, 0.3); },
    chute: function (pan) { if (!pref.sons || !Som.garantir()) return; Som.tom(110, 0.12, 'sine', 0.35, pan); },
    gol: function () {
      if (!pref.sons || !Som.garantir()) return;
      Som.ruido(2.2, 0.5, 600, 1800);
      Som.tom(523, 0.5, 'triangle', 0.12); Som.tom(659, 0.5, 'triangle', 0.12, 0, 0.15); Som.tom(784, 0.9, 'triangle', 0.12, 0, 0.3);
    },
    bola: function (pan, agudo, livre) {
      if (!Som.garantir()) return;
      Som.tom(livre ? 660 : (agudo ? 880 : 330), 0.06, livre ? 'triangle' : 'sine', 0.12, pan);
    }
  };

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
    x.font = 'bold 24px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText(j.pos, 230, 44);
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
    var bz = f[3], br = Math.max(5, esc * 0.45) * (1 + bz * 0.12);
    if (bz > 0.2) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(X(f[1]) + bz * esc * 0.3, Y(f[2]) + bz * esc * 0.3, br * 0.8, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = hc ? '#fff' : '#fff'; c.strokeStyle = '#000'; c.lineWidth = Math.max(2, br * 0.3);
    c.beginPath(); c.arc(X(f[1]), Y(f[2]), br, 0, Math.PI * 2); c.fill(); c.stroke();
  };

  // ===================== visão 3D (three.js) =====================
  function Visao3D(canvas) {
    var T = window.THREE; this.T = T; this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.cena = new T.Scene();
    this.camera = new T.PerspectiveCamera(40, 16 / 9, 0.5, 800);
    this.cena.add(new T.HemisphereLight(0xffffff, 0x335533, 1.2));
    var sol = new T.DirectionalLight(0xffffff, 1.3); sol.position.set(30, 60, 25); this.cena.add(sol);
    this.grupo = null; this.jog = []; this.camPos = new T.Vector3(0, 40, 60); this.camAlvo = new T.Vector3();
    this.tempo = 0; this.montadoCom = '';
  }
  Visao3D.prototype.texturaCanvas = function (cv) {
    var tx = new this.T.CanvasTexture(cv); tx.colorSpace = this.T.SRGBColorSpace; tx.anisotropy = 4; return tx;
  };
  Visao3D.prototype.redimensionar = function () {
    var r = this.canvas.getBoundingClientRect();
    if (r.width < 2) return;
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / r.height; this.camera.updateProjectionMatrix();
  };
  Visao3D.prototype.montar = function (info) {
    var T = this.T, C = info.campo, W = C.w, H = C.h, MW = W / 2, MH = H / 2, hc = pref.contraste;
    if (this.grupo) { this.cena.remove(this.grupo); this.grupo.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
    var g = this.grupo = new T.Group(); this.cena.add(g);
    this.cena.background = new T.Color(hc ? 0x000000 : 0x87b5d9);
    this.info = info; this.C = C;
    // gramado com linhas desenhadas numa textura
    var px = 10, cv = document.createElement('canvas'); cv.width = Math.round((W + 8) * px); cv.height = Math.round((H + 8) * px);
    var x = cv.getContext('2d'), X = function (v) { return (v + MW + 4) * px; }, Y = function (v) { return (v + MH + 4) * px; };
    x.fillStyle = hc ? '#050505' : '#1d6b31'; x.fillRect(0, 0, cv.width, cv.height);
    if (!hc) for (var k = 0; k < 12; k++) { x.fillStyle = k % 2 ? '#227a38' : '#1f7234'; x.fillRect(X(-MW + k * W / 12), Y(-MH), W / 12 * px + 1, H * px); }
    x.strokeStyle = '#ffffff'; x.lineWidth = hc ? 6 : 3;
    x.strokeRect(X(-MW), Y(-MH), W * px, H * px);
    x.beginPath(); x.moveTo(X(0), Y(-MH)); x.lineTo(X(0), Y(MH)); x.stroke();
    x.beginPath(); x.arc(X(0), Y(0), C.circulo * px, 0, Math.PI * 2); x.stroke();
    [-1, 1].forEach(function (s) {
      var ah = Math.min(C.area * 1.22, MH);
      x.strokeRect(s < 0 ? X(-MW) : X(MW - C.area), Y(-ah), C.area * px, ah * 2 * px);
      x.strokeRect(s < 0 ? X(-MW) : X(MW - C.area / 3), Y(-C.gol / 2 - 2), C.area / 3 * px, (C.gol + 4) * px);
      x.fillStyle = '#fff'; x.beginPath(); x.arc(X(s * (MW - C.marcaPenal)), Y(0), 3, 0, Math.PI * 2); x.fill();
    });
    var campo = new T.Mesh(new T.PlaneGeometry(W + 8, H + 8), new T.MeshLambertMaterial({ map: this.texturaCanvas(cv) }));
    campo.rotation.x = -Math.PI / 2; g.add(campo);
    var chao = new T.Mesh(new T.PlaneGeometry(W + 80, H + 80), new T.MeshLambertMaterial({ color: hc ? 0x000000 : 0x2c3e2f }));
    chao.rotation.x = -Math.PI / 2; chao.position.y = -0.02; g.add(chao);
    // placas de publicidade com o nome da liga
    var pl = document.createElement('canvas'); pl.width = 1024; pl.height = 64; var pc = pl.getContext('2d');
    pc.fillStyle = hc ? '#000' : '#111827'; pc.fillRect(0, 0, 1024, 64); pc.fillStyle = hc ? '#ffd60a' : '#a78bfa';
    pc.font = 'bold 40px system-ui, sans-serif'; pc.textBaseline = 'middle';
    for (var q = 0; q < 3; q++) pc.fillText('LIGA HUBLAB RP', 20 + q * 345, 34);
    var texPlaca = this.texturaCanvas(pl);
    [-1, 1].forEach(function (s) {
      var placa = new T.Mesh(new T.PlaneGeometry(W, 1), new T.MeshBasicMaterial({ map: texPlaca, side: T.DoubleSide }));
      placa.position.set(0, 0.5, s * (MH + 3)); g.add(placa);
    });
    // traves e rede
    var matTrave = new T.MeshStandardMaterial({ color: 0xffffff }), alt = C.alturaGol;
    var matRede = new T.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.35 });
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (lado) {
        var poste = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, alt, 10), matTrave);
        poste.position.set(s * MW, alt / 2, lado * C.gol / 2); g.add(poste);
      });
      var trav = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, C.gol, 10), matTrave);
      trav.rotation.x = Math.PI / 2; trav.position.set(s * MW, alt, 0); g.add(trav);
      var rede = new T.Mesh(new T.BoxGeometry(1.6, alt, C.gol, 3, 4, 8), matRede);
      rede.position.set(s * (MW + 0.8), alt / 2, 0); g.add(rede);
    });
    // jogadores: corpo, calção, rosto com a foto (sempre virado pra câmera), cartão e marcador no chão
    var self = this; this.jog = [];
    var geoCorpo = new T.CapsuleGeometry(0.3, 0.8, 4, 10), geoCalcao = new T.CylinderGeometry(0.31, 0.28, 0.32, 12);
    for (var i = 0; i < info.n * 2; i++) {
      var t = i < info.n ? 0 : 1, Tm = info.times[t];
      var corP = hc ? (t === 0 ? '#ffd60a' : '#00e5ff') : Tm.cores.primaria;
      var gj = new T.Group();
      var corpo = new T.Mesh(geoCorpo, new T.MeshStandardMaterial({ color: corP, roughness: 0.7 })); corpo.position.y = 0.75; gj.add(corpo);
      var calcao = new T.Mesh(geoCalcao, new T.MeshStandardMaterial({ color: hc ? '#ffffff' : Tm.cores.secundaria })); calcao.position.y = 0.5; gj.add(calcao);
      var rosto = new T.Sprite(new T.SpriteMaterial({ map: null })); rosto.scale.set(0.62, 0.62, 1); rosto.position.y = 1.55; gj.add(rosto);
      var cartao = new T.Sprite(new T.SpriteMaterial({ map: null, depthTest: false })); cartao.scale.set(0.95, 1.31, 1); cartao.position.y = 2.75; cartao.renderOrder = 5; gj.add(cartao);
      var mc = document.createElement('canvas'); mc.width = mc.height = 64; var m = mc.getContext('2d');
      m.strokeStyle = corP; m.lineWidth = 7;
      if (t === 0) { m.beginPath(); m.arc(32, 32, 26, 0, Math.PI * 2); m.stroke(); } else m.strokeRect(7, 7, 50, 50);
      var marcador = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshBasicMaterial({ map: this.texturaCanvas(mc), transparent: true, depthWrite: false }));
      marcador.rotation.x = -Math.PI / 2; marcador.position.y = 0.03; gj.add(marcador);
      g.add(gj);
      this.jog.push({ g: gj, corpo: corpo, rosto: rosto, cartao: cartao, marcador: marcador, fase: 0, versaoArte: -1, chave: '' });
    }
    var raioBola = 0.26;
    this.bola = new T.Mesh(new T.SphereGeometry(raioBola, 20, 14), new T.MeshStandardMaterial({ color: hc ? 0xffd60a : 0xffffff, emissive: hc ? 0x443300 : 0x222222 }));
    g.add(this.bola);
    var sc = document.createElement('canvas'); sc.width = sc.height = 64; var sx = sc.getContext('2d');
    var gr = sx.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    sx.fillStyle = gr; sx.fillRect(0, 0, 64, 64);
    this.sombra = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: this.texturaCanvas(sc), transparent: true, depthWrite: false }));
    this.sombra.rotation.x = -Math.PI / 2; this.sombra.position.y = 0.025; g.add(this.sombra);
    this.atualizarArtes();
    this.montadoCom = (pref.contraste ? 'hc' : 'n') + info.n;
  };
  Visao3D.prototype.atualizarArtes = function () {
    if (!this.info) return;
    for (var i = 0; i < this.jog.length; i++) {
      var t = i < this.info.n ? 0 : 1, s = i % this.info.n, a = arteDe(t, s), J = this.jog[i];
      var j = app.info.times[t].escalacao[s];
      if (!a) continue;
      var chave = j.id + '|' + a.versao;
      if (J.chave !== chave) {
        if (J.rosto.material.map) J.rosto.material.map.dispose();
        if (J.cartao.material.map) J.cartao.material.map.dispose();
        J.rosto.material.map = this.texturaCanvas(a.rosto); J.rosto.material.needsUpdate = true;
        J.cartao.material.map = this.texturaCanvas(a.cartao); J.cartao.material.needsUpdate = true;
        J.chave = chave;
      }
      J.cartao.visible = pref.cartoes === 'todos' || (pref.cartoes === 'criados' && j.criado);
      var e = j.criado ? 1.3 : 1;
      J.cartao.scale.set(0.95 * e, 1.31 * e, 1); J.cartao.position.y = 2.75 + (e - 1) * 0.7;
    }
  };
  Visao3D.prototype.desenhar = function (fA, fB, alfa, dt) {
    if (!fB || !this.info) return;
    var T = this.T, n = this.info.n, C = this.C, MW = C.w / 2, MH = C.h / 2, esc = C.w / 105;
    fA = fA || fB;
    this.tempo += dt;
    for (var i = 0; i < n * 2; i++) {
      var k = 5 + i * 2, J = this.jog[i];
      var x = lerp(fA[k], fB[k], alfa), y = lerp(fA[k + 1], fB[k + 1], alfa);
      var vx = (fB[k] - fA[k]) * 10, vy = (fB[k + 1] - fA[k + 1]) * 10, v = Math.sqrt(vx * vx + vy * vy);
      J.g.position.set(x, 0, y);
      if (v > 0.3) J.g.rotation.y = Math.atan2(vx, vy);
      J.fase += dt * v * 2.2;
      var pulo = pref.menosMov ? 0 : Math.abs(Math.sin(J.fase)) * 0.07 * Math.min(1, v / 3);
      J.corpo.position.y = 0.75 + pulo; J.rosto.position.y = 1.55 + pulo;
      J.corpo.rotation.x = pref.menosMov ? 0 : Math.min(0.25, v * 0.03);
      var dono = fB[4] === i; J.marcador.scale.setScalar(dono ? 1.45 : 1);
    }
    var bx = lerp(fA[1], fB[1], alfa), by = lerp(fA[2], fB[2], alfa), bz = lerp(fA[3], fB[3], alfa);
    this.bola.position.set(bx, 0.26 + bz, by);
    this.bola.rotation.x += (fB[2] - fA[2]) * 2; this.bola.rotation.z -= (fB[1] - fA[1]) * 2;
    this.sombra.position.set(bx, 0.025, by); this.sombra.scale.setScalar(0.9 + bz * 0.25);
    // câmera
    var modo = pref.camera, alvo = new T.Vector3(), pos = new T.Vector3();
    if (modo === 'cima') {
      var tan = Math.tan(this.camera.fov * Math.PI / 360);
      var h = Math.max((MH + 6) / tan, (MW + 6) / (tan * this.camera.aspect));
      pos.set(0, h, 0.01); alvo.set(0, 0, 0);
    } else if (modo === 'bola') {
      var dono = fB[4], tm = dono >= 0 ? (dono < n ? 0 : 1) : -1;
      var tick = fB[0], seg = tick >= this.info.totalTicks / 2;
      var dir = tm < 0 ? (this.dirAnt || 1) : ((tm === 0 ? 1 : -1) * (seg ? -1 : 1));
      this.dirAnt = dir;
      pos.set(bx - dir * 16 * esc, 9 * Math.max(esc, 0.6), by * 0.85); alvo.set(bx + dir * 10 * esc, 0, by * 0.9);
    } else {
      var cx = clamp(bx * 0.85, -MW * 0.75, MW * 0.75);
      pos.set(cx, 22 * esc + 6, MH + 30 * esc + 6); alvo.set(cx, 0, by * 0.2);
    }
    var kk = 1 - Math.exp(-dt * (pref.menosMov ? 1.2 : 3));
    this.camPos.lerp(pos, kk); this.camAlvo.lerp(alvo, kk);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camAlvo);
    this.renderer.render(this.cena, this.camera);
  };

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
    pararReplay(); desconectar(true);
    var siglaCasa = op.casa || $('sel-casa').value, siglaFora = op.fora || $('sel-fora').value;
    var ts = op.times || montarTimes(siglaCasa, siglaFora);
    var semente = parseInt(op.semente || $('in-semente').value, 10) || novaSemente();
    $('in-semente').value = semente;
    app.modo = 'local';
    app.partida = Sim.criarPartida({ casa: ts.casa, fora: ts.fora, semente: semente,
      jogadoresPorTime: parseInt(op.n || $('sel-formato').value, 10), duracaoSeg: parseInt(op.duracao || $('sel-duracao').value, 10),
      comandos: op.comandos || [] });
    app.info = app.partida.info();
    app.fA = app.fB = app.partida.frames[0];
    app.acum = 0; app.vistos = 0; app.fila = []; app.placar = [0, 0]; app.golsLista = []; app.ultimoGol = null; app.fimAnunciado = false;
    app.rodando = false; app.comecou = false;
    $('lances').innerHTML = '';
    montarVisual();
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

  function montarVisual() {
    var info = app.info;
    $('nome-casa').textContent = info.times[0].nome; $('nome-fora').textContent = info.times[1].nome;
    $('marca-casa').style.background = info.times[0].cores.primaria; $('marca-fora').style.background = info.times[1].cores.primaria;
    $('legenda-formas').textContent = info.times[0].nome + ' aparece como círculos e ' + info.times[1].nome + ' como quadrados.';
    prepararArtes(info, function () { if (app.v3d) app.v3d.atualizarArtes(); });
    if (app.v3d) { app.v3d.montar(info); app.v3d.redimensionar(); }
    if (app.v2d) app.v2d.redimensionar();
  }

  // ===================== eventos do jogo =====================
  function processarEventos(tickAtual, silencioso) {
    while (app.fila.length && app.fila[0].k <= tickAtual) tratarEvento(app.fila.shift(), silencioso);
  }
  function tratarEvento(ev, silencioso) {
    if (ev.placar) app.placar = ev.placar.slice();
    var li = document.createElement('li');
    li.className = 'p' + ev.prio;
    var min = document.createElement('span'); min.className = 'min'; min.textContent = ev.min + "'";
    li.appendChild(min); li.appendChild(document.createTextNode(' ' + ev.texto + (ev.criado ? ' ★' : '')));
    var lista = $('lances'); lista.insertBefore(li, lista.firstChild);
    while (lista.children.length > 200) lista.removeChild(lista.lastChild);
    if (ev.tipo === 'gol') {
      app.ultimoGol = { k: ev.k, texto: ev.texto, nome: ev.nome, min: ev.min };
      app.golsLista.push(ev.nome + ' aos ' + ev.min + ' minutos' + (app.info && app.info.times[ev.time] ? ' (' + app.info.times[ev.time].nome + ')' : ''));
      var pl = $('placar'); pl.classList.add('gol'); setTimeout(function () { pl.classList.remove('gol'); }, 4000);
    }
    if (ev.tipo === 'substituicao' || ev.tipo === 'mentalidade') {
      if (app.partida) app.info = app.partida.info();
      prepararArtes(app.info, function () { if (app.v3d) app.v3d.atualizarArtes(); });
      if (app.v3d) app.v3d.atualizarArtes();
      atualizarTreinador();
    }
    if (ev.prio >= 1) { app.legenda = ev.texto; app.legendaAte = agora() + (ev.prio >= 3 ? 6000 : 3500); }
    atualizarPlacar();
    if (silencioso) return;
    if (deveAnunciar(ev.prio)) anunciar(ev.texto, ev.prio >= 3);
    Voz.falar(ev.texto, ev.prio);
    if (ev.tipo === 'gol') Som.gol();
    else if (ev.tipo === 'inicio' || ev.tipo === 'intervalo' || ev.tipo === 'fim') Som.apito();
    else if (ev.tipo === 'defesa' || ev.tipo === 'chute_fora' || ev.tipo === 'trave' || ev.tipo === 'espalmada') Som.chute(0);
    if (ev.tipo === 'fim') aoTerminar();
  }
  function aoTerminar() {
    if (app.fimAnunciado) return;
    app.fimAnunciado = true; app.rodando = false; atualizarBotaoPlay();
    setStatus('status-export', 'Jogo encerrado. Dá pra baixar o card do placar ou gravar o replay dos gols.', 'ok');
  }

  // ===================== placar, situação e descrição do campo =====================
  function tickAtual() { return app.fB ? app.fB[0] : 0; }
  function relogioDe(tick) {
    var tot = app.info ? app.info.totalTicks : 6000, seg = Math.floor(Math.min(tick, tot) / tot * 5400);
    var mm = Math.floor(seg / 60), ss = seg % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }
  function atualizarPlacar() {
    if (!app.info) return;
    $('gols-casa').textContent = app.placar[0]; $('gols-fora').textContent = app.placar[1];
    var tk = tickAtual(), tot = app.info.totalTicks;
    $('relogio').textContent = relogioDe(tk);
    var fase = app.fimAnunciado || tk >= tot ? 'Fim de jogo' : (!app.comecou ? 'Antes do jogo' : (tk >= tot / 2 ? '2º tempo' : '1º tempo'));
    if (app.modo === 'aovivo') fase += ' • ao vivo';
    if (app.modo === 'replay') fase = 'Replay';
    $('fase').textContent = fase;
  }
  function placarTexto() {
    var T = app.info.times;
    return T[0].nome + ' ' + app.placar[0] + ', ' + T[1].nome + ' ' + app.placar[1];
  }
  function situacao() {
    if (!app.info || !app.fB) return '';
    if (app.modo === 'local' && app.partida) return app.partida.situacao();
    var f = app.fB, info = app.info, n = info.n, C = info.campo, MW = C.w / 2, tk = f[0];
    var min = Math.min(90, Math.floor(tk / info.totalTicks * 90) + 1);
    var base = min + ' minutos. ' + placarTexto() + '. ';
    var dono = f[4];
    if (dono < 0) return base + 'Bola sem dono.';
    var t = dono < n ? 0 : 1, j = info.times[t].escalacao[dono % n];
    var dir = (t === 0 ? 1 : -1) * (tk >= info.totalTicks / 2 ? -1 : 1), x = f[5 + dono * 2] * dir;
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
    if (app.modo === 'local' && app.rodando && app.partida) {
      app.acum += dt * 10 * app.vel;
      var guarda = 0;
      while (app.acum >= 1 && guarda++ < 60) {
        app.acum -= 1; app.fA = app.fB; app.fB = app.partida.passo(); puxarEventosLocais();
        if (app.partida.estado().fim) { app.acum = 0; break; }
      }
    } else if (app.modo === 'aovivo') {
      if (app.rodando) {
        app.acum += dt * 10;
        if (app.bufferVivo.length > 25) { app.bufferVivo.splice(0, app.bufferVivo.length - 3); app.acum = 1; }
        while (app.acum >= 1 && app.bufferVivo.length) {
          app.acum -= 1; app.fA = app.fB; app.fB = app.bufferVivo.shift();
          app.framesVivo.push(app.fB); if (app.framesVivo.length > 3000) app.framesVivo.shift();
        }
        if (!app.bufferVivo.length) app.acum = Math.min(app.acum, 1);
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
    if (t - app.ultimoAria > 6000 && app.info) {
      app.ultimoAria = t; var s = situacao();
      var tela = pref.visao === '3d' && app.v3d ? $('tela3d') : $('tela2d');
      tela.setAttribute('aria-label', (pref.visao === '3d' ? 'Campo em 3D. ' : 'Campo visto de cima, mandante em círculos, visitante em quadrados. ') + s);
      if (app.comecou) $('situacao-texto').textContent = s;
    }
    bolaSonora(t);
    if (app.gravando) app.gravando.quadro();
    requestAnimationFrame(quadro);
  }
  function interpolar(a, b, t) {
    if (!a || !b) return b || a; var f = b.slice();
    for (var i = 1; i < f.length; i++) if (i !== 4) f[i] = lerp(a[i], b[i], t);
    return f;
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
    if (app.fimAnunciado) { b.textContent = 'Jogo encerrado'; b.disabled = true; return; }
    b.disabled = false;
    b.textContent = !app.comecou ? 'Começar' : (app.rodando ? 'Pausar' : 'Continuar');
  }
  function alternarPlay() {
    Som.garantir();
    if (app.modo === 'replay') return;
    if (app.modo === 'local' && app.fimAnunciado) return;
    app.rodando = !app.rodando;
    if (app.rodando && app.modo === 'aovivo') { app.bufferVivo.splice(0, Math.max(0, app.bufferVivo.length - 2)); }
    if (app.rodando && !app.comecou) { app.comecou = true; Som.apito(); }
    atualizarBotaoPlay(); atualizarPlacar();
    anunciar(app.rodando ? 'Jogo rolando.' : 'Jogo pausado.', false);
  }
  function aplicarPref() {
    document.body.classList.toggle('alto-contraste', pref.contraste);
    document.body.classList.toggle('texto-grande', pref.textoGrande);
    $('chk-voz').checked = pref.voz; $('btn-voz').setAttribute('aria-pressed', String(pref.voz));
    $('chk-sons').checked = pref.sons; $('chk-bola').checked = pref.bolaSonora;
    $('chk-contraste').checked = pref.contraste; $('chk-texto').checked = pref.textoGrande;
    $('chk-movimento').checked = pref.menosMov; $('chk-atalhos').checked = pref.atalhos;
    $('sel-anuncios').value = pref.anuncios; $('sel-cartoes').value = pref.cartoes; $('sel-camera').value = pref.camera;
    $('rng-vozvel').value = pref.vozVel; $('rng-vozvel').setAttribute('aria-valuetext', String(pref.vozVel).replace('.', ','));
    var tem3d = !!app.v3d, em3d = pref.visao === '3d' && tem3d;
    $('tela3d').hidden = !em3d; $('tela2d').hidden = em3d;
    $('btn-visao').textContent = em3d ? 'Ver em bolinhas' : 'Ver em 3D';
    $('btn-visao').setAttribute('aria-pressed', String(!em3d));
    $('btn-visao').disabled = !tem3d;
    $('sel-camera').disabled = !em3d;
    if (app.v2d) app.v2d.redimensionar(); if (app.v3d) app.v3d.redimensionar();
  }
  function mudarPref(chave, valor, aviso) {
    var estavaContraste = pref.contraste;
    pref[chave] = valor; salvarPref(); aplicarPref();
    if (chave === 'contraste' && estavaContraste !== valor && app.v3d && app.info) app.v3d.montar(app.info);
    if (chave === 'cartoes' && app.v3d) app.v3d.atualizarArtes();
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
    $('sel-vel').addEventListener('change', function () { app.vel = parseFloat(this.value) || 1; });
    $('sel-camera').addEventListener('change', function () { mudarPref('camera', this.value); });
    $('btn-novo').addEventListener('click', function () { novoJogo(); anunciar('Novo jogo pronto. Aperte Começar.', false); $('placar').focus(); });
    $('btn-sortear').addEventListener('click', function () { $('in-semente').value = novaSemente(); });
    $('sel-anuncios').addEventListener('change', function () { mudarPref('anuncios', this.value); });
    $('chk-voz').addEventListener('change', function () { mudarPref('voz', this.checked); });
    $('rng-vozvel').addEventListener('change', function () { mudarPref('vozVel', parseFloat(this.value)); Voz.falar('Velocidade da voz ajustada.', 3, true); });
    $('chk-sons').addEventListener('change', function () { Som.garantir(); mudarPref('sons', this.checked); });
    $('chk-bola').addEventListener('change', function () { Som.garantir(); mudarPref('bolaSonora', this.checked); });
    $('chk-contraste').addEventListener('change', function () { mudarPref('contraste', this.checked); });
    $('chk-texto').addEventListener('change', function () { mudarPref('textoGrande', this.checked); });
    $('chk-movimento').addEventListener('change', function () { mudarPref('menosMov', this.checked); });
    $('chk-atalhos').addEventListener('change', function () { mudarPref('atalhos', this.checked); });
    $('sel-cartoes').addEventListener('change', function () { mudarPref('cartoes', this.value); });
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
    $('btn-card').addEventListener('click', baixarCard);
    // ao vivo
    $('btn-conectar').addEventListener('click', function () { conectar($('in-servidor').value); });
    $('btn-desconectar').addEventListener('click', function () { desconectar(false); novoJogo(); });
    document.addEventListener('keydown', atalho);
    window.addEventListener('resize', function () { if (app.v2d) app.v2d.redimensionar(); if (app.v3d) app.v3d.redimensionar(); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (app.v2d) app.v2d.redimensionar(); if (app.v3d) app.v3d.redimensionar(); }).observe($('palco'));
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
    else if (k === 'l' || k === 'L') { $('lances').focus(); }
    else if (k === 'n' || k === 'N') $('btn-voz').click();
    else if (k === 'b' || k === 'B') { Som.garantir(); mudarPref('bolaSonora', !pref.bolaSonora, pref.bolaSonora ? 'Som da bola desligado.' : 'Som da bola ligado.'); }
    else if (k === 'v' || k === 'V') { if (app.v3d) $('btn-visao').click(); else anunciar('A visão 3D não carregou. Seguimos nas bolinhas.', false); }
    else if (k === 'k' || k === 'K') { var cams = ['tv', 'cima', 'bola'], nomes = { tv: 'Câmera de TV', cima: 'Câmera de cima', bola: 'Câmera atrás da bola' };
      var nova = cams[(cams.indexOf(pref.camera) + 1) % 3]; mudarPref('camera', nova, nomes[nova] + '.'); }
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
  }
  function mudarVel(d) {
    var ops = [0.5, 1, 2, 4], i = clamp(ops.indexOf(app.vel) + d, 0, 3);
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
    var sai = $('sel-sai'), entra = $('sel-entra'); sai.innerHTML = ''; entra.innerHTML = '';
    T.escalacao.forEach(function (j, s) { var o = document.createElement('option'); o.value = s; o.textContent = j.numero + ' • ' + j.nome + ' (' + Sim.NOME_POSICAO[j.pos] + ')' + (j.criado ? ' ★' : ''); sai.appendChild(o); });
    T.reservas.forEach(function (j, s) { var o = document.createElement('option'); o.value = s; o.textContent = j.numero + ' • ' + j.nome + ' (' + Sim.NOME_POSICAO[j.pos] + ')' + (j.criado ? ' ★' : ''); entra.appendChild(o); });
    $('btn-sub').disabled = !T.reservas.length || T.subs >= 5;
    $('campo-token').hidden = app.modo !== 'aovivo';
  }
  function mudarMentalidade(m) {
    enviarComando({ time: parseInt($('sel-time-treinador').value, 10) || 0, mentalidade: m });
  }
  function enviarComando(cmd) {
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
    rec.start(500);
    var fimEm = agora() + segundos * 1000;
    app.gravando = {
      quadro: function () { compor(ctx, 1080, 1920, app.replay ? app.tituloExtra : titulo); if (agora() >= fimEm) this.parar(); },
      parar: function () { if (app.gravando !== this) return; app.gravando = null; try { rec.stop(); } catch (e) { /* já parou */ } stream.getVideoTracks().forEach(function (t) { t.stop(); }); }
    };
    setStatus('status-export', 'Gravando ' + Math.round(segundos) + ' segundos… a gravação para sozinha.', '');
    anunciar('Gravando clipe.', false);
  }
  function entregar(blob, nome, tipo) {
    var a = $('link-baixar');
    if (a.href && a.href.indexOf('blob:') === 0) URL.revokeObjectURL(a.href);
    a.href = URL.createObjectURL(blob); a.download = nome; a.textContent = 'Baixar ' + nome;
    $('txt-legenda').value = legendaSugerida(); $('txt-alt').value = altSugerido(tipo);
    $('saida-export').hidden = false; $('painel-export').open = true;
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
    es.addEventListener('init', function (e) {
      var d = JSON.parse(e.data);
      app.modo = 'aovivo'; app.partida = null; app.info = d.info; app.placar = d.placar || [0, 0];
      app.fila = []; app.bufferVivo = []; app.framesVivo = []; app.ultimoGol = null; app.golsLista = []; app.fimAnunciado = false;
      app.fA = app.fB = d.quadro; app.rodando = true; app.comecou = true; app.acum = 0;
      $('lances').innerHTML = '';
      (d.eventos || []).forEach(function (ev) { tratarEvento(ev, true); });
      montarVisual(); atualizarTreinador(); atualizarBotaoPlay(); atualizarPlacar();
      $('btn-desconectar').disabled = false;
      setStatus('status-vivo', 'Ao vivo: ' + d.info.times[0].nome + ' contra ' + d.info.times[1].nome + '.', 'ok');
      anunciar('Conectado ao jogo ao vivo. ' + placarTexto() + '.', true);
    });
    es.addEventListener('quadro', function (e) { if (app.modo === 'aovivo' || app.modo === 'replay') app.bufferVivo.push(JSON.parse(e.data)); });
    es.addEventListener('evento', function (e) { app.fila.push(JSON.parse(e.data)); });
    es.addEventListener('escalacao', function (e) {
      var info = JSON.parse(e.data); if (!app.info) return;
      app.info.times = info.times; prepararArtes(app.info, function () { if (app.v3d) app.v3d.atualizarArtes(); });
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
    try { app.v3d = new Visao3D($('tela3d')); }
    catch (e) { app.v3d = null; $('aviso-palco').textContent = 'Seu aparelho não abriu o 3D. Mostrando bolinhas.'; }
    if (app.v3d && app.info) { app.v3d.montar(app.info); }
    $('tela3d').setAttribute('aria-label', app.v3d ? 'Campo em 3D. ' + (app.info ? situacao() : '') : 'O 3D não abriu neste aparelho.');
    aplicarPref();
  }
  function iniciar() {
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
        novoJogo({ times: { casa: partidaJson.casa, fora: partidaJson.fora }, semente: partidaJson.semente, n: String(partidaJson.jogadoresPorTime || 11),
                   duracao: String(partidaJson.duracaoSeg || 600), comandos: partidaJson.comandos || [] });
        setStatus('status-vivo', 'Partida gravada carregada: é o mesmo jogo, lance por lance.', 'ok');
      } else novoJogo();
      if (params.get('aovivo')) conectar(params.get('aovivo'));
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
