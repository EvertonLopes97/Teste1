/*
 * Liga HubLab RP — a liga guardada no servidor, com um código de acesso pra cada pessoa.
 *
 * Quem usa: servidor.js (rotas /liga) e contas.js (criar e tirar códigos).
 * O que guarda (na pasta de dados do servidor, nunca no repositório):
 *   liga.json   a liga inteira (times, jogadores, tabela, mercado)
 *   contas.json quem é quem: nome da pessoa, se é administrador e o código embaralhado (hash); o código em si não fica salvo
 *
 * Regras de quem mexe no quê (o servidor confere, não só o painel):
 *   - ações de time (escalar, treinar, mercado, estádio...) só o dono daquele time, ou o administrador
 *   - ações do próprio jogador (criar, editar, treinar, pedir pra entrar, responder proposta) valem sempre pra pessoa do código
 *   - passar o time: o dono atual ou o administrador
 *   - simular jogo: só o administrador, e só depois que o jogo acabou no horário (o relógio do servidor fecha sozinho se LIGA_AUTO estiver ligado)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const NUVEM = require('./nuvem.js');
const crypto = require('crypto');

// ---------- códigos de acesso ----------
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I pra não confundir
function novoCodigo() {
  const b = crypto.randomBytes(16);
  let s = '';
  for (let i = 0; i < 16; i++) s += ALFABETO[b[i] % ALFABETO.length];
  return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16);
}
function limparCodigo(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function hashCodigo(c) { return crypto.createHash('sha256').update('liga-hublab-rp:' + limparCodigo(c)).digest('hex'); }
function nomePessoa(x) { return String(x || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); }

function lerJson(arq, padrao) { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return padrao; } }
function gravarJson(arq, obj) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const tmp = arq + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj));
  fs.renameSync(tmp, arq);
  NUVEM.espelhar(arq, obj); // cópia no Supabase
}

function Contas(arq) {
  function todas() { const l = lerJson(arq, []); return Array.isArray(l) ? l : []; }
  // uma conta da liga pode ter mais de um login do site (ex.: Google e Discord da mesma pessoa)
  function uidsDe(c) { return [c.siteUid].concat(Array.isArray(c.sitesExtras) ? c.sitesExtras : []).filter(Boolean).map(String); }
  function temUid(c, uid) { return uidsDe(c).indexOf(uid) >= 0; }
  function tirarUid(c, uid) {
    const resto = uidsDe(c).filter(x => x !== uid);
    if (resto.length) c.siteUid = resto[0]; else delete c.siteUid;
    if (resto.length > 1) c.sitesExtras = resto.slice(1); else delete c.sitesExtras;
  }
  return {
    todas: () => todas().map(c => ({ pessoa: c.pessoa, admin: !!c.admin, criada: c.criada, site: !!c.siteUid, codigo: !!c.hash })),
    todasCompletas: () => todas().map(c => ({ pessoa: c.pessoa, admin: !!c.admin, siteUid: c.siteUid || '', siteUids: uidsDe(c) })),
    criar(pessoa, admin) {
      pessoa = nomePessoa(pessoa);
      if (pessoa.length < 2) throw new Error('Nome curto demais.');
      const l = todas();
      if (l.some(c => c.pessoa.toLowerCase() === pessoa.toLowerCase())) throw new Error(pessoa + ' já tem conta. Pra trocar, tire a antiga antes.');
      if (/\(convite\)/i.test(pessoa)) throw new Error('Esse nome é reservado.');
      const codigo = novoCodigo();
      l.push({ pessoa, admin: !!admin, hash: hashCodigo(codigo), criada: new Date().toISOString() });
      gravarJson(arq, l);
      return codigo; // só aparece agora; depois não tem como ver de novo
    },
    tirar(pessoa) {
      const l = todas(), n = l.length, f = l.filter(c => c.pessoa.toLowerCase() !== nomePessoa(pessoa).toLowerCase());
      if (f.length === n) return false;
      gravarJson(arq, f); return true;
    },
    quem(codigo) {
      if (limparCodigo(codigo).length < 16) return null;
      const h = Buffer.from(hashCodigo(codigo), 'hex');
      const bate = x => { const outro = Buffer.from(String(x || ''), 'hex'); return outro.length === h.length && crypto.timingSafeEqual(outro, h); };
      for (const c of todas()) {
        // o código que você criou (contas.js) ou um dos códigos de sessão de quem entrou com o login do site
        if (bate(c.hash) || (Array.isArray(c.sessoes) && c.sessoes.some(bate))) return { pessoa: c.pessoa, admin: !!c.admin };
      }
      return null;
    },
    // entrou com o login do site (Google ou Discord): acha a conta por esse login ou cria uma nova, sem código
    // e devolve um código de sessão novo (só aparece agora; fica guardado embaralhado, os 10 últimos valem)
    entrarPeloSite(uid, nome) {
      uid = String(uid || '').slice(0, 80);
      if (!uid) throw new Error('Login do site inválido.');
      const l = todas();
      let c = l.filter(x => temUid(x, uid))[0], nova = false;
      if (!c) {
        nova = true;
        const base = nomePessoa(nome).replace(/[()]/g, '').trim() || 'Jogador';
        let pessoa = base.length >= 2 ? base : 'Jogador ' + base, n = 2;
        const usado = x => l.some(o => o.pessoa.toLowerCase() === x.toLowerCase());
        while (usado(pessoa)) pessoa = base.slice(0, 36) + ' ' + (n++);
        c = { pessoa, admin: false, siteUid: uid, criada: new Date().toISOString() };
        l.push(c);
      }
      const codigo = novoCodigo();
      c.sessoes = (Array.isArray(c.sessoes) ? c.sessoes : []).concat(hashCodigo(codigo)).slice(-10);
      c.ultimoLogin = new Date().toISOString();
      gravarJson(arq, l);
      return { codigo, pessoa: c.pessoa, admin: !!c.admin, nova };
    },
    // quem já tem conta (ex.: o administrador com o código) liga o login do site nela; depois entra só com o login
    // podeJuntar(pessoa): diz se a outra conta com esse login está vazia (sem time, jogador nem pedido); aí ela some
    // e o login passa pra esta conta (ex.: o organizador entrou com o Google antes de ligar o login na conta dele)
    vincularSite(pessoa, uid, podeJuntar, forcar) {
      uid = String(uid || '').slice(0, 80);
      if (!uid) throw new Error('Login do site inválido.');
      let l = todas();
      const c = l.filter(x => x.pessoa === pessoa)[0];
      if (!c) throw new Error('Conta não encontrada.');
      const outra = l.filter(x => temUid(x, uid) && x !== c)[0];
      let juntou = '';
      if (outra) {
        const vazia = !outra.admin && typeof podeJuntar === 'function' && podeJuntar(outra.pessoa);
        if (!vazia && !(forcar && !outra.admin)) throw new Error('Esse login do site já tem conta na liga, como ' + outra.pessoa + '. Peça pra quem organiza tirar ela antes.');
        c.sessoes = (Array.isArray(c.sessoes) ? c.sessoes : []).concat(Array.isArray(outra.sessoes) ? outra.sessoes : []).slice(-10);
        if (vazia) { l = l.filter(x => x !== outra); juntou = outra.pessoa; }
        else { tirarUid(outra, uid); delete outra.sessoes; juntou = outra.pessoa + ' (ficou sem o login)'; }
      }
      // o login novo entra junto com os que a conta já tinha (não troca um pelo outro)
      if (!temUid(c, uid)) {
        if (!c.siteUid) c.siteUid = uid;
        else c.sitesExtras = (Array.isArray(c.sitesExtras) ? c.sitesExtras : []).concat(uid).slice(-5);
      }
      gravarJson(arq, l);
      return { ok: true, juntou };
    },
    temSite: (pessoa) => todas().some(x => x.pessoa === pessoa && uidsDe(x).length > 0),
    quantosSite: (pessoa) => { const c = todas().filter(x => x.pessoa === pessoa)[0]; return c ? uidsDe(c).length : 0; }
  };
}

// ---------- quem pode chamar cada ação ----------
// TIME: o 1º argumento é a sigla do time que age; PESSOA: o 1º argumento é a pessoa (o servidor põe a do código)
const TIME = ['trocarSigla', 'escalar', 'mudarTatica', 'treinar', 'passarFicha', 'definirFuncao', 'peneira', 'promoverBase', 'dispensarBase',
  'darVitamina', 'darFolga', 'melhorarCentro', 'comprarLivre', 'venderParaLiga', 'anunciar', 'comprarAnunciado', 'fazerProposta', 'melhorarProposta',
  'cancelarProposta', 'responderProposta', 'renovarContrato', 'responderEntrada', 'melhorarEstadio', 'personalizarEstadio',
  'editarClube', 'editarIdentidade', 'editarTreinador', 'mudarNumero', 'cancelarNumero', 'rescindir',
  'editarAgenda', 'abrirColetiva', 'responderColetiva', 'publicarColetiva', 'proporAmistoso', 'comandoAoVivo'];
const PESSOA = ['editarJogador', 'responderComoJogador', 'pedirEntrada', 'treinarMeuJogador', 'responderNumero', 'pedirTime'];
const ESPECIAIS = ['criarTorneio', 'cancelarTorneio', 'refazerCalendario', 'criarMeuJogador', 'substituirTime', 'passarTime', 'simularJogo', 'configurarLiga', 'responderAmistoso', 'responderPedidoTime'];
const ACOES = TIME.concat(PESSOA, ESPECIAIS);

function LigaServidor(op) {
  const G = op.G, arqLiga = op.arqLiga, contas = Contas(op.arqContas), log = op.log || (() => {});
  const arqConvites = op.arqConvites || path.join(path.dirname(arqLiga), 'convites.json');
  let liga = lerJson(arqLiga, null);
  if (!liga || !liga.clubes || !liga.ordem) {
    liga = G.criarLiga({});
    // a 1ª liga começa com os 8 times no nome do administrador; ele passa cada um pros amigos
    const adm = contas.todas().filter(c => c.admin)[0];
    if (adm) liga.ordem.forEach(s => { liga.clubes[s].dono = adm.pessoa; });
    liga.versaoServidor = 1;
    gravarJson(arqLiga, liga);
    log('Liga nova criada' + (adm ? ', times no nome de ' + adm.pessoa : ', sem administrador ainda'));
  }
  function salvar() { liga.versaoServidor = (liga.versaoServidor || 0) + 1; gravarJson(arqLiga, liga); }
  // quem organiza (o administrador) é o dono dos times vagos: é deles que as pessoas pedem um time
  if (!liga.organizador) {
    const adm = contas.todas().filter(c => c.admin)[0];
    if (adm) { liga.organizador = adm.pessoa; salvar(); }
  }

  function permitido(quem, fn, args) {
    if (ACOES.indexOf(fn) < 0 || typeof G[fn] !== 'function') return 'Essa ação não existe.';
    if (TIME.indexOf(fn) >= 0) {
      const c = liga.clubes[String(args[0] || '')];
      if (!c) return 'Time não encontrado.';
      if (!quem.admin && c.dono !== quem.pessoa) return 'Esse time é de ' + (c.dono || 'ninguém') + '. Só o dono mexe nele.';
      if (fn === 'abrirColetiva') args.length = 1; // a hora da coletiva é sempre a do servidor
      if (fn === 'proporAmistoso') args.length = 3; // (time, adversário, horário)
      if (fn === 'comandoAoVivo') args.length = 4; // (time, jogo, comando, tick): o relógio é sempre o do servidor
      return null;
    }
    if (PESSOA.indexOf(fn) >= 0) { args[0] = quem.pessoa; return null; }
    if (fn === 'criarMeuJogador') { const p = Object.assign({}, args[0] || {}); p.dono = quem.pessoa; args[0] = p; return null; }
    if (fn === 'substituirTime') { // quem não organiza pede o time (pedirTime) e espera a aprovação
      if (!quem.admin) return 'Pra pegar um time, faça o pedido: quem organiza a liga analisa e aprova.';
      const p = Object.assign({}, args[1] || {}); p.dono = p.dono || quem.pessoa; p.gestor = p.gestor || p.dono; args[1] = p; return null;
    }
    if (fn === 'responderPedidoTime') { args[1] = args[1] === true; args.length = 2; return quem.admin ? null : 'Só quem organiza a liga aprova time.'; }
    if (fn === 'passarTime') {
      const c = liga.clubes[String(args[0] || '')];
      if (!c) return 'Time não encontrado.';
      if (!quem.admin && c.dono !== quem.pessoa) return 'Só o dono do time (ou quem organiza a liga) passa o time.';
      return null;
    }
    if (fn === 'simularJogo') { args.length = Math.min(args.length, 1); return quem.admin ? null : 'Só quem organiza a liga simula jogo.'; } // o relógio é sempre o do servidor
    if (fn === 'configurarLiga') return quem.admin ? null : 'Só quem organiza a liga mexe nos ajustes dela.';
    if (fn === 'criarTorneio' || fn === 'cancelarTorneio' || fn === 'refazerCalendario') return quem.admin ? null : 'Só quem organiza a liga mexe nos campeonatos.';
    if (fn === 'responderAmistoso') { // (id, sigla do convidado, aceita): só o dono do time convidado (ou quem organiza) responde
      const c = liga.clubes[String(args[1] || '')];
      if (!c) return 'Time não encontrado.';
      args[2] = args[2] === true; args.length = 3;
      return quem.admin || c.dono === quem.pessoa ? null : 'Só o dono de ' + c.nome + ' responde esse amistoso.';
    }
    return 'Essa ação não existe.';
  }

  // ---------- convites: jogador que quem organiza cria pra um seguidor, que depois entra com o link e assume ----------
  function convites() { const l = lerJson(arqConvites, []); return Array.isArray(l) ? l : []; }
  function idNovo() { return crypto.randomBytes(5).toString('hex'); }
  function criarConvidado(quem, p) {
    if (!quem || !quem.admin) return { ok: false, erro: 'Só quem organiza a liga cria jogador pra outra pessoa.', status: 403 };
    p = Object.assign({}, p || {});
    const insta = G.handleInsta(p.insta);
    if (!insta) return { ok: false, erro: 'Põe o @ do Instagram do seguidor: é por ele que você manda o link.' };
    if (p.consentimento !== true) return { ok: false, erro: 'Marque que ele topou entrar na liga com esse nome.' };
    const lista = convites();
    let dono = '@' + insta + ' (convite)';
    if (G.meuJogador(liga, dono)) return { ok: false, erro: 'Já tem um jogador esperando o @' + insta + '.' };
    p.dono = dono; delete p.clube; delete p.noLugarDe;
    const copia = JSON.stringify(liga); let r;
    try { r = G.criarMeuJogador(liga, p); } catch (e) { liga = JSON.parse(copia); return { ok: false, erro: 'Não deu certo (erro no servidor).' }; }
    if (!r || r.ok === false) { liga = JSON.parse(copia); return { ok: false, erro: (r && r.erro) || 'Não deu certo.' }; }
    const codigo = novoCodigo(), id = idNovo();
    lista.push({ id, dono, insta, nome: r.jogador.nome, hash: hashCodigo(codigo), criado: new Date().toISOString(), por: quem.pessoa, usado: null });
    gravarJson(arqConvites, lista); salvar();
    log('Liga:', quem.pessoa, 'criou jogador pra @' + insta);
    return { ok: true, codigo, id, jogador: { nome: r.jogador.nome }, insta };
  }
  function refazerConvite(quem, id) { // perdeu o link: faz outro (o antigo para de valer)
    if (!quem || !quem.admin) return { ok: false, erro: 'Só quem organiza a liga.', status: 403 };
    const lista = convites(), c = lista.filter(x => x.tipo !== 'time' && x.id === String(id || ''))[0];
    if (!c || c.usado) return { ok: false, erro: 'Esse convite não existe ou já foi usado.' };
    if (!G.meuJogador(liga, c.dono)) return { ok: false, erro: 'O jogador desse convite não está mais na liga.' };
    const codigo = novoCodigo(); c.hash = hashCodigo(codigo); gravarJson(arqConvites, lista);
    return { ok: true, codigo, id: c.id, jogador: { nome: c.nome }, insta: c.insta };
  }
  function usarConvite(quem, codigo) {
    if (!quem) return { ok: false, erro: 'Entre na liga antes de usar o convite.', status: 401 };
    if (limparCodigo(codigo).length < 16) return { ok: false, erro: 'Esse convite não vale.' };
    const h = hashCodigo(codigo), lista = convites();
    const c = lista.filter(x => x.tipo !== 'time' && !x.usado && x.hash.length === h.length && crypto.timingSafeEqual(Buffer.from(x.hash, 'hex'), Buffer.from(h, 'hex')))[0];
    if (!c) return { ok: false, erro: 'Esse convite não vale ou já foi usado. Peça outro link pra quem organiza.' };
    const copia = JSON.stringify(liga); let r;
    try { r = G.assumirJogador(liga, c.dono, quem.pessoa); } catch (e) { liga = JSON.parse(copia); return { ok: false, erro: 'Não deu certo (erro no servidor).' }; }
    if (!r || r.ok === false) { liga = JSON.parse(copia); return { ok: false, erro: (r && r.erro) || 'Não deu certo.' }; }
    c.usado = { pessoa: quem.pessoa, quando: new Date().toISOString() };
    gravarJson(arqConvites, lista); salvar();
    log('Liga:', quem.pessoa, 'assumiu o jogador do convite de @' + c.insta);
    return { ok: true, jogador: { nome: r.jogador.nome } };
  }
  // ---------- link de convite do time: quem abre cria o jogador e já entra naquele time ----------
  // Um link ativo por time (fazer outro desliga o anterior). Vale pra quantas pessoas o dono quiser, até ele trocar.
  function podeNoTime(quem, sigla) { const c = liga.clubes[String(sigla || '')]; return !!c && !!quem && (quem.admin || c.dono === quem.pessoa); }
  function criarConviteTime(quem, sigla) {
    sigla = String(sigla || '');
    if (!liga.clubes[sigla]) return { ok: false, erro: 'Time não encontrado.' };
    if (!podeNoTime(quem, sigla)) return { ok: false, erro: 'Só o dono do time (ou quem organiza a liga) faz o link de convite.', status: 403 };
    const lista = convites().filter(x => !(x.tipo === 'time' && x.sigla === sigla)), codigo = novoCodigo();
    lista.push({ tipo: 'time', id: idNovo(), sigla, hash: hashCodigo(codigo), criado: new Date().toISOString(), por: quem.pessoa, usos: 0 });
    gravarJson(arqConvites, lista);
    log('Liga:', quem.pessoa, 'fez link de convite do', sigla);
    return { ok: true, codigo, sigla, nome: liga.clubes[sigla].nome };
  }
  function desligarConviteTime(quem, sigla) {
    if (!podeNoTime(quem, sigla)) return { ok: false, erro: 'Só o dono do time (ou quem organiza a liga).', status: 403 };
    gravarJson(arqConvites, convites().filter(x => !(x.tipo === 'time' && x.sigla === String(sigla))));
    return { ok: true };
  }
  function achaConviteTime(codigo) {
    if (limparCodigo(codigo).length < 16) return null;
    const h = Buffer.from(hashCodigo(codigo), 'hex'), lista = convites();
    const c = lista.filter(x => x.tipo === 'time' && Buffer.from(String(x.hash), 'hex').length === h.length && crypto.timingSafeEqual(Buffer.from(String(x.hash), 'hex'), h))[0];
    return c && liga.clubes[c.sigla] ? { c, lista } : null;
  }
  function verConviteTime(codigo) {
    const a = achaConviteTime(codigo);
    if (!a) return { ok: false, erro: 'Esse link de convite não vale mais. Peça outro pro dono do time.' };
    const t = liga.clubes[a.c.sigla];
    return { ok: true, sigla: t.sigla, nome: t.nome, cheio: t.elenco.length >= G.LIMITE_ELENCO };
  }
  function entrarPeloConviteTime(quem, codigo, p) {
    if (!quem) return { ok: false, erro: 'Entre na liga antes.', status: 401 };
    const a = achaConviteTime(codigo);
    if (!a) return { ok: false, erro: 'Esse link de convite não vale mais. Peça outro pro dono do time.' };
    const sigla = a.c.sigla, copia = JSON.stringify(liga);
    let r = {};
    try {
      let m = G.meuJogador(liga, quem.pessoa);
      if (!m) {
        const dados = Object.assign({}, p || {}, { dono: quem.pessoa }); delete dados.clube;
        const noLugarDe = dados.noLugarDe; delete dados.noLugarDe;
        r = G.criarMeuJogador(liga, dados);
        if (!r || r.ok === false) { liga = JSON.parse(copia); return { ok: false, erro: (r && r.erro) || 'Não deu certo.' }; }
        m = G.meuJogador(liga, quem.pessoa); m.noLugarDe = noLugarDe;
      } else if (m.c) { liga = JSON.parse(copia); return { ok: false, erro: m.j.nome + ' já joga no ' + m.c.nome + '. Pra trocar, ele sai de lá antes.' }; }
      // o convite é do próprio dono: o pedido de entrada já sai aprovado
      const e = G.pedirEntrada(liga, quem.pessoa, sigla, m.noLugarDe || '');
      let entrou = !!(e && e.entrou), aviso = '';
      if (e && e.esperando && e.pedido) {
        const resp = G.responderEntrada(liga, sigla, e.pedido.id, true, m.noLugarDe || '');
        if (resp && resp.ok !== false) entrou = true; else aviso = (resp && resp.erro) || '';
      } else if (e && e.ok === false) aviso = e.erro;
      a.c.usos = (a.c.usos | 0) + 1; gravarJson(arqConvites, a.lista); salvar();
      log('Liga:', quem.pessoa, 'entrou pelo convite do', sigla, entrou ? '(no time)' : '(pedido esperando)');
      return { ok: true, entrou, aviso, clube: sigla, nome: liga.clubes[sigla].nome, jogador: { nome: m.j.nome } };
    } catch (e) { liga = JSON.parse(copia); log('Convite do time quebrou:', e.message); return { ok: false, erro: 'Não deu certo (erro no servidor).' }; }
  }
  // ---------- link pra dono de time: quem abre escolhe um time sem dono, ou cria um novo quando os da liga já têm dono ----------
  // Só quem organiza faz. max = quantas pessoas podem usar (1 = um amigo; 0 = sem limite, pra mandar num grupo).
  function criarConviteDono(quem, max) {
    if (!quem || !quem.admin) return { ok: false, erro: 'Só quem organiza a liga faz esse link.', status: 403 };
    max = Math.max(0, Math.min(50, Number(max) | 0));
    const lista = convites(), codigo = novoCodigo(), id = idNovo();
    lista.push({ tipo: 'dono', id, hash: hashCodigo(codigo), criado: new Date().toISOString(), por: quem.pessoa, usos: 0, max, quem: [] });
    gravarJson(arqConvites, lista);
    log('Liga:', quem.pessoa, 'fez link pra dono de time', max ? '(' + max + ' pessoa' + (max > 1 ? 's' : '') + ')' : '(sem limite)');
    return { ok: true, codigo, id, max };
  }
  function desligarConviteDono(quem, id) {
    if (!quem || !quem.admin) return { ok: false, erro: 'Só quem organiza a liga.', status: 403 };
    gravarJson(arqConvites, convites().filter(x => !(x.tipo === 'dono' && x.id === String(id || ''))));
    return { ok: true };
  }
  function achaConviteDono(codigo) {
    if (limparCodigo(codigo).length < 16) return null;
    const h = Buffer.from(hashCodigo(codigo), 'hex'), lista = convites();
    const c = lista.filter(x => x.tipo === 'dono' && Buffer.from(String(x.hash), 'hex').length === h.length && crypto.timingSafeEqual(Buffer.from(String(x.hash), 'hex'), h))[0];
    if (!c || (c.max && (c.usos | 0) >= c.max)) return null;
    return { c, lista };
  }
  function vagasDono() { return G.timesVagos(liga).map(s => ({ sigla: s, nome: liga.clubes[s].nome, cidade: liga.clubes[s].cidade || '', cores: liga.clubes[s].cores })); }
  function verConviteDono(codigo) {
    if (!achaConviteDono(codigo)) return { ok: false, erro: 'Esse link pra dono de time não vale mais. Peça outro pra quem organiza.' };
    const vagas = vagasDono();
    return { ok: true, vagas, podeCriar: vagas.length === 0 };
  }
  function usarConviteDono(quem, codigo, p) {
    if (!quem) return { ok: false, erro: 'Entre na liga antes.', status: 401 };
    if (quem.admin) return { ok: false, erro: 'Você organiza a liga: esse link é pros seus amigos.' };
    const a = achaConviteDono(codigo);
    if (!a) return { ok: false, erro: 'Esse link pra dono de time não vale mais. Peça outro pra quem organiza.' };
    if (liga.ordem.some(s => liga.clubes[s].dono === quem.pessoa)) return { ok: false, erro: 'Você já é dono de um time.' };
    p = p || {};
    const copia = JSON.stringify(liga); let r;
    try {
      if (p.sigla) {
        const c = liga.clubes[String(p.sigla).toUpperCase()];
        if (!c || !G.vagaDeTime(liga, c)) return { ok: false, erro: 'Esse time não está mais livre. Escolha outro.' };
        c.dono = quem.pessoa; c.gestor = quem.pessoa;
        (liga.pedidosTime || []).forEach(x => { if (x.status === 'pendente' && (x.clube === c.sigla || x.dono === quem.pessoa)) x.status = 'recusado'; });
        G.noticia(liga, c.nome + ' agora é de ' + quem.pessoa + '.');
        r = { ok: true, clube: c.sigla, nome: c.nome, novo: false };
      } else {
        r = G.criarTimeNovo(liga, quem.pessoa, p.novo || {});
        if (r && r.ok) r.novo = true;
      }
    } catch (e) { liga = JSON.parse(copia); log('Link de dono quebrou:', e.message); return { ok: false, erro: 'Não deu certo (erro no servidor).' }; }
    if (!r || r.ok === false) { liga = JSON.parse(copia); return { ok: false, erro: (r && r.erro) || 'Não deu certo.' }; }
    a.c.usos = (a.c.usos | 0) + 1; a.c.quem = (a.c.quem || []).concat({ pessoa: quem.pessoa, clube: r.clube, quando: new Date().toISOString() }).slice(-50);
    gravarJson(arqConvites, a.lista); salvar();
    log('Liga:', quem.pessoa, r.novo ? 'criou o time ' + r.clube + ' (acesso)' : 'pegou o ' + r.clube, 'pelo link de dono');
    return r;
  }
  function convitesDono(quem) {
    if (!quem || !quem.admin) return [];
    return convites().filter(x => x.tipo === 'dono').map(x => ({ id: x.id, criado: x.criado, usos: x.usos | 0, max: x.max | 0, quem: (x.quem || []).map(q => q.pessoa + ' (' + q.clube + ')') }));
  }
  function convitesTimeDe(quem) {
    return convites().filter(x => x.tipo === 'time' && podeNoTime(quem, x.sigla)).map(x => ({ sigla: x.sigla, criado: x.criado, usos: x.usos | 0 }));
  }

  // ---------- imagens do time (escudo, patrocínio, uniforme, bandeira, camisa da torcida) ----------
  // o arquivo fica no disco do servidor; a liga guarda só o endereço curto. Devolve o endereço antigo pra apagar.
  const TIPOS_IMAGEM = ['escudo', 'patrocinio', 'uniforme', 'uniformeCostas', 'uniformeLado', 'uniformeCalcao', 'uniformeMeiao', 'uniformeChuteira', 'bandeira', 'torcida'];
  function definirImagem(quem, sigla, tipo, ref) {
    sigla = String(sigla || '').toUpperCase();
    if (!liga.clubes[sigla]) return { ok: false, erro: 'Time não encontrado.', status: 404 };
    if (!podeNoTime(quem, sigla)) return { ok: false, erro: 'Só o dono do time (ou quem organiza a liga) muda as imagens.', status: 403 };
    if (TIPOS_IMAGEM.indexOf(tipo) < 0) return { ok: false, erro: 'Tipo de imagem inválido.', status: 400 };
    if (ref && !/^imagem\/[\w-]+\.(png|jpg|webp)$/.test(ref)) return { ok: false, erro: 'Imagem inválida.', status: 400 };
    const c = liga.clubes[sigla]; c.identidade = c.identidade || {}; c.identidade.imagens = c.identidade.imagens || {};
    const antiga = c.identidade.imagens[tipo] || '';
    if (ref) c.identidade.imagens[tipo] = ref; else delete c.identidade.imagens[tipo];
    salvar();
    log('Liga:', quem.pessoa, ref ? 'subiu' : 'tirou', 'a imagem de', tipo, 'do', sigla);
    return { ok: true, antiga, ref: ref || '' };
  }
  // o que cada pessoa vê da liga: pedidos de time só os dela (quem organiza vê todos)
  function ligaPara(quem) {
    if (quem && quem.admin) { // quem organiza vê também quem entrou e ainda não pediu nada (só o nome e o dia)
      let semNada = [];
      try { semNada = contas.todas().filter(c => !c.admin && contaVazia(c.pessoa)).map(c => ({ pessoa: c.pessoa, desde: String(c.criada || '').slice(0, 10) })); } catch (e) { semNada = []; }
      return Object.assign({}, liga, { contasSemPedido: semNada });
    }
    return Object.assign({}, liga, { pedidosTime: (liga.pedidosTime || []).filter(x => quem && x.dono === quem.pessoa) });
  }

  // a conta não tem nada na liga (nem time, nem jogador, nem pedido)
  function contaVazia(pessoa) {
    const alvo = JSON.stringify(String(pessoa));
    return JSON.stringify(liga).indexOf(alvo) < 0;
  }

  // donos-site.json (na pasta do servidor; a pasta de dados pode ter outro que vale por cima):
  //   { "organizador": ["1"], "donos": { "11": { "time": "SIGLA" } } }
  // "organizador": ids de conta do site que entram direto como quem organiza (Google e Discord da mesma pessoa).
  // "donos": id da conta do site -> time que fica com essa pessoa assim que ela entra (se o time estiver vago).
  function donosSite() {
    const base = lerJson(path.join(__dirname, 'donos-site.json'), {}) || {};
    const extra = lerJson(path.join(path.dirname(arqLiga), 'donos-site.json'), {}) || {};
    const org = [].concat(base.organizador || [], extra.organizador || []).map(String);
    return { organizador: org, donos: Object.assign({}, base.donos || {}, extra.donos || {}) };
  }
  // chamado antes do login pelo site: se o id é de quem organiza, o login vai pra conta de quem organiza
  function antesDoLoginSite(uid) {
    uid = String(uid || '');
    const cfg = donosSite();
    if (cfg.organizador.indexOf(uid) < 0 || !liga.organizador) return;
    const jaTem = contas.todasCompletas().some(x => x.pessoa === liga.organizador && x.siteUids.indexOf(uid) >= 0);
    if (jaTem) return;
    try { const r = contas.vincularSite(liga.organizador, uid, contaVazia, true); log('Liga: login do site', uid, 'ligado em', liga.organizador + (r.juntou ? ' (antes era ' + r.juntou + ')' : '')); }
    catch (e) { log('Liga: não liguei o login do site em quem organiza:', e.message); }
  }
  // ao ligar o servidor: todo login do site que é de quem organiza vai pra conta de quem organiza,
  // junto com as sessões abertas (quem já estava logado numa conta comum vira organizador sem sair)
  function ajustarOrganizador() {
    if (!liga.organizador) return;
    donosSite().organizador.forEach(uid => antesDoLoginSite(uid));
  }
  // times reservados (donos-site.json): o de quem organiza fica com ele; o de sócio espera a pessoa entrar.
  // Reservado não aparece como vaga no link de dono nem no "Pedir um time".
  // a sigla do donos-site.json pode ter sido trocada no painel (ex.: TRB virou DET)
  function siglaAtual(s) {
    s = String(s || '').toUpperCase(); const t = liga.siglasTrocadas || {};
    for (let i = 0; i < 10 && t[s] && !liga.clubes[s]; i++) s = t[s];
    return s;
  }
  // uma vez só: os times que estavam no nome de quem organiza (menos o dele) ficam sem dono, livres pros amigos pegarem
  function liberarTimesDoOrganizador() {
    if (!liga.organizador || liga.liberouTimesOrg) return 0;
    const cfg = donosSite(), meus = {};
    Object.keys(cfg.donos).forEach(uid => { if (cfg.organizador.indexOf(uid) >= 0) meus[siglaAtual((cfg.donos[uid] || {}).time)] = true; });
    let n = 0;
    liga.ordem.forEach(s => {
      const c = liga.clubes[s]; if (meus[s] || c.dono !== liga.organizador) return;
      c.dono = null; if (c.gestor === liga.organizador) delete c.gestor; n++;
    });
    liga.liberouTimesOrg = true; salvar();
    log('Liga:', n, 'time(s) que estavam com quem organiza ficaram livres');
    return n;
  }
  function aplicarReservas() {
    liberarTimesDoOrganizador();
    const cfg = donosSite(), res = {};
    Object.keys(cfg.donos).forEach(uid => {
      const s = siglaAtual((cfg.donos[uid] || {}).time), c = liga.clubes[s];
      if (!c) return;
      if (cfg.organizador.indexOf(uid) >= 0 && liga.organizador) { if (!c.dono || c.dono === liga.organizador) { c.dono = liga.organizador; c.gestor = liga.organizador; res[s] = true; } return; }
      if (!c.dono || c.dono === liga.organizador) res[s] = true;
    });
    const antes = JSON.stringify(liga.reservas || {});
    liga.reservas = res;
    if (antes !== JSON.stringify(res)) salvar();
  }
  // chamado depois do login pelo site: quem tem time reservado já fica dono dele
  function depoisDoLoginSite(uid, pessoa) {
    const d = donosSite().donos[String(uid || '')], sd = d && siglaAtual(d.time);
    if (!sd || !liga.clubes[sd]) return;
    const c = liga.clubes[sd];
    if (c.dono === pessoa) return;
    if ((c.dono && c.dono !== liga.organizador) || liga.ordem.some(s => liga.clubes[s].dono === pessoa)) return;
    c.dono = pessoa; c.gestor = pessoa;
    if (liga.reservas) delete liga.reservas[sd];
    salvar();
    log('Liga:', c.nome, 'ficou com', pessoa, '(time reservado pro login do site', uid + ')');
  }

  return {
    contas,
    contaVazia, antesDoLoginSite, depoisDoLoginSite, ajustarOrganizador, aplicarReservas, liberarTimesDoOrganizador,
    criarConviteDono, desligarConviteDono, verConviteDono, usarConviteDono, convitesDono, definirImagem, TIPOS_IMAGEM,
    liga: () => liga,
    ligaPara,
    criarConvidado, refazerConvite, usarConvite,
    criarConviteTime, desligarConviteTime, verConviteTime, entrarPeloConviteTime, convitesTimeDe,
    convitesAbertos: () => convites().filter(x => x.tipo !== 'time' && !x.usado).map(x => ({ id: x.id, insta: x.insta, nome: x.nome, criado: x.criado })),
    versao: () => liga.versaoServidor || 0,
    quem: (codigo) => contas.quem(codigo),
    acao(quem, fn, args) {
      if (!quem) return { ok: false, erro: 'Código inválido.' };
      args = Array.isArray(args) ? args.slice(0, 6) : [];
      const nao = permitido(quem, fn, args);
      if (nao) return { ok: false, erro: nao, status: 403 };
      const copia = JSON.stringify(liga); // se a ação quebrar no meio, volta como estava
      let r;
      try { r = G[fn].apply(null, [liga].concat(args)); } catch (e) { liga = JSON.parse(copia); log('Ação', fn, 'quebrou:', e.message); return { ok: false, erro: 'Não deu certo (erro no servidor).' }; }
      if (!r || r.ok === false) { liga = JSON.parse(copia); return { ok: false, erro: (r && r.erro) || 'Não deu certo.' }; }
      salvar();
      if (fn === 'trocarSigla') { // links de convite do time guardam a sigla
        const l = convites(); let mudou = false;
        l.forEach(x => { if (x.sigla === r.de) { x.sigla = r.para; mudou = true; } });
        if (mudou) gravarJson(arqConvites, l);
      }
      log('Liga:', quem.pessoa, fn);
      return { ok: true, r: resumoResultado(r) };
    },
    // jogos (e amistosos marcados) que já terminaram no relógio e estão sem placar: o servidor fecha sozinho
    // (mesma semente do 3D, então o placar bate com o que passou ao vivo)
    // o jogo que está passando agora, igual pra todo mundo: os times congelados no apito e as mudanças dos treinadores
    jogoAoVivo(id, agora, quem) {
      const t = agora || Date.now(), jogo = G.acharJogo(liga, String(id || ''));
      if (!jogo) return null;
      if (G.congelarJogo && G.congelarJogo(liga, jogo, t)) salvar();
      const c = liga.config || {}, meu = s => { const cl = liga.clubes[s]; return !!(quem && cl && (quem.admin || cl.dono === quem.pessoa)); };
      return { id: jogo.id, casa: jogo.casa, fora: jogo.fora, inicio: jogo.inicio, placar: jogo.placar || null, oficial: jogo.oficial, rodada: jogo.rodada,
               estado: G.estadoHorario(liga, jogo, t), op: G.opcoesPartida(liga, jogo), semFoto: !!(jogo.placar && !jogo.op), cfg: { intervaloTempoSeg: c.intervaloTempoSeg | 0, fuso: c.fuso },
               meus: [meu(jogo.casa), meu(jogo.fora)] };
    },
    descansarPeloTempo(agora) {
      let n = 0;
      try { n = G.descansarPeloTempo ? G.descansarPeloTempo(liga, agora || Date.now()) : 0; } catch (e) { log('Descanso dos jogadores quebrou:', e.message); return 0; }
      if (n) salvar();
      return n;
    },
    congelarAoVivo(agora) {
      let n = 0;
      try { n = G.congelarAoVivo(liga, agora || Date.now()); } catch (e) { log('Congelar jogos quebrou:', e.message); return 0; }
      if (n) { salvar(); log('Liga: guardei os times de', n, 'jogo(s) que começaram'); }
      return n;
    },
    simularVencidos(agora) {
      const copia = JSON.stringify(liga); let n = 0;
      try { n = G.fecharVencidos(liga, agora || Date.now()); } catch (e) { liga = JSON.parse(copia); log('Fechar jogos quebrou:', e.message); return 0; }
      if (n) { salvar(); log('Liga: fechei', n, 'jogo(s) que já terminaram no horário'); }
      return n;
    }
  };
}
// devolve só o que o painel usa pra mensagem (sem referência circular nem a liga inteira)
function resumoResultado(r) {
  const o = {};
  ['de', 'para', 'jogos', 'subiu', 'valor', 'pontos', 'pronto', 'falta', 'cartasNovas', 'esperando', 'entrou', 'placar', 'dono', 'clube', 'faltam'].forEach(k => { if (r[k] !== undefined) o[k] = r[k]; });
  if (r.entrada) o.entrada = { entrou: !!r.entrada.entrou, esperando: !!r.entrada.esperando };
  if (r.jogador && r.jogador.nome) o.jogador = { nome: r.jogador.nome };
  if (r.coletiva && r.coletiva.id) o.coletiva = { id: r.coletiva.id, status: r.coletiva.status };
  return o;
}

module.exports = { LigaServidor, Contas, novoCodigo, hashCodigo, ACOES };
