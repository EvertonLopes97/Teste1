/*
 * Liga HubLab RP — times da primeira liga (fictícios, um por estado, gerados automaticamente).
 * Nada aqui é clube ou jogador real. Os elencos saem sempre iguais (semente = sigla do time).
 * Nome, sigla, cores e estádio são PROVISÓRIOS: é só trocar no BASE abaixo (ou pelo painel de gestão)
 * que tudo se ajusta. Arquivo em script clássico de propósito: abre com dois cliques no index.html.
 */
(function (raiz, fabrica) {
  var V = (typeof module === 'object' && module.exports) ? require('./visual.js') : (raiz && raiz.LigaVisual);
  var api = fabrica(V);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaTimes = api;
})(typeof window !== 'undefined' ? window : null, function (V) {
  'use strict';

  var PRENOMES = ['Zé', 'Tião', 'Juninho', 'Biel', 'Duda', 'Léo', 'Caio', 'Rafa', 'Dudu', 'Nando', 'Tito', 'Beto',
    'Gui', 'Teté', 'Lelo', 'Matheus', 'Ícaro', 'Davi', 'Otávio', 'Renan', 'Wesley', 'Igor', 'Bruno', 'Pedrinho',
    'Toninho', 'Chico', 'Marquinho', 'Guto', 'Lipe', 'Jonas', 'Samuel', 'Henrique', 'Danilo', 'Vavá', 'Tonho', 'Kauã',
    'Murilo', 'Enzo', 'Thiaguinho', 'Breno', 'Alemão', 'Neguinho', 'Baiano', 'Paulinho', 'Diego', 'Vitinho'];
  var SOBRENOMES = ['Silva', 'Souza', 'Reis', 'Moura', 'Lima', 'Prado', 'Campos', 'Rocha', 'Pereira', 'Araújo',
    'Barros', 'Neves', 'Teixeira', 'Fonseca', 'Vieira', 'Paiva', 'Mendes', 'Rezende', 'Guimarães', 'Pacheco',
    'Tavares', 'Brandão', 'Coelho', 'Andrade', 'Batista', 'Cardoso', 'Nogueira', 'Farias'];
  // 11 titulares + 9 reservas (20 no elenco)
  var ELENCO = ['GOL', 'LAT', 'ZAG', 'ZAG', 'LAT', 'VOL', 'VOL', 'MEI', 'MEI', 'ATA', 'ATA',
                'GOL', 'ZAG', 'ZAG', 'LAT', 'VOL', 'MEI', 'MEI', 'ATA', 'ATA'];

  // uniforme.modelo: lisa, listras, faixa, metade, gola ou aros. Goleiro sempre com cor própria.
  var BASE = [
    { nome: 'Trem Bão FC', sigla: 'TRB', estado: 'MG', cidade: 'Belo Horizonte', formacao: '4-4-2',
      cores: { primaria: '#0b6e2a', secundaria: '#f2c14e' },
      uniforme: { modelo: 'listras', calcao: '#ffffff', meiao: '#0b6e2a', goleiro: '#f97316' }, estadio: 'Arena do Pão de Queijo' },
    { nome: 'Garoa FC', sigla: 'GAR', estado: 'SP', cidade: 'São Paulo', formacao: '4-3-3',
      cores: { primaria: '#6b7280', secundaria: '#111827' },
      uniforme: { modelo: 'faixa', calcao: '#111827', meiao: '#6b7280', goleiro: '#22c55e' }, estadio: 'Estádio da Neblina' },
    { nome: 'Maré Alta EC', sigla: 'MAR', estado: 'RJ', cidade: 'Rio de Janeiro', formacao: '4-3-3',
      cores: { primaria: '#0ea5e9', secundaria: '#ffffff' },
      uniforme: { modelo: 'aros', calcao: '#ffffff', meiao: '#0ea5e9', goleiro: '#facc15' }, estadio: 'Estádio da Orla' },
    { nome: 'Dendê FC', sigla: 'DEN', estado: 'BA', cidade: 'Salvador', formacao: '4-4-2',
      cores: { primaria: '#dc2626', secundaria: '#facc15' },
      uniforme: { modelo: 'metade', calcao: '#facc15', meiao: '#dc2626', goleiro: '#1d4ed8' }, estadio: 'Arena do Pelourinho' },
    { nome: 'Frevo AC', sigla: 'FRE', estado: 'PE', cidade: 'Recife', formacao: '3-5-2',
      cores: { primaria: '#f59e0b', secundaria: '#7c3aed' },
      uniforme: { modelo: 'gola', calcao: '#7c3aed', meiao: '#f59e0b', goleiro: '#10b981' }, estadio: 'Estádio do Passo' },
    { nome: 'Chimarrão FC', sigla: 'CHI', estado: 'RS', cidade: 'Porto Alegre', formacao: '4-4-2',
      cores: { primaria: '#15803d', secundaria: '#fef3c7' },
      uniforme: { modelo: 'lisa', calcao: '#fef3c7', meiao: '#15803d', goleiro: '#e11d48' }, estadio: 'Arena da Cuia' },
    { nome: 'Pinhão EC', sigla: 'PIN', estado: 'PR', cidade: 'Curitiba', formacao: '4-3-3',
      cores: { primaria: '#1e3a8a', secundaria: '#a3e635' },
      uniforme: { modelo: 'listras', calcao: '#1e3a8a', meiao: '#a3e635', goleiro: '#f97316' }, estadio: 'Estádio da Araucária' },
    { nome: 'Pequi FC', sigla: 'PEQ', estado: 'GO', cidade: 'Goiânia', formacao: '4-4-2',
      cores: { primaria: '#eab308', secundaria: '#166534' },
      uniforme: { modelo: 'faixa', calcao: '#166534', meiao: '#eab308', goleiro: '#9333ea' }, estadio: 'Arena do Cerrado' }
  ];

  function rngDe(texto) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    var a = h;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gerarTime(base) {
    var r = rngDe('liga-hublab-rp|' + base.sigla), usados = {}, jogadores = [];
    for (var i = 0; i < ELENCO.length; i++) {
      var nome, tent = 0;
      do {
        var pre = PRENOMES[Math.floor(r() * PRENOMES.length)];
        nome = r() < 0.35 ? pre : pre + ' ' + SOBRENOMES[Math.floor(r() * SOBRENOMES.length)];
        tent++;
      } while (usados[nome] && tent < 50);
      usados[nome] = true;
      var idade = 18 + Math.floor(r() * 16);
      var j = { id: base.sigla.toLowerCase() + '-' + (i + 1), nome: nome, pos: ELENCO[i], numero: i < 11 ? i + 1 : i + 2,
                idade: idade, insta: '' };
      if (V) j.visual = V.gerarVisual(base.sigla + '|' + nome, ELENCO[i]);
      jogadores.push(j);
    }
    return { nome: base.nome, sigla: base.sigla, estado: base.estado, cidade: base.cidade, cores: base.cores,
             uniforme: base.uniforme, formacao: base.formacao, insta: '',
             estadio: { nome: base.estadio, nivel: 1 }, jogadores: jogadores };
  }

  var TIMES = BASE.map(gerarTime);
  function porSigla(sigla) {
    sigla = String(sigla || '').toUpperCase();
    for (var i = 0; i < TIMES.length; i++) if (TIMES[i].sigla === sigla) return TIMES[i];
    return null;
  }
  return { TIMES: TIMES, BASE: BASE, porSigla: porSigla, gerarTime: gerarTime, ELENCO: ELENCO };
});
