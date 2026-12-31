// testa o login do site na liga, o pedido de time, o jogador criado pra seguidor e o link de convite do time
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const R = process.argv[2] || path.resolve(__dirname, '..');
const G = require(path.join(R, 'liga.js'));
const { LigaServidor, Contas } = require(path.join(R, 'servidor/liga-servidor.js'));
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'liga-login-'));
const arqC = path.join(pasta, 'contas.json');
const C = Contas(arqC);
const cEv = C.criar('Everton', true);
const L = LigaServidor({ G, arqLiga: path.join(pasta, 'liga.json'), arqContas: arqC });
const ev = L.quem(cEv), liga = L.liga();
assert.strictEqual(liga.organizador, 'Everton');

// 1) login do site: conta nova sem código, nome repetido ganha número, sessão vale, mesmo login volta pra mesma conta
const a = L.contas.entrarPeloSite('uid-ana', 'Ana');
assert.strictEqual(a.pessoa, 'Ana'); assert.strictEqual(a.admin, false); assert.ok(a.nova);
assert.deepStrictEqual(L.quem(a.codigo), { pessoa: 'Ana', admin: false });
const a2 = L.contas.entrarPeloSite('uid-ana', 'Ana Nova');
assert.strictEqual(a2.pessoa, 'Ana'); assert.ok(!a2.nova);
assert.ok(L.quem(a.codigo) && L.quem(a2.codigo), 'as duas sessões valem');
const e2 = L.contas.entrarPeloSite('uid-outro', 'everton');
assert.strictEqual(e2.pessoa, 'everton 2');
const p3 = L.contas.entrarPeloSite('uid-p', 'Fulano (convite)');
assert.ok(!/\(/.test(p3.pessoa));
assert.ok(!fs.readFileSync(arqC, 'utf8').includes(a.codigo.replace(/-/g, '')), 'sessão não fica salva em claro');
assert.throws(() => L.contas.entrarPeloSite('', 'X'));
// várias sessões: só as 10 últimas valem
const velho = L.contas.entrarPeloSite('uid-ana', 'Ana').codigo;
for (let i = 0; i < 10; i++) L.contas.entrarPeloSite('uid-ana', 'Ana');
assert.strictEqual(L.quem(velho), null);

// 2) o administrador liga o login do site na conta dele; depois entra com o Google como administrador
L.contas.vincularSite('Everton', 'uid-everton');
const evSite = L.contas.entrarPeloSite('uid-everton', 'Everton Lopes');
assert.deepStrictEqual(L.quem(evSite.codigo), { pessoa: 'Everton', admin: true });
assert.throws(() => L.contas.vincularSite('Ana', 'uid-everton'));
assert.ok(L.quem(cEv), 'o código antigo continua valendo');
// 2b) quem organiza entrou com o Google antes de ligar (conta vazia nova, id curto): ao ligar, a vazia some e o Google vira admin
const cOrg = C.criar('Org Dois', true);
const vazia = L.contas.entrarPeloSite('7', 'Org Google');
assert.strictEqual(vazia.admin, false);
const rj = L.contas.vincularSite('Org Dois', '7', L.contaVazia);
assert.strictEqual(rj.juntou, 'Org Google');
assert.deepStrictEqual(L.quem(vazia.codigo), { pessoa: 'Org Dois', admin: true });
assert.ok(!L.contas.todas().some(x => x.pessoa === 'Org Google'));
assert.ok(L.quem(cOrg));
// conta com coisa na liga não some
const cheia = L.contas.entrarPeloSite('uid-cheia', 'Cheia');
L.liga().clubes[L.liga().ordem[0]].gestor = 'Cheia';
assert.throws(() => L.contas.vincularSite('Org Dois', 'uid-cheia', L.contaVazia));
delete L.liga().clubes[L.liga().ordem[0]].gestor;
L.contas.tirar('Cheia'); L.contas.tirar('Org Dois');
// 2c) a mesma conta guarda mais de um login do site (Google e Discord): ligar o segundo não tira o primeiro
const disc = L.contas.entrarPeloSite('uid-disc', 'evis');
L.liga().clubes[L.liga().ordem[1]].gestor = 'evis'; // tem coisa na liga: comum não junta, mas quem organiza pode trazer
assert.throws(() => L.contas.vincularSite('Ana', 'uid-disc', L.contaVazia));
assert.strictEqual(L.contas.vincularSite('Everton', 'uid-disc', L.contaVazia, true).juntou, 'evis (ficou sem o login)');
delete L.liga().clubes[L.liga().ordem[1]].gestor; L.contas.tirar('evis');
assert.strictEqual(L.contas.quantosSite('Everton'), 2);
assert.deepStrictEqual(L.quem(L.contas.entrarPeloSite('uid-everton', 'G').codigo), { pessoa: 'Everton', admin: true });
assert.deepStrictEqual(L.quem(L.contas.entrarPeloSite('uid-disc', 'D').codigo), { pessoa: 'Everton', admin: true });
assert.deepStrictEqual(L.quem(disc.codigo), { pessoa: 'Everton', admin: true }, 'a sessão aberta no Discord vira de quem organiza');
// 2d) ao ligar o servidor: o id de quem organiza (donos-site.json) que ficou numa conta comum, mesmo com time, vai pra quem organiza
fs.writeFileSync(path.join(pasta, 'donos-site.json'), JSON.stringify({ organizador: ['uid-org-site'] }));
const comum = L.contas.entrarPeloSite('uid-org-site', 'Everton Lopes');
L.liga().clubes[L.liga().ordem[2]].gestor = 'Everton Lopes'; L.salvar && L.salvar();
const L3 = LigaServidor({ G, arqLiga: path.join(pasta, 'liga.json'), arqContas: arqC });
L3.ajustarOrganizador();
assert.deepStrictEqual(L3.quem(comum.codigo), { pessoa: 'Everton', admin: true }, 'quem já estava logado vira organizador sem sair');
assert.deepStrictEqual(L3.quem(L3.contas.entrarPeloSite('uid-everton', 'G').codigo), { pessoa: 'Everton', admin: true }, 'o login que já tinha continua');
fs.unlinkSync(path.join(pasta, 'donos-site.json'));
delete L.liga().clubes[L.liga().ordem[2]].gestor; L.contas.tirar('Everton Lopes');

// 3) pedido de time: quem não organiza não pega time direto; pede e o administrador aprova
const ana = L.quem(L.contas.entrarPeloSite('uid-ana', 'Ana').codigo);
const [s1, s2] = liga.ordem;
let r = L.acao(ana, 'substituirTime', [s1, { nome: 'Time da Ana', insta: '@ana' }]);
assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 403);
r = L.acao(ana, 'pedirTime', ['Everton', s1, { nome: 'Falcões', insta: '@falcoes', cidade: 'BH', mensagem: 'tenho 5 amigos' }]);
assert.ok(r.ok, JSON.stringify(r));
const ped = L.liga().pedidosTime[0];
assert.strictEqual(ped.dono, 'Ana', 'o pedido é sempre de quem está logado');
assert.strictEqual(L.acao(ana, 'pedirTime', ['Ana', s2, { insta: '@x' }]).ok, false, 'um pedido por vez');
assert.strictEqual(L.acao(ana, 'responderPedidoTime', [ped.id, true]).ok, false, 'só quem organiza aprova');
// outra pessoa não vê o pedido da Ana
const bia = L.quem(L.contas.entrarPeloSite('uid-bia', 'Bia').codigo);
assert.strictEqual(L.ligaPara(bia).pedidosTime.length, 0);
assert.strictEqual(L.ligaPara(ana).pedidosTime.length, 1);
assert.strictEqual(L.ligaPara(ev).pedidosTime.length, 1);
r = L.acao(bia, 'pedirTime', ['Bia', s1, { insta: '@bia' }]); assert.ok(r.ok, JSON.stringify(r));
r = L.acao(ev, 'responderPedidoTime', [ped.id, true]); assert.ok(r.ok, JSON.stringify(r));
const t1 = L.liga().clubes[s1];
assert.strictEqual(t1.dono, 'Ana'); assert.strictEqual(t1.nome, 'Falcões'); assert.strictEqual(t1.insta, 'falcoes');
assert.strictEqual(L.liga().pedidosTime.filter(x => x.dono === 'Bia')[0].status, 'recusado', 'o pedido da mesma vaga cai');
assert.ok(L.acao(ana, 'treinar', [s1, Object.keys(G.FOCOS || { fisico: 1 })[0]]).status !== 403, 'agora a Ana mexe no time dela');
assert.strictEqual(L.acao(ana, 'pedirTime', ['Ana', s2, { insta: '@y' }]).ok, false, 'quem já tem time não pede outro');

// 4) jogador criado pra seguidor + link: o seguidor entra e o jogador vira dele
assert.strictEqual(L.criarConvidado(ana, { nome: 'Zé', pos: 'ATA', insta: '@ze', consentimento: true }).ok, false, 'só quem organiza');
assert.strictEqual(L.criarConvidado(ev, { nome: 'Zé', pos: 'ATA', insta: '@ze' }).ok, false, 'precisa da autorização');
let cv = L.criarConvidado(ev, { nome: 'Zé Goleador', pos: 'ATA', insta: '@ze.gol', numero: 9, consentimento: true });
assert.ok(cv.ok, JSON.stringify(cv)); assert.ok(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(cv.codigo));
assert.ok(G.meuJogador(L.liga(), '@ze.gol (convite)'));
assert.strictEqual(L.convitesAbertos().length, 1);
assert.ok(!fs.readFileSync(path.join(pasta, 'convites.json'), 'utf8').includes(cv.codigo.replace(/-/g, '')));
const cv2 = L.refazerConvite(ev, cv.id); assert.ok(cv2.ok);
assert.strictEqual(L.usarConvite(bia, cv.codigo).ok, false, 'o link antigo para de valer');
const ze = L.quem(L.contas.entrarPeloSite('uid-ze', 'José').codigo);
r = L.usarConvite(ze, cv2.codigo); assert.ok(r.ok, JSON.stringify(r));
assert.strictEqual(G.meuJogador(L.liga(), 'José').j.nome, 'Zé Goleador');
assert.strictEqual(G.meuJogador(L.liga(), '@ze.gol (convite)'), null);
assert.strictEqual(L.usarConvite(bia, cv2.codigo).ok, false, 'convite usado não vale de novo');
assert.strictEqual(L.convitesAbertos().length, 0);
// quem já tem jogador não assume outro
const cv3 = L.criarConvidado(ev, { nome: 'Outro', pos: 'ZAG', insta: '@outro', consentimento: true });
assert.strictEqual(L.usarConvite(ze, cv3.codigo).ok, false);

// 5) link de convite do time: o dono faz, quem abre cria o jogador e já entra no time
assert.strictEqual(L.criarConviteTime(bia, s1).ok, false, 'só o dono');
let ct = L.criarConviteTime(ana, s1); assert.ok(ct.ok, JSON.stringify(ct));
assert.deepStrictEqual(L.convitesTimeDe(ana).map(x => x.sigla), [s1]);
assert.strictEqual(L.convitesTimeDe(bia).length, 0);
assert.ok(L.verConviteTime(ct.codigo).ok);
const caio = L.quem(L.contas.entrarPeloSite('uid-caio', 'Caio').codigo);
r = L.entrarPeloConviteTime(caio, ct.codigo, { nome: 'Caio Veloz', pos: 'LAT', numero: 2, consentimento: true });
assert.ok(r.ok, JSON.stringify(r));
let m = G.meuJogador(L.liga(), 'Caio');
assert.ok(m && m.c && m.c.sigla === s1, 'entrou direto no time: ' + JSON.stringify(r));
// sem autorização não cria
const dani = L.quem(L.contas.entrarPeloSite('uid-dani', 'Dani').codigo);
assert.strictEqual(L.entrarPeloConviteTime(dani, ct.codigo, { nome: 'Dani', pos: 'MEI' }).ok, false);
assert.strictEqual(G.meuJogador(L.liga(), 'Dani'), null);
// quem já tem jogador livre entra com o mesmo link
assert.ok(L.acao(dani, 'criarMeuJogador', [{ nome: 'Dani Dez', pos: 'MEI', consentimento: true }]).ok);
r = L.entrarPeloConviteTime(dani, ct.codigo, {}); assert.ok(r.ok && r.entrou, JSON.stringify(r));
// fazer outro link desliga o anterior
const ct2 = L.criarConviteTime(ana, s1);
assert.strictEqual(L.verConviteTime(ct.codigo).ok, false); assert.ok(L.verConviteTime(ct2.codigo).ok);
assert.ok(L.desligarConviteTime(ana, s1).ok); assert.strictEqual(L.verConviteTime(ct2.codigo).ok, false);
// o administrador também faz link de qualquer time
assert.ok(L.criarConviteTime(ev, s2).ok);

// 4) link pra dono de time: amigo pega um time sem dono; reservado não aparece; com tudo cheio, cria time novo (acesso)
{
  const Lx = L, LG = () => Lx.liga();
  LG().reservas = { [LG().ordem[7]]: true }; // um time reservado pra um sócio
  const ruim = Lx.criarConviteDono(ana, 1); assert.strictEqual(ruim.ok, false); // só quem organiza
  const um = Lx.criarConviteDono(ev, 1); assert.ok(um.ok && um.codigo);
  const ver = Lx.verConviteDono(um.codigo); assert.ok(ver.ok);
  assert.ok(!ver.vagas.some(v => v.sigla === LG().ordem[7]), 'reservado não é vaga');
  assert.ok(!ver.podeCriar);
  const bia = Lx.quem(Lx.contas.entrarPeloSite('uid-bia', 'Bia').codigo);
  assert.strictEqual(Lx.usarConviteDono(bia, um.codigo, { novo: { nome: 'Falcões', sigla: 'FAL' } }).ok, false, 'com vaga, não cria time novo');
  const alvo = ver.vagas[0].sigla;
  const r1 = Lx.usarConviteDono(bia, um.codigo, { sigla: alvo });
  assert.ok(r1.ok, JSON.stringify(r1)); assert.strictEqual(LG().clubes[alvo].dono, 'Bia');
  assert.strictEqual(Lx.verConviteDono(um.codigo).ok, false, 'link de uma pessoa só vale uma vez');
  assert.strictEqual(Lx.usarConviteDono(ev, Lx.criarConviteDono(ev, 0).codigo, { sigla: LG().ordem[1] }).ok, false, 'quem organiza não usa');
  // enche a liga: todo time livre ganha dono
  const grupo = Lx.criarConviteDono(ev, 0);
  Lx.verConviteDono(grupo.codigo).vagas.forEach((v, i) => { const q = Lx.quem(Lx.contas.entrarPeloSite('uid-amigo' + i, 'Amigo ' + i).codigo); assert.ok(Lx.usarConviteDono(q, grupo.codigo, { sigla: v.sigla }).ok); });
  const v2 = Lx.verConviteDono(grupo.codigo); assert.ok(v2.ok && v2.podeCriar && !v2.vagas.length);
  const caio = Lx.quem(Lx.contas.entrarPeloSite('uid-caio', 'Caio').codigo);
  assert.strictEqual(Lx.usarConviteDono(caio, grupo.codigo, { novo: { nome: 'Falcões', sigla: LG().ordem[0] } }).ok, false, 'sigla repetida');
  const nv = Lx.usarConviteDono(caio, grupo.codigo, { novo: { nome: 'Falcões do Norte', sigla: 'fal', cor1: '#112233', cor2: '#ffffff' } });
  assert.ok(nv.ok && nv.novo, JSON.stringify(nv));
  const fal = LG().clubes.FAL; assert.ok(fal && fal.acesso && fal.dono === 'Caio' && fal.elenco.length >= 11);
  assert.ok(!G.tabela(LG()).some(t => t.sigla === 'FAL'), 'time de acesso fica fora da tabela da liga em andamento');
  assert.strictEqual(Lx.usarConviteDono(caio, grupo.codigo, { novo: { nome: 'Outro', sigla: 'OUT' } }).ok, false, 'um time por pessoa');
  assert.ok(Lx.convitesDono(ev).length >= 2 && Lx.convitesDono(ana).length === 0);
  // devolve tudo pros testes de baixo
  Lx.verConviteDono; { const g = LG(); g.ordem = g.ordem.filter(s => s !== 'FAL'); } delete LG().clubes.FAL;
  LG().ordem.forEach(s => { const c = LG().clubes[s]; if (c.dono && /^(Bia|Amigo \d)$/.test(c.dono)) { c.dono = null; delete c.gestor; } });
  delete LG().reservas;
}
// 5) reservas do donos-site.json: o time de quem organiza fica com ele, o do sócio espera e não é vaga; o sócio entra e ganha o time
{
  fs.writeFileSync(path.join(pasta, 'donos-site.json'), JSON.stringify({ organizador: ['uid-everton'], donos: { 'uid-everton': { time: 'GAR' }, 'uid-socio': { time: 'MAR' } } }));
  L.aplicarReservas();
  const g = L.liga();
  assert.strictEqual(g.clubes.GAR.dono, 'Everton'); assert.ok(g.reservas.MAR);
  assert.ok(G.timesVagos(g).indexOf('GAR') < 0 && G.timesVagos(g).indexOf('MAR') < 0);
  assert.strictEqual(G.pedirTime(g, 'Zé', 'MAR', { insta: '@ze' }).ok, false, 'reservado não dá pra pedir');
  const so = L.contas.entrarPeloSite('uid-socio', 'Sócio');
  L.depoisDoLoginSite('uid-socio', so.pessoa);
  assert.strictEqual(L.liga().clubes.MAR.dono, 'Sócio'); assert.ok(!L.liga().reservas.MAR);
  fs.unlinkSync(path.join(pasta, 'donos-site.json'));
  L.liga().clubes.MAR.dono = null; delete L.liga().clubes.MAR.gestor; L.contas.tirar('Sócio');
}
// 6) times que estavam com quem organiza ficam livres (uma vez só, menos o dele) e a sigla pode ser trocada (TRB vira DET)
{
  const p6 = fs.mkdtempSync(path.join(os.tmpdir(), 'liga-sigla-')), c6 = path.join(p6, 'contas.json');
  const cE = Contas(c6).criar('Everton', true);
  const L6 = LigaServidor({ G, arqLiga: path.join(p6, 'liga.json'), arqContas: c6 });
  const e6 = L6.quem(cE), [m1, m2, m3] = L6.liga().ordem;
  fs.writeFileSync(path.join(p6, 'donos-site.json'), JSON.stringify({ organizador: ['uid-ev'], donos: { 'uid-ev': { time: m1 }, 'uid-so': { time: m2 } } }));
  assert.ok(L6.liga().ordem.every(s => L6.liga().clubes[s].dono === 'Everton'));
  L6.aplicarReservas();
  let g = L6.liga();
  assert.strictEqual(g.clubes[m1].dono, 'Everton'); assert.strictEqual(g.clubes[m2].dono, null); assert.ok(g.reservas[m2]);
  assert.ok(g.ordem.filter(s => s !== m1).every(s => !g.clubes[s].dono), 'os outros ficam livres');
  assert.ok(G.timesVagos(g).indexOf(m3) >= 0 && G.timesVagos(g).indexOf(m1) < 0 && G.timesVagos(g).indexOf(m2) < 0);
  g.clubes[m3].dono = 'Everton'; L6.aplicarReservas(); assert.strictEqual(L6.liga().clubes[m3].dono, 'Everton', 'só libera uma vez');
  L6.liga().clubes[m3].dono = null;
  // trocar a sigla
  const an = L6.contas.entrarPeloSite('uid-an', 'Ana'), an6 = L6.quem(an.codigo);
  assert.strictEqual(L6.acao(an6, 'trocarSigla', [m1, 'DET']).status, 403);
  const tl = L6.criarConviteTime(e6, m1); assert.ok(tl.ok);
  assert.strictEqual(L6.acao(e6, 'trocarSigla', [m1, 'D3T']).ok, false);
  assert.strictEqual(L6.acao(e6, 'trocarSigla', [m1, m3]).ok, false, 'sigla de outro time');
  const jogosAntes = L6.liga().jogos.filter(j => j.casa === m1 || j.fora === m1).length;
  const r6 = L6.acao(e6, 'trocarSigla', [m1, 'det']); assert.ok(r6.ok, JSON.stringify(r6));
  g = L6.liga();
  assert.ok(!g.clubes[m1] && g.clubes.DET && g.clubes.DET.sigla === 'DET' && g.clubes.DET.dono === 'Everton');
  assert.strictEqual(g.ordem.indexOf(m1), -1); assert.ok(g.ordem.indexOf('DET') >= 0);
  assert.strictEqual(g.jogos.filter(j => j.casa === 'DET' || j.fora === 'DET').length, jogosAntes);
  assert.strictEqual(g.siglasTrocadas[m1], 'DET');
  assert.ok(G.tabela(g).some(x => x.sigla === 'DET'));
  assert.ok(L6.verConviteTime(tl.codigo).ok, 'o link de convite do time continua valendo');
  // reabrindo, o donos-site.json com a sigla antiga ainda acha o time
  const L7 = LigaServidor({ G, arqLiga: path.join(p6, 'liga.json'), arqContas: c6 }); L7.aplicarReservas();
  assert.strictEqual(L7.liga().clubes.DET.dono, 'Everton'); assert.ok(L7.liga().reservas.DET && L7.liga().reservas[m2]);
}
// tudo continua depois de reabrir
const L2 = LigaServidor({ G, arqLiga: path.join(pasta, 'liga.json'), arqContas: arqC });
assert.strictEqual(L2.liga().clubes[s1].dono, 'Ana');
assert.deepStrictEqual(L2.quem(evSite.codigo), { pessoa: 'Everton', admin: true });
console.log('ok - login do site, pedido de time, jogador pra seguidor e link de convite do time');
