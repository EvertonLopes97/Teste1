/*
 * Liga HubLab RP: toca as falas do narrador gravadas com a voz do Everton no VoiceStudio.
 * As falas ficam em audio/narracao/ e a lista em audio/narracao/manifesto.js: gravadas por ele em gravar-narracao.html
 * (o jeito principal) ou geradas por GERAR-NARRACAO.bat.
 * Sem manifesto, nada acontece e o jogo usa a voz do aparelho como antes.
 */
(function (raiz, fabrica) {
  var api = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaVozGravada = api;
})(typeof window !== 'undefined' ? window : null, function (raiz) {
  'use strict';

  function manifesto() { return raiz && raiz.LigaVozManifesto && raiz.LigaVozManifesto.grupos ? raiz.LigaVozManifesto : null; }
  function tem(grupo) { var m = manifesto(); return !!(m && m.grupos[grupo] && m.grupos[grupo].length); }
  function pronto() { var m = manifesto(); return !!(m && Object.keys(m.grupos).length); }
  function hash(s) { var h = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function arquivo(grupo, semente) {
    var m = manifesto(), l = m && m.grupos[grupo];
    if (!l || !l.length) return '';
    return (m.pasta || 'audio/narracao/') + l[hash(String(semente) + grupo) % l.length].arq;
  }

  // que falas gravadas cobrem este lance (na ordem em que saem). Lista vazia = o lance não tem fala gravada.
  // ev: evento do simulador (com ev.grupoFala vindo do narrador); times: info.times; patro: nome do patrocinador da chamada
  function grupos(ev, times) {
    var t = times && ev.time >= 0 ? times[ev.time] : null, sig = t ? t.sigla : '';
    switch (ev.tipo) {
      case 'gol':
        var g = ['grito_gol'];
        if (!ev.contra && tem('gol_time:' + sig)) g.push('gol_time:' + sig);
        if (ev.grupoFala && ev.grupoFala !== 'gol_abre' && ev.grupoFala !== 'gol_amplia') g.push(ev.grupoFala);
        else if (ev.grupoFala === 'gol_abre' && !tem('gol_time:' + sig)) g.push('gol_abre');
        return g;
      case 'escanteio': return tem('escanteio_time:' + sig) ? ['escanteio_time:' + sig] : tem('escanteio') ? ['escanteio'] : [];
      case 'passe': case 'arrancada': case 'lateral': case 'tiro_de_meta': return tem(ev.tipo) ? [ev.tipo] : [];
      case 'penalti': return [tem('penalti_time:' + sig) ? 'penalti_time:' + sig : 'penalti'];
      case 'fim':
        var p = ev.placar || [0, 0];
        if (p[0] === p[1]) return ['fim', 'empate_final'];
        var v = times && times[p[0] > p[1] ? 0 : 1];
        return v && tem('vitoria_time:' + v.sigla) ? ['fim', 'vitoria_time:' + v.sigla] : ['fim'];
      case 'cartao': var gc = ev.cor === 'vermelho' ? 'cartao_vermelho' : 'cartao_amarelo'; return tem(gc) ? [gc] : [];
      case 'impedimento': case 'cabeceio': case 'acrescimo': case 'vantagem': case 'cobranca_falta': return tem(ev.tipo) && !ev.corte ? [ev.tipo] : [];
      case 'inicio': case 'intervalo': case 'defesa': case 'espalmada': case 'trave': case 'chute_fora':
      case 'bloqueio': case 'desarme': case 'falta': case 'aviso_troca': case 'substituicao':
        return [ev.tipo];
      default: return [];
    }
  }
  function gruposPatrocinio(nome) { return tem('patro:' + nome) ? ['patro:' + nome] : ['patro_geral']; }

  // ---------- tocador: uma fila curta; gol corta o que estiver tocando ----------
  var fila = [], tocando = null, volume = 1, criar = function (src) { return new raiz.Audio(src); };
  function proximo() {
    tocando = null;
    var item = fila.shift();
    if (!item) return;
    var a;
    try { a = criar(item); } catch (e) { return proximo(); }
    tocando = a; a.volume = volume;
    a.onended = proximo; a.onerror = proximo;
    var p = a.play(); if (p && p.catch) p.catch(proximo);
  }
  // prio 3 = gol/início/fim (interrompe); 2 = lance importante; 1 = enfeite (só se estiver livre)
  function tocar(lista, semente, prio) {
    if (!raiz || !raiz.Audio || !lista || !lista.length) return false;
    var arqs = lista.map(function (g) { return arquivo(g, semente); }).filter(Boolean);
    if (!arqs.length) return false;
    if (prio >= 3) { fila = []; if (tocando) { try { tocando.pause(); } catch (e) { /* ok */ } tocando.onended = null; tocando = null; } }
    else if (tocando || fila.length) { if (prio < 2 || fila.length > 2) return true; }
    fila = fila.concat(arqs);
    if (!tocando) proximo();
    return true;
  }
  function parar() { fila = []; if (tocando) { try { tocando.pause(); } catch (e) { /* ok */ } tocando = null; } }

  return { pronto: pronto, tem: tem, grupos: grupos, gruposPatrocinio: gruposPatrocinio, tocar: tocar, parar: parar,
           volume: function (v) { volume = v; }, _criador: function (f) { criar = f; } };
});
