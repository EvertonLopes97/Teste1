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
  return {
    todas: () => todas().map(c => ({ pessoa: c.pessoa, admin: !!c.admin, criada: c.criada })),
    criar(pessoa, admin) {
      pessoa = nomePessoa(pessoa);
      if (pessoa.length < 2) throw new Error('Nome curto demais.');
      const l = todas();
      if (l.some(c => c.pessoa.toLowerCase() === pessoa.toLowerCase())) throw new Error(pessoa + ' já tem código. Pra trocar, tire o antigo antes.');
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
      for (const c of todas()) {
        const outro = Buffer.from(String(c.hash || ''), 'hex');
        if (outro.length === h.length && crypto.timingSafeEqual(outro, h)) return { pessoa: c.pessoa, admin: !!c.admin };
      }
      return null;
    }
  };
}

// ---------- quem pode chamar cada ação ----------
// TIME: o 1º argumento é a sigla do time que age; PESSOA: o 1º argumento é a pessoa (o servidor põe a do código)
const TIME = ['escalar', 'mudarTatica', 'treinar', 'passarFicha', 'definirFuncao', 'peneira', 'promoverBase', 'dispensarBase',
  'darVitamina', 'comprarLivre', 'venderParaLiga', 'anunciar', 'comprarAnunciado', 'fazerProposta', 'melhorarProposta',
  'cancelarProposta', 'responderProposta', 'renovarContrato', 'responderEntrada', 'melhorarEstadio', 'personalizarEstadio',
  'editarClube', 'editarIdentidade', 'editarTreinador', 'mudarNumero', 'cancelarNumero', 'rescindir',
  'editarAgenda', 'abrirColetiva', 'responderColetiva', 'publicarColetiva', 'proporAmistoso'];
const PESSOA = ['editarJogador', 'responderComoJogador', 'pedirEntrada', 'treinarMeuJogador', 'responderNumero'];
const ESPECIAIS = ['criarMeuJogador', 'substituirTime', 'passarTime', 'simularJogo', 'configurarLiga', 'responderAmistoso'];
const ACOES = TIME.concat(PESSOA, ESPECIAIS);

function LigaServidor(op) {
  const G = op.G, arqLiga = op.arqLiga, contas = Contas(op.arqContas), log = op.log || (() => {});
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

  function permitido(quem, fn, args) {
    if (ACOES.indexOf(fn) < 0 || typeof G[fn] !== 'function') return 'Essa ação não existe.';
    if (TIME.indexOf(fn) >= 0) {
      const c = liga.clubes[String(args[0] || '')];
      if (!c) return 'Time não encontrado.';
      if (!quem.admin && c.dono !== quem.pessoa) return 'Esse time é de ' + (c.dono || 'ninguém') + '. Só o dono mexe nele.';
      if (fn === 'abrirColetiva') args.length = 1; // a hora da coletiva é sempre a do servidor
      if (fn === 'proporAmistoso') args.length = 3; // (time, adversário, horário)
      return null;
    }
    if (PESSOA.indexOf(fn) >= 0) { args[0] = quem.pessoa; return null; }
    if (fn === 'criarMeuJogador') { const p = Object.assign({}, args[0] || {}); p.dono = quem.pessoa; args[0] = p; return null; }
    if (fn === 'substituirTime') {
      const p = Object.assign({}, args[1] || {}); p.dono = quem.pessoa; p.gestor = quem.pessoa; args[1] = p; return null;
    }
    if (fn === 'passarTime') {
      const c = liga.clubes[String(args[0] || '')];
      if (!c) return 'Time não encontrado.';
      if (!quem.admin && c.dono !== quem.pessoa) return 'Só o dono do time (ou quem organiza a liga) passa o time.';
      return null;
    }
    if (fn === 'simularJogo') { args.length = Math.min(args.length, 1); return quem.admin ? null : 'Só quem organiza a liga simula jogo.'; } // o relógio é sempre o do servidor
    if (fn === 'configurarLiga') return quem.admin ? null : 'Só quem organiza a liga mexe nos ajustes dela.';
    if (fn === 'responderAmistoso') { // (id, sigla do convidado, aceita): só o dono do time convidado (ou quem organiza) responde
      const c = liga.clubes[String(args[1] || '')];
      if (!c) return 'Time não encontrado.';
      args[2] = args[2] === true; args.length = 3;
      return quem.admin || c.dono === quem.pessoa ? null : 'Só o dono de ' + c.nome + ' responde esse amistoso.';
    }
    return 'Essa ação não existe.';
  }

  return {
    contas,
    liga: () => liga,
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
      log('Liga:', quem.pessoa, fn);
      return { ok: true, r: resumoResultado(r) };
    },
    // jogos (e amistosos marcados) que já terminaram no relógio e estão sem placar: o servidor fecha sozinho
    // (mesma semente do 3D, então o placar bate com o que passou ao vivo)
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
  ['subiu', 'valor', 'pontos', 'pronto', 'falta', 'cartasNovas', 'esperando', 'entrou', 'placar', 'dono', 'clube', 'faltam'].forEach(k => { if (r[k] !== undefined) o[k] = r[k]; });
  if (r.entrada) o.entrada = { entrou: !!r.entrada.entrou, esperando: !!r.entrada.esperando };
  if (r.jogador && r.jogador.nome) o.jogador = { nome: r.jogador.nome };
  if (r.coletiva && r.coletiva.id) o.coletiva = { id: r.coletiva.id, status: r.coletiva.status };
  return o;
}

module.exports = { LigaServidor, Contas, novoCodigo, hashCodigo, ACOES };
