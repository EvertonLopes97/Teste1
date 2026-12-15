// Testes da agenda do time e da coletiva (perguntas, resposta, publicar). Rode com:  node teste/teste-coletiva.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const L = require('../liga.js');
const C = require('../coletiva.js');
let ok = 0; function teste(n, f) { f(); ok++; console.log('ok -', n); }

teste('perguntas sem placeholder sobrando, em várias situações da liga', () => {
  const l = L.criarLiga({});
  // joga metade das rodadas pra ter tabela, artilheiro, lesão e forma
  const n = L.fecharVencidos(l, Date.parse(l.jogos[27].inicio) + 3 * 3600000);
  assert.ok(n >= 20, 'jogos fechados: ' + n);
  assert.ok(L.tabela(l)[0].pts > 0);
  l.ordem.forEach(s => {
    const d = L.contextoColetiva(l, s);
    for (let k = 0; k < 40; k++) {
      const qs = C.perguntas(d, s + k, 4);
      assert.strictEqual(qs.length, 4);
      qs.forEach(q => assert.ok(!/\{\w+\}/.test(q.texto), 'sobrou placeholder: ' + q.texto));
      assert.deepStrictEqual(qs.slice(0, 2).map(q => q.tema), ['campeonato', 'proximo']);
    }
  });
  // liga zerada (sem jogo feito) também
  const z = L.criarLiga({}); z.ordem.forEach(s => C.perguntas(L.contextoColetiva(z, s), s, 4).forEach(q => assert.ok(!/\{\w+\}/.test(q.texto), q.texto)));
});
teste('agenda: coletiva na véspera às 18h e treinos nos dias marcados; edição valida', () => {
  const l = L.criarLiga({}), s = l.ordem[0], ini = Date.parse(l.jogos[0].inicio) - 5 * 86400000;
  const ev = L.agendaTime(l, s, ini, 7);
  assert.ok(ev.some(e => e.tipo === 'jogo') && ev.some(e => e.tipo === 'coletiva') && ev.some(e => e.tipo === 'treino'));
  const col = ev.filter(e => e.tipo === 'coletiva')[0], jogo = ev.filter(e => e.tipo === 'jogo' && e.jogoId === col.jogoId)[0];
  assert.ok(Date.parse(col.quando) < Date.parse(jogo.quando));
  assert.strictEqual(L.horaLocal(col.quando).slice(6), '18h00');
  let r = L.editarAgenda(l, s, { antes: 0, hora: '11:30', treinos: [2, 2, 9, 4] });
  assert.ok(r.ok); assert.deepStrictEqual(r.agenda.treinos, [2, 4]); assert.strictEqual(r.agenda.hora, '11:30');
  assert.strictEqual(L.editarAgenda(l, s, { hora: '03:00' }).ok, false);
  assert.strictEqual(L.editarAgenda(l, s, { antes: 9 }).ok, false);
  const col2 = L.agendaTime(l, s, ini, 7).filter(e => e.tipo === 'coletiva')[0];
  assert.strictEqual(L.horaLocal(col2.quando).slice(6), '11h30');
});
teste('coletiva: abre uma por jogo, responde por texto ou áudio, publica e vira notícia', () => {
  const l = L.criarLiga({}), s = l.ordem[1];
  const a = L.abrirColetiva(l, s); assert.ok(a.ok && a.nova); assert.strictEqual(a.coletiva.perguntas.length, 4);
  const b = L.abrirColetiva(l, s); assert.strictEqual(b.nova, false); assert.strictEqual(b.coletiva.id, a.coletiva.id);
  const id = a.coletiva.id;
  assert.strictEqual(L.publicarColetiva(l, s, id).ok, false, 'sem resposta não publica');
  assert.strictEqual(L.responderColetiva(l, s, id, 0, { audio: 'http://x/y.webm' }).ok, false);
  assert.strictEqual(L.responderColetiva(l, s, id, 0, { audio: 'audio/../../etc.webm' }).ok, false);
  assert.strictEqual(L.responderColetiva(l, s, id, 9, { texto: 'oi' }).ok, false);
  assert.strictEqual(L.responderColetiva(l, l.ordem[2], id, 0, { texto: 'oi' }).ok, false, 'outro time não responde');
  assert.ok(L.responderColetiva(l, s, id, 0, { texto: 'Vamos brigar pelo título, uai. Confio no grupo.' }).ok);
  assert.ok(L.responderColetiva(l, s, id, 2, { audio: 'local:abc123' }).ok);
  assert.ok(L.responderColetiva(l, s, id, 3, { texto: 'x'.repeat(900) }).ok);
  assert.ok(l.coletivas[0].perguntas[3].resposta.texto.length <= 600);
  const n0 = l.noticias.length, p = L.publicarColetiva(l, s, id);
  assert.ok(p.ok); assert.strictEqual(p.coletiva.status, 'publicada'); assert.strictEqual(p.coletiva.perguntas.length, 3); assert.ok(p.coletiva.temAudio);
  const n = l.noticias[l.noticias.length - 1];
  assert.strictEqual(l.noticias.length, n0 + 1); assert.strictEqual(n.tipo, 'coletiva'); assert.strictEqual(n.sigla, s); assert.strictEqual(C.tipoNoticia(n), 'coletiva');
  assert.ok(/Vamos brigar pelo título/.test(n.texto), n.texto);
  assert.strictEqual(L.publicarColetiva(l, s, id).ok, false, 'não publica duas vezes');
  assert.strictEqual(L.responderColetiva(l, s, id, 0, { texto: 'mudei' }).ok, false, 'publicada não muda');
});
teste('mesma coletiva no aparelho e no servidor (mesmo id), pra resposta e áudio baterem', () => {
  const l1 = L.criarLiga({}), l2 = JSON.parse(JSON.stringify(l1)), s = l1.ordem[3];
  assert.strictEqual(L.abrirColetiva(l1, s, '2026-12-20T10:00:00Z').coletiva.id, L.abrirColetiva(l2, s).coletiva.id);
});
teste('servidor: só o dono do time mexe na coletiva e na agenda', () => {
  const { LigaServidor, Contas } = require('../servidor/liga-servidor.js');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'liga-col-'));
  const Cs = Contas(path.join(pasta, 'contas.json')), cEv = Cs.criar('Everton', true), cNa = Cs.criar('Nathan');
  const S = LigaServidor({ G: L, arqLiga: path.join(pasta, 'liga.json'), arqContas: path.join(pasta, 'contas.json') });
  const ev = S.quem(cEv), na = S.quem(cNa), s = S.liga().ordem[0];
  assert.strictEqual(S.acao(na, 'abrirColetiva', [s]).status, 403);
  assert.strictEqual(S.acao(na, 'editarAgenda', [s, { hora: '19:00' }]).status, 403);
  let r = S.acao(ev, 'abrirColetiva', [s, '1999-01-01T00:00:00Z']); assert.ok(r.ok, JSON.stringify(r));
  const col = S.liga().coletivas[0]; assert.ok(!/^1999/.test(col.criada), 'a hora é a do servidor');
  assert.strictEqual(r.r.coletiva.id, col.id);
  assert.strictEqual(S.acao(na, 'responderColetiva', [s, col.id, 0, { texto: 'invadi' }]).status, 403);
  assert.ok(S.acao(ev, 'responderColetiva', [s, col.id, 0, { texto: 'Tamo junto' }]).ok);
  assert.ok(S.acao(ev, 'publicarColetiva', [s, col.id]).ok);
  assert.ok(S.acao(ev, 'editarAgenda', [s, { hora: '19:00' }]).ok);
  fs.rmSync(pasta, { recursive: true, force: true });
});

console.log('\n' + ok + ' testes passaram.');
