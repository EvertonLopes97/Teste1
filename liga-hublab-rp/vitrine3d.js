/*
 * Liga HubLab RP — vitrine 3D do jogador, no painel.
 * Mostra o boneco do jogo (o mesmo do campo) girando, com o uniforme do time, o cabelo, os acessórios
 * (inclusive os "só fora de campo") e a foto moldada no rosto. Arrasta pra girar.
 * Só carrega o 3D quando a pessoa pede (three.js 0.170 pelo CDN, o mesmo do jogo; o boneco é o modelo
 * Quaternius "Universal Base Characters", CC0, que já vem no projeto). Se o aparelho não aguentar, avisa e o resto segue.
 * Código original deste projeto.
 */
(function (raiz) {
  'use strict';
  var carregando = null;

  function script(src) {
    return new Promise(function (ok, erro) {
      if (document.querySelector('script[data-vitrine="' + src + '"]') || (src === 'visao3d.js' && raiz.LigaVisao3D)) return ok();
      var s = document.createElement('script'); s.src = src; s.dataset.vitrine = src; s.onload = ok; s.onerror = erro; document.head.appendChild(s);
    });
  }
  function carregar() {
    if (carregando) return carregando;
    carregando = (async function () {
      var THREE = await import('three');
      raiz.THREE = THREE;
      await script('visao3d.js');
      await script('atleta3d.js');
      if (!raiz.LIGA_BONECO) {
        try {
          if (!raiz.LIGA_ATLETA_GLB) await script(/[?&]boneco=antigo\b/.test(location.search) ? 'modelos/atleta-antigo.js' : 'modelos/atleta.js');
          var mods = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
          var bin = Uint8Array.from(atob(raiz.LIGA_ATLETA_GLB), function (c) { return c.charCodeAt(0); });
          var gltf = await new Promise(function (ok, erro) { new mods[0].GLTFLoader().parse(bin.buffer, '', ok, erro); });
          raiz.LIGA_BONECO = { cena: gltf.scene, clipes: gltf.animations, clonar: mods[1].clone, tipo: 'atleta' };
        } catch (e) { /* sem o boneco animado: usa o simples */ }
      }
      return THREE;
    })();
    carregando.catch(function () { carregando = null; });
    return carregando;
  }

  // abre a vitrine num canvas. dados: { jogador: {id, nome, pos, numero, visual}, time: {cores, uniforme, sigla}, foto: Image|null }
  function Vitrine(canvas) { this.canvas = canvas; this.ok = false; }
  Vitrine.prototype.abrir = function (dados) {
    var self = this;
    this.dados = dados;
    return carregar().then(function (THREE) {
      if (!self.ok) self.montarCena(THREE);
      self.trocar(dados);
      return self;
    });
  };
  Vitrine.prototype.montarCena = function (THREE) {
    var T = this.T = THREE, cv = this.canvas, self = this;
    this.render = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.render.setPixelRatio(Math.min(2, raiz.devicePixelRatio || 1));
    this.render.outputColorSpace = T.SRGBColorSpace;
    this.cena = new T.Scene();
    this.camera = new T.PerspectiveCamera(30, 1, 0.1, 50);
    this.cena.add(new T.HemisphereLight(0xffffff, 0x334155, 1.6));
    var sol = new T.DirectionalLight(0xffffff, 2.2); sol.position.set(2, 4, 3); this.cena.add(sol);
    var contra = new T.DirectionalLight(0x93c5fd, 1.0); contra.position.set(-3, 2, -2); this.cena.add(contra);
    var chao = new T.Mesh(new T.CircleGeometry(0.9, 40), new T.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }));
    chao.rotation.x = -Math.PI / 2; this.cena.add(chao);
    this.giro = 0.4; this.auto = true; this.zoom = 0; this.relogio = new T.Clock();
    // arrastar gira, pinça/roda aproxima do rosto
    var arrastando = false, x0 = 0;
    cv.addEventListener('pointerdown', function (e) { arrastando = true; x0 = e.clientX; self.auto = false; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } });
    cv.addEventListener('pointermove', function (e) { if (!arrastando) return; self.giro += (e.clientX - x0) * 0.012; x0 = e.clientX; });
    cv.addEventListener('pointerup', function () { arrastando = false; });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); self.zoom = Math.max(0, Math.min(1, self.zoom + (e.deltaY < 0 ? 0.15 : -0.15))); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { self.giro -= 0.3; self.auto = false; } else if (e.key === 'ArrowRight') { self.giro += 0.3; self.auto = false; }
      else if (e.key === '+' || e.key === 'ArrowUp') self.zoom = Math.min(1, self.zoom + 0.25); else if (e.key === '-' || e.key === 'ArrowDown') self.zoom = Math.max(0, self.zoom - 0.25);
      else return; e.preventDefault();
    });
    this.ok = true;
    function quadro() {
      if (!self.canvas.isConnected) { self.fechar(); return; }
      self.raf = raiz.requestAnimationFrame(quadro);
      var dt = Math.min(0.05, self.relogio.getDelta());
      if (self.auto) self.giro += dt * 0.5;
      var r = cv.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (cv.width !== Math.round(w * self.render.getPixelRatio()) || cv.height !== Math.round(h * self.render.getPixelRatio())) {
        self.render.setSize(w, h, false); self.camera.aspect = w / h; self.camera.updateProjectionMatrix();
      }
      if (self.J) {
        self.J.g.rotation.y = self.giro;
        if (self.J.mixer) self.J.mixer.update(dt);
      }
      var alvoY = 1.0 + self.zoom * 0.62, dist = 4.4 - self.zoom * 3.5;
      self.camera.position.set(0, alvoY + 0.15, dist); self.camera.lookAt(0, alvoY, 0);
      self.render.render(self.cena, self.camera);
    }
    quadro();
  };
  Vitrine.prototype.trocar = function (dados) {
    var T = this.T, V3 = raiz.LigaVisao3D, VV = raiz.LigaVisual;
    if (this.J) { this.cena.remove(this.J.g); if (this.J.mixer) this.J.mixer.stopAllAction(); }
    var jog = Object.assign({ id: 'vitrine', nome: 'Jogador', pos: 'ATA', numero: 10 }, dados.jogador || {});
    if (VV) jog.visual = VV.normalizarVisual(jog.visual || {}, jog.id || jog.nome, jog.pos);
    var time = Object.assign({ cores: { primaria: '#1d4ed8', secundaria: '#ffffff' }, uniforme: {} }, dados.time || {});
    time.escalacao = [jog];
    var outro = { cores: { primaria: '#111827', secundaria: '#ffffff' }, uniforme: {}, escalacao: [{ id: 'x', nome: 'x', pos: 'ATA', numero: 1 }] };
    var v = this.v || (this.v = Object.create(V3.prototype));
    v.T = T; v.hc = false; v.vitrine = true; v.info = { n: 1, times: [time, outro] };
    var g = new T.Group();
    if (!v.geo) v.jogadores(new T.Group(), { n: 0, times: [time, outro] }); // só as peças; o jogador vem abaixo
    // goleiro só quem é goleiro (antes a vitrine vestia todo mundo de goleiro)
    var J = v.montarBoneco(g, time, 0, jog, jog.pos === 'GOL', VV, false);
    v.jog = [J];
    J.marcador.visible = false; J.cartao.visible = false;
    if (J.A) { ['anda', 'corre'].forEach(function (k) { if (J.A[k]) J.A[k].setEffectiveWeight(0); }); if (J.A.parado) J.A.parado.setEffectiveWeight(1); }
    // rosto: a foto moldada no rosto (ou o desenho, no boneco simples)
    if (J.atleta) J.definirFoto(dados.foto || null);
    else if (dados.foto || !J.animado) { J.mRosto.map = v.rostoTextura(jog, time.cores, dados.foto || null); J.mRosto.needsUpdate = true; if (J.rosto) J.rosto.visible = true; }
    J.g.position.set(0, 0, 0);
    this.cena.add(J.g);
    this.J = J;
  };
  Vitrine.prototype.fechar = function () {
    if (this.raf) raiz.cancelAnimationFrame(this.raf);
    if (this.render) { this.render.dispose(); this.render = null; }
    this.ok = false;
  };

  // ---------- miniaturas 3D da criação: cada opção desenhada no próprio boneco do jogo ----------
  // Um só renderizador escondido, uma miniatura por vez (fila), guardadas pela combinação escolhida.
  var mini = null, fila = [], ocupado = false, cacheMini = {}, nCache = 0;
  function montarMini(T) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 192;
    var r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.outputColorSpace = T.SRGBColorSpace; r.setPixelRatio(1); r.setSize(192, 192, false);
    var cena = new T.Scene();
    cena.add(new T.HemisphereLight(0xffffff, 0x334155, 1.7));
    var sol = new T.DirectionalLight(0xffffff, 2.3); sol.position.set(1.5, 3, 3); cena.add(sol);
    var contra = new T.DirectionalLight(0x93c5fd, 0.9); contra.position.set(-3, 2, -2); cena.add(contra);
    var v = Object.create(raiz.LigaVisao3D.prototype); v.T = T; v.hc = false; v.vitrine = true;
    return { cv: cv, r: r, cena: cena, cam: new T.PerspectiveCamera(26, 1, 0.05, 20), v: v };
  }
  function desenharMini(T, pedido) {
    if (!mini) mini = montarMini(T);
    var VV = raiz.LigaVisual, v = mini.v, d = pedido.dados;
    var jog = Object.assign({ id: 'mini', nome: 'Jogador', pos: 'ATA', numero: 10 }, d.jogador || {});
    if (VV) jog.visual = VV.normalizarVisual(jog.visual || {}, 'mini', jog.pos);
    var time = Object.assign({ cores: { primaria: '#1d4ed8', secundaria: '#ffffff' }, uniforme: {} }, d.time || {}); time.escalacao = [jog];
    var outro = { cores: { primaria: '#111827', secundaria: '#ffffff' }, uniforme: {}, escalacao: [{ id: 'x', nome: 'x', pos: 'ATA', numero: 1 }] };
    v.info = { n: 1, times: [time, outro] };
    if (!v.geo) v.jogadores(new T.Group(), { n: 0, times: [time, outro] });
    var g = new T.Group(), J = v.montarBoneco(g, time, 0, jog, false, VV, false);
    J.marcador.visible = false; J.cartao.visible = false; if (J.placa) J.placa.visible = false;
    if (J.A && J.A.parado) J.A.parado.setEffectiveWeight(1);
    if (J.mixer) J.mixer.update(0.4);
    if (J.atleta && d.foto) J.definirFoto(d.foto);
    J.g.rotation.y = pedido.giro || 0;
    mini.cena.add(J.g); J.g.updateMatrixWorld(true);
    var alvo = new T.Vector3();
    if (pedido.enquadra === 'pe') { alvo.set(0, 0.07, 0.02); mini.cam.position.set(0.55, 0.28, 0.75); }
    else if (pedido.enquadra === 'meiao') { alvo.set(0, 0.28, 0); mini.cam.position.set(0.5, 0.38, 1.25); }
    else if (pedido.enquadra === 'corpo' || !J.cabeca) { alvo.set(0, 0.95, 0); mini.cam.position.set(0, 1.05, 4.6); }
    else { J.cabeca.getWorldPosition(alvo); alvo.y += 0.03; mini.cam.position.set(alvo.x, alvo.y + 0.02, alvo.z + (pedido.enquadra === 'cabelo' ? 0.95 : 0.78)); }
    mini.cam.lookAt(alvo); mini.r.render(mini.cena, mini.cam);
    mini.cena.remove(J.g);
    J.g.traverse(function (o) { if (o.isMesh && o.material && !o.userData.compartilhada) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); }); } });
    var out = document.createElement('canvas'); out.width = out.height = 192; out.getContext('2d').drawImage(mini.cv, 0, 0);
    return out;
  }
  function proximo() {
    if (ocupado || !fila.length) return;
    ocupado = true;
    var p = fila.shift();
    carregar().then(function (T) {
      if (!raiz.LIGA_BONECO || !raiz.LigaVisao3D) throw new Error('sem 3D');
      var c = cacheMini[p.chave] || (cacheMini[p.chave] = desenharMini(T, p), nCache++, cacheMini[p.chave]);
      if (nCache > 400) { cacheMini = {}; nCache = 0; }
      p.ok(c);
    }).catch(function (e) { p.erro(e); }).then(function () {
      ocupado = false; (raiz.requestIdleCallback || function (f) { setTimeout(f, 16); })(proximo);
    });
  }
  // dados: { jogador: { visual, pos }, time: { cores, uniforme, sigla }, foto }; enquadra: 'rosto' | 'cabelo' | 'corpo' | 'pe' | 'meiao'
  function miniatura(dados, enquadra, giro) {
    var chave = JSON.stringify([dados.jogador && dados.jogador.visual, dados.time && dados.time.cores, dados.time && dados.time.uniforme, !!dados.foto, enquadra, giro || 0]);
    if (cacheMini[chave]) return Promise.resolve(cacheMini[chave]);
    return new Promise(function (ok, erro) { fila.push({ dados: dados, enquadra: enquadra, giro: giro, chave: chave, ok: ok, erro: erro }); proximo(); });
  }
  function limparFila() { fila.forEach(function (p) { p.erro(new Error('cancelado')); }); fila = []; }

  raiz.LigaVitrine3D = { Vitrine: Vitrine, carregar: carregar, miniatura: miniatura, limparFila: limparFila };
})(typeof window !== 'undefined' ? window : this);
