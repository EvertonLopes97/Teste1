/*
 * Liga HubLab RP: o lado de fora do estádio (07/12). Fachada com a cor do time e o nome da arena, praça, rua em volta,
 * estacionamentos com carros, árvores e postes de luz. Tudo feito em código (caixas e cilindros), sem modelo baixado,
 * então não tem licença de terceiros. Poucas peças pra placa de vídeo: cada tipo de coisa é uma InstancedMesh só.
 * Uso: LigaEntorno.montar(THREE, grupo, { x, z, altura, cores: [c1, c2], nome, noite, semente, texturaCanvas })
 *   x, z   = metade do tamanho do estádio por fora (até onde vão as arquibancadas e refletores)
 *   altura = altura das arquibancadas (a fachada fica um pouco mais baixa pra não tampar a câmera de TV)
 */
(function (raiz) {
  'use strict';
  function rnd(semente) { var s = 0; String(semente || 'liga').split('').forEach(function (c) { s = (s * 31 + c.charCodeAt(0)) >>> 0; }); s = s || 7;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  var COR = /^#[0-9a-fA-F]{6}$/;
  function hex(c, p) { return COR.test(c || '') ? c : p; }
  var CORES_CARRO = ['#e5e7eb', '#111827', '#9ca3af', '#6b7280', '#b91c1c', '#1d4ed8', '#f8fafc', '#334155', '#7c2d12', '#facc15', '#065f46', '#f97316'];

  function lista(T, geo, mat, n) { var im = new T.InstancedMesh(geo, mat, Math.max(1, n)); im.count = 0; im.receiveShadow = true; return im; }
  function por(im, d, cor) { d.updateMatrix(); im.setMatrixAt(im.count, d.matrix); if (cor && im.setColorAt) im.setColorAt(im.count, cor); im.count++; }

  function montar(T, g, op) {
    op = op || {};
    var R = rnd(op.semente), d = new T.Object3D(), C = new T.Color();
    var X = Math.max(40, op.x || 70), Z = Math.max(30, op.z || 55), alt = Math.max(4, op.altura || 8);
    var c1 = hex(op.cores && op.cores[0], '#1d4ed8'), c2 = hex(op.cores && op.cores[1], '#ffffff');
    var tc = op.texturaCanvas || function (cv) { return new T.CanvasTexture(cv); };
    var raiz3 = new T.Group(); raiz3.name = 'entorno'; g.add(raiz3);
    var ex = op.extras || {}, nEst = ex.estacionamento === undefined ? 1 : Math.max(0, Math.min(2, ex.estacionamento | 0));
    var praca = 6, rua = 10, vaga = nEst === 2 ? 60 : 44; // larguras em metros
    var RX = X + praca, RZ = Z + praca; // começo da rua
    var EX = RX + rua, EZ = RZ + rua;   // começo do estacionamento
    // ---- chão: terreno, praça de concreto e rua ----
    var matChao = new T.MeshStandardMaterial({ color: op.noite ? 0x22331f : 0x4a6b3a, roughness: 1 });
    var chao = new T.Mesh(new T.PlaneGeometry(900, 900, 18, 18), matChao); chao.rotation.x = -Math.PI / 2; chao.position.y = -0.08; chao.receiveShadow = true; raiz3.add(chao);
    var matPraca = new T.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.95 }), matRua = new T.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.9 });
    function plano(mat, x, z, w, h, y) { var m = new T.Mesh(new T.PlaneGeometry(w, h, Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 12))), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; raiz3.add(m); return m; }
    plano(matPraca, 0, 0, 2 * RX, 2 * RZ, -0.04);
    // rua: quatro faixas em volta, com a linha amarela no meio
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 32; var x = cv.getContext('2d');
    x.fillStyle = '#2b2f36'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#facc15'; for (var i = 0; i < 256; i += 64) x.fillRect(i, 15, 36, 2);
    x.fillStyle = '#e5e7eb'; x.fillRect(0, 0, 256, 1.5); x.fillRect(0, 30.5, 256, 1.5);
    var texRua = tc(cv); texRua.wrapS = T.RepeatWrapping;
    function trecho(cx, cz, comp, vertical) {
      var t = texRua.clone(); t.needsUpdate = true; t.wrapS = T.RepeatWrapping; t.repeat.set(comp / 20, 1);
      var m = new T.Mesh(new T.PlaneGeometry(comp, rua, Math.max(1, Math.round(comp / 10)), 1), new T.MeshStandardMaterial({ map: t, roughness: 0.9 }));
      m.rotation.x = -Math.PI / 2; if (vertical) m.rotation.z = Math.PI / 2; m.position.set(cx, -0.02, cz); m.receiveShadow = true; raiz3.add(m);
    }
    trecho(0, RZ + rua / 2, 2 * EX, false); trecho(0, -RZ - rua / 2, 2 * EX, false);
    trecho(RX + rua / 2, 0, 2 * RZ, true); trecho(-RX - rua / 2, 0, 2 * RZ, true);
    // avenida saindo pela entrada principal (atrás do gol do lado +x)
    var av = texRua.clone(); av.needsUpdate = true; av.wrapS = T.RepeatWrapping; av.repeat.set(10, 1);
    var mAv = new T.Mesh(new T.PlaneGeometry(200, rua + 4, 20, 1), new T.MeshStandardMaterial({ map: av, roughness: 0.9 })); mAv.rotation.x = -Math.PI / 2; mAv.position.set(EX + vaga + 100, -0.02, 0); raiz3.add(mAv);

    // ---- estacionamentos: dois atrás dos gols e um no lado de lá (longe da câmera de TV) ----
    var pc = document.createElement('canvas'); pc.width = 256; pc.height = 256; var p = pc.getContext('2d');
    p.fillStyle = '#30353d'; p.fillRect(0, 0, 256, 256); p.strokeStyle = 'rgba(255,255,255,0.85)'; p.lineWidth = 2;
    for (var k = 0; k <= 8; k++) { p.beginPath(); p.moveTo(k * 32, 0); p.lineTo(k * 32, 96); p.moveTo(k * 32, 160); p.lineTo(k * 32, 256); p.stroke(); }
    var texVaga = tc(pc); texVaga.wrapS = texVaga.wrapT = T.RepeatWrapping;
    // estacionamento: 0 = nenhum, 1 = três (atrás dos gols e do lado de lá), 2 = maiores e mais um do lado de cá
    var lotes = !nEst ? [] : [
      { cx: EX + vaga / 2, cz: 0, w: vaga, h: 2 * RZ, giro: true },
      { cx: -EX - vaga / 2, cz: 0, w: vaga, h: 2 * RZ, giro: true },
      { cx: 0, cz: -EZ - vaga / 2, w: 2 * RX, h: vaga, giro: false }
    ];
    if (nEst === 2) lotes.push({ cx: 0, cz: EZ + vaga / 2, w: 2 * RX, h: vaga, giro: false });
    var matCarro = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.4 });
    var matVidro = new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.15, metalness: 0.6 });
    var matPneu = new T.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.9 });
    var caixa = new T.BoxGeometry(1, 1, 1);
    var maxCarros = nEst === 2 ? 1000 : 600, carros = lista(T, caixa, matCarro, maxCarros), vidros = lista(T, caixa, matVidro, maxCarros), pneus = lista(T, caixa, matPneu, maxCarros);
    var nCarros = 0;
    lotes.forEach(function (L) {
      var t = texVaga.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping;
      // uma "faixa" da textura = 8 vagas de 2,6 m por 2 fileiras de 5 m com corredor de 3 m (13 m)
      var compV = L.giro ? L.h : L.w, larV = L.giro ? L.w : L.h;
      t.repeat.set(compV / 20.8, larV / 13);
      var m = plano(new T.MeshStandardMaterial({ map: t, roughness: 0.92 }), L.cx, L.cz, compV, larV, -0.03);
      if (L.giro) m.rotation.z = Math.PI / 2;
      // carros nas vagas
      var nFaixas = Math.floor(larV / 13), nVagas = Math.floor(compV / 2.6);
      for (var f = 0; f < nFaixas; f++) for (var lado = 0; lado < 2; lado++) for (var v = 1; v < nVagas - 1; v++) {
        if (R() > 0.72 || carros.count >= maxCarros) continue;
        var a = -compV / 2 + (v + 0.5) * 2.6, b = -larV / 2 + f * 13 + (lado ? 13 - 2.5 : 2.5);
        var px = L.giro ? L.cx + b : L.cx + a, pz = L.giro ? L.cz + a : L.cz + b, ry = (L.giro ? 0 : Math.PI / 2) + (lado ? Math.PI : 0) + (R() - 0.5) * 0.08;
        C.set(CORES_CARRO[Math.floor(R() * CORES_CARRO.length)]);
        var comp = 4.0 + R() * 0.6, alto = R() < 0.3 ? 1.0 : 0.75; // uns são caminhonete/SUV
        d.rotation.set(0, ry, 0);
        d.position.set(px, 0.32, pz); d.scale.set(comp - 0.2, 0.45, 1.65); por(pneus, d);
        d.position.set(px, 0.42 + alto / 2, pz); d.scale.set(comp, alto, 1.78); por(carros, d, C);
        var tras = (alto > 0.9 ? 0.0 : 0.25);
        d.position.set(px + Math.cos(ry) * -tras, 0.42 + alto + 0.32, pz - Math.sin(ry) * -tras); d.scale.set(comp * (alto > 0.9 ? 0.72 : 0.5), 0.62, 1.6); por(vidros, d);
        nCarros++;
      }
    });
    [carros, vidros, pneus].forEach(function (im) { im.castShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; raiz3.add(im); });

    // ---- fachada: muro em volta com faixa na cor do time e portões no meio de cada lado ----
    var hF = Math.max(4, Math.min(alt * 0.7, 14));
    var matFach = new T.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.85 }), matFaixa = new T.MeshStandardMaterial({ color: c1, roughness: 0.6 });
    var matFaixa2 = new T.MeshStandardMaterial({ color: c2, roughness: 0.6 });
    var paredes = lista(T, caixa, matFach, 40), faixas = lista(T, caixa, matFaixa, 40), faixas2 = lista(T, caixa, matFaixa2, 40);
    function muro(x0, z0, x1, z1) { // trecho reto, com um portão de 10 m no meio
      var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, comp = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0), metade = (comp - 10) / 2;
      [-1, 1].forEach(function (s) {
        var off = s * (5 + metade / 2), px = cx + Math.cos(ry) * off, pz = cz - Math.sin(ry) * off;
        d.rotation.set(0, ry, 0);
        d.position.set(px, hF / 2, pz); d.scale.set(metade, hF, 1.2); por(paredes, d);
        d.position.set(px, hF * 0.72, pz); d.scale.set(metade, hF * 0.16, 1.3); por(faixas, d);
        d.position.set(px, hF * 0.58, pz); d.scale.set(metade, hF * 0.05, 1.3); por(faixas2, d);
      });
      d.rotation.set(0, ry, 0); d.position.set(cx, hF - 0.6, cz); d.scale.set(10.2, 1.2, 1.3); por(faixas, d); // viga em cima do portão
    }
    muro(-X, Z, X, Z); muro(-X, -Z, X, -Z); muro(X, -Z, X, Z); muro(-X, -Z, -X, Z);
    [paredes, faixas, faixas2].forEach(function (im) { im.castShadow = true; im.instanceMatrix.needsUpdate = true; raiz3.add(im); });
    // letreiro da arena na entrada principal (lado +x, de frente pra avenida)
    var nome = String(op.nome || 'ARENA').toUpperCase().slice(0, 28);
    var lc = document.createElement('canvas'); lc.width = 1024; lc.height = 160; var l = lc.getContext('2d');
    l.fillStyle = c1; l.fillRect(0, 0, 1024, 160); l.fillStyle = c2; l.fillRect(0, 136, 1024, 24);
    var tam = 110; do { l.font = '900 ' + tam + 'px "LigaCondensada", Impact, "Arial Black", sans-serif'; } while (l.measureText(nome).width > 960 && --tam > 30);
    l.fillStyle = luz(c1) > 0.6 ? '#111111' : '#ffffff'; l.textAlign = 'center'; l.textBaseline = 'middle'; l.fillText(nome, 512, 72);
    var placa = new T.Mesh(new T.PlaneGeometry(22, 3.4), new T.MeshStandardMaterial({ map: tc(lc), emissiveMap: tc(lc), emissive: 0xffffff, emissiveIntensity: op.noite ? 0.8 : 0.25 }));
    placa.position.set(X + 0.75, hF + 1.9, 0); placa.rotation.y = Math.PI / 2; raiz3.add(placa);
    var costa = new T.Mesh(new T.BoxGeometry(0.4, 3.8, 22.4), matFach); costa.position.set(X + 0.45, hF + 1.9, 0); raiz3.add(costa);

    // ---- centro médico e CT (centro de treinamento), nos cantos de lá, fora dos estacionamentos ----
    var cantoX = EX + vaga / 2, cantoZ = EZ + vaga / 2;
    var matBranco = new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }), matVermelho = new T.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
    var matVidroP = new T.MeshStandardMaterial({ color: 0x7dd3fc, metalness: 0.4, roughness: 0.2 });
    function caixaEm(mat, x, y, z, sx, sy, sz) { var m = new T.Mesh(caixa, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; raiz3.add(m); return m; }
    if (ex.medico) {
      var mx = -cantoX, mz = -cantoZ;
      caixaEm(matBranco, mx, 3.5, mz, 22, 7, 14);
      caixaEm(matVidroP, mx, 3.2, mz + 7.05, 18, 1.6, 0.1); caixaEm(matVidroP, mx + 11.05, 3.2, mz, 0.1, 1.6, 10); // janelas
      caixaEm(matVermelho, mx, 7.08, mz, 8, 0.12, 2.4); caixaEm(matVermelho, mx, 7.08, mz, 2.4, 0.12, 8); // cruz no teto
      caixaEm(matVermelho, mx + 11.06, 5.4, mz, 0.12, 2.6, 0.8); caixaEm(matVermelho, mx + 11.06, 5.4, mz, 0.12, 0.8, 2.6); // cruz na parede
      caixaEm(matVermelho, mx, 5.4, mz + 7.06, 0.8, 2.6, 0.12); caixaEm(matVermelho, mx, 5.4, mz + 7.06, 2.6, 0.8, 0.12);
      caixaEm(matBranco, mx + 5, 1.2, mz + 11, 5.6, 2.2, 2.2); caixaEm(matVermelho, mx + 5, 1.6, mz + 12.12, 5.6, 0.4, 0.05); // ambulância
    }
    if (ex.ct) {
      var tx = cantoX, tz = -cantoZ, pw = Math.min(40, vaga - 4), ph = Math.min(26, vaga * 0.6);
      var gc = document.createElement('canvas'); gc.width = 256; gc.height = 168; var gx = gc.getContext('2d');
      gx.fillStyle = '#15803d'; gx.fillRect(0, 0, 256, 168); gx.fillStyle = '#166534'; for (var fx = 0; fx < 256; fx += 32) gx.fillRect(fx, 0, 16, 168);
      gx.strokeStyle = 'rgba(255,255,255,.9)'; gx.lineWidth = 2; gx.strokeRect(6, 6, 244, 156); gx.beginPath(); gx.moveTo(128, 6); gx.lineTo(128, 162); gx.stroke();
      gx.beginPath(); gx.arc(128, 84, 18, 0, Math.PI * 2); gx.stroke(); gx.strokeRect(6, 54, 26, 60); gx.strokeRect(224, 54, 26, 60);
      var cam = new T.Mesh(new T.PlaneGeometry(pw, ph), new T.MeshStandardMaterial({ map: tc(gc), roughness: 0.95 })); cam.rotation.x = -Math.PI / 2; cam.position.set(tx, 0.02, tz + 4); cam.receiveShadow = true; raiz3.add(cam);
      [-1, 1].forEach(function (s) { caixaEm(matBranco, tx + s * pw * 0.48, 1, tz + 4 - 2.5, 0.12, 2, 0.12); caixaEm(matBranco, tx + s * pw * 0.48, 1, tz + 4 + 2.5, 0.12, 2, 0.12); caixaEm(matBranco, tx + s * pw * 0.48, 2, tz + 4, 0.12, 0.12, 5); }); // golzinhos
      caixaEm(new T.MeshStandardMaterial({ color: c1, roughness: 0.6 }), tx, 2.5, tz - ph / 2 - 3, pw * 0.5, 5, 5); // prédio do CT na cor do time
      caixaEm(matVidroP, tx, 2.8, tz - ph / 2 - 0.45, pw * 0.42, 1.4, 0.1);
    }

    // ---- árvores e postes na beira da rua ----
    var matTronco = new T.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 1 }), matCopa = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    var troncos = lista(T, new T.CylinderGeometry(0.18, 0.26, 1, 6), matTronco, 400), copas = lista(T, new T.IcosahedronGeometry(1, 2), matCopa, 800); // copa redonda (a de 20 faces parecia torta de longe)
    var matPoste = new T.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.6, roughness: 0.4 });
    var matLuz = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: op.noite ? 2.2 : 0.2 });
    var postes = lista(T, new T.CylinderGeometry(0.1, 0.14, 1, 6), matPoste, 200), luzes = lista(T, caixa, matLuz, 200);
    function arvore(px, pz) {
      var h = 2.2 + R() * 1.6, r = 1.6 + R() * 1.2; d.rotation.set(0, R() * 6, 0);
      d.position.set(px, h / 2, pz); d.scale.set(1, h, 1); por(troncos, d);
      C.setHSL(0.27 + R() * 0.08, 0.45 + R() * 0.2, (op.noite ? 0.16 : 0.26) + R() * 0.08);
      d.rotation.set(0, 0, 0); d.position.set(px, h + r * 0.7, pz); d.scale.set(r, r * 1.05, r); por(copas, d, C);
      d.position.set(px + r * 0.35, h + r * 1.25, pz - r * 0.2); d.scale.set(r * 0.7, r * 0.7, r * 0.7); por(copas, d, C); // segunda copa por cima: mais cheia
    }
    function poste(px, pz, ry) {
      d.rotation.set(0, 0, 0); d.position.set(px, 4.5, pz); d.scale.set(1, 9, 1); por(postes, d);
      d.rotation.set(0, ry, 0); d.position.set(px + Math.cos(ry) * 0.9, 9, pz - Math.sin(ry) * 0.9); d.scale.set(1.6, 0.25, 0.5); por(luzes, d);
    }
    var bx = EX + 1.5, bz = EZ + 1.5;
    for (var ax = -bx; ax <= bx; ax += 9) { arvore(ax + R() * 2, bz + 1 + R()); if (Math.abs(ax) < X) arvore(ax + R() * 2, -bz - vaga - 3 - R()); }
    for (var az = -bz + 6; az <= bz - 6; az += 9) { arvore(bx + vaga + 3 + R(), az); arvore(-bx - vaga - 3 - R(), az); }
    for (var ap = -RX; ap <= RX; ap += 24) { poste(ap, RZ + 0.6, -Math.PI / 2); poste(ap, -RZ - 0.6, Math.PI / 2); }
    for (var aq = -RZ + 12; aq <= RZ - 12; aq += 24) { poste(RX + 0.6, aq, Math.PI); poste(-RX - 0.6, aq, 0); }
    // postes dentro dos estacionamentos
    lotes.forEach(function (L) { for (var u = -0.35; u <= 0.36; u += 0.35) { var px = L.giro ? L.cx : L.cx + u * L.w, pz = L.giro ? L.cz + u * L.h : L.cz; poste(px, pz, 0); } });
    [troncos, copas, postes, luzes].forEach(function (im) { im.castShadow = im !== luzes; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; raiz3.add(im); });

    // ---- cidade em volta (23/12): prédios depois dos estacionamentos, mais altos quanto mais longe ----
    if (ex.cidade !== 0) {
      var wc = document.createElement('canvas'); wc.width = 64; wc.height = 128; var wx = wc.getContext('2d');
      wx.fillStyle = '#ffffff'; wx.fillRect(0, 0, 64, 128);
      for (var jy = 6; jy < 124; jy += 12) for (var jx = 5; jx < 60; jx += 14) { wx.fillStyle = R() < (op.noite ? 0.55 : 0.2) ? '#fde68a' : '#475569'; wx.fillRect(jx, jy, 8, 7); }
      var texJan = tc(wc); texJan.wrapS = texJan.wrapT = T.RepeatWrapping;
      var matPredio = new T.MeshStandardMaterial({ map: texJan, emissiveMap: texJan, emissive: op.noite ? 0x8a7a50 : 0x000000, roughness: 0.85 });
      var predios = lista(T, new T.BoxGeometry(1, 1, 1), matPredio, 260), lim = Math.max(EX, EZ) + vaga + 30;
      var CORES_PREDIO = ['#cbd5e1', '#94a3b8', '#e2e8f0', '#a8a29e', '#d6d3d1', '#9ca3af', '#bfdbfe', '#fde68a'];
      for (var bi = 0; bi < 240; bi++) {
        var ang = bi / 240 * Math.PI * 2 + R() * 0.02, dist = lim + R() * 140, fora = (dist - lim) / 140;
        var w = 10 + R() * 16, hP = 8 + R() * 22 + fora * fora * 70 + (R() < 0.08 ? 40 : 0);
        d.rotation.set(0, -ang + (R() - 0.5) * 0.2, 0); d.position.set(Math.cos(ang) * dist * 1.15, hP / 2 - 0.1, Math.sin(ang) * dist); d.scale.set(w, hP, w * (0.7 + R() * 0.6));
        C.set(CORES_PREDIO[Math.floor(R() * CORES_PREDIO.length)]); if (op.noite) C.multiplyScalar(0.45);
        por(predios, d, C);
      }
      predios.castShadow = false; predios.instanceMatrix.needsUpdate = true; if (predios.instanceColor) predios.instanceColor.needsUpdate = true; raiz3.add(predios);
    }

    return { grupo: raiz3, carros: nCarros, limites: { x: EX + vaga, z: EZ + vaga } };
  }
  function luz(h) { var n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; }

  var api = { montar: montar };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaEntorno = api;
})(typeof window !== 'undefined' ? window : null);
