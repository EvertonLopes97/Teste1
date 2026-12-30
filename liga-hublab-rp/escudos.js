/*
 * Liga HubLab RP: escudos dos times.
 *  - Gerador: forma, padrão, cores, letras (fonte e posição), símbolo, estrelas e borda, tudo escolhido à vontade.
 *  - Escudo próprio: o dono manda a imagem dele e ela é convertida pro padrão da liga
 *    (quadrado 256 x 256, fundo transparente, centralizado, com margem), e passa a aparecer no time em todo lugar.
 *  - Os escudos ficam salvos neste aparelho (localStorage 'ligaHubLab.escudos', por sigla do time) e o jogo usa
 *    no placar de TV, nas placas de LED e em tudo que desenha escudo.
 * Funciona aberto direto do arquivo (file://) e também no Node (pros testes, sem a parte de imagem).
 */
(function (raiz, fabrica) {
  var api = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaEscudo = api;
})(typeof window !== 'undefined' ? window : null, function (raiz) {
  'use strict';

  var CHAVE = 'ligaHubLab.escudos';
  var TAM_PADRAO = 256, MARGEM = 14, MAX_BYTES = 6 * 1024 * 1024;

  var FORMAS = { classico: 'Clássico', suico: 'Bico (suíço)', redondo: 'Redondo', oval: 'Oval', diamante: 'Losango',
                 hexagono: 'Hexágono', quadrado: 'Quadrado arredondado', moderno: 'Moderno', ingles: 'Inglês', bandeira: 'Bandeira',
                 octogono: 'Octógono', triangulo: 'Triângulo', gota: 'Gota', pontas: 'Três pontas', estrela: 'Estrela', retangulo: 'Retângulo alto',
                 pentagono: 'Pentágono', coracao: 'Coração', nuvem: 'Arredondado largo', chanfrado: 'Cantos cortados', torre: 'Torre', cruzado: 'Escudo cruzado',
                 losangoAlto: 'Losango alto', medalha: 'Medalha', capsula: 'Cápsula', barroco: 'Barroco', flecha: 'Ponta de flecha', aneis: 'Dois círculos' };
  var PADROES = { liso: 'Liso', listras: 'Listras em pé', horizontais: 'Listras deitadas', metade: 'Metade e metade',
                  faixa: 'Faixa diagonal', centro: 'Faixa no meio', cruz: 'Cruz', xadrez: 'Xadrez', quartos: 'Quartos',
                  chevron: 'V no peito', aros: 'Aros', diagonais: 'Duas diagonais', losangos: 'Losangos', raios: 'Raios', bolinhas: 'Bolinhas',
                  barra: 'Barra embaixo', topo: 'Faixa em cima', ondas: 'Ondas',
                  listrasFinas: 'Listras finas', duasFaixas: 'Duas faixas em pé', faixaInvertida: 'Faixa invertida', metadeDeitada: 'Metade de cima',
                  diagonalMetade: 'Metade na diagonal', moldura: 'Moldura', triangulos: 'Triângulos', gradeFina: 'Grade fina', circulo: 'Círculo no meio',
                  estrelinhas: 'Estrelinhas', zigue: 'Zigue-zague', sol: 'Sol nascendo', cantos: 'Cantos', tresListras: 'Três listras' };
  var SIMBOLOS = { nenhum: 'Nenhum', estrela: 'Estrela', bola: 'Bola', coroa: 'Coroa', raio: 'Raio', montanha: 'Montanha',
                   sol: 'Sol', onda: 'Onda', galo: 'Galo (silhueta)', chama: 'Chama', escudoMini: 'Escudinho', asa: 'Asa', ancora: 'Âncora',
                   trevo: 'Trevo', lua: 'Lua', castelo: 'Castelo', taca: 'Taça', diamante: 'Diamante', cruzSimb: 'Cruz',
                   coracao: 'Coração', folha: 'Folha', arvore: 'Árvore', pinheiro: 'Pinheiro', flor: 'Flor', gota: 'Gota', floco: 'Floco de neve', nuvem: 'Nuvem',
                   seta: 'Seta', alvo: 'Alvo', espada: 'Espada', machado: 'Machado', martelo: 'Martelo', engrenagem: 'Engrenagem', chave: 'Chave',
                   olho: 'Olho', garra: 'Garra', dente: 'Presa', pata: 'Pata', peixe: 'Peixe', passaro: 'Pássaro', cobra: 'Cobra', abelha: 'Favo',
                   foguete: 'Foguete', planeta: 'Planeta', estrelaDupla: 'Três estrelas', apito: 'Apito', chuteira: 'Chuteira', luva: 'Luva de goleiro',
                   trave: 'Trave', medalha: 'Medalha', escudoCruz: 'Escudo e cruz', infinito: 'Infinito', triangulo: 'Triângulo', hexagono: 'Hexágono',
                   barco: 'Barco', casa: 'Casa', predio: 'Prédios', ponte: 'Ponte', ferradura: 'Ferradura', fogo2: 'Duas chamas', cometa: 'Cometa', mao: 'Punho' };
  var FONTES = { bloco: 'bold {t}px "Arial Black", "Segoe UI", system-ui, sans-serif',
                 serifa: 'bold {t}px Georgia, "Times New Roman", serif',
                 condensada: 'bold {t}px Impact, "Arial Narrow", "Roboto Condensed", sans-serif',
                 arredondada: 'bold {t}px "Trebuchet MS", "Verdana", system-ui, sans-serif',
                 manuscrita: 'italic bold {t}px "Brush Script MT", "Segoe Script", cursive',
                 anton: '{t}px "LigaCondensada", Impact, "Arial Narrow", sans-serif',
                 slab: 'bold {t}px Rockwell, "Roboto Slab", "Courier New", serif',
                 maquina: 'bold {t}px "Courier New", Courier, monospace',
                 elegante: 'italic bold {t}px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
                 larga: 'bold {t}px Verdana, Tahoma, Geneva, sans-serif',
                 fina: '{t}px "Segoe UI Light", "Helvetica Neue", Helvetica, Arial, sans-serif',
                 italica: 'italic 900 {t}px "Arial Black", "Segoe UI", sans-serif',
                 retro: 'bold {t}px Copperplate, "Copperplate Gothic Bold", "Trajan Pro", Georgia, serif',
                 tecnica: 'bold {t}px Consolas, "Lucida Console", "Courier New", monospace',
                 classica2: 'bold {t}px "Times New Roman", Times, serif' };
  var NOMES_FONTES = { bloco: 'Bloco', serifa: 'Clássica (serifa)', condensada: 'Condensada', arredondada: 'Arredondada', manuscrita: 'Manuscrita', anton: 'Condensada alta', slab: 'Com pé (slab)', maquina: 'Máquina de escrever',
                       elegante: 'Elegante', larga: 'Larga', fina: 'Fina', italica: 'Itálica forte', retro: 'Retrô', tecnica: 'Técnica', classica2: 'Jornal' };
  var POSICOES = { centro: 'No centro', faixa: 'Numa faixa', topo: 'No alto', base: 'Embaixo', nenhuma: 'Sem letras' };

  function corOk(c, padrao) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : padrao; }
  function de(lista, v, padrao) { return Object.prototype.hasOwnProperty.call(lista, v) ? v : padrao; }

  // deixa qualquer escolha dentro do que o gerador sabe desenhar
  function normalizar(e) {
    e = e || {};
    var c = e.cores || {};
    return {
      forma: de(FORMAS, e.forma, 'classico'), padrao: de(PADROES, e.padrao, 'liso'),
      cores: { fundo: corOk(c.fundo, '#1d4ed8'), detalhe: corOk(c.detalhe, '#ffffff'), borda: corOk(c.borda, '#facc15'), letras: corOk(c.letras, '#ffffff') },
      letras: String(e.letras === undefined ? 'HUB' : e.letras).replace(/[<>]/g, '').slice(0, 14),
      fonte: de(FONTES, e.fonte, 'bloco'), posicao: de(POSICOES, e.posicao, 'centro'),
      simbolo: de(SIMBOLOS, e.simbolo, 'nenhum'),
      estrelas: Math.max(0, Math.min(5, e.estrelas | 0)), borda: Math.max(0, Math.min(12, e.borda === undefined ? 6 : e.borda | 0)),
      bordaDupla: !!e.bordaDupla, ano: String(e.ano || '').replace(/[^0-9]/g, '').slice(0, 4)
    };
  }

  // ---------- desenho (tudo numa caixa de 128 x 128) ----------
  function caminhoForma(x, f) {
    x.beginPath();
    switch (f) {
      case 'redondo': x.arc(64, 66, 56, 0, Math.PI * 2); break;
      case 'oval': x.ellipse(64, 66, 46, 58, 0, 0, Math.PI * 2); break;
      case 'diamante': x.moveTo(64, 6); x.lineTo(122, 66); x.lineTo(64, 126); x.lineTo(6, 66); break;
      case 'hexagono': for (var i = 0; i < 6; i++) { var a = Math.PI / 6 + i * Math.PI / 3; x[i ? 'lineTo' : 'moveTo'](64 + 58 * Math.cos(a), 66 + 58 * Math.sin(a)); } break;
      case 'quadrado': if (x.roundRect) x.roundRect(10, 12, 108, 108, 20); else x.rect(10, 12, 108, 108); break;
      case 'suico': x.moveTo(14, 10); x.lineTo(114, 10); x.lineTo(114, 70); x.lineTo(64, 124); x.lineTo(14, 70); break;
      case 'moderno': x.moveTo(20, 10); x.lineTo(108, 10); x.quadraticCurveTo(118, 10, 118, 22); x.lineTo(118, 74); x.quadraticCurveTo(112, 108, 64, 124);
        x.quadraticCurveTo(16, 108, 10, 74); x.lineTo(10, 22); x.quadraticCurveTo(10, 10, 20, 10); break;
      case 'ingles': x.moveTo(12, 10); x.quadraticCurveTo(38, 20, 64, 10); x.quadraticCurveTo(90, 20, 116, 10); x.lineTo(116, 66);
        x.quadraticCurveTo(114, 106, 64, 124); x.quadraticCurveTo(14, 106, 12, 66); break;
      case 'bandeira': x.rect(6, 28, 116, 78); break;
      case 'octogono': for (var o = 0; o < 8; o++) { var ao = Math.PI / 8 + o * Math.PI / 4; x[o ? 'lineTo' : 'moveTo'](64 + 58 * Math.cos(ao), 66 + 58 * Math.sin(ao)); } break;
      case 'triangulo': x.moveTo(8, 12); x.lineTo(120, 12); x.lineTo(64, 124); break;
      case 'gota': x.moveTo(64, 4); x.bezierCurveTo(92, 40, 112, 62, 112, 80); x.arc(64, 80, 48, 0, Math.PI); x.bezierCurveTo(16, 62, 36, 40, 64, 4); break;
      case 'pontas': x.moveTo(10, 8); x.lineTo(38, 20); x.lineTo(64, 6); x.lineTo(90, 20); x.lineTo(118, 8); x.lineTo(116, 70); x.quadraticCurveTo(110, 106, 64, 124); x.quadraticCurveTo(18, 106, 12, 70); break;
      case 'estrela': for (var q = 0; q < 10; q++) { var aq = -Math.PI / 2 + q * Math.PI / 5, rq = q % 2 ? 30 : 62; x[q ? 'lineTo' : 'moveTo'](64 + rq * Math.cos(aq), 70 + rq * Math.sin(aq)); } break;
      case 'pentagono': for (var pi = 0; pi < 5; pi++) { var ap = -Math.PI / 2 + pi * 2 * Math.PI / 5; x[pi ? 'lineTo' : 'moveTo'](64 + 60 * Math.cos(ap), 70 + 60 * Math.sin(ap)); } break;
      case 'coracao': x.moveTo(64, 122); x.bezierCurveTo(10, 86, 2, 46, 22, 24); x.bezierCurveTo(40, 6, 60, 16, 64, 34); x.bezierCurveTo(68, 16, 88, 6, 106, 24); x.bezierCurveTo(126, 46, 118, 86, 64, 122); break;
      case 'nuvem': if (x.roundRect) x.roundRect(6, 16, 116, 100, 44); else x.rect(6, 16, 116, 100); break;
      case 'chanfrado': x.moveTo(30, 8); x.lineTo(98, 8); x.lineTo(120, 30); x.lineTo(120, 76); x.lineTo(64, 124); x.lineTo(8, 76); x.lineTo(8, 30); break;
      case 'torre': x.moveTo(16, 20); x.lineTo(16, 6); x.lineTo(34, 6); x.lineTo(34, 14); x.lineTo(54, 14); x.lineTo(54, 6); x.lineTo(74, 6); x.lineTo(74, 14); x.lineTo(94, 14); x.lineTo(94, 6); x.lineTo(112, 6);
        x.lineTo(112, 70); x.quadraticCurveTo(110, 108, 64, 124); x.quadraticCurveTo(18, 108, 16, 70); break;
      case 'cruzado': x.moveTo(44, 6); x.lineTo(84, 6); x.lineTo(84, 30); x.lineTo(118, 30); x.lineTo(118, 70); x.lineTo(84, 70); x.lineTo(84, 104); x.lineTo(64, 124); x.lineTo(44, 104); x.lineTo(44, 70); x.lineTo(10, 70); x.lineTo(10, 30); x.lineTo(44, 30); break;
      case 'losangoAlto': x.moveTo(64, 2); x.lineTo(110, 66); x.lineTo(64, 128); x.lineTo(18, 66); break;
      case 'medalha': for (var mi = 0; mi < 24; mi++) { var am = mi * Math.PI / 12, rm = mi % 2 ? 54 : 60; x[mi ? 'lineTo' : 'moveTo'](64 + rm * Math.cos(am), 66 + rm * Math.sin(am)); } break;
      case 'capsula': if (x.roundRect) x.roundRect(26, 4, 76, 122, 38); else x.rect(26, 4, 76, 122); break;
      case 'barroco': x.moveTo(14, 14); x.quadraticCurveTo(64, 2, 114, 14); x.quadraticCurveTo(104, 40, 116, 64); x.quadraticCurveTo(112, 104, 64, 124); x.quadraticCurveTo(16, 104, 12, 64); x.quadraticCurveTo(24, 40, 14, 14); break;
      case 'flecha': x.moveTo(12, 6); x.lineTo(116, 6); x.lineTo(116, 56); x.lineTo(64, 126); x.lineTo(12, 56); break;
      case 'aneis': x.arc(64, 66, 58, 0, Math.PI * 2); x.moveTo(110, 66); x.arc(64, 66, 46, 0, Math.PI * 2, true); x.moveTo(104, 66); x.arc(64, 66, 40, 0, Math.PI * 2); break;
      case 'retangulo': if (x.roundRect) x.roundRect(22, 6, 84, 118, 10); else x.rect(22, 6, 84, 118); break;
      default: x.moveTo(14, 10); x.lineTo(114, 10); x.lineTo(114, 62); x.quadraticCurveTo(112, 104, 64, 122); x.quadraticCurveTo(16, 104, 14, 62);
    }
    x.closePath();
  }
  function padraoFundo(x, p, cor) {
    x.fillStyle = cor;
    switch (p) {
      case 'listras': for (var a = 4; a < 128; a += 24) x.fillRect(a + 10, 0, 12, 128); break;
      case 'horizontais': for (var b = 6; b < 128; b += 24) x.fillRect(0, b + 10, 128, 12); break;
      case 'metade': x.fillRect(64, 0, 64, 128); break;
      case 'faixa': x.save(); x.translate(64, 66); x.rotate(-0.75); x.fillRect(-100, -11, 200, 22); x.restore(); break;
      case 'centro': x.fillRect(48, 0, 32, 128); break;
      case 'cruz': x.fillRect(52, 0, 24, 128); x.fillRect(0, 54, 128, 24); break;
      case 'xadrez': for (var i = 0; i < 8; i++) for (var j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(i * 16, j * 16, 16, 16); break;
      case 'quartos': x.fillRect(64, 0, 64, 66); x.fillRect(0, 66, 64, 62); break;
      case 'chevron': x.beginPath(); x.moveTo(0, 30); x.lineTo(64, 78); x.lineTo(128, 30); x.lineTo(128, 52); x.lineTo(64, 100); x.lineTo(0, 52); x.closePath(); x.fill(); break;
      case 'aros': for (var k = 26; k < 128; k += 26) x.fillRect(0, k, 128, 10); break;
      case 'diagonais': x.save(); x.translate(64, 66); x.rotate(-0.75); x.fillRect(-100, -24, 200, 12); x.fillRect(-100, 12, 200, 12); x.restore(); break;
      case 'losangos': for (var li = 0; li < 5; li++) for (var lj = 0; lj < 5; lj++) { var lx = li * 32 + (lj % 2) * 16, ly = lj * 30; x.beginPath(); x.moveTo(lx, ly - 12); x.lineTo(lx + 10, ly); x.lineTo(lx, ly + 12); x.lineTo(lx - 10, ly); x.closePath(); x.fill(); } break;
      case 'raios': x.save(); x.translate(64, 66); for (var ri = 0; ri < 16; ri += 2) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 120, ri * Math.PI / 8, (ri + 1) * Math.PI / 8); x.closePath(); x.fill(); } x.restore(); break;
      case 'bolinhas': for (var bi = 0; bi < 7; bi++) for (var bj = 0; bj < 7; bj++) { x.beginPath(); x.arc(bi * 20 + (bj % 2) * 10 + 4, bj * 20 + 6, 4.5, 0, Math.PI * 2); x.fill(); } break;
      case 'barra': x.fillRect(0, 92, 128, 36); break;
      case 'topo': x.fillRect(0, 0, 128, 40); break;
      case 'listrasFinas': for (var lf = 2; lf < 128; lf += 12) x.fillRect(lf, 0, 5, 128); break;
      case 'duasFaixas': x.fillRect(34, 0, 16, 128); x.fillRect(78, 0, 16, 128); break;
      case 'faixaInvertida': x.save(); x.translate(64, 66); x.rotate(0.75); x.fillRect(-100, -11, 200, 22); x.restore(); break;
      case 'metadeDeitada': x.fillRect(0, 0, 128, 62); break;
      case 'diagonalMetade': x.beginPath(); x.moveTo(0, 0); x.lineTo(128, 0); x.lineTo(0, 128); x.closePath(); x.fill(); break;
      case 'moldura': x.save(); x.lineWidth = 14; x.strokeStyle = cor; x.strokeRect(16, 18, 96, 96); x.restore(); break;
      case 'triangulos': for (var ti = 0; ti < 8; ti++) { x.beginPath(); x.moveTo(ti * 16, 128); x.lineTo(ti * 16 + 8, 104); x.lineTo(ti * 16 + 16, 128); x.closePath(); x.fill(); x.beginPath(); x.moveTo(ti * 16, 0); x.lineTo(ti * 16 + 8, 24); x.lineTo(ti * 16 + 16, 0); x.closePath(); x.fill(); } break;
      case 'gradeFina': for (var gf = 8; gf < 128; gf += 16) { x.fillRect(gf, 0, 3, 128); x.fillRect(0, gf, 128, 3); } break;
      case 'circulo': x.beginPath(); x.arc(64, 66, 36, 0, Math.PI * 2); x.fill(); break;
      case 'estrelinhas': for (var ei = 0; ei < 4; ei++) for (var ej = 0; ej < 4; ej++) estrela(x, 16 + ei * 32 + (ej % 2) * 16, 16 + ej * 32, 10); break;
      case 'zigue': x.save(); x.lineWidth = 9; x.strokeStyle = cor; x.lineJoin = 'miter'; for (var zy = 22; zy < 128; zy += 30) { x.beginPath(); for (var zx = 0; zx <= 128; zx += 16) x.lineTo(zx, zy + (zx / 16 % 2 ? 9 : -9)); x.stroke(); } x.restore(); break;
      case 'sol': x.save(); x.translate(64, 128); for (var si = 0; si < 12; si += 2) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 140, Math.PI + si * Math.PI / 12, Math.PI + (si + 1) * Math.PI / 12); x.closePath(); x.fill(); } x.restore(); break;
      case 'cantos': x.beginPath(); x.moveTo(0, 0); x.lineTo(60, 0); x.lineTo(0, 60); x.closePath(); x.fill(); x.beginPath(); x.moveTo(128, 0); x.lineTo(68, 0); x.lineTo(128, 60); x.closePath(); x.fill(); break;
      case 'tresListras': x.fillRect(30, 0, 14, 128); x.fillRect(57, 0, 14, 128); x.fillRect(84, 0, 14, 128); break;
      case 'ondas': x.lineWidth = 8; x.strokeStyle = cor; for (var wy = 20; wy < 128; wy += 28) { x.beginPath(); x.moveTo(0, wy); for (var wx = 0; wx <= 128; wx += 8) x.lineTo(wx, wy + Math.sin(wx / 128 * Math.PI * 4) * 6); x.stroke(); } break;
    }
  }
  function estrela(x, cx, cy, r, pontas) {
    pontas = pontas || 5; x.beginPath();
    for (var i = 0; i < pontas * 2; i++) { var rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / pontas; x[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
    x.closePath(); x.fill();
  }
  function simbolo(x, s, cx, cy, r, cor, fundo) {
    x.save(); x.fillStyle = cor; x.strokeStyle = cor; x.lineWidth = r * 0.12; x.lineJoin = 'round'; x.lineCap = 'round';
    switch (s) {
      case 'estrela': estrela(x, cx, cy, r); break;
      case 'bola':
        x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.fillStyle = fundo;
        for (var i = 0; i < 5; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5; estrelaPoligono(x, cx + r * 0.62 * Math.cos(a), cy + r * 0.62 * Math.sin(a), r * 0.24); }
        estrelaPoligono(x, cx, cy, r * 0.3); break;
      case 'coroa': x.beginPath(); x.moveTo(cx - r, cy + r * 0.6); x.lineTo(cx - r, cy - r * 0.4); x.lineTo(cx - r * 0.5, cy + r * 0.05); x.lineTo(cx, cy - r * 0.7);
        x.lineTo(cx + r * 0.5, cy + r * 0.05); x.lineTo(cx + r, cy - r * 0.4); x.lineTo(cx + r, cy + r * 0.6); x.closePath(); x.fill(); break;
      case 'raio': x.beginPath(); x.moveTo(cx + r * 0.25, cy - r); x.lineTo(cx - r * 0.55, cy + r * 0.1); x.lineTo(cx - r * 0.05, cy + r * 0.1);
        x.lineTo(cx - r * 0.3, cy + r); x.lineTo(cx + r * 0.55, cy - r * 0.15); x.lineTo(cx + r * 0.05, cy - r * 0.15); x.closePath(); x.fill(); break;
      case 'montanha': x.beginPath(); x.moveTo(cx - r, cy + r * 0.7); x.lineTo(cx - r * 0.3, cy - r * 0.5); x.lineTo(cx, cy - r * 0.05); x.lineTo(cx + r * 0.35, cy - r * 0.75);
        x.lineTo(cx + r, cy + r * 0.7); x.closePath(); x.fill(); break;
      case 'sol': x.beginPath(); x.arc(cx, cy, r * 0.5, 0, Math.PI * 2); x.fill();
        for (var k = 0; k < 12; k++) { var b = k * Math.PI / 6; x.beginPath(); x.moveTo(cx + r * 0.65 * Math.cos(b), cy + r * 0.65 * Math.sin(b)); x.lineTo(cx + r * Math.cos(b), cy + r * Math.sin(b)); x.stroke(); } break;
      case 'onda': x.lineWidth = r * 0.22; for (var w = -1; w <= 1; w++) { x.beginPath(); x.moveTo(cx - r, cy + w * r * 0.5);
        x.bezierCurveTo(cx - r * 0.5, cy + w * r * 0.5 - r * 0.4, cx, cy + w * r * 0.5 + r * 0.4, cx + r, cy + w * r * 0.5 - r * 0.1); x.stroke(); } break;
      case 'galo': // silhueta própria simples: corpo, crista, bico, rabo
        x.beginPath(); x.ellipse(cx, cy + r * 0.2, r * 0.6, r * 0.45, 0, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.arc(cx + r * 0.45, cy - r * 0.35, r * 0.25, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.moveTo(cx + r * 0.68, cy - r * 0.38); x.lineTo(cx + r * 0.95, cy - r * 0.3); x.lineTo(cx + r * 0.68, cy - r * 0.22); x.fill();
        x.beginPath(); x.moveTo(cx + r * 0.3, cy - r * 0.55); x.lineTo(cx + r * 0.38, cy - r * 0.8); x.lineTo(cx + r * 0.48, cy - r * 0.6); x.lineTo(cx + r * 0.58, cy - r * 0.82); x.lineTo(cx + r * 0.62, cy - r * 0.55); x.fill();
        x.beginPath(); x.moveTo(cx - r * 0.5, cy + r * 0.1); x.quadraticCurveTo(cx - r * 1.1, cy - r * 0.9, cx - r * 0.85, cy - r * 0.9); x.quadraticCurveTo(cx - r * 0.75, cy - r * 0.3, cx - r * 0.3, cy - r * 0.05); x.fill();
        x.lineWidth = r * 0.1; x.beginPath(); x.moveTo(cx - r * 0.1, cy + r * 0.6); x.lineTo(cx - r * 0.15, cy + r); x.moveTo(cx + r * 0.15, cy + r * 0.6); x.lineTo(cx + r * 0.2, cy + r); x.stroke(); break;
      case 'chama': x.beginPath(); x.moveTo(cx, cy + r); x.bezierCurveTo(cx - r, cy + r, cx - r * 0.8, cy - r * 0.2, cx - r * 0.1, cy - r);
        x.bezierCurveTo(cx - r * 0.1, cy - r * 0.3, cx + r * 0.4, cy - r * 0.4, cx + r * 0.35, cy - r * 0.8); x.bezierCurveTo(cx + r, cy - r * 0.1, cx + r * 0.9, cy + r, cx, cy + r); x.fill(); break;
      case 'escudoMini': x.beginPath(); x.moveTo(cx - r * 0.8, cy - r * 0.9); x.lineTo(cx + r * 0.8, cy - r * 0.9); x.lineTo(cx + r * 0.8, cy); x.quadraticCurveTo(cx + r * 0.7, cy + r * 0.7, cx, cy + r); x.quadraticCurveTo(cx - r * 0.7, cy + r * 0.7, cx - r * 0.8, cy); x.closePath(); x.fill(); break;
      case 'asa': for (var f = 0; f < 4; f++) { x.beginPath(); x.ellipse(cx - r * 0.2 + f * r * 0.18, cy - r * 0.1 + f * r * 0.22, r * (0.95 - f * 0.18), r * 0.16, -0.5, 0, Math.PI * 2); x.fill(); } break;
      case 'ancora': x.lineWidth = r * 0.18; x.beginPath(); x.moveTo(cx, cy - r * 0.65); x.lineTo(cx, cy + r * 0.9); x.moveTo(cx - r * 0.4, cy - r * 0.35); x.lineTo(cx + r * 0.4, cy - r * 0.35); x.stroke();
        x.beginPath(); x.arc(cx, cy - r * 0.8, r * 0.18, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(cx, cy + r * 0.2, r * 0.75, 0.2, Math.PI - 0.2); x.stroke(); break;
      case 'trevo': [[0, -0.42], [-0.42, 0.05], [0.42, 0.05]].forEach(function (pp) { x.beginPath(); x.arc(cx + pp[0] * r, cy + pp[1] * r, r * 0.4, 0, Math.PI * 2); x.fill(); });
        x.lineWidth = r * 0.14; x.beginPath(); x.moveTo(cx, cy + r * 0.1); x.quadraticCurveTo(cx + r * 0.1, cy + r * 0.7, cx + r * 0.3, cy + r); x.stroke(); break;
      case 'lua': x.beginPath(); x.arc(cx, cy, r * 0.85, 0, Math.PI * 2); x.fill(); x.fillStyle = fundo; x.beginPath(); x.arc(cx + r * 0.4, cy - r * 0.2, r * 0.7, 0, Math.PI * 2); x.fill(); break;
      case 'castelo': x.beginPath(); x.moveTo(cx - r * 0.9, cy + r * 0.9); x.lineTo(cx - r * 0.9, cy - r * 0.7); [-0.9, -0.5, -0.1, 0.3, 0.7].forEach(function (k, i) { x.lineTo(cx + k * r, cy - r * (i % 2 ? 0.45 : 0.7)); x.lineTo(cx + (k + 0.4) * r, cy - r * (i % 2 ? 0.45 : 0.7)); });
        x.lineTo(cx + r * 0.9, cy + r * 0.9); x.closePath(); x.fill(); x.fillStyle = fundo; x.beginPath(); x.arc(cx, cy + r * 0.55, r * 0.28, Math.PI, 0); x.lineTo(cx + r * 0.28, cy + r * 0.9); x.lineTo(cx - r * 0.28, cy + r * 0.9); x.closePath(); x.fill(); break;
      case 'taca': x.beginPath(); x.moveTo(cx - r * 0.6, cy - r * 0.85); x.lineTo(cx + r * 0.6, cy - r * 0.85); x.quadraticCurveTo(cx + r * 0.6, cy + r * 0.1, cx + r * 0.1, cy + r * 0.25); x.lineTo(cx + r * 0.1, cy + r * 0.6);
        x.lineTo(cx + r * 0.45, cy + r * 0.9); x.lineTo(cx - r * 0.45, cy + r * 0.9); x.lineTo(cx - r * 0.1, cy + r * 0.6); x.lineTo(cx - r * 0.1, cy + r * 0.25); x.quadraticCurveTo(cx - r * 0.6, cy + r * 0.1, cx - r * 0.6, cy - r * 0.85); x.fill();
        x.lineWidth = r * 0.12; x.beginPath(); x.arc(cx - r * 0.65, cy - r * 0.45, r * 0.28, Math.PI * 0.5, Math.PI * 1.5); x.stroke(); x.beginPath(); x.arc(cx + r * 0.65, cy - r * 0.45, r * 0.28, -Math.PI * 0.5, Math.PI * 0.5); x.stroke(); break;
      case 'diamante': x.beginPath(); x.moveTo(cx - r * 0.85, cy - r * 0.3); x.lineTo(cx - r * 0.45, cy - r * 0.8); x.lineTo(cx + r * 0.45, cy - r * 0.8); x.lineTo(cx + r * 0.85, cy - r * 0.3); x.lineTo(cx, cy + r * 0.9); x.closePath(); x.fill(); break;
      case 'cruzSimb': x.fillRect(cx - r * 0.2, cy - r * 0.9, r * 0.4, r * 1.8); x.fillRect(cx - r * 0.75, cy - r * 0.45, r * 1.5, r * 0.4); break;
      default: if (SIMB_EXTRA[s]) { x.translate(cx, cy); x.scale(r, r); x.lineWidth = 0.12; SIMB_EXTRA[s](x, fundo, cor); }
    }
    x.restore();
  }
  // símbolos novos (23/12), desenho próprio deste projeto numa caixa de -1 a 1 (o símbolo já vem centralizado e na escala)
  function pol(x, pts) { x.beginPath(); for (var i = 0; i < pts.length; i += 2) x[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); x.closePath(); x.fill(); }
  function circ(x, a, b, r) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fill(); }
  function linha(x, pts, lw) { x.save(); if (lw) x.lineWidth = lw; x.beginPath(); for (var i = 0; i < pts.length; i += 2) x[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); x.stroke(); x.restore(); }
  var SIMB_EXTRA = {
    coracao: function (x) { x.beginPath(); x.moveTo(0, 0.9); x.bezierCurveTo(-1.1, 0.1, -0.9, -0.9, 0, -0.45); x.bezierCurveTo(0.9, -0.9, 1.1, 0.1, 0, 0.9); x.fill(); },
    folha: function (x, f) { x.beginPath(); x.moveTo(0, -0.95); x.quadraticCurveTo(0.9, -0.2, 0, 0.8); x.quadraticCurveTo(-0.9, -0.2, 0, -0.95); x.fill(); x.strokeStyle = f; linha(x, [0, -0.7, 0, 0.95], 0.08); },
    arvore: function (x) { circ(x, 0, -0.3, 0.6); circ(x, -0.4, 0, 0.4); circ(x, 0.4, 0, 0.4); x.fillRect(-0.12, 0.2, 0.24, 0.75); },
    pinheiro: function (x) { pol(x, [0, -1, 0.55, -0.3, 0.25, -0.3, 0.75, 0.4, -0.75, 0.4, -0.25, -0.3, -0.55, -0.3]); x.fillRect(-0.13, 0.4, 0.26, 0.55); },
    flor: function (x, f) { for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3; circ(x, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.36); } x.fillStyle = f; circ(x, 0, 0, 0.28); },
    gota: function (x) { x.beginPath(); x.moveTo(0, -1); x.quadraticCurveTo(0.75, 0.05, 0.6, 0.35); x.arc(0, 0.35, 0.6, 0, Math.PI); x.quadraticCurveTo(-0.75, 0.05, 0, -1); x.fill(); },
    floco: function (x) { for (var i = 0; i < 3; i++) { x.save(); x.rotate(i * Math.PI / 3); linha(x, [0, -0.95, 0, 0.95], 0.14); linha(x, [-0.25, -0.75, 0, -0.5, 0.25, -0.75], 0.1); linha(x, [-0.25, 0.75, 0, 0.5, 0.25, 0.75], 0.1); x.restore(); } },
    nuvem: function (x) { circ(x, -0.45, 0.15, 0.4); circ(x, 0.05, -0.15, 0.55); circ(x, 0.5, 0.15, 0.4); x.fillRect(-0.45, 0.15, 0.95, 0.4); },
    seta: function (x) { pol(x, [0, -1, 0.75, -0.2, 0.25, -0.2, 0.25, 0.95, -0.25, 0.95, -0.25, -0.2, -0.75, -0.2]); },
    alvo: function (x, f, c) { circ(x, 0, 0, 0.95); x.fillStyle = f; circ(x, 0, 0, 0.7); x.fillStyle = c; circ(x, 0, 0, 0.45); x.fillStyle = f; circ(x, 0, 0, 0.2); },
    espada: function (x) { pol(x, [0, -1, 0.13, -0.8, 0.13, 0.35, -0.13, 0.35, -0.13, -0.8]); x.fillRect(-0.5, 0.35, 1, 0.15); x.fillRect(-0.09, 0.5, 0.18, 0.35); circ(x, 0, 0.92, 0.12); },
    machado: function (x) { x.fillRect(-0.08, -0.9, 0.16, 1.85); x.beginPath(); x.moveTo(0.05, -0.75); x.quadraticCurveTo(1, -0.6, 0.85, 0.15); x.quadraticCurveTo(0.45, -0.15, 0.05, -0.05); x.closePath(); x.fill(); },
    martelo: function (x) { x.fillRect(-0.1, -0.3, 0.2, 1.25); x.fillRect(-0.75, -0.8, 1.5, 0.5); },
    engrenagem: function (x, f) { for (var i = 0; i < 8; i++) { x.save(); x.rotate(i * Math.PI / 4); x.fillRect(-0.16, -1, 0.32, 0.4); x.restore(); } circ(x, 0, 0, 0.72); x.fillStyle = f; circ(x, 0, 0, 0.3); },
    chave: function (x, f) { circ(x, 0, -0.55, 0.42); x.fillRect(-0.1, -0.2, 0.2, 1.15); x.fillRect(0.1, 0.55, 0.3, 0.14); x.fillRect(0.1, 0.8, 0.3, 0.14); x.fillStyle = f; circ(x, 0, -0.55, 0.18); },
    olho: function (x, f, c) { x.beginPath(); x.moveTo(-1, 0); x.quadraticCurveTo(0, -0.95, 1, 0); x.quadraticCurveTo(0, 0.95, -1, 0); x.fill(); x.fillStyle = f; circ(x, 0, 0, 0.38); x.fillStyle = c; circ(x, 0, 0, 0.18); },
    garra: function (x) { [-0.55, 0, 0.55].forEach(function (d) { x.beginPath(); x.moveTo(d - 0.18, 0.9); x.quadraticCurveTo(d - 0.2, -0.3, d + 0.25, -0.95); x.quadraticCurveTo(d + 0.05, -0.2, d + 0.18, 0.9); x.closePath(); x.fill(); }); },
    dente: function (x) { x.beginPath(); x.moveTo(-0.55, -0.9); x.quadraticCurveTo(0, -0.7, 0.55, -0.9); x.quadraticCurveTo(0.35, 0.2, 0, 0.95); x.quadraticCurveTo(-0.35, 0.2, -0.55, -0.9); x.fill(); },
    pata: function (x) { x.beginPath(); x.ellipse(0, 0.35, 0.5, 0.42, 0, 0, Math.PI * 2); x.fill(); [[-0.62, -0.25], [-0.22, -0.65], [0.22, -0.65], [0.62, -0.25]].forEach(function (p) { circ(x, p[0], p[1], 0.2); }); },
    peixe: function (x, f) { x.beginPath(); x.ellipse(-0.15, 0, 0.65, 0.42, 0, 0, Math.PI * 2); x.fill(); pol(x, [0.4, 0, 0.95, -0.5, 0.95, 0.5]); x.fillStyle = f; circ(x, -0.5, -0.1, 0.08); },
    passaro: function (x) { x.beginPath(); x.moveTo(-1, -0.2); x.quadraticCurveTo(-0.45, -0.75, 0, -0.05); x.quadraticCurveTo(0.45, -0.75, 1, -0.2); x.quadraticCurveTo(0.45, -0.3, 0, 0.45); x.quadraticCurveTo(-0.45, -0.3, -1, -0.2); x.fill(); },
    cobra: function (x) { x.save(); x.lineWidth = 0.26; x.lineCap = 'round'; x.beginPath(); x.moveTo(-0.6, 0.85); x.bezierCurveTo(0.9, 0.7, -0.9, -0.1, 0.4, -0.5); x.stroke(); x.restore(); circ(x, 0.5, -0.6, 0.2); },
    abelha: function (x, f) { for (var i = 0; i < 6; i++) { var a = Math.PI / 6 + i * Math.PI / 3; x.save(); x.translate(Math.cos(a) * 0.58, Math.sin(a) * 0.58); hexa(x, 0.32); x.restore(); } hexa(x, 0.32); },
    foguete: function (x, f) { x.beginPath(); x.moveTo(0, -1); x.quadraticCurveTo(0.45, -0.5, 0.35, 0.45); x.lineTo(-0.35, 0.45); x.quadraticCurveTo(-0.45, -0.5, 0, -1); x.fill(); pol(x, [-0.35, 0.1, -0.7, 0.75, -0.3, 0.55]); pol(x, [0.35, 0.1, 0.7, 0.75, 0.3, 0.55]); pol(x, [-0.18, 0.5, 0, 0.98, 0.18, 0.5]); x.fillStyle = f; circ(x, 0, -0.25, 0.15); },
    planeta: function (x) { circ(x, 0, 0, 0.55); x.save(); x.lineWidth = 0.12; x.beginPath(); x.ellipse(0, 0, 1, 0.3, -0.35, 0, Math.PI * 2); x.stroke(); x.restore(); },
    estrelaDupla: function (x) { estrela(x, -0.6, 0.15, 0.4); estrela(x, 0, -0.25, 0.55); estrela(x, 0.6, 0.15, 0.4); },
    apito: function (x, f) { circ(x, -0.25, 0.2, 0.55); x.fillRect(-0.25, -0.35, 1.15, 0.45); x.fillStyle = f; circ(x, -0.25, 0.2, 0.2); },
    chuteira: function (x, f) { x.beginPath(); x.moveTo(-0.9, -0.5); x.lineTo(-0.35, -0.5); x.lineTo(-0.25, -0.1); x.quadraticCurveTo(0.6, 0, 0.95, 0.3); x.lineTo(0.95, 0.5); x.lineTo(-0.9, 0.5); x.closePath(); x.fill(); x.fillStyle = f; [-0.6, -0.1, 0.4].forEach(function (d) { x.fillRect(d, 0.5, 0.18, 0.15); }); },
    luva: function (x) { x.beginPath(); if (x.roundRect) x.roundRect(-0.55, -0.2, 1.05, 0.95, 0.2); else x.rect(-0.55, -0.2, 1.05, 0.95); x.fill(); [-0.5, -0.22, 0.06, 0.34].forEach(function (d) { x.beginPath(); if (x.roundRect) x.roundRect(d, -0.95, 0.22, 0.85, 0.11); else x.rect(d, -0.95, 0.22, 0.85); x.fill(); }); x.save(); x.rotate(-0.6); x.fillRect(-0.95, 0.05, 0.5, 0.24); x.restore(); },
    trave: function (x) { x.save(); x.lineWidth = 0.16; x.beginPath(); x.moveTo(-0.9, 0.8); x.lineTo(-0.9, -0.6); x.lineTo(0.9, -0.6); x.lineTo(0.9, 0.8); x.stroke(); x.lineWidth = 0.05; for (var i = -0.6; i <= 0.65; i += 0.3) { x.beginPath(); x.moveTo(i, -0.6); x.lineTo(i, 0.8); x.stroke(); } for (var j = -0.3; j < 0.8; j += 0.3) { x.beginPath(); x.moveTo(-0.9, j); x.lineTo(0.9, j); x.stroke(); } x.restore(); },
    medalha: function (x, f) { pol(x, [-0.5, -1, -0.15, -1, 0.15, -0.3, -0.2, -0.3]); pol(x, [0.5, -1, 0.15, -1, -0.15, -0.3, 0.2, -0.3]); circ(x, 0, 0.35, 0.6); x.fillStyle = f; estrela(x, 0, 0.35, 0.35); },
    escudoCruz: function (x, f) { x.beginPath(); x.moveTo(-0.8, -0.9); x.lineTo(0.8, -0.9); x.lineTo(0.8, 0.05); x.quadraticCurveTo(0.7, 0.7, 0, 1); x.quadraticCurveTo(-0.7, 0.7, -0.8, 0.05); x.closePath(); x.fill(); x.fillStyle = f; x.fillRect(-0.12, -0.75, 0.24, 1.45); x.fillRect(-0.6, -0.35, 1.2, 0.24); },
    infinito: function (x) { x.save(); x.lineWidth = 0.22; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(0.5, -0.7, 1.05, -0.3, 0.95, 0.05); x.bezierCurveTo(0.85, 0.45, 0.4, 0.5, 0, 0); x.bezierCurveTo(-0.4, -0.5, -0.85, -0.45, -0.95, -0.05); x.bezierCurveTo(-1.05, 0.3, -0.5, 0.7, 0, 0); x.stroke(); x.restore(); },
    triangulo: function (x) { pol(x, [0, -0.95, 0.95, 0.75, -0.95, 0.75]); },
    hexagono: function (x) { hexa(x, 0.95); },
    barco: function (x) { pol(x, [-0.95, 0.35, 0.95, 0.35, 0.6, 0.85, -0.6, 0.85]); x.fillRect(-0.05, -0.95, 0.1, 1.3); pol(x, [0.08, -0.9, 0.75, 0.2, 0.08, 0.2]); pol(x, [-0.08, -0.6, -0.08, 0.2, -0.6, 0.2]); },
    casa: function (x, f) { pol(x, [0, -0.95, 0.95, -0.1, 0.7, -0.1, 0.7, 0.9, -0.7, 0.9, -0.7, -0.1, -0.95, -0.1]); x.fillStyle = f; x.fillRect(-0.18, 0.35, 0.36, 0.55); },
    predio: function (x, f) { x.fillRect(-0.95, -0.2, 0.55, 1.15); x.fillRect(-0.3, -0.95, 0.6, 1.9); x.fillRect(0.4, -0.5, 0.55, 1.45); x.fillStyle = f; for (var i = 0; i < 4; i++) { x.fillRect(-0.18, -0.75 + i * 0.4, 0.12, 0.18); x.fillRect(0.06, -0.75 + i * 0.4, 0.12, 0.18); } },
    ponte: function (x) { x.fillRect(-1, 0.1, 2, 0.18); x.save(); x.lineWidth = 0.14; x.beginPath(); x.moveTo(-0.95, 0.85); x.quadraticCurveTo(0, -1.1, 0.95, 0.85); x.stroke(); x.restore(); [-0.6, -0.3, 0, 0.3, 0.6].forEach(function (d) { x.fillRect(d - 0.04, -0.3 - (0.6 - Math.abs(d)) * 0.5, 0.08, 0.6); }); },
    ferradura: function (x) { x.save(); x.lineWidth = 0.32; x.beginPath(); x.arc(0, -0.05, 0.62, Math.PI * 0.85, Math.PI * 2.15, false); x.stroke(); x.restore(); },
    fogo2: function (x) { [-0.42, 0.42].forEach(function (d) { x.beginPath(); x.moveTo(d, 0.95); x.bezierCurveTo(d - 0.6, 0.9, d - 0.45, -0.1, d - 0.05, -0.95); x.bezierCurveTo(d + 0.05, -0.4, d + 0.35, -0.35, d + 0.3, -0.7); x.bezierCurveTo(d + 0.65, -0.1, d + 0.55, 0.9, d, 0.95); x.fill(); }); },
    cometa: function (x) { estrela(x, 0.4, -0.4, 0.5); pol(x, [0.1, -0.25, -0.95, 0.95, 0.2, -0.05]); },
    mao: function (x) { x.beginPath(); if (x.roundRect) x.roundRect(-0.6, -0.5, 1.2, 1.25, 0.3); else x.rect(-0.6, -0.5, 1.2, 1.25); x.fill(); [-0.6, -0.3, 0, 0.3].forEach(function (d) { x.beginPath(); if (x.roundRect) x.roundRect(d, -0.85, 0.3, 0.5, 0.14); else x.rect(d, -0.85, 0.3, 0.5); x.fill(); }); x.fillRect(-0.3, 0.75, 0.6, 0.25); }
  };
  function hexa(x, r) { x.beginPath(); for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3; x[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)); } x.closePath(); x.fill(); }
  function estrelaPoligono(x, cx, cy, r) { x.beginPath(); for (var i = 0; i < 5; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5; x[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); } x.closePath(); x.fill(); }
  function textoQueCabe(x, txt, fonte, largMax, tamMax) {
    var t = tamMax; x.font = FONTES[fonte].replace('{t}', t);
    while (t > 8 && x.measureText(txt).width > largMax) { t -= 1; x.font = FONTES[fonte].replace('{t}', t); }
    return t;
  }

  // desenha o escudo gerado em ctx, ocupando tam x tam
  function desenhar(ctx, tam, spec) {
    var e = normalizar(spec), x = ctx, s = tam / 128;
    x.save(); x.scale(s, s);
    if (e.estrelas) { // estrelas de título em cima: o escudo encolhe um pouco
      x.fillStyle = e.cores.borda;
      for (var i = 0; i < e.estrelas; i++) estrela(x, 64 + (i - (e.estrelas - 1) / 2) * 15, 8, 6);
      x.translate(64, 70); x.scale(0.86, 0.86); x.translate(-64, -66);
    }
    caminhoForma(x, e.forma); x.fillStyle = e.cores.fundo; x.fill();
    x.save(); caminhoForma(x, e.forma); x.clip(); padraoFundo(x, e.padrao, e.cores.detalhe); x.restore();
    if (e.borda) {
      caminhoForma(x, e.forma); x.lineWidth = e.borda; x.strokeStyle = e.cores.borda; x.lineJoin = 'round'; x.stroke();
      if (e.bordaDupla) { x.save(); x.translate(64, 66); x.scale(0.84, 0.84); x.translate(-64, -66); caminhoForma(x, e.forma); x.lineWidth = Math.max(2, e.borda * 0.6); x.stroke(); x.restore(); }
    }
    var txt = e.posicao === 'nenhuma' ? '' : e.letras, temSimb = e.simbolo !== 'nenhum';
    var simbY = 66, simbR = 30;
    if (txt && temSimb) { simbY = e.posicao === 'topo' ? 78 : 50; simbR = 22; }
    if (temSimb) simbolo(x, e.simbolo, 64, simbY, simbR, e.cores.letras, e.cores.fundo);
    if (txt) {
      x.textAlign = 'center'; x.textBaseline = 'middle';
      var y = e.posicao === 'topo' ? 34 : e.posicao === 'base' ? 96 : e.posicao === 'faixa' ? 70 : (temSimb ? 90 : 66);
      var larg = e.forma === 'diamante' ? 64 : e.posicao === 'base' ? 74 : 92;
      var t = textoQueCabe(x, txt, e.fonte, larg, temSimb || e.posicao !== 'centro' ? 26 : 44);
      if (e.posicao === 'faixa') { // faixa atravessando o escudo
        x.save(); caminhoForma(x, e.forma); x.clip(); x.fillStyle = e.cores.borda; x.fillRect(0, y - t * 0.75, 128, t * 1.5); x.restore();
      }
      x.lineWidth = Math.max(2, t * 0.14); x.strokeStyle = 'rgba(0,0,0,0.45)'; x.strokeText(txt, 64, y);
      x.fillStyle = e.cores.letras; x.fillText(txt, 64, y);
    }
    if (e.ano) { x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = FONTES.bloco.replace('{t}', 10); x.fillStyle = e.cores.letras; x.fillText(e.ano, 64, e.forma === 'redondo' || e.forma === 'oval' ? 112 : 108); }
    x.restore();
  }

  function aleatorio(semente, base) {
    var h = 2166136261 >>> 0, txt = String(semente || Math.random());
    for (var i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    function r() { h = (Math.imul(h, 1103515245) + 12345) >>> 0; return (h >>> 8) / 16777216; }
    function um(o) { var k = Object.keys(o); return k[Math.floor(r() * k.length)]; }
    var cores = ['#1d4ed8', '#dc2626', '#16a34a', '#111827', '#7c3aed', '#ea580c', '#0891b2', '#b91c1c', '#facc15', '#ffffff', '#065f46', '#be185d'];
    base = base || {};
    var bc = base.cores || {}, doTimeCor = bc.primaria && r() < 0.75; // na maioria das vezes usa as cores do próprio time
    var fundo = doTimeCor ? corOk(bc.primaria, '#1d4ed8') : cores[Math.floor(r() * cores.length)];
    var det = doTimeCor ? corOk(bc.secundaria, '#ffffff') : cores[Math.floor(r() * cores.length)];
    if (det === fundo) det = fundo === '#ffffff' ? '#111827' : '#ffffff';
    return normalizar({ forma: um(FORMAS), padrao: um(PADROES), simbolo: r() < 0.5 ? 'nenhum' : um(SIMBOLOS), fonte: um(FONTES),
      posicao: ['centro', 'faixa', 'topo', 'base'][Math.floor(r() * 4)], estrelas: r() < 0.7 ? 0 : 1 + Math.floor(r() * 3), borda: 4 + Math.floor(r() * 6),
      bordaDupla: r() < 0.3, letras: base.letras || base.sigla || 'HUB', cores: { fundo: fundo, detalhe: det, borda: r() < 0.5 ? '#facc15' : det, letras: r() < 0.6 ? '#ffffff' : det } });
  }

  // ---------- salvos por sigla ----------
  var cacheImg = {};
  function lerTodos() { try { return JSON.parse(raiz.localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { return {}; } }
  function salvar(sigla, escudo) {
    var todos = lerTodos(); sigla = String(sigla || '').toUpperCase();
    if (!sigla) throw new Error('Escolha o time.');
    if (escudo === null) delete todos[sigla]; else todos[sigla] = escudo;
    var guarda = null; try { guarda = raiz.localStorage; } catch (e) { guarda = null; }
    if (!guarda) throw new Error('Este navegador não deixou salvar aqui. Abra a página no Chrome ou no Edge.');
    try { guarda.setItem(CHAVE, JSON.stringify(todos)); }
    catch (e) { throw new Error('Não coube no armazenamento do navegador. Use uma imagem menor.'); }
    delete cacheImg[sigla]; preparar();
    return todos;
  }
  function doTime(sigla) { var e = lerTodos()[String(sigla || '').toUpperCase()]; return e && (e.tipo === 'gerado' || (e.tipo === 'imagem' && /^data:image\/png;base64,/.test(e.png || ''))) ? e : null; }
  function preparar(cb) { // carrega as imagens enviadas, pra dar pra desenhar na hora
    if (!raiz || !raiz.Image) { if (cb) cb(); return; }
    var todos = lerTodos(), faltam = 0;
    Object.keys(todos).forEach(function (s) {
      var e = todos[s]; if (!e || e.tipo !== 'imagem' || cacheImg[s]) return;
      var im = new raiz.Image(); faltam++; cacheImg[s] = im;
      im.onload = im.onerror = function () { if (--faltam === 0 && cb) cb(); };
      im.src = e.png;
    });
    if (!faltam && cb) cb();
  }
  // ---------- imagens que o dono do time subiu na liga oficial (escudo, patrocínio, uniforme, bandeira, camisa da torcida) ----------
  // A liga guarda em clube.identidade.imagens[tipo] = 'imagem/<nome>'; o arquivo mora no servidor da liga (liga/imagem/<nome>).
  var TIPOS_IMAGEM = ['escudo', 'patrocinio', 'uniforme', 'uniformeCostas', 'uniformeLado', 'uniformeCalcao', 'uniformeMeiao', 'uniformeChuteira', 'bandeira', 'torcida'];
  var oficiais = {}, cacheOf = {}, ouvintes = [];
  function baseOficial() {
    var u = raiz && raiz.LIGA_OFICIAL_URL;
    if (!u) { try { u = raiz.localStorage.getItem('ligaHubLab.base'); } catch (e) { u = ''; } }
    u = String(u || '').replace(/\/+$/, '');
    return /^https:\/\/[^\s"'<>]+$/.test(u) ? u + '/' : '';
  }
  function usarDaLiga(liga) {
    oficiais = {};
    var b = baseOficial(); if (!liga || !liga.clubes || !b) return;
    Object.keys(liga.clubes).forEach(function (s) {
      var im = ((liga.clubes[s] || {}).identidade || {}).imagens || {}, o = {}, tem = false;
      TIPOS_IMAGEM.forEach(function (k) { if (/^imagem\/[\w-]+\.(png|jpg|webp)$/.test(im[k] || '')) { o[k] = b + 'liga/' + im[k]; tem = true; } });
      if (tem) oficiais[s] = o;
    });
    if (!raiz || !raiz.Image) return;
    Object.keys(oficiais).forEach(function (s) {
      Object.keys(oficiais[s]).forEach(function (k) {
        var u = oficiais[s][k]; if (cacheOf[u]) return;
        var im = new raiz.Image(); im.crossOrigin = 'anonymous'; cacheOf[u] = im;
        im.onload = function () { ouvintes.forEach(function (f) { try { f(s, k); } catch (e) { /* ok */ } }); };
        im.src = u;
      });
    });
  }
  // 30/12: o uniforme enviado como imagem volta ligado: a manga veste o desenho da manga da foto e a listra clara que encosta
  // no fundo branco não some mais. Pra desligar: window.LIGA_UNIFORME_ENVIADO = false, ou ?uniformeEnviado=0 no endereço.
  function uniformeEnviadoLigado() {
    if (raiz && raiz.LIGA_UNIFORME_ENVIADO === false) return false;
    try { if (/[?&]uniformeEnviado=0\b/.test(raiz.location.search)) return false; } catch (e) { /* sem endereço */ }
    return true;
  }
  function imagemDoTime(sigla, tipo) {
    if (/^uniforme/.test(String(tipo)) && !uniformeEnviadoLigado()) return null;
    var o = oficiais[String(sigla || '').toUpperCase()], u = o && o[tipo], im = u && cacheOf[u];
    return im && im.complete && im.naturalWidth ? im : null;
  }
  function enderecoDoTime(sigla, tipo) { var o = oficiais[String(sigla || '').toUpperCase()]; return (o && o[tipo]) || ''; }
  function aoCarregar(fn) { if (typeof fn === 'function') ouvintes.push(fn); }
  // desenha a imagem inteira dentro do retângulo, sem cortar nem esticar
  function caber(ctx, im, x, y, w, hh) {
    var esc = Math.min(w / im.naturalWidth, hh / im.naturalHeight), lw = im.naturalWidth * esc, lh = im.naturalHeight * esc;
    ctx.drawImage(im, x + (w - lw) / 2, y + (hh - lh) / 2, lw, lh);
  }
  // desenha o escudo salvo do time (gerado ou enviado). Devolve false se o time não tem escudo salvo.
  function desenharDoTime(ctx, tam, sigla) {
    var of = imagemDoTime(sigla, 'escudo'); if (of) { caber(ctx, of, 0, 0, tam, tam); return true; }
    var e = doTime(sigla); if (!e) return false;
    if (e.tipo === 'gerado') { desenhar(ctx, tam, e.spec); return true; }
    var im = cacheImg[String(sigla).toUpperCase()];
    if (!im || !im.complete || !im.naturalWidth) { preparar(); return false; }
    ctx.drawImage(im, 0, 0, tam, tam); return true;
  }

  // ---------- escudo próprio: converte qualquer imagem pro padrão da liga ----------
  // tira o fundo liso (a cor das bordas), corta o que sobra, centraliza num quadrado 256 x 256 com margem, PNG transparente
  function padronizar(img, op) {
    op = op || {};
    var doc = raiz.document, W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    if (!W || !H) throw new Error('Não consegui abrir essa imagem.');
    var lim = 1024, f = Math.min(1, lim / Math.max(W, H)); W = Math.max(1, Math.round(W * f)); H = Math.max(1, Math.round(H * f));
    var a = doc.createElement('canvas'); a.width = W; a.height = H; var ax = a.getContext('2d');
    ax.drawImage(img, 0, 0, W, H);
    var dados = ax.getImageData(0, 0, W, H), px = dados.data, info = { tirouFundo: false, larguraOriginal: img.naturalWidth || img.width, alturaOriginal: img.naturalHeight || img.height };
    var temTransp = false; for (var t = 3; t < px.length; t += 4 * 7) if (px[t] < 250) { temTransp = true; break; }
    if (!temTransp && op.tirarFundo !== false) {
      // cor das bordas (média dos 4 cantos); se os cantos forem parecidos, apaga o fundo ligado às bordas
      var cantos = [0, W - 1, (H - 1) * W, H * W - 1].map(function (i) { return [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]; });
      var m = [0, 1, 2].map(function (k) { return (cantos[0][k] + cantos[1][k] + cantos[2][k] + cantos[3][k]) / 4; });
      var parecidos = cantos.every(function (c) { return Math.abs(c[0] - m[0]) + Math.abs(c[1] - m[1]) + Math.abs(c[2] - m[2]) < 60; });
      if (parecidos) {
        var tol = op.tolerancia || 48, visto = new Uint8Array(W * H), pilha = [];
        for (var x = 0; x < W; x++) { pilha.push(x, (H - 1) * W + x); }
        for (var y = 0; y < H; y++) { pilha.push(y * W, y * W + W - 1); }
        while (pilha.length) {
          var p = pilha.pop(); if (visto[p]) continue; visto[p] = 1;
          var o = p * 4; if (Math.abs(px[o] - m[0]) + Math.abs(px[o + 1] - m[1]) + Math.abs(px[o + 2] - m[2]) > tol) continue;
          px[o + 3] = 0; var px_ = p % W, py_ = (p / W) | 0;
          if (px_ > 0) pilha.push(p - 1); if (px_ < W - 1) pilha.push(p + 1); if (py_ > 0) pilha.push(p - W); if (py_ < H - 1) pilha.push(p + W);
        }
        ax.putImageData(dados, 0, 0); info.tirouFundo = true;
      }
    }
    // corta o vazio em volta
    var x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) if (px[(yy * W + xx) * 4 + 3] > 16) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    if (x1 < 0) throw new Error('A imagem ficou vazia depois de tirar o fundo. Tente sem tirar o fundo.');
    var lw = x1 - x0 + 1, lh = y1 - y0 + 1, area = TAM_PADRAO - MARGEM * 2, esc = Math.min(area / lw, area / lh);
    var b = doc.createElement('canvas'); b.width = b.height = TAM_PADRAO; var bx = b.getContext('2d');
    bx.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in bx) bx.imageSmoothingQuality = 'high';
    var dw = lw * esc, dh = lh * esc;
    bx.drawImage(a, x0, y0, lw, lh, (TAM_PADRAO - dw) / 2, (TAM_PADRAO - dh) / 2, dw, dh);
    info.png = b.toDataURL('image/png');
    return info;
  }
  function conferirArquivo(arq) {
    if (!arq) return 'Escolha um arquivo de imagem.';
    if (!/^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(arq.type || '')) return 'Esse arquivo não é imagem (aceito PNG, JPG, WEBP, GIF ou SVG).';
    if (arq.size > MAX_BYTES) return 'A imagem passa de 6 MB. Mande uma menor.';
    return '';
  }

  // o jogo inteiro passa a usar o escudo salvo: substitui o desenho provisório do LigaVisual
  function ligarNoJogo() {
    var V = raiz && raiz.LigaVisual; if (!V || V._escudoLigado) return;
    var original = V.desenharEscudo;
    V.desenharEscudo = function (ctx, tam, cores, sigla, modelo) {
      if (desenharDoTime(ctx, tam, sigla)) return;
      original(ctx, tam, cores, sigla, modelo);
    };
    V._escudoLigado = true;
  }
  if (raiz && raiz.document) {
    ligarNoJogo(); preparar();
    // a partida 3D lê a cópia da liga oficial que o painel deixou neste navegador
    try { if (raiz.localStorage.getItem('ligaHubLab.servidor') === '1') usarDaLiga(JSON.parse(raiz.localStorage.getItem('ligaHubLab.liga') || 'null')); } catch (e) { /* sem cópia */ }
  }

  return { uniformeEnviadoLigado: uniformeEnviadoLigado, FORMAS: FORMAS, PADROES: PADROES, SIMBOLOS: SIMBOLOS, FONTES: NOMES_FONTES, POSICOES: POSICOES, TAM: TAM_PADRAO,
           normalizar: normalizar, desenhar: desenhar, aleatorio: aleatorio, padronizar: padronizar, conferirArquivo: conferirArquivo,
           lerTodos: lerTodos, salvar: salvar, doTime: doTime, preparar: preparar, desenharDoTime: desenharDoTime, ligarNoJogo: ligarNoJogo,
           TIPOS_IMAGEM: TIPOS_IMAGEM, usarDaLiga: usarDaLiga, imagemDoTime: imagemDoTime, enderecoDoTime: enderecoDoTime, aoCarregar: aoCarregar, caber: caber };
});
