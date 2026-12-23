#!/usr/bin/env node
/*
 * Liga HubLab RP — códigos de acesso de cada pessoa.
 *
 *   node servidor/contas.js nova "Everton" --admin   cria o seu (administrador: simula jogo e passa qualquer time)
 *   node servidor/contas.js nova "Nathan"            cria o código de um amigo
 *   node servidor/contas.js lista                    mostra quem tem código (o código em si não fica salvo)
 *   node servidor/contas.js tirar "Nathan"           apaga o código (pra trocar, tire e crie de novo)
 *
 * O código aparece UMA vez na tela: mande pro amigo no privado. Quem tem o código entra como aquela pessoa.
 * Fica em PASTA_DADOS/contas.json (padrão: servidor/dados-servidor), fora do que o site mostra.
 */
'use strict';
const path = require('path');
const { Contas } = require('./liga-servidor.js');

const pasta = path.resolve(process.env.PASTA_DADOS || path.join(__dirname, 'dados-servidor'));
const contas = Contas(path.join(pasta, 'contas.json'));
const [cmd, ...resto] = process.argv.slice(2);
const admin = resto.indexOf('--admin') >= 0;
const nome = resto.filter(x => x !== '--admin').join(' ');

const NUVEM = require('./nuvem.js');

async function principal() {
  // pega a versão mais nova das contas no Supabase antes de mexer (se estiver configurado)
  try { await NUVEM.restaurarArquivo(path.join(pasta, 'contas.json')); } catch (e) { console.log('(Não consegui ler as contas do Supabase agora: ' + e.message + ')'); }
  try {
    if (cmd === 'nova') {
      const codigo = contas.criar(nome, admin);
      console.log('Código de ' + nome + (admin ? ' (administrador)' : '') + ': ' + codigo);
      console.log('Ele só aparece agora. Mande no privado; quem tiver o código entra como ' + nome + '.');
    } else if (cmd === 'lista') {
      const l = contas.todas();
      if (!l.length) console.log('Ninguém tem código ainda. Comece com: node servidor/contas.js nova "SeuNome" --admin');
      l.forEach(c => console.log('- ' + c.pessoa + (c.admin ? ' (administrador)' : '') + ', desde ' + c.criada.slice(0, 10)));
    } else if (cmd === 'tirar') {
      console.log(contas.tirar(nome) ? 'Código de ' + nome + ' apagado.' : 'Não achei ' + nome + '.');
    } else {
      console.log('Use: nova "Nome" [--admin] | lista | tirar "Nome"');
      process.exitCode = 1;
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  if (!(await NUVEM.descarregar())) console.log('Atenção: não consegui salvar no Supabase agora. Ficou salvo no servidor e sobe quando a liga ligar de novo.');
}
principal();
