/*
 * Liga HubLab RP — visão 3D (V2): jogador de corpo inteiro vestido do jeito que a pessoa montou,
 * rosto com a foto (ou o rosto desenhado), estádio do time da casa com os setores comprados,
 * torcida, refletores, placas de LED, telão e brilho. A bola sai de verdade e volta na mão de quem cobra.
 * Usa o three.js que o index.html carrega (window.THREE). Sem three, o app segue nas bolinhas.
 */
(function (raiz) {
  'use strict';
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hexOk(c, padrao) { return /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : padrao; }

  function Visao3D(canvas, ctx) {
    var T = raiz.THREE; this.T = T; this.canvas = canvas; this.ctx = ctx;
    this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(raiz.devicePixelRatio || 1, 2));
    if (this.renderer.shadowMap) { this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFSoftShadowMap; }
    this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.cena = new T.Scene();
    this.camera = new T.PerspectiveCamera(38, 16 / 9, 0.3, 900);
    this.grupo = null; this.jog = []; this.camPos = new T.Vector3(0, 40, 60); this.camAlvo = new T.Vector3();
    this.tempo = 0; this.festa = 0; this.festaTime = -1; this.placarTelao = '';
    this.composer = null;
    var A = raiz.THREE_ADDONS;
    if (A && A.EffectComposer && ctx.pref().efeitos !== 'leve') {
      try {
        this.composer = new A.EffectComposer(this.renderer);
        this.composer.addPass(new A.RenderPass(this.cena, this.camera));
        this.bloom = new A.UnrealBloomPass(new T.Vector2(512, 512), 0.5, 0.45, 0.82);
        this.composer.addPass(this.bloom);
        if (A.OutputPass) this.composer.addPass(new A.OutputPass());
      } catch (e) { this.composer = null; }
    }
    // o modelo animado chega um pouco depois do three: quando chegar, troca os bonecos que já estão em campo
    var eu = this;
    if (raiz.addEventListener) raiz.addEventListener('boneco-pronto', function () {
      if (eu.info && eu.grupo && eu.jog.length && !eu.jog[0].animado && bonecoGLB()) {
        for (var i = 0; i < eu.jog.length; i++) eu.trocarBoneco(i);
        // o trio de arbitragem também ganha o corpo novo
        var O = eu.oficiais;
        if (O && !O.modelo) { eu.grupo.remove(O.juiz.g); O.ass.forEach(function (a) { eu.grupo.remove(a.g); }); eu.arbitragem(eu.grupo, eu.info); }
        eu.atualizarArtes();
      }
    });
  }
  Visao3D.prototype.texturaCanvas = function (cv) {
    var tx = new this.T.CanvasTexture(cv); tx.colorSpace = this.T.SRGBColorSpace; tx.anisotropy = 4; return tx;
  };
  Visao3D.prototype.redimensionar = function () {
    var r = this.canvas.getBoundingClientRect();
    if (r.width < 2) return;
    this.renderer.setSize(r.width, r.height, false);
    if (this.composer) this.composer.setSize(r.width, r.height);
    this.camera.aspect = r.width / r.height; this.camera.updateProjectionMatrix();
  };
  Visao3D.prototype.limpar = function () {
    if (!this.grupo) return;
    this.cena.remove(this.grupo);
    this.grupo.traverse(function (o) {
      if (o.geometry && !o.userData.compartilhada) o.geometry.dispose();
      var ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      ms.forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); });
    });
    this.grupo = null; this._texBandeirao = null;
  };

  // ===================== montar tudo =====================
  Visao3D.prototype.montar = function (info) {
    var T = this.T, pref = this.ctx.pref(), hc = pref.contraste, noite = pref.ceu !== 'dia' && !hc;
    this.limpar();
    var g = this.grupo = new T.Group(); this.cena.add(g);
    this.info = info; this.C = info.campo; this.hc = hc; this.noite = noite;
    this.cena.background = new T.Color(hc ? 0x000000 : (noite ? 0x0b1224 : 0x8cc3ea));
    this.cena.fog = hc ? null : new T.Fog(noite ? 0x0b1224 : 0x9fcbe8, 140, 420);
    var est = (info.times[0] && info.times[0].estadio) || {};
    this.est = est;
    this.luzes(g, est);
    this.gramado(g);
    this.gols(g);
    this.placas(g, info);
    if (!hc) this.estadio(g, est, info);
    if (!hc && raiz.LigaEntorno && est.entorno !== 0) this.entorno(g, est, info);
    this.jogadores(g, info);
    this.gandulas(g, info);
    this.arbitragem(g, info);
    this.bolaEsombra(g);
    this.atualizarArtes();
    this.montadoCom = (hc ? 'hc' : 'n') + (noite ? 'N' : 'D') + info.n + '|' + info.times[0].sigla;
  };

  Visao3D.prototype.luzes = function (g, est) {
    var T = this.T, C = this.C, MW = C.w / 2, MH = C.h / 2, noite = this.noite, hc = this.hc;
    g.add(new T.HemisphereLight(noite ? 0x8899cc : 0xffffff, 0x223322, noite ? 0.55 : 1.0));
    var sol = new T.DirectionalLight(noite ? 0xf4f6ff : 0xfff4e0, noite ? 1.9 : 2.2);
    sol.position.set(noite ? 20 : 35, 70, noite ? 30 : 25);
    sol.castShadow = true;
    var sc = sol.shadow; if (sc) {
      sc.mapSize.set(2048, 2048); var lim = Math.max(MW, MH) + 6;
      sc.camera.left = -lim; sc.camera.right = lim; sc.camera.top = lim; sc.camera.bottom = -lim; sc.camera.near = 10; sc.camera.far = 200;
      sc.bias = -0.0005; sc.normalBias = 0.02;
    }
    g.add(sol); g.add(sol.target);
    if (noite && !hc) { // segunda luz do outro lado, como refletor
      var l2 = new T.DirectionalLight(0xe8eeff, 0.9); l2.position.set(-25, 55, -30); g.add(l2);
    }
  };

  Visao3D.prototype.gramado = function (g) {
    var T = this.T, C = this.C, W = C.w, H = C.h, MW = W / 2, MH = H / 2, hc = this.hc;
    var px = 12, mg = 7, cv = document.createElement('canvas');
    cv.width = Math.round((W + mg * 2) * px); cv.height = Math.round((H + mg * 2) * px);
    var x = cv.getContext('2d'), X = function (v) { return (v + MW + mg) * px; }, Y = function (v) { return (v + MH + mg) * px; };
    x.fillStyle = hc ? '#050505' : '#1c6a30'; x.fillRect(0, 0, cv.width, cv.height);
    if (!hc) {
      var faixas = 14;
      for (var k = 0; k < faixas; k++) { x.fillStyle = k % 2 ? '#23803b' : '#1e7335'; x.fillRect(X(-MW - mg) + k * (W + mg * 2) / faixas * px, 0, (W + mg * 2) / faixas * px + 1, cv.height); }
      // ruído de grama
      var r = 12345;
      for (var q = 0; q < 9000; q++) {
        r = (r * 1103515245 + 12345) & 0x7fffffff; var a = r % cv.width;
        r = (r * 1103515245 + 12345) & 0x7fffffff; var b = r % cv.height;
        x.fillStyle = q % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; x.fillRect(a, b, 2, 3);
      }
    }
    x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = hc ? 7 : 3.2;
    x.strokeRect(X(-MW), Y(-MH), W * px, H * px);
    x.beginPath(); x.moveTo(X(0), Y(-MH)); x.lineTo(X(0), Y(MH)); x.stroke();
    x.beginPath(); x.arc(X(0), Y(0), C.circulo * px, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(X(0), Y(0), 4, 0, Math.PI * 2); x.fill();
    [-1, 1].forEach(function (s) {
      var ah = Math.min(C.area * 1.22, MH);
      x.strokeRect(s < 0 ? X(-MW) : X(MW - C.area), Y(-ah), C.area * px, ah * 2 * px);
      x.strokeRect(s < 0 ? X(-MW) : X(MW - C.area / 3), Y(-C.gol / 2 - 2), C.area / 3 * px, (C.gol + 4) * px);
      x.beginPath(); x.arc(X(s * (MW - C.marcaPenal)), Y(0), 4, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(X(s * (MW - C.marcaPenal)), Y(0), C.circulo * px, s < 0 ? -0.93 : Math.PI - 0.93, s < 0 ? 0.93 : Math.PI + 0.93); x.stroke();
      // arco do escanteio: só o quarto de círculo de dentro do campo
      [-1, 1].forEach(function (u) { var c = Math.atan2(-u, -s); x.beginPath(); x.arc(X(s * MW), Y(u * MH), 1 * px, c - Math.PI / 4, c + Math.PI / 4); x.stroke(); });
    });
    var campo = new T.Mesh(new T.PlaneGeometry(W + mg * 2, H + mg * 2), new T.MeshStandardMaterial({ map: this.texturaCanvas(cv), roughness: 0.95 }));
    campo.rotation.x = -Math.PI / 2; campo.receiveShadow = true; g.add(campo);
    var chao = new T.Mesh(new T.PlaneGeometry(W + 400, H + 400), new T.MeshStandardMaterial({ color: hc ? 0x000000 : 0x1a2620, roughness: 1 }));
    chao.rotation.x = -Math.PI / 2; chao.position.y = -0.03; chao.receiveShadow = true; chao.name = 'chao'; g.add(chao);
    // bandeirinhas de escanteio
    var matB = new T.MeshStandardMaterial({ color: 0xffffff }), matF = new T.MeshStandardMaterial({ color: 0xff3b30, side: T.DoubleSide, emissive: 0x330000 });
    [-1, 1].forEach(function (s) { [-1, 1].forEach(function (u) {
      var haste = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1.5, 6), matB); haste.position.set(s * MW, 0.75, u * MH); g.add(haste);
      var band = new T.Mesh(new T.PlaneGeometry(0.4, 0.3), matF); band.position.set(s * MW + 0.2, 1.35, u * MH); g.add(band);
    }); });
  };

  // tipos de rede do gol (escolhe no Estádio): quadrada (caixote), véu (funda embaixo, cai da trave) e favo (hexágono);
  // cor branca, preta, nas cores do time ou listrada nas duas cores
  var TIPOS_REDE = ['quadrada', 'veu', 'favo'], CORES_REDE = ['branca', 'preta', 'time', 'listrada'];
  Visao3D.prototype.gols = function (g) {
    var T = this.T, C = this.C, MW = C.w / 2, alt = C.alturaGol, larg = C.gol, fundo = Math.min(2, 1.2 + C.w / 105);
    var est = this.est || {}, rd = est.rede || {}, tipo = TIPOS_REDE.indexOf(rd.tipo) >= 0 ? rd.tipo : 'quadrada', corR = CORES_REDE.indexOf(rd.cor) >= 0 ? rd.cor : 'branca';
    var casa = (this.info && this.info.times[0]) || {}, cp = hexOk(casa.cores && casa.cores.primaria, '#ffffff'), cs = hexOk(casa.cores && casa.cores.secundaria, '#ffffff');
    if (this.hc) corR = 'branca';
    var matTrave = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.1, emissive: this.noite ? 0x222222 : 0x000000 });
    // textura da malha: 128 px = 40 cm de rede
    var nc = document.createElement('canvas'); nc.width = nc.height = 128; var n = nc.getContext('2d');
    var linha = corR === 'preta' ? 'rgba(20,20,20,0.92)' : corR === 'time' ? cp : 'rgba(255,255,255,0.88)';
    n.lineWidth = 2.2; n.strokeStyle = linha;
    if (tipo === 'favo') { // hexágonos
      var r = 16, hh = r * Math.sqrt(3);
      for (var yy = -hh; yy < 128 + hh; yy += hh) for (var xx = -r * 3, k = 0; xx < 128 + r * 3; xx += r * 1.5, k++) {
        var cy = yy + (k % 2 ? hh / 2 : 0); n.beginPath();
        for (var a = 0; a <= 6; a++) { var an = a * Math.PI / 3; n[a ? 'lineTo' : 'moveTo'](xx + Math.cos(an) * r, cy + Math.sin(an) * r); }
        n.stroke();
      }
    } else if (tipo === 'veu') { // losango (a rede de véu é em diagonal)
      for (var i2 = -128; i2 <= 256; i2 += 16) { n.beginPath(); n.moveTo(i2, 0); n.lineTo(i2 + 128, 128); n.stroke(); n.beginPath(); n.moveTo(i2, 128); n.lineTo(i2 + 128, 0); n.stroke(); }
    } else {
      for (var i = 0; i <= 128; i += 16) { n.beginPath(); n.moveTo(i, 0); n.lineTo(i, 128); n.stroke(); n.beginPath(); n.moveTo(0, i); n.lineTo(128, i); n.stroke(); }
    }
    if (corR === 'listrada') { // pinta por cima: metade das colunas em cada cor do time
      n.globalCompositeOperation = 'source-atop';
      n.fillStyle = cp; n.fillRect(0, 0, 64, 128); n.fillStyle = cs; n.fillRect(64, 0, 64, 128);
      n.globalCompositeOperation = 'source-over';
    }
    var texRede = this.texturaCanvas(nc); texRede.wrapS = texRede.wrapT = T.RepeatWrapping;
    var matRede = new T.MeshStandardMaterial({ map: texRede, transparent: true, alphaTest: 0.2, side: T.DoubleSide, depthWrite: false, roughness: 1 });
    // fundura da rede em cada altura: caixote é reta; o véu cai da trave e fica funda embaixo
    var prof = tipo === 'veu' ? function (y) { return fundo * (0.45 + 0.85 * (1 - y / alt)); } : function () { return fundo; };
    var self = this, K = 2.5; // repetições da textura por metro
    // pano de rede: malha com vértices (pra balançar quando a bola bate), feita direto nas coordenadas do campo
    function pano(nu, nv, pos) {
      var geo = new T.PlaneGeometry(1, 1, nu, nv), P = geo.attributes.position, U = geo.attributes.uv;
      for (var iv = 0; iv <= nv; iv++) for (var iu = 0; iu <= nu; iu++) {
        var idx = iv * (nu + 1) + iu, q = pos(iu / nu, 1 - iv / nv);
        P.setXYZ(idx, q[0], q[1], q[2]); U.setXY(idx, q[3] * K, q[4] * K);
      }
      P.needsUpdate = true; U.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
      var m = new T.Mesh(geo, matRede); m.frustumCulled = false; g.add(m);
      return { m: m, base: Float32Array.from(P.array) };
    }
    this.postes = []; this.vibraTrave = null; this.voo = null; this.bolaFora = null; this.semBolaAte = 0; this.faixaImp = null;
    this.redes = {}; this.redeProf = prof; this.bolaGol = null;
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (lado) {
        var poste = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, alt, 12), matTrave);
        poste.position.set(s * MW, alt / 2, lado * larg / 2); poste.castShadow = true; g.add(poste);
        self.postes.push({ m: poste, trav: false, base: poste.position.clone() });
        // lateral: do poste até o fundo, seguindo a fundura de cada altura
        pano(8, 10, function (u, v) { var y = v * alt, d = u * prof(y); return [s * (MW + d), y, lado * larg / 2, d, y]; });
      });
      var trav = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, larg + 0.12, 12), matTrave);
      trav.rotation.x = Math.PI / 2; trav.position.set(s * MW, alt, 0); trav.castShadow = true; g.add(trav);
      self.postes.push({ m: trav, trav: true, base: trav.position.clone() });
      // fundo (é ele que estufa com a bola) e teto
      var tras = pano(28, 12, function (u, v) { var y = v * alt, z = (u - 0.5) * larg; return [s * (MW + prof(y)), y, z, z, y]; });
      pano(6, 14, function (u, v) { var z = (v - 0.5) * larg, d = u * prof(alt); return [s * (MW + d), alt, z, d, z]; });
      self.redes[s] = { tras: tras, golpe: null };
      // véu: cano de trás no chão segurando a rede
      if (tipo === 'veu') { var cano = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, larg, 8), matTrave); cano.rotation.x = Math.PI / 2; cano.position.set(s * (MW + prof(0)), 0.03, 0); g.add(cano); }
    });
    this.fundoGol = Math.max(fundo, prof(0));
  };
  // a bola bateu na rede: o fundo estufa em volta do ponto e balança até parar
  Visao3D.prototype.animarRede = function (dt) {
    for (var s = -1; s <= 1; s += 2) {
      var R = this.redes && this.redes[s]; if (!R || !R.golpe) continue;
      var gp = R.golpe, P = R.tras.m.geometry.attributes.position, A = P.array, B = R.tras.base; gp.t += dt;
      var amp = gp.forca * Math.exp(-gp.t * 2.6) * Math.cos(gp.t * 11);
      for (var i = 0; i < A.length; i += 3) {
        var dy = B[i + 1] - gp.y, dz = B[i + 2] - gp.z, w = Math.exp(-(dy * dy + dz * dz) / 0.9);
        A[i] = B[i] + s * amp * w * (B[i + 1] > 0.02 ? 1 : 0.2);
      }
      P.needsUpdate = true;
      if (gp.t > 2.2) { for (var j = 0; j < A.length; j++) A[j] = B[j]; P.needsUpdate = true; R.golpe = null; }
    }
  };
  // a bola que entrou continua o caminho dentro do gol: bate no fundo (que estufa), cai e rola (só na tela;
  // o simulador já marcou o gol). Enquanto a bola do jogo estiver dentro do gol, quem manda é este voo.
  Visao3D.prototype.vooNoGol = function (fA, fB, alfa, dt, bx, by, bz) {
    var C = this.C, MW = C.w / 2, larg = C.gol, alt = C.alturaGol, r = this.raioBola || 0.11, info = this.info;
    var ixR = info && info.idxExtras && info.extras ? info.idxExtras + info.extras.indexOf('reinicio') : -1;
    var dentro = Math.abs(fB[1]) > MW + 0.05 && Math.abs(fB[2]) < larg / 2 + 0.2 && fB[3] < alt;
    if (!dentro) { this.bolaGol = null; return null; }
    if (!this.bolaGol) {
      if (!(ixR > 0 && fB[ixR] === 6) || !this.bolaPosAnt) return null; // só quando o jogo marcou o gol (saída de bola)
      var s = fB[1] > 0 ? 1 : -1, v = this.velBolaAnt || [s * 15, 0, 0], p = this.bolaPosAnt;
      var vx = Math.abs(v[0]) < 9 ? s * 12 : v[0];
      this.bolaGol = { s: s, x: Math.min(Math.abs(p[0]), MW - 0.05) * s, y: Math.max(r, Math.min(alt - r, p[1])), z: Math.max(-larg / 2 + r, Math.min(larg / 2 - r, p[2])),
                       vx: vx, vy: v[1], vz: v[2] * 0.6, bateu: false, t: 0 };
    }
    var b = this.bolaGol, st = Math.min(dt, 0.05), passos = Math.max(1, Math.ceil(dt / st));
    for (var k = 0; k < passos; k++) {
      var h = dt / passos; b.t += h;
      b.vy -= 9.8 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      var limX = MW + this.redeProf(Math.max(0, Math.min(alt, b.y))) - r;
      if (Math.abs(b.x) > limX && b.vx * b.s > 0) {
        b.x = b.s * limX;
        if (!b.bateu) { b.bateu = true; var R = this.redes && this.redes[b.s]; if (R) R.golpe = { y: b.y, z: b.z, t: 0, forca: Math.min(0.55, 0.12 + Math.abs(b.vx) * 0.018) }; }
        b.vx = -b.vx * 0.12; b.vy *= 0.35; b.vz *= 0.35;
      }
      if (Math.abs(b.x) < MW + r) { b.x = b.s * (MW + r); b.vx = Math.abs(b.vx) * b.s * 0.3; }
      if (b.y > alt - r) { b.y = alt - r; b.vy = -Math.abs(b.vy) * 0.2; }
      if (Math.abs(b.z) > larg / 2 - r) { b.z = Math.sign(b.z) * (larg / 2 - r); b.vz = -b.vz * 0.2; }
      if (b.y < r) { b.y = r; if (b.vy < -1) b.vy = -b.vy * 0.4; else b.vy = 0; b.vx *= 0.9; b.vz *= 0.9; }
    }
    return [b.x, b.z, b.y - r];
  };

  // arte da liga pras placas de LED (duas placas de largura): faixas em diagonal, bola e o nome em letra estreita
  var FONTE_LIGA = '"LigaCondensada", Impact, "Arial Narrow", sans-serif';
  function desenharPlacaLiga(pc, x, w, h, hc) {
    pc.save(); pc.beginPath(); pc.rect(x, 0, w, h); pc.clip();
    var gr = pc.createLinearGradient(x, 0, x + w, 0);
    if (hc) { gr.addColorStop(0, '#000000'); gr.addColorStop(1, '#000000'); }
    else { gr.addColorStop(0, '#1e1b4b'); gr.addColorStop(0.45, '#6d28d9'); gr.addColorStop(1, '#0e7490'); }
    pc.fillStyle = gr; pc.fillRect(x, 0, w, h);
    // faixas em diagonal, como nas artes da liga
    pc.fillStyle = hc ? 'rgba(255,214,10,0.25)' : 'rgba(255,255,255,0.10)';
    for (var k = -1; k < 6; k++) { var bx = x + w * 0.62 + k * h * 0.55; pc.beginPath(); pc.moveTo(bx, h); pc.lineTo(bx + h * 0.5, 0); pc.lineTo(bx + h * 0.72, 0); pc.lineTo(bx + h * 0.22, h); pc.closePath(); pc.fill(); }
    pc.fillStyle = hc ? '#ffd60a' : '#facc15'; pc.fillRect(x, h - 5, w, 5);
    // selo redondo da liga (o símbolo escolhido); sem ele, a bola de antes
    var r = h * 0.34, bx0 = x + h * 0.55, by = h * 0.5;
    if (raiz.LigaSimbolo) raiz.LigaSimbolo.selo(pc, bx0, by, h * 0.45, hc);
    else {
    pc.fillStyle = '#ffffff'; pc.beginPath(); pc.arc(bx0, by, r, 0, Math.PI * 2); pc.fill();
    pc.fillStyle = '#111111'; pc.beginPath();
    for (var i = 0; i < 5; i++) { var an = -Math.PI / 2 + i * Math.PI * 2 / 5; pc[i ? 'lineTo' : 'moveTo'](bx0 + Math.cos(an) * r * 0.42, by + Math.sin(an) * r * 0.42); }
    pc.closePath(); pc.fill();
    pc.strokeStyle = '#111111'; pc.lineWidth = 1.5; pc.beginPath(); pc.arc(bx0, by, r, 0, Math.PI * 2); pc.stroke();
    }
    // nome
    var tx = x + h * 1.05, livre = w - h * 1.05 - 10, t = 44, txt = 'LIGA HUBLAB RP';
    pc.textAlign = 'left'; pc.textBaseline = 'alphabetic';
    do { pc.font = t + 'px ' + FONTE_LIGA; } while (pc.measureText(txt).width > livre * 0.98 && --t > 14);
    pc.fillStyle = hc ? '#ffd60a' : '#ffffff'; pc.fillText(txt, tx, h * 0.62);
    var sub = 'O  CAMPEONATO  DO  RP', ts = 12; pc.font = 'bold ' + ts + 'px system-ui, sans-serif';
    pc.fillStyle = hc ? '#ffffff' : '#c4b5fd'; pc.fillText(sub, tx + 2, h * 0.86);
    pc.restore();
  }

  // placas de LED em volta do campo (brilham e correm)
  Visao3D.prototype.placas = function (g, info) {
    var T = this.T, C = this.C, MW = C.w / 2, MH = C.h / 2, hc = this.hc;
    // patrocínios DA LIGA (provisórios: troque em window.LIGA_PATROCINIOS) e os escudos dos dois times
    var cfg = raiz.LIGA_PATROCINIOS_CONFIG && raiz.LIGA_PATROCINIOS_CONFIG.length ? raiz.LIGA_PATROCINIOS_CONFIG.map(function (c) { return { txt: c.placa || c.nome, icone: c.icone }; }) : null;
    var patro = (cfg || (raiz.LIGA_PATROCINIOS && raiz.LIGA_PATROCINIOS.length ? raiz.LIGA_PATROCINIOS : ['SEU ANÚNCIO AQUI', 'PATROCINADOR OFICIAL', 'HUBLAB.AGENCY'])).slice(0, 6);
    // a arte da liga ocupa duas placas e aparece duas vezes na volta
    var celulas = [{ esc: 0 }, { liga: true, u: 2 }, { esc: 1 }];
    patro.forEach(function (p, i) {
      var txt = p && p.txt !== undefined ? p.txt : p;
      celulas.push({ txt: String(txt).toUpperCase().slice(0, 22), icone: p && p.icone, cor: ['#22d3ee', '#facc15', '#f472b6', '#4ade80'][i % 4] });
      if (i === 1 && patro.length > 2) celulas.push({ liga: true, u: 2 });
    });
    // cada placa tem 320 px e a sequência inteira se repete (nunca corta no meio), e o texto encolhe até caber:
    // antes o texto passava da célula e as letras de um patrocínio caíam em cima do outro
    var unid = celulas.reduce(function (t, c) { return t + (c.u || 1); }, 0), voltas = Math.max(1, Math.ceil(8 / unid));
    var pl = document.createElement('canvas'); pl.width = Math.min(8192, voltas * unid * 320); pl.height = 64; var pc = pl.getContext('2d');
    var largCel = pl.width / (voltas * unid);
    if (hc) pc.fillStyle = '#000'; else { var fgl = pc.createLinearGradient(0, 0, 0, 64); fgl.addColorStop(0, '#16203d'); fgl.addColorStop(1, '#060a14'); pc.fillStyle = fgl; }
    pc.fillRect(0, 0, pl.width, 64);
    pc.textBaseline = 'middle'; pc.textAlign = 'center';
    function caber(txt, larg) { var t = 36; do { pc.font = 'bold ' + t + 'px system-ui, sans-serif'; } while (pc.measureText(txt).width > larg && --t > 12); }
    var V = raiz.LigaVisual, cx = 0;
    for (var v = 0; v < voltas; v++) celulas.forEach(function (cel) {
      var lw = largCel * (cel.u || 1);
      if (cel.liga) desenharPlacaLiga(pc, cx, lw, 64, hc);
      else if (cel.esc !== undefined && V && V.desenharEscudo) {
        var Tm = info.times[cel.esc]; pc.save(); pc.translate(cx + lw / 2 - 70, 4); V.desenharEscudo(pc, 56, Tm.cores, Tm.sigla, (Tm.uniforme || {}).modelo); pc.restore();
        caber(Tm.sigla, lw / 2 - 10); pc.fillStyle = hc ? '#ffd60a' : '#ffffff'; pc.fillText(Tm.sigla, cx + lw / 2 + 40, 34);
      } else if (cel.icone && raiz.LigaIcones) {
        // símbolo da rede (Kick, Instagram) à esquerda e o texto ao lado, os dois centralizados na placa
        caber(cel.txt, lw - 28 - 56); var tw = pc.measureText(cel.txt).width, x0 = cx + (lw - (44 + 12 + tw)) / 2;
        var ok = raiz.LigaIcones.desenhar(pc, cel.icone, x0, 10, 44, hc);
        pc.fillStyle = hc ? '#ffd60a' : '#ffffff'; pc.fillText(cel.txt, ok ? x0 + 56 + tw / 2 : cx + lw / 2, 34);
      } else { caber(cel.txt, lw - 28); pc.fillStyle = hc ? '#ffd60a' : cel.cor; pc.fillText(cel.txt, cx + lw / 2, 34); }
      pc.fillStyle = 'rgba(255,255,255,.12)'; pc.fillRect(cx, 6, 2, 52); // divisória entre as placas
      cx += lw;
    });
    var tex = this.texturaCanvas(pl); tex.wrapS = T.RepeatWrapping;
    var matLed = new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: hc ? 1 : 0.9 });
    var matCaixa = new T.MeshStandardMaterial({ color: 0x0b0f19, roughness: 0.8 });
    // o LED só na face grande que olha pro campo; as bordas finas e o fundo ficam pretos (nelas o texto inteiro
    // aparecia espremido, com as letras empilhadas). Ordem das faces do BoxGeometry: +x, -x, +y, -y, +z, -z.
    function mats(face) { var m = [matCaixa, matCaixa, matCaixa, matCaixa, matCaixa, matCaixa]; m[face] = matLed; return m; }
    this.texLed = tex;
    var self = this;
    // escolhas do estádio (painel, Estádio > Placas): o que vai nas placas atrás dos gols e na placa da frente da TV
    var est = this.est || {}, PL = est.placas || {}, casaT = info.times[0] || {};
    var nomeArena = String(PL.arena || est.nome || ('Arena ' + (casaT.nome || ''))).toUpperCase().slice(0, 30);
    var txtPatro = String((est.patroGol && est.patroGol.txt) || (casaT.uniforme && casaT.uniforme.patrocinio) || 'HUBLAB.AGENCY').toUpperCase().slice(0, 22);
    // placa de texto fixa (sem correr): o nome repetido com o escudo do time, no fundo escuro com a cor do time
    function placaFixa(txt, comEscudo, vezes) {
      var cv = document.createElement('canvas'); cv.width = Math.min(8192, 1024 * vezes); cv.height = 64; var x = cv.getContext('2d'), w = cv.width / vezes;
      var cp = hexOk(casaT.cores && casaT.cores.primaria, '#1d4ed8');
      for (var k = 0; k < vezes; k++) {
        var x0 = k * w;
        if (hc) { x.fillStyle = '#000'; x.fillRect(x0, 0, w, 64); }
        else { var gr = x.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, '#0b1020'); gr.addColorStop(0.5, cp); gr.addColorStop(1, '#0b1020'); x.fillStyle = gr; x.fillRect(x0, 0, w, 64); }
        var V2 = raiz.LigaVisual, tem = comEscudo && V2 && V2.desenharEscudo, tw;
        var t = 44; do { x.font = '900 ' + t + 'px ' + FONTE_LIGA; tw = x.measureText(txt).width; } while (tw > w - (tem ? 150 : 60) && --t > 14);
        var xi = x0 + (w - tw - (tem ? 66 : 0)) / 2;
        if (tem) { x.save(); x.translate(xi, 5); V2.desenharEscudo(x, 54, casaT.cores, casaT.sigla, (casaT.uniforme || {}).modelo); x.restore(); xi += 66; }
        x.fillStyle = hc ? '#ffd60a' : '#ffffff'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(txt, xi, 35);
        x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(x0, 6, 2, 52);
      }
      var tx = self.texturaCanvas(cv);
      return new T.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: hc ? 1 : 0.85 });
    }
    function matsCom(face, mLed) { var m = [matCaixa, matCaixa, matCaixa, matCaixa, matCaixa, matCaixa]; m[face] = mLed; return m; }
    var matFrente = PL.frente === 'arena' ? placaFixa(nomeArena, true, 6) : null;
    var matFundo = PL.fundo === 'arena' ? placaFixa(nomeArena, true, 2) : PL.fundo === 'time' ? placaFixa(String(casaT.nome || casaT.sigla || '').toUpperCase().slice(0, 26), true, 2)
                 : PL.fundo === 'texto' ? placaFixa(txtPatro, false, 2) : null;
    [-1, 1].forEach(function (s) {
      // placas de LED um pouco mais altas (1,15 m) pra ler melhor na TV. A do outro lado (de frente pra câmera) pode levar o nome da arena
      var p = new T.Mesh(new T.BoxGeometry(C.w + 6, 1.15, 0.12), s < 0 && matFrente ? matsCom(4, matFrente) : mats(s > 0 ? 5 : 4)); p.position.set(0, 0.575, s * (MH + 2.6)); g.add(p);
      [-1, 1].forEach(function (u) {
        var q = new T.Mesh(new T.BoxGeometry(0.12, 1.15, MH - C.gol / 2 - 1), matFundo ? matsCom(s > 0 ? 1 : 0, matFundo) : mats(s > 0 ? 1 : 0));
        q.position.set(s * (MW + self.fundoGol + 1.6), 0.575, u * (C.gol / 2 + 1 + (MH - C.gol / 2 - 1) / 2)); g.add(q);
      });
    });
    // placas de patrocínio do time da casa do lado do gol, no gramado (o "tapete" inclinado que a TV mostra em pé).
    // Texto ou a arte de patrocínio que o time subiu; sem nada, o patrocínio da camisa ou o da liga.
    var casa = info.times[0] || {}, pg = (casa.estadio && casa.estadio.patroGol) || {}, ESC = raiz.LigaEscudo;
    var txtPG = String(pg.txt || (casa.uniforme && casa.uniforme.patrocinio) || (patro[0] && (patro[0].txt || patro[0])) || 'HUBLAB.AGENCY').toUpperCase().slice(0, 22);
    // placa no tamanho das de LED (5 m por 0,9 m), visual moderno: fundo escuro, faixa na cor do time e a marca no meio
    var cvPG = document.createElement('canvas'); cvPG.width = 1024; cvPG.height = 184; var xg = cvPG.getContext('2d');
    var corPG = hexOk(casa.cores && casa.cores.primaria, '#1d4ed8'), corPG2 = hexOk(casa.cores && casa.cores.secundaria, '#ffffff');
    function pintarPG() {
      var im = pg.arte !== false && ESC && ESC.imagemDoTime ? ESC.imagemDoTime(casa.sigla, 'patrocinio') : null, W = 1024, H = 184;
      if (hc) { xg.fillStyle = '#000'; xg.fillRect(0, 0, W, H); }
      else {
        var fg = xg.createLinearGradient(0, 0, 0, H); fg.addColorStop(0, '#141c33'); fg.addColorStop(1, '#070b16'); xg.fillStyle = fg; xg.fillRect(0, 0, W, H);
        xg.fillStyle = corPG; xg.beginPath(); xg.moveTo(0, 0); xg.lineTo(70, 0); xg.lineTo(34, H); xg.lineTo(0, H); xg.closePath(); xg.fill();
        xg.beginPath(); xg.moveTo(W, 0); xg.lineTo(W - 34, 0); xg.lineTo(W - 70, H); xg.lineTo(W, H); xg.closePath(); xg.fill();
        xg.fillStyle = corPG; xg.fillRect(0, H - 8, W, 8);
        xg.fillStyle = 'rgba(255,255,255,0.08)'; xg.fillRect(0, 0, W, 3);
      }
      if (im) { ESC.caber(xg, im, 110, 16, W - 220, H - 40); return true; }
      xg.fillStyle = hc ? '#ffd60a' : (luzCor(corPG2) < 0.25 ? '#ffffff' : corPG2); xg.textAlign = 'center'; xg.textBaseline = 'middle';
      var t = 96; do { xg.font = '900 ' + t + 'px "LigaCondensada", Impact, "Arial Black", sans-serif'; } while (xg.measureText(txtPG).width > W - 240 && --t > 20);
      xg.fillText(txtPG, W / 2, H / 2 - 2); return false;
    }
    function luzCor(hx) { var n = parseInt(String(hx).slice(1), 16); return (((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255; }
    pintarPG();
    var texPG = this.texturaCanvas(cvPG), matPG = new T.MeshStandardMaterial({ map: texPG, roughness: 0.8, side: T.DoubleSide });
    if (ESC && ESC.aoCarregar && pg.arte !== false) ESC.aoCarregar(function (sg, tipo) { if (String(sg).toUpperCase() === String(casa.sigla || '').toUpperCase() && tipo === 'patrocinio' && pintarPG()) texPG.needsUpdate = true; });
    [-1, 1].forEach(function (s) { [-1, 1].forEach(function (u) {
      var tap = new T.Mesh(new T.PlaneGeometry(6.2, 1.15), matPG);
      // deitado atrás da linha de fundo, ao lado da trave, levantado uns 35 graus olhando pro meio do campo (maior pra ler na TV)
      tap.position.set(s * (MW + 1.2), 0.38, u * (C.gol / 2 + 1.5 + 3.1));
      tap.rotation.set(0, -s * Math.PI / 2, 0); tap.rotateX(-0.95);
      tap.receiveShadow = true; g.add(tap);
    }); });
    // bancos de reservas
    var matBanco = new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }), matVidro = new T.MeshStandardMaterial({ color: 0x9cc9ff, transparent: true, opacity: 0.35, roughness: 0.1 });
    [-1, 1].forEach(function (s) {
      var b = new T.Mesh(new T.BoxGeometry(6, 0.5, 1.2), matBanco); b.position.set(s * 8, 0.25, MH + 4.2); g.add(b);
      var v = new T.Mesh(new T.BoxGeometry(6, 1.6, 0.05), matVidro); v.position.set(s * 8, 1.3, MH + 4.8); g.add(v);
      var t = new T.Mesh(new T.BoxGeometry(6, 0.06, 1.4), matVidro); t.position.set(s * 8, 2.1, MH + 4.2); g.add(t);
    });
  };

  // lado de fora: fachada, rua, estacionamentos, árvores e postes (entorno3d.js). Desliga com estadio.entorno = 0.
  Visao3D.prototype.entorno = function (g, est, info) {
    var T = this.T, C = this.C, MW = C.w / 2, MH = C.h / 2;
    var cx = MW + (this.fundoGol || 2) + 5, cz = MH + 6.5;
    var chao = g.getObjectByName('chao');
    try { // até onde vão as arquibancadas e os refletores (sem contar o chão grande)
      var bb = new T.Box3(); g.updateMatrixWorld(true);
      g.children.forEach(function (o) { if (o !== chao) bb.expandByObject(o); });
      if (isFinite(bb.max.x)) { cx = Math.max(cx, Math.abs(bb.min.x), bb.max.x); cz = Math.max(cz, Math.abs(bb.min.z), bb.max.z); }
    } catch (e) { /* usa o tamanho do campo */ }
    if (chao) chao.visible = false; // o terreno do entorno toma o lugar dele
    var Tm = info.times[0] || {};
    this.entornoInfo = raiz.LigaEntorno.montar(T, g, { x: cx + 3, z: cz + 3, altura: this.alturaEstadio || 6, cores: [Tm.cores && Tm.cores.primaria, Tm.cores && Tm.cores.secundaria],
      nome: est.nome || ('ARENA ' + (Tm.nome || Tm.sigla || '')), noite: this.noite, extras: raiz.LigaEstadio && raiz.LigaEstadio.extrasDe ? raiz.LigaEstadio.extrasDe(est) : null, semente: Tm.sigla, texturaCanvas: this.texturaCanvas ? this.texturaCanvas.bind(this) : null });
  };

  // ===================== estádio do time da casa =====================
  var LUGARES = { norte: [0, 1500, 3500, 6000, 9000, 12000], sul: [0, 1500, 3500, 6000, 9000, 12000],
                  leste: [0, 2500, 6000, 10000, 15000, 21000], oeste: [0, 2500, 6000, 10000, 15000, 21000] };
  Visao3D.prototype.estadio = function (g, est, info) {
    var T = this.T, C = this.C, MW = C.w / 2, MH = C.h / 2;
    var cor1 = hexOk(est.corAssento, info.times[0].cores.primaria), cor2 = hexOk(est.corAssento2, info.times[0].cores.secundaria);
    var mosaico = est.mosaico || 'listras';
    var matConcreto = new T.MeshStandardMaterial({ color: 0x8a8f98, roughness: 0.9 });
    var mat1 = new T.MeshStandardMaterial({ color: cor1, roughness: 0.6 }), mat2 = new T.MeshStandardMaterial({ color: cor2, roughness: 0.6 });
    var assentos = []; // onde a torcida senta: {lado, a, h, d} em coordenadas do grupo do lado
    var maiorAltura = 6;
    var self = this;
    var EP = window.LigaEstadio || null, pecas = EP ? EP.pecasDe(est) : {}, cantos = EP ? EP.cantosDe(est) : {};
    var vidro = new T.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0c4a6e, emissiveIntensity: 0.5, metalness: 0.5, roughness: 0.15, transparent: true, opacity: 0.85 });
    var matAco = new T.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.7, roughness: 0.3 });
    // muitas caixas viram poucas peças pra placa de vídeo: uma InstancedMesh por material
    function Caixas() { this.l = []; }
    Caixas.prototype.add = function (mat, x, y, z, sx, sy, sz, ry) { this.l.push([mat, x, y, z, sx, sy, sz, ry || 0]); };
    Caixas.prototype.montar = function (grupo) {
      var por = new Map();
      this.l.forEach(function (c) { if (!por.has(c[0])) por.set(c[0], []); por.get(c[0]).push(c); });
      var geo = new T.BoxGeometry(1, 1, 1), d = new T.Object3D();
      por.forEach(function (lista, mat) {
        var im = new T.InstancedMesh(geo, mat, lista.length);
        lista.forEach(function (c, i) { d.position.set(c[1], c[2], c[3]); d.rotation.set(0, c[7], 0); d.scale.set(c[4], c[5], c[6]); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
        im.instanceMatrix.needsUpdate = true; im.receiveShadow = true; im.castShadow = mat !== vidro; grupo.add(im);
      });
    };
    function corFila(f) { return mosaico === 'lisa' ? mat1 : mosaico === 'xadrez' ? (f % 2 ? mat2 : mat1) : (Math.floor(f / 3) % 2 ? mat2 : mat1); }
    if (!EP || !EP.planta) { this.alturaEstadio = 6; this.planta = null; this.torcida(g, assentos, info, est); this.refletores(g, est, 6); return; }
    // a mesma planta do desenho de cima: lados e cantos são pedaços de uma linha só em volta do campo, então encaixam
    var P = EP.planta(est, { MW: MW, MH: MH, fundoGol: this.fundoGol || 2 }), F = EP.fora, fundoEm = EP.fundoEm, alturaEm = EP.alturaEm;
    this.planta = P;
    var grupoE = new T.Group(); grupoE.name = 'arquibancadas';
    var cx = new Caixas(), cob = est.cobertura | 0;
    var matTeto = cob ? new T.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.4, metalness: 0.4, transparent: true, opacity: 0.92 }) : null;
    function caixaEntre(mat, a, b, y0, y1, fundura) { // caixa de a até b (pontos [x, z] no chão), de y0 até y1
      var dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.02 || y1 <= y0) return;
      cx.add(mat, (a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2, l + 0.12, y1 - y0, fundura, -Math.atan2(dz, dx));
    }
    function meio(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    P.pecas.forEach(function (pc) {
      var L = { k: pc.tipo === 'lado' ? pc.k : 'canto', grupo: grupoE }, pts = pc.pts, n = pts.length - 1;
      var topoPeca = 0, temFila = false;
      for (var i = 0; i < n; i++) {
        var A = pts[i], B = pts[i + 1], fMin = Math.min(A.filas, B.filas), fMax = Math.max(A.filas, B.filas);
        if (!fMax) continue; temFila = true;
        for (var f = 0; f < fMax; f++) {
          var dA = fundoEm(A, f), dB = fundoEm(B, f), ca = F(A, dA + A.prof / 2), cb = F(B, dB + B.prof / 2);
          if (f >= fMin) { if (A.filas > B.filas) cb = meio(ca, cb); else ca = meio(ca, cb); } // degrau que só existe de um lado: vai até a metade
          var topo = (alturaEm(A, f) + alturaEm(B, f)) / 2 + (A.sobe + B.sobe) / 2, fund = (A.prof * A.k + B.prof * B.k) / 2;
          caixaEntre(corFila(f), ca, cb, 0, topo, fund); // degrau maciço até o chão: nada de fresta vista de lado
          topoPeca = Math.max(topoPeca, topo);
          // vão do segundo anel ou faixa de vidro dos camarotes
          if (A.rc >= 0 && f === A.rc) {
            var va = F(A, f * A.prof + A.vaoD / 2), vb = F(B, f * B.prof + B.vaoD / 2);
            caixaEntre(A.vidro ? vidro : matConcreto, va, vb, f * A.sobe, f * A.sobe + A.vaoH, A.vaoD);
          }
          // lugares da torcida na frente do degrau
          var sa = F(A, dA + 0.3), sb = F(B, dB + 0.3), comp = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]);
          if (f >= fMin) { if (A.filas > B.filas) sb = meio(sa, sb); else sa = meio(sa, sb); comp = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]); }
          for (var a = 0.3; a < comp - 0.15; a += 0.62) {
            var t = a / comp; assentos.push({ lado: L, a: sa[0] + (sb[0] - sa[0]) * t, h: topo, d: sa[1] + (sb[1] - sa[1]) * t });
          }
        }
        // muro de trás e cobertura
        var fa = fundoEm(A, A.filas), fb = fundoEm(B, B.filas), ta = alturaEm(A, A.filas), tb = alturaEm(B, B.filas);
        if (A.filas || B.filas) caixaEntre(matConcreto, F(A, fa + 0.3), F(B, fb + 0.3), 0, Math.max(ta, tb) + 1.5, 0.6); // sem arquibancada: vai o bandeirão (o muro cinza parecia um vão branco)
        if (cob > 0) {
          var parte = Math.min(1, 0.45 + cob * 0.2), ra = F(A, fa * (1 - parte / 2) + 0.4), rb = F(B, fb * (1 - parte / 2) + 0.4);
          var yT = Math.max(ta, tb) + 4.5; caixaEntre(matTeto, ra, rb, yT, yT + 0.25, (fa + fb) / 2 * parte + 0.6);
          if (i % 5 === 0) { var pp = F(A, fa + 0.3); cx.add(matConcreto, pp[0], (yT) / 2, pp[1], 0.55, yT, 0.55, 0); }
        }
      }
      maiorAltura = Math.max(maiorAltura, topoPeca);
      // arco de aço por cima
      if (pc.tipo === 'lado' && pc.perfil && pc.perfil.arco && temFila) {
        var p0 = pts[0], p1 = pts[n], a0 = F(p0, fundoEm(p0, p0.filas) * 0.55), a1 = F(p1, fundoEm(p1, p1.filas) * 0.55);
        var corda = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
        var arco = new T.Mesh(new T.TorusGeometry(corda / 2, 0.45, 8, 40, Math.PI), matAco);
        arco.scale.set(1, 0.42, 1); arco.position.set((a0[0] + a1[0]) / 2, topoPeca * 0.55, (a0[1] + a1[1]) / 2);
        arco.rotation.y = -Math.atan2(a1[1] - a0[1], a1[0] - a0[0]); arco.castShadow = true; grupoE.add(arco);
      }
      // canto sem arquibancada (aberto, torre ou placar): antes ficava um vão claro entre as placas e a arquibancada.
      // Agora vai um bandeirão do time de ponta a ponta, nas cores e com o escudo no meio.
      if (!temFila) self.bandeiraoCanto(grupoE, pts, F, info, est);
      // canto com torre ou placar (sem arquibancada)
      if (pc.tipo === 'canto') {
        var m = pts[Math.floor(pts.length / 2)];
        if (pc.forma === 'torre') { var q = F(m, 3); cx.add(matConcreto, q[0], 13, q[1], 2.2, 26, 2.2, 0); cx.add(matAco, q[0], 26.6, q[1], 5, 1.2, 5, Math.PI / 4); }
        else if (pc.forma === 'placar') {
          var cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; var x2 = cv.getContext('2d');
          x2.fillStyle = '#0b0f19'; x2.fillRect(0, 0, 256, 96); x2.fillStyle = '#fbbf24'; x2.font = 'bold 34px system-ui, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
          x2.fillText((info.times[0].sigla || 'CASA') + '  x  ' + (info.times[1].sigla || 'FORA'), 128, 48);
          var q2 = F(m, 6), tela = new T.Mesh(new T.PlaneGeometry(9, 3.4), new T.MeshBasicMaterial({ map: self.texturaCanvas ? self.texturaCanvas(cv) : null, side: T.DoubleSide }));
          tela.position.set(q2[0], 9, q2[1]); tela.lookAt(0, 6, 0); grupoE.add(tela);
          var tx = -m.nz * 3, tz = m.nx * 3;
          cx.add(matConcreto, q2[0] - tx, 3.8, q2[1] - tz, 0.4, 7.6, 0.4, 0); cx.add(matConcreto, q2[0] + tx, 3.8, q2[1] + tz, 0.4, 7.6, 0.4, 0);
        }
      }
    });
    cx.montar(grupoE); g.add(grupoE);
    this.alturaEstadio = maiorAltura;
    this.torcida(g, assentos, info, est);
    this.refletores(g, est, maiorAltura);
    if ((est.telao | 0) > 0) this.telao(g, est, maiorAltura);
    if ((est.bandeiras === undefined ? 1 : est.bandeiras | 0) > 0) this.bandeiras(g, est, info);
  };

  Visao3D.prototype.bandeiraoCanto = function (grupo, pts, F, info, est) {
    var T = this.T, Tm = info.times[0] || {}, cores = Tm.cores || {}, c1 = hexOk(cores.primaria, '#1d4ed8'), c2 = hexOk(cores.secundaria, '#ffffff');
    var lin = pts.map(function (pt) { return F(pt, 0.35); }), tot = 0, seg = [];
    for (var i = 0; i < lin.length - 1; i++) { var l = Math.hypot(lin[i + 1][0] - lin[i][0], lin[i + 1][1] - lin[i][1]); seg.push(l); tot += l; }
    if (tot < 2) return;
    var H = Math.min(6, Math.max(3.5, tot * 0.32)), rep = Math.max(1, Math.round(tot / (H * 2))); // a bandeira se repete a cada uns 2 x a altura
    if (!this._texBandeirao) {
      var cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; var x = cv.getContext('2d');
      var faixas = 8; for (var k = 0; k < faixas; k++) { x.fillStyle = k % 2 ? c2 : c1; x.fillRect(k * 1024 / faixas, 0, 1024 / faixas + 1, 512); }
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 0, 1024, 26); x.fillRect(0, 486, 1024, 26);
      var V = raiz.LigaVisual; if (V && V.desenharEscudo) { x.save(); x.translate(512 - 170, 256 - 190); V.desenharEscudo(x, 340, cores, Tm.sigla, (Tm.uniforme || {}).modelo); x.restore(); }
      this._texBandeirao = this.texturaCanvas(cv); this._texBandeirao.wrapS = T.RepeatWrapping;
    }
    var mat = new T.MeshStandardMaterial({ map: this._texBandeirao, roughness: 0.85, side: T.DoubleSide }), acum = 0;
    for (var j = 0; j < seg.length; j++) {
      var a = lin[j], b = lin[j + 1], L = seg[j]; if (L < 0.02) continue;
      var geo = new T.PlaneGeometry(L + 0.05, H), uv = geo.attributes.uv;
      for (var q = 0; q < uv.count; q++) uv.setX(q, (acum + uv.getX(q) * L) / tot * rep);
      uv.needsUpdate = true; acum += L;
      var m = new T.Mesh(geo, mat); m.position.set((a[0] + b[0]) / 2, H / 2, (a[1] + b[1]) / 2);
      m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); m.receiveShadow = true; grupo.add(m);
    }
  };
  // torcida: cada torcedor tem corpo (camisa), cabeça (tom de pele), altura e postura próprios; uns em pé, outros
  // sentados, cadeira vazia aqui e ali; no gol a torcida de quem marcou levanta e ergue os braços; no quase-gol, todo mundo levanta
  Visao3D.prototype.torcida = function (g, assentos, info, est) {
    var T = this.T;
    var ocupacao = clamp(0.6 + ((est.nivel | 0) || 1) * 0.06, 0.5, 0.94);
    var max = Math.min(assentos.length, 7000);
    var total = Math.min(max, Math.round(assentos.length * ocupacao));
    if (!total) { this.povo = null; return; }
    var corpos = new T.InstancedMesh(new T.CapsuleGeometry(0.19, 0.34, 2, 7), new T.MeshStandardMaterial({ roughness: 0.85 }), total);
    var cabecas = new T.InstancedMesh(new T.SphereGeometry(0.13, 8, 6), new T.MeshStandardMaterial({ roughness: 0.7 }), total);
    var bracos = new T.InstancedMesh(new T.BoxGeometry(0.07, 0.42, 0.07), new T.MeshStandardMaterial({ roughness: 0.8 }), total * 2);
    var cA = new T.Color(info.times[0].cores.primaria), cA2 = new T.Color(info.times[0].cores.secundaria),
        cB = new T.Color(info.times[1].cores.primaria), cB2 = new T.Color(info.times[1].cores.secundaria),
        neutro = [new T.Color(0x1f2937), new T.Color(0xf3f4f6), new T.Color(0x7c2d12), new T.Color(0x1e3a8a), new T.Color(0x3f6212), new T.Color(0x9a3412)],
        pele = [new T.Color(0xf1c27d), new T.Color(0xe0ac69), new T.Color(0xc68642), new T.Color(0x8d5524), new T.Color(0x5c3a21), new T.Color(0xffdbac)];
    var r = 987654, passo = assentos.length / total, dummy = new T.Object3D(), base = [], zero = new T.Matrix4().makeScale(0, 0, 0);
    function sorteia() { r = (r * 1103515245 + 12345) & 0x7fffffff; return (r % 10000) / 10000; }
    for (var i = 0; i < total; i++) {
      var s = assentos[Math.min(assentos.length - 1, Math.floor(i * passo + sorteia() * passo * 0.6))];
      var sorte = sorteia();
      // mandante enche a casa; visitante fica num canto (setor sul)
      var visitante = s.lado.k === 'sul' && sorte < 0.78;
      var c = sorteia(), cor;
      if (visitante) cor = c < 0.6 ? cB : c < 0.85 ? cB2 : neutro[(r >> 3) % neutro.length];
      else cor = c < 0.52 ? cA : c < 0.74 ? cA2 : neutro[(r >> 3) % neutro.length];
      var emPe = sorteia() < (s.lado.k === 'sul' || s.lado.k === 'norte' ? 0.55 : 0.2); // atrás do gol fica mais gente em pé
      var esc = 0.85 + sorteia() * 0.3;
      var w = new T.Vector3(s.a + (sorteia() - 0.5) * 0.12, s.h + (emPe ? 0.42 : 0.3) * esc, s.d + (emPe ? 0.05 : 0)); // coordenadas no grupo do lado
      s.lado.grupo.updateMatrixWorld(true);
      w.applyMatrix4(s.lado.grupo.matrix);
      var lat = new T.Vector3(1, 0, 0).applyQuaternion(s.lado.grupo.quaternion); // pra que lado ficam os braços
      dummy.position.copy(w); dummy.rotation.set(0, 0, 0); dummy.scale.set(esc, esc * (emPe ? 1.12 : 0.92), esc); dummy.updateMatrix();
      corpos.setMatrixAt(i, dummy.matrix); corpos.setColorAt(i, cor);
      dummy.position.y = w.y + 0.42 * esc * (emPe ? 1.12 : 0.92); dummy.scale.setScalar(esc); dummy.updateMatrix();
      cabecas.setMatrixAt(i, dummy.matrix); cabecas.setColorAt(i, pele[(r >> 5) % pele.length]);
      bracos.setMatrixAt(i * 2, zero); bracos.setMatrixAt(i * 2 + 1, zero);
      bracos.setColorAt(i * 2, cor); bracos.setColorAt(i * 2 + 1, cor);
      base.push({ x: w.x, y: w.y, z: w.z, fase: sorteia() * 6.28, time: visitante ? 1 : 0, esc: esc, alto: emPe ? 1.12 : 0.92,
                  lx: lat.x, lz: lat.z, anima: sorteia() < 0.85 });
    }
    [corpos, cabecas, bracos].forEach(function (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; g.add(m); });
    this.povo = corpos; this.povoCabeca = cabecas; this.povoBraco = bracos; this.povoBase = base; this.dummy = dummy; this.bracosErguidos = false;
    this.tensao = 0;
  };

  // lance de perigo (trave, defesa difícil): a torcida levanta junto, um "uuuh" no estádio
  Visao3D.prototype.reagir = function () { this.tensao = 1.6; };
  // bola na trave: a trave mais perto da bola treme um instante (a bola já bate nela, vem do simulador)
  Visao3D.prototype.bateuNaTrave = function () {
    this.tensao = 1.6;
    var b = this.bolaPos, C = this.C; if (!b || !this.postes || !this.postes.length) return;
    var alto = b.y > C.alturaGol - 0.45 && Math.abs(b.z) < C.gol / 2, melhor = null, dm = 1e9;
    this.postes.forEach(function (p) {
      if (p.trav !== alto) return;
      var d = Math.abs(b.x - p.base.x) + (alto ? 0 : Math.abs(b.z - p.base.z));
      if (d < dm) { dm = d; melhor = p; }
    });
    if (melhor) { if (this.vibraTrave) this.vibraTrave.p.m.position.copy(this.vibraTrave.p.base); this.vibraTrave = { p: melhor, t: 0 }; }
  };
  // impedimento: a linha do penúltimo defensor (na hora do passe) aparece no gramado por uns segundos
  Visao3D.prototype.linhaImpedimento = function (x) {
    var T = this.T, C = this.C; if (!T || !this.grupo || !isFinite(x)) return;
    if (!this.faixaImp) {
      this.faixaImp = new T.Mesh(new T.PlaneGeometry(0.22, C.h), new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, depthWrite: false }));
      this.faixaImp.rotation.x = -Math.PI / 2; this.faixaImp.renderOrder = 2;
    }
    if (!this.faixaImp.parent) this.grupo.add(this.faixaImp);
    this.faixaImp.position.set(x, 0.035, 0); this.faixaImp.visible = true; this.impAte = this.tempo + 4.5;
  };
  // falta: quem sofreu cai e levanta, quem fez reclama com o juiz (antes do cartão, quando tem cartão)
  Visao3D.prototype.falta = function (ev) {
    if (!this.info || !ev || !this.jog.length) return;
    var n = this.info.n, vt = ev.time === 0 ? 1 : 0, T = this.info.times[vt], s = -1;
    if (T) T.escalacao.forEach(function (j, k) { if (s < 0 && j.nome === ev.outro) s = k; });
    var vit = s >= 0 ? this.jog[vt * n + s] : null, aut = ev.idx >= 0 ? this.jog[ev.idx] : null;
    var gfF = this.temGF(), semF = (ev.k || 0) + '|f';
    if (vit && (vit.atleta || vit.animado) && !vit.goleiro && !(gfF && this.gfLance(vit, 'falta', { vel: vit.vel, comBola: true, semente: semF }, { peso: 1, sai: 0.25, depois: 'movement_special/idle/special/000_stand_up_from_front' }))) this.tocarUmaVez(vit, 'derrubado', 'levantar', 0);
    if (aut && aut !== vit && (aut.atleta || aut.animado) && !aut.goleiro) {
      // carrinho e trombada aparecem em quem fez a falta; puxão e empurrão: ele estica o braço e depois reclama
      if (ev.jeito === 'carrinho') { if (!(gfF && this.gfLance(aut, 'carrinho', { vel: Math.max(3, aut.vel), semente: semF }, { peso: 1, depois: 'levantar' }))) this.tocarUmaVez(aut, 'carrinho', 'levantar', 0); }
      else if (ev.jeito === 'trombada' || ev.jeito === 'empurrao' || ev.jeito === 'puxao') { this.tocarUmaVez(aut, 'trombada', null, 0.3); var self = this; setTimeout(function () { self.tocarUmaVez(aut, 'reclamar'); }, 700); }
      else this.tocarUmaVez(aut, 'reclamar');
    }
    this.faltaVista = this.tempo;
  };
  // vantagem: quem sofreu a falta tropeça e segue com a bola (não cai), quem fez reclama
  Visao3D.prototype.vantagem = function (ev) {
    if (!this.info || !ev || !this.jog.length) return;
    var n = this.info.n, vt = ev.time, T = this.info.times[vt], s = -1;
    if (T) T.escalacao.forEach(function (j, k) { if (s < 0 && j.nome === ev.outro) s = k; });
    var vit = s >= 0 ? this.jog[vt * n + s] : null;
    if (vit && (vit.atleta || vit.animado) && !vit.goleiro && !vit.especial) this.tocarUmaVez(vit, 'trombada', null, 0.3);
  };
  // chute pra fora: a bola do chute segue o voo até a torcida, e o gandula já joga outra (a do simulador)
  Visao3D.prototype.bolaPraFora = function () {
    var T = this.T, v = this.velBolaAnt, b = this.bolaPosAnt; if (!T || !v || !b || !this.bola || !this.grupo) return;
    var vel = Math.sqrt(v[0] * v[0] + v[2] * v[2]); if (vel < 6) return;
    if (!this.bolaFora) { this.bolaFora = new T.Mesh(this.bola.geometry, this.bola.material); this.bolaFora.castShadow = true; }
    if (!this.bolaFora.parent) this.grupo.add(this.bolaFora);
    this.bolaFora.visible = true; this.bolaFora.position.set(b[0], b[1] + this.raioBola, b[2]);
    this.voo = { vx: v[0], vy: Math.max(v[1], 2.5), vz: v[2], t: 0, quicou: false };
    this.semBolaAte = this.tempo + 3.2; // a bola do jogo some até o gandula jogar a outra
  };

  Visao3D.prototype.refletores = function (g, est, alturaEstadio) {
    var T = this.T, C = this.C, MW = C.w / 2, MH = C.h / 2, nivel = clamp(est.iluminacao === undefined ? 1 : est.iluminacao | 0, 0, 3);
    if (!nivel) return;
    var altura = alturaEstadio + 10 + nivel * 4;
    var gc = document.createElement('canvas'); gc.width = gc.height = 128; var x = gc.getContext('2d');
    var gr = x.createRadialGradient(64, 64, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(220,235,255,0.55)'); gr.addColorStop(1, 'rgba(160,190,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    var texBrilho = this.texturaCanvas(gc);
    var matTorre = new T.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.6, roughness: 0.4 });
    var matLampada = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8fbff, emissiveIntensity: this.noite ? 3 : 0.6 });
    this.brilhos = [];
    var self = this;
    // as torres ficam por fora das arquibancadas, no canto (a planta diz onde); sem planta, no lugar de sempre
    var pos = this.planta ? Object.keys(this.planta.torres).map(function (k) { return self.planta.torres[k]; })
      : [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(function (q) { return { x: q[0] * (MW + 14), z: q[1] * (MH + 16) }; });
    pos.forEach(function (tp) {
      var px = tp.x, pz = tp.z;
      var torre = new T.Mesh(new T.CylinderGeometry(0.35, 0.6, altura, 8), matTorre); torre.position.set(px, altura / 2, pz); g.add(torre);
      var painel = new T.Group(); painel.position.set(px, altura, pz); painel.lookAt(0, 0, 0);
      for (var a = 0; a < 3 + nivel; a++) for (var b = 0; b < 3; b++) {
        var lamp = new T.Mesh(new T.BoxGeometry(0.9, 0.9, 0.3), matLampada); lamp.position.set((a - (2 + nivel) / 2) * 1.05, (b - 1) * 1.05, 0); painel.add(lamp);
      }
      g.add(painel);
      if (self.noite) {
        var sp = new T.Sprite(new T.SpriteMaterial({ map: texBrilho, color: 0xdfe9ff, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
        sp.position.set(px, altura, pz); sp.scale.setScalar(10 + nivel * 3); g.add(sp); self.brilhos.push(sp);
      }
    });
  };

  // telões: onde o dono escolheu (lados e cantos), presos em cima do muro de trás olhando pro campo, então não tampam
  // cadeira nenhuma. O tamanho se ajeita à largura daquele pedaço. Todos mostram a mesma imagem (o placar).
  Visao3D.prototype.telao = function (g, est, alturaEstadio) {
    var T = this.T, C = this.C, MW = C.w / 2, EP = raiz.LigaEstadio, P = this.planta;
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; this.cvTelao = cv;
    this.texTelao = this.texturaCanvas(cv);
    var tam = (est.telao | 0) >= 2 ? 1.5 : 1;
    var matTela = new T.MeshStandardMaterial({ map: this.texTelao, emissiveMap: this.texTelao, emissive: 0xffffff, emissiveIntensity: 1 });
    var matMoldura = new T.MeshStandardMaterial({ color: 0x111827 }), matPe = new T.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.5, roughness: 0.5 });
    var lugares = P && EP && EP.teloesDe ? EP.teloesDe(est).map(function (k) { return P.lugares[k]; }).filter(Boolean)
      : [{ x: MW + (this.fundoGol || 2) + 9, z: 0, nx: 1, nz: 0, topo: alturaEstadio, comp: 40, temArquibancada: true }];
    lugares.forEach(function (L) {
      var larg = L.canto ? 11 * tam : Math.max(6, Math.min(16 * tam, L.comp * 0.8)), alt = larg / 2;
      var px = L.x + L.nx * (L.temArquibancada ? 0.9 : 7), pz = L.z + L.nz * (L.temArquibancada ? 0.9 : 7);
      var base = Math.max(L.temArquibancada ? L.topo + 1.6 : 0, 5), yc = base + alt / 2 + 0.4;
      var gT = new T.Group(); gT.position.set(px, yc, pz); gT.lookAt(0, yc, 0);
      var tela = new T.Mesh(new T.PlaneGeometry(larg, alt), matTela); gT.add(tela);
      var mold = new T.Mesh(new T.BoxGeometry(larg + 0.6, alt + 0.6, 0.4), matMoldura); mold.position.z = -0.25; gT.add(mold);
      [-1, 1].forEach(function (s) { var pe = new T.Mesh(new T.BoxGeometry(0.35, yc, 0.35), matPe); pe.position.set(s * larg * 0.32, -yc / 2, -0.4); gT.add(pe); });
      g.add(gT);
    });
    this.placarTelao = '';
  };
  Visao3D.prototype.atualizarTelao = function (texto, sub) {
    if (!this.cvTelao || this.placarTelao === texto + sub) return;
    this.placarTelao = texto + sub;
    var x = this.cvTelao.getContext('2d');
    x.fillStyle = '#020617'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#a78bfa'; x.font = 'bold 30px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('LIGA HUBLAB RP', 256, 44);
    if (raiz.LigaSimbolo) { raiz.LigaSimbolo.hl(x, 12, 10, 64, 46, this.hc); raiz.LigaSimbolo.hl(x, 436, 10, 64, 46, this.hc); }
    x.fillStyle = '#ffffff'; x.font = 'bold 86px system-ui, sans-serif'; x.fillText(texto, 256, 150);
    x.fillStyle = '#facc15'; x.font = 'bold 34px system-ui, sans-serif'; x.fillText(sub, 256, 214);
    this.texTelao.needsUpdate = true;
  };

  Visao3D.prototype.bandeiras = function (g, est, info) {
    var T = this.T, C = this.C, MH = C.h / 2;
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; var x = cv.getContext('2d');
    var c1 = info.times[0].cores.primaria, c2 = info.times[0].cores.secundaria;
    x.fillStyle = c1; x.fillRect(0, 0, 512, 256); x.fillStyle = c2;
    for (var i = 0; i < 512; i += 64) x.fillRect(i, 0, 32, 256);
    x.fillStyle = c1; x.fillRect(96, 70, 320, 116);
    x.fillStyle = c2; x.font = 'bold 84px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(info.times[0].sigla, 256, 130);
    var mat = new T.MeshStandardMaterial({ map: this.texturaCanvas(cv), side: T.DoubleSide, roughness: 0.9 });
    this.panos = [];
    var qtd = clamp(est.bandeiras | 0, 1, 3), PL = this.planta && this.planta.porK.leste, frente = MH + 6.5;
    if (PL) frente = PL.pts[Math.floor(PL.pts.length / 2)].z; // beira da arquibancada leste, onde ela estiver
    for (var k = 0; k < qtd; k++) {
      var geo = new T.PlaneGeometry(10, 5, 16, 4);
      var pano = new T.Mesh(geo, mat);
      pano.position.set((k - (qtd - 1) / 2) * 18, 4.5, frente + 4.5); pano.rotation.x = -0.75; g.add(pano);
      this.panos.push({ m: pano, base: geo.attributes.position.array.slice() });
    }
  };

  // ===================== jogadores de corpo inteiro =====================
  var UNI = (typeof window !== 'undefined' && window.LigaUniformes) || null;
  var MODELOS = UNI ? UNI.PADROES : ['lisa', 'listras', 'faixa', 'metade', 'gola', 'aros'];
  function camisaCanvas(j, time, goleiro) {
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; var x = cv.getContext('2d');
    var u = time.uniforme || {}, c1 = goleiro ? hexOk(u.goleiro, '#f97316') : time.cores.primaria, c2 = goleiro ? '#111827' : time.cores.secundaria;
    var modelo = goleiro ? 'lisa' : (MODELOS.indexOf(u.modelo) >= 0 ? u.modelo : 'lisa');
    x.fillStyle = c1; x.fillRect(0, 0, 256, 256); x.fillStyle = c2;
    if (UNI && ['lisa', 'listras', 'faixa', 'metade', 'gola', 'aros'].indexOf(modelo) < 0) { UNI.pintar2D(x, 0, 0, 256, 256, modelo, c1, c2); x.fillStyle = c2; }
    if (modelo === 'listras') for (var i = 8; i < 256; i += 32) x.fillRect(i, 0, 14, 256);
    if (modelo === 'aros') for (var k = 30; k < 256; k += 50) x.fillRect(0, k, 256, 20);
    if (modelo === 'metade') x.fillRect(128, 0, 128, 256);
    if (modelo === 'faixa') { x.save(); x.translate(40, 128); x.rotate(-0.6); x.fillRect(-60, -18, 160, 36); x.restore(); x.save(); x.translate(216, 128); x.rotate(0.6); x.fillRect(-100, -18, 160, 36); x.restore(); }
    x.fillRect(0, 0, 256, modelo === 'gola' ? 22 : 10); // gola
    // número e nome nas costas (u = 0,5 é as costas)
    var num = String(j.numero || ''), corNum = modelo === 'listras' || modelo === 'metade' ? '#ffffff' : c2;
    x.fillStyle = corNum; x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 5;
    x.font = 'bold 96px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeText(num, 128, 150); x.fillText(num, 128, 150);
    x.font = 'bold 26px system-ui, sans-serif'; var nome = String(j.nome || '').split(' ')[0].toUpperCase().slice(0, 10);
    x.strokeText(nome, 128, 70); x.fillText(nome, 128, 70);
    // escudo e número pequeno na frente (perto de u = 0 e u = 1)
    x.font = 'bold 30px system-ui, sans-serif';
    x.strokeText(num, 232, 96); x.fillText(num, 232, 96);
    x.beginPath(); x.arc(26, 70, 13, 0, Math.PI * 2); x.fillStyle = c2; x.fill(); x.strokeStyle = c1; x.lineWidth = 3; x.stroke();
    return cv;
  }
  function rostoCanvas3D(j, cores, img, V, foraDeJogo) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 256; var x = cv.getContext('2d');
    if (img) { // foto gerada por IA (ou enviada): recortada no oval do rosto, borda suave
      x.save(); x.beginPath(); x.ellipse(128, 124, 92, 116, 0, 0, Math.PI * 2); x.clip();
      var r = Math.max(184 / img.width, 232 / img.height), sw = 184 / r, sh = 232 / r;
      x.drawImage(img, (img.width - sw) / 2, Math.max(0, (img.height - sh) * 0.18), sw, sh, 36, 8, 184, 232);
      x.restore();
      return cv;
    }
    var tmp = document.createElement('canvas'); tmp.width = tmp.height = 256;
    V.desenharRosto(tmp.getContext('2d'), 256, j.visual, cores.primaria, cores.secundaria, { soRosto: true, emJogo: !foraDeJogo });
    x.drawImage(tmp, 48, 30, 160, 160, 0, 0, 256, 256); // corta só a cabeça
    return cv;
  }

  Visao3D.prototype.jogadores = function (g, info) {
    var T = this.T, V = raiz.LigaVisual, hc = this.hc;
    var geo = this.geo = {
      tronco: new T.CylinderGeometry(0.2, 0.16, 0.56, 16, 1),
      ombro: new T.SphereGeometry(0.075, 10, 8),
      manga: new T.CylinderGeometry(0.068, 0.062, 0.16, 10),
      braco: new T.CylinderGeometry(0.048, 0.042, 0.3, 8),
      antebraco: new T.CylinderGeometry(0.042, 0.036, 0.27, 8),
      mao: new T.SphereGeometry(0.048, 8, 6),
      luva: new T.BoxGeometry(0.1, 0.12, 0.06),
      calcao: new T.CylinderGeometry(0.105, 0.095, 0.2, 10),
      cintura: new T.CylinderGeometry(0.165, 0.17, 0.12, 14),
      coxa: new T.CylinderGeometry(0.072, 0.06, 0.42, 8),
      canela: new T.CylinderGeometry(0.058, 0.042, 0.42, 8),
      meiao: new T.CylinderGeometry(0.062, 0.047, 0.42, 8),
      meiaoBaixo: new T.CylinderGeometry(0.05, 0.047, 0.14, 8),
      chuteira: new T.BoxGeometry(0.1, 0.075, 0.25),
      canoAlto: new T.CylinderGeometry(0.052, 0.05, 0.08, 8),
      pescoco: new T.CylinderGeometry(0.05, 0.055, 0.1, 8),
      cabeca: new T.SphereGeometry(0.115, 18, 14),
      rosto: new T.SphereGeometry(0.1185, 20, 14, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.16, Math.PI * 0.62),
      capCurto: new T.SphereGeometry(0.123, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      capRaspado: new T.SphereGeometry(0.117, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.38),
      black: new T.SphereGeometry(0.17, 14, 10),
      cacho: new T.SphereGeometry(0.045, 6, 5),
      dread: new T.CylinderGeometry(0.016, 0.014, 0.22, 5),
      moicano: new T.BoxGeometry(0.04, 0.07, 0.24),
      longo: new T.BoxGeometry(0.22, 0.26, 0.06),
      coque: new T.SphereGeometry(0.05, 8, 6),
      faixa: new T.CylinderGeometry(0.121, 0.121, 0.03, 16, 1, true),
      espeto: new T.ConeGeometry(0.026, 0.075, 5),
      franja: new T.BoxGeometry(0.17, 0.04, 0.035),
      rabo: new T.CylinderGeometry(0.03, 0.016, 0.2, 7),
      topo: new T.SphereGeometry(0.105, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      // acessórios
      brincoPonto: new T.SphereGeometry(0.008, 6, 5),
      argola: new T.TorusGeometry(0.014, 0.003, 6, 14),
      cruzV: new T.BoxGeometry(0.005, 0.03, 0.005), cruzH: new T.BoxGeometry(0.018, 0.005, 0.005),
      pena: new T.SphereGeometry(0.012, 6, 5),
      corrente: new T.TorusGeometry(0.075, 0.004, 6, 28), correnteGrossa: new T.TorusGeometry(0.078, 0.009, 8, 28),
      conta: new T.SphereGeometry(0.009, 6, 5), medalha: new T.CylinderGeometry(0.018, 0.018, 0.004, 14),
      munhequeira: new T.CylinderGeometry(0.046, 0.046, 0.05, 10, 1, true), bracadeira: new T.CylinderGeometry(0.058, 0.058, 0.05, 10, 1, true),
      relogio: new T.BoxGeometry(0.03, 0.012, 0.03),
      tiara: new T.TorusGeometry(0.118, 0.006, 6, 24, Math.PI),
      bone: new T.SphereGeometry(0.126, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), aba: new T.CylinderGeometry(0.1, 0.1, 0.008, 16, 1, false, -Math.PI / 2, Math.PI),
      touca: new T.SphereGeometry(0.128, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), pompom: new T.SphereGeometry(0.03, 8, 6),
      fone: new T.TorusGeometry(0.135, 0.008, 6, 20, Math.PI), concha: new T.CylinderGeometry(0.035, 0.035, 0.025, 12),
      lente: new T.BoxGeometry(0.055, 0.03, 0.006), ponte: new T.BoxGeometry(0.03, 0.006, 0.006),
      fita: new T.BoxGeometry(0.04, 0.012, 0.004),
      marcador: new T.RingGeometry(0.42, 0.55, 28)
    };
    this.jog = [];
    for (var i = 0; i < info.n * 2; i++) {
      var t = i < info.n ? 0 : 1, s = i % info.n, Tm = info.times[t], j = Tm.escalacao[s];
      var B = this.montarBoneco(g, Tm, t, j, s === 0, V, hc); B.idJog = j.id;
      this.jog.push(B);
    }
  };
  // substituição: quem entrou ganha o corpo dele (cabelo, número, chuteira), no lugar de onde o outro saiu
  Visao3D.prototype.trocarBoneco = function (i) {
    var info = this.info, t = i < info.n ? 0 : 1, s = i % info.n, Tm = info.times[t], j = Tm.escalacao[s], velho = this.jog[i];
    var novo = this.montarBoneco(this.grupo, Tm, t, j, s === 0, raiz.LigaVisual, this.hc);
    novo.idJog = j.id; novo.dir = velho.dir; novo.g.position.copy(velho.g.position);
    this.grupo.remove(velho.g);
    if (velho.mixer) { velho.mixer.stopAllAction(); velho.mixer.uncacheRoot(velho.modelo); }
    velho.g.traverse(function (o) {
      var ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      ms.forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); });
    });
    this.jog[i] = novo;
  };

  Visao3D.prototype.montarBoneco = function (g, Tm, t, j, goleiro, V, hc) {
    var BG = bonecoGLB();
    if (BG && BG.tipo === 'atleta' && this.montarAtleta) { try { return this.montarAtleta(g, Tm, t, j, goleiro, V, hc, BG); } catch (e) { if (raiz.console) console.warn('atleta 3D falhou, usando o simples', e); } }
    else if (BG) { try { return this.montarBonecoModelo(g, Tm, t, j, goleiro, V, hc, BG); } catch (e) { if (raiz.console) console.warn('boneco animado falhou, usando o simples', e); } }
    var T = this.T, G = this.geo;
    // o mesmo avatar da tela de montar (normalizado igual à vitrine): o que falta vem do mesmo sorteio, não muda no jogo
    var v = j.visual ? (V && V.normalizarVisual ? V.normalizarVisual(j.visual, j.id || j.nome, j.pos) : j.visual) : (V ? V.gerarVisual(j.nome, j.pos) : {});
    var cor = V ? V.cores(v) : { pele: '#c18a5e', cabelo: '#141110', chuteira: '#121212' };
    var u = Tm.uniforme || {};
    var corCamisa = hc ? (t === 0 ? '#ffd60a' : '#00e5ff') : (goleiro ? hexOk(u.goleiro, '#f97316') : Tm.cores.primaria);
    var corCalcao = hc ? '#ffffff' : (goleiro ? '#111827' : hexOk(u.calcao, Tm.cores.secundaria));
    var corMeiao = hc ? corCamisa : (goleiro ? hexOk(u.goleiro, '#f97316') : hexOk(u.meiao, Tm.cores.primaria));
    var M = function (c, r) { return new T.MeshStandardMaterial({ color: c, roughness: r === undefined ? 0.7 : r }); };
    var mPele = M(cor.pele, 0.55), mCamisa = hc ? M(corCamisa) : new T.MeshStandardMaterial({ map: this.texturaCanvas(camisaCanvas(j, Tm, goleiro)), roughness: 0.62 });
    var mManga = M(corCamisa, 0.62), mCalcao = M(corCalcao, 0.6), mMeiao = M(corMeiao, 0.8), mChuteira = M(cor.chuteira, 0.3), mCabelo = M(cor.cabelo, 0.85);
    var mLuva = M(goleiro || v.luva === 'sim' ? '#f1f5f9' : cor.pele, 0.5);
    var largura = v.porte === 'forte' ? 1.12 : v.porte === 'magro' ? 0.9 : 1;
    var escala = clamp((v.altura || 178) / 180, 0.85, 1.15);
    var raizB = new T.Group(); raizB.scale.set(escala * (0.94 + largura * 0.06), escala, escala * (0.94 + largura * 0.06));
    var corpo = new T.Group(); raizB.add(corpo);
    function add(pai, geo, mat, x, y, z, sx, sy, sz) {
      var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      if (sx) m.scale.set(sx, sy || sx, sz || sx); m.castShadow = true; pai.add(m); return m;
    }
    // tronco e quadril
    var tronco = add(corpo, G.tronco, mCamisa, 0, 1.27, 0, largura, 1, largura * 0.72);
    add(corpo, G.cintura, mCalcao, 0, 0.98, 0, largura, 1, largura * 0.75);
    add(corpo, G.pescoco, mPele, 0, 1.59, 0);
    // cabeça
    var cabeca = new T.Group(); cabeca.position.set(0, 1.72, 0.01); corpo.add(cabeca);
    var fr = [[1, 1], [1.06, 0.97], [0.93, 1.04], [1.08, 0.98], [0.95, 1.1], [1.05, 1.02]][v.formato | 0] || [1, 1];
    cabeca.scale.set(fr[0], fr[1], fr[0]);
    add(cabeca, G.cabeca, mPele, 0, 0, 0, 1, 1.08, 1);
    var mRosto = new T.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.6 });
    var rosto = add(cabeca, G.rosto, mRosto, 0, 0, 0, 1, 1.08, 1); rosto.castShadow = false;
    this.cabelo(cabeca, v, mCabelo, G, add, Tm);
    // braços
    var bracos = [], self3 = this;
    [-1, 1].forEach(function (lado) {
      var ombro = new T.Group(); ombro.position.set(lado * 0.235 * largura, 1.5, 0); corpo.add(ombro);
      add(ombro, G.ombro, mManga, 0, 0, 0, largura);
      var longa = v.manga === 'longa' || goleiro;
      add(ombro, G.manga, mManga, 0, -0.08, 0);
      add(ombro, G.braco, longa ? mManga : mPele, 0, -0.16, 0, largura);
      var cotovelo = new T.Group(); cotovelo.position.set(0, -0.31, 0); ombro.add(cotovelo);
      add(cotovelo, G.antebraco, longa ? mManga : mPele, 0, -0.135, 0, largura);
      if (goleiro || v.luva === 'sim') add(cotovelo, G.luva, mLuva, 0, -0.3, 0); else add(cotovelo, G.mao, mPele, 0, -0.3, 0);
      self3.acessoriosBraco(lado, cotovelo, ombro, v, Tm, function (pai, m, t, frente, fino) {
        m.position.set(0, pai === cotovelo ? -0.27 * t : -0.3 * t, frente || 0); if (fino) m.scale.set(1, fino, 1); m.castShadow = true; pai.add(m); });
      bracos.push({ ombro: ombro, cotovelo: cotovelo, lado: lado });
    });
    // pernas
    var pernas = [];
    [-1, 1].forEach(function (lado) {
      var quadril = new T.Group(); quadril.position.set(lado * 0.095 * largura, 0.95, 0); corpo.add(quadril);
      add(quadril, G.calcao, mCalcao, 0, -0.08, 0, largura);
      add(quadril, G.coxa, mPele, 0, -0.22, 0, largura);
      var joelho = new T.Group(); joelho.position.set(0, -0.44, 0); quadril.add(joelho);
      if (v.meiao === 'baixo') { add(joelho, G.canela, mPele, 0, -0.21, 0); add(joelho, G.meiaoBaixo, mMeiao, 0, -0.36, 0); }
      else add(joelho, G.meiao, mMeiao, 0, -0.21, 0);
      add(joelho, G.chuteira, mChuteira, 0, -0.45, 0.045);
      if (v.cano === 'alto') add(joelho, G.canoAlto, mChuteira, 0, -0.39, 0);
      pernas.push({ quadril: quadril, joelho: joelho, lado: lado });
    });
    // marcador no chão (círculo mandante, quadrado visitante) e cartão com foto em cima
    var mc = document.createElement('canvas'); mc.width = mc.height = 64; var m = mc.getContext('2d');
    m.strokeStyle = hc ? corCamisa : Tm.cores.primaria; m.lineWidth = 7;
    if (t === 0) { m.beginPath(); m.arc(32, 32, 26, 0, Math.PI * 2); m.stroke(); } else m.strokeRect(7, 7, 50, 50);
    var marcador = new T.Mesh(new T.PlaneGeometry(1.4, 1.4), new T.MeshBasicMaterial({ map: this.texturaCanvas(mc), transparent: true, depthWrite: false, opacity: 0.85 }));
    marcador.rotation.x = -Math.PI / 2; marcador.position.y = 0.03;
    var cartao = new T.Sprite(new T.SpriteMaterial({ map: null, depthTest: false })); cartao.scale.set(0.8, 1.1, 1); cartao.position.y = 2.75; cartao.renderOrder = 5;
    var pos = new T.Group(); pos.add(raizB); pos.add(marcador); pos.add(cartao); g.add(pos);
    return { g: pos, raiz: raizB, corpo: corpo, tronco: tronco, cabeca: cabeca, bracos: bracos, pernas: pernas, rosto: rosto, mRosto: mRosto,
             marcador: marcador, cartao: cartao, fase: Math.random() * 6, chave: '', chaveRosto: '', goleiro: goleiro, visual: v, escala: escala,
             dir: t === 0 ? Math.PI / 2 : -Math.PI / 2, vel: 0 };
  };

  // ===================== bonecos animados (modelo Quaternius "Animated Men", CC0) =====================
  // O corpo vem de modelos/boneco-quaternius.js (GLB embutido, abre até com dois cliques no index.html).
  // Esqueleto de verdade com animação parado, andando e correndo misturadas pela velocidade; chute, cabeceio,
  // mergulho do goleiro e comemoração por cima. Sem o modelo (ou com ?bonecos=simples) volta o boneco antigo.
  function bonecoGLB() {
    var B = raiz.LIGA_BONECO;
    if (!B || !B.cena || !B.clipes || !B.clonar) return null;
    try { if (/[?&]bonecos=simples/.test(raiz.location.search)) return null; } catch (e) { /* segue */ }
    return B;
  }
  // pinta o uniforme por região do corpo, na pose de origem (em metros: y = altura, x = lado)
  var PINTURA = {
    camisa: function (u) {
      if (UNI && UNI.existe(u.modelo)) return UNI.glsl(u.modelo);
      switch (u.modelo) {
        case 'listras': return 'if (fract((p.x + 2.0) * 9.0) < 0.42) c = uC2;';
        case 'aros': return 'if (fract(p.y * 7.0) < 0.38) c = uC2;';
        case 'metade': return 'if (p.x > 0.0) c = uC2;';
        case 'faixa': return 'if (abs(p.x + (p.y - 1.22) * 0.9) < 0.055) c = uC2;';
        case 'gola': return 'if (p.y > 1.45) c = uC2;';
        default: return 'if (p.y > 1.49) c = uC2;';
      }
    },
    pele: function (u) {
      var s = 'if (p.y < ' + (u.meiaoBaixo ? '0.16' : '0.42') + ' && abs(p.x) < 0.25) c = uMeiao;';
      if (u.mangaLonga) s += ' if (abs(p.x) > 0.30 && abs(p.x) < 0.78 && p.y > 1.2) c = uManga;';
      if (u.luva) s += ' if (abs(p.x) >= 0.78 && p.y > 1.2) c = uLuva;';
      return s;
    },
    olhos: function () { return 'if (p.y < 0.4) c = uChut;'; } // no modelo, a chuteira vem junto com os olhos
  };
  function materialPintado(T, tipo, corBase, u, rugosidade) {
    var m = new T.MeshStandardMaterial({ color: corBase, roughness: rugosidade === undefined ? 0.65 : rugosidade });
    var uni = { uC2: { value: new T.Color(u.c2 || '#ffffff') }, uMeiao: { value: new T.Color(u.meiao || '#ffffff') },
                uChut: { value: new T.Color(u.chuteira || '#111111') }, uLuva: { value: new T.Color(u.luvaCor || '#f1f5f9') },
                uManga: { value: new T.Color(u.manga || '#ffffff') } };
    var corpo = PINTURA[tipo](u);
    m.onBeforeCompile = function (sh) {
      for (var k in uni) sh.uniforms[k] = uni[k];
      sh.vertexShader = 'varying vec3 vBind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvBind = position;');
      sh.fragmentShader = 'varying vec3 vBind;\nuniform vec3 uC2; uniform vec3 uMeiao; uniform vec3 uChut; uniform vec3 uLuva; uniform vec3 uManga;\n' +
        'vec3 pintar(vec3 c) { vec3 p = vBind; ' + corpo + ' return c; }\n' +
        sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( pintar( diffuse ), opacity );');
    };
    m.customProgramCacheKey = function () { return 'liga-' + tipo + '|' + corpo; };
    m.userData.pintura = corpo;
    return m;
  }
  function hashTxt(s) { var h = 7; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

  Visao3D.prototype.montarBonecoModelo = function (g, Tm, t, j, goleiro, V, hc, B) {
    var T = this.T, G = this.geo;
    // o mesmo avatar da tela de montar (normalizado igual à vitrine): o que falta vem do mesmo sorteio, não muda no jogo
    var v = j.visual ? (V && V.normalizarVisual ? V.normalizarVisual(j.visual, j.id || j.nome, j.pos) : j.visual) : (V ? V.gerarVisual(j.nome, j.pos) : {});
    var cor = V ? V.cores(v) : { pele: '#c18a5e', cabelo: '#141110', chuteira: '#121212' };
    var u = Tm.uniforme || {};
    var corCamisa = hc ? (t === 0 ? '#ffd60a' : '#00e5ff') : (goleiro ? hexOk(u.goleiro, '#f97316') : Tm.cores.primaria);
    var corDet = hc ? corCamisa : (goleiro ? '#111827' : Tm.cores.secundaria);
    var corCalcao = hc ? '#ffffff' : (goleiro ? '#111827' : hexOk(u.calcao, Tm.cores.secundaria));
    var corMeiao = hc ? corCamisa : (goleiro ? hexOk(u.goleiro, '#f97316') : hexOk(u.meiao, Tm.cores.primaria));
    var modeloCamisa = goleiro || hc ? 'lisa' : (MODELOS.indexOf(u.modelo) >= 0 ? u.modelo : 'lisa');
    var p = { modelo: modeloCamisa, c2: corDet, meiao: corMeiao, chuteira: cor.chuteira, manga: corCamisa,
              mangaLonga: goleiro || v.manga === 'longa', luva: goleiro || v.luva === 'sim', luvaCor: '#f1f5f9', meiaoBaixo: v.meiao === 'baixo' };
    var mats = {
      Skin: materialPintado(T, 'pele', cor.pele, p, 0.55), Eyes: materialPintado(T, 'olhos', '#141414', p, 0.3),
      Shirt: materialPintado(T, 'camisa', corCamisa, p, 0.62), Pants: new T.MeshStandardMaterial({ color: corCalcao, roughness: 0.6 }),
      Socks: new T.MeshStandardMaterial({ color: corMeiao, roughness: 0.8 }), Hair: new T.MeshStandardMaterial({ color: cor.cabelo, roughness: 0.85 })
    };
    var cabeloDoModelo = v.cabelo === 'curto' || !v.cabelo;
    if (!cabeloDoModelo) mats.Hair.visible = false;
    var modelo = B.clonar(B.cena), cabecaOsso = null, ossos = {};
    modelo.updateMatrixWorld(true);
    modelo.traverse(function (o) {
      if (o.isMesh) {
        var nome = o.material && o.material.name;
        o.material = mats[nome] || o.material; o.castShadow = true; o.frustumCulled = false; o.userData.compartilhada = true;
      }
      if (o.isBone) { if (o.name === 'Head') cabecaOsso = o; ossos[o.name] = o; }
    });
    var largura = v.porte === 'forte' ? 1.1 : v.porte === 'magro' ? 0.93 : 1;
    var escala = clamp((v.altura || 178) / 181, 0.85, 1.15);
    var raizB = new T.Group(); raizB.scale.set(escala * largura, escala, escala * largura);
    var corpo = new T.Group(); raizB.add(corpo); corpo.add(modelo);
    // cabeça: rosto (foto/IA) e os cabelos da liga presos no osso da cabeça
    var mRosto = new T.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.6 }), rosto = null, mCabelo = mats.Hair;
    if (cabecaOsso) {
      var cab = new T.Group(); cab.position.set(0, 1.635, -0.005); cabecaOsso.attach(cab);
      var dentro = new T.Group(); dentro.scale.setScalar(1.06); cab.add(dentro);
      var add = function (pai, geo, mat, x, y, z, sx, sy, sz) {
        var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
        if (sx) m.scale.set(sx, sy || sx, sz || sx); m.castShadow = true; pai.add(m); return m;
      };
      rosto = add(dentro, G.rosto, mRosto, 0, 0, 0.004, 1.02, 1.1, 1.02); rosto.castShadow = false; rosto.visible = false;
      if (!cabeloDoModelo) this.cabelo(dentro, v, new T.MeshStandardMaterial({ color: cor.cabelo, roughness: 0.85 }), G, add, Tm);
      else { if (v.faixa === 'testeira') add(dentro, G.faixa, new T.MeshStandardMaterial({ color: Tm.cores.secundaria }), 0, 0.045, 0); this.acessoriosCabeca(dentro, v, G, add, Tm); }
    }
    // pulso e braço: presos nos ossos, no ponto certo entre um osso e o próximo
    var selfA = this, vA = new T.Vector3(), vB = new T.Vector3();
    [['L', -1], ['R', 1]].forEach(function (par) {
      var ante = ossos['LowerArm' + par[0]], mao = ossos['Palm' + par[0]], br = ossos['UpperArm' + par[0]];
      if (!ante || !mao || !br) return;
      selfA.acessoriosBraco(par[1], ante, br, v, Tm, function (osso, m, t) {
        var fim = osso === ante ? mao : ante;
        raizB.updateMatrixWorld(true); osso.getWorldPosition(vA); fim.getWorldPosition(vB); modelo.worldToLocal(vA); modelo.worldToLocal(vB);
        m.position.copy(vA).lerp(vB, t); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vB.clone().sub(vA).normalize());
        m.castShadow = true; modelo.add(m); m.updateMatrixWorld(true); osso.attach(m);
      });
    });
    // animações
    var mixer = new T.AnimationMixer(modelo), fase = Math.random();
    function acao(nome, umaVez) {
      var c = T.AnimationClip.findByName(B.clipes, nome); if (!c) return null;
      var a = mixer.clipAction(c);
      if (umaVez) { a.setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; a.enabled = true; a.setEffectiveWeight(0); }
      else { a.play(); a.time = fase * c.duration; a.setEffectiveWeight(0); }
      return a;
    }
    var A = { parado: acao('Man_Idle'), anda: acao('Man_Walk'), corre: acao('Man_Run'),
              pulo: acao('Man_Jump', true), cabeceio: acao('Man_RunningJump', true), palmas: acao('Man_Clapping') };
    if (A.parado) A.parado.setEffectiveWeight(1);
    // marcador no chão e cartão com foto em cima (iguais ao boneco antigo)
    var mc = document.createElement('canvas'); mc.width = mc.height = 64; var m2 = mc.getContext('2d');
    m2.strokeStyle = hc ? corCamisa : Tm.cores.primaria; m2.lineWidth = 7;
    if (t === 0) { m2.beginPath(); m2.arc(32, 32, 26, 0, Math.PI * 2); m2.stroke(); } else m2.strokeRect(7, 7, 50, 50);
    var marcador = new T.Mesh(new T.PlaneGeometry(1.4, 1.4), new T.MeshBasicMaterial({ map: this.texturaCanvas(mc), transparent: true, depthWrite: false, opacity: 0.85 }));
    marcador.rotation.x = -Math.PI / 2; marcador.position.y = 0.03;
    var cartao = new T.Sprite(new T.SpriteMaterial({ map: null, depthTest: false })); cartao.scale.set(0.8, 1.1, 1); cartao.position.y = 2.75; cartao.renderOrder = 5;
    var pos = new T.Group(); pos.add(raizB); pos.add(marcador); pos.add(cartao); g.add(pos);
    var pe = hashTxt(j.nome) % 5 === 0 ? 'L' : 'R'; // um em cada cinco é canhoto
    return { g: pos, raiz: raizB, corpo: corpo, modelo: modelo, mixer: mixer, A: A, animado: true, rosto: rosto || { visible: false }, mRosto: mRosto,
             coxa: ossos['UpperLeg' + pe], canela: ossos['LowerLeg' + pe],
             ossosBraco: { L: { braco: ossos.UpperArmL, antebraco: ossos.LowerArmL, mao: ossos.PalmL },
                           R: { braco: ossos.UpperArmR, antebraco: ossos.LowerArmR, mao: ossos.PalmR } }, marcador: marcador, cartao: cartao, chave: '', goleiro: goleiro,
             visual: v, escala: escala, dir: t === 0 ? Math.PI / 2 : -Math.PI / 2, vel: 0, chute: 0, especial: null, mergulho: null, esperaPulo: 0 };
  };

  // gira um osso em torno de um eixo do mundo (o eixo vira o eixo do pai do osso), por cima da animação
  var _q = null, _q2 = null, _v = null;
  function girarOsso(T, osso, eixoMundo, ang) {
    if (!osso || !ang) return;
    if (!_q) { _q = new T.Quaternion(); _q2 = new T.Quaternion(); _v = new T.Vector3(); }
    osso.parent.getWorldQuaternion(_q); _q.invert();
    _v.copy(eixoMundo).applyQuaternion(_q).normalize();
    osso.quaternion.premultiply(_q2.setFromAxisAngle(_v, ang));
  }
  // toca uma animação de uma vez só (pulo, cabeceio) por cima da corrida
  Visao3D.prototype.tocarUmaVez = function (J, nome, depois, peso) {
    // boneco novo: o cabeceio é um salto de verdade (sobe com o corpo, joga o tronco e a cabeça na bola), sem a animação
    // de impulso que encolhia as duas pernas juntas pra cima
    if (J.atleta && nome === 'cabeceio') { if (!J.salto && !J.especial && !J.mergulho && !J.gf) J.salto = { t: 0, dur: 0.62 }; return; }
    var a = J.A && J.A[nome]; if (!a || J.especial) return;
    // entrada mais macia; a cabeçada mistura com a corrida (não encolhe as pernas de uma vez) e sai um pouco mais lenta
    var cab = nome === 'cabeceio' || nome === 'pulo';
    a.reset(); a.timeScale = cab ? 0.85 : 1; a.setEffectiveWeight(cab ? 0.7 : 1); a.fadeIn(cab ? 0.25 : 0.2); a.play();
    J.especial = { a: a, fim: a.getClip().duration / a.timeScale * 0.92, depois: depois || null, peso: peso === undefined && cab ? 0.35 : peso };
  };
  // drible na tela: quem dribla ginga o corpo (corte, elástico, pedalada), pula por cima no chapéu, abaixa na caneta;
  // quem foi driblado se desequilibra. A bola já faz o caminho do drible (vem do simulador).
  Visao3D.prototype.finta = function (idx, alvo, tipo, doQuadro) {
    var J = this.jog[idx]; if (!J || J.goleiro) return;
    if (!doQuadro && J.fintaDoQuadro && this.tempo - J.fintaDoQuadro < 2) return; // já mostrou desde o começo (regras 4)
    if (doQuadro) J.fintaDoQuadro = this.tempo;
    var DUR = { chapeu: 0.9, caneta: 0.65, elastico: 0.6, pedalada: 0.8, 'giro-cruyff': 0.8, roleta: 0.85, rabona: 0.75 };
    J.finta = { t: 0, dur: DUR[tipo] || 0.6, tipo: tipo || 'corte', lado: Math.random() < 0.5 ? -1 : 1 };
    var D = this.jog[alvo];
    if (D && D.animado && !D.especial && !D.goleiro && /chapeu|caneta|elastico|giro|roleta|pedalada/.test(tipo || '')) this.tocarUmaVez(D, 'trombada', null, 0.35);
  };
  // finta que deu errado: a bola escapa (vem do simulador) e quem tentou se desequilibra, olha pra bola e reclama
  Visao3D.prototype.fintaErrada = function (ev) {
    var J = ev && ev.idx >= 0 ? this.jog[ev.idx] : null; if (!J || J.goleiro || J.especial) return;
    if (!J.fintaDoQuadro || this.tempo - J.fintaDoQuadro > 2) this.finta(ev.idx, -1, ev.tipoDrible, true);
    if (J.finta) J.finta.dur = Math.min(J.finta.dur, J.finta.t + 0.25); // a ginga corta no meio: não completou o drible
    if (J.atleta || J.animado) { this.tocarUmaVez(J, 'trombada', null, 0.45); var self = this; setTimeout(function () { if (!J.especial) self.tocarUmaVez(J, 'reclamar'); }, 900); }
  };
  Visao3D.prototype.animarFinta = function (J, dt, calmo) {
    var f = J.finta; if (!f) return;
    J.raiz.rotation.order = 'YXZ'; // gira pro lado que corre e inclina por cima disso
    f.t += dt; var p = f.t / f.dur;
    if (p >= 1 || calmo) { J.raiz.rotation.z = 0; J.raiz.rotation.x = 0; J.raiz.position.y = 0; J.finta = null; return; }
    var s = Math.sin(p * Math.PI);
    if (f.tipo === 'chapeu') { J.raiz.position.y = s * 0.28; J.raiz.rotation.x = -s * 0.22; }
    else if (f.tipo === 'caneta') { J.raiz.rotation.x = s * 0.32; }
    else if (f.tipo === 'giro-cruyff' || f.tipo === 'roleta') { J.raiz.rotation.z = f.lado * s * 0.25; J.raiz.rotation.x = s * 0.12; }
    else { J.raiz.rotation.z = f.lado * Math.sin(p * Math.PI * 2) * 0.38; J.raiz.rotation.x = s * 0.1; } // ginga pros dois lados
  };
  // lê o que aconteceu entre dois quadros do simulador e dispara chute, cabeceio e mergulho
  Visao3D.prototype.lances = function (fA, fB, MW) {
    var n = this.info.n, donoA = fA[4], donoB = fB[4];
    var bvx = (fB[1] - fA[1]) * 10, bvy = (fB[2] - fA[2]) * 10, vb = Math.sqrt(bvx * bvx + bvy * bvy), bz = fB[3];
    var gf = this.temGF(), tick = fB[0] | 0;
    if (donoA >= 0 && donoA !== donoB && vb > 5) {
      var Jc = this.jog[donoA];
      if (Jc && Jc.animado && !Jc.mergulho) {
        // movimento do Gameplay Football pro toque: cabeça, chute, lançamento ou passe, pelo jeito que a bola saiu
        var subiu = fB[3] - (fA[3] || 0), lado0 = donoA < n ? 0 : 1, gol0 = (this.ctx.direcaoAtaque ? this.ctx.direcaoAtaque(lado0) : 1) * MW;
        var praGol0 = (gol0 - fB[1]) * bvx > 0 && Math.abs(fB[1]) > MW - 36, tipoT = (fA[3] || 0) > 1.15 ? 'cabeceio' : vb > 17 && praGol0 ? 'chute' : (subiu > 0.25 || vb > 15) ? 'passeAlto' : 'passe';
        if (tipoT === 'passe') { var kc = 5 + donoA * 2; for (var qa = 0; qa < n * 2; qa++) { if ((qa < n) === (donoA < n)) continue; var kq0 = 5 + qa * 2; if (Math.pow(fA[kq0] - fA[kc], 2) + Math.pow(fA[kq0 + 1] - fA[kc + 1], 2) < 2.4) { tipoT = 'passeApertado'; break; } } }
        if (!(gf && Jc.atleta && this.gfLance(Jc, tipoT, { vel: Jc.vel, comBola: true, altura: fA[3] || 0, angulo: this.anguloGF(Jc, bvx, bvy), semente: tick + '|' + donoA }, { peso: 0.9 })))
          Jc.chute = Jc.atleta ? 0.42 : 0.38;
      }
    }
    // quem recebe a bola: domina no chão ou mata no peito ou na coxa (goleiro: o evento da defesa cuida)
    if (gf && donoB >= 0 && donoA < 0 && donoB !== 0 && donoB !== n) {
      var Jr = this.jog[donoB], bzA = fA[3] || 0;
      if (Jr && Jr.atleta && !Jr.gf && !Jr.especial && (bzA > 0.55 || Math.random() < 0.55))
        this.gfLance(Jr, bzA > 0.55 ? 'matarAlta' : 'dominio', { vel: Jr.vel, altura: bzA, angulo: this.anguloGF(Jr, -bvx, -bvy), semente: tick + '|r' + donoB }, { peso: 0.75 });
    }
    // roubada de bola na dividida: quem tomou às vezes vai de carrinho, quem perdeu leva a trombada
    if (donoA >= 0 && donoB >= 0 && donoA !== donoB && (donoA < n) !== (donoB < n) && vb < 9) {
      var Jt = this.jog[donoB], Jp = this.jog[donoA], ka = 5 + donoA * 2, kb = 5 + donoB * 2;
      var dd2 = Math.sqrt(Math.pow(fB[ka] - fB[kb], 2) + Math.pow(fB[ka + 1] - fB[kb + 1], 2));
      if (Jt && Jt.atleta && dd2 < 1.8 && !Jt.especial && !Jt.goleiro && Math.random() < 0.3) { if (!(gf && this.gfLance(Jt, 'carrinho', { vel: Jt.vel, semente: tick + '|c' }, { peso: 1 }))) this.tocarUmaVez(Jt, 'carrinho', null, 0); }
      else if (Jt && Jt.atleta && dd2 < 1.6 && !Jt.especial && !Jt.goleiro && gf && Math.random() < 0.4) this.gfLance(Jt, 'corte', { vel: Jt.vel, altura: bz, semente: tick + '|k' }, { peso: 0.8 });
      if (Jp && Jp.atleta && dd2 < 1.3 && !Jp.especial && Math.random() < 0.5) { if (!(gf && this.gfLance(Jp, 'esbarrao', { vel: Jp.vel, semente: tick + '|e' }, { peso: 0.8 }))) this.tocarUmaVez(Jp, 'trombada', null, 0.3); }
    }
    for (var i = 0; i < n * 2; i++) {
      var J = this.jog[i]; if (!J || !J.animado) continue;
      J.esperaPulo = Math.max(0, J.esperaPulo - 0.1);
      var k = 5 + i * 2, dx = fB[1] - fB[k], dy = fB[2] - fB[k + 1], d = Math.sqrt(dx * dx + dy * dy);
      if (bz > 1.25 && bz < 2.6 && d < 1.1 && !J.esperaPulo && !J.mergulho) {
        if (!(gf && J.atleta && !J.gf && !J.goleiro && this.gfLance(J, 'corte', { vel: J.vel, altura: bz + 0.4, semente: tick + '|h' + i }, { peso: 0.85 }))) this.tocarUmaVez(J, J.vel > 2 ? 'cabeceio' : 'pulo');
        J.esperaPulo = 1.5;
      }
      // virada no pique, proteger a bola com marcador colado e goleiro andando com a bola na mão
      if (gf && J.atleta && !J.gf && !J.especial && !J.mergulho) {
        var hx = fB[k] - fA[k], hy = fB[k + 1] - fA[k + 1], vj = Math.sqrt(hx * hx + hy * hy) * 10, hd = Math.atan2(hx, hy);
        if (J.hdAnt !== undefined && vj > 2.6) {
          var dh = hd - J.hdAnt; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
          if (Math.abs(dh) > 1.2 && Math.random() < 0.5) this.gfLance(J, 'virada', { vel: vj, comBola: donoB === i, angulo: Math.abs(dh) * 180 / Math.PI, semente: tick + '|v' + i }, { peso: 0.6, espelho: dh > 0 });
        }
        if (vj > 0.3) J.hdAnt = hd;
        // arrancada (estava parado e saiu correndo) e freada (vinha no pique e parou)
        if (J.vjAnt !== undefined && donoB !== i) {
          if (J.vjAnt < 0.6 && vj > 2.4 && Math.random() < 0.3) this.gfLance(J, 'arranque', { vel: vj, semente: tick + '|a' + i }, { peso: 0.55 });
          else if (J.vjAnt > 5.5 && vj < 1.2 && Math.random() < 0.35) this.gfLance(J, 'freada', { vel: vj, semente: tick + '|f' + i }, { peso: 0.6 });
        }
        J.vjAnt = vj;
        if (donoB === i && J.goleiro && vj > 0.8 && Math.random() < 0.08) this.gfLance(J, 'goleiroComBola', { semente: tick + '|g' }, { peso: 0.7 });
        else if (donoB === i && !J.goleiro && vj < 3.2 && Math.random() < 0.06) {
          for (var q = 0; q < n * 2; q++) { if ((q < n) === (i < n)) continue; var kq = 5 + q * 2; if (Math.pow(fB[kq] - fB[k], 2) + Math.pow(fB[kq + 1] - fB[k + 1], 2) < 1.7) { this.gfLance(J, 'protege', { semente: tick + '|p' + i }, { peso: 0.7 }); break; } }
        }
      }
      if (J.goleiro && !J.mergulho && vb > 9 && d < 4 && Math.abs(fB[1]) > MW - 20) {
        // só cai se a bola estiver indo mesmo pro gol (cruza a linha entre as traves logo), nunca em passe do próprio time
        var ladoGol = fB[k] < 0 ? -1 : 1, tCruza = bvx * ladoGol > 0.5 ? (ladoGol * MW - fB[1]) / bvx : -1;
        var praGol = tCruza > 0 && tCruza < 1.3 && Math.abs(fB[2] + bvy * tCruza) < this.C.gol / 2 + 0.8;
        var doTime = donoA >= 0 && (donoA < n) === (i < n);
        var vindo = -(dx * bvx + dy * bvy) > 0, lado = dx * Math.cos(J.dir) - dy * Math.sin(J.dir);
        if (vindo && praGol && !doTime && Math.abs(lado) > 0.7) {
          // bola longe do corpo: o mergulho de verdade do Gameplay Football (o corpo inteiro vai junto); perto: o pulinho de sempre
          if (gf && J.atleta && !J.gf && Math.abs(lado) > 1.1 && this.gfLance(J, 'defesaLado', { altura: bz, semente: tick + '|m' + i }, { peso: 1, espelho: lado > 0, entra: 0.06 })) J.mergulho = { t: 0, lado: lado > 0 ? 1 : -1, gf: true };
          else { J.mergulho = { t: 0, lado: lado > 0 ? 1 : -1 }; this.tocarUmaVez(J, 'pulo'); }
        }
      }
    }
  };
  // ===== movimentos do Gameplay Football (atleta3d.js toca, movimentos.js escolhe) =====
  Visao3D.prototype.temGF = function () {
    if (this._gfLista === undefined) this._gfLista = raiz.LigaMovimentos && this.movimentosGF ? this.movimentosGF() : [];
    return this._gfLista.length > 0;
  };
  // ângulo (0 a 180 graus) entre pra onde o jogador olha e a direção (vx, vy) do campo
  Visao3D.prototype.anguloGF = function (J, vx, vy) {
    var a = Math.atan2(vx, vy) - J.dir; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2;
    return Math.abs(a) * 180 / Math.PI;
  };
  Visao3D.prototype.gfLance = function (J, lance, ctx, op) {
    if (!J || !J.atleta || !this.temGF() || (this.ctx && this.ctx.pref && this.ctx.pref().menosMov)) return false;
    var nome = raiz.LigaMovimentos.paraLance(this._gfLista, lance, ctx || {});
    if (!nome) return false;
    op = op || {};
    if (op.espelho === undefined) op.espelho = J.coxa && J.ossos && J.coxa === J.ossos.thigh_l; // canhoto: o movimento sai espelhado
    return this.tocarGF(J, nome, op);
  };
  // eventos do jogo que pedem movimento (o app chama pra cada lance)
  Visao3D.prototype.lanceGF = function (ev) {
    if (!ev || !this.info || !this.jog || !this.temGF()) return;
    var n = this.info.n, by = this.bolaPos ? this.bolaPos.y : 0, self = this;
    var goleiroDe = function (t) { return self.jog[t === 0 ? 0 : n]; };
    if (ev.tipo === 'defesa' || ev.tipo === 'espalmada') {
      var G = goleiroDe(ev.time === 0 ? 1 : 0); // o goleiro do outro time
      if (G && !G.mergulho) this.gfLance(G, ev.tipo === 'espalmada' || ev.rebote ? 'defesaEspalma' : 'defesaSegura', { altura: by, semente: ev.k + '|d' }, { peso: 0.9 });
    } else if ((ev.tipo === 'drible' || ev.tipo === 'finta_inicio') && ev.idx >= 0) { // finta: o movimento engatilhado mais parecido (rabona, elástico, caneta, chapéu...)
      var Jd = this.jog[ev.idx], ex = raiz.LigaMovimentos.extra && raiz.LigaMovimentos.extra(ev.tipoDrible);
      if (Jd && ev.tipo === 'drible' && Jd.fintaDoQuadro && this.tempo - Jd.fintaDoQuadro < 2) return; // já tocou no começo da finta
      if (Jd && Jd.atleta && !Jd.gf && ex && ex.usaHoje && this._gfLista.indexOf(ex.usaHoje) >= 0)
        this.tocarGF(Jd, ex.usaHoje, { peso: 0.6, espelho: Jd.coxa && Jd.ossos && Jd.coxa === Jd.ossos.thigh_l });
    } else if (ev.tipo === 'gol' && ev.idx >= 0) {
      var A = this.jog[ev.idx]; if (A) this.gfLance(A, 'comemora', { forte: true }, { peso: 1, sai: 0.4 });
      var t0 = ev.time === 0 ? 0 : n, t1 = ev.time === 0 ? n : 0;
      for (var q = 1; q < n; q++) { var J = this.jog[t0 + q]; if (J && J !== A && Math.random() < 0.35) this.gfLance(J, 'comemora', {}, { peso: 0.9 }); }
      var Gc = this.jog[t1]; if (Gc) this.gfLance(Gc, 'triste', {}, { peso: 0.9 });
    }
  };
  Visao3D.prototype.animarModelo = function (J, dt, calmo, carregando, comBola) {
    var T = this.T, v = J.vel, A = J.A;
    var festa = this.festa > 0 && this.festaTime >= 0 && (this.jog.indexOf(J) < this.info.n ? 0 : 1) === this.festaTime && !calmo;
    var outra = 1;
    if (J.especial) {
      J.especial.fim -= dt;
      if (J.especial.fim <= 0) { J.especial.a.fadeOut(0.2); J.especial = null; } else outra = 0.15;
    }
    var wP = clamp(1 - v / 1.3, 0, 1), wC = clamp((v - 2.2) / 2.2, 0, 1), wA = clamp(1 - wP - wC, 0, 1);
    if (festa && v < 2.5 && A.palmas) { A.palmas.setEffectiveWeight(outra); wP = wA = wC = 0; } else if (A.palmas) A.palmas.setEffectiveWeight(0);
    if (A.parado) A.parado.setEffectiveWeight(wP * outra);
    if (A.anda) { A.anda.setEffectiveWeight(wA * outra); A.anda.timeScale = clamp(v / 1.4, 0.6, 1.8); }
    if (A.corre) { A.corre.setEffectiveWeight(wC * outra); A.corre.timeScale = clamp(v / 4.6, 0.75, 1.9); }
    J.mixer.update(dt);
    // mergulho do goleiro: deita pro lado da bola e volta
    if (J.mergulho) {
      var md = J.mergulho; md.t += dt;
      var k = clamp(md.t / 0.75, 0, 1), arco = Math.sin(k * Math.PI);
      J.corpo.rotation.z = md.gf ? 0 : -md.lado * Math.min(1.25, k * 2.6) * (k < 0.85 ? 1 : (1 - k) / 0.15); // com o movimento do GF o corpo já deita sozinho
      J.corpo.position.x = md.lado * 1.1 * Math.min(1, k * 1.6); J.corpo.position.y = arco * 0.35;
      if (md.t > 1.25) { J.mergulho = null; J.corpo.rotation.z = 0; J.corpo.position.set(0, 0, 0); }
    }
    // chute: perna de trás pra frente por cima da corrida
    if (J.chute > 0 && J.coxa) {
      J.chute = Math.max(0, J.chute - dt);
      var f = 1 - J.chute / 0.38, ang, joelho;
      if (f < 0.35) { ang = 0.75 * (f / 0.35); joelho = 1.1 * (f / 0.35); }
      else if (f < 0.65) { var r = (f - 0.35) / 0.3; ang = 0.75 - 2.1 * r; joelho = 1.1 * (1 - r); }
      else { var r2 = (f - 0.65) / 0.35; ang = -1.35 * (1 - r2); joelho = 0; }
      J.raiz.updateMatrixWorld(true);
      var eixo = new T.Vector3(Math.cos(J.dir), 0, -Math.sin(J.dir)); // eixo "lado" do jogador
      girarOsso(T, J.coxa, eixo, ang);
      J.raiz.updateMatrixWorld(true);
      girarOsso(T, J.canela, eixo, joelho);
    }
    J.corpo.rotation.x = carregando ? -0.05 : 0;
  };

  Visao3D.prototype.cabelo = function (cab, v, mat, G, add, Tm) {
    var T = this.T;
    switch (v.cabelo) {
      case 'careca': break;
      case 'raspado': add(cab, G.capRaspado, mat, 0, 0.01, -0.005).rotation.x = -0.3; break;
      case 'black': add(cab, G.black, mat, 0, 0.07, -0.03, 1, 0.82, 1); break;
      case 'cacheado':
        add(cab, G.capCurto, mat, 0, 0.01, -0.01).rotation.x = -0.25;
        for (var k = 0; k < 10; k++) { var a = k / 10 * Math.PI * 2; add(cab, G.cacho, mat, Math.cos(a) * 0.1, 0.08 + (k % 2) * 0.02, Math.sin(a) * 0.1 - 0.01); }
        break;
      case 'dreads': case 'trancas':
        add(cab, G.capCurto, mat, 0, 0.005, -0.01).rotation.x = -0.25;
        var n = v.cabelo === 'dreads' ? 9 : 7;
        for (var d = 0; d < n; d++) { var b = Math.PI * (0.15 + d / (n - 1) * 0.7); var m = add(cab, G.dread, mat, Math.cos(b) * 0.11, -0.06, -Math.sin(b) * 0.1); m.rotation.x = 0.25; if (v.cabelo === 'trancas') m.scale.y = 0.7; }
        break;
      case 'moicano': add(cab, G.capRaspado, mat, 0, 0.005, -0.005).rotation.x = -0.3; add(cab, G.moicano, mat, 0, 0.13, -0.01); break;
      case 'longo': add(cab, G.capCurto, mat, 0, 0.012, -0.01).rotation.x = -0.25; add(cab, G.longo, mat, 0, -0.1, -0.09); break;
      case 'coque': add(cab, G.capCurto, mat, 0, 0.01, -0.01).rotation.x = -0.25; add(cab, G.coque, mat, 0, 0.1, -0.1); break;
      case 'topete': add(cab, G.capCurto, mat, 0, 0.012, -0.01).rotation.x = -0.25; add(cab, G.cacho, mat, 0.02, 0.12, 0.06, 1.5, 0.8, 1.2); break;
      case 'degrade': add(cab, G.capRaspado, mat, 0, 0.005, -0.005).rotation.x = -0.3; add(cab, G.topo, mat, 0, 0.045, 0, 1, 0.75, 1).rotation.x = -0.2; break;
      case 'social': add(cab, G.capCurto, mat, 0, 0.012, -0.01).rotation.x = -0.25; add(cab, G.cacho, mat, 0.03, 0.115, 0.03, 1.9, 0.55, 1.6).rotation.z = -0.25; break;
      case 'franja': add(cab, G.capCurto, mat, 0, 0.012, -0.01).rotation.x = -0.25; add(cab, G.franja, mat, 0, 0.075, 0.1).rotation.x = 0.5; break;
      case 'espetado':
        add(cab, G.capRaspado, mat, 0, 0.01, -0.005).rotation.x = -0.3;
        for (var e2 = 0; e2 < 9; e2++) { var ae = e2 / 9 * Math.PI * 2, re = e2 === 0 ? 0 : 0.06; var sp = add(cab, G.espeto, mat, Math.cos(ae) * re, 0.115, Math.sin(ae) * re); sp.rotation.set(Math.sin(ae) * 0.5, 0, -Math.cos(ae) * 0.5); }
        break;
      case 'undercut': add(cab, G.capRaspado, mat, 0, 0.005, -0.005).rotation.x = -0.3; add(cab, G.cacho, mat, -0.01, 0.115, 0.01, 2.1, 0.7, 2.2).rotation.z = 0.2; break;
      case 'rabo': add(cab, G.capCurto, mat, 0, 0.012, -0.01).rotation.x = -0.25; add(cab, G.rabo, mat, 0, -0.02, -0.13).rotation.x = 0.5; break;
      default: add(cab, G.capCurto, mat, 0, 0.01, -0.01).rotation.x = -0.25;
    }
    if (v.faixa === 'testeira') add(cab, G.faixa, new T.MeshStandardMaterial({ color: Tm.cores.secundaria }), 0, 0.045, 0);
    this.acessoriosCabeca(cab, v, G, add, Tm);
  };
  // acessórios no boneco: cabeça e pescoço aqui; pulso e braço em acessoriosBraco. No jogo, os "só fora de campo" somem.
  var MET = { prata: 0xd1d5db, ouro: 0xe0b43a, diamante: 0xbfefff };
  // orelha: onde fica o lóbulo no boneco (no espaço do grupo da cabeça); sem ela, a medida do boneco antigo
  Visao3D.prototype.acessoriosCabeca = function (cab, v, G, add, Tm, orelha) {
    var T = this.T, VV = raiz.LigaVisual, lista = VV && VV.acessoriosVisiveis ? VV.acessoriosVisiveis(v, !this.vitrine) : [];
    if (!lista.length) return;
    var tem = function (id) { return lista.indexOf(id) >= 0; };
    var cache = this.matAcess || (this.matAcess = {});
    var M = function (c, metal) { var k = c + '|' + (metal ? 1 : 0); return cache[k] || (cache[k] = new T.MeshStandardMaterial({ color: c, metalness: metal ? 0.85 : 0, roughness: metal ? 0.25 : 0.7 })); };
    var corT = Tm && Tm.cores ? Tm.cores.primaria : '#1d4ed8', corT2 = Tm && Tm.cores ? Tm.cores.secundaria : '#ffffff';
    [-1, 1].forEach(function (l) {
      var x = l * (orelha ? orelha.x : 0.118), y = orelha ? orelha.y : -0.03, z = orelha ? orelha.z : 0.0;
      var e = orelha && orelha.esc || 1, ep = 0.65 * e; // no boneco realista a orelha é menor: brinco proporcional
      if (tem('brincoPonto')) add(cab, G.brincoPonto, M(MET.prata, 1), x, y, z, orelha ? ep : 0);
      if (tem('brincoDiamante')) add(cab, G.brincoPonto, M(MET.diamante, 1), x, y, z, orelha ? ep * 1.3 : 1.4);
      if (tem('brincoDuplo')) { add(cab, G.brincoPonto, M(MET.prata, 1), x, y, z, orelha ? ep : 0); add(cab, G.brincoPonto, M(MET.prata, 1), x, y + (orelha ? 0.014 : 0.022), z - 0.004, orelha ? ep * 0.8 : 0.8); }
      if (tem('brincoArgola')) add(cab, G.argola, M(MET.ouro, 1), x, y - (orelha ? 0.008 : 0.014), z, orelha ? 0.7 * e : 0).rotation.y = Math.PI / 2;
      if (tem('brincoCruz')) { var ec = orelha ? 0.75 * e : 1; add(cab, G.cruzV, M(MET.prata, 1), x, y - 0.02 * ec, z, orelha ? ec : 0); add(cab, G.cruzH, M(MET.prata, 1), x, y - 0.014 * ec, z, orelha ? ec : 0).rotation.y = Math.PI / 2; }
      if (tem('brincoPena')) add(cab, G.pena, M('#b45309'), x, y - 0.035, z, 0.7, 2.2, 0.4);
    });
    if (tem('tiara')) add(cab, G.tiara, M('#111827'), 0, 0.02, 0.0).rotation.y = Math.PI / 2;
    if (tem('faixaAmarrada')) { add(cab, G.faixa, M('#dc2626'), 0, 0.045, 0, 1.02, 1.2, 1.02); add(cab, G.fita, M('#dc2626'), 0.02, 0.03, -0.125, 1.2, 1.5, 1).rotation.z = 0.6; }
    if (tem('testeira') && v.faixa !== 'testeira') add(cab, G.faixa, M(corT2), 0, 0.045, 0);
    if (tem('bone')) { add(cab, G.bone, M(corT), 0, 0.02, -0.005).rotation.x = -0.15; add(cab, G.aba, M(corT), 0, 0.045, 0.1, 1, 1, 0.9).rotation.x = 0.12; }
    if (tem('touca')) { add(cab, G.touca, M(corT), 0, 0.0, -0.005).rotation.x = -0.15; add(cab, G.pompom, M(corT2), 0, 0.135, -0.02); }
    if (tem('fone')) { add(cab, G.fone, M('#111827'), 0, 0.0, 0).rotation.y = Math.PI / 2; [-1, 1].forEach(function (l) { add(cab, G.concha, M('#ef4444'), l * 0.13, -0.01, 0).rotation.z = Math.PI / 2; }); }
    if (tem('oculosEsporte') || tem('oculosEscuro')) {
      var mo = tem('oculosEscuro') ? M('#0b0b12', 1) : M('#38bdf8', 1);
      var yo = orelha && typeof orelha.olhoY === 'number' ? orelha.olhoY : 0.012, xo = orelha ? 0.036 : 0.04, so = orelha ? 0.8 : 0;
      [-1, 1].forEach(function (l) { add(cab, G.lente, mo, l * xo, yo, 0.112, so).rotation.y = l * 0.25; }); add(cab, G.ponte, M('#111111'), 0, yo + 0.004, 0.118, so);
    }
    if (tem('fitaNariz')) add(cab, G.fita, M('#f8fafc'), 0, -0.012, 0.125);
    if (tem('piercing')) add(cab, G.brincoPonto, M(MET.prata, 1), 0.06, 0.04, 0.105, 0.6);
    // pescoço (fica um pouco abaixo da cabeça)
    var yp = -0.14;
    if (tem('correntePrata') || tem('correnteCruz')) add(cab, G.corrente, M(MET.prata, 1), 0, yp, 0.01, 1, 1, 1).rotation.x = Math.PI / 2 + 0.35;
    if (tem('correnteOuro')) add(cab, G.corrente, M(MET.ouro, 1), 0, yp - 0.005, 0.012).rotation.x = Math.PI / 2 + 0.35;
    if (tem('correnteGrossa')) add(cab, G.correnteGrossa, M(MET.ouro, 1), 0, yp - 0.01, 0.012).rotation.x = Math.PI / 2 + 0.4;
    if (tem('correnteCruz')) { add(cab, G.cruzV, M(MET.prata, 1), 0, yp - 0.055, 0.085, 1.4); add(cab, G.cruzH, M(MET.prata, 1), 0, yp - 0.05, 0.085, 1.4); }
    if (tem('colarMedalha')) { add(cab, G.corrente, M('#475569'), 0, yp, 0.01).rotation.x = Math.PI / 2 + 0.4; add(cab, G.medalha, M(MET.ouro, 1), 0, yp - 0.07, 0.085).rotation.x = Math.PI / 2; }
    if (tem('colarBolinhas')) for (var b = 0; b < 12; b++) { var ab = Math.PI * (0.1 + b / 11 * 0.8); add(cab, G.conta, M(['#f97316', '#fde68a', '#22c55e', '#38bdf8'][b % 4]), Math.cos(ab) * 0.075, yp - Math.sin(ab) * 0.03, Math.sin(ab) * 0.075); }
  };
  // pulso e braço: 'antebraco' e 'braco' são onde prender (grupo do cotovelo e do ombro no boneco simples, ou os ossos no animado)
  Visao3D.prototype.acessoriosBraco = function (lado, antebraco, braco, v, Tm, prender) {
    var T = this.T, G = this.geo, VV = raiz.LigaVisual, lista = VV && VV.acessoriosVisiveis ? VV.acessoriosVisiveis(v, !this.vitrine) : [];
    if (!lista.length) return;
    var tem = function (id) { return lista.indexOf(id) >= 0; };
    var corT = Tm && Tm.cores ? Tm.cores.primaria : '#1d4ed8';
    var M = function (c, metal) { return new T.MeshStandardMaterial({ color: c, metalness: metal ? 0.85 : 0, roughness: metal ? 0.25 : 0.7 }); };
    var esq = lado < 0, pulso = null;
    if (esq) {
      if (tem('munhequeiraBranca')) pulso = M('#f8fafc'); else if (tem('munhequeiraPreta')) pulso = M('#111827'); else if (tem('munhequeiraTime')) pulso = M(corT);
      if (pulso) prender(antebraco, new T.Mesh(G.munhequeira, pulso), 0.85);
      if (tem('relogio')) prender(antebraco, new T.Mesh(G.relogio, M(MET.ouro, 1)), 0.9, 0.04);
      if (tem('bracadeira')) prender(braco, new T.Mesh(G.bracadeira, M('#facc15')), 0.35);
    } else {
      if (tem('pulseiraMicanga')) prender(antebraco, new T.Mesh(G.munhequeira, M('#22c55e')), 0.9, 0, 0.35);
      if (tem('munhequeiraTime') && (tem('munhequeiraBranca') || tem('munhequeiraPreta'))) prender(antebraco, new T.Mesh(G.munhequeira, M(corT)), 0.85);
    }
  };

  // rosto (foto ou desenhado) e cartão em cima da cabeça
  // rosto (foto moldada no rosto, ou o desenho) pra quem monta o boneco fora do jogo (vitrine do painel)
  Visao3D.prototype.rostoTextura = function (j, cores, img) { return this.texturaCanvas(rostoCanvas3D(j, cores, img, raiz.LigaVisual, !!this.vitrine)); };
  Visao3D.prototype.atualizarArtes = function () {
    if (!this.info) return;
    var pref = this.ctx.pref(), V = raiz.LigaVisual;
    for (var i = 0; i < this.jog.length; i++) {
      var t = i < this.info.n ? 0 : 1, s = i % this.info.n, J = this.jog[i];
      var j = this.info.times[t].escalacao[s];
      if (J.idJog !== j.id) { this.trocarBoneco(i); J = this.jog[i]; }
      var a = this.ctx.arteDe(t, s);
      this.placaDoJogador(J, j, this.info.times[t], a, pref);
      if (!a) continue;
      var chave = j.id + '|' + a.versao;
      if (J.chave !== chave) {
        if (J.cartao.material.map) J.cartao.material.map.dispose();
        J.cartao.material.map = this.texturaCanvas(a.cartao); J.cartao.material.needsUpdate = true;
        if (J.mRosto.map) J.mRosto.map.dispose();
        if (J.atleta) J.definirFoto(a.img || null);
        else if (J.animado) { J.rosto.visible = !!a.img; if (a.img) { J.mRosto.map = this.texturaCanvas(rostoCanvas3D({ nome: j.nome, visual: J.visual }, this.info.times[t].cores, a.img, V)); J.mRosto.needsUpdate = true; } }
        else if (V || a.img) { J.mRosto.map = this.texturaCanvas(rostoCanvas3D({ nome: j.nome, visual: J.visual }, this.info.times[t].cores, a.img, V)); J.mRosto.needsUpdate = true; }
        J.chave = chave;
      }
      var emCima = pref.emCima || 'destaque';
      J.cartao.visible = emCima === 'cartao' || (emCima === 'criados' && j.criado);
      var e = j.criado ? 1.25 : 1;
      J.cartao.scale.set(0.8 * e, 1.1 * e, 1); J.cartao.position.y = 2.6 * J.escala + (e - 1) * 0.6;
    }
  };

  // arte de moldura gerada por fora (imagens/molduras/*.png): carrega uma vez; se não existir, fica só a moldura desenhada
  var cacheMoldura = {};
  function imagemMoldura(arq) {
    if (!(arq in cacheMoldura)) { var im = new Image(); cacheMoldura[arq] = null; im.onload = function () { cacheMoldura[arq] = im; }; im.src = arq; }
    return cacheMoldura[arq];
  }
  // plaquinha com número e nome em cima da cabeça: tamanho fixo na tela, então dá pra ler mesmo com a câmera de longe
  function placaNomeCanvas(j, Tm, img, marcas) {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; var x = cv.getContext('2d');
    var c1 = hexOk(Tm.cores && Tm.cores.primaria, '#1f2937'), c2 = hexOk(Tm.cores && Tm.cores.secundaria, '#ffffff');
    function rr(a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    function claro(h) { var n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150; }
    var nome = String(j.nomeCamisa || j.nome || '').trim().split(/\s+/).slice(-1)[0].toUpperCase().slice(0, 14);
    var num = String(j.numero == null ? '' : j.numero);
    x.fillStyle = 'rgba(8,11,20,0.88)'; rr(2, 10, 508, 108, 20); x.fill();
    x.save(); rr(2, 10, 508, 108, 20); x.clip();
    x.fillStyle = c1; x.fillRect(0, 0, 118, 128);
    x.fillStyle = c2; x.fillRect(118, 104, 400, 14);
    x.restore();
    // moldura: a que o jogador tem (ouro, neon... prontas pra loja), a dourada da torcida ou a padrão
    var MOL = (raiz.LigaVisual && raiz.LigaVisual.MOLDURAS) || {}, idM = (j.visual && j.visual.moldura) || (j.criado ? 'torcida' : 'padrao');
    var mol = MOL[idM] || null;
    if (mol && mol.cores) {
      var gr = x.createLinearGradient(0, 0, 512, 128); mol.cores.forEach(function (c, k) { gr.addColorStop(k / Math.max(1, mol.cores.length - 1), c); });
      if (mol.brilho) { x.save(); x.shadowColor = mol.cores[1]; x.shadowBlur = 18; }
      x.lineWidth = 9; x.strokeStyle = gr; rr(2, 10, 508, 108, 20); x.stroke();
      if (mol.brilho) x.restore();
      x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,0.7)'; rr(8, 16, 496, 96, 15); x.stroke();
    } else { x.lineWidth = j.criado ? 7 : 4; x.strokeStyle = j.criado ? '#fbbf24' : 'rgba(255,255,255,0.85)'; rr(2, 10, 508, 108, 20); x.stroke(); }
    var artM = mol && mol.arte ? imagemMoldura(mol.arte) : null;
    if (artM) try { x.drawImage(artM, 0, 0, 512, 128); } catch (e) { /* arte ainda carregando */ }
    x.textBaseline = 'middle'; x.textAlign = 'center'; x.lineJoin = 'round';
    x.font = '900 64px "Arial Black", Impact, system-ui, sans-serif';
    x.lineWidth = 6; x.strokeStyle = claro(c1) ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.55)'; x.strokeText(num, 60, 62);
    x.fillStyle = claro(c1) ? '#111111' : '#ffffff'; x.fillText(num, 60, 62);
    var x0 = 132;
    if (img) {
      try { x.save(); x.beginPath(); x.arc(178, 60, 42, 0, Math.PI * 2); x.clip();
            var w = img.width || img.naturalWidth || 1, h = img.height || img.naturalHeight || 1, k = Math.max(84 / w, 84 / h);
            x.drawImage(img, 178 - w * k / 2, 60 - h * k / 2, w * k, h * k); x.restore(); x0 = 228; } catch (e) { x.restore(); }
    }
    // ícones de lance na frente do nome: cartão, bola (gol) e chuteira (assistência)
    var S = raiz.LigaSimbolo, ics = S && marcas ? S.iconesDe(marcas) : [];
    if (ics.length) {
      var ti = 50;
      ics.forEach(function (ic) {
        if (ic.charAt(0) === '\u00d7') { x.font = '900 38px system-ui, sans-serif'; x.textAlign = 'left'; x.fillStyle = '#ffffff'; x.fillText(ic, x0, 62); x0 += x.measureText(ic).width + 8; }
        else x0 += S.iconeLance(x, ic, x0, 62, ti) + 4;
      });
      x0 += 6;
    }
    var larg = 496 - x0, t = 66;
    do { x.font = '900 ' + t + 'px "Arial Black", Impact, system-ui, sans-serif'; } while (x.measureText(nome).width > larg && --t > 20);
    x.textAlign = 'left'; x.lineWidth = 7; x.strokeStyle = '#000000'; x.strokeText(nome, x0, 60);
    x.fillStyle = '#ffffff'; x.fillText(nome, x0, 60);
    return cv;
  }
  Visao3D.prototype.placaDoJogador = function (J, j, Tm, a, pref) {
    var T = this.T, modo = pref.emCima || 'destaque';
    // destaque (padrão): nome e foto só em quem está com a bola e nos criados pela torcida (a visibilidade sai a cada quadro)
    var destaque = modo === 'destaque';
    var quer = modo === 'nome' || modo === 'nomefoto' || destaque;
    J.placaDestaque = destaque; J.placaFixa = destaque && !!j.criado;
    if (!quer) { if (J.placa) J.placa.visible = false; return; }
    if (!J.placa) {
      J.placa = new T.Sprite(new T.SpriteMaterial({ map: null, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true }));
      J.placa.center.set(0.5, 0); J.placa.renderOrder = 6; J.g.add(J.placa);
    }
    var foto = (modo === 'nomefoto' || destaque) && a && a.img ? a.img : null;
    var marcas = this.ctx.marcasDe ? this.ctx.marcasDe(j.id) : null;
    var chM = marcas ? [marcas.gols | 0, marcas.assist | 0, marcas.amar | 0, marcas.verm | 0].join('.') : '';
    var chave = modo + '|' + j.id + '|' + j.numero + '|' + j.nome + '|' + (foto ? a.versao : 0) + '|' + chM + '|' + ((j.visual && j.visual.moldura) || '');
    if (J.chavePlaca !== chave) {
      if (J.placa.material.map) J.placa.material.map.dispose();
      J.placa.material.map = this.texturaCanvas(placaNomeCanvas(j, Tm, foto, marcas)); J.placa.material.needsUpdate = true; J.chavePlaca = chave;
    }
    // tamanho fixo na tela, seja qual for o zoom da câmera
    var tam = (pref.textoGrande ? 0.036 : 0.027) * Math.tan((this.camera ? this.camera.fov : 38) * Math.PI / 360) / Math.tan(19 * Math.PI / 180);
    J.placa.scale.set(tam * 4, tam, 1); J.placa.position.y = 1.94 * (J.escala || 1); J.placa.visible = !destaque || J.placaFixa;
  };
  Visao3D.desenharPlacaLiga = desenharPlacaLiga; Visao3D.placaNomeCanvas = placaNomeCanvas;

  Visao3D.prototype.bolaEsombra = function (g) {
    var T = this.T, hc = this.hc;
    var bc = document.createElement('canvas'); bc.width = 256; bc.height = 128; var b = bc.getContext('2d');
    b.fillStyle = hc ? '#ffd60a' : '#f8fafc'; b.fillRect(0, 0, 256, 128);
    b.fillStyle = hc ? '#000' : '#111827';
    for (var q = 0; q < 12; q++) { var cx = (q % 6) * 44 + (q < 6 ? 10 : 32), cy = q < 6 ? 36 : 92; b.beginPath();
      for (var k = 0; k < 5; k++) { var a = k / 5 * Math.PI * 2 - Math.PI / 2; b.lineTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12); } b.closePath(); b.fill(); }
    this.raioBola = 0.17;
    this.bola = new T.Mesh(new T.SphereGeometry(this.raioBola, 24, 16),
      new T.MeshStandardMaterial({ map: this.texturaCanvas(bc), roughness: 0.28, metalness: 0.05, emissive: hc ? 0x443300 : 0x111111 }));
    this.bola.castShadow = true; g.add(this.bola);
    var sc = document.createElement('canvas'); sc.width = sc.height = 64; var sx = sc.getContext('2d');
    var gr = sx.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    sx.fillStyle = gr; sx.fillRect(0, 0, 64, 64);
    this.sombra = new T.Mesh(new T.PlaneGeometry(0.7, 0.7), new T.MeshBasicMaterial({ map: this.texturaCanvas(sc), transparent: true, depthWrite: false }));
    this.sombra.rotation.x = -Math.PI / 2; this.sombra.position.y = 0.025; g.add(this.sombra);
    // rastro de luz da bola em chute forte
    this.rastro = [];
    for (var r = 0; r < 6; r++) {
      var m = new T.Mesh(new T.SphereGeometry(this.raioBola * (0.9 - r * 0.12), 8, 6), new T.MeshBasicMaterial({ color: 0xfff7cc, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
      g.add(m); this.rastro.push(m);
    }
    this.histBola = [];
    // confete do gol
    var n = 600, pos = new Float32Array(n * 3), cor = new Float32Array(n * 3);
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(cor, 3));
    this.confete = new T.Points(geo, new T.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    this.confete.visible = false; this.confeteVel = new Float32Array(n * 3); g.add(this.confete);
  };

  // chamado pelo app quando sai gol: torcida pula, confete e flash
  Visao3D.prototype.comemorar = function (time) {
    if (!this.info) return;
    this.festa = 6; this.festaTime = time;
    var T = this.T, C = this.C, MW = C.w / 2, info = this.info;
    var pos = this.confete.geometry.attributes.position.array, cor = this.confete.geometry.attributes.color.array, vel = this.confeteVel;
    var c1 = new T.Color(info.times[time].cores.primaria), c2 = new T.Color(info.times[time].cores.secundaria);
    var lado = (this.ctx.direcaoAtaque ? this.ctx.direcaoAtaque(time) : 1);
    for (var i = 0; i < pos.length / 3; i++) {
      var r1 = Math.random(), r2 = Math.random(), r3 = Math.random();
      pos[i * 3] = lado * (MW + 4 + r1 * 8); pos[i * 3 + 1] = 6 + r2 * 10; pos[i * 3 + 2] = (r3 - 0.5) * C.h * 0.8;
      vel[i * 3] = (Math.random() - 0.5) * 3; vel[i * 3 + 1] = 2 + Math.random() * 5; vel[i * 3 + 2] = (Math.random() - 0.5) * 3;
      var c = i % 2 ? c1 : c2; cor[i * 3] = c.r; cor[i * 3 + 1] = c.g; cor[i * 3 + 2] = c.b;
    }
    this.confete.geometry.attributes.position.needsUpdate = true; this.confete.geometry.attributes.color.needsUpdate = true;
    this.confete.visible = !this.ctx.pref().menosMov;
  };

  // ===================== desenhar um quadro =====================
  // gandulas atrás das placas: o mais perto joga a bola pro cobrador (o jogo diz qual, no fim de cada quadro)
  Visao3D.prototype.gandulas = function (g, info) {
    var T = this.T, self = this; this.listaGandulas = [];
    if (!info.gandulas) return;
    var colete = new T.MeshStandardMaterial({ color: this.hc ? 0xffffff : 0xf97316, roughness: 0.7 });
    var pele = new T.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.8 });
    var calca = new T.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    info.gandulas.forEach(function (p) {
      var gg = new T.Group(); gg.position.set(p[0], 0, p[1]); gg.lookAt(0, 0, 0);
      var perna = new T.Mesh(new T.CylinderGeometry(0.16, 0.14, 0.85, 8), calca); perna.position.y = 0.43; gg.add(perna);
      var tronco = new T.Mesh(new T.CylinderGeometry(0.22, 0.2, 0.6, 8), colete); tronco.position.y = 1.15; gg.add(tronco);
      var cab = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), pele); cab.position.y = 1.6; gg.add(cab);
      var bracos = [-1, 1].map(function (l) {
        var om = new T.Group(); om.position.set(l * 0.26, 1.4, 0); gg.add(om);
        var b = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.55, 6), colete); b.position.y = -0.27; om.add(b);
        return om;
      });
      g.add(gg); self.listaGandulas.push({ g: gg, bracos: bracos, joga: 0 });
    });
  };


  // ===================== juiz e bandeirinhas =====================
  // o simulador manda a posição deles no fim de cada quadro (ver EXTRAS no sim.js); jogo antigo não tem, e eles somem
  function boneco3D(T, cores) {
    var gg = new T.Group(), corpo = new T.Group(); gg.add(corpo);
    var mCam = new T.MeshStandardMaterial({ color: cores.camisa, roughness: 0.6 });
    var mDet = new T.MeshStandardMaterial({ color: cores.detalhe, roughness: 0.6 });
    var mCal = new T.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.8 });
    var mPele = new T.MeshStandardMaterial({ color: cores.pele, roughness: 0.8 });
    var pernas = [-1, 1].map(function (l) {
      var q = new T.Group(); q.position.set(l * 0.11, 0.92, 0); corpo.add(q);
      var coxa = new T.Mesh(new T.CylinderGeometry(0.085, 0.075, 0.45, 8), mCal); coxa.position.y = -0.22; q.add(coxa);
      var jo = new T.Group(); jo.position.y = -0.45; q.add(jo);
      var can = new T.Mesh(new T.CylinderGeometry(0.07, 0.055, 0.45, 8), mCal); can.position.y = -0.22; jo.add(can);
      var pe = new T.Mesh(new T.BoxGeometry(0.1, 0.07, 0.24), mCal); pe.position.set(0, -0.45, 0.05); jo.add(pe);
      coxa.castShadow = can.castShadow = true;
      return { quadril: q, joelho: jo };
    });
    var tronco = new T.Mesh(new T.CylinderGeometry(0.21, 0.17, 0.62, 10), mCam); tronco.position.y = 1.22; tronco.castShadow = true; corpo.add(tronco);
    var gola = new T.Mesh(new T.CylinderGeometry(0.1, 0.12, 0.06, 10), mDet); gola.position.y = 1.55; corpo.add(gola);
    var cab = new T.Mesh(new T.SphereGeometry(0.13, 12, 10), mPele); cab.position.y = 1.7; cab.castShadow = true; corpo.add(cab);
    var bracos = [-1, 1].map(function (l) {
      var om = new T.Group(); om.position.set(l * 0.26, 1.48, 0); corpo.add(om);
      var b = new T.Mesh(new T.CylinderGeometry(0.055, 0.05, 0.3, 6), mDet); b.position.y = -0.15; om.add(b);
      var co = new T.Group(); co.position.y = -0.3; om.add(co);
      var a = new T.Mesh(new T.CylinderGeometry(0.045, 0.04, 0.28, 6), mPele); a.position.y = -0.14; co.add(a);
      var mao = new T.Group(); mao.position.y = -0.3; co.add(mao);
      return { ombro: om, cotovelo: co, mao: mao, lado: l };
    });
    return { g: gg, corpo: corpo, pernas: pernas, bracos: bracos, fase: Math.random() * 6, x: 0, z: 0, vel: 0, dir: 0 };
  }
  Visao3D.prototype.arbitragem = function (g, info) {
    var T = this.T, C = this.C, MW = C.w / 2, MH = C.h / 2, hc = this.hc;
    this.oficiais = null; this.quarto = null;
    if (!info.idxExtras || !info.extras) return; // jogo gravado antes do juiz
    var ix = {}; info.extras.forEach(function (nome, i) { ix[nome] = info.idxExtras + i; });
    var BGa = bonecoGLB();
    if (BGa && BGa.tipo === 'atleta' && this.arbitragemAtleta) { try { this.arbitragemAtleta(g, info, ix, BGa);
      // quarto árbitro na linha do meio, com a placa da substituição (sem ele o jogo segue igual)
      if (this.montarQuarto) { try { this.montarQuarto(g, BGa); } catch (e2) { this.quarto = null; if (raiz.console) console.warn('quarto árbitro falhou', e2); } }
      return; } catch (e) { if (raiz.console) console.warn('trio 3D novo falhou, usando o simples', e); } }
    var juiz = boneco3D(T, { camisa: hc ? 0xffffff : 0x111111, detalhe: hc ? 0xffffff : 0xfacc15, pele: 0xc68642 });
    g.add(juiz.g);
    // cartão na mão direita (aparece só quando o juiz mostra)
    var mCart = new T.MeshBasicMaterial({ color: 0xfacc15, side: T.DoubleSide });
    var cart = new T.Mesh(new T.PlaneGeometry(0.16, 0.23), mCart); cart.position.set(0, -0.06, 0.03); cart.visible = false;
    juiz.bracos[1].mao.add(cart); juiz.cartao = cart; juiz.mCart = mCart;
    // apito no pescoço
    var ap = new T.Mesh(new T.SphereGeometry(0.03, 6, 6), new T.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.7, roughness: 0.3 }));
    ap.position.set(0, 1.42, 0.17); juiz.corpo.add(ap);
    var self = this, ass = [0, 1].map(function (k) {
      var a = boneco3D(T, { camisa: hc ? 0xffffff : 0x111111, detalhe: hc ? 0xffffff : 0xfacc15, pele: k ? 0x8d5524 : 0xe0ac69 });
      // bandeira quadriculada vermelha e amarela na mão direita
      var cv = document.createElement('canvas'); cv.width = cv.height = 32; var x = cv.getContext('2d');
      for (var a1 = 0; a1 < 4; a1++) for (var b1 = 0; b1 < 4; b1++) { x.fillStyle = (a1 + b1) % 2 ? '#facc15' : '#dc2626'; x.fillRect(a1 * 8, b1 * 8, 8, 8); }
      var haste = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.6, 6), new T.MeshStandardMaterial({ color: 0x222222 }));
      haste.position.y = -0.22; haste.rotation.x = 0;
      var pano = new T.Mesh(new T.PlaneGeometry(0.34, 0.26), new T.MeshBasicMaterial({ map: self.texturaCanvas(cv), side: T.DoubleSide }));
      pano.position.set(0, -0.38, 0.17); pano.rotation.y = Math.PI / 2;
      var band = new T.Group(); band.add(haste); band.add(pano); a.bracos[1].mao.add(band); a.bandeira = band; a.pano = pano;
      a.z = (k === 0 ? -1 : 1) * (MH + 1.1); a.g.position.set(0, 0, a.z);
      g.add(a.g); return a;
    });
    this.oficiais = { ix: ix, juiz: juiz, ass: ass, cartaoAnt: 0, cabeceioAnt: -1 };
  };
  // pernas e braços de quem corre (juiz e bandeirinhas)
  function andarOficial(O, dt, calmo) {
    var v = O.vel, corre = Math.min(1, v / 6), A = calmo || v < 0.3 ? 0 : 0.2 + corre * 0.7;
    O.fase += dt * (4 + v * 1.3);
    var s = Math.sin(O.fase), c = Math.cos(O.fase);
    O.pernas[0].quadril.rotation.x = -s * A; O.pernas[1].quadril.rotation.x = s * A;
    O.pernas[0].joelho.rotation.x = Math.max(0, c) * A * 1.3; O.pernas[1].joelho.rotation.x = Math.max(0, -c) * A * 1.3;
    O.corpo.position.y = calmo ? 0 : Math.abs(s) * 0.05 * corre;
    O.bracos[0].ombro.rotation.x = s * A * 0.8; O.bracos[1].ombro.rotation.x = -s * A * 0.8;
    O.bracos.forEach(function (b) { b.ombro.rotation.z = b.lado * 0.08; b.cotovelo.rotation.x = -0.3 - corre * 0.8; });
  }
  Visao3D.prototype.desenharOficiais = function (fA, fB, alfa, dt, calmo, bx, by) {
    var O = this.oficiais; if (!O) return null;
    if (O.modelo) return this.desenharOficiaisAtleta(fA, fB, alfa, dt, calmo, bx, by);
    var ix = O.ix, T = this.T, C = this.C, MW = C.w / 2, MH = C.h / 2;
    if (fB.length <= ix.cabeceio) { O.juiz.g.visible = false; O.ass[0].g.visible = O.ass[1].g.visible = false; return null; }
    var E = function (f, nome) { return f[ix[nome]]; };
    fA = fA && fA.length > ix.cabeceio ? fA : fB;
    // juiz: corre na diagonal, olha pra bola; mostra o cartão com o braço lá em cima
    var J = O.juiz, x = lerp(E(fA, 'arbX'), E(fB, 'arbX'), alfa), z = lerp(E(fA, 'arbY'), E(fB, 'arbY'), alfa);
    var v = Math.sqrt(Math.pow(E(fB, 'arbX') - E(fA, 'arbX'), 2) + Math.pow(E(fB, 'arbY') - E(fA, 'arbY'), 2)) * 10;
    J.vel = lerp(J.vel, v, 1 - Math.exp(-dt * 8)); J.g.visible = true; J.g.position.set(x, 0, z);
    var cartao = E(fB, 'cartao'), alvoDir = Math.atan2(bx - x, by - z);
    var dd = alvoDir - J.dir; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2; J.dir += dd * (1 - Math.exp(-dt * 6));
    J.g.rotation.y = J.dir;
    andarOficial(J, dt, calmo);
    J.cartao.visible = cartao > 0;
    if (cartao > 0) {
      J.mCart.color.setHex(cartao === 2 ? 0xdc2626 : 0xfacc15);
      var b = J.bracos[1]; b.ombro.rotation.x = -2.95; b.ombro.rotation.z = 0.05; b.cotovelo.rotation.x = 0;
    }
    // bandeirinhas: correm na linha do penúltimo zagueiro, de frente pro campo; bandeira pra cima no impedimento,
    // apontada pro escanteio quando a bola sai pela linha de fundo
    for (var k = 0; k < 2; k++) {
      var A = O.ass[k], ax = lerp(E(fA, k ? 'ass1X' : 'ass0X'), E(fB, k ? 'ass1X' : 'ass0X'), alfa);
      A.vel = lerp(A.vel, Math.abs(E(fB, k ? 'ass1X' : 'ass0X') - E(fA, k ? 'ass1X' : 'ass0X')) * 10, 1 - Math.exp(-dt * 8));
      A.g.visible = true; A.g.position.set(ax, 0, A.z);
      var band = E(fB, k ? 'bandeira1' : 'bandeira0'), frente = k === 0 ? 0 : Math.PI; // olha pro meio do campo
      var lado = k === 0 ? 1 : -1, cantoX = lado * MW;
      var alvoA = band === 2 ? Math.atan2(cantoX - ax, -A.z * 0.15) : frente;
      var d2 = alvoA - A.dir; while (d2 > Math.PI) d2 -= Math.PI * 2; while (d2 < -Math.PI) d2 += Math.PI * 2;
      A.dir += d2 * (1 - Math.exp(-dt * 6)); A.g.rotation.y = A.dir;
      andarOficial(A, dt, calmo);
      var br = A.bracos[1];
      if (band === 1) { br.ombro.rotation.x = -3.0; br.ombro.rotation.z = 0; br.cotovelo.rotation.x = 0; }
      else if (band === 2) { br.ombro.rotation.x = -1.2; br.ombro.rotation.z = 0; br.cotovelo.rotation.x = 0; }
      else { br.ombro.rotation.x = Math.min(br.ombro.rotation.x, 0.1); }
      A.pano.rotation.z = calmo ? 0 : Math.sin(this.tempo * 9 + k) * (band ? 0.35 : 0.08);
    }
    return { cartao: cartao, reinicio: E(fB, 'reinicio'), lateral: E(fB, 'lateral'), cabeceio: E(fB, 'cabeceio'), periodo: E(fB, 'periodo'), expulsos: E(fB, 'expulsos') };
  };
  // aponta um osso do boneco (braço) pra uma direção do mundo, por cima da animação
  var _qa = null, _qb = null, _va = null, _vb = null, _vc = null;
  function apontarOsso(T, osso, filho, dirMundo) {
    if (!osso || !filho) return;
    if (!_qa) { _qa = new T.Quaternion(); _qb = new T.Quaternion(); _va = new T.Vector3(); _vb = new T.Vector3(); _vc = new T.Vector3(); }
    osso.updateWorldMatrix(true, true);
    osso.getWorldPosition(_va); filho.getWorldPosition(_vb);
    _vc.subVectors(_vb, _va); if (_vc.lengthSq() < 1e-8) return; _vc.normalize();
    var R = _qb.setFromUnitVectors(_vc, dirMundo);
    osso.parent.getWorldQuaternion(_qa);
    var P = _qa.clone(), Pinv = _qa.clone().invert();
    osso.quaternion.copy(Pinv.multiply(R).multiply(P).multiply(osso.quaternion));
  }
  // lateral: quem cobra segura a bola com as duas mãos acima da cabeça
  Visao3D.prototype.poseLateral = function (J, k) {
    var T = this.T; k = Math.max(0, Math.min(1, k || 0));
    var e = k * k * (3 - 2 * k); // começa devagar, solta rápido e termina macio
    if (!J.animado) {
      J.bracos.forEach(function (b) { b.ombro.rotation.x = -2.75 + e * 1.4; b.ombro.rotation.z = -b.lado * 0.12; b.cotovelo.rotation.x = -0.9 * (1 - e); });
      J.cabeca.rotation.x = -0.15; return;
    }
    if (!J.ossosBraco) return;
    J.raiz.updateMatrixWorld(true);
    var frente = new T.Vector3(Math.sin(J.dir), 0, Math.cos(J.dir));
    // de braço pra cima com a bola atrás da cabeça até os braços esticados pra frente, um pouco acima do ombro
    var cima = new T.Vector3(0, 1, 0).addScaledVector(frente, -0.25 + e * 1.15).normalize();
    var ante = new T.Vector3(0, 0.55 - e * 0.35, 0).addScaledVector(frente, -0.85 + e * 1.85).normalize();
    ['L', 'R'].forEach(function (l) {
      var o = J.ossosBraco[l]; if (!o) return;
      apontarOsso(T, o.braco, o.antebraco, cima);
      apontarOsso(T, o.antebraco, o.mao, ante);
    });
  };

  Visao3D.prototype.desenhar = function (fA, fB, alfa, dt) {
    if (!fB || !this.info) return;
    var T = this.T, n = this.info.n, C = this.C, MW = C.w / 2, MH = C.h / 2, esc = C.w / 105, pref = this.ctx.pref(), calmo = pref.menosMov;
    fA = fA || fB;
    this.tempo += dt;
    var donoB = fB[4], carregador = donoB <= -2 ? -donoB - 2 : -1;
    if (this.jog[0] && this.jog[0].animado && fB !== this._ultimoFB) { this._ultimoFB = fB; this.lances(fA, fB, MW); }
    var bx = lerp(fA[1], fB[1], alfa), by = lerp(fA[2], fB[2], alfa), bz = lerp(fA[3], fB[3], alfa);
    var vgol = this.vooNoGol ? this.vooNoGol(fA, fB, alfa, dt, bx, by, bz) : null; // gol: a bola segue até a rede
    if (vgol) { bx = vgol[0]; by = vgol[1]; bz = vgol[2]; }
    if (this.animarRede) this.animarRede(dt);
    this.bolaPos = this.bolaPos || new T.Vector3(); this.bolaPos.set(bx, bz, by);
    var ext = this.desenharOficiais(fA, fB, alfa, dt, calmo, bx, by);
    this.extAtual = ext;
    if (this.quarto && this.desenharQuarto) { try { this.desenharQuarto(dt, calmo); } catch (e) { this.quarto = null; } }
    if (ext && this.jog[0] && this.jog[0].atleta) {
      // cartão sem a falta vista: o mais perto da bola cai e levanta. Só com a bola parada: no cartão depois da vantagem
      // o jogo segue, e antes quem estava com a bola caía no chão enquanto a bola continuava rolando
      if (ext.cartao > 0 && !(this._cartaoAnt > 0) && !(this.tempo - (this.faltaVista || -99) < 5) && ext.reinicio > 0 && donoB < 0) {
        var melhor = -1, dm = 3.5;
        for (var q2 = 0; q2 < n * 2; q2++) { var kq = 5 + q2 * 2, dq = Math.sqrt(Math.pow(fB[kq] - bx, 2) + Math.pow(fB[kq + 1] - by, 2)); if (dq < dm && q2 !== carregador) { dm = dq; melhor = q2; } }
        if (melhor >= 0 && !this.jog[melhor].especial) this.tocarUmaVez(this.jog[melhor], 'derrubado', 'levantar', 0);
      }
      this._cartaoAnt = ext.cartao;
    }
    // regras 4: o quadro diz quem começou uma finta (campo depois dos extras): a finta aparece desde o começo, mesmo a que dá errado
    var ixF = this.info && this.info.idxExtras && this.info.extras ? this.info.idxExtras + this.info.extras.length : -1;
    var fiB = ixF > 0 && fB.length > ixF ? fB[ixF] : -1;
    if (fiB !== this._fintaAnt) {
      this._fintaAnt = fiB;
      if (fiB >= 0 && this.jog[0] && (this.jog[0].atleta || this.jog[0].animado)) {
        var iF = Math.floor(fiB / 32), tF = (raiz.LigaSim && raiz.LigaSim.TIPOS_FINTA || [])[fiB % 32] || 'corte', alvoF = -1, dF = 4;
        var tmF = iF < n ? 0 : 1;
        for (var qf = 0; qf < n * 2; qf++) { if ((qf < n ? 0 : 1) === tmF) continue; var dqf = Math.sqrt(Math.pow(fB[5 + qf * 2] - fB[5 + iF * 2], 2) + Math.pow(fB[6 + qf * 2] - fB[6 + iF * 2], 2)); if (dqf < dF) { dF = dqf; alvoF = qf; } }
        if (tF !== 'corte' && tF !== 'arrancada') {
          this.finta(iF, alvoF, tF, true);
          if (this.lanceGF) this.lanceGF({ tipo: 'finta_inicio', idx: iF, tipoDrible: tF, k: fB[0] });
        }
      }
    }
    if (ext && ext.cabeceio !== this._cabAnt) { // quem cabeceou pula (o boneco novo toca o salto)
      this._cabAnt = ext.cabeceio;
      var Jh = ext.cabeceio >= 0 ? this.jog[ext.cabeceio] : null;
      if (Jh && Jh.animado && !Jh.mergulho && !Jh.especial) { this.tocarUmaVez(Jh, 'cabeceio'); Jh.esperaPulo = 1.5; }
      else if (Jh) Jh.pulo = 0.45;
    }
    for (var i = 0; i < n * 2; i++) {
      var k = 5 + i * 2, J = this.jog[i];
      var x = lerp(fA[k], fB[k], alfa), y = lerp(fA[k + 1], fB[k + 1], alfa);
      var vx = (fB[k] - fA[k]) * 10, vy = (fB[k + 1] - fA[k + 1]) * 10, v = Math.sqrt(vx * vx + vy * vy);
      J.vel = lerp(J.vel, v, 1 - Math.exp(-dt * 6)); // troca de passo mais suave (parado, trote, pique)
      J.g.position.set(x, 0, y);
      // pra onde olha: correndo, pra frente; parado, pra bola
      var alvoDir = v > 0.6 ? Math.atan2(vx, vy) : Math.atan2(bx - x, by - y);
      var dd = alvoDir - J.dir; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      J.dir += dd * (1 - Math.exp(-dt * 6));
      J.raiz.rotation.y = J.dir;
      var lateral = ext && ext.lateral === i && carregador !== i;
      if (!lateral && J.lateralAnt && !calmo) { J.arremesso = 0.32; if (J.atleta && this.gfLance(J, 'lateral', { semente: i }, { peso: 0.85 })) J.arremesso = 0; } // soltou a bola do lateral: os braços vão pra frente
      J.lateralAnt = lateral;
      // marcação: quem está colado no dono da bola, do outro time, abaixa o corpo e encara (sem correr de costas)
      var marcando = donoB >= 0 && donoB !== i && (donoB < n) !== (i < n) && i !== 0 && i !== n && v < 4.5 &&
        Math.sqrt(Math.pow(fB[5 + donoB * 2] - fB[k], 2) + Math.pow(fB[6 + donoB * 2] - fB[k + 1], 2)) < 2.4;
      J.marcaPeso = lerp(J.marcaPeso || 0, marcando ? 1 : 0, 1 - Math.exp(-dt * 6));
      if (marcando) { var adir = Math.atan2(fB[5 + donoB * 2] - x, fB[6 + donoB * 2] - y), ddm = adir - J.dir; while (ddm > Math.PI) ddm -= Math.PI * 2; while (ddm < -Math.PI) ddm += Math.PI * 2; J.dir += ddm * (1 - Math.exp(-dt * 5)); J.raiz.rotation.y = J.dir; }
      this.animar(J, dt, calmo, i === carregador && !lateral, i === donoB);
      if (J.placa && J.placaDestaque) J.placa.visible = J.placaFixa || i === donoB || i === carregador;
      if (lateral) this.poseLateral(J, 0);
      else if (J.arremesso > 0) { J.arremesso = Math.max(0, J.arremesso - dt); this.poseLateral(J, 1 - J.arremesso / 0.32); }
      if (!J.animado && J.pulo > 0) { J.pulo = Math.max(0, J.pulo - dt); J.corpo.position.y += Math.sin((1 - J.pulo / 0.45) * Math.PI) * 0.45; J.cabeca.rotation.x = -0.35; }
      if (J.finta && i !== 0 && i !== n) this.animarFinta(J, dt, calmo);
      if (i === 0 || i === n) { // goleiro: mergulha pro lado da bola e fica caído no canto um instante
        var est = fB[5 + n * 4 + (i === 0 ? 0 : 1)] || 0, lado = est > 0 ? 1 : est < 0 ? -1 : 0;
        var alvoRol = Math.abs(est) === 1 ? lado * 1.2 : Math.abs(est) === 2 ? lado * 1.45 : 0;
        var alvoAlt = Math.abs(est) === 1 ? 0.45 : Math.abs(est) === 2 ? 0.12 : 0;
        if (calmo) { J.g.rotation.x = alvoRol; J.g.position.y = 0; }
        else {
          J.rol = lerp(J.rol || 0, alvoRol, 1 - Math.exp(-dt * (alvoRol ? 14 : 5)));
          J.alt = lerp(J.alt || 0, alvoAlt, 1 - Math.exp(-dt * 10));
          J.g.rotation.x = J.rol; J.g.position.y = J.alt;
        }
      }
      var alvoM = donoB === i || carregador === i ? 1.35 : 1; J.marcaEsc = lerp(J.marcaEsc || 1, alvoM, 1 - Math.exp(-dt * 10)); J.marcador.scale.setScalar(J.marcaEsc); // a marca no chão cresce e encolhe sem pulo
    }
    // gandula que está jogando a bola levanta os braços
    var gd = fB[5 + n * 4 + 2];
    for (var q = 0; this.listaGandulas && q < this.listaGandulas.length; q++) {
      var G = this.listaGandulas[q], alvoB = gd === q ? -2.6 : 0;
      G.joga = lerp(G.joga, alvoB, 1 - Math.exp(-dt * 9));
      G.bracos[0].rotation.x = G.joga; G.bracos[1].rotation.x = G.joga;
      // bola reserva no chão, do lado do gandula: é ela que ele pega e joga (a bola não surge do nada); depois aparece outra
      if (!G.reserva && this.bola) { G.reserva = new T.Mesh(this.bola.geometry, this.bola.material); G.reserva.position.set(0.5, this.raioBola, 0.15); G.g.add(G.reserva); }
      if (G.reserva) { if (gd === q) G.reservaVolta = this.tempo + 2.5; G.reserva.visible = gd !== q && !(this.tempo < (G.reservaVolta || 0)); }
    }
    // bola (na mão do cobrador quando ele busca e traz)
    var raio = this.raioBola;
    this.bola.position.set(bx, raio + bz, by);
    if (this.semBolaAte) { var some = this.tempo < this.semBolaAte && !(gd >= 0); this.bola.visible = !some; this.sombra.visible = !some; if (!some) this.semBolaAte = 0; }
    if (carregador < 0) { this.bola.rotation.x += (fB[2] - fA[2]) * 1.2; this.bola.rotation.z -= (fB[1] - fA[1]) * 1.2; }
    this.sombra.position.set(bx, 0.025, by); this.sombra.scale.setScalar(0.9 + bz * 0.3);
    var velBola = Math.sqrt(Math.pow(fB[1] - fA[1], 2) + Math.pow(fB[2] - fA[2], 2)) * 10;
    if (velBola < 45) { this.velBolaAnt = [(fB[1] - fA[1]) * 10, (fB[3] - fA[3]) * 10, (fB[2] - fA[2]) * 10]; this.bolaPosAnt = [bx, bz, by]; }
    if (this.vibraTrave) {
      var vt = this.vibraTrave; vt.t += dt;
      var amp = calmo ? 0 : 0.045 * Math.exp(-vt.t * 5) * Math.sin(vt.t * 55);
      vt.p.m.position.copy(vt.p.base); if (vt.p.trav) vt.p.m.position.y += amp; else vt.p.m.position.x += amp;
      if (vt.t > 0.9) { vt.p.m.position.copy(vt.p.base); this.vibraTrave = null; }
    }
    if (this.faixaImp && this.faixaImp.visible) {
      var resta = this.impAte - this.tempo;
      this.faixaImp.material.opacity = resta <= 0 ? 0 : Math.min(0.85, resta / 0.6, (4.5 - resta) / 0.3 + 0.1);
      if (resta <= 0) this.faixaImp.visible = false;
    }
    if (this.voo && this.bolaFora) {
      var vo = this.voo, bf = this.bolaFora; vo.t += dt;
      bf.position.x += vo.vx * dt; bf.position.z += vo.vz * dt; bf.position.y += vo.vy * dt; vo.vy -= 9.8 * dt;
      if (bf.position.y < this.raioBola) { bf.position.y = this.raioBola; vo.vy = vo.quicou ? 0 : -vo.vy * 0.45; vo.vx *= 0.6; vo.vz *= 0.6; vo.quicou = true; }
      // passou da placa: cai na arquibancada e some no meio da torcida
      if (vo.t > 2.6 || Math.abs(bf.position.x) > MW + 22 || Math.abs(bf.position.z) > MH + 22) { bf.visible = false; this.voo = null; }
    }
    this.histBola.unshift([bx, raio + bz, by]); if (this.histBola.length > 14) this.histBola.pop();
    for (var r = 0; r < this.rastro.length; r++) {
      var h = this.histBola[(r + 1) * 2], m = this.rastro[r];
      if (h && velBola > 13 && !calmo) { m.position.set(h[0], h[1], h[2]); m.material.opacity = 0.32 - r * 0.05; } else m.material.opacity = 0;
    }
    // torcida, bandeiras, placas e refletores
    this.festa = Math.max(0, this.festa - dt);
    if (this.povo && !calmo) this.animarTorcida();
    if (this.panos && !calmo) this.animarPanos();
    if (this.texLed && !calmo) this.texLed.offset.x = (this.tempo * 0.03) % 1;
    if (this.confete.visible) this.animarConfete(dt);
    for (var b = 0; this.brilhos && b < this.brilhos.length; b++) this.brilhos[b].material.opacity = 0.8 + Math.sin(this.tempo * 3 + b) * 0.04 + (this.festa > 0 ? 0.15 : 0);
    if (this.cvTelao && this.ctx.placar) { var p = this.ctx.placar(); this.atualizarTelao(p.texto, p.sub); }
    this.camera3D(fA, fB, bx, by, dt, esc, MW, MH, n, carregador);
    this.ajustarQualidade();
    if (this.composer && !pref.contraste && !this.semBrilho) this.composer.render(dt); else this.renderer.render(this.cena, this.camera);
  };
  // computador mais fraco: se a tela ficar abaixo de uns 40 quadros por segundo por uns segundos, alivia sozinho,
  // um degrau por vez (resolução, depois o brilho, depois as sombras), pra correr liso. Só alivia, nunca muda o jogo.
  Visao3D.prototype.ajustarQualidade = function () {
    var agora = (raiz.performance && raiz.performance.now) ? raiz.performance.now() : Date.now();
    var q = this.qual || (this.qual = { ult: agora, media: 16, lentos: 0, nivel: 0, inicio: agora });
    var d = agora - q.ult; q.ult = agora;
    if (d <= 0 || d > 250 || agora - q.inicio < 3000 || (raiz.document && raiz.document.hidden)) return; // aba escondida ou carregando: não conta
    q.media = q.media * 0.95 + d * 0.05;
    q.lentos = q.media > 25 ? q.lentos + 1 : 0;
    if (q.lentos < 120 || q.nivel >= 4) return;
    q.lentos = 0; q.nivel++;
    var R = this.renderer, pr = R.getPixelRatio ? R.getPixelRatio() : 1;
    if (q.nivel === 1) R.setPixelRatio(Math.min(pr, 1));
    else if (q.nivel === 2) this.semBrilho = true;
    else if (q.nivel === 3) { if (R.shadowMap) { R.shadowMap.enabled = false; this.cena.traverse(function (o) { if (o.material) o.material.needsUpdate = true; }); } }
    else R.setPixelRatio(0.75);
    if (this.composer && this.composer.setPixelRatio) this.composer.setPixelRatio(R.getPixelRatio());
    if (this.ctx.avisoQualidade) this.ctx.avisoQualidade(q.nivel);
  };

  Visao3D.prototype.animar = function (J, dt, calmo, carregando, comBola) {
    if (J.atleta) return this.animarAtleta(J, dt, calmo, carregando, comBola);
    if (J.animado) return this.animarModelo(J, dt, calmo, carregando, comBola);
    var v = J.vel, corre = clamp(v / 7, 0, 1);
    J.fase += dt * (4 + v * 1.25);
    var A = calmo ? 0 : 0.15 + corre * 0.75, s = Math.sin(J.fase), c = Math.cos(J.fase);
    if (v < 0.25) A = 0;
    J.pernas[0].quadril.rotation.x = -s * A; J.pernas[1].quadril.rotation.x = s * A;
    J.pernas[0].joelho.rotation.x = Math.max(0, c) * A * 1.4; J.pernas[1].joelho.rotation.x = Math.max(0, -c) * A * 1.4;
    var pulo = calmo ? 0 : Math.abs(s) * 0.06 * corre;
    J.corpo.position.y = pulo - (A > 0 ? 0.02 * corre : 0);
    J.corpo.rotation.x = calmo ? 0 : corre * 0.18;
    if (carregando) { // braços pra frente segurando a bola
      J.bracos.forEach(function (b) { b.ombro.rotation.x = -1.15; b.ombro.rotation.z = -b.lado * 0.25; b.cotovelo.rotation.x = -0.35; });
    } else if (J.goleiro && v < 0.8) { // goleiro pronto, braços abertos
      J.bracos.forEach(function (b) { b.ombro.rotation.x = -0.35; b.ombro.rotation.z = b.lado * 0.55; b.cotovelo.rotation.x = -0.5; });
    } else {
      J.bracos[0].ombro.rotation.x = s * A * 0.9; J.bracos[1].ombro.rotation.x = -s * A * 0.9;
      J.bracos.forEach(function (b) { b.ombro.rotation.z = b.lado * 0.1; b.cotovelo.rotation.x = -0.25 - corre * 0.9; });
    }
    if (this.festa > 0 && this.festaTime >= 0) { // quem fez o gol comemora, braço pra cima
      var meu = (this.jog.indexOf(J) < this.info.n ? 0 : 1) === this.festaTime;
      if (meu && !calmo) { J.bracos.forEach(function (b) { b.ombro.rotation.x = -2.6; b.ombro.rotation.z = b.lado * 0.3; b.cotovelo.rotation.x = 0; }); }
    }
    J.cabeca.rotation.x = comBola ? 0.25 : 0;
  };

  Visao3D.prototype.animarTorcida = function () {
    var base = this.povoBase, d = this.dummy, t = this.tempo, festa = this.festa, ft = this.festaTime, tensao = this.tensao || 0;
    var com = festa > 0, mexeBraco = com || this.bracosErguidos;
    // atualiza um pedaço por quadro pra não pesar (no gol, tudo)
    var partes = com || tensao > 0 || this.bracosErguidos ? 1 : 3;
    var lote = Math.ceil(base.length / partes), ini = (this.loteTorcida = ((this.loteTorcida || 0) + 1) % partes) * lote;
    for (var i = ini; i < Math.min(base.length, ini + lote); i++) {
      var b = base[i], amp = b.anima ? 0.025 : 0, freq = 2.2, sobe = 0;
      var deles = com && b.time === ft;
      if (deles) { amp = 0.3; freq = 9; }
      else if (com) { amp = 0; sobe = -0.04; } // a outra torcida murcha
      if (tensao > 0) sobe = Math.max(sobe, Math.min(1, tensao) * 0.18 * (b.alto < 1 ? 1 : 0.4));
      var y = b.y + sobe + Math.max(0, Math.sin(t * freq + b.fase)) * amp;
      d.rotation.set(0, 0, b.anima && !com ? Math.sin(t * 0.9 + b.fase) * 0.06 : 0);
      d.position.set(b.x, y, b.z); d.scale.set(b.esc, b.esc * b.alto, b.esc); d.updateMatrix(); this.povo.setMatrixAt(i, d.matrix);
      d.rotation.set(0, 0, 0); d.position.y = y + 0.42 * b.esc * b.alto; d.scale.setScalar(b.esc); d.updateMatrix(); this.povoCabeca.setMatrixAt(i, d.matrix);
      if (mexeBraco) {
        if (deles) {
          var hy = y + 0.42 * b.esc * b.alto + 0.18, bal = Math.sin(t * 9 + b.fase) * 0.25;
          for (var lado = -1; lado <= 1; lado += 2) {
            d.position.set(b.x + b.lx * lado * 0.2 * b.esc, hy, b.z + b.lz * lado * 0.2 * b.esc);
            d.rotation.set(0, 0, 0); d.scale.setScalar(b.esc); d.updateMatrix();
            d.rotateOnWorldAxis(new this.T.Vector3(-b.lz, 0, b.lx), lado * (0.25 + bal)); d.updateMatrix();
            this.povoBraco.setMatrixAt(i * 2 + (lado > 0 ? 1 : 0), d.matrix);
          }
        } else { d.scale.setScalar(0); d.updateMatrix(); this.povoBraco.setMatrixAt(i * 2, d.matrix); this.povoBraco.setMatrixAt(i * 2 + 1, d.matrix); }
      }
    }
    this.povo.instanceMatrix.needsUpdate = true; this.povoCabeca.instanceMatrix.needsUpdate = true;
    if (mexeBraco) this.povoBraco.instanceMatrix.needsUpdate = true;
    this.bracosErguidos = com;
    if (tensao > 0) this.tensao = Math.max(0, tensao - 1 / 60);
  };
  Visao3D.prototype.animarPanos = function () {
    for (var p = 0; p < this.panos.length; p++) {
      var P = this.panos[p], arr = P.m.geometry.attributes.position.array;
      for (var i = 0; i < arr.length; i += 3) arr[i + 2] = P.base[i + 2] + Math.sin(this.tempo * 2.5 + P.base[i] * 0.7 + p) * 0.25;
      P.m.geometry.attributes.position.needsUpdate = true;
    }
  };
  Visao3D.prototype.animarConfete = function (dt) {
    var pos = this.confete.geometry.attributes.position.array, vel = this.confeteVel;
    for (var i = 0; i < pos.length; i += 3) {
      vel[i + 1] -= 3.5 * dt; pos[i] += vel[i] * dt; pos[i + 1] += vel[i + 1] * dt; pos[i + 2] += vel[i + 2] * dt;
      if (pos[i + 1] < 0) pos[i + 1] = 0;
    }
    this.confete.geometry.attributes.position.needsUpdate = true;
    if (this.festa <= 0) this.confete.visible = false;
  };

  Visao3D.prototype.camera3D = function (fA, fB, bx, by, dt, esc, MW, MH, n, carregador) {
    var T = this.T, pref = this.ctx.pref(), modo = pref.camera, alvo = new T.Vector3(), pos = new T.Vector3();
    // substituição: a TV corta pro quarto árbitro levantando a placa, com quem sai e quem entra (menos na visão de cima)
    var Q = this.trocaNaTela ? this.trocaNaTela() : null;
    if (Q && modo !== 'cima') {
      var ladoT = Q.fila[0] && Q.fila[0].time === 1 ? 1 : -1;
      pos.set(ladoT * 4.2, 2.3, Q.zLinha - 8.2); alvo.set(ladoT * 0.5, 1.35, Q.zLinha - 0.4);
      if (this.camera.fov !== 28) { this.camera.fov = 28; this.camera.updateProjectionMatrix(); this.atualizarArtes(); }
      if (!this.camTroca) { this.camPos.copy(pos); this.camAlvo.copy(alvo); } // corte seco, como na TV
      else { var k2 = 1 - Math.exp(-dt * 1.5); this.camPos.lerp(pos, k2); this.camAlvo.lerp(alvo, k2); }
      this.camTroca = true;
      this.camera.position.copy(this.camPos); this.camera.lookAt(this.camAlvo);
      return;
    }
    var voltaDaTroca = this.camTroca; this.camTroca = false;
    if (modo === 'cima') {
      var tan = Math.tan(this.camera.fov * Math.PI / 360);
      var h = Math.max((MH + 6) / tan, (MW + 6) / (tan * this.camera.aspect));
      pos.set(0, h, 0.01); alvo.set(0, 0, 0);
    } else if (modo === 'bola') {
      var dono = fB[4] >= 0 ? fB[4] : carregador, tm = dono >= 0 ? (dono < n ? 0 : 1) : -1;
      var ex3 = this.extAtual, seg = ex3 ? ex3.periodo >= 1 : fB[0] >= this.info.totalTicks / 2;
      var dir = tm < 0 ? (this.dirAnt || 1) : ((tm === 0 ? 1 : -1) * (seg ? -1 : 1));
      this.dirAnt = dir;
      pos.set(bx - dir * 13 * esc, 6.5 * Math.max(esc, 0.6), by * 0.85); alvo.set(bx + dir * 9 * esc, 0.8, by * 0.9);
    } else { // transmissão de TV, da arquibancada lateral: "tv" mais perto do lance (padrão), "tvaberta" como era antes
      var aberta = modo === 'tvaberta';
      var cx = clamp(bx * (aberta ? 0.88 : 0.96), -MW * (aberta ? 0.78 : 0.86), MW * (aberta ? 0.78 : 0.86));
      var alt = aberta ? (this.alturaEstadio || 8) * 0.55 + 10 * esc + 3 : (this.alturaEstadio || 8) * 0.5 + 9 * esc + 3;
      pos.set(cx, alt, MH + (aberta ? 24 * esc + 9 : 16 * esc + 7)); alvo.set(cx, 0, aberta ? by * 0.25 : by * 0.85 - 4);
      var zoom = clamp(1 - Math.abs(by) / MH * 0.12, 0.85, 1);
      pos.lerp(alvo, 1 - zoom);
    }
    // a TV de perto usa uma lente mais fechada (zoom), como a transmissão de verdade
    var fov = modo === 'tv' ? 28 : 38;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.atualizarArtes(); }
    var kk = voltaDaTroca ? 1 : 1 - Math.exp(-dt * (pref.menosMov ? 1.2 : 2.6)); // volta pro jogo também em corte seco
    this.camPos.lerp(pos, kk); this.camAlvo.lerp(alvo, kk);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camAlvo);
  };

  raiz.LigaVisao3D = Visao3D;
})(typeof window !== 'undefined' ? window : this);
