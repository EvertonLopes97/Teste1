/*
 * Liga HubLab RP: a entrevista em 3D (07/12).
 * O jogador entrevistado é o mesmo atleta 3D do campo (uniforme do time, cabelo, e a foto moldada no rosto),
 * na frente do painel de patrocinadores, e o repórter segura um microfone de verdade (cabo, anel de metal,
 * globo de tela e a canopla com a marca) apontado pra boca dele. Quem fala gesticula.
 * Só entra quando o 3D e o atleta já carregaram no jogo; senão a cena desenhada (cena-entrevista.js) segue valendo.
 * Código original deste projeto. Modelos: Quaternius, CC0 (ver TERCEIROS.md).
 */
(function (raiz) {
  'use strict';
  var E = null;

  function pronto() {
    var B = raiz.LIGA_BONECO;
    return !!(raiz.THREE && B && B.tipo === 'atleta' && raiz.LigaVisao3D && raiz.LigaVisao3D.prototype.montarAtleta && !(E && E.falhou));
  }

  // textura da canopla: amarela com a marca, as quatro faces iguais
  function texturaCanopla(T) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var x = cv.getContext('2d');
    var g = x.createLinearGradient(0, 0, 128, 128); g.addColorStop(0, '#fde047'); g.addColorStop(1, '#eab308');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#0b1220'; x.font = '900 44px system-ui, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('HUB', 64, 42); x.fillText('LAB', 64, 90);
    var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
  }
  // tela do globo: trama fina
  function texturaTela(T) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var x = cv.getContext('2d');
    x.fillStyle = '#b8bec8'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#3f4652'; x.lineWidth = 2;
    for (var i = -128; i < 256; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.stroke(); x.beginPath(); x.moveTo(i, 128); x.lineTo(i + 128, 0); x.stroke(); }
    var t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = T.SRGBColorSpace; return t;
  }
  // microfone: o eixo do cabo é o +Y do grupo; o globo fica na ponta
  function montarMicrofone(T) {
    var g = new T.Group();
    var preto = new T.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.45, metalness: 0.2 });
    var metal = new T.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.95 });
    var cabo = new T.Mesh(new T.CylinderGeometry(0.0165, 0.012, 0.2, 20), preto); cabo.position.y = 0.1; g.add(cabo);
    var anel = new T.Mesh(new T.CylinderGeometry(0.02, 0.0175, 0.014, 24), metal); anel.position.y = 0.205; g.add(anel);
    var globo = new T.Mesh(new T.SphereGeometry(0.031, 28, 20), new T.MeshStandardMaterial({ map: texturaTela(T), roughness: 0.4, metalness: 0.85 }));
    globo.position.y = 0.24; g.add(globo);
    var canopla = new T.Mesh(new T.BoxGeometry(0.068, 0.068, 0.068), new T.MeshStandardMaterial({ map: texturaCanopla(T), roughness: 0.5 }));
    canopla.position.y = 0.165; g.add(canopla);
    var ponta = new T.Mesh(new T.CylinderGeometry(0.012, 0.0165, 0.012, 16), metal); ponta.position.y = -0.004; g.add(ponta);
    return g;
  }

  // gira um osso pra que o filho dele aponte pro alvo (no mundo)
  function apontar(T, osso, filho, alvo) {
    if (!osso || !filho || !osso.parent) return;
    osso.updateMatrixWorld(true);
    var po = osso.getWorldPosition(new T.Vector3()), pf = filho.getWorldPosition(new T.Vector3());
    var atual = pf.sub(po).normalize(), quer = alvo.clone().sub(po).normalize();
    if (atual.lengthSq() < 1e-8 || quer.lengthSq() < 1e-8) return;
    var dq = new T.Quaternion().setFromUnitVectors(atual, quer);
    var qW = osso.getWorldQuaternion(new T.Quaternion()), qPai = osso.parent.getWorldQuaternion(new T.Quaternion());
    osso.quaternion.copy(qPai.invert().multiply(dq.multiply(qW)));
    osso.updateMatrixWorld(true);
  }

  function iniciar(W, H) {
    var T = raiz.THREE;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var r;
    try { r = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); }
    catch (e) { E = { falhou: true }; return false; }
    r.setPixelRatio(1); r.setSize(W, H, false); r.outputColorSpace = T.SRGBColorSpace;
    var cena = new T.Scene(); cena.background = new T.Color(0x0f172a);
    var cam = new T.PerspectiveCamera(28, W / H, 0.1, 30);
    cena.add(new T.HemisphereLight(0xffffff, 0x475569, 1.25));
    var chave = new T.DirectionalLight(0xffffff, 2.4); chave.position.set(1.6, 3, 3.2); cena.add(chave);
    var cheia = new T.DirectionalLight(0xdbeafe, 0.9); cheia.position.set(-2.5, 2, 2.4); cena.add(cheia);
    var recorte = new T.DirectionalLight(0xffffff, 1.3); recorte.position.set(0.5, 3, -3); cena.add(recorte);
    // painel de patrocinadores atrás (o mesmo desenho da cena 2D, em alta)
    var pcv = document.createElement('canvas'); pcv.width = 1600; pcv.height = 900;
    var ptex = new T.CanvasTexture(pcv); ptex.colorSpace = T.SRGBColorSpace; ptex.anisotropy = 4;
    var painel = new T.Mesh(new T.PlaneGeometry(6.4, 3.6), new T.MeshStandardMaterial({ map: ptex, roughness: 0.8 }));
    painel.position.set(-0.1, 1.45, -1.15); cena.add(painel);
    var mic = montarMicrofone(T); mic.scale.setScalar(1.25); cena.add(mic); // um pouco maior, pra aparecer bem na TV
    var v = Object.create(raiz.LigaVisao3D.prototype); v.T = T; v.hc = false; v.vitrine = true;
    E = { T: T, cv: cv, r: r, cena: cena, cam: cam, pcv: pcv, ptex: ptex, mic: mic, v: v, chave: '', chavePainel: '', jog: null, rep: null, ultimo: 0, fala: 0, falaRep: 0 };
    return true;
  }

  function montarPessoas(d) {
    var T = E.T, v = E.v, VV = raiz.LigaVisual, B = raiz.LIGA_BONECO;
    var j0 = d.jogador || {};
    var jog = Object.assign({ id: 'entrevistado', nome: 'Jogador', pos: 'MEI', numero: 10 }, j0);
    if (VV) jog.visual = VV.normalizarVisual(jog.visual || {}, jog.id || jog.nome, jog.pos);
    var tm = d.time || {};
    var time = { nome: tm.nome || '', sigla: tm.sigla || '', cores: tm.cores || { primaria: '#1d4ed8', secundaria: '#ffffff' }, uniforme: tm.uniforme || {}, escalacao: [jog] };
    var repJ = { id: 'reporter-' + (d.reporter || ''), nome: d.reporter || 'Repórter', pos: 'MEI', numero: '' };
    if (VV) repJ.visual = VV.normalizarVisual(d.reporterGenero === 'fem' ? { cabelo: 'longo', barba: 'nenhuma', altura: 166 } : { barba: 'nenhuma' }, repJ.id, 'MEI');
    var repT = { nome: 'TV', sigla: '', cores: { primaria: '#1e293b', secundaria: '#1e293b' }, uniforme: {}, escalacao: [repJ] };
    if (!v.geo) v.jogadores(new T.Group(), { n: 0, times: [time, repT] }); // só cria as peças (acessórios)
    v.info = { n: 1, times: [time, repT] };
    [E.jog, E.rep].forEach(function (J) { if (J) { E.cena.remove(J.g); if (J.mixer) J.mixer.stopAllAction(); } });
    var J = v.montarAtleta(null, time, 0, jog, jog.pos === 'GOL', VV, false, B, { semMarcador: true });
    var R = v.montarAtleta(null, repT, 1, repJ, false, VV, false, B, { camisa: '#1e293b', detalhe: '#1e293b', calcao: '#0f172a', meiao: '#0f172a', manga: '#1e293b',
      chuteira: '#111111', padrao: 'lisa', mangaLonga: true, semArte: true, semMarcador: true, semAcessorios: true });
    // o jogador de frente pra câmera, um pouco virado pro repórter; o repórter quase de perfil, olhando pra ele
    J.g.position.set(0.28, 0, 0); J.g.rotation.y = -0.32;
    R.g.position.set(-0.42, 0, 0.3); R.g.rotation.y = 1.78;
    E.cena.add(J.g); E.cena.add(R.g);
    E.jog = J; E.rep = R;
  }

  // boca falando: cada letra da legenda vira uma forma de boca (A, E, I, O, U, M, F, L, S, CH, R, N), na velocidade da fala
  var VISEMA = { a: 'v_A', 'á': 'v_AA', 'à': 'v_A', 'â': 'v_A', 'ã': 'v_A', e: 'v_E', 'é': 'v_E', 'ê': 'v_E', i: 'v_I', 'í': 'v_I', y: 'v_I',
    o: 'v_O', 'ó': 'v_O', 'ô': 'v_O', 'õ': 'v_O', u: 'v_U', 'ú': 'v_U', w: 'v_U', m: 'v_M', b: 'v_M', p: 'v_M', f: 'v_F', v: 'v_F',
    l: 'v_L', t: 'v_L', d: 'v_L', n: 'v_N', s: 'v_S', z: 'v_S', c: 'v_S', 'ç': 'v_S', x: 'v_CH', j: 'v_CH', g: 'v_CH', h: 'v_CH', r: 'v_R', k: 'v_R', q: 'v_R' };
  function boca(P, J, texto, t, fala, dt, sorri) {
    if (!J || !J.expressao) return;
    P.pesos = P.pesos || {}; P.pisca = P.pisca || 0; P.proxPisca = P.proxPisca || (2 + Math.random() * 3);
    var alvo = {}, txt = String(texto || '').toLowerCase().replace(/["“”]/g, '');
    if (fala > 0.05 && txt) {
      var dur = Math.min(8, 2.5 + txt.length * 0.05) - 0.6, pos = t / Math.max(0.5, dur) * txt.length;
      if (pos < txt.length) {
        var i = Math.floor(pos), ch = txt.charAt(i), prox = txt.charAt(i + 1), f = pos - i;
        var a = VISEMA[ch], b = VISEMA[prox];
        if (a) alvo[a] = (alvo[a] || 0) + (1 - f) * 0.9; if (b) alvo[b] = (alvo[b] || 0) + f * 0.9;
        if (/[\s,.!?]/.test(ch)) alvo.v_M = 0.15; // respiro entre palavras
      }
    }
    if (sorri) alvo.e_sorriso = sorri;
    // piscada natural (os dois olhos), a cada 2 a 5 segundos
    P.proxPisca -= dt; if (P.proxPisca <= 0) { P.pisca = 0.16; P.proxPisca = 2 + Math.random() * 3; }
    if (P.pisca > 0) { P.pisca -= dt; var pk = 1 - Math.abs(P.pisca - 0.08) / 0.08; alvo.e_piscaE = alvo.e_piscaD = Math.max(0, pk); }
    var k = 1 - Math.exp(-dt * 22), n;
    for (n in P.pesos) if (!(n in alvo)) alvo[n] = 0;
    for (n in alvo) { var at = P.pesos[n] || 0; P.pesos[n] = n.indexOf('e_pisca') === 0 ? alvo[n] : at + (alvo[n] * (n.charAt(0) === 'v' ? fala : 1) - at) * k; }
    J.expressao(P.pesos);
  }

  // devolve o canvas com o quadro pronto (ou null, e aí a cena 2D é desenhada)
  function quadro(W, H, d) {
    if (!pronto() || (d && d.contraste)) return null;
    if (!E || !E.r) { if (!iniciar(W, H)) return null; }
    var T = E.T;
    try {
      var ES = raiz.LigaEscudo, sg = d.time && d.time.sigla, temUni = !!(ES && ES.imagemDoTime && sg && ['uniforme', 'uniformeCostas', 'uniformeCalcao', 'uniformeMeiao', 'uniformeChuteira'].some(function (k) { return ES.imagemDoTime(sg, k); }));
      var chave = [d.jogador && (d.jogador.id || d.jogador.nome), sg, d.reporter, temUni].join('|'); // a imagem do uniforme pode chegar depois: aí monta de novo
      if (chave !== E.chave) { montarPessoas(d); E.chave = chave; }
      var chP = JSON.stringify((d.patrocinios || []).map(function (p) { return p.placa || p.nome; }));
      if (chP !== E.chavePainel && raiz.LigaCenaEntrevista && raiz.LigaCenaEntrevista.painel) {
        raiz.LigaCenaEntrevista.painel(E.pcv.getContext('2d'), E.pcv.width, E.pcv.height, d); E.ptex.needsUpdate = true; E.chavePainel = chP;
      }
      var J = E.jog, R = E.rep;
      if (J.atleta) J.definirFoto(d.foto || null);
      var agora = (raiz.performance ? raiz.performance.now() : Date.now()) / 1000;
      var dt = E.ultimo ? Math.min(0.05, Math.max(0, agora - E.ultimo)) : 0.016; E.ultimo = agora;
      // quem fala gesticula (mistura suave entre parado e falando)
      E.fala += ((d.quemFala === 'jogador' ? 1 : 0) - E.fala) * (1 - Math.exp(-dt * 4));
      E.falaRep += ((d.quemFala === 'reporter' ? 1 : 0) - E.falaRep) * (1 - Math.exp(-dt * 4));
      [[J, E.fala], [R, E.falaRep * 0.5]].forEach(function (p) {
        var A = p[0].A; if (!A) return;
        if (A.falando) A.falando.setEffectiveWeight(p[1]);
        if (A.parado) A.parado.setEffectiveWeight(1 - p[1]);
        p[0].mixer.update(dt);
      });
      // boca mexendo com a fala e piscando (só no boneco que tem as formas de boca)
      if (d.quemFala !== E.quemFalaAnt) { E.quemFalaAnt = d.quemFala; E.falaT0 = agora; }
      var tf = agora - (E.falaT0 || agora);
      E.bJ = E.bJ || {}; E.bR = E.bR || {};
      boca(E.bJ, J, d.quemFala === 'jogador' ? d.legenda : '', tf, E.fala, dt, d.quemFala === 'jogador' ? 0 : 0.25);
      boca(E.bR, R, d.quemFala === 'reporter' ? d.legenda : '', tf, E.falaRep, dt, 0);
      J.g.updateMatrixWorld(true); R.g.updateMatrixWorld(true);
      // boca do jogador: um pouco à frente do osso da cabeça
      var frente = new T.Vector3(Math.sin(J.g.rotation.y), 0, Math.cos(J.g.rotation.y));
      // altura da boca em relação ao osso da cabeça: o boneco realista tem a boca mais baixa (vem nas medidas do modelo)
      var ro = raiz.LIGA_BONECO && raiz.LIGA_BONECO.cena && raiz.LIGA_BONECO.cena.userData && raiz.LIGA_BONECO.cena.userData.ligaRosto;
      var dBoca = ro && typeof ro.bocaY === 'number' ? ro.bocaY - 1.6 : 0.025;
      var boca = J.cabeca.getWorldPosition(new T.Vector3()).addScaledVector(frente, 0.1 * (J.escala || 1)); boca.y += dBoca * (J.escala || 1);
      var alvo = boca.clone().addScaledVector(frente, 0.34).add(new T.Vector3(0, -0.1, 0)); // a mão fica um palmo à frente, e o globo do microfone para perto da boca
      var br = R.ossosBraco.R;
      apontar(T, br.braco, br.antebraco, alvo);
      apontar(T, br.antebraco, br.mao, alvo);
      // microfone na mão, apontado pra boca
      var mao = br.mao.getWorldPosition(new T.Vector3());
      var eixo = boca.clone().sub(mao).normalize();
      E.mic.position.copy(mao).addScaledVector(eixo, 0.02);
      E.mic.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), eixo);
      // câmera de TV: plano americano dos dois, com um respiro leve
      E.cam.aspect = W / H; E.cam.updateProjectionMatrix();
      // quando o jogador fala, a câmera chega mais perto (rosto e microfone em destaque); volta quando o repórter pergunta
      E.perto = (E.perto || 0) + (E.fala - (E.perto || 0)) * (1 - Math.exp(-dt * 0.8));
      var pz = 2.7 - 0.75 * E.perto, py = 1.5 + 0.05 * E.perto, ay = 1.36 + 0.14 * E.perto, ax = -0.1 + 0.12 * E.perto;
      E.cam.position.set(0.05 + Math.sin(agora * 0.3) * 0.03, py, pz); E.cam.lookAt(ax, ay, 0);
      if (E.cv.width !== W || E.cv.height !== H) E.r.setSize(W, H, false);
      E.r.render(E.cena, E.cam);
      return E.cv;
    } catch (e) {
      if (raiz.console) console.warn('entrevista 3D falhou, seguindo com a desenhada', e);
      E.falhou = true; return null;
    }
  }

  raiz.LigaEntrevista3D = { quadro: quadro, pronto: pronto, _estado: function () { return E; } };
})(typeof window !== 'undefined' ? window : this);
