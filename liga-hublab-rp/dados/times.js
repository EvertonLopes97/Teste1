/*
 * Liga HubLab RP — times "cabeça" da Temporada 1 (fictícios, gerados automaticamente).
 * Nada aqui é clube ou jogador real. Os elencos saem sempre iguais (semente = sigla do time).
 * Arquivo em script clássico de propósito: abre com dois cliques no index.html, sem servidor.
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaTimes = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var PRENOMES = ['Zé', 'Tião', 'Juninho', 'Biel', 'Duda', 'Léo', 'Caio', 'Rafa', 'Dudu', 'Nando', 'Tito', 'Beto',
    'Gui', 'Teté', 'Lelo', 'Matheus', 'Ícaro', 'Davi', 'Otávio', 'Renan', 'Wesley', 'Igor', 'Bruno', 'Pedrinho',
    'Toninho', 'Chico', 'Marquinho', 'Guto', 'Lipe', 'Jonas', 'Samuel', 'Henrique', 'Danilo', 'Vavá', 'Tonho', 'Kauã'];
  var SOBRENOMES = ['Silva', 'Souza', 'Reis', 'Moura', 'Lima', 'Prado', 'Campos', 'Rocha', 'Pereira', 'Araújo',
    'Barros', 'Neves', 'Teixeira', 'Fonseca', 'Vieira', 'Paiva', 'Mendes', 'Rezende', 'Guimarães', 'Pacheco',
    'Tavares', 'Brandão', 'Coelho', 'Andrade'];
  // 11 titulares + 7 reservas
  var ELENCO = ['GOL', 'LAT', 'ZAG', 'ZAG', 'LAT', 'VOL', 'VOL', 'MEI', 'MEI', 'ATA', 'ATA',
                'GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA', 'ATA'];

  var BASE = [
    { nome: 'Trem Bão FC', sigla: 'TRB', cores: { primaria: '#0b6e2a', secundaria: '#f2c14e' }, formacao: '4-4-2' },
    { nome: 'Uai Sô EC', sigla: 'UAI', cores: { primaria: '#1f3a93', secundaria: '#ffffff' }, formacao: '4-3-3' },
    { nome: 'Pão de Queijo AC', sigla: 'PDQ', cores: { primaria: '#f5d061', secundaria: '#5b3a1a' }, formacao: '4-4-2' },
    { nome: 'Tropeiro FC', sigla: 'TRO', cores: { primaria: '#9b1c13', secundaria: '#f4e9d8' }, formacao: '4-3-3' },
    { nome: 'Serra Azul FC', sigla: 'SAZ', cores: { primaria: '#3aa6dd', secundaria: '#0a2342' }, formacao: '3-5-2' },
    { nome: 'Cafezal EC', sigla: 'CAF', cores: { primaria: '#4b2e1e', secundaria: '#efe6d8' }, formacao: '4-3-3' },
    { nome: 'HubLab Stars', sigla: 'HUB', cores: { primaria: '#151515', secundaria: '#8b5cf6' }, formacao: '4-3-3' },
    { nome: 'Quintal FC', sigla: 'QUI', cores: { primaria: '#e85d04', secundaria: '#1b1b1b' }, formacao: '4-4-2' }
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
      jogadores.push({ nome: nome, pos: ELENCO[i], numero: i < 11 ? i + 1 : i + 2 });
    }
    return { nome: base.nome, sigla: base.sigla, cores: base.cores, formacao: base.formacao, jogadores: jogadores };
  }

  var TIMES = BASE.map(gerarTime);
  function porSigla(sigla) {
    sigla = String(sigla || '').toUpperCase();
    for (var i = 0; i < TIMES.length; i++) if (TIMES[i].sigla === sigla) return TIMES[i];
    return null;
  }
  return { TIMES: TIMES, porSigla: porSigla, gerarTime: gerarTime };
});
