/*
 * Liga HubLab RP: o atleta 3D (07/12).
 * Corpo atlético de verdade (boneco realista feito a partir do MakeHuman, CC0, encaixado no esqueleto do Quaternius "Universal Base Characters", CC0; o boneco antigo segue em modelos/atleta-antigo.js) com esqueleto completo, olhos, sobrancelha,
 * 4 cabelos e barba, e 23 movimentos prontos (Quaternius "Universal Animation Library" 1 e 2, CC0): parado, andando,
 * trote, pique, pulo, impulso de cabeceio, carrinho, trombada, derrubado, levantando, arremesso, dança, braços cruzados...
 * O modelo vem de modelos/atleta.js (GLB embutido, abre até com dois cliques no index.html). Ver TERCEIROS.md.
 *
 * Uniforme: pintado e "vestido" no próprio corpo (a camisa e o calção ganham volume de pano, sem a musculatura marcando),
 * com número e nome nas costas, escudo e patrocínio no peito.
 * Rosto: a foto (ou a imagem criada) é moldada na cabeça 3D, alinhada pelos olhos e pela boca (MediaPipe Face Landmarker,
 * Apache-2.0, baixado na hora pelo navegador), e a cor da pele do corpo inteiro acompanha a da foto.
 * Sem a foto, o rosto é o do próprio modelo, com a pele, o cabelo e a barba escolhidos.
 * Código original deste projeto.
 */
(function (raiz) {
  'use strict';
  // ---------- uniforme que o dono sobe: separa as peças da imagem (camisa, calção, meião, chuteira) ----------
  // Trabalha só em números (pixels RGBA), então dá pra testar fora do navegador.
  var UF = (function () {
    // tira o fundo: pinta de transparente o que encosta na borda e tem a cor do fundo (a camisa branca num fundo branco fica,
    // porque o fundo só "entra" pela borda, não vaza pra dentro da peça)
    function recortar(px, w, h) {
      var cant = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]], fr = 0, fg = 0, fb = 0, fa = 0;
      cant.forEach(function (q) { var i = (q[1] * w + q[0]) * 4; fr += px[i]; fg += px[i + 1]; fb += px[i + 2]; fa += px[i + 3]; });
      fr /= 4; fg /= 4; fb /= 4; fa /= 4;
      if (fa > 200) {
        var vis = new Uint8Array(w * h), fila = new Int32Array(w * h), ini = 0, fim = 0;
        var fundo = function (k) { var i = k * 4; return px[i + 3] < 40 || Math.abs(px[i] - fr) + Math.abs(px[i + 1] - fg) + Math.abs(px[i + 2] - fb) < 60; };
        var por = function (k) { if (!vis[k] && fundo(k)) { vis[k] = 1; fila[fim++] = k; } };
        for (var x = 0; x < w; x++) { por(x); por((h - 1) * w + x); }
        for (var y = 0; y < h; y++) { por(y * w); por(y * w + w - 1); }
        while (ini < fim) {
          var k = fila[ini++], kx = k % w; px[k * 4 + 3] = 0;
          if (kx > 0) por(k - 1); if (kx < w - 1) por(k + 1); if (k >= w) por(k - w); if (k < w * (h - 1)) por(k + w);
        }
      }
    }
    // dentro da caixa de uma peça, o que o recorte tirou de ponta a ponta (listra clara, faixa clara) volta a ser peça;
    // o que só encosta numa beirada (a gola, o vão das mangas) fica de fora
    function restaurar(px, orig, w, cx) {
      var x, y, k, n;
      var cheio = [], pe = -1, pd = -1;
      for (x = cx.x; x < cx.x + cx.w; x++) { n = 0; for (y = cx.y; y < cx.y + cx.h; y++) if (px[(y * w + x) * 4 + 3] < 60) n++;
        cheio.push(n); if (n < cx.h) { if (pe < 0) pe = x; pd = x; } }
      for (x = pe + 1; pe >= 0 && x < pd; x++) { n = cheio[x - cx.x];
        if (n >= cx.h * 0.85) for (y = cx.y; y < cx.y + cx.h; y++) { k = (y * w + x) * 4 + 3; px[k] = orig[k]; } }
      for (y = cx.y; y < cx.y + cx.h; y++) { // buraco no meio da linha, estreito: listra fina clara
        var dentro = false, ini = -1;
        for (x = cx.x; x < cx.x + cx.w; x++) { var op = px[(y * w + x) * 4 + 3] >= 60;
          if (op) { if (dentro && ini >= 0 && x - ini < cx.w * 0.12) for (var q = ini; q < x; q++) { k = (y * w + q) * 4 + 3; px[k] = orig[k]; } dentro = true; ini = -1; }
          else if (dentro && ini < 0) ini = x; } }
    }
    // pedaços separados da imagem (cada peça desenhada solta vira um pedaço)
    function pedacos(px, w, h) {
      var passo = Math.max(1, Math.round(Math.max(w, h) / 220)), gw = Math.ceil(w / passo), gh = Math.ceil(h / passo);
      var m = new Uint8Array(gw * gh), lab = new Int32Array(gw * gh), lista = [];
      for (var gy = 0; gy < gh; gy++) for (var gx = 0; gx < gw; gx++) { var x = Math.min(w - 1, gx * passo), y = Math.min(h - 1, gy * passo); m[gy * gw + gx] = px[(y * w + x) * 4 + 3] > 60 ? 1 : 0; }
      var fila = new Int32Array(gw * gh);
      for (var s0 = 0; s0 < gw * gh; s0++) {
        if (!m[s0] || lab[s0]) continue;
        var id = lista.length + 1, ini = 0, fim = 0, x0 = gw, y0 = gh, x1 = -1, y1 = -1, n = 0; lab[s0] = id; fila[fim++] = s0;
        while (ini < fim) {
          var k = fila[ini++], kx = k % gw, ky = (k - kx) / gw; n++;
          if (kx < x0) x0 = kx; if (kx > x1) x1 = kx; if (ky < y0) y0 = ky; if (ky > y1) y1 = ky;
          [kx > 0 ? k - 1 : -1, kx < gw - 1 ? k + 1 : -1, ky > 0 ? k - gw : -1, ky < gh - 1 ? k + gw : -1].forEach(function (v) { if (v >= 0 && m[v] && !lab[v]) { lab[v] = id; fila[fim++] = v; } });
        }
        lista.push({ x: x0 * passo, y: y0 * passo, w: Math.min(w, (x1 + 1) * passo) - x0 * passo, h: Math.min(h, (y1 + 1) * passo) - y0 * passo, area: n * passo * passo });
      }
      // listras claras num fundo claro somem no recorte e quebram a camisa em tiras: junta as tiras finas com as vizinhas
      var fina = function (c) { return c.h > c.w * 3; }, juntou = true;
      while (juntou) {
        juntou = false;
        for (var i = 0; i < lista.length && !juntou; i++) for (var j = 0; j < lista.length && !juntou; j++) {
          var a = lista[i], b = lista[j]; if (i === j || !fina(a)) continue;
          var sob = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y), vao = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
          if (sob >= Math.min(a.h, b.h) * 0.6 && vao <= a.w * 1.2 + passo) {
            var x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
            b.w = Math.max(a.x + a.w, b.x + b.w) - x0; b.h = Math.max(a.y + a.h, b.y + b.h) - y0; b.x = x0; b.y = y0; b.area += a.area;
            lista.splice(i, 1); juntou = true;
          }
        }
      }
      var maior = lista.reduce(function (a, b) { return Math.max(a, b.area); }, 0);
      return lista.filter(function (c) { return c.area >= maior * 0.008; }).sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    }
    function media(px, w, cx) { // cor média dos pixels visíveis numa caixa (com filtro opcional por coluna)
      var r = 0, g = 0, b = 0, n = 0;
      for (var y = cx.y; y < cx.y + cx.h; y += 2) for (var x = cx.x; x < cx.x + cx.w; x += 2) {
        if (cx.fora && x >= cx.fora[0] && x <= cx.fora[1]) continue;
        var i = (y * w + x) * 4; if (px[i + 3] < 120) continue; r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
      }
      return n ? [r / n, g / n, b / n] : null;
    }
    // duas cores que mais aparecem (pra meião e chuteira: a cor e o detalhe)
    function duasCores(px, w, cx) {
      var cont = {};
      for (var y = cx.y; y < cx.y + cx.h; y += 2) for (var x = cx.x; x < cx.x + cx.w; x += 2) {
        var i = (y * w + x) * 4; if (px[i + 3] < 120) continue;
        var ch = (px[i] >> 5) + ',' + (px[i + 1] >> 5) + ',' + (px[i + 2] >> 5), c = cont[ch] || (cont[ch] = [0, 0, 0, 0]);
        c[0] += px[i]; c[1] += px[i + 1]; c[2] += px[i + 2]; c[3]++;
      }
      var l = Object.keys(cont).map(function (k) { var c = cont[k]; return [c[0] / c[3], c[1] / c[3], c[2] / c[3], c[3]]; }).sort(function (a, b) { return b[3] - a[3]; });
      if (!l.length) return null;
      var seg = l.filter(function (c) { return Math.abs(c[0] - l[0][0]) + Math.abs(c[1] - l[0][1]) + Math.abs(c[2] - l[0][2]) > 90; })[0];
      return [l[0].slice(0, 3), (seg && seg[3] > l[0][3] * 0.12 ? seg : l[0]).slice(0, 3)];
    }
    // camisa: o tronco é a parte de baixo (sem as mangas); as mangas são o que sobra dos lados lá em cima
    function camisa(px, w, c) {
      var larg = [];
      for (var y = c.y; y < c.y + c.h; y++) {
        var e = -1, d = -1;
        for (var x = c.x; x < c.x + c.w; x++) if (px[(y * w + x) * 4 + 3] > 60) { if (e < 0) e = x; d = x; }
        larg.push([e, d]);
      }
      var baixo = larg.slice(Math.floor(larg.length * 0.55)).filter(function (q) { return q[0] >= 0; });
      var med = function (a) { a = a.slice().sort(function (p, q) { return p - q; }); return a.length ? a[a.length >> 1] : 0; };
      var e0 = baixo.length ? med(baixo.map(function (q) { return q[0]; })) : c.x, d0 = baixo.length ? med(baixo.map(function (q) { return q[1]; })) : c.x + c.w - 1;
      var tronco = { x: e0, y: c.y, w: Math.max(1, d0 - e0 + 1), h: c.h };
      var mangas = tronco.w < c.w * 0.82;
      var corTronco = media(px, w, tronco), corManga = mangas ? media(px, w, { x: c.x, y: c.y, w: c.w, h: Math.round(c.h * 0.45), fora: [e0 - 2, d0 + 2] }) : null;
      // 30/12: a caixa da manga (a da direita de quem olha), pra manga do boneco vestir o desenho da manga da foto
      var mangaCaixa = null;
      if (mangas) {
        var mx0 = 1e9, mx1 = -1, my0 = 1e9, my1 = -1, ate = c.y + Math.round(c.h * 0.6);
        for (var yy = c.y; yy < ate; yy++) for (var xx = d0 + 3; xx < c.x + c.w; xx++) if (px[(yy * w + xx) * 4 + 3] > 60) { if (xx < mx0) mx0 = xx; if (xx > mx1) mx1 = xx; if (yy < my0) my0 = yy; if (yy > my1) my1 = yy; }
        if (mx1 - mx0 > c.w * 0.06 && my1 - my0 > c.h * 0.06) mangaCaixa = { x: Math.max(d0 - 4, 0), y: my0, w: mx1 - Math.max(d0 - 4, 0) + 1, h: my1 - my0 + 1 };
      }
      return { tronco: tronco, cor: corTronco, corManga: corManga || corTronco, mangaCaixa: mangaCaixa };
    }
    // a imagem do uniforme inteiro: acha a camisa (e as costas, se vier do lado), o calção, o meião e a chuteira
    function analisar(px, w, h) {
      return analisar0(px, w, h, px.slice(0));
    }
    function devolver(px, orig, w, r) {
      if (!r) return r;
      [r.camisa, r.costas].forEach(function (c) { if (c) restaurar(px, orig, w, c.tronco); });
      // a manga: em cada linha, o que fica entre a primeira e a última parte da peça volta (listra clara que o recorte comeu)
      [r.camisa, r.costas].forEach(function (c) {
        var m = c && c.mangaCaixa; if (!m) return;
        for (var y = m.y; y < m.y + m.h; y++) { var e = -1, d = -1;
          for (var x = m.x; x < m.x + m.w; x++) if (px[(y * w + x) * 4 + 3] >= 60) { if (e < 0) e = x; d = x; }
          for (x = e + 1; e >= 0 && x < d; x++) { var k = (y * w + x) * 4 + 3; px[k] = orig[k]; } }
      });
      [r.calcao, r.calcaoCostas].forEach(function (c) { if (c) restaurar(px, orig, w, c.caixa); });
      return r;
    }
    function analisar0(px, w, h, orig) {
      recortar(px, w, h);
      var l = pedacos(px, w, h); if (!l.length) return null;
      var maior = l.reduce(function (a, b) { return b.area > a.area ? b : a; });
      var grandes = l.filter(function (c) { return c.area >= maior.area * 0.25; });
      var cam = grandes[0], r = { camisa: null, costas: null, calcao: null, calcaoCostas: null, meiao: null, chuteira: null };
      // camisa da frente e de costas lado a lado (mesma altura, tamanho parecido)
      var par = grandes.filter(function (c) { return c !== cam && Math.abs(c.y - cam.y) < cam.h * 0.25 && c.area > cam.area * 0.6; })[0];
      if (par && par.x < cam.x) { var t = cam; cam = par; par = t; }
      // uma peça só, bem comprida: é o uniforme inteiro numa peça (camisa em cima, calção, meião)
      if (l.length === 1 && cam.h > cam.w * 1.5) {
        var hc = Math.round(cam.h * 0.47), hk = Math.round(cam.h * 0.25);
        r.camisa = camisa(px, w, { x: cam.x, y: cam.y, w: cam.w, h: hc });
        r.calcao = { caixa: { x: cam.x, y: cam.y + hc, w: cam.w, h: hk } };
        var resto = { x: cam.x, y: cam.y + hc + hk, w: cam.w, h: cam.h - hc - hk };
        r.meiao = duasCores(px, w, { x: resto.x, y: resto.y, w: resto.w, h: Math.round(resto.h * 0.7) });
        r.chuteira = duasCores(px, w, { x: resto.x, y: resto.y + Math.round(resto.h * 0.75), w: resto.w, h: resto.h - Math.round(resto.h * 0.75) });
        return devolver(px, orig, w, r);
      }
      r.camisa = camisa(px, w, cam);
      if (par) r.costas = camisa(px, w, par);
      var abaixo = l.filter(function (c) { return c !== cam && c !== par && c.y > cam.y + cam.h * 0.6; });
      var cal = abaixo.filter(function (c) { return c.area >= cam.area * 0.15; }).sort(function (a, b) { return a.y - b.y || a.x - b.x; });
      if (cal.length) {
        var c1 = cal[0], c2 = cal.filter(function (c) { return c !== c1 && Math.abs(c.y - c1.y) < c1.h * 0.3 && c.area > c1.area * 0.6; })[0];
        if (c2 && c2.x < c1.x) { var tt = c1; c1 = c2; c2 = tt; }
        r.calcao = { caixa: c1 }; if (c2) r.calcaoCostas = { caixa: c2 };
        var embaixo = abaixo.filter(function (c) { return c !== c1 && c !== c2 && c.y > c1.y + c1.h * 0.5; });
        var altos = embaixo.filter(function (c) { return c.h > c.w * 1.3; }), chat = embaixo.filter(function (c) { return c.h <= c.w * 1.3 && altos.every(function (a) { return c.y >= a.y + a.h * 0.6; }); });
        if (altos.length && chat.length) {
          r.meiao = duasCores(px, w, altos[0]); r.chuteira = duasCores(px, w, chat[0]);
        } else if (embaixo.length) {
          var x0 = Math.min.apply(null, embaixo.map(function (c) { return c.x; })), y0 = Math.min.apply(null, embaixo.map(function (c) { return c.y; }));
          var x1 = Math.max.apply(null, embaixo.map(function (c) { return c.x + c.w; })), y1 = Math.max.apply(null, embaixo.map(function (c) { return c.y + c.h; }));
          var hh = y1 - y0;
          r.meiao = duasCores(px, w, { x: x0, y: y0, w: x1 - x0, h: Math.round(hh * 0.7) });
          r.chuteira = duasCores(px, w, { x: x0, y: y0 + Math.round(hh * 0.75), w: x1 - x0, h: hh - Math.round(hh * 0.75) });
        }
      }
      return devolver(px, orig, w, r);
    }
    // uma peça subida sozinha (costas, lado, calção, meião, chuteira): recorta e devolve a caixa e as cores
    function peca(px, w, h) {
      var orig = px.slice(0); recortar(px, w, h);
      var l = pedacos(px, w, h); if (!l.length) return null;
      var x0 = Math.min.apply(null, l.map(function (c) { return c.x; })), y0 = Math.min.apply(null, l.map(function (c) { return c.y; }));
      var x1 = Math.max.apply(null, l.map(function (c) { return c.x + c.w; })), y1 = Math.max.apply(null, l.map(function (c) { return c.y + c.h; }));
      var cx = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      var cam = camisa(px, w, cx); restaurar(px, orig, w, cam.tronco); restaurar(px, orig, w, cx);
      return { caixa: cx, cores: duasCores(px, w, cx), camisa: cam };
    }
    return { recortar: recortar, restaurar: restaurar, pedacos: pedacos, analisar: analisar, peca: peca, duasCores: duasCores };
  })();
  raiz.LigaUniformeFoto = UF;
  var V3 = raiz.LigaVisao3D; if (!V3) return;
  var P = V3.prototype;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hexOk(c, padrao) { return /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : padrao; }
  function hashTxt(s) { var h = 7; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  var UNI = raiz.LigaUniformes || null;

  // medidas do modelo na pose de origem (metros): olhos, boca e centro do rosto
  var ROSTO = { olhoY: 1.699, olhoDist: 0.064, bocaY: 1.624, centroY: 1.672, rx: 0.07, ry: 0.1, queixoY: 1.593, narizY: 1.669, narizZ: 0.108 };
  // formato do rosto, olhos e nariz escolhidos na criação: viram as variações (morph targets) do próprio modelo
  var MORFO_FORMATO = ['', 'rostoRedondo', 'rostoFino', 'rostoLargo', 'rostoComprido', 'rostoQuadrado'];
  var MORFO_OLHOS = ['', 'olhosPuxados', 'olhosSerios', 'olhosGrandes'];
  var MORFO_NARIZ = ['narizFino', '', 'narizLargo', 'narizPontudo'];
  // 30/12: golas, punhos e tecidos da camisa (o painel do clube escolhe)
  var GOLA_FRENTE = { v: 1.43, retro: 1.45, henley: 1.47, redonda: 1.49, friso: 1.49, polo: 1.5, alta: 1.52 };
  var GOLA_TIPO = { redonda: 0, v: 0, polo: 2, alta: 3, henley: 4, retro: 5, friso: 6 };
  var PUNHO = { liso: 0, colorido: 1, listrado: 2 };
  var TECIDO = { liso: 0, dryfit: 1, favo: 2, listrinha: 3, diagonal: 4, algodao: 5, quadriculado: 6 };
  var FONTES_NUMERO = { bloco: '900 {p}px "Arial Black", Impact, system-ui, sans-serif', condensada: '{q}px LigaCondensada, Anton, Impact, "Arial Narrow", sans-serif',
    classica: 'bold {p}px Georgia, "Times New Roman", serif', arredondada: 'bold {p}px "Trebuchet MS", Verdana, sans-serif', moderna: '800 {p}px system-ui, "Segoe UI", Roboto, sans-serif',
    retro: 'italic 900 {p}px "Arial Black", Impact, sans-serif', maquina: 'bold {p}px "Courier New", Courier, monospace' };
  function fonteNum(u, px) { var f = FONTES_NUMERO[u && u.fonteNumero] || FONTES_NUMERO.bloco; return f.replace('{p}', Math.round(px)).replace('{q}', Math.round(px * 1.12)); }
  var TIPO_BARBA = { nenhuma: 0, rala: 1, bigode: 2, cavanhaque: 3, cheia: 4, curta: 5, contorno: 6, costeleta: 7, cavanhaqueLongo: 8, bigodao: 9, ancora: 10,
    lenhador: 11, vandyke: 12, bigodeFino: 13, ferradura: 14, mosca: 15, queixeira: 16, porFazer: 17, semBigode: 18, imperial: 19, fechada: 20 };
  // força das variações do modelo (formato, olhos, nariz): em 1 ficavam parecidas demais
  var FORCA_MORFO = (raiz.LIGA_FORCA_MORFO) || [1.7, 1.4, 1.6];

  // ---------- pintura e pano: a mesma conta no vértice (volume) e no pixel (cor) ----------
  // zonas: 0 pele, 1 camisa, 2 manga, 3 calção, 4 meião, 5 chuteira, 6 luva
  var ZONAS_GLSL = [
    'float zonaDe(vec3 p, out float pano) {',
    '  float ax = abs(p.x); pano = 0.0;',
    '  bool braco = ax > 0.215 && p.y > 1.28;',
    '  float topo = mix(uGolaFrente, 1.535, smoothstep(0.035, 0.11, ax)) + (p.z < -0.01 ? 0.03 : 0.0);',
    '  if (braco) {',
    '    if (ax >= 0.69) { if (uLuva > 0.5) { pano = 1.0; return 6.0; } return 0.0; }',
    '    if (ax < uFimManga) { pano = 1.0; return ax < 0.405 ? 1.0 : 2.0; }',
    '    return 0.0;',
    '  }',
    '  if (p.y > 0.935 && p.y < topo) { pano = 1.0; return 1.0; }',
    '  if (p.y <= 0.935 && p.y > 0.6) { pano = 1.0; return 3.0; }',
    '  if (p.y <= 0.105 || (p.y < 0.13 && p.z > 0.06) || (uCano > 0.5 && p.y < 0.165)) { pano = 0.6; return 5.0; }',
    '  if (p.y < uTopoMeiao) { pano = 1.0; return 4.0; }',
    '  return 0.0;',
    '}'
  ].join('\n');
  // barba pintada na própria pele do rosto: acompanha a cabeça sem peça solta
  function barbaGlsl() {
    var f = function (v) { return v.toFixed(4); };
    var b = ROSTO.bocaY, q = ROSTO.queixoY, o = ROSTO.olhoY, nz = ROSTO.narizZ;
    return [
      'float faixaB(float a, float b, float x, float e) { return smoothstep(a - e, a + e, x) * (1.0 - smoothstep(b - e, b + e, x)); }',
      'float peloB(vec3 p) { vec3 q = floor(p * 900.0); return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }',
      'float barbaMasc(vec3 p) {',
      '  if (uBarba < 0.5) return 0.0;',
      '  float ax = abs(p.x), y = p.y, z = p.z;',
      '  if (z < -0.024 || ax > 0.08) return 0.0;',
      '  float bigode = faixaB(' + f(b + 0.016) + ', ' + f(b + 0.029) + ', y, 0.0025) * (1.0 - smoothstep(clamp(0.026 - (y - ' + f(b + 0.016) + ') * 0.4, 0.0, 0.03), 0.033, ax)) * smoothstep(' + f(nz - 0.05) + ', ' + f(nz - 0.035) + ', z);',
      '  float labios = 1.0 - smoothstep(0.85, 1.05, length(vec2(ax / 0.025, (y - ' + f(b + 0.004) + ') / 0.0105)));',
      '  float lq = min(0.008, 0.4 * max(0.0, y - ' + f(q - 0.022) + '));',
      '  float queixo = faixaB(' + f(q - 0.02) + ', ' + f(b - 0.006) + ', y, 0.003) * (1.0 - smoothstep(0.014 + lq, 0.02 + lq, ax));',
      '  float canto = faixaB(' + f(b - 0.01) + ', ' + f(b + 0.02) + ', y, 0.003) * faixaB(0.024, 0.031, ax, 0.0025);',
      '  float topo = ' + f(b + 0.03) + ' + ' + f(o - 0.035 - b - 0.022) + ' * smoothstep(0.03, 0.062, ax);',
      // cheia: desce pelo queixo até o começo do pescoço (sumindo aos poucos), sobe afinando pela bochecha, e a costeleta encosta no cabelo
      '  float subida = smoothstep(' + f(b - 0.01) + ', topo + 0.004, y);',
      '  float cheia = faixaB(' + f(q - 0.042) + ', topo, y, 0.009) * smoothstep(-0.012, 0.016, z + 0.012 * subida) * (1.0 - labios) * (1.0 - smoothstep(0.066, 0.08, ax)) * (1.0 - 0.45 * subida * smoothstep(0.03, 0.06, ax));',
      // 23/12: barbas novas: curta, só no contorno do queixo, costeleta, cavanhaque comprido, bigodão e âncora
      '  float contorno = cheia * (1.0 - faixaB(' + f(b - 0.012) + ', topo + 0.01, y, 0.005) * (1.0 - smoothstep(0.05, 0.062, ax)));',
      '  float costeleta = cheia * smoothstep(0.054, 0.066, ax) * smoothstep(' + f(b + 0.004) + ', ' + f(b + 0.02) + ', y);',
      '  float cavLongo = max(bigode, faixaB(' + f(q - 0.05) + ', ' + f(b - 0.006) + ', y, 0.003) * (1.0 - smoothstep(0.017, 0.024, ax))) * (1.0 - labios);',
      '  float bigodao = faixaB(' + f(b + 0.012) + ', ' + f(b + 0.033) + ', y, 0.003) * (1.0 - smoothstep(0.03, 0.039, ax)) * smoothstep(' + f(nz - 0.05) + ', ' + f(nz - 0.035) + ', z) * (1.0 - labios);',
      // 30/12: mais 10 barbas: lenhador, van dyke, bigode fino, ferradura, mosca, queixeira, por fazer, sem bigode, imperial e fechada baixa
      '  if (uBarba > 10.5) {',
      '    float mosca = faixaB(' + f(b - 0.02) + ', ' + f(b - 0.008) + ', y, 0.002) * (1.0 - smoothstep(0.006, 0.01, ax));',
      '    float bFino = faixaB(' + f(b + 0.019) + ', ' + f(b + 0.025) + ', y, 0.0015) * (1.0 - smoothstep(0.024, 0.03, ax)) * smoothstep(' + f(nz - 0.05) + ', ' + f(nz - 0.035) + ', z);',
      '    float barras = faixaB(' + f(q - 0.012) + ', ' + f(b + 0.022) + ', y, 0.003) * faixaB(0.023, 0.032, ax, 0.0025);',
      '    float lenha = faixaB(' + f(q - 0.05) + ', topo, y, 0.008) * smoothstep(-0.004, 0.02, z + 0.012 * subida) * (1.0 - labios) * (1.0 - smoothstep(0.07, 0.085, ax));',
      '    float queixeira = cheia * (1.0 - faixaB(' + f(q + 0.004) + ', topo + 0.01, y, 0.004) * (1.0 - smoothstep(0.058, 0.066, ax)));',
      '    float vandyke = max(max(bigode * (1.0 - smoothstep(0.022, 0.028, ax)), faixaB(' + f(q - 0.028) + ', ' + f(b - 0.01) + ', y, 0.003) * (1.0 - smoothstep(0.012, 0.018, ax))), mosca) * (1.0 - labios);',
      '    float semBig = cheia * (1.0 - faixaB(' + f(b + 0.006) + ', ' + f(b + 0.04) + ', y, 0.003) * (1.0 - smoothstep(0.034, 0.042, ax)));',
      '    float fechada = cheia * (1.0 - smoothstep(' + f(b + 0.012) + ', ' + f(b + 0.03) + ', y) * smoothstep(0.03, 0.05, ax));',
      '    return uBarba < 11.5 ? lenha : uBarba < 12.5 ? vandyke : uBarba < 13.5 ? bFino : uBarba < 14.5 ? max(bigode, barras) * (1.0 - labios) : uBarba < 15.5 ? mosca :',
      '      uBarba < 16.5 ? queixeira : uBarba < 17.5 ? cheia * 0.9 : uBarba < 18.5 ? semBig : uBarba < 19.5 ? max(bigode, mosca * 1.0 + faixaB(' + f(q - 0.004) + ', ' + f(b - 0.008) + ', y, 0.002) * (1.0 - smoothstep(0.005, 0.009, ax))) * (1.0 - labios) : fechada;',
      '  }',
      '  if (uBarba > 4.5) return uBarba < 5.5 ? cheia * 0.85 : uBarba < 6.5 ? contorno : uBarba < 7.5 ? costeleta : uBarba < 8.5 ? cavLongo : uBarba < 9.5 ? bigodao : max(bigode, queixo) * (1.0 - labios);',
      '  return uBarba < 1.5 ? cheia * 0.55 : uBarba < 2.5 ? bigode : uBarba < 3.5 ? max(max(bigode, queixo), canto) * (1.0 - labios) : cheia;',
      '}',
      'float barbaDe(vec3 p) {',
      '  float m = barbaMasc(p); if (m <= 0.0) return 0.0;',
      '  float pl = peloB(p);',
      // borda falhada (fio a fio) e miolo fechado: não parece adesivo
      // onde é mais cheia fecha tudo; na beirada vai falhando fio a fio (sem linha dura de adesivo)
      '  float cob = smoothstep(pl * 0.75, pl * 0.75 + 0.3, m);',
      '  if (uBarba > 16.5 && uBarba < 17.5) return m * step(0.45, pl) * (0.55 + 0.35 * pl);',
      '  return uBarba < 1.5 ? m * (0.35 + 0.65 * pl) : clamp(mix(cob, 1.0, smoothstep(0.75, 0.95, m)) * (0.82 + 0.18 * pl), 0.0, 1.0);',
      '}',
      // espessura da barba (metros): cheia tem volume de verdade
      'float espBarba() { return uBarba > 10.5 ? (uBarba < 11.5 ? 0.0055 : uBarba < 12.5 ? 0.0022 : uBarba < 13.5 ? 0.0008 : uBarba < 16.5 ? 0.0018 : uBarba < 17.5 ? 0.0006 : uBarba < 18.5 ? 0.0034 : uBarba < 19.5 ? 0.002 : 0.003) : uBarba < 1.5 ? 0.0006 : uBarba < 3.5 ? 0.0022 : uBarba < 4.5 ? 0.0036 : uBarba < 5.5 ? 0.0012 : 0.0022; }',
      // cabelo raspado (raspado, degradê, moicano): sombra dos fios no couro cabeludo
      'float raspaDe(vec3 p) {',
      '  if (uRaspa < 0.01) return 0.0;',
      '  float ax = abs(p.x);',
      '  float topo = smoothstep(' + f(o + 0.035) + ', ' + f(o + 0.05) + ', p.y + max(0.0, -p.z) * 0.6) * (1.0 - smoothstep(0.085, 0.095, ax)) * smoothstep(-0.13, -0.09, p.z);',
      '  float nuca = smoothstep(' + f(o - 0.06) + ', ' + f(o - 0.035) + ', p.y) * (1.0 - smoothstep(-0.03, 0.0, p.z)) * (1.0 - smoothstep(0.065, 0.08, ax));',
      '  return max(topo, nuca) * uRaspa * (0.6 + 0.4 * peloB(p));',
      '}'
    ].join('\n');
  }
  // queixo, maçãs, boca e orelhas: mexe na própria malha (antes do esqueleto), cada opção com diferença visível
  function rostoGlsl() {
    var f = function (v) { return v.toFixed(4); };
    var b = ROSTO.bocaY, q = ROSTO.queixoY, o = ROSTO.olhoY;
    return [
      'vec3 rostoDe(vec3 p) {',
      '  vec3 d = vec3(0.0);',
      '  float ax = abs(p.x), sx = p.x < 0.0 ? -1.0 : 1.0, y = p.y, z = p.z;',
      '  if (y < ' + f(q - 0.07) + ' || y > ' + f(o + 0.04) + ') return d;',
      '  float frente = smoothstep(-0.03, 0.02, z);',
      '  float mand = smoothstep(' + f(q - 0.045) + ', ' + f(q - 0.012) + ', y) * (1.0 - smoothstep(' + f(b + 0.005) + ', ' + f(b + 0.035) + ', y)) * frente;',
      '  float tq = uRosto.x;',
      '  if (tq > 0.5 && tq < 1.5) d.x -= p.x * 0.17 * mand;',
      '  else if (tq > 1.5 && tq < 2.5) d.x += p.x * 0.16 * mand;',
      '  float qm = (1.0 - smoothstep(0.012, 0.036, ax)) * smoothstep(' + f(q - 0.04) + ', ' + f(q - 0.012) + ', y) * (1.0 - smoothstep(' + f(b - 0.024) + ', ' + f(b - 0.004) + ', y)) * smoothstep(0.0, 0.05, z);',
      '  if (tq > 2.5 && tq < 3.5) { d.z += 0.009 * qm; d.y -= 0.005 * qm; }',
      '  else if (tq > 3.5) d.z += (0.003 - 0.0035 * (1.0 - smoothstep(0.0012, 0.0045, ax))) * qm;',
      '  float mc = (1.0 - smoothstep(0.0, 1.0, length(vec2((ax - 0.05) / 0.022, (y - ' + f(o - 0.032) + ') / 0.016)))) * smoothstep(0.02, 0.05, z);',
      '  float tm = uRosto.y;',
      '  if (tm > 0.5 && tm < 1.5) { d.x += sx * 0.0045 * mc; d.z += 0.0045 * mc; }',
      '  else if (tm > 1.5) { d.x -= sx * 0.004 * mc; d.z -= 0.0045 * mc; }',
      '  float lb = (1.0 - smoothstep(0.55, 1.0, length(vec2(ax / 0.03, (y - ' + f(b + 0.004) + ') / 0.016)))) * smoothstep(0.04, 0.08, z);',
      '  float tb = uRosto.z, dy = y - ' + f(b + 0.004) + ';',
      '  if (tb > 0.5 && tb < 1.5) { d.y -= dy * 0.45 * lb; d.z -= 0.0015 * lb; }',
      '  else if (tb > 1.5 && tb < 2.5) { d.y += dy * 0.45 * lb; d.z += 0.004 * lb; }',
      '  else if (tb > 2.5) d.x += p.x * 0.24 * lb;',
      '  float orl = smoothstep(0.068, 0.076, ax) * faixaB(' + f(o - 0.056) + ', ' + f(o + 0.02) + ', y, 0.006) * faixaB(-0.055, 0.02, z, 0.008);',
      '  vec3 r = vec3(ax - 0.07, y - ' + f(o - 0.02) + ', z + 0.018);',
      '  if (uRosto.w > 0.5 && uRosto.w < 1.5) { d.x -= sx * r.x * 0.45 * orl; d.yz -= r.yz * 0.3 * orl; }',
      '  else if (uRosto.w > 1.5 && uRosto.w < 2.5) { d.x += sx * r.x * 0.45 * orl; d.yz += r.yz * 0.3 * orl; }',
      '  else if (uRosto.w > 2.5) d.x += sx * (0.004 + max(0.0, -(z + 0.004)) * 0.55) * orl;',
      '  return d;',
      '}',
      // sardas, pinta, cicatriz e olheiras: multiplica a cor da pele (rgb = tom, a = quanto)
      'float hashM(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }',
      'vec4 marcaDe(vec3 p) {',
      '  if (uMarca < 0.5 || p.z < 0.0) return vec4(1.0, 1.0, 1.0, 0.0);',
      '  float ax = abs(p.x), y = p.y;',
      '  if (uMarca < 1.5) {',
      '    float reg = (1.0 - smoothstep(0.035, 0.062, ax)) * faixaB(' + f(o - 0.052) + ', ' + f(o - 0.01) + ', y, 0.007) * smoothstep(0.045, 0.075, p.z);',
      '    vec3 c = floor(p * 380.0); float h = hashM(c), pt = step(0.84, h) * (1.0 - smoothstep(0.25, 0.5, length(fract(p * 380.0) - 0.5)));',
      '    return vec4(0.62, 0.45, 0.33, reg * pt * 0.85);',
      '  }',
      '  if (uMarca < 2.5) return vec4(0.22, 0.15, 0.12, 1.0 - smoothstep(0.0016, 0.0026, length(vec2(p.x - 0.031, y - ' + f(b + 0.019) + '))));',
      '  if (uMarca < 3.5) {',
      '    vec2 a = vec2(-0.043, ' + f(o - 0.008) + '), bb = vec2(-0.051, ' + f(o - 0.046) + '), pp = vec2(p.x, y);',
      '    float t = clamp(dot(pp - a, bb - a) / dot(bb - a, bb - a), 0.0, 1.0), dd = length(pp - a - t * (bb - a));',
      '    return vec4(1.22, 1.02, 0.98, (1.0 - smoothstep(0.0007, 0.0016, dd)) * smoothstep(0.03, 0.06, p.z));',
      '  }',
      '  float e = length(vec2((ax - 0.03) / 0.018, (y - ' + f(o - 0.013) + ') / 0.0065));',
      '  return vec4(0.7, 0.6, 0.66, (1.0 - smoothstep(0.4, 1.0, e)) * 0.75 * step(0.04, p.z));',
      '}'
    ].join('\n');
  }
  // estilos da chuteira e do meião (a segunda cor vem da escolha do jogador e do time)
  var KIT_GLSL = [
    // 19 desenhos de chuteira (sem marca nem logo de fábrica: só cor, faixa e textura). e = estilo, f = quanto vai da segunda cor
    'float hashK(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }',
    'float chutFator(vec3 p, float e) {',
    '  float ax = abs(p.x); float L = ax - 0.106; float lado = step(0.022, abs(L)); float d = p.y + p.z * 0.45; float emcima = step(-0.006, p.y);',
    '  if (e < 0.5) return 0.0;',
    '  if (e < 1.5) return smoothstep(0.0, 0.025, p.z);',
    '  if (e < 2.5) return faixaB(0.03, 0.052, d, 0.003) * lado * emcima;',
    '  if (e < 3.5) return smoothstep(-0.12, 0.1, p.z);',
    '  if (e < 4.5) return 0.0;',
    '  if (e < 5.5) return (faixaB(0.022, 0.032, d, 0.002) + faixaB(0.042, 0.052, d, 0.002)) * lado * emcima;',
    '  if (e < 6.5) return 1.0 - smoothstep(-0.095, -0.07, p.z);',
    '  if (e < 7.5) return smoothstep(0.075, 0.085, p.y);',
    '  if (e < 8.5) { float zig = abs(fract(p.z * 14.0) - 0.5) * 0.03; return faixaB(0.026 + zig, 0.038 + zig, p.y, 0.002) * lado; }',
    '  if (e < 9.5) return lado * (1.0 - smoothstep(0.22, 0.3, length(fract(vec2(p.z, p.y) * 70.0) - 0.5)));',
    '  if (e < 10.5) return clamp(step(0.55, hashK(floor(p * vec3(30.0, 40.0, 30.0)))) * 0.65 + step(0.8, hashK(floor(p * vec3(55.0, 70.0, 55.0) + 3.0))) * 0.35, 0.0, 1.0);',
    '  if (e < 11.5) return 1.0 - smoothstep(-0.014, -0.01, L);',
    '  if (e < 12.5) return lado * max(step(0.82, fract(p.z * 55.0)), step(0.82, fract(p.y * 55.0)));',
    '  if (e < 13.5) { float ch = 0.035 + 0.018 * sin(p.y * 160.0); return smoothstep(ch - 0.012, ch + 0.004, p.z) * emcima; }',
    '  if (e < 14.5) return (1.0 - lado) * (1.0 - smoothstep(0.01, 0.014, abs(L))) * step(0.0, p.z) * step(0.04, p.y);',
    '  if (e < 15.5) return 1.0 - smoothstep(-0.095, -0.07, p.z);',
    '  if (e < 16.5) return smoothstep(0.35, 0.65, 0.5 + 0.5 * sin((p.z * 1.3 + p.y) * 110.0 + 4.0 * hashK(floor(p * 18.0))));',
    '  if (e < 17.5) return step(0.5, fract(p.y * 70.0)) * emcima;',
    '  return max(smoothstep(0.02, 0.045, p.z), faixaB(0.03, 0.052, d, 0.003) * lado * emcima);',
    '}',
    'vec3 chutCor(vec3 p, vec3 n) {',
    '  vec3 c = mix(uChut, uChut2, clamp(chutFator(p, uEstChut), 0.0, 1.0));',
    '  bool solaCor = (uEstChut > 3.5 && uEstChut < 4.5) || (uEstChut > 14.5 && uEstChut < 15.5);',
    '  if (uCano > 0.5 && p.y > 0.105 && !(p.y < 0.13 && p.z > 0.06)) c = uEstChut > 0.5 ? uChut2 : uChut * 0.8;',
    '  if (n.y < -0.55 || p.y < -0.018) c = solaCor ? uChut2 : c * 0.5 + vec3(0.02);',
    '  return c;',
    '}',
    'vec3 meiaoCor(vec3 p) {',
    '  float t = uTopoMeiao, f = 0.0;',
    '  if (uEstMeiao > 0.5 && uEstMeiao < 1.5) f = clamp(faixaB(t - 0.06, t - 0.042, p.y, 0.002) + faixaB(t - 0.032, t - 0.016, p.y, 0.002), 0.0, 1.0);',
    '  else if (uEstMeiao > 1.5 && uEstMeiao < 2.5) f = step(0.5, fract((p.y - 0.11) * 15.0)) * step(p.y, t - 0.014);',
    '  else if (uEstMeiao > 2.5 && uEstMeiao < 3.5) f = step(t - 0.075, p.y);',
    '  else if (uEstMeiao > 3.5 && uEstMeiao < 4.5) f = faixaB(t - 0.11, t - 0.05, p.y, 0.002);',
    '  else if (uEstMeiao > 4.5 && uEstMeiao < 5.5) f = 1.0 - smoothstep(0.2, 0.3, length(fract(vec2(atan(p.x - sign(p.x) * 0.1, p.z) * 3.0, p.y * 40.0)) - 0.5));',
    '  else if (uEstMeiao > 5.5 && uEstMeiao < 6.5) f = step(t - 0.2, p.y) * step(p.y, t - 0.014);',
    '  else if (uEstMeiao > 6.5) { vec2 q = vec2(atan(p.x - sign(p.x) * 0.1, p.z) * 2.0, (p.y - 0.11) * 18.0); f = step(abs(fract(q.x + q.y) - 0.5) + abs(fract(q.x - q.y) - 0.5), 0.35) * step(p.y, t - 0.014); }',
    '  return mix(uMeiao, uMeiao2, f);',
    '}',
    // uniforme que o dono subiu: a camisa abraça o tronco inteiro (frente e costas), a manga leva a imagem do lado
    // (ou a cor da manga), o calção leva a imagem do calção. A textura tem 6 casas: frente, costas, lado / calção, calção de costas.
    'vec4 celulaUni(vec2 uv, float cx, float cy) { uv = clamp(uv, vec2(0.004), vec2(0.996)); return texture2D(uUni, vec2((cx + uv.x) / 3.0, 1.0 - (cy + uv.y) / 2.0)); }',
    // 30/12: a manga da foto: do ombro até o punho, e de cima (perto do ombro) pra baixo (sovaco)
    'vec4 mangaUni(vec3 p) { float ax2 = abs(p.x), sM = (ax2 - 0.205) / max(0.06, uFimManga - 0.205), tM = (1.515 - p.y - (ax2 - 0.2) * 0.32) / 0.2; return celulaUni(vec2(clamp(sM, 0.0, 1.0), clamp(tM, 0.0, 1.0)), 2.0, 1.0); }',
    'vec4 uniformeImg(vec3 p, float zona) {',
    '  if (uUniTem.x < 0.5) return vec4(0.0);',
    '  if (zona < 1.5 && uUniMangaImg > 0.5 && abs(p.x) > 0.215 && p.y > 1.28) return mangaUni(p);',
    '  if (zona < 1.5) {',
    '    float a = atan(p.x / 0.17, (p.z + 0.01) / 0.12), v = (1.535 - p.y) / 0.605;',
    '    if (abs(a) <= 1.5708) return celulaUni(vec2(0.5 + a / 3.14159, v), 0.0, 0.0);',
    '    float ab = a > 0.0 ? 3.14159 - a : -3.14159 - a;',
    '    return celulaUni(vec2(0.5 - ab / 3.14159, v), uUniTem.y > 0.5 ? 1.0 : 0.0, 0.0);',
    '  }',
    '  if (zona < 2.5) {',
    '    if (uUniTem.w > 0.5) { float sx = p.x < 0.0 ? -1.0 : 1.0; return celulaUni(vec2(0.5 + sx * (p.z + 0.01) / 0.32, (1.535 - p.y) / 0.605), 2.0, 0.0); }',
    // a manga da foto: do ombro até o punho, e de cima (perto do ombro) pra baixo (sovaco)
    '    if (uUniMangaImg > 0.5) return mangaUni(p);',
    '    return vec4(uUniManga, 1.0);',
    '  }',
    '  if (zona < 3.5 && uUniTem.z > 0.5) {',
    '    bool tras = p.z < -0.01;',
    '    return celulaUni(vec2(0.5 + (tras ? -p.x : p.x) / 0.40, (0.965 - p.y) / 0.38), tras && uUniCalCostas > 0.5 ? 1.0 : 0.0, 1.0);',
    '  }',
    '  return vec4(0.0);',
    '}'
  ].join('\n');
  var VOLUME_GLSL = [
    // camisa e calção não marcam o músculo: a normal fica perto de um tubo liso
    'float panoLiso(vec3 p) { float ax = abs(p.x); float braco = smoothstep(0.2, 0.235, ax) * step(1.28, p.y); return smoothstep(0.9, 0.95, p.y) * (1.0 - smoothstep(1.45, 1.5, p.y)) * (1.0 - braco); }',
    'float volumeDe(vec3 p) {',
    '  float ax = abs(p.x);',
    '  float braco = smoothstep(0.2, 0.235, ax) * step(1.28, p.y);',
    '  float tronco = smoothstep(0.9, 0.95, p.y) * (1.0 - smoothstep(1.47, 1.53, p.y)) * (1.0 - braco);',
    '  float manga = braco * (1.0 - smoothstep(uFimManga - 0.02, uFimManga + 0.01, ax)) * 0.75;',
    '  float calcao = smoothstep(0.57, 0.62, p.y) * (1.0 - smoothstep(0.93, 0.99, p.y)) * (1.0 + (0.93 - p.y) * 2.4);',
    '  float meiao = smoothstep(0.08, 0.12, p.y) * (1.0 - smoothstep(uTopoMeiao - 0.02, uTopoMeiao + 0.01, p.y)) * 0.35;',
    '  float chut = (1.0 - smoothstep(0.1, 0.13, p.y)) * 0.75;',
    '  float solto = 0.011 + 0.013 * (1.0 - smoothstep(1.02, 1.32, p.y));',
    '  float barra = tronco * faixaB(0.93, 0.975, p.y, 0.006) * 0.006;',
    '  float punho = braco * faixaB(uFimManga - 0.018, uFimManga, ax, 0.003) * 0.0035;',
    '  return solto * tronco + 0.011 * manga + barra + punho + 0.015 * calcao + 0.006 * meiao + 0.01 * chut;',
    '}'
  ].join('\n');

  // sobrancelha: 1 grossa, 2 fina, 3 arqueada. Mexe só na malha da sobrancelha, no espaço de origem (antes do esqueleto).
  function sobrancelhaDe(T, malha, mat, tipo) {
    var g = malha.geometry;
    if (!g.attributes.aSobrC) { // linha do meio da sobrancelha em cada altura de x (média dos vértices da mesma faixa)
      var p = g.attributes.position, n = p.count, soma = {}, cont = {}, c = new Float32Array(n), i, f;
      for (i = 0; i < n; i++) { f = Math.round(Math.abs(p.getX(i)) / 0.004); soma[f] = (soma[f] || 0) + p.getY(i); cont[f] = (cont[f] || 0) + 1; }
      for (i = 0; i < n; i++) { f = Math.round(Math.abs(p.getX(i)) / 0.004); c[i] = soma[f] / cont[f]; }
      g.setAttribute('aSobrC', new T.BufferAttribute(c, 1));
    }
    var k = tipo === 1 ? 1.7 : tipo === 2 ? 0.55 : 1.0, arco = tipo === 3 ? 0.0045 : 0.0;
    var esc = tipo === 1 ? 0.8 : tipo === 2 ? 1.15 : 1.0;
    mat.color.multiplyScalar(esc);
    mat.onBeforeCompile = function (sh) {
      sh.vertexShader = 'attribute float aSobrC;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.y = aSobrC + (position.y - aSobrC) * ' + k.toFixed(3) + ' + ' + arco.toFixed(4) +
        ' * (1.0 - smoothstep(0.0, 0.026, abs(abs(position.x) - 0.036)));');
    };
    mat.customProgramCacheKey = function () { return 'sobr' + tipo; };
    mat.needsUpdate = true;
  }
  function corpoAtleta(T, base, cfg) {
    var m = base.clone();
    m.color = new T.Color(cfg.pele).multiplyScalar(1.25);
    m.roughness = 0.55; m.metalness = 0; m.normalScale = new T.Vector2(0.9, 0.9);
    var U = m.userData.u = {
      uCam: { value: cfg.camisa }, uC2: { value: cfg.c2 }, uManga: { value: cfg.manga }, uCalcao: { value: cfg.calcao },
      uMeiao: { value: cfg.meiao }, uChut: { value: cfg.chuteira }, uLuvaCor: { value: cfg.luvaCor },
      uLuva: { value: cfg.luva ? 1 : 0 }, uFimManga: { value: cfg.mangaLonga ? 0.69 : 0.405 }, uTopoMeiao: { value: cfg.meiaoBaixo ? 0.24 : 0.47 },
      uGolaFrente: { value: cfg.golaFrente || (cfg.golaV ? 1.43 : 1.49) }, uAcab: { value: new T.Vector4(cfg.golaTipo || 0, cfg.punho || 0, cfg.tecido || 0, 0) }, uArte: { value: cfg.arte || null }, uTemArte: { value: cfg.arte ? 1 : 0 },
      uFoto: { value: null }, uTemFoto: { value: 0 }, uFotoO: { value: new T.Vector2(0.5, 0.42) },
      uFotoAx: { value: new T.Vector2(-4.4, 0) }, uFotoAy: { value: new T.Vector2(0, -3.3) },
      uBarba: { value: cfg.barba || 0 }, uCorBarba: { value: cfg.corBarba || new T.Color('#1a120c') }, uRaspa: { value: cfg.raspa || 0 },
      uEstChut: { value: cfg.estChut || 0 }, uChut2: { value: cfg.chuteira2 || cfg.chuteira }, uCano: { value: cfg.cano ? 1 : 0 },
      uEstMeiao: { value: cfg.estMeiao || 0 }, uMeiao2: { value: cfg.meiao2 || cfg.meiao },
      uRosto: { value: new T.Vector4(cfg.rosto ? cfg.rosto[0] : 0, cfg.rosto ? cfg.rosto[1] : 0, cfg.rosto ? cfg.rosto[2] : 0, cfg.rosto ? cfg.rosto[3] : 0) }, uMarca: { value: cfg.marca || 0 },
      uUni: { value: cfg.uni ? cfg.uni.tex : null }, uUniTem: { value: new T.Vector4(cfg.uni ? 1 : 0, cfg.uni && cfg.uni.costas ? 1 : 0, cfg.uni && cfg.uni.calcao ? 1 : 0, cfg.uni && cfg.uni.lado ? 1 : 0) },
      uUniManga: { value: cfg.uni && cfg.uni.manga ? cfg.uni.manga : new T.Color('#888888') }, uUniCalCostas: { value: cfg.uni && cfg.uni.calcaoCostas ? 1 : 0 }, uUniMangaImg: { value: cfg.uni && cfg.uni.mangaImg ? 1 : 0 }
    };
    var padrao = cfg.padrao || 'if (p.y > 1.49) c = uC2;';
    m.onBeforeCompile = function (sh) {
      for (var k in U) sh.uniforms[k] = U[k];
      var decl = 'uniform vec3 uCam; uniform vec3 uC2; uniform vec3 uManga; uniform vec3 uCalcao; uniform vec3 uMeiao; uniform vec3 uChut; uniform vec3 uLuvaCor;\n' +
                 'uniform vec4 uAcab;\n' +
                 'uniform float uLuva; uniform float uFimManga; uniform float uTopoMeiao; uniform float uGolaFrente; uniform float uBarba; uniform vec3 uCorBarba; uniform float uRaspa;\n' +
                 'uniform float uEstChut; uniform vec3 uChut2; uniform float uCano; uniform float uEstMeiao; uniform vec3 uMeiao2; uniform vec4 uRosto; uniform float uMarca;\n';
      sh.vertexShader = decl + 'varying vec3 vBind; varying vec3 vNBind;\n' + barbaGlsl() + '\n' + rostoGlsl() + '\n' + VOLUME_GLSL + '\n' +
        sh.vertexShader
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' +
            '\tfloat kLiso = panoLiso(position);\n' +
            '\tvec3 nLiso = normalize(mix(objectNormal, normalize(vec3(position.x / 0.029, 0.0, (position.z + 0.01) / 0.0121)), 0.55 * kLiso));\n' +
            '\tobjectNormal = nLiso;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvBind = position; vNBind = normal;\n' +
            '\ttransformed += nLiso * volumeDe(position) + normal * barbaMasc(position) * espBarba() + rostoDe(position);');
      sh.fragmentShader = decl + 'varying vec3 vBind; varying vec3 vNBind;\nuniform sampler2D uArte; uniform float uTemArte;\n' +
        'uniform sampler2D uFoto; uniform float uTemFoto; uniform vec2 uFotoO; uniform vec2 uFotoAx; uniform vec2 uFotoAy;\n' +
        'uniform sampler2D uUni; uniform vec4 uUniTem; uniform vec3 uUniManga; uniform float uUniCalCostas; uniform float uUniMangaImg;\n' +
        ZONAS_GLSL + '\n' + barbaGlsl() + '\n' + rostoGlsl() + '\n' + KIT_GLSL + '\n' +
        'float gPano = 0.0; float gZona = 0.0; float gBarba = 0.0;\n' +
        // pregas e bordas do pano: sombra leve que faz a camisa parecer peça, não pintura
        'float dobraDe(vec3 p, float zona) {\n' +
        '  float ax = abs(p.x), k = 0.0;\n' +
        '  if (zona > 0.5 && zona < 1.5) {\n' +
        '    float axila = (1.0 - smoothstep(0.0, 0.07, abs(ax - 0.165))) * faixaB(1.16, 1.42, p.y, 0.05);\n' +
        '    k += sin((p.y + ax * 0.85) * 150.0) * axila * 0.7;\n' +
        '    k += sin(p.y * 210.0 + sin(p.x * 28.0) * 2.5) * faixaB(0.945, 1.12, p.y, 0.03) * 0.55;\n' +
        '    float topo = mix(uGolaFrente, 1.535, smoothstep(0.035, 0.11, ax)) + (p.z < -0.01 ? 0.03 : 0.0);\n' +
        '    k -= faixaB(topo - 0.012, topo, p.y, 0.002) * 2.2;\n' +
        '    k -= faixaB(0.935, 0.947, p.y, 0.002) * 1.6;\n' +
        '  } else if (zona > 1.5 && zona < 2.5) {\n' +
        '    k += sin(ax * 170.0 + p.y * 45.0) * 0.45;\n' +
        '    k -= faixaB(uFimManga - 0.014, uFimManga, ax, 0.002) * 2.0;\n' +
        '  } else if (zona > 2.5 && zona < 3.5) {\n' +
        '    k += sin(p.y * 120.0 + ax * 60.0) * faixaB(0.62, 0.8, p.y, 0.04) * 0.5;\n' +
        '  }\n' +
        '  return k;\n' +
        '}\n' +
        'vec3 camisaCor(vec3 p) { vec3 c = uCam; ' + padrao + ' return c; }\n' +
        // 30/12: acabamento da camisa: friso da gola (polo, alta, henley, retrô), punho colorido e textura do tecido
        'vec3 acabamento(vec3 p, float zona, vec3 c) {\n' +
        '  float ax = abs(p.x), g = uAcab.x, pu = uAcab.y, te = uAcab.z;\n' +
        '  if (zona < 1.5 && g > 1.5) {\n' +
        '    float topo = mix(uGolaFrente, 1.535, smoothstep(0.035, 0.11, ax)) + (p.z < -0.01 ? 0.03 : 0.0);\n' +
        '    float w = g < 2.5 ? 0.02 : g < 3.5 ? 0.014 : g < 4.5 ? 0.009 : g < 5.5 ? 0.024 : 0.01;\n' +
        '    float fr = faixaB(topo - w, topo + 0.01, p.y, 0.0015);\n' +
        '    if (g > 3.5 && g < 4.5) fr = max(fr, (1.0 - smoothstep(0.004, 0.007, ax)) * faixaB(topo - 0.07, topo, p.y, 0.002) * step(0.0, p.z));\n' + // carcela do henley
        '    c = mix(c, uC2, fr);\n' +
        '  }\n' +
        '  if (pu > 0.5) {\n' +
        '    float pf = faixaB(uFimManga - 0.028, uFimManga + 0.01, ax, 0.002) * step(0.215, ax) * step(1.28, p.y);\n' +
        '    if (pu > 1.5) pf *= step(0.5, fract((uFimManga - ax) * 110.0));\n' +
        '    c = mix(c, uC2, pf);\n' +
        '  }\n' +
        '  if (te > 0.5) {\n' +
        '    float k = 0.0;\n' +
        '    if (te < 1.5) { vec2 q = fract(p.xy * vec2(380.0, 380.0)) - 0.5; k = smoothstep(0.18, 0.1, length(q)) - 0.3; }\n' + // dry-fit (furinhos)
        '    else if (te < 2.5) { vec2 q = vec2(p.x * 260.0, p.y * 300.0); q.x += step(1.0, mod(q.y, 2.0)) * 0.5; vec2 f = abs(fract(q) - 0.5); k = smoothstep(0.42, 0.48, max(f.x, f.y)) - 0.3; }\n' + // favo
        '    else if (te < 3.5) k = step(0.5, fract(p.x * 120.0)) - 0.5;\n' + // listrinha fina
        '    else if (te < 4.5) k = step(0.5, fract((p.x + p.y) * 150.0)) - 0.5;\n' + // diagonal
        '    else if (te < 5.5) k = (fract(sin(dot(floor(p.xy * 700.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 1.2;\n' + // algodão retrô
        '    else k = step(0.5, fract(p.x * 90.0)) * step(0.5, fract(p.y * 90.0)) - 0.25;\n' + // quadriculado
        '    c *= 1.0 + 0.07 * k;\n' +
        '  }\n' +
        '  return c;\n' +
        '}\n' +
        'vec4 arteCamisa(vec3 p) {\n' +
        '  if (uTemArte < 0.5 || abs(p.x) > 0.17 || p.y < 1.03 || p.y > 1.47) return vec4(0.0);\n' +
        '  vec2 uv = p.z < 0.0 ? vec2((0.5 - p.x / 0.34) * 0.5, (p.y - 1.03) / 0.44) : vec2(0.5 + (0.5 + p.x / 0.34) * 0.5, (p.y - 1.03) / 0.44);\n' +
        '  return texture2D(uArte, uv);\n' +
        '}\n' +
        'float mascaraFoto(vec3 p, vec3 n) {\n' +
        '  vec2 d = vec2(p.x / ' + ROSTO.rx.toFixed(3) + ', (p.y - ' + ROSTO.centroY.toFixed(3) + ') / ' + ROSTO.ry.toFixed(3) + ');\n' +
        '  return (1.0 - smoothstep(0.5, 1.0, dot(d, d))) * smoothstep(0.05, 0.5, n.z) * step(0.0, p.z);\n' +
        '}\n' +
        'vec3 corFoto(vec3 p) { vec2 uv = uFotoO + p.x * uFotoAx + (p.y - ' + ROSTO.olhoY.toFixed(3) + ') * uFotoAy; return texture2D(uFoto, vec2(uv.x, 1.0 - uv.y)).rgb; }\n' +
        sh.fragmentShader
          .replace('vec4 diffuseColor = vec4( diffuse, opacity );',
            'vec4 diffuseColor = vec4( diffuse, opacity );\n' +
            '\tgZona = zonaDe(vBind, gPano);\n' +
            '\tvec3 cPano = gZona < 1.5 ? camisaCor(vBind) : gZona < 2.5 ? uManga : gZona < 3.5 ? uCalcao : gZona < 4.5 ? meiaoCor(vBind) : gZona < 5.5 ? chutCor(vBind, vNBind) : uLuvaCor;\n' +
            '\tif (gZona > 0.5 && gZona < 3.5) { vec4 ui = uniformeImg(vBind, gZona); cPano = mix(cPano, ui.rgb, ui.a); }\n' +
            '\tif (gZona > 0.5 && gZona < 2.5) cPano = acabamento(vBind, gZona, cPano);\n' +
            '\tif (gZona > 0.5 && gZona < 1.5) { vec4 a = arteCamisa(vBind); cPano = mix(cPano, a.rgb, a.a); }\n')
          .replace('#include <map_fragment>',
            '#include <map_fragment>\n' +
            '\tif (gZona > 0.5) diffuseColor.rgb = cPano * mix(1.0, 0.9 + 0.1 * sampledDiffuseColor.r, 0.5) * (1.0 + 0.055 * dobraDe(vBind, gZona));\n' +
            '\telse if (uTemFoto > 0.5) { float mf = mascaraFoto(vBind, vNBind); diffuseColor.rgb = mix(diffuseColor.rgb, corFoto(vBind), mf); }\n' +
            '\telse { vec4 mk = marcaDe(vBind); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mk.rgb, mk.a);\n' +
            '\t\tgBarba = barbaDe(vBind); diffuseColor.rgb = mix(diffuseColor.rgb, uCorBarba * (0.75 + 0.5 * peloB(vBind * 1.7)), max(gBarba, raspaDe(vBind))); }\n')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = gZona > 4.5 && gZona < 5.5 ? 0.32 : mix(mix(roughnessFactor, 0.8, gPano), 0.95, gBarba);')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\tnormal = normalize(mix(normal, nonPerturbedNormal, gPano * 0.8));\n' +
            '\tif (gBarba > 0.0) normal = normalize(normal + (vec3(peloB(vBind * 1.3), peloB(vBind * 2.1), 0.5) - 0.5) * 0.9 * gBarba);');
    };
    m.customProgramCacheKey = function () { return 'atleta5|' + ROSTO.olhoY + '|' + ROSTO.bocaY + '|' + padrao; };
    return m;
  }
  // olhos: com a foto, mostram os olhos da própria foto (projetados do mesmo jeito)
  function olhosAtleta(T, base, U) {
    var m = base.clone();
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uFoto = U.uFoto; sh.uniforms.uTemFoto = U.uTemFoto; sh.uniforms.uFotoO = U.uFotoO; sh.uniforms.uFotoAx = U.uFotoAx; sh.uniforms.uFotoAy = U.uFotoAy;
      sh.vertexShader = 'varying vec3 vBind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvBind = position;');
      sh.fragmentShader = 'varying vec3 vBind; uniform sampler2D uFoto; uniform float uTemFoto; uniform vec2 uFotoO; uniform vec2 uFotoAx; uniform vec2 uFotoAy;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n\tif (uTemFoto > 0.5) { vec2 uv = uFotoO + vBind.x * uFotoAx + (vBind.y - ' + ROSTO.olhoY.toFixed(3) + ') * uFotoAy; diffuseColor.rgb = texture2D(uFoto, vec2(uv.x, 1.0 - uv.y)).rgb; }');
    };
    m.customProgramCacheKey = function () { return 'atleta-olhos|' + ROSTO.olhoY; };
    return m;
  }

  // ---------- arte da camisa: costas (nome e número) à esquerda, frente (escudo, patrocínio, número) à direita ----------
  function arteCamisa(j, Tm, cores, goleiro) {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; var x = cv.getContext('2d');
    var num = String(j.numero || ''), nome = String(j.nomeCamisa || j.nome || '').split(' ').slice(-1)[0].toUpperCase().slice(0, 11);
    var u = Tm.uniforme || {};
    var corNum = hexOk(u.numero, cores.num);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    var semContorno = u.contornoNumero === 'nao';
    function texto(t, cx, cy, px, contorno) {
      x.font = fonteNum(u, px);
      if (semContorno) contorno = null;
      if (contorno) { x.lineWidth = Math.max(3, px * 0.09); x.strokeStyle = contorno; x.strokeText(t, cx, cy); }
      x.fillStyle = corNum; x.fillText(t, cx, cy);
    }
    var contorno = cores.contorno;
    // costas: nome em cima, número grande
    var largNome = nome.length > 8 ? 26 : 32;
    texto(nome, 128, 34, largNome, contorno);
    texto(num, 128, 150, num.length > 1 ? 132 : 150, contorno);
    // frente: escudo no peito esquerdo (lado direito de quem olha), número pequeno do outro lado, patrocínio no meio
    var E = raiz.LigaEscudo;
    var emb = u.emblema || 'escudo', noCentro = u.posEmblema === 'centro', ex = noCentro ? 256 + 128 - 34 : 256 + 160, ey = noCentro ? 14 : 18, et = noCentro ? 68 : 62;
    if (!cores.semPeito && emb === 'escudo' && E && E.desenharDoTime && Tm.sigla) { // com o uniforme subido, o escudo e o patrocínio já vêm na imagem
      var ce = document.createElement('canvas'); ce.width = ce.height = 128;
      try { E.desenharDoTime(ce.getContext('2d'), 128, Tm.sigla); x.drawImage(ce, ex, ey, et, et); } catch (e) { /* sem escudo */ }
    } else if (!cores.semPeito && (emb === 'sigla' || emb === 'circulo' || emb === 'bordado') && Tm.sigla) { // emblema só com a sigla, na fonte escolhida
      x.save(); var cxE = ex + et / 2, cyE = ey + et / 2;
      if (emb !== 'sigla') { x.beginPath(); x.arc(cxE, cyE, et * 0.46, 0, Math.PI * 2); x.lineWidth = emb === 'bordado' ? 5 : 3; x.strokeStyle = corNum; x.stroke(); }
      x.font = (FONTES_NUMERO[u.fonteEmblema] || FONTES_NUMERO.bloco).replace('{p}', Math.round(et * (emb === 'sigla' ? 0.42 : 0.34))).replace('{q}', Math.round(et * (emb === 'sigla' ? 0.5 : 0.4)));
      x.fillStyle = corNum; x.fillText(String(Tm.sigla).slice(0, 4), cxE, cyE + 1); x.restore();
    }
    texto(num, noCentro ? 256 + 60 : 256 + 92, 50, 40, contorno);
    var patro = goleiro ? (u.patrocinio || '') : (u.patrocinio || '');
    var pimg = !cores.semPeito && E && E.imagemDoTime && Tm.sigla ? E.imagemDoTime(Tm.sigla, 'patrocinio') : null;
    if (pimg) { // arte do patrocínio que o dono subiu, no meio do peito
      var pe = Math.min(220 / pimg.naturalWidth, 78 / pimg.naturalHeight), pw = pimg.naturalWidth * pe, ph = pimg.naturalHeight * pe;
      try { x.drawImage(pimg, 256 + 128 - pw / 2, 150 - ph / 2, pw, ph); } catch (e) { /* imagem ainda carregando */ }
    } else if (patro && !cores.semPeito) {
      x.save(); x.font = '900 36px "Arial Black", Impact, system-ui, sans-serif';
      var w = x.measureText(patro.toUpperCase()).width, esc = Math.min(1, 220 / Math.max(1, w));
      x.translate(256 + 128, 150); x.scale(esc, 1);
      x.lineWidth = 4; x.strokeStyle = contorno; x.strokeText(patro.toUpperCase(), 0, 0); x.fillStyle = corNum; x.fillText(patro.toUpperCase(), 0, 0);
      x.restore();
    }
    return cv;
  }
  // contraste: número branco em camisa escura, escuro em camisa clara
  function luz(hex) { var n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }

  // ---------- cabelos do modelo (presos no osso da cabeça) ----------
  var CABELO_MODELO = { raspado: 'Raspado', degrade: 'Raspado', black: 'Raspado', cacheado: 'Raspado', dreads: 'Raspado', trancas: 'Raspado',
                        moicano: 'Raspado', curto: 'Social', social: 'Social', franja: 'Social', topete: 'Social', undercut: 'Social',
                        espetado: 'Raspado', rabo: 'Social', coque: 'Social', longo: 'Longo' };
  // estes ganham, por cima, as peças antigas (volume do black, cachos, dreads...)
  var CABELO_EXTRA = { black: 1, cacheado: 1, dreads: 1, trancas: 1, moicano: 1, rabo: 1, coque: 1, espetado: 1, topete: 1 };
  // boneco realista (MakeHuman, CC0): 9 cabelos de verdade, as peças antigas só onde não tem malha
  var CABELO_REAL = { raspado: 'Raspado', degrade: 'Arrumado', moicano: 'Raspado', espetado: 'Curto', black: 'Black', cacheado: 'Black',
                      dreads: 'Liso', trancas: 'Trancas', curto: 'Curto', topete: 'Baguncado', franja: 'Topete', social: 'Social',
                      undercut: 'Social', rabo: 'Rabo', coque: 'Coque', longo: 'Longo' };
  var MALHAS_CABELO = ['Raspado', 'Social', 'Curto', 'Topete', 'Black', 'Longo', 'Rabo', 'Coque', 'Trancas', 'Arrumado', 'Baguncado', 'Liso'];
  var EXTRA_REAL = {}; // nada de peça solta no boneco realista
  // raspado e degradê: sombra dos fios na pele da cabeça; moicano: só a faixa do meio
  var RASPA = { careca: 0, raspado: 0.5, degrade: 0.45, moicano: 0.55, undercut: 0.4 };
  // medidas que o próprio modelo traz (o realista tem a cabeça um pouco mais baixa)
  var CAB_Y = 1.71, ACESS_Y = 1.705, ESC_CAB = 1.045, ESC_BARBA = 1.02;
  // lóbulo da orelha do boneco realista (medido na malha, pose de origem): o brinco fica pendurado aqui
  var ORELHA = { x: 0.079, y: 1.64, z: -0.012 };
  function medidasDoModelo(B) {
    var ud = (B && B.cena && B.cena.userData) || {};
    if (ud.ligaRosto) for (var k in ROSTO) if (typeof ud.ligaRosto[k] === 'number') ROSTO[k] = ud.ligaRosto[k];
    if (typeof ud.ligaCabecaY === 'number') { CAB_Y = ud.ligaCabecaY + 0.005; ACESS_Y = ud.ligaCabecaY; }
    if (typeof ud.ligaCabeloEscala === 'number') { ESC_CAB = ud.ligaCabeloEscala; ESC_BARBA = 1.0; }
    return ud.ligaTipo === 'realista';
  }

  // desenho da chuteira e do meião escolhido pelo jogador (número que o shader entende)
  var EST_CHUT = { lisa: 0, bico: 1, risca: 2, degrade: 3, sola: 4, faixas: 5, calcanhar: 6, colarinho: 7, raio: 8, pontilhada: 9, camuflada: 10, dentro: 11,
                   quadriculada: 12, chama: 13, cadarco: 14, travas: 15, marmore: 16, listrada: 17, time: 18 },
      EST_MEIAO = { liso: 0, listras: 1, listrado: 2, punho: 3, faixa: 4, pontilhado: 5, metade: 6, losango: 7 };
  // uniforme que o dono subiu: tira o fundo, separa frente e costas e guarda uma textura por time
  var CACHE_UNI = {};
  // as peças que o dono subiu viram uma textura de 6 casas (frente, costas, lado / calção, calção de costas) e as cores
  // do meião e da chuteira. A imagem do uniforme inteiro já é separada sozinha; as outras são opcionais.
  var PECAS_UNI = { frente: 'uniforme', costas: 'uniformeCostas', lado: 'uniformeLado', calcao: 'uniformeCalcao', meiao: 'uniformeMeiao', chuteira: 'uniformeChuteira' };
  P.texturaUniforme = function (Tm) {
    var E = raiz.LigaEscudo, T = this.T;
    if (!E || !E.imagemDoTime || !Tm || !Tm.sigla) return null;
    var ims = {}, chave = Tm.sigla, tem = false;
    Object.keys(PECAS_UNI).forEach(function (k) { var im = E.imagemDoTime(Tm.sigla, PECAS_UNI[k]); if (im && (im.naturalWidth || im.width)) { ims[k] = im; tem = true; chave += '|' + k + (im.src || '').slice(-40); } });
    if (!tem) return null;
    if (CACHE_UNI[chave]) return CACHE_UNI[chave];
    function ler(img) {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, esc = Math.min(1, 900 / Math.max(w, h));
      var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * esc)); cv.height = Math.max(1, Math.round(h * esc));
      var x = cv.getContext('2d'); x.drawImage(img, 0, 0, cv.width, cv.height);
      try { var d = x.getImageData(0, 0, cv.width, cv.height); return { cv: cv, x: x, d: d }; } catch (e) { return null; }
    }
    var out = document.createElement('canvas'); out.width = 1536; out.height = 1024;
    var o = out.getContext('2d'), res = { costas: false, calcao: false, calcaoCostas: false, lado: false, manga: null, meiao: null, chuteira: null };
    function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
    function casa(L, cx, cy, caixa, cor) {
      o.fillStyle = cor ? rgb(cor) : '#888888'; o.fillRect(cx * 512, cy * 512, 512, 512);
      o.drawImage(L.cv, caixa.x, caixa.y, caixa.w, caixa.h, cx * 512, cy * 512, 512, 512);
    }
    function preparar(img) { var L = ler(img); return L; }
    var F = ims.frente ? preparar(ims.frente) : null, A = null;
    if (F) { A = UF.analisar(F.d.data, F.cv.width, F.cv.height); F.x.putImageData(F.d, 0, 0); }
    if (A && A.camisa) {
      casa(F, 0, 0, A.camisa.tronco, A.camisa.cor);
      if (A.costas) { casa(F, 1, 0, A.costas.tronco, A.costas.cor); res.costas = true; }
      res.manga = A.camisa.corManga;
      if (A.camisa.mangaCaixa) { casa(F, 2, 1, A.camisa.mangaCaixa, A.camisa.corManga); res.mangaImg = true; }
      if (A.calcao) { var cc = UF.duasCores(F.d.data, F.cv.width, A.calcao.caixa); casa(F, 0, 1, A.calcao.caixa, cc && cc[0]); res.calcao = true;
        if (A.calcaoCostas) { casa(F, 1, 1, A.calcaoCostas.caixa, cc && cc[0]); res.calcaoCostas = true; } }
      if (A.meiao) res.meiao = A.meiao;
      if (A.chuteira) res.chuteira = A.chuteira;
    } else if (!ims.costas && !ims.lado && !ims.calcao && !ims.meiao && !ims.chuteira) return null;
    function sozinha(k) { var L = ims[k] ? ler(ims[k]) : null; if (!L) return null; var r = UF.peca(L.d.data, L.cv.width, L.cv.height); L.x.putImageData(L.d, 0, 0); return r ? { L: L, r: r } : null; }
    var c = sozinha('costas'); if (c) { casa(c.L, 1, 0, c.r.camisa.tronco, c.r.camisa.cor); res.costas = true; if (!A || !A.camisa) { casa(c.L, 0, 0, c.r.camisa.tronco, c.r.camisa.cor); } }
    var l = sozinha('lado'); if (l) { casa(l.L, 2, 0, l.r.caixa, l.r.cores && l.r.cores[0]); res.lado = true; res.manga = l.r.cores && l.r.cores[0]; }
    var k2 = sozinha('calcao'); if (k2) { casa(k2.L, 0, 1, k2.r.caixa, k2.r.cores && k2.r.cores[0]); res.calcao = true; res.calcaoCostas = false; }
    var m = sozinha('meiao'); if (m && m.r.cores) res.meiao = m.r.cores;
    var ch = sozinha('chuteira'); if (ch && ch.r.cores) res.chuteira = ch.r.cores;
    var temCamisa = !!(A && A.camisa) || !!c;
    // sem foto das costas: as costas repetem o desenho da camisa (listras, cor) tirado da barra de baixo, sem o patrocínio do peito
    if (!res.costas && A && A.camisa) { var tr = A.camisa.tronco, fy = Math.round(tr.h * 0.72);
      o.fillStyle = rgb(A.camisa.cor || [128, 128, 128]); o.fillRect(512, 0, 512, 512);
      o.drawImage(F.cv, tr.x, tr.y + fy, tr.w, Math.max(1, Math.round(tr.h * 0.96) - fy), 512, 0, 512, 512); res.costas = true; }
    var tx = new T.CanvasTexture(out); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4; tx.needsUpdate = true;
    var cor = function (q) { return q ? new T.Color(rgb(q)) : null; };
    return (CACHE_UNI[chave] = { tex: temCamisa ? tx : null, temCamisa: temCamisa, mangaImg: !!res.mangaImg, costas: res.costas, lado: res.lado, calcao: res.calcao, calcaoCostas: res.calcaoCostas,
      manga: cor(res.manga), meiao: res.meiao ? [cor(res.meiao[0]), cor(res.meiao[1])] : null, chuteira: res.chuteira ? [cor(res.chuteira[0]), cor(res.chuteira[1])] : null });
  };

  // ---------- montar ----------
  P.montarAtleta = function (g, Tm, t, j, goleiro, V, hc, B, opcoes) {
    var T = this.T, G = this.geo, op = opcoes || {};
    var realista = medidasDoModelo(B);
    // o mesmo avatar da tela de montar (normalizado igual à vitrine): o que falta vem do mesmo sorteio, não muda no jogo
    var v = j.visual ? (V && V.normalizarVisual ? V.normalizarVisual(j.visual, j.id || j.nome, j.pos) : j.visual) : (V ? V.gerarVisual(j.nome, j.pos) : {});
    var cor = V ? V.cores(v) : { pele: '#c18a5e', cabelo: '#141110', chuteira: '#121212' };
    var u = Tm.uniforme || {};
    var c1 = op.camisa || (hc ? (t === 0 ? '#ffd60a' : '#00e5ff') : (goleiro ? hexOk(u.goleiro, '#f97316') : Tm.cores.primaria));
    var c2 = op.detalhe || (hc ? c1 : (goleiro ? '#111827' : hexOk(u.detalhe, Tm.cores.secundaria)));
    var modelo = op.padrao !== undefined ? op.padrao : (goleiro || hc ? 'lisa' : (UNI && UNI.existe(u.modelo) ? u.modelo : 'lisa'));
    var padraoGlsl = UNI ? UNI.glsl(modelo) : 'if (p.y > 1.49) c = uC2;';
    var calcao = op.calcao || (hc ? '#ffffff' : (goleiro ? '#111827' : hexOk(u.calcao, Tm.cores.secundaria)));
    var meiao = op.meiao || (hc ? c1 : (goleiro ? hexOk(u.goleiro, '#f97316') : hexOk(u.meiao, Tm.cores.primaria)));
    var manga = op.manga || hexOk(u.manga, c1);
    var escuro = luz(c1) < 0.55;
    var uniImg = op.semUniforme || goleiro || hc ? null : this.texturaUniforme(Tm);
    var chutTime = v.estiloChuteira === 'time' && !hc; // chuteira personalizada nas cores do time
    var arte = op.semArte ? null : this.texturaCanvas(arteCamisa(j, Tm, { semPeito: !!(uniImg && uniImg.tex), num: goleiro ? (escuro ? '#ffffff' : '#111111') : hexOk(u.numero, escuro ? '#ffffff' : '#111111'), contorno: escuro ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.6)' }, goleiro));
    var C = function (h) { return new T.Color(h); };
    var modeloG = B.clonar(B.cena), ossos = {}, malhas = {};
    modeloG.updateMatrixWorld(true);
    modeloG.traverse(function (o) { if (o.isBone) ossos[o.name] = o; if (o.isMesh) malhas[o.name] = o; });
    var mBase = malhas.Corpo.material;
    var barbaPintada = !!(B && B.cena && B.cena.userData && B.cena.userData.ligaBarbaPintada);
    var mCorpo = corpoAtleta(T, mBase, { pele: op.pele || cor.pele, barba: barbaPintada ? (TIPO_BARBA[v.barba] || 0) : 0, corBarba: new T.Color(cor.barba || cor.cabelo).multiplyScalar(0.9),
      rosto: realista ? [v.queixo | 0, v.macas | 0, v.boca | 0, v.orelhas | 0] : null, marca: realista ? v.marca | 0 : 0,
      raspa: barbaPintada ? (RASPA[v.cabelo] || 0) : 0, camisa: C(c1), c2: C(c2), manga: C(manga), calcao: C(calcao), meiao: uniImg && uniImg.meiao ? uniImg.meiao[0] : C(meiao),
      chuteira: uniImg && uniImg.chuteira ? uniImg.chuteira[0] : C(op.chuteira || (chutTime ? c1 : cor.chuteira)), luvaCor: C(goleiro ? hexOk(u.luva, '#f1f5f9') : '#f1f5f9'), luva: goleiro || v.luva === 'sim',
      mangaLonga: goleiro || op.mangaLonga || (u.mangaTipo ? u.mangaTipo === 'longa' : v.manga === 'longa'), meiaoBaixo: v.meiao === 'baixo', golaV: u.gola === 'v', padrao: padraoGlsl, arte: arte,
      golaFrente: GOLA_FRENTE[u.gola] || 0, golaTipo: GOLA_TIPO[u.gola] || 0, punho: PUNHO[u.punho] || 0, tecido: TECIDO[u.tecido] || 0,
      estChut: EST_CHUT[v.estiloChuteira] || 0, chuteira2: uniImg && uniImg.chuteira ? uniImg.chuteira[1] : C(op.chuteira2 || (chutTime ? c2 : cor.chuteira2) || '#f2f2f2'), cano: v.cano === 'alto',
      estMeiao: EST_MEIAO[v.estiloMeiao] || 0, meiao2: uniImg && uniImg.meiao ? uniImg.meiao[1] : C(op.meiao2 || (hc ? '#000000' : c2)),
      uni: uniImg && uniImg.tex ? uniImg : null });
    var U = mCorpo.userData.u;
    malhas.Corpo.material = mCorpo;
    var mOlhos = olhosAtleta(T, malhas.Olhos.material, U); malhas.Olhos.material = mOlhos;
    var corCab = new T.Color(cor.cabelo).multiplyScalar(barbaPintada ? 1.15 : 1.5);
    var mCab = new T.MeshStandardMaterial({ map: malhas.Sobrancelha.material.map, color: corCab, roughness: 0.82, side: T.DoubleSide, alphaTest: malhas.Sobrancelha.material.alphaTest || 0, transparent: !!malhas.Sobrancelha.material.transparent });
    malhas.Sobrancelha.material = mCab;
    if (realista && v.sobrancelha) sobrancelhaDe(T, malhas.Sobrancelha, mCab, v.sobrancelha | 0);
    [malhas.Corpo, malhas.Olhos, malhas.Sobrancelha].forEach(function (o) { o.castShadow = true; o.frustumCulled = false; o.userData.compartilhada = true; });
    // cabelo e barba do modelo: escolhe e prende na cabeça
    var cabeca = ossos.Head, cabeloModelo = v.cabelo === 'careca' ? null : ((realista ? CABELO_REAL : CABELO_MODELO)[v.cabelo] || 'Social');
    var barba = v.barba && v.barba !== 'nenhuma' && !barbaPintada;
    // rosto escolhido: formato, olhos e nariz mexem no próprio modelo (cabelo e sobrancelha acompanham)
    var morfos = [MORFO_FORMATO[v.formato | 0], MORFO_OLHOS[v.olhos | 0], MORFO_NARIZ[v.nariz === undefined ? 1 : v.nariz | 0]];
    modeloG.traverse(function (o) {
      if (!o.isMesh || !o.morphTargetDictionary || !o.morphTargetInfluences) return;
      for (var i = 0; i < o.morphTargetInfluences.length; i++) o.morphTargetInfluences[i] = 0;
      morfos.forEach(function (n, i) { var k = n ? o.morphTargetDictionary[n] : undefined; if (k !== undefined) o.morphTargetInfluences[k] = FORCA_MORFO[i]; });
      // os 60 ajustes finos (de -1 a 1) que a pessoa escolheu no painel
      var ro = v.rosto || {};
      for (var nm in ro) { var ki = o.morphTargetDictionary['r_' + nm]; if (ki !== undefined) o.morphTargetInfluences[ki] = +ro[nm] || 0; }
    });
    // dentes e língua (só aparecem quando a boca abre)
    ['Dentes', 'Lingua'].forEach(function (nome) {
      var d = malhas[nome]; if (!d) return;
      var mt = d.material; d.material = new T.MeshStandardMaterial({ map: mt.map, color: nome === 'Dentes' ? 0xf2efe6 : 0xc7686a, roughness: nome === 'Dentes' ? 0.35 : 0.55,
        alphaTest: mt.alphaTest || 0, side: T.FrontSide });
      d.castShadow = false; d.frustumCulled = false; d.userData.compartilhada = true;
    });
    (realista ? MALHAS_CABELO.concat(['Barba']) : ['Raspado', 'Social', 'Longo', 'Barba']).forEach(function (nome) {
      var h = malhas[nome]; if (!h) return;
      var usa = nome === 'Barba' ? barba : nome === cabeloModelo;
      if (!usa || !cabeca) { h.parent.remove(h); return; }
      var mh = new T.MeshStandardMaterial({ map: h.material.map, color: corCab, roughness: 0.8, side: T.DoubleSide, alphaTest: h.material.alphaTest || 0, transparent: nome === 'Barba' && v.barba === 'rala', opacity: v.barba === 'rala' ? 0.55 : 1 });
      if (v.cabelo === 'moicano' && nome !== 'Barba') { // moicano: só a faixa do meio da cabeça
        mh.onBeforeCompile = function (sh) {
          sh.vertexShader = 'varying vec3 vPosC;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvPosC = position;');
          sh.fragmentShader = 'varying vec3 vPosC;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n\tif (abs(vPosC.x) > 0.024) discard;');
        };
        mh.customProgramCacheKey = function () { return 'cabelo-moicano'; };
      }
      h.material = mh; h.castShadow = true; h.userData.compartilhada = true;
      // um tiquinho maior que a cabeça do atleta, pra não sumir dentro dela
      var s = nome === 'Barba' ? ESC_BARBA : ESC_CAB; h.scale.setScalar(s); h.position.set(0, CAB_Y * (1 - s), 0.005 * (1 - s));
      h.updateMatrixWorld(true); cabeca.attach(h);
    });
    // peças antigas de cabelo e acessórios (testeira, brinco, corrente, óculos...) no mesmo lugar da cabeça
    var raizB = new T.Group(), corpo = new T.Group(); raizB.add(corpo); corpo.add(modeloG);
    var largura = v.porte === 'forte' ? 1.06 : v.porte === 'magro' ? 0.95 : 1;
    var escala = clamp((v.altura || 178) / 181, 0.88, 1.12);
    raizB.scale.set(escala * largura, escala, escala * largura);
    if (cabeca && G && !op.semAcessorios) {
      var cab = new T.Group(); cab.position.set(0, ACESS_Y, 0.0);
      // entra no boneco antes de ir pra cabeça: assim a altura do jogador (escala) não joga o brinco pra cima
      modeloG.add(cab); modeloG.updateMatrixWorld(true); cabeca.attach(cab);
      var dentro = new T.Group(); dentro.scale.setScalar(0.86); cab.add(dentro);
      var add = function (pai, geo, mat, x, y, z, sx, sy, sz) {
        var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
        if (sx) m.scale.set(sx, sy || sx, sz || sx); m.castShadow = true; pai.add(m); return m;
      };
      if ((realista ? EXTRA_REAL : CABELO_EXTRA)[v.cabelo]) this.cabelo(dentro, v, new T.MeshStandardMaterial({ color: cor.cabelo, roughness: 0.85 }), G, add, Tm);
      else { if (v.faixa === 'testeira') add(dentro, G.faixa, new T.MeshStandardMaterial({ color: Tm.cores.secundaria }), 0, 0.045, 0); this.acessoriosCabeca(dentro, v, G, add, Tm, realista ? { x: ORELHA.x / 0.86, y: (ORELHA.y - ACESS_Y) / 0.86, z: ORELHA.z / 0.86, olhoY: (ROSTO.olhoY - ACESS_Y) / 0.86 + 0.004 } : null); }
    }
    // pulso e braço
    var selfA = this, vA = new T.Vector3(), vB = new T.Vector3();
    if (!op.semAcessorios) [['l', -1], ['r', 1]].forEach(function (par) {
      var ante = ossos['lowerarm_' + par[0]], mao = ossos['hand_' + par[0]], br = ossos['upperarm_' + par[0]];
      if (!ante || !mao || !br) return;
      selfA.acessoriosBraco(par[1], ante, br, v, Tm, function (osso, m, tt) {
        var fim = osso === ante ? mao : ante;
        osso.getWorldPosition(vA); fim.getWorldPosition(vB); modeloG.worldToLocal(vA); modeloG.worldToLocal(vB);
        m.position.copy(vA).lerp(vB, tt); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vB.clone().sub(vA).normalize());
        m.scale.multiplyScalar(0.9); m.castShadow = true; modeloG.add(m); m.updateMatrixWorld(true); osso.attach(m);
      });
    });
    // movimentos
    var mixer = new T.AnimationMixer(modeloG), fase = Math.random();
    function acao(nome, umaVez) {
      var c = T.AnimationClip.findByName(B.clipes, nome); if (!c) return null;
      var a = mixer.clipAction(c);
      if (umaVez) { a.setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; a.enabled = true; a.setEffectiveWeight(0); }
      else { a.play(); a.time = fase * c.duration; a.setEffectiveWeight(0); }
      return a;
    }
    var A = { parado: acao('Parado'), anda: acao('Andando'), trote: acao('Trote'), corre: acao('Pique'),
              pulo: acao('PuloInicio', true), cabeceio: acao('Impulso', true), carrinho: acao('CarrinhoInicio', true), trombada: acao('Trombada', true),
              derrubado: acao('Derrubado', true), levantar: acao('Levantando', true), arremesso: acao('Arremesso', true), reclamar: acao('Reclamando', true),
              sim: acao('Sim', true), palmas: acao('Danca'), falando: acao('Falando'), bracos: acao('BracosCruzados') };
    if (A.parado) A.parado.setEffectiveWeight(1);
    // marcador no chão e cartão com foto
    var marcador = null, cartao = null, pos = new T.Group(); pos.add(raizB);
    if (!op.semMarcador) {
      var mc = document.createElement('canvas'); mc.width = mc.height = 64; var m2 = mc.getContext('2d');
      m2.strokeStyle = hc ? c1 : Tm.cores.primaria; m2.lineWidth = 6;
      if (t === 0) { m2.beginPath(); m2.arc(32, 32, 26, 0, Math.PI * 2); m2.stroke(); } else m2.strokeRect(7, 7, 50, 50);
      marcador = new T.Mesh(new T.PlaneGeometry(1.3, 1.3), new T.MeshBasicMaterial({ map: this.texturaCanvas(mc), transparent: true, depthWrite: false, opacity: 0.7 }));
      marcador.rotation.x = -Math.PI / 2; marcador.position.y = 0.03; pos.add(marcador);
      cartao = new T.Sprite(new T.SpriteMaterial({ map: null, depthTest: false })); cartao.scale.set(0.8, 1.1, 1); cartao.position.y = 2.75; cartao.renderOrder = 5; pos.add(cartao);
    }
    if (g) g.add(pos);
    var pe = hashTxt(j.nome) % 5 === 0 ? 'l' : 'r';
    var J = { g: pos, raiz: raizB, corpo: corpo, modelo: modeloG, mixer: mixer, A: A, animado: true, atleta: true,
              rosto: { visible: false }, mRosto: { map: null, needsUpdate: false }, U: U, mCorpo: mCorpo, fotoAtual: null,
              cabeca: cabeca, pescoco: ossos.neck_01, tronco: ossos.spine_03, ossos: ossos, restGF: restGF(T, B, modeloG, ossos),
              coxa: ossos['thigh_' + pe], canela: ossos['calf_' + pe],
              ossosBraco: { L: { braco: ossos.upperarm_l, antebraco: ossos.lowerarm_l, mao: ossos.hand_l },
                            R: { braco: ossos.upperarm_r, antebraco: ossos.lowerarm_r, mao: ossos.hand_r } },
              marcador: marcador || { visible: false }, cartao: cartao || { visible: false, material: {}, scale: { set: function () {} }, position: {} },
              chave: '', goleiro: goleiro, visual: v, escala: escala, dir: t === 0 ? Math.PI / 2 : -Math.PI / 2,
              vel: 0, velAnt: 0, inclina: 0, chute: 0, especial: null, mergulho: null, esperaPulo: 0, queda: null };
    var self = this;
    J.definirFoto = function (img) { self.fotoNoRosto(J, img); };
    // boca e expressão: pesos das formas de fala (v_A, v_O, v_M...) e de expressão (e_sorriso, e_piscaE...), de 0 a 1
    var comMorfo = []; modeloG.traverse(function (o) { if (o.isMesh && o.morphTargetDictionary && o.morphTargetInfluences) comMorfo.push(o); });
    J.expressao = function (pesos) {
      comMorfo.forEach(function (o) {
        var d = o.morphTargetDictionary, f = o.morphTargetInfluences;
        for (var n in d) if (n.charAt(1) === '_' && (n.charAt(0) === 'v' || n.charAt(0) === 'e')) f[d[n]] = (pesos && pesos[n]) || 0;
      });
    };
    return J;
  };

  // ---------- rosto da foto moldado na cabeça ----------
  var marcas = typeof WeakMap !== 'undefined' ? new WeakMap() : null, detector = null;
  function carregarDetector() {
    if (detector) return detector;
    detector = (async function () {
      var vis = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
      var fs = await vis.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      return vis.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task' },
                                                       runningMode: 'IMAGE', numFaces: 1 });
    })();
    detector.catch(function () { detector = null; });
    return detector;
  }
  // olhos e boca na foto (0..1, y pra baixo). Sem o detector, usa o rosto centralizado (retrato padrão)
  function pontosPadrao(img) {
    var w = img.width || img.naturalWidth || 1, h = img.height || img.naturalHeight || 1, k = w / h;
    var dist = 0.3 * Math.min(1, 1 / k);
    return { eE: [0.5 - dist / 2, 0.43], eD: [0.5 + dist / 2, 0.43], boca: [0.5, 0.43 + dist * 1.15 * k], estimado: true };
  }
  function pontosDaFoto(img) {
    if (marcas && marcas.has(img)) return Promise.resolve(marcas.get(img));
    return carregarDetector().then(function (d) {
      var r = d.detect(img), L = r && r.faceLandmarks && r.faceLandmarks[0];
      if (!L) throw new Error('sem rosto');
      function med(ix) { var x = 0, y = 0; ix.forEach(function (i) { x += L[i].x; y += L[i].y; }); return [x / ix.length, y / ix.length]; }
      // índices da malha de 468 pontos: olho da esquerda da imagem, olho da direita, boca
      var p = { eE: med([33, 133, 159, 145]), eD: med([362, 263, 386, 374]), boca: med([13, 14, 78, 308]) };
      if (marcas) marcas.set(img, p);
      return p;
    });
  }
  // cor média da pele da foto (bochechas)
  function peleDaFoto(img, p) {
    try {
      var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d');
      x.drawImage(img, 0, 0, 64, 64);
      var dx = (p.eD[0] - p.eE[0]), soma = [0, 0, 0], n = 0;
      [[p.eE[0], p.eE[1] + dx * 0.6], [p.eD[0], p.eD[1] + dx * 0.6], [(p.eE[0] + p.eD[0]) / 2, p.eE[1] - dx * 0.55]].forEach(function (q) {
        var d = x.getImageData(clamp(Math.round(q[0] * 64) - 2, 0, 59), clamp(Math.round(q[1] * 64) - 2, 0, 59), 4, 4).data;
        for (var i = 0; i < d.length; i += 4) { soma[0] += d[i]; soma[1] += d[i + 1]; soma[2] += d[i + 2]; n++; }
      });
      if (!n) return null;
      var c = soma.map(function (s) { return Math.round(s / n); });
      return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
    } catch (e) { return null; }
  }
  P.fotoNoRosto = function (J, img) {
    var U = J.U, T = this.T, self = this;
    if (!U) return;
    if (!img) { U.uTemFoto.value = 0; J.fotoAtual = null; return; }
    if (J.fotoAtual === img) return;
    J.fotoAtual = img;
    var tx = new T.Texture(img); tx.colorSpace = T.SRGBColorSpace; tx.needsUpdate = true; tx.anisotropy = 4;
    if (U.uFoto.value) U.uFoto.value.dispose();
    U.uFoto.value = tx;
    function aplicar(p) {
      if (J.fotoAtual !== img) return;
      var w = img.width || img.naturalWidth || 1, h = img.height || img.naturalHeight || 1;
      // vetor entre os olhos na foto (em fração da largura e da altura) vale 0,064 m no modelo
      var ex = (p.eD[0] - p.eE[0]), ey = (p.eD[1] - p.eE[1]);
      var mx = (p.eE[0] + p.eD[0]) / 2, my = (p.eE[1] + p.eD[1]) / 2;
      var bx = p.boca[0] - mx, by = p.boca[1] - my;
      U.uFotoO.value.set(mx, my);
      U.uFotoAx.value.set(ex / ROSTO.olhoDist, ey / ROSTO.olhoDist);
      U.uFotoAy.value.set(-bx / (ROSTO.olhoY - ROSTO.bocaY), -by / (ROSTO.olhoY - ROSTO.bocaY));
      var pele = peleDaFoto(img, p);
      if (pele) J.mCorpo.color.set(pele).multiplyScalar(1.12);
      U.uTemFoto.value = 1;
      if (J.sobrancelha !== false) J.modelo.traverse(function (o) { if (o.name === 'Sobrancelha') o.visible = false; });
      void w; void h;
    }
    aplicar(pontosPadrao(img));
    pontosDaFoto(img).then(aplicar, function () { /* fica o alinhamento padrão */ });
    void self;
  };

  // ---------- movimento ----------
  P.animarAtleta = function (J, dt, calmo, carregando, comBola) {
    var T = this.T, v = J.vel, A = J.A;
    var festa = !J.oficial && this.festa > 0 && this.festaTime >= 0 && this.jog && (this.jog.indexOf(J) < this.info.n ? 0 : 1) === this.festaTime && !calmo;
    var outra = 1;
    if (J.especial) {
      J.especial.fim -= dt;
      if (J.especial.fim <= 0) {
        J.especial.a.fadeOut(0.32);
        var depois = J.especial.depois; J.especial = null;
        if (depois) this.tocarUmaVez(J, depois);
      } else outra = J.especial.peso === undefined ? 0.1 : J.especial.peso;
    }
    // parado, andando, trote e pique misturados pela velocidade
    var wP = clamp(1 - v / 1.1, 0, 1), wA = clamp(1 - Math.abs(v - 1.6) / 1.3, 0, 1) * (v < 1.6 ? 1 : 1), wT = clamp(1 - Math.abs(v - 3.6) / 1.6, 0, 1), wC = clamp((v - 4.2) / 1.6, 0, 1);
    var soma = wP + wA + wT + wC || 1; wP /= soma; wA /= soma; wT /= soma; wC /= soma;
    if (festa && v < 2.5 && A.palmas) { A.palmas.setEffectiveWeight(outra); wP = wA = wT = wC = 0; } else if (A.palmas) A.palmas.setEffectiveWeight(0);
    if (A.parado) A.parado.setEffectiveWeight(wP * outra);
    if (A.anda) { A.anda.setEffectiveWeight(wA * outra); A.anda.timeScale = clamp(v / 1.4, 0.6, 1.6); }
    if (A.trote) { A.trote.setEffectiveWeight(wT * outra); A.trote.timeScale = clamp(v / 3.4, 0.75, 1.4); }
    if (A.corre) { A.corre.setEffectiveWeight(wC * outra); A.corre.timeScale = clamp(v / 6.5, 0.8, 1.35); }
    J.mixer.update(dt);
    if (J.gf) aplicarGF.call(this, T, J, dt, calmo);
    // inclina pra frente quando acelera e pro lado nas curvas
    var acel = (v - J.velAnt) / Math.max(dt, 1e-3); J.velAnt = v;
    J.inclina += (clamp(acel * 0.025 + (J.marcaPeso || 0) * 0.16, -0.12, 0.3) - J.inclina) * (1 - Math.exp(-dt * 6)); // marcando: corpo abaixado
    if (J.tronco && !J.especial && !J.mergulho) {
      J.raiz.updateMatrixWorld(true);
      var lado = new T.Vector3(Math.cos(J.dir), 0, -Math.sin(J.dir));
      girarOssoAt(T, J.tronco, lado, J.inclina);
    }
    // cabeceio: sobe e desce num arco, tronco vai pra trás e chicoteia pra frente, a cabeça bate na bola, braços abrem
    if (J.salto) {
      var sj = J.salto; sj.t += dt; var ks = clamp(sj.t / sj.dur, 0, 1), arcoS = Math.sin(ks * Math.PI);
      J.g.position.y += arcoS * (calmo ? 0.15 : 0.42);
      if (J.tronco && J.ossosBraco) {
        J.raiz.updateMatrixWorld(true);
        var eixoS = new T.Vector3(Math.cos(J.dir), 0, -Math.sin(J.dir)), golpe = ks < 0.45 ? -0.28 * (ks / 0.45) : -0.28 + 0.62 * Math.min(1, (ks - 0.45) / 0.25);
        girarOssoAt(T, J.tronco, eixoS, golpe * (1 - Math.max(0, ks - 0.8) / 0.2));
        if (J.cabeca) { J.raiz.updateMatrixWorld(true); girarOssoAt(T, J.cabeca, eixoS, ks > 0.45 && ks < 0.8 ? 0.35 : 0); }
        var fS = new T.Vector3(Math.sin(J.dir), 0, Math.cos(J.dir)), ladoS = eixoS;
        [['L', 1], ['R', -1]].forEach(function (pr) { var o = J.ossosBraco[pr[0]]; if (!o || !o.braco) return; var dS = ladoS.clone().multiplyScalar(pr[1] * 0.8).add(new T.Vector3(0, 0.35 * arcoS, 0)).add(fS.clone().multiplyScalar(0.2)).normalize(); apontarOssoAt(T, o.braco, o.antebraco, dS); });
      }
      if (sj.t >= sj.dur) J.salto = null;
    }
    // a cabeça acompanha a bola
    if (J.cabeca && this.bolaPos && !J.especial) {
      J.raiz.updateMatrixWorld(true);
      var pc = J.cabeca.getWorldPosition(_tmp1 || (_tmp1 = new T.Vector3()));
      var alvo = Math.atan2(this.bolaPos.x - pc.x, this.bolaPos.z - pc.z), dd = alvo - J.dir;
      while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      girarOssoAt(T, J.cabeca, _cima || (_cima = new T.Vector3(0, 1, 0)), clamp(dd, -1.0, 1.0) * 0.6);
    }
    // mergulho do goleiro
    if (J.mergulho) {
      var md = J.mergulho; md.t += dt;
      var k = clamp(md.t / 0.75, 0, 1), arco = Math.sin(k * Math.PI);
      J.corpo.rotation.z = -md.lado * Math.min(1.3, k * 2.6) * (k < 0.85 ? 1 : (1 - k) / 0.15);
      J.corpo.position.x = md.lado * 1.2 * Math.min(1, k * 1.6); J.corpo.position.y = arco * 0.4;
      if (J.ossosBraco) { // braços esticados pra bola
        J.raiz.updateMatrixWorld(true);
        var dirB = new T.Vector3(Math.cos(J.dir) * -md.lado, 0.6, -Math.sin(J.dir) * -md.lado).normalize();
        ['L', 'R'].forEach(function (l) { var o = J.ossosBraco[l]; apontarOssoAt(T, o.braco, o.antebraco, dirB); apontarOssoAt(T, o.antebraco, o.mao, dirB); });
      }
      if (md.t > 1.25) { J.mergulho = null; J.corpo.rotation.z = 0; J.corpo.position.set(0, 0, 0); }
    }
    // chute: perna de trás pra frente, braço do outro lado abre pro equilíbrio
    if (J.chute > 0 && J.coxa) {
      J.chute = Math.max(0, J.chute - dt);
      var f = 1 - J.chute / 0.42, ang, joelho;
      if (f < 0.35) { ang = 0.85 * (f / 0.35); joelho = 1.3 * (f / 0.35); }
      else if (f < 0.62) { var r = (f - 0.35) / 0.27; ang = 0.85 - 2.3 * r; joelho = 1.3 * (1 - r); }
      else { var r2 = (f - 0.62) / 0.38; ang = -1.45 * (1 - r2); joelho = 0.1 * r2; }
      J.raiz.updateMatrixWorld(true);
      var eixo = new T.Vector3(Math.cos(J.dir), 0, -Math.sin(J.dir));
      girarOssoAt(T, J.coxa, eixo, ang);
      J.raiz.updateMatrixWorld(true);
      girarOssoAt(T, J.canela, eixo, joelho);
      girarOssoAt(T, J.tronco, eixo, -ang * 0.18);
    }
    // bola nas mãos (goleiro ou lateral buscando): os dois braços pra frente
    if (carregando && J.ossosBraco && !J.especial) {
      J.raiz.updateMatrixWorld(true);
      var fr = new T.Vector3(Math.sin(J.dir), -0.35, Math.cos(J.dir)).normalize(), fr2 = new T.Vector3(Math.sin(J.dir), 0.15, Math.cos(J.dir)).normalize();
      ['L', 'R'].forEach(function (l) { var o = J.ossosBraco[l]; apontarOssoAt(T, o.braco, o.antebraco, fr); apontarOssoAt(T, o.antebraco, o.mao, fr2); });
    } else if (J.goleiro && v < 0.8 && !J.especial && !J.mergulho && J.ossosBraco && !calmo) { // goleiro pronto, braços abertos
      J.raiz.updateMatrixWorld(true);
      var ld = new T.Vector3(Math.cos(J.dir), 0, -Math.sin(J.dir)), fr3 = new T.Vector3(Math.sin(J.dir), 0, Math.cos(J.dir));
      [['L', 1], ['R', -1]].forEach(function (par) {
        var o = J.ossosBraco[par[0]], d = ld.clone().multiplyScalar(par[1] * 0.75).add(fr3.clone().multiplyScalar(0.45)).add(new T.Vector3(0, -0.45, 0)).normalize();
        apontarOssoAt(T, o.braco, o.antebraco, d); apontarOssoAt(T, o.antebraco, o.mao, d.clone().add(fr3.clone().multiplyScalar(0.6)).add(new T.Vector3(0, 0.5, 0)).normalize());
      });
    }
    J.corpo.rotation.x = carregando ? -0.04 : 0;
    void comBola;
  };
  // ===================== movimentos do Gameplay Football (League-Soccer, Apache-2.0) =====================
  // modelos/movimentos-gf.js traz a rotação no mundo de 17 juntas do esqueleto deles (em pé, em T, olhando pra frente,
  // como o nosso). Aqui cada osso do nosso atleta recebe essa rotação, corrigida pela diferença entre os dois esqueletos
  // em repouso, e o movimento entra por cima do que o boneco já faz, com entrada e saída suaves.
  var GF = null;
  var OSSOS_GF = [['pelvis', 0], ['spine_01', 1], ['spine_02', -1], ['spine_03', 2], ['neck_01', 3], ['head', 4],
                  ['upperarm_l', 5], ['lowerarm_l', 6], ['hand_l', 7], ['upperarm_r', 8], ['lowerarm_r', 9], ['hand_r', 10],
                  ['thigh_l', 11], ['calf_l', 12], ['foot_l', 13], ['thigh_r', 14], ['calf_r', 15], ['foot_r', 16]];
  // direção de cada osso no esqueleto deles em repouso (já em x esquerda, y cima, z frente)
  var DIR_GF = { spine_01: [0, 0.1667, 0.0138], spine_02: [0, 0.1667, 0.0138], spine_03: [0, 0.269, 0.0197], neck_01: [0, 0.108, 0.0209],
                 upperarm_l: [0.2887, 0, -0.0278], lowerarm_l: [0.286, 0, 0.0479], upperarm_r: [-0.2887, 0, -0.0278], lowerarm_r: [-0.286, 0, 0.0479],
                 thigh_l: [-0.0001, -0.4198, 0.0351], calf_l: [-0.0001, -0.4393, -0.0467], thigh_r: [0.0001, -0.4198, 0.0351], calf_r: [0.0001, -0.4393, -0.0467] };
  var FILHO = { spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'head', upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r',
                thigh_l: 'calf_l', calf_l: 'foot_l', thigh_r: 'calf_r', calf_r: 'foot_r' };
  function gfDados() {
    if (GF) return GF;
    var D = raiz.LigaMovimentosGF; if (!D || !D.dados) return null;
    var bin = raiz.atob ? raiz.atob(D.dados) : Buffer.from(D.dados, 'base64').toString('binary'), u = new Int8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = (bin.charCodeAt(i) << 24) >> 24;
    GF = { fps: D.fps, nj: D.juntas.length, u: u, por: {}, lista: [] };
    D.indice.forEach(function (e) { var c = { nome: e[0], dur: e[1], nq: e[2], off: e[3], bola: e[4] }; GF.por[c.nome] = c; GF.lista.push(c); });
    return GF;
  }
  // repouso do nosso esqueleto (uma vez por modelo): rotação de cada osso no espaço do boneco e a correção pro deles
  function restGF(T, B, modeloG, ossos) {
    if (B.restGF) return B.restGF;
    modeloG.updateMatrixWorld(true);
    var qm = modeloG.getWorldQuaternion(new T.Quaternion()).invert(), r = {};
    OSSOS_GF.forEach(function (par) {
      var o = ossos[par[0]]; if (!o) return;
      var q0 = qm.clone().multiply(o.getWorldQuaternion(new T.Quaternion())), C = new T.Quaternion();
      var f = ossos[FILHO[par[0]]], dg = DIR_GF[par[0]];
      if (f && dg) {
        var a = o.getWorldPosition(new T.Vector3()), b = f.getWorldPosition(new T.Vector3()), d = b.sub(a).applyQuaternion(qm).normalize();
        C.setFromUnitVectors(d, new T.Vector3(dg[0], dg[1], dg[2]).normalize());
      }
      r[par[0]] = C.multiply(q0); // C * R0
    });
    B.restGF = r;
    return r;
  }
  P.movimentosGF = function () { var g = gfDados(); return g ? g.lista.map(function (c) { return c.nome; }) : []; };
  P.duracaoGF = function (nome) { var g = gfDados(), c = g && g.por[nome]; return c ? c.dur : 0; };
  // toca um movimento: opcoes { espelho: canhoto, peso: 0 a 1 (quanto manda no corpo), vel: velocidade, entra, sai }
  P.tocarGF = function (J, nome, op) {
    var g = gfDados(), c = g && g.por[nome]; op = op || {};
    if (!c || !J || !J.atleta || !J.ossos || !J.restGF) return false;
    J.gf = { c: c, t: 0, vel: op.vel || 1, peso: op.peso === undefined ? 1 : op.peso, esp: !!op.espelho, entra: op.entra || 0.12, sai: op.sai || 0.2, depois: op.depois || null };
    J.chute = 0; J.salto = null;
    return true;
  };
  var _gq = null, _gq2 = null, _gq3 = null, _gqm = null;
  function quadroGF(g, c, k, j, esp, out) { // junta j do quadro k (espelho: troca os lados e reflete em x)
    if (esp) j = j >= 5 && j <= 10 ? (j <= 7 ? j + 3 : j - 3) : (j >= 11 ? (j <= 13 ? j + 3 : j - 3) : j);
    var o = c.off + k * (g.nj * 4 + 1) + j * 4, u = g.u;
    out.set(u[o] / 127, u[o + 1] / 127, u[o + 2] / 127, u[o + 3] / 127);
    if (esp) { out.y = -out.y; out.z = -out.z; }
    return out.normalize();
  }
  function aplicarGF(T, J, dt, calmo) {
    var a = J.gf, g = gfDados(); if (!g || !a) { J.gf = null; return; }
    a.t += dt * a.vel;
    if (a.t >= a.c.dur + a.sai) { J.gf = null; J.raiz.position.y = 0; if (a.depois) { if (a.depois.indexOf('/') > 0) P.tocarGF(J, a.depois, { peso: a.peso, entra: 0.05 }); else if (this.tocarUmaVez) this.tocarUmaVez(J, a.depois); } return; }
    if (!_gq) { _gq = new T.Quaternion(); _gq2 = new T.Quaternion(); _gq3 = new T.Quaternion(); _gqm = new T.Quaternion(); }
    var peso = a.peso * Math.min(1, a.t / a.entra) * (a.t > a.c.dur ? Math.max(0, 1 - (a.t - a.c.dur) / a.sai) : 1);
    if (calmo) peso *= 0.6;
    var fq = Math.min(a.c.nq - 1, Math.min(a.t, a.c.dur) * g.fps), k0 = Math.floor(fq), k1 = Math.min(a.c.nq - 1, k0 + 1), tt = fq - k0;
    J.modelo.updateMatrixWorld(true);
    J.modelo.getWorldQuaternion(_gqm);
    for (var i = 0; i < OSSOS_GF.length; i++) {
      var nome = OSSOS_GF[i][0], j = OSSOS_GF[i][1], o = J.ossos[nome], r0 = J.restGF[nome]; if (!o || !r0) continue;
      if (j < 0) { quadroGF(g, a.c, k0, 1, a.esp, _gq); _gq.slerp(quadroGF(g, a.c, k0, 2, a.esp, _gq2), 0.5); } // spine_02: entre o meio e o peito
      else { quadroGF(g, a.c, k0, j, a.esp, _gq); if (tt > 0.001) _gq.slerp(quadroGF(g, a.c, k1, j, a.esp, _gq2), tt); }
      _gq.premultiply(_gqm).multiply(r0); // mundo = boneco * deles * correção * repouso
      o.parent.getWorldQuaternion(_gq3).invert();
      _gq.premultiply(_gq3);
      o.quaternion.slerp(_gq, peso);
      o.updateWorldMatrix(false, true);
    }
    // altura do quadril (agachar, cair, pular)
    var b0 = a.c.off + k0 * (g.nj * 4 + 1) + g.nj * 4, dz = g.u[b0] / 100;
    J.raiz.position.y = dz * peso * (J.escala || 1);
  }
  var _tmp1 = null, _cima = null, _qa = null, _qb = null, _va = null, _vb = null, _vc = null, _q = null, _q2 = null, _v = null;
  function girarOssoAt(T, osso, eixoMundo, ang) {
    if (!osso || !ang) return;
    if (!_q) { _q = new T.Quaternion(); _q2 = new T.Quaternion(); _v = new T.Vector3(); }
    osso.parent.getWorldQuaternion(_q); _q.invert();
    _v.copy(eixoMundo).applyQuaternion(_q).normalize();
    osso.quaternion.premultiply(_q2.setFromAxisAngle(_v, ang));
  }
  function apontarOssoAt(T, osso, filho, dirMundo) {
    if (!osso || !filho) return;
    if (!_qa) { _qa = new T.Quaternion(); _qb = new T.Quaternion(); _va = new T.Vector3(); _vb = new T.Vector3(); _vc = new T.Vector3(); }
    osso.updateWorldMatrix(true, true);
    osso.getWorldPosition(_va); filho.getWorldPosition(_vb);
    _vc.subVectors(_vb, _va); if (_vc.lengthSq() < 1e-8) return; _vc.normalize();
    var R = _qb.setFromUnitVectors(_vc, dirMundo);
    osso.parent.getWorldQuaternion(_qa);
    var Pq = _qa.clone(), Pinv = _qa.clone().invert();
    osso.quaternion.copy(Pinv.multiply(R).multiply(Pq).multiply(osso.quaternion));
  }
  P.apontarOssoAt = function (osso, filho, dir) { apontarOssoAt(this.T, osso, filho, dir); };

  // ---------- trio de arbitragem com o mesmo corpo ----------
  P.arbitragemAtleta = function (g, info, ix, B) {
    var T = this.T, C = this.C, MH = C.h / 2, self = this;
    var juiz = this.oficialAtleta(g, B, 0);
    // cartão na mão direita e apito no peito
    var mCart = new T.MeshBasicMaterial({ color: 0xfacc15, side: T.DoubleSide });
    var cart = new T.Mesh(new T.PlaneGeometry(0.14, 0.2), mCart); cart.visible = false;
    var mao = juiz.ossosBraco.R.mao; juiz.modelo.updateMatrixWorld(true);
    var pm = mao.getWorldPosition(new T.Vector3()); cart.position.set(pm.x - 0.09, pm.y + 0.03, pm.z + 0.02); juiz.modelo.add(cart); cart.updateMatrixWorld(true); mao.attach(cart);
    juiz.cartaoMao = cart; juiz.mCart = mCart;
    var ass = [1, 2].map(function (k) {
      var a = self.oficialAtleta(g, B, k);
      var cv = document.createElement('canvas'); cv.width = cv.height = 32; var x = cv.getContext('2d');
      for (var a1 = 0; a1 < 4; a1++) for (var b1 = 0; b1 < 4; b1++) { x.fillStyle = (a1 + b1) % 2 ? '#facc15' : '#dc2626'; x.fillRect(a1 * 8, b1 * 8, 8, 8); }
      var band = new T.Group();
      var haste = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.55, 6), new T.MeshStandardMaterial({ color: 0x222222 })); haste.position.y = 0.2; band.add(haste);
      var pano = new T.Mesh(new T.PlaneGeometry(0.3, 0.22), new T.MeshBasicMaterial({ map: self.texturaCanvas(cv), side: T.DoubleSide }));
      pano.position.set(0, 0.35, -0.16); pano.rotation.y = Math.PI / 2; band.add(pano);
      var maoA = a.ossosBraco.R.mao; a.modelo.updateMatrixWorld(true);
      var pa = maoA.getWorldPosition(new T.Vector3()); band.position.set(pa.x - 0.07, pa.y, pa.z); band.rotation.z = Math.PI / 2;
      a.modelo.add(band); band.updateMatrixWorld(true); maoA.attach(band);
      a.pano = pano; a.zLinha = (k === 1 ? -1 : 1) * (MH + 1.1); a.g.position.set(0, 0, a.zLinha);
      return a;
    });
    this.oficiais = { ix: ix, juiz: juiz, ass: ass, modelo: true };
  };
  function virar(O, alvo, dt, k) { var d = alvo - O.dir; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; O.dir += d * (1 - Math.exp(-dt * k)); O.raiz.rotation.y = O.dir; }
  P.desenharOficiaisAtleta = function (fA, fB, alfa, dt, calmo, bx, by) {
    var O = this.oficiais, ix = O.ix, T = this.T, C = this.C, MW = C.w / 2;
    if (fB.length <= ix.cabeceio) { O.juiz.g.visible = false; O.ass[0].g.visible = O.ass[1].g.visible = false; return null; }
    var E = function (f, nome) { return f[ix[nome]]; };
    fA = fA && fA.length > ix.cabeceio ? fA : fB;
    var lerp = function (a, b, t) { return a + (b - a) * t; };
    var J = O.juiz, x = lerp(E(fA, 'arbX'), E(fB, 'arbX'), alfa), z = lerp(E(fA, 'arbY'), E(fB, 'arbY'), alfa);
    var v = Math.sqrt(Math.pow(E(fB, 'arbX') - E(fA, 'arbX'), 2) + Math.pow(E(fB, 'arbY') - E(fA, 'arbY'), 2)) * 10;
    J.vel = lerp(J.vel, v, 1 - Math.exp(-dt * 8)); J.g.visible = true; J.g.position.set(x, 0, z);
    var cartao = E(fB, 'cartao');
    if (cartao > 0 && !(O.cartaoGF > 0) && this.tocarGF) this.tocarGF(J, 'special/000_showcard', { peso: 0.7 }); // juiz mostra o cartão com o corpo todo
    O.cartaoGF = cartao;
    virar(J, v > 0.8 ? Math.atan2(E(fB, 'arbX') - E(fA, 'arbX'), E(fB, 'arbY') - E(fA, 'arbY')) : Math.atan2(bx - x, by - z), dt, 6);
    this.animarAtleta(J, dt, calmo, false, false);
    J.cartaoMao.visible = cartao > 0;
    if (cartao > 0) { // braço direito esticado lá em cima mostrando o cartão
      J.mCart.color.setHex(cartao === 2 ? 0xdc2626 : 0xfacc15);
      J.raiz.updateMatrixWorld(true);
      var cima = new T.Vector3(Math.sin(J.dir) * 0.15, 1, Math.cos(J.dir) * 0.15).normalize();
      apontarOssoAt(T, J.ossosBraco.R.braco, J.ossosBraco.R.antebraco, cima); apontarOssoAt(T, J.ossosBraco.R.antebraco, J.ossosBraco.R.mao, cima);
    }
    for (var k = 0; k < 2; k++) {
      var A = O.ass[k], nx = k ? 'ass1X' : 'ass0X', ax = lerp(E(fA, nx), E(fB, nx), alfa);
      A.vel = lerp(A.vel, Math.abs(E(fB, nx) - E(fA, nx)) * 10, 1 - Math.exp(-dt * 8));
      A.g.visible = true; A.g.position.set(ax, 0, A.zLinha);
      var band = E(fB, k ? 'bandeira1' : 'bandeira0'), frente = k === 0 ? 0 : Math.PI, cantoX = (k === 0 ? 1 : -1) * MW;
      virar(A, band === 2 ? Math.atan2(cantoX - ax, -A.zLinha * 0.15) : frente, dt, 6);
      this.animarAtleta(A, dt, calmo, false, false);
      if (band) {
        A.raiz.updateMatrixWorld(true);
        var dirB = band === 1 ? new T.Vector3(0, 1, 0) : new T.Vector3(Math.sin(A.dir), 0.35, Math.cos(A.dir)).normalize();
        apontarOssoAt(T, A.ossosBraco.R.braco, A.ossosBraco.R.antebraco, dirB); apontarOssoAt(T, A.ossosBraco.R.antebraco, A.ossosBraco.R.mao, dirB);
      }
      A.pano.rotation.x = calmo ? 0 : Math.sin(this.tempo * 9 + k) * (band ? 0.35 : 0.08);
    }
    return { cartao: cartao, lateral: E(fB, 'lateral'), cabeceio: E(fB, 'cabeceio'), periodo: E(fB, 'periodo'), expulsos: E(fB, 'expulsos') };
  };
  // ---------- quarto árbitro e a placa eletrônica da substituição ----------
  // placa de LED: número de quem sai em vermelho (seta pra baixo) e de quem entra em verde (seta pra cima)
  function desenharPlacaTroca(cv, item, hc) {
    var x = cv.getContext('2d'), W = cv.width, H = cv.height;
    x.fillStyle = '#05070c'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#1f2937'; x.lineWidth = 10; x.strokeRect(5, 5, W - 10, H - 10);
    x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(W / 2 - 2, 22, 4, H - 44);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    function lado(cx, num, cor, cima) {
      x.fillStyle = hc ? '#ffd60a' : cor;
      x.beginPath(); // setinha
      if (cima) { x.moveTo(cx - 26, 64); x.lineTo(cx + 26, 64); x.lineTo(cx, 30); }
      else { x.moveTo(cx - 26, 30); x.lineTo(cx + 26, 30); x.lineTo(cx, 64); }
      x.closePath(); x.fill();
      var t = String(num === undefined || num === null || num === '' ? '-' : num).slice(0, 2), px = 150;
      x.font = '900 ' + px + 'px "Arial Black", Impact, system-ui, sans-serif';
      x.shadowColor = hc ? '#ffd60a' : cor; x.shadowBlur = 18; x.fillText(t, cx, H * 0.6); x.shadowBlur = 0;
    }
    lado(W * 0.27, item ? item.sai : '', '#ef4444', false);
    lado(W * 0.73, item ? item.entra : '', '#22c55e', true);
    return cv;
  }
  raiz.LigaPlacaTroca = { desenhar: desenharPlacaTroca };
  P.montarQuarto = function (g, B) {
    var T = this.T, MH = this.C.h / 2;
    var Q = this.oficialAtleta(g, B, 3);
    Q.quarto = true; Q.zLinha = MH + 2.0; Q.g.position.set(0, 0, Q.zLinha); Q.dir = Math.PI; Q.raiz.rotation.y = Math.PI; Q.vel = 0;
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; desenharPlacaTroca(cv, null, this.hc);
    var tex = this.texturaCanvas(cv);
    var placa = new T.Group();
    var caixa = new T.Mesh(new T.BoxGeometry(0.62, 0.34, 0.045), new T.MeshStandardMaterial({ color: 0x111827, roughness: 0.6, metalness: 0.3 }));
    placa.add(caixa);
    var mLed = new T.MeshBasicMaterial({ map: tex });
    [1, -1].forEach(function (s) { // as duas faces acendem (o campo e a arquibancada leem)
      var f = new T.Mesh(new T.PlaneGeometry(0.58, 0.3), mLed); f.position.z = s * 0.024; if (s < 0) f.rotation.y = Math.PI; placa.add(f);
    });
    var cabo = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.16, 8), new T.MeshStandardMaterial({ color: 0x0b0b0b }));
    cabo.position.y = -0.24; placa.add(cabo);
    placa.visible = false; g.add(placa);
    Q.placa = placa; Q.cvPlaca = cv; Q.texPlaca = tex; Q.t = 0; Q.fim = -1; Q.fila = []; Q.pendentes = 0; Q.mostrando = -1;
    this.quarto = Q;
  };
  // o app avisa: o juiz parou o jogo pra troca (sai e entra são os números das camisas)
  P.avisarTroca = function (d) {
    var Q = this.quarto; if (!Q || !d) return;
    if (!(Q.fim > Q.t)) { Q.fila = []; Q.ini = Q.t; Q.mostrando = -1; }
    Q.fila.push({ sai: d.sai, entra: d.entra, time: d.time }); Q.pendentes++;
    Q.fim = Q.t + 18; // no máximo; acaba antes quando quem entra já entrou
    // quem vai entrar fica parado do lado do quarto árbitro, perto da placa, até o outro sair (dá pra ver quem é)
    if (d.jEntra && this.info && this.info.times[d.time] && this.grupo && this.montarBoneco) {
      try {
        var lado = d.time === 1 ? 1 : -1, nLado = (Q.esperando || []).filter(function (e) { return e.time === d.time; }).length;
        var E = this.montarBoneco(this.grupo, this.info.times[d.time], d.time, d.jEntra, false, raiz.LigaVisual, this.hc);
        E.g.position.set(lado * (0.8 + nLado * 0.7), 0, Q.zLinha + 0.15); E.dir = Math.PI; if (E.raiz) E.raiz.rotation.y = Math.PI; E.vel = 0;
        if (E.cartao) E.cartao.visible = false; if (E.marcador) E.marcador.visible = false; if (E.placa) E.placa.visible = false;
        (Q.esperando = Q.esperando || []).push({ B: E, time: d.time, nome: d.jEntra.nome, id: d.jEntra.id });
      } catch (e) { /* sem o boneco esperando, a troca segue igual */ }
    }
  };
  P.tirarEsperando = function (e) {
    var Q = this.quarto; if (!Q || !Q.esperando) return;
    Q.esperando = Q.esperando.filter(function (x) { return x !== e; });
    if (this.grupo) this.grupo.remove(e.B.g);
    if (e.B.mixer) { e.B.mixer.stopAllAction(); if (e.B.modelo) e.B.mixer.uncacheRoot(e.B.modelo); }
  };
  P.trocaFeita = function (ev) {
    var Q = this.quarto; if (!Q) return;
    // o outro saiu: quem esperava na placa vira o jogador em campo (o boneco do time entra no lugar dele)
    var self = this;
    (Q.esperando || []).filter(function (e) { return ev && e.time === ev.time && e.nome === ev.nome; }).slice(0, 1).forEach(function (e) { self.tirarEsperando(e); });
    if (!(Q.fim > Q.t)) return;
    Q.pendentes = Math.max(0, Q.pendentes - 1);
    if (!Q.pendentes) Q.fim = Math.min(Q.fim, Q.t + 4); // dá tempo de ver quem entra correndo pro campo
  };
  P.trocaNaTela = function () { var Q = this.quarto; return Q && Q.fim > Q.t ? Q : null; };
  P.desenharQuarto = function (dt, calmo) {
    var Q = this.quarto, T = this.T; if (!Q) return;
    Q.t += dt;
    var ativo = Q.fim > Q.t;
    Q.vel = 0; Q.dir = Math.PI; Q.raiz.rotation.y = Math.PI;
    this.animarAtleta(Q, dt, calmo, false, false);
    var self = this;
    (Q.esperando || []).slice().forEach(function (e) {
      if (!ativo) { self.tirarEsperando(e); return; }
      e.B.vel = 0; e.B.dir = Math.PI; if (e.B.raiz) e.B.raiz.rotation.y = Math.PI;
      if (e.B.atleta || e.B.animado) self.animarAtleta(e.B, dt, calmo, false, false);
    });
    if (!ativo || !Q.ossosBraco) { Q.placa.visible = false; return; }
    // mais de uma troca: a placa alterna a cada 2,5 s
    var k = Math.floor((Q.t - (Q.ini || 0)) / 2.5) % Math.max(1, Q.fila.length);
    if (k !== Q.mostrando) { Q.mostrando = k; desenharPlacaTroca(Q.cvPlaca, Q.fila[k], this.hc); Q.texPlaca.needsUpdate = true; }
    // braços pra cima segurando a placa acima da cabeça
    Q.raiz.updateMatrixWorld(true);
    var frente = new T.Vector3(Math.sin(Q.dir), 0, Math.cos(Q.dir)), cima = new T.Vector3(0, 1, 0);
    var cab = Q.cabeca.getWorldPosition(new T.Vector3()), maos = new T.Vector3(), n = 0;
    ['L', 'R'].forEach(function (l) {
      var o = Q.ossosBraco[l]; if (!o || !o.braco) return;
      var ombro = o.braco.getWorldPosition(new T.Vector3()), fora = ombro.clone().sub(cab); fora.y = 0;
      if (fora.lengthSq() < 1e-6) return; fora.normalize();
      apontarOssoAt(T, o.braco, o.antebraco, fora.clone().multiplyScalar(0.45).add(cima).addScaledVector(frente, 0.2).normalize());
      apontarOssoAt(T, o.antebraco, o.mao, fora.clone().multiplyScalar(-0.3).add(cima).addScaledVector(frente, 0.25).normalize());
      o.mao.updateWorldMatrix(true, false); maos.add(o.mao.getWorldPosition(new T.Vector3())); n++;
    });
    if (!n) { Q.placa.visible = false; return; }
    maos.multiplyScalar(1 / n);
    Q.placa.position.copy(maos).addScaledVector(cima, 0.26).addScaledVector(frente, 0.05);
    Q.placa.rotation.set(0, Q.dir, 0); Q.placa.visible = true;
  };

  P.oficialAtleta = function (g, B, k) {
    var T = this.T, hc = this.hc;
    var tons = ['#c68642', '#8d5524', '#e0ac69', '#f1c27d'];
    var Tm = { cores: { primaria: '#111111', secundaria: '#facc15' }, uniforme: {}, sigla: '' };
    var j = { id: 'oficial' + k, nome: k === 0 ? 'Árbitro' : 'Assistente ' + k, numero: '', visual: { cabelo: k === 1 ? 'curto' : 'raspado', barba: k === 2 ? 'rala' : 'nenhuma', altura: 180, porte: 'normal', corCabelo: 'preto', pele: '4' } };
    var V = raiz.LigaVisual; if (V) j.visual = V.normalizarVisual(j.visual, j.id, 'MEI');
    var O = this.montarAtleta(g, Tm, 0, j, false, V, hc, B, { camisa: hc ? '#ffffff' : '#111111', detalhe: hc ? '#ffffff' : '#facc15', padrao: 'ombros',
      calcao: '#0b0b0b', meiao: '#0b0b0b', manga: '#111111', chuteira: '#0b0b0b', semMarcador: true, semAcessorios: true, semArte: true, pele: tons[k % 4] });
    O.dir = 0; O.x = 0; O.z = 0; O.oficial = true;
    return O;
  };
})(typeof window !== 'undefined' ? window : this);
