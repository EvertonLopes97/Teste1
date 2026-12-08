/*
 * Liga HubLab RP: o estádio em 3D no painel (07/12).
 * Enquanto você monta o estádio por peças, dá pra trocar entre o desenho de cima (2D) e o estádio de verdade em 3D,
 * o mesmo que aparece no jogo, girando com o dedo ou o mouse (arrasta gira, roda ou pinça aproxima).
 * Usa three.js 0.170 pelo CDN (o mesmo do jogo) e o visao3d.js, carregados só quando você pede o 3D.
 * Código original deste projeto.
 */
(function (raiz) {
  'use strict';
  var carregando = null;
  function script(src) {
    return new Promise(function (ok, erro) {
      if (src === 'visao3d.js' && raiz.LigaVisao3D) return ok();
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = erro; document.head.appendChild(s);
    });
  }
  function carregar() {
    if (carregando) return carregando;
    carregando = (async function () {
      var THREE = raiz.THREE || await import('three');
      raiz.THREE = THREE;
      await script('visao3d.js');
      return THREE;
    })();
    carregando.catch(function () { carregando = null; });
    return carregando;
  }

  // Previa: abre num canvas, mostra(est, cores) remonta, fechar() solta a placa de vídeo
  function Previa(canvas) { this.canvas = canvas; this.ok = false; this.giro = 0.7; this.altura = 0.55; this.zoom = 0; }
  Previa.prototype.abrir = function (est, cores) {
    var self = this;
    return carregar().then(function (T) { if (!self.ok) self.montarCena(T); self.mostrar(est, cores); return self; });
  };
  Previa.prototype.montarCena = function (T) {
    var cv = this.canvas, self = this;
    this.T = T;
    this.render = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    this.render.setPixelRatio(Math.min(2, raiz.devicePixelRatio || 1));
    this.render.outputColorSpace = T.SRGBColorSpace;
    this.cena = new T.Scene(); this.cena.background = new T.Color(0x8cc3ea);
    this.camera = new T.PerspectiveCamera(40, 16 / 9, 0.5, 900);
    var arrastando = false, x0 = 0, y0 = 0, toques = {}, dist0 = 0;
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', function (e) { arrastando = true; x0 = e.clientX; y0 = e.clientY; toques[e.pointerId] = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } });
    cv.addEventListener('pointermove', function (e) {
      if (!arrastando) return;
      toques[e.pointerId] = [e.clientX, e.clientY];
      var ids = Object.keys(toques);
      if (ids.length === 2) { // pinça aproxima
        var a = toques[ids[0]], b = toques[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (dist0) self.zoom = Math.max(0, Math.min(1, self.zoom + (d - dist0) * 0.004)); dist0 = d; return;
      }
      self.giro += (e.clientX - x0) * 0.008; self.altura = Math.max(0.12, Math.min(1.25, self.altura + (e.clientY - y0) * 0.004));
      x0 = e.clientX; y0 = e.clientY;
    });
    function soltar(e) { delete toques[e.pointerId]; dist0 = 0; if (!Object.keys(toques).length) arrastando = false; }
    cv.addEventListener('pointerup', soltar); cv.addEventListener('pointercancel', soltar);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); self.zoom = Math.max(0, Math.min(1, self.zoom + (e.deltaY < 0 ? 0.1 : -0.1))); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') self.giro -= 0.2; else if (e.key === 'ArrowRight') self.giro += 0.2;
      else if (e.key === 'ArrowUp') self.altura = Math.min(1.25, self.altura + 0.1); else if (e.key === 'ArrowDown') self.altura = Math.max(0.12, self.altura - 0.1);
      else if (e.key === '+') self.zoom = Math.min(1, self.zoom + 0.15); else if (e.key === '-') self.zoom = Math.max(0, self.zoom - 0.15);
      else return; e.preventDefault();
    });
    this.ok = true;
    function quadro() {
      if (!self.canvas.isConnected) { self.fechar(); return; }
      self.raf = raiz.requestAnimationFrame(quadro);
      var r = cv.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (self.tam !== w + 'x' + h) { self.tam = w + 'x' + h; self.render.setSize(w, h, false); self.camera.aspect = w / h; self.camera.updateProjectionMatrix(); }
      var raio = 230 - self.zoom * 170;
      self.camera.position.set(Math.sin(self.giro) * raio * Math.cos(self.altura), raio * Math.sin(self.altura), Math.cos(self.giro) * raio * Math.cos(self.altura));
      self.camera.lookAt(0, 4, 0);
      self.render.render(self.cena, self.camera);
    }
    quadro();
  };
  // monta o estádio com as peças do rascunho (mesmo código do jogo)
  Previa.prototype.mostrar = function (est, cores) {
    var T = this.T, V3 = raiz.LigaVisao3D;
    if (this.grupo) {
      this.cena.remove(this.grupo);
      this.grupo.traverse(function (o) { if (o.geometry) o.geometry.dispose(); var ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []); ms.forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); }); });
    }
    var v = this.v || (this.v = Object.create(V3.prototype));
    var time = { sigla: (cores && cores.sigla) || '', nome: '', cores: { primaria: (cores && cores.primaria) || '#1d4ed8', secundaria: (cores && cores.secundaria) || '#ffffff' }, escalacao: [] };
    var info = { n: 0, times: [Object.assign({}, time, { estadio: est }), time], campo: { w: 105, h: 68, gol: 7.32, alturaGol: 2.44, area: 16.5, circulo: 9.15, marcaPenal: 11 } };
    v.T = T; v.C = info.campo; v.hc = false; v.noite = false; v.info = info; v.tempo = 0; v.est = est;
    v.ctx = v.ctx || { pref: function () { return { efeitos: 'completo', ceu: 'dia' }; } };
    var g = this.grupo = new T.Group(); this.cena.add(g);
    v.luzes(g, est); v.gramado(g); v.gols(g);
    try { v.placas(g, info); } catch (e) { /* placas são enfeite */ }
    v.estadio(g, est, info);
    // o lado de fora também (estacionamento, centro médico, CT), igual no jogo
    try { if (raiz.LigaEntorno && est.entorno !== 0) v.entorno(g, est, info); } catch (e) { /* enfeite */ }
    this.cena.fog = new T.Fog(0x9fcbe8, 260, 700);
  };
  Previa.prototype.fechar = function () {
    if (this.raf) raiz.cancelAnimationFrame(this.raf);
    if (this.render) { this.render.dispose(); this.render = null; }
    this.ok = false;
  };
  raiz.LigaEstadio3D = { Previa: Previa, carregar: carregar };
})(typeof window !== 'undefined' ? window : this);
