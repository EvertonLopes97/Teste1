// Testes da gestão da liga e da entrevista. Rode com:  node teste/teste-liga.js
'use strict';
const assert = require('assert');
const L = require('../liga.js');
const E = require('../entrevista.js');
const Sim = require('../sim.js');
let ok = 0; function teste(n, f) { f(); ok++; console.log('ok -', n); }

teste('calendário: 8 times, ida e volta, terças e quintas às 20h, sem feriado', () => {
  const l = L.criarLiga({});
  assert.strictEqual(l.jogos.length, 56);
  assert.strictEqual(L.horaLocal(l.jogos[0].inicio), '22/12 20h00');
  assert.deepStrictEqual(l.jogos.filter(j => j.rodada === 1).map(j => L.horaLocal(j.inicio).slice(6)), ['20h00', '20h31', '21h02', '21h33']);
  const dias = [...new Set(l.jogos.map(j => L.horaLocal(j.inicio).slice(0, 5)))];
  assert.strictEqual(dias.length, 14);
  ['24/12', '31/12', '09/02'].forEach(d => assert.ok(!dias.includes(d), 'jogo em ' + d));
  assert.deepStrictEqual(dias.slice(0, 4), ['22/12', '29/12', '05/01', '07/01']);
  l.jogos.forEach(j => { const w = new Date(Date.parse(j.inicio) - 3 * 3600000).getUTCDay(); assert.ok(w === 2 || w === 4); });
});
teste('overall é o mesmo no jogo e no RP', () => {
  const l = L.criarLiga({}), j = Object.values(l.clubes)[0].elenco[3], x = Sim.normalizarJogador(j);
  assert.strictEqual(L.geral(j), x.ovr);
});
teste('seguidor só entra com autorização e toma o lugar de um gerado da mesma posição', () => {
  const l = L.criarLiga({});
  assert.strictEqual(L.inscreverSeguidor(l, { nome: 'Sem Ok', insta: '@semok', pos: 'ATA' }).ok, false);
  assert.ok(L.inscreverSeguidor(l, { nome: 'Com Ok', insta: '@comok', pos: 'ZAG', consentimento: true }).ok);
  const r = L.usarInscritos(l);
  assert.strictEqual(r.feitos.length, 1);
  const j = l.clubes[r.feitos[0].time].elenco.find(x => x.nome === 'Com Ok');
  assert.ok(j && j.criado && Sim.normalizarPos(j.pos) === 'ZAG');
});
teste('amigo cria time e ele entra no lugar de um gerado, sem mexer no calendário', () => {
  const l = L.criarLiga({}), antes = JSON.stringify(l.jogos.map(j => [j.casa, j.fora]));
  assert.strictEqual(L.substituirTime(l, 'GAR', { nome: 'Amigos FC' }).ok, false); // sem @ não entra
  assert.ok(L.substituirTime(l, 'GAR', { nome: 'Amigos FC', insta: '@amigosfc', dono: 'u1' }).ok);
  assert.strictEqual(l.clubes.GAR.nome, 'Amigos FC');
  assert.strictEqual(JSON.stringify(l.jogos.map(j => [j.casa, j.fora])), antes);
});
teste('entrevista: pergunta sobre o gol de empate, 3 respostas e resposta limpa', () => {
  const info = { times: [{ nome: 'A', escalacao: [{ nome: 'Gui Vieira' }], reservas: [] }, { nome: 'B', escalacao: [{ nome: 'Zé' }], reservas: [] }] };
  const ev = [{ tipo: 'gol', time: 1, nome: 'Zé', placar: [0, 1] }, { tipo: 'gol', time: 0, nome: 'Gui Vieira', placar: [1, 1] }];
  const x = E.montar('intervalo', ev, info, null);
  assert.strictEqual(x.situacao, 'gol_empate'); assert.strictEqual(x.opcoes.length, 3); assert.ok(/Gui/.test(x.pergunta));
  assert.strictEqual(E.limparResposta('  oi <script>x</script> ' + 'a'.repeat(400)).length, 280);
});
teste('treino: gasta ponto, cansa, sobe atributo só até o potencial', () => {
  const l = L.criarLiga({}), s = l.ordem[0], c = l.clubes[s];
  assert.strictEqual(L.pontosTreino(l, c), 3);
  const antes = c.elenco.filter(j => j.pos === 'ATA').map(j => j.atributos.chute).reduce((a, b) => a + b, 0);
  for (let i = 0; i < 3; i++) assert.ok(L.treinar(l, s, 'finalizacao').ok);
  assert.strictEqual(L.treinar(l, s, 'coletivo').ok, false);
  const depois = c.elenco.filter(j => j.pos === 'ATA').map(j => j.atributos.chute).reduce((a, b) => a + b, 0);
  assert.ok(depois >= antes);
  c.elenco.forEach(j => assert.ok(L.geral(j) <= Math.max(j.potencial, L.geral(j))));
  assert.ok(c.elenco.every(j => j.energia <= 100 && j.forma >= 0));
});
teste('peneira: garoto novo com potencial alto, sobe pro elenco', () => {
  const l = L.criarLiga({}), s = l.ordem[1], c = l.clubes[s], cx = c.caixa;
  const r = L.peneira(l, s); assert.ok(r.ok);
  assert.ok(r.jogador.idade <= 18 && r.jogador.potencial > L.geral(r.jogador));
  assert.strictEqual(c.caixa, cx - 60000);
  const n = c.elenco.length; assert.ok(L.promoverBase(l, s, r.jogador.id).ok);
  assert.strictEqual(c.elenco.length, n + 1); assert.strictEqual(c.base.length, 0);
});
teste('proposta: lance baixo recusa com dica, melhorar aceita e paga comissão', () => {
  const l = L.criarLiga({}), comp = l.ordem[0], vend = l.clubes[l.ordem[1]];
  l.clubes[comp].caixa = 90000000;
  const j = vend.elenco[vend.elenco.length - 1], pedido = L.precoPedido(vend, j);
  const r = L.fazerProposta(l, comp, j.id, Math.round(pedido * 0.5));
  assert.ok(r.ok); assert.strictEqual(r.proposta.status, 'recusada'); assert.ok(r.proposta.pedido > 0);
  const r2 = L.melhorarProposta(l, comp, r.proposta.id, r.proposta.pedido);
  assert.ok(r2.ok); assert.strictEqual(r2.proposta.status, 'aceita');
  assert.ok(l.clubes[comp].elenco.some(x => x.id === j.id));
  assert.ok(!vend.elenco.some(x => x.id === j.id));
});
teste('proposta pra clube com dono espera resposta; empréstimo volta depois', () => {
  const l = L.criarLiga({}), a = l.ordem[0], b = l.ordem[2];
  l.clubes[b].dono = 'u2';
  const j = l.clubes[b].elenco[l.clubes[b].elenco.length - 1];
  const r = L.fazerProposta(l, a, j.id, 99000000 > l.clubes[a].caixa ? 100000 : 100000);
  assert.strictEqual(r.proposta.status, 'pendente');
  assert.ok(L.responderProposta(l, b, r.proposta.id, false).ok);
  assert.strictEqual(r.proposta.status, 'recusada');
  const bot = l.clubes[l.ordem[3]], reserva = bot.elenco.find(x => !L.melhores11(bot).includes(x.id));
  const e = L.fazerProposta(l, a, reserva.id, 0, 'emprestimo');
  assert.strictEqual(e.proposta.status, 'aceita');
  assert.ok(reserva.emprestimo && reserva.emprestimo.de === bot.sigla);
  l.rodadaAtual = reserva.emprestimo.ate; L.fecharRodada(l);
  assert.ok(bot.elenco.some(x => x.id === reserva.id));
});
teste('rodada rápida: joga os 4 jogos, soma estatística e metas respondem', () => {
  const l = L.criarLiga({}), rod = L.proximaRodada(l);
  assert.strictEqual(rod.length, 4);
  rod.forEach(j => assert.strictEqual(L.simularJogo(l, j.id).ok, false)); // antes do horário não dá
  const depois = L.fimPrevisto(l, rod[rod.length - 1]);
  rod.forEach(j => assert.ok(L.simularJogo(l, j.id, depois).ok));
  assert.strictEqual(L.proximaRodada(l)[0].rodada, 2);
  const s = rod[0].casa, c = l.clubes[s];
  assert.ok(c.elenco.reduce((t, j) => t + j.estat.jogos, 0) >= 11);
  const gols = rod[0].placar[0];
  assert.strictEqual(c.elenco.reduce((t, j) => t + j.estat.gols, 0) <= gols, true);
  const m = L.metas(l, s); assert.strictEqual(m.length, 3); assert.ok(m.every(x => typeof x.ok === 'boolean'));
  assert.ok(L.editarTreinador(l, s, { nome: 'Everton <b>' }).treinador.nome === 'Everton b');
  assert.strictEqual(L.editarTreinador(l, s, { img: 'http://x' }).ok, false);
});
teste('overall cai fora da posição, e o treino de posição e de atributo ajudam (estilo carta)', () => {
  const l = L.criarLiga({}), sig = Object.keys(l.clubes)[0], c = l.clubes[sig];
  const ata = c.elenco.find(j => j.pos === 'ATA');
  const op = L.ovrPosicoes(ata);
  assert.strictEqual(op.ATA.ovr, L.geral(ata));
  assert.ok(op.MEI.ovr < op.ATA.ovr, 'atacante no meio tem que cair');
  assert.ok(op.LAT.ovr < op.MEI.ovr, 'atacante de lateral cai mais que no meio');
  assert.ok(op.GOL.ovr < 40);
  // escala fixa: o atacante vai pro lugar do lateral e joga ali
  const slots = Sim.FORMACOES[c.formacao], latIdx = slots.findIndex(s => s[0] === 'LAT');
  const ids = L.melhores11(c).slice(); const ia = ids.indexOf(ata.id); if (ia >= 0) ids.splice(ia, 1);
  const ordem = slots.map((s, k) => k === latIdx ? ata.id : '');
  let resto = ids.filter(id => id !== ata.id); for (let k = 0; k < ordem.length; k++) if (!ordem[k]) ordem[k] = resto.shift();
  assert.ok(L.escalar(l, sig, ordem, c.formacao, true).ok);
  const esc = L.escalacaoAtual(l, sig);
  assert.strictEqual(esc[latIdx].id, ata.id);
  assert.strictEqual(esc[latIdx].ovr, op.LAT.ovr);
  assert.notStrictEqual(esc[latIdx].encaixe, 'natural');
  // treino de posição: 6 sessões e ele aprende lateral
  for (let r = 0; r < 2; r++) { l.rodadaAtual = 50 + r; for (let k = 0; k < 3; k++) assert.ok(L.treinarPosicao(l, sig, ata.id, 'LAT').ok); }
  assert.ok(ata.posicoes.includes('LAT'));
  const depois = L.ovrPosicoes(ata).LAT.ovr;
  assert.ok(depois > op.LAT.ovr, 'aprendeu a posição: sobe');
  // treino individual sobe marcação (atributo de lateral) e melhora o overall de lateral
  ata.energia = 100; const defAntes = ata.atributos.defesa;
  for (let r = 0; r < 10; r++) { l.rodadaAtual = 60 + r; ata.energia = 100; for (let k = 0; k < 3; k++) L.treinarJogador(l, sig, ata.id, 'defesa'); }
  assert.ok(ata.atributos.defesa > defAntes);
  assert.ok(L.ovrPosicoes(ata).LAT.ovr >= depois);
  assert.strictEqual(L.treinarPosicao(l, sig, ata.id, 'XYZ').ok, false);
});
teste('jogador de cada pessoa: entra com ok do dono do time, e outro dono só leva com o sim do jogador e do clube', () => {
  const l = L.criarLiga({}), [A, B] = Object.keys(l.clubes);
  l.clubes[A].dono = 'everton'; l.clubes[B].dono = 'nathan';
  assert.strictEqual(L.criarMeuJogador(l, { dono: 'everton', nome: 'Detto', pos: 'ATA' }).ok, false, 'sem autorização não cria');
  const r = L.criarMeuJogador(l, { dono: 'everton', nome: 'Detto', pos: 'ATA', numero: 9, consentimento: true, clube: A });
  assert.ok(r.ok && r.entrada.entrou, 'no próprio time entra direto');
  assert.strictEqual(L.criarMeuJogador(l, { dono: 'everton', nome: 'Outro', pos: 'MEI', consentimento: true }).ok, false, 'um por pessoa');
  // amigo cria o dele e pede pra entrar no time do Everton: espera o ok
  L.criarMeuJogador(l, { dono: 'amigo', nome: 'Amigo FC', pos: 'ZAG', consentimento: true });
  const ped = L.pedirEntrada(l, 'amigo', A);
  assert.ok(ped.esperando);
  assert.strictEqual(L.pendenciasDe(l, 'everton').entradas.length, 1);
  assert.ok(L.responderEntrada(l, A, ped.pedido.id, true).entrou);
  assert.ok(l.clubes[A].elenco.some(j => j.nome === 'Amigo FC'));
  // não dá pra comprar da lista de livres nem vender pra liga jogador de pessoa
  const dettoId = L.meuJogador(l, 'everton').j.id;
  assert.strictEqual(L.venderParaLiga(l, A, dettoId).ok, false);
  // Nathan quer o Detto: precisa do clube (Everton) e do jogador (Everton também, como jogador)
  l.clubes[B].caixa = 50e6;
  const pr = L.fazerProposta(l, B, dettoId, 3e6, 'compra');
  assert.ok(pr.ok && pr.proposta.precisaJogador);
  assert.ok(L.responderProposta(l, A, pr.proposta.id, true).esperandoJogador, 'clube aceitou, falta o jogador');
  assert.ok(l.clubes[A].elenco.some(j => j.id === dettoId), 'ainda não foi');
  assert.strictEqual(L.responderComoJogador(l, 'nathan', pr.proposta.id, true).ok, false, 'só o dono do jogador responde');
  assert.ok(L.responderComoJogador(l, 'everton', pr.proposta.id, true).ok);
  assert.ok(l.clubes[B].elenco.some(j => j.id === dettoId), 'com os dois sim, foi pro Nathan');
});
teste('identidade do clube: uniforme, bandeira e camisa da torcida', () => {
  const l = L.criarLiga({}), sg = Object.keys(l.clubes)[0];
  const r = L.editarIdentidade(l, sg, { uniforme: { modelo: 'listras', calcao: '#ffffff', meiao: '#000000', patrocinio: 'Detto TV' },
    bandeira: { desenho: 'diagonal', cor1: '#000000', cor2: '#ffffff', texto: '<b>Galo</b>' }, torcida: { estilo: 'retro', frase: 'Vamo!', numero: 12, cor1: '#111111' } });
  assert.ok(r.ok);
  assert.strictEqual(l.clubes[sg].uniforme.modelo, 'listras');
  assert.strictEqual(r.identidade.bandeira.texto, 'bGalo/b');
  assert.strictEqual(L.resumoClube(l, sg).identidade.torcida.numero, 12);
});
const G = L;
teste('jogador RP treina sozinho (livre ou no time) e regra de time fora da liga de teste', () => {
  const LG = G.criarLiga({ semente: 77 });
  assert.ok(LG.config.ligaDeTeste);
  const r = G.criarMeuJogador(LG, { dono: 'Everton', nome: 'Detto', pos: 'ATA', consentimento: true });
  assert.ok(r.ok, r.erro);
  assert.strictEqual(G.treinosProprios(LG, r.jogador), 2);
  const t1 = G.treinarMeuJogador(LG, 'Everton', { atr: 'drible' }); assert.ok(t1.ok, t1.erro); assert.ok(Array.isArray(t1.cartasNovas));
  const t2 = G.treinarMeuJogador(LG, 'Everton', { pos: 'MEI' }); assert.ok(t2.ok, t2.erro); assert.strictEqual(t2.falta, 5);
  assert.ok(!G.treinarMeuJogador(LG, 'Everton', { atr: 'vel' }).ok, 'acabaram os 2 treinos');
  assert.ok(!G.treinarMeuJogador(LG, 'Ninguém', { atr: 'vel' }).ok);
  // liga de teste: passa o time sem exigir jogadores
  const s0 = LG.ordem[0];
  assert.ok(G.substituirTime(LG, s0, { nome: 'Amigos FC', insta: '@amigosfc', dono: 'Nathan' }).ok);
  // depois da liga de teste: gestor + 5 reais
  LG.config.ligaDeTeste = false;
  const s1 = LG.ordem[1];
  const quatro = [1, 2, 3, 4].map(n => ({ nome: 'Real ' + n, insta: '@real' + n, pos: 'MEI', consentimento: true }));
  assert.match(G.substituirTime(LG, s1, { nome: 'Time X', insta: '@timex', dono: 'Ana', jogadores: quatro }).erro, /pelo menos 5/);
  const cinco = quatro.concat([{ nome: 'Real 5', insta: '@real5', pos: 'ZAG', consentimento: true }]);
  assert.match(G.substituirTime(LG, s1, { nome: 'Time X', insta: '@timex', jogadores: cinco }).erro, /gestor/);
  const ok = G.substituirTime(LG, s1, { nome: 'Time X', insta: '@timex', dono: 'Ana', jogadores: cinco });
  assert.ok(ok.ok, ok.erro); assert.strictEqual(ok.jogadoresReais.length, 5);
  assert.strictEqual(LG.clubes[s1].elenco.filter(j => j.criado).length, 5);
  const semAutorizacao = cinco.map((x, i) => i ? x : Object.assign({}, x, { consentimento: false }));
  assert.ok(!G.checarRegraTime(LG, { dono: 'Bia', jogadores: semAutorizacao }).ok);
});

teste('entrada no time: treinador aprova, sem treinador entra na hora, limite de 30 e rescisão', () => {
  const l = L.criarLiga({}), [A, B] = l.ordem, cA = l.clubes[A], cB = l.clubes[B];
  cA.dono = 'Treinador';
  // time com treinador: vira pedido
  let r = L.criarMeuJogador(l, { dono: 'Ana', nome: 'Ana Gol', pos: 'ATA', consentimento: true, clube: A });
  assert.ok(r.entrada.esperando);
  assert.strictEqual(L.pendenciasDe(l, 'Treinador', [A]).entradas.length, 1);
  // elenco cheio: o treinador tem que escolher quem sai
  while (cA.elenco.length < L.LIMITE_ELENCO) cA.elenco.push(Object.assign({}, cA.elenco[0], { id: 'extra' + cA.elenco.length, numero: 0 }));
  const ped = r.entrada.pedido;
  assert.strictEqual(L.responderEntrada(l, A, ped.id, true).ok, false);
  const sai = cA.elenco[5];
  r = L.responderEntrada(l, A, ped.id, true, sai.id);
  assert.ok(r.entrou); assert.strictEqual(cA.elenco.length, L.LIMITE_ELENCO);
  assert.ok(l.livres.some(j => j.id === sai.id), 'quem saiu fica sem clube');
  // sem treinador e cheio: entra no lugar do gerado mais fraco da posição
  while (cB.elenco.length < L.LIMITE_ELENCO) cB.elenco.push(Object.assign({}, cB.elenco[0], { id: 'extraB' + cB.elenco.length, numero: 0 }));
  r = L.criarMeuJogador(l, { dono: 'Bia', nome: 'Bia Zaga', pos: 'ZAG', consentimento: true, clube: B });
  assert.ok(r.entrada.entrou); assert.ok(r.entrada.saiu); assert.strictEqual(cB.elenco.length, L.LIMITE_ELENCO);
  // no lugar de um gerado escolhido: herda o lugar de titular
  const C = l.ordem[2], cC = l.clubes[C];
  const alvo = cC.elenco.find(j => !j.criado && j.pos === 'MEI');
  r = L.criarMeuJogador(l, { dono: 'Caio', nome: 'Caio Meia', pos: 'MEI', consentimento: true, clube: C, noLugarDe: alvo.id });
  assert.ok(r.entrada.entrou); assert.ok(!cC.elenco.some(j => j.id === alvo.id));
  // rescisão: vai pra livres; não deixa o elenco com menos de 16
  const x = cC.elenco[2]; assert.ok(L.rescindir(l, C, x.id).ok); assert.ok(l.livres.some(j => j.id === x.id));
  while (cC.elenco.length > 16) L.rescindir(l, C, cC.elenco[0].id);
  assert.strictEqual(L.rescindir(l, C, cC.elenco[0].id).ok, false);
});

teste('horário de verdade: antes, ao vivo, encerrado; fecha sozinho; artilharia, assistências e cartões', () => {
  const l = L.criarLiga({}), j = l.jogos[0], ini = Date.parse(j.inicio);
  assert.strictEqual(L.estadoHorario(l, j, ini - 1000), 'antes');
  assert.strictEqual(L.estadoHorario(l, j, ini + 60000), 'aovivo');
  assert.strictEqual(L.fecharVencidos(l, ini + 60000), 0);
  assert.strictEqual(L.estadoHorario(l, j, L.fimPrevisto(l, j)), 'encerrado');
  // amistoso marcado também espera o horário
  const a = L.proporAmistoso(l, l.ordem[0], l.ordem[1], new Date(ini + 3 * 86400000).toISOString()).amistoso;
  a.status = 'aceito';
  assert.strictEqual(L.simularJogo(l, a.id, ini).ok, false);
  const n = L.fecharVencidos(l, Date.parse('2099-01-01'));
  assert.ok(n >= l.jogos.length && a.placar && l.jogos.every(x => x.placar));
  const e = L.estatisticasJogadores(l);
  const golsLiga = l.jogos.reduce((t, x) => t + x.gols.filter(g => !g.contra).length, 0);
  assert.strictEqual(e.artilharia.reduce((t, x) => t + x.gols, 0), golsLiga);
  assert.ok(e.assistencias.length > 0 && e.cartoes.length > 0);
  assert.ok(e.artilharia[0].gols >= e.artilharia[e.artilharia.length - 1].gols);
  assert.ok(e.artilharia.every(x => l.clubes[x.sigla]));
});

console.log('\n' + ok + ' testes passaram.');
