/*
 * Liga HubLab RP — painel da partida: nota de cada jogador ao vivo, substituições e estatísticas.
 * Desenho próprio da liga. As notas saem dos lances do simulador (gol, passe, desarme, defesa...),
 * então o mesmo jogo dá as mesmas notas pra todo mundo que assiste.
 * Funciona no navegador (window.LigaPainel) e no Node (require), pra servidor e testes.
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaPainel = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  var CHUTE = { gol: 1, defesa: 1, espalmada: 1, trave: 1, chute_fora: 1, bloqueio: 0 };

  // eventos = lista de eventos do simulador (na ordem); info = partida.info()
  function calcular(eventos, info) {
    var J = {}, st = [novo(), novo()], subs = [];
    function chave(t, nome) { return t + '|' + nome; }
    function pos(t, nome) {
      var T = info.times[t], todos = T.escalacao.concat(T.reservas || []);
      for (var i = 0; i < todos.length; i++) if (todos[i].nome === nome) return todos[i];
      return null;
    }
    function jog(t, nome) {
      var k = chave(t, nome);
      if (!J[k]) { var p = pos(t, nome) || {}; J[k] = { time: t, nome: nome, numero: p.numero || '', pos: p.pos || '', criado: !!p.criado, titular: false,
                                                          nota: 6.0, gols: 0, assist: 0, passes: 0, desarmes: 0, defesas: 0, chutes: 0, amarelos: 0, expulso: false, entrou: null, saiu: null }; }
      return J[k];
    }
    info.times.forEach(function (T, t) { T.escalacao.forEach(function (p) { var x = jog(t, p.nome); x.titular = true; }); });
    var n = info.n;
    function timeDoIdx(idx) { return idx < n ? 0 : 1; }
    function goleiroDe(t) { return info.times[t].escalacao[0].nome; }
    var ultimoPasse = [null, null];
    for (var e = 0; e < eventos.length; e++) {
      var ev = eventos[e], t = ev.idx >= 0 ? timeDoIdx(ev.idx) : ev.time;
      switch (ev.tipo) {
        case 'passe':
          var p = jog(t, ev.nome); p.passes++; p.nota += p.passes <= 40 ? 0.015 : 0.004; st[t].passes++;
          ultimoPasse[t] = { nome: ev.nome, para: ev.outro, k: ev.k };
          break;
        case 'gol':
          var autor = jog(t, ev.nome);
          if (ev.contra) { autor.nota -= 0.9; st[ev.time].gols++; }
          else {
            autor.gols++; autor.nota += 1.1; st[t].gols++; st[t].chutes++; st[t].noAlvo++;
            var up = ultimoPasse[t];
            if (up && up.para === ev.nome && ev.k - up.k < 80 && up.nome !== ev.nome) { var a = jog(t, up.nome); a.assist++; a.nota += 0.6; }
          }
          var sofreu = 1 - ev.time;
          jog(sofreu, goleiroDe(sofreu)).nota -= 0.3;
          info.times[sofreu].escalacao.forEach(function (x) { if (x.pos === 'ZAG' || x.pos === 'LAT') jog(sofreu, x.nome).nota -= 0.08; });
          break;
        case 'defesa': case 'espalmada':
          jog(t, ev.nome).nota += 0.12; jog(t, ev.nome).chutes++; st[t].chutes++; st[t].noAlvo++;
          var gk = jog(1 - t, ev.outro || goleiroDe(1 - t)); gk.defesas++; gk.nota += gk.defesas <= 4 ? 0.3 : 0.1;
          break;
        case 'trave': jog(t, ev.nome).nota += 0.15; jog(t, ev.nome).chutes++; st[t].chutes++; break;
        case 'chute_fora': jog(t, ev.nome).nota -= 0.04; jog(t, ev.nome).chutes++; st[t].chutes++; break;
        case 'bloqueio': jog(t, ev.nome).nota += 0.15; break;
        case 'interceptacao': jog(t, ev.nome).nota += 0.12; break;
        case 'desarme': jog(t, ev.nome).nota += 0.18; jog(t, ev.nome).desarmes++; st[t].desarmes++; break;
        case 'falta': jog(t, ev.nome).nota -= 0.1; st[t].faltas++; break;
        case 'escanteio': st[ev.time].escanteios++; break;
        case 'cartao':
          var cj = jog(t, ev.nome);
          if (ev.cor === 'vermelho') { cj.expulso = true; cj.nota -= ev.segundo ? 0.8 : 1.2; st[t].vermelhos++; if (ev.segundo) { cj.amarelos++; st[t].amarelos++; } }
          else { cj.amarelos++; cj.nota -= 0.3; st[t].amarelos++; }
          break;
        case 'impedimento': jog(t, ev.nome).nota -= 0.05; st[t].impedimentos++; break;
        case 'cabeceio': if (ev.corte) jog(t, ev.nome).nota += 0.08; break;
        case 'substituicao':
          var tt = ev.time, entra = jog(tt, ev.nome), sai = jog(tt, ev.outro);
          var mt = ev.minTexto || ev.min;
          entra.entrou = mt; sai.saiu = mt; subs.push({ time: tt, min: mt, entra: ev.nome, sai: ev.outro });
          break;
      }
    }
    // a escalação do info pode já ter as trocas: quem saiu era titular, quem entrou não
    var lista = Object.keys(J).map(function (k) { var x = J[k]; if (x.saiu !== null) x.titular = true; if (x.entrou !== null) x.titular = false; x.nota = Math.round(clamp(x.nota, 3, 10) * 10) / 10; return x; })
      .filter(function (x) { return x.titular || x.entrou !== null; });
    var melhor = null; lista.forEach(function (x) { if (!melhor || x.nota > melhor.nota) melhor = x; });
    return { jogadores: lista, stats: st, subs: subs, melhor: melhor };
  }
  function novo() { return { gols: 0, chutes: 0, noAlvo: 0, passes: 0, desarmes: 0, faltas: 0, escanteios: 0, impedimentos: 0, amarelos: 0, vermelhos: 0 }; }

  function corNota(n) { return n >= 8 ? '#2563eb' : n >= 7 ? '#16a34a' : n >= 6.5 ? '#65a30d' : n >= 6 ? '#ca8a04' : '#dc2626'; }

  // monta o HTML do painel dentro de el (sem innerHTML com texto de fora: tudo por textContent)
  function desenhar(el, dados, info, posse) {
    var d = document;
    while (el.firstChild) el.removeChild(el.firstChild);
    var st = dados.stats;
    var tab = d.createElement('table'); tab.className = 'tab-stats';
    var cap = d.createElement('caption'); cap.textContent = 'Estatísticas'; tab.appendChild(cap);
    var cab = d.createElement('tr');
    ['', info.times[0].sigla, info.times[1].sigla].forEach(function (x) { var th = d.createElement('th'); th.scope = 'col'; th.textContent = x; cab.appendChild(th); });
    tab.appendChild(cab);
    var linhas = [['Posse de bola', posse ? posse[0] + '%' : '-', posse ? posse[1] + '%' : '-'],
                  ['Finalizações', st[0].chutes, st[1].chutes], ['No gol', st[0].noAlvo, st[1].noAlvo], ['Passes', st[0].passes, st[1].passes],
                  ['Desarmes', st[0].desarmes, st[1].desarmes], ['Faltas', st[0].faltas, st[1].faltas], ['Escanteios', st[0].escanteios, st[1].escanteios],
                  ['Impedimentos', st[0].impedimentos || 0, st[1].impedimentos || 0], ['Cartões amarelos', st[0].amarelos || 0, st[1].amarelos || 0], ['Cartões vermelhos', st[0].vermelhos || 0, st[1].vermelhos || 0]];
    linhas.forEach(function (l) {
      var tr = d.createElement('tr'), th = d.createElement('th'); th.scope = 'row'; th.textContent = l[0]; tr.appendChild(th);
      [l[1], l[2]].forEach(function (v) { var td = d.createElement('td'); td.textContent = String(v); tr.appendChild(td); });
      tab.appendChild(tr);
    });
    el.appendChild(tab);
    [0, 1].forEach(function (t) {
      var h = d.createElement('h3'); h.textContent = 'Notas: ' + info.times[t].nome; el.appendChild(h);
      var ul = d.createElement('ul'); ul.className = 'lista-notas';
      dados.jogadores.filter(function (x) { return x.time === t; })
        .sort(function (a, b) { return (a.titular === b.titular ? 0 : a.titular ? -1 : 1) || (a.numero - b.numero); })
        .forEach(function (x) {
          var li = d.createElement('li');
          var nota = d.createElement('span'); nota.className = 'nota'; nota.style.background = corNota(x.nota); nota.textContent = x.nota.toFixed(1);
          var txt = (x.numero ? x.numero + ' ' : '') + x.nome + (x.pos ? ' (' + x.pos + ')' : '');
          var extra = [];
          if (x.gols) extra.push(x.gols + (x.gols > 1 ? ' gols' : ' gol'));
          if (x.assist) extra.push(x.assist + (x.assist > 1 ? ' assistências' : ' assistência'));
          if (x.defesas) extra.push(x.defesas + (x.defesas > 1 ? ' defesas' : ' defesa'));
          if (x.expulso) extra.push(x.amarelos ? 'expulso (2º amarelo)' : 'expulso');
          else if (x.amarelos) extra.push('cartão amarelo');
          if (x.entrou !== null) extra.push('entrou aos ' + x.entrou + "'");
          if (x.saiu !== null) extra.push('saiu aos ' + x.saiu + "'");
          if (x === dados.melhor) extra.push('melhor em campo');
          li.appendChild(nota); li.appendChild(d.createTextNode(' ' + txt + (extra.length ? ': ' + extra.join(', ') : '') + (x.criado ? ' ★' : '')));
          if (x.saiu !== null || x.expulso) li.className = 'saiu';
          ul.appendChild(li);
        });
      el.appendChild(ul);
    });
  }

  // ===== onde o jogo está acontecendo (pelos quadros do próprio jogo: é igual pra todo mundo e não mexe no resultado) =====
  // pra cada time: quanto tempo com a bola no ataque, quanto tempo sufocado na defesa e por onde o adversário chega
  function mapa(frames, info, ateTick, janelaMin) {
    if (!frames || !frames.length || !info || !info.campo) return null;
    var n = info.n, MW = info.campo.w / 2, MH = info.campo.h / 2, ini = ateTick - (janelaMin || 15) * (info.minutoTicks || 60);
    var S = (typeof window !== 'undefined' && window.LigaSim) || null;
    var r = [0, 1].map(function () { return { comBola: 0, noAtaque: 0, sufoco: 0, viaLado: 0, viaMeio: 0 }; }), tot = 0, ultimo = -1;
    for (var k = 0; k < frames.length; k++) {
      var f = frames[k]; if (f[0] > ateTick) break; if (f[0] < ini || f[0] % 5) continue;
      var dono = f[4], t = dono >= 0 ? (dono < n ? 0 : 1) : (dono <= -2 ? (-(dono + 2) < n ? 0 : 1) : ultimo);
      if (t < 0) continue; ultimo = t; tot++;
      var ex = S && S.lerExtras ? S.lerExtras(f, n) : null, seg = ex ? ex.periodo >= 1 : f[0] >= (info.totalTicks || 0) / 2;
      var dir = (t === 0 ? 1 : -1) * (seg ? -1 : 1), xr = f[1] * dir, lado = Math.abs(f[2]) > MH / 3;
      r[t].comBola++;
      if (xr > MW / 3) { r[t].noAtaque++; r[1 - t].sufoco++; if (lado) r[1 - t].viaLado++; else r[1 - t].viaMeio++; }
    }
    if (tot < 20) return null;
    return { janela: janelaMin || 15, times: r.map(function (x) {
      return { posse: Math.round(x.comBola / tot * 100), ataque: Math.round(x.noAtaque / tot * 100), sufoco: Math.round(x.sufoco / tot * 100),
               por: x.viaLado + x.viaMeio < 8 ? '' : (x.viaLado > x.viaMeio * 1.3 ? 'lados' : (x.viaMeio > x.viaLado * 1.3 ? 'meio' : 'todo lado')) };
    }) };
  }
  // uma dica de treinador pra cada time, com o comando que dá pra mandar na hora
  function dica(m, t, placar, st) {
    var x = m.times[t], dif = placar[t] - placar[1 - t];
    if (x.sufoco >= 30 && x.por === 'lados') return { texto: 'Está tomando muita pressão pelos lados. Recuar a linha de defesa fecha o espaço nas costas dos laterais.', cmd: { linha: 'recuada' }, botao: 'Recuar a linha' };
    if (x.sufoco >= 30) return { texto: 'Está tomando muita pressão pelo meio. Ficar mais defensivo põe mais gente na frente da área.', cmd: { mentalidade: 'defensivo' }, botao: 'Ficar defensivo' };
    if (dif < 0 && x.ataque < 15) return { texto: 'Perdendo e quase não chega no ataque. Ficar ofensivo sobe o time pra pressionar.', cmd: { mentalidade: 'ofensivo' }, botao: 'Ficar ofensivo' };
    if (dif < 0 && st && st.chutes < 3 && x.ataque >= 15) return { texto: 'Chega no ataque mas quase não chuta. Mandar finalizar de longe aproveita as chegadas.', cmd: { finalizacao: 'de_longe' }, botao: 'Chutar de longe' };
    if (dif < 0) return { texto: 'Perdendo. Marcar mais alto rouba a bola mais perto do gol deles.', cmd: { pressao: 'alta' }, botao: 'Marcar alto' };
    if (dif > 0 && x.posse < 40) return { texto: 'Ganhando, mas sem a bola. Passe curto ajuda a segurar a posse e gastar o tempo.', cmd: { estiloPasse: 'curto' }, botao: 'Passe curto' };
    if (dif > 0) return { texto: 'Ganhando e com o jogo controlado. Dá pra manter como está.', cmd: null };
    return { texto: x.ataque >= 25 ? 'Jogo empatado e o time está chegando bem. Mantém a pressão.' : 'Jogo empatado e travado. Ficar ofensivo pode abrir o placar, mas deixa espaço atrás.', cmd: x.ataque >= 25 ? null : { mentalidade: 'ofensivo' }, botao: 'Ficar ofensivo' };
  }
  function desenharMapa(el, m, info, placar, stats, podeMexer, aoMandar) {
    var d = document; while (el.firstChild) el.removeChild(el.firstChild);
    if (!m) { var p0 = d.createElement('p'); p0.className = 'ajuda'; p0.textContent = 'O mapa do jogo aparece depois dos primeiros minutos.'; el.appendChild(p0); return; }
    var h = d.createElement('h3'); h.textContent = 'Como está o jogo (últimos ' + m.janela + ' minutos)'; el.appendChild(h);
    [0, 1].forEach(function (t) {
      var x = m.times[t], T = info.times[t], bloco = d.createElement('div'); bloco.className = 'mapa-time';
      var nome = d.createElement('h4'); nome.textContent = T.nome; bloco.appendChild(nome);
      [['Com a bola', x.posse], ['Bola no ataque', x.ataque], ['Pressão sofrida na defesa', x.sufoco]].forEach(function (l) {
        var lab = d.createElement('label'), mt = d.createElement('meter');
        mt.min = 0; mt.max = 100; mt.value = l[1]; if (l[0].indexOf('Pressão') === 0) { mt.low = 20; mt.high = 30; mt.optimum = 0; }
        lab.appendChild(d.createTextNode(l[0] + ': ' + l[1] + '% ')); lab.appendChild(mt); bloco.appendChild(lab);
      });
      if (x.por) { var pp = d.createElement('p'); pp.textContent = 'O adversário chega mais ' + (x.por === 'lados' ? 'pelos lados' : x.por === 'meio' ? 'pelo meio' : 'por todo lado') + '.'; bloco.appendChild(pp); }
      var dc = dica(m, t, placar, stats && stats[t]), pd = d.createElement('p'); pd.className = 'dica-treinador';
      pd.textContent = 'Dica: ' + dc.texto; bloco.appendChild(pd);
      if (dc.cmd && podeMexer[t]) {
        var b = d.createElement('button'); b.type = 'button'; b.textContent = dc.botao;
        b.addEventListener('click', function () { aoMandar(t, dc.cmd); }); bloco.appendChild(b);
      }
      el.appendChild(bloco);
    });
  }

  return { calcular: calcular, desenhar: desenhar, corNota: corNota, mapa: mapa, dica: dica, desenharMapa: desenharMapa };
});
