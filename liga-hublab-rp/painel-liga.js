/*
 * Liga HubLab RP — painel de gestão do time (liga.html).
 * Tudo num lugar e no máximo dois toques: início, elenco e escalação, treino, mercado, jogos, estádio,
 * clube (uniforme, bandeira, camisa da torcida), o seu jogador, treinador/dono e o passo a passo.
 * A liga principal é a oficial, que roda no servidor da Liga HubLab (endereço em oficial.js, ou o próprio servidor
 * quando ele serve o painel): cada pessoa entra com o login do site (Google ou Discord) ou um código, e o progresso fica salvo lá.
 * A liga de treino é opcional e fica só neste aparelho (localStorage 'ligaHubLab.treino'), pra simular à vontade.
 * Acessível: navegação por teclado, abas com setas, avisos falados (aria-live), alto contraste e letra grande.
 */
(function () {
  'use strict';
  var G0 = window.LigaGestao, G = embrulharG(G0), Sim = window.LigaSim, V = window.LigaVisual, A = window.LigaArte, ESC = window.LigaEscudo;
  var CHAVE = 'ligaHubLab.liga', CHAVE_PREF = 'ligaHubLab.painel', CHAVE_TREINO = 'ligaHubLab.treino';
  // endereço da liga oficial: o de oficial.js (https) ou, sem ele, o próprio lugar de onde o painel abriu
  var BASE_OFICIAL = (function () { var u = String(window.LIGA_OFICIAL_URL || '').replace(/\/+$/, ''); return /^https:\/\/[^\s"'<>]+$/.test(u) ? u + '/' : ''; })();
  function urlOficial(c) { return BASE_OFICIAL + c; }
  var oficialFora = false; // a liga oficial não respondeu (servidor fora do ar ou sem endereço ainda)
  var ATR = ['vel', 'passe', 'chute', 'drible', 'defesa', 'goleiro'];
  var NOME_ATR = { vel: 'Velocidade', passe: 'Passe', chute: 'Chute', drible: 'Drible', defesa: 'Marcação', goleiro: 'Goleiro' };
  var NOME_POS = { GOL: 'Goleiro', ZAG: 'Zagueiro', LAT: 'Lateral', VOL: 'Volante', MEI: 'Meia', ATA: 'Atacante' };
  var NOME_ENC = { natural: 'posição dele', aprendida: 'aprendeu no treino', parecida: 'posição parecida', fora: 'fora de posição', gol: 'fora de posição (gol)' };
  // cada perfil vê só os botões dele; a gestão da liga é só de quem organiza
  var NOMES_ABAS = { inicio: 'Início', elenco: 'Escalação', treino: 'Treino', mercado: 'Mercado', jogos: 'Jogos', estadio: 'Estádio',
                     clube: 'Clube', jogador: 'Meu jogador', treinador: 'Dono e caixa', gestao: 'Gestão da liga', ajuda: 'Ajuda', jogadores: 'Jogadores', noticias: 'Notícias' };
  var ABAS = [];
  var liga, pref, abaAtual = 'inicio', lugarEscolhido = -1;
  var CHAVE_CODIGO = 'ligaHubLab.codigo', servidor = null, precisaCodigo = false, temAoVivo = false; // servidor: { pessoa, admin } quando a liga mora no servidor do bot
  // Entrar com o login do site (Google ou Discord): a página da liga no hublab.agency pede ao site um bilhete curto
  // e o servidor da liga troca por um código de sessão, guardado só neste navegador. O código de acesso continua valendo.
  var SITE_LIGA = 'https://hublab.agency', PAGINA_LIGA = SITE_LIGA + '/liga-rp/liga';
  var NO_SITE = /^https:$/.test(location.protocol) && /(^|\.)hublab\.agency$/.test(location.hostname) && location.hostname !== 'bot.hublab.agency';
  var PARAMS = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
  var conviteDono = PARAMS.get('dono') || '', conviteJogador = PARAMS.get('convite') || '', conviteTime = PARAMS.get('time') || '', timeDoConvite = null, tentouSite = false, convitesFeitos = false;

  // ---------- liga no servidor: cada ação vai pro servidor, que confere quem pode e guarda ----------

  function embrulharG(base) {
    // as mesmas ações que o servidor aceita (servidor/liga-servidor.js)
    var ACOES_SERVIDOR = ['escalar', 'mudarTatica', 'treinar', 'passarFicha', 'definirFuncao', 'mudarNumero', 'cancelarNumero', 'rescindir', 'responderNumero', 'configurarLiga', 'peneira', 'promoverBase', 'dispensarBase',
        'darVitamina', 'darFolga', 'melhorarCentro', 'comprarLivre', 'venderParaLiga', 'anunciar', 'comprarAnunciado', 'fazerProposta', 'melhorarProposta',
        'cancelarProposta', 'responderProposta', 'renovarContrato', 'responderEntrada', 'melhorarEstadio', 'personalizarEstadio',
        'editarClube', 'editarIdentidade', 'editarTreinador', 'editarJogador', 'responderComoJogador', 'pedirEntrada', 'treinarMeuJogador',
        'criarMeuJogador', 'substituirTime', 'passarTime', 'simularJogo', 'editarAgenda', 'abrirColetiva', 'responderColetiva', 'publicarColetiva',
        'proporAmistoso', 'responderAmistoso', 'pedirTime', 'responderPedidoTime', 'trocarSigla', 'criarTorneio', 'cancelarTorneio', 'refazerCalendario'];
    var g = Object.create(base);
    ACOES_SERVIDOR.forEach(function (fn) {
      if (typeof base[fn] !== 'function') return;
      g[fn] = function () {
        var args = Array.prototype.slice.call(arguments, 1), copia = null;
        if (servidor) { try { copia = JSON.parse(JSON.stringify(args)); } catch (e) { copia = null; } }
        var r = base[fn].apply(base, arguments);
        if (servidor && r && r.ok !== false && copia) enviarAcao(fn, copia);
        return r;
      };
    });
    return g;
  }
  var filaServidor = Promise.resolve();
  function pedir(metodo, url, corpo) {
    var codigo = ''; try { codigo = localStorage.getItem(CHAVE_CODIGO) || ''; } catch (e) { /* sem acesso */ }
    return fetch(url, { method: metodo, headers: Object.assign({ Authorization: 'Bearer ' + codigo }, corpo ? { 'Content-Type': 'application/json' } : {}), body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
  }
  function enviarAcao(fn, args) {
    filaServidor = filaServidor.then(function () {
      return pedir('POST', urlOficial('liga/acao'), { fn: fn, args: args }).then(function (r) {
        if (!r.ok) aviso(r.erro === 'Essa ação não existe.' ? 'O servidor da liga ainda está na versão antiga e não conhece essa ação. Rode o ATUALIZAR e depois o ENVIAR-LIGA-PRO-SERVIDOR no PC. Nada foi cobrado.' : 'O servidor não aceitou: ' + (r.erro || 'erro'), true);
        return baixarDoServidor();
      }).catch(function () { aviso('Sem conexão com o servidor. A mudança pode não ter sido guardada.', true); });
    });
  }
  function baixarDoServidor() {
    return pedir('GET', urlOficial('liga')).then(function (r) {
      if (r.status === 401) {
        servidor = null; try { localStorage.removeItem(CHAVE_CODIGO); } catch (e) { /* ok */ }
        return tentarLoginSite().then(function (ok) { if (ok) return baixarDoServidor(); telaCodigo('O seu acesso venceu ou não vale mais. Entre de novo.'); return false; });
      }
      if (!r.liga) { aviso(r.erro || 'O servidor não respondeu direito.', true); return false; }
      guardarTreino();
      versaoVista = r.versao; vigiarVersao();
      liga = r.liga; servidor = { pessoa: r.pessoa, admin: !!r.admin, site: !!r.site, logins: r.logins || 0, convites: r.convites || [], convitesTime: r.convitesTime || [], convitesDono: r.convitesDono || [] }; oficialFora = false;
      pref.dono = r.pessoa; if (!pref.sigla || !liga.clubes[pref.sigla]) pref.sigla = liga.ordem[0]; salvarPref();
      try { localStorage.setItem(CHAVE, JSON.stringify(liga)); localStorage.setItem('ligaHubLab.servidor', '1'); if (BASE_OFICIAL) localStorage.setItem('ligaHubLab.base', BASE_OFICIAL); } catch (e) { /* cópia só pro 3D */ }
      if (ESC && ESC.usarDaLiga) ESC.usarDaLiga(liga);
      render(); processarConvites(); return true;
    });
  }
  // Liga oficial sempre em dia: a cada 15 s pergunta ao servidor se alguém mudou alguma coisa (versão nova).
  // Mudou: baixa de novo na hora. Só espera se a pessoa estiver digitando ou com uma janela aberta, pra não apagar o que ela faz.
  var versaoVista = null, vigia = null;
  function ocupado() {
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'button' && a.type !== 'checkbox' && a.type !== 'radio') return true;
    return !!document.querySelector('dialog[open]');
  }
  function vigiarVersao() {
    if (vigia || !window.fetch) return;
    vigia = setInterval(function () {
      if (!servidor || document.hidden) return;
      fetch(urlOficial('liga/info'), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (info) {
        if (!info || info.versao === undefined || info.versao === versaoVista || ocupado()) return;
        versaoVista = info.versao;
        filaServidor = filaServidor.then(function () { return baixarDoServidor(); }).catch(function () { /* tenta de novo na próxima */ });
      }).catch(function () { /* sem rede agora: tenta na próxima */ });
    }, 15000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && servidor) versaoVista = null; });
  }
  // pega o login que a pessoa já tem no site e troca por um código de sessão da liga
  function tentarLoginSite(forcar) {
    if (!NO_SITE || !window.fetch || (tentouSite && !forcar)) return Promise.resolve(false);
    tentouSite = true;
    try { if (!forcar && localStorage.getItem('ligaHubLab.saiu') === '1') return Promise.resolve(false); localStorage.removeItem('ligaHubLab.saiu'); } catch (e) { /* ok */ }
    return fetch('/api/usuario?tipo=liga-token', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.bilhete) return false;
        return fetch(urlOficial('liga/entrar'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bilhete: j.bilhete }), cache: 'no-store' })
          .then(function (r) { return r.json().catch(function () { return {}; }); })
          .then(function (x) {
            if (!x.ok || !x.codigo) { if (x.erro) aviso(x.erro, true); return false; }
            try { localStorage.setItem(CHAVE_CODIGO, x.codigo); } catch (e) { aviso('Este navegador não deixa guardar o acesso.', true); return false; }
            if (x.nova) aviso('Bem-vindo à liga, ' + x.pessoa + '! A sua conta foi criada.');
            return true;
          });
      }).catch(function () { return false; });
  }
  // só os parâmetros de convite seguem pro login (o resto do endereço fica de fora)
  function paramsConvite() {
    var q = []; if (conviteJogador) q.push('convite=' + encodeURIComponent(conviteJogador)); if (conviteTime) q.push('time=' + encodeURIComponent(conviteTime)); if (conviteDono) q.push('dono=' + encodeURIComponent(conviteDono));
    return q.length ? '?' + q.join('&') : '';
  }
  function linkLogin(google) {
    if (!NO_SITE) return PAGINA_LIGA + paramsConvite();
    return '/api/auth-discord?' + (google ? 'provider=google&' : '') + 'voltar=' + encodeURIComponent(location.pathname + paramsConvite());
  }
  function limparParam(k) { try { var u = new URL(location.href); u.searchParams.delete(k); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* ok */ } }
  // chegou por um link: convite de jogador (o jogador criado pra você vira seu) ou convite de time (cria o jogador e entra no time)
  function processarConvites() {
    if (convitesFeitos || !servidor) return; convitesFeitos = true;
    if (conviteJogador) pedir('POST', urlOficial('liga/convite'), { usar: conviteJogador }).then(function (r) {
      limparParam('convite'); conviteJogador = '';
      if (!r.ok) return aviso(r.erro || 'O convite não deu certo.', true);
      pref.entrou = true; if (!meusClubes().length) pref.modo = 'sozinho'; salvarPref(); abaAtual = 'jogador';
      aviso('Pronto: ' + r.jogador.nome + ' agora é o seu jogador.'); baixarDoServidor();
    });
    if (conviteDono) pedir('POST', urlOficial('liga/convite'), { verDono: conviteDono }).then(function (r) {
      if (!r.ok) { limparParam('dono'); conviteDono = ''; return aviso(r.erro || 'Esse link não vale mais.', true); }
      if (servidor.admin) { limparParam('dono'); conviteDono = ''; return aviso('Esse é o seu link pra dono de time: mande pros amigos. Você já organiza a liga.'); }
      if (meusClubes().length) { limparParam('dono'); conviteDono = ''; return aviso('Você já é dono de um time na liga.'); }
      telaConviteDono(r);
    });
    if (conviteTime) pedir('POST', urlOficial('liga/convite'), { verTime: conviteTime }).then(function (r) {
      if (!r.ok) { limparParam('time'); conviteTime = ''; return aviso(r.erro || 'Esse link de convite não vale mais.', true); }
      timeDoConvite = { codigo: conviteTime, sigla: r.sigla, nome: r.nome };
      pref.entrou = true; if (!meusClubes().length) pref.modo = 'sozinho'; salvarPref();
      irPara('jogador'); aviso('Convite do ' + r.nome + ': crie o seu jogador e você já entra no time.');
    });
  }
  function entrarPeloConviteTime(dadosJogador) {
    var conv = timeDoConvite; if (!conv) return;
    pedir('POST', urlOficial('liga/convite'), { entrarTime: conv.codigo, jogador: dadosJogador || {} }).then(function (r) {
      if (!r.ok) return aviso(r.erro || 'Não deu certo.', true);
      timeDoConvite = null; conviteTime = ''; limparParam('time');
      aviso(r.entrou ? 'Pronto! ' + r.jogador.nome + ' já é do ' + r.nome + '.' : r.jogador.nome + ' foi criado. ' + (r.aviso ? r.aviso + ' ' : '') + 'O pedido ficou com o dono do ' + r.nome + '.');
      baixarDoServidor();
    }).catch(function () { aviso('Sem conexão com o servidor.', true); });
  }
  // caixa com o link pronto pra copiar e mandar no Direct
  function caixaLink(url, rotulo) {
    var inp = entrada('text', url, { readonly: true, 'aria-label': rotulo || 'Link', style: 'width:100%' });
    var b = botao('Copiar link', function () {
      var ok = function () { aviso('Link copiado. Mande no Direct de quem você quer chamar.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, function () { inp.select(); aviso('Selecionei o link: copie com Ctrl+C.'); });
      else { inp.select(); aviso('Selecionei o link: copie com Ctrl+C.'); }
    }, 'principal');
    return h('div', { class: 'pilha' }, campo(rotulo || 'Link', inp), h('div', { class: 'botoes' }, b),
      h('p', { class: 'ajuda' }, 'O link só aparece agora. Se perder, é só fazer outro (o antigo para de valer).'));
  }
  // chegou pelo link pra dono de time: escolhe um time sem dono, ou cria um novo quando todos já têm dono
  function telaConviteDono(r) {
    var m = $('conteudo'); m.textContent = ''; m.focus && m.focus();
    var usar = function (escolha) {
      pedir('POST', urlOficial('liga/convite'), { usarDono: conviteDono, escolha: escolha }).then(function (x) {
        if (!x.ok) return aviso(x.erro || 'Não deu certo.', true);
        limparParam('dono'); conviteDono = '';
        pref.entrou = true; pref.modo = 'time'; pref.sigla = x.clube; salvarPref(); abaAtual = 'clube';
        aviso(x.novo ? 'Pronto! O ' + x.nome + ' é seu. Ele joga a próxima disputa da liga de acesso.' : 'Pronto! O ' + x.nome + ' agora é seu.');
        baixarDoServidor();
      }).catch(function () { aviso('Sem conexão com o servidor.', true); });
    };
    m.appendChild(h('h2', {}, 'Escolha o seu time'));
    if (r.vagas && r.vagas.length) {
      m.appendChild(h('p', {}, 'Você foi convidado pra ser dono de um time da liga. Escolha um dos times sem dono: ele passa a ser seu na hora, e depois você muda nome, escudo, uniforme e elenco em Clube.'));
      var grade = h('div', { class: 'pilha' });
      r.vagas.forEach(function (v) {
        grade.appendChild(h('div', { class: 'cartao botoes', role: 'group', 'aria-label': v.nome },
          escudoCanvas(v.sigla, 64), h('span', {}, h('strong', {}, v.nome), v.cidade ? ' • ' + v.cidade : ''),
          botao('Quero esse', function () { if (confirmar('Ficar com o ' + v.nome + '?')) usar({ sigla: v.sigla }); }, 'principal')));
      });
      m.appendChild(grade);
      return;
    }
    var nome = entrada('text', '', { maxlength: 40 }), sig = entrada('text', '', { maxlength: 3, placeholder: 'FAL', style: 'text-transform:uppercase' });
    var cidade = entrada('text', '', { maxlength: 40 }), insta = entrada('text', '', { maxlength: 31, placeholder: '@dotime' });
    var c1 = entrada('color', '#1d4ed8'), c2 = entrada('color', '#ffffff');
    m.appendChild(cartao('Criar o seu time',
      h('p', {}, 'Os times da liga já têm dono, então você cria um time novo. Ele entra na liga de acesso: joga a próxima disputa que a organização montar (Série B ou torneio de acesso). O elenco vem pronto e você troca pelos seus jogadores quando quiser.'),
      h('div', { class: 'campos' }, campo('Nome do time', nome), campo('Sigla (3 letras)', sig), campo('Cidade', cidade), campo('@ do time (opcional)', insta)),
      h('div', { class: 'campos' }, campo('Cor principal', c1), campo('Segunda cor', c2)),
      h('div', { class: 'botoes' }, botao('Criar meu time', function () {
        usar({ novo: { nome: nome.value, sigla: sig.value, cidade: cidade.value, insta: insta.value, cor1: c1.value, cor2: c2.value } });
      }, 'principal'))));
    nome.focus();
  }
  // Gestão: link pra amigo virar dono de time
  function cartaoLinkDono() {
    var lugar = h('div', {}), qtd = selecao([[1, 'Uma pessoa (link de um amigo só)'], [0, 'Sem limite (pra mandar num grupo)']], 1);
    var lista = h('ul', {});
    (servidor.convitesDono || []).forEach(function (x) {
      lista.appendChild(h('li', {}, 'Feito em ' + new Date(x.criado).toLocaleDateString('pt-BR') + ' • ' + (x.max ? x.usos + ' de ' + x.max + ' uso' : x.usos + ' uso' + (x.usos === 1 ? '' : 's') + ', sem limite') +
        (x.quem && x.quem.length ? ' • ' + x.quem.join(', ') : '') + ' ',
        botao('Desligar', function () { pedir('POST', urlOficial('liga/convite'), { desligarDono: x.id }).then(function (r) { if (!r.ok) return aviso(r.erro || 'Não deu certo.', true); aviso('Link desligado.'); baixarDoServidor(); }); })));
    });
    var vagas = G.timesVagos ? G.timesVagos(liga) : [];
    return cartao('Link pra dono de time',
      h('p', {}, 'Quem abrir o link entra com o Google ou o Discord e escolhe um time sem dono, que passa a ser dele na hora. Quando todos os times tiverem dono, o link deixa criar um time novo, que vai pra liga de acesso.'),
      h('p', { class: 'ajuda' }, vagas.length ? 'Times livres agora: ' + vagas.map(function (s) { return liga.clubes[s].nome; }).join(', ') + '. Os reservados (o seu e o do seu sócio) não aparecem.' : 'Todos os times da liga têm dono: quem entrar pelo link cria um time novo.'),
      h('div', { class: 'campos' }, campo('Quem pode usar', qtd)), lugar,
      h('div', { class: 'botoes' }, botao('Fazer o link', function () {
        pedir('POST', urlOficial('liga/convite'), { criarDono: +qtd.value }).then(function (r) {
          if (!r.ok) return aviso(r.erro || 'Não deu certo.', true);
          lugar.textContent = ''; lugar.appendChild(caixaLink(PAGINA_LIGA + '?dono=' + encodeURIComponent(r.codigo), 'Link pra dono de time'));
          aviso('Link pronto. Copie e mande pro seu amigo.');
          pedir('GET', urlOficial('liga')).then(function (x) { if (x.convitesDono) servidor.convitesDono = x.convitesDono; });
        });
      }, 'principal')),
      (servidor.convitesDono || []).length ? h('h4', {}, 'Links feitos') : null, (servidor.convitesDono || []).length ? lista : null);
  }
  // link de convite do time: quem abre cai direto na criação do jogador e já entra no time
  function cartaoLinkTime(sigla) {
    if (!servidor || !sigla || !liga.clubes[sigla]) return null;
    var c = liga.clubes[sigla], atual = (servidor.convitesTime || []).filter(function (x) { return x.sigla === sigla; })[0];
    var lugar = h('div', {});
    var box = cartao('Link de convite do ' + c.nome,
      h('p', { class: 'ajuda' }, 'Quem abrir o link entra com o Google ou o Discord e cai direto na criação do jogador, já no ' + c.nome + ' (sem você precisar aprovar). Cada pessoa tem um jogador só.'),
      atual ? h('p', {}, 'Tem um link ligado desde ' + new Date(atual.criado).toLocaleDateString('pt-BR') + '. Entraram por ele: ' + atual.usos + '.') : h('p', {}, 'O time ainda não tem link de convite.'),
      lugar,
      h('div', { class: 'botoes' },
        botao(atual ? 'Fazer link novo' : 'Fazer o link de convite', function () {
          pedir('POST', urlOficial('liga/convite'), { criarTime: sigla }).then(function (r) {
            if (!r.ok) return aviso(r.erro || 'Não deu certo.', true);
            lugar.textContent = ''; lugar.appendChild(caixaLink(PAGINA_LIGA + '?time=' + encodeURIComponent(r.codigo), 'Link de convite do ' + c.nome));
            servidor.convitesTime = (servidor.convitesTime || []).filter(function (x) { return x.sigla !== sigla; }).concat([{ sigla: sigla, criado: new Date().toISOString(), usos: 0 }]);
            aviso('Link do ' + c.nome + ' pronto.');
          });
        }, atual ? '' : 'principal'),
        atual ? botao('Desligar o link', function () {
          pedir('POST', urlOficial('liga/convite'), { desligarTime: sigla }).then(function (r) { if (!r.ok) return aviso(r.erro || 'Não deu certo.', true); aviso('Link desligado: ninguém mais entra por ele.'); baixarDoServidor(); });
        }) : null));
    return box;
  }
  // tela de entrar na liga oficial: login do site (Google ou Discord) e, pra quem tem, o código de acesso
  function telaCodigo(msg) {
    var m = $('conteudo'); m.textContent = '';
    try { $('abas').hidden = true; if ($('barra-abas')) $('barra-abas').hidden = true; document.body.classList.remove('com-abas'); $('caixa-clube').hidden = true; } catch (e) { /* ok */ }
    var limpaSaiu = function () { try { localStorage.removeItem('ligaHubLab.saiu'); } catch (e) { /* ok */ } };
    m.appendChild(h('h2', {}, 'Entrar na liga'));
    if (conviteJogador || conviteTime || conviteDono) m.appendChild(cartao('Você recebeu um convite',
      h('p', {}, conviteDono ? 'Entre com a sua conta e escolha o seu time na liga: um que ainda não tem dono, ou um time novo seu.'
                 : conviteTime ? 'Entre com a sua conta e você cai direto na criação do seu jogador, já no time que te chamou.'
                             : 'Entre com a sua conta e o jogador que criaram pra você passa a ser seu.')));
    var bGoogle = h('a', { class: 'botao principal', href: linkLogin(true), onclick: limpaSaiu }, NO_SITE ? 'Entrar com Google' : 'Entrar pelo site do HubLab');
    m.appendChild(cartao('Entre com a sua conta',
      h('p', {}, 'Use o mesmo login do HubLab, com Google ou Discord. Não precisa de código, e o seu progresso fica salvo na sua conta.'),
      msg ? h('p', { class: 'ajuda' }, msg) : null,
      h('div', { class: 'botoes' }, bGoogle,
        NO_SITE ? h('a', { class: 'botao', href: linkLogin(false), onclick: limpaSaiu }, 'Entrar com Discord') : null,
        NO_SITE ? botao('Já entrei no site', function () {
          tentarLoginSite(true).then(function (ok) { if (ok) baixarDoServidor(); else aviso('Não achei o seu login do site neste navegador. Use um dos botões ao lado.', true); });
        }) : null)));
    var inp = entrada('text', '', { maxlength: 24, autocomplete: 'off', id: 'in-codigo', spellcheck: 'false' });
    m.appendChild(h('details', { class: 'cartao' }, h('summary', {}, 'Tenho um código de acesso'),
      h('p', { class: 'ajuda' }, 'Quem organiza a liga pode ter mandado um código no privado. Ele continua valendo.'),
      h('div', { class: 'campos' }, campo('Código (ex.: ABCD-EFGH-JKLM-NPQR)', inp), botao('Entrar com o código', function () {
        var c = String(inp.value || '').trim(); if (c.length < 16) return aviso('Confira o código: ele tem 16 letras e números.', true);
        try { localStorage.setItem(CHAVE_CODIGO, c); } catch (e) { return aviso('Este navegador não deixa guardar o código.', true); }
        baixarDoServidor().then(function (ok) { if (ok) aviso('Bem-vindo, ' + servidor.pessoa + '!'); });
      })),
      h('p', { class: 'ajuda' }, 'Não passe o código pra ninguém: quem tem o código entra como você.')));
    m.appendChild(cartaoIrTreino());
    bGoogle.focus();
  }
  function sairDoServidor() {
    try { localStorage.removeItem(CHAVE_CODIGO); localStorage.setItem('ligaHubLab.saiu', '1'); } catch (e) { /* ok */ }
    servidor = null; telaCodigo('Você saiu da liga neste navegador. Pra voltar, entre de novo.');
  }

  // ---------- guardar e carregar ----------
  // a liga de treino mora em CHAVE_TREINO; CHAVE é a cópia que a partida 3D lê (a de treino ou a oficial)
  function guardarTreino() {
    try {
      if (localStorage.getItem('ligaHubLab.servidor') === '1') return; // CHAVE já é cópia da oficial
      var x = localStorage.getItem(CHAVE); if (x) localStorage.setItem(CHAVE_TREINO, x);
    } catch (e) { /* sem acesso */ }
  }
  function carregar() {
    try {
      if (localStorage.getItem('ligaHubLab.servidor') === '1') { // estava na oficial: volta a de treino pro lugar
        var t = localStorage.getItem(CHAVE_TREINO);
        if (t) localStorage.setItem(CHAVE, t); else localStorage.removeItem(CHAVE);
        localStorage.removeItem('ligaHubLab.servidor');
      }
    } catch (e) { /* sem acesso */ }
    try { liga = JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) { liga = null; }
    if (!liga || !liga.clubes || !liga.ordem) { liga = G.criarLiga({}); liga.novaNoPainel = true; salvar(); }
    // liga de treino = modo carreira: os jogos não esperam o horário, vão um atrás do outro e dá pra acelerar
    if (liga.config && !liga.config.livre) { liga.config.livre = true; salvar(); }
    // jogo cujo horário já passou entra na tabela sozinho (no servidor, quem fecha é o servidor)
    else if (G.fecharVencidos && G.fecharVencidos(liga) > 0) salvar();
    if (G.descansarPeloTempo && G.descansarPeloTempo(liga) > 0) salvar(); // energia volta sozinha com o tempo
    try { pref = JSON.parse(localStorage.getItem(CHAVE_PREF) || '{}') || {}; } catch (e) { pref = {}; }
    if (!pref.sigla || !liga.clubes[pref.sigla]) pref.sigla = liga.ordem[0];
  }
  function salvar() {
    if (servidor) return; // no servidor, quem guarda é o servidor (a ação já foi mandada)
    try { var txt = JSON.stringify(liga); localStorage.setItem(CHAVE, txt); localStorage.setItem(CHAVE_TREINO, txt); } catch (e) { aviso('Não deu pra salvar neste aparelho (sem espaço).', true); }
  }
  function salvarPref() { try { localStorage.setItem(CHAVE_PREF, JSON.stringify(pref)); } catch (e) { /* sem acesso */ } }

  // ---------- ajudantes de tela ----------
  function $(id) { return document.getElementById(id); }
  function h(tag, p) {
    var e = document.createElement(tag), k;
    p = p || {};
    for (k in p) {
      if (k === 'text') e.textContent = p[k];
      else if (k === 'class') e.className = p[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), p[k]);
      else if (p[k] !== undefined && p[k] !== null && p[k] !== false) e.setAttribute(k, p[k] === true ? '' : p[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i]; if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      else e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return e;
  }
  function botao(texto, fn, cls, extra) { return h('button', Object.assign({ type: 'button', class: cls || '', onclick: fn }, extra || {}), texto); }
  function campo(rotulo, el) { return h('label', {}, rotulo, el); }
  function selecao(opcoes, valor, extra) {
    var s = h('select', extra || {});
    opcoes.forEach(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; s.appendChild(h('option', { value: v, selected: String(v) === String(valor) }, t)); });
    return s;
  }
  // escolha pela imagem: uma grade de miniaturas (canvas) em vez de uma lista de nomes. Funciona como campo: .value e evento change
  function escolhaVisual(ids, valor, nomes, desenhar, rotulo, tam) {
    tam = tam || 64;
    var box = h('div', { class: 'escolha-visual', role: 'radiogroup', 'aria-label': rotulo }), atual = ids.indexOf(valor) >= 0 ? valor : ids[0], botoes = {};
    Object.defineProperty(box, 'value', { get: function () { return atual; }, set: function (v) { if (ids.indexOf(v) >= 0) { atual = v; marcar(); } } });
    function marcar() { ids.forEach(function (id) { botoes[id].setAttribute('aria-checked', id === atual ? 'true' : 'false'); }); }
    box.redesenhar = function () { ids.forEach(function (id) { var cv = botoes[id].querySelector('canvas'); try { desenhar(cv.getContext('2d'), cv.width, cv.height, id); } catch (e) { /* sem canvas */ } }); };
    ids.forEach(function (id) {
      var cv = h('canvas', { width: tam, height: tam, 'aria-hidden': 'true' });
      var b = h('button', { type: 'button', role: 'radio', class: 'opcao-img', title: nomes[id] || id, 'aria-label': nomes[id] || id, onclick: function () {
        atual = id; marcar(); box.dispatchEvent(new Event('input')); box.dispatchEvent(new Event('change'));
      } }, cv, h('span', {}, nomes[id] || id));
      botoes[id] = b; box.appendChild(b);
    });
    marcar(); box.redesenhar();
    return box;
  }
  // cor: paleta pronta (bolinhas com o nome da cor) e "outra cor" no seletor do aparelho
  function corVisual(valor) {
    var P = (A && A.PALETA) || [], atual = /^#[0-9a-fA-F]{6}$/.test(valor || '') ? valor.toLowerCase() : '#ffffff';
    var amostra = h('span', { class: 'amostra', 'aria-hidden': 'true' }), nomeCor = h('span', {});
    var livre = h('input', { type: 'color', value: atual, 'aria-label': 'Outra cor' });
    var grade = h('div', { class: 'paleta' });
    var dobra = h('details', { class: 'cor-visual' }, h('summary', {}, amostra, nomeCor), grade, h('label', { class: 'linha' }, 'Outra cor', livre));
    function nome(v) { var a = P.filter(function (x) { return x[1] === v; })[0]; return a ? a[0] : v; }
    function pintar() { amostra.style.background = atual; nomeCor.textContent = nome(atual); livre.value = atual;
      grade.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.cor === atual ? 'true' : 'false'); }); }
    function trocar(v) { atual = v.toLowerCase(); pintar(); dobra.dispatchEvent(new Event('input')); dobra.dispatchEvent(new Event('change')); }
    P.forEach(function (x) { grade.appendChild(h('button', { type: 'button', class: 'bolinha', title: x[0], 'aria-label': x[0], 'data-cor': x[1], style: 'background:' + x[1], onclick: function () { trocar(x[1]); dobra.open = false; } })); });
    livre.addEventListener('input', function (e) { e.stopPropagation(); trocar(livre.value); });
    livre.addEventListener('change', function (e) { e.stopPropagation(); });
    Object.defineProperty(dobra, 'value', { get: function () { return atual; }, set: function (v) { if (/^#[0-9a-fA-F]{6}$/.test(v || '')) { atual = v.toLowerCase(); pintar(); } } });
    pintar();
    return dobra;
  }
  function entrada(tipo, valor, extra) { return h('input', Object.assign({ type: tipo, value: valor === undefined ? '' : valor }, extra || {})); }
  function cartao(titulo) { var c = h('section', { class: 'cartao' }, titulo ? h('h3', {}, titulo) : null); for (var i = 1; i < arguments.length; i++) if (arguments[i]) c.appendChild(arguments[i]); return c; }
  function ovrBadge(n, enc) { return h('span', { class: 'ovr ' + (enc || 'natural'), title: NOME_ENC[enc] || '' }, String(n)); }
  function barra(v, max) { var b = h('span', { class: 'barra', role: 'img', 'aria-label': Math.round(v) + ' de ' + (max || 100) }); b.appendChild(h('span', { style: 'width:' + Math.max(0, Math.min(100, v / (max || 100) * 100)) + '%' })); return b; }
  var timerAviso;
  function aviso(msg, erro) {
    var a = $('aviso'); a.textContent = ''; a.className = erro ? 'erro' : '';
    setTimeout(function () { a.textContent = msg; }, 30);
    clearTimeout(timerAviso); timerAviso = setTimeout(function () { a.textContent = ''; }, 6000);
  }
  // roda uma ação da liga: se der erro, avisa; se der certo, salva, redesenha e avisa
  function acao(r, msgOk) {
    if (!r || r.ok === false) { aviso((r && r.erro) || 'Não deu certo.', true); return false; }
    salvar(); render(); if (msgOk) aviso(typeof msgOk === 'function' ? msgOk(r) : msgOk);
    return true;
  }
  function dinheiro(v) { return G.dinheiro(v); }
  function clube() { return liga.clubes[pref.sigla]; }
  function resumo() { return G.resumoClube(liga, pref.sigla); }
  function pessoa() { return String(pref.dono || '').trim(); }
  function podeMexer(sigla) { var c = liga.clubes[sigla || pref.sigla]; if (c && servidor && servidor.admin) return true; return !!c && (!c.dono || (pessoa() && c.dono === pessoa())); }
  function meusClubes() { var p = pessoa(); return liga.ordem.filter(function (s) { return p && liga.clubes[s].dono === p; }); }
  function aviseSemPermissao(cont) {
    if (podeMexer()) return false;
    cont.appendChild(cartao('Só olhando', h('p', {}, 'Esse time é de ' + clube().dono + '. Você vê tudo, mas quem mexe é o dono. Pra mexer no seu, escolha ele lá em cima em "Time que estou gerindo".')));
    return true;
  }
  function acharJogador(id) {
    for (var i = 0; i < liga.ordem.length; i++) { var c = liga.clubes[liga.ordem[i]]; for (var k = 0; k < c.elenco.length; k++) if (c.elenco[k].id === id) return { j: c.elenco[k], c: c }; }
    for (var q = 0; q < liga.livres.length; q++) if (liga.livres[q].id === id) return { j: liga.livres[q], c: null };
    return null;
  }
  function desenharRostoEm(canvas, j, cor) {
    var ctx = canvas.getContext('2d'), t = canvas.width;
    ctx.clearRect(0, 0, t, t);
    if (j.img) { var im = new Image(); im.onload = function () { ctx.save(); ctx.beginPath(); ctx.arc(t / 2, t / 2, t / 2, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(im, 0, 0, t, t); ctx.restore(); }; im.src = j.img; return; }
    if (V) { var v = V.normalizarVisual(j.visual || V.gerarVisual(j.id || j.nome, j.pos), j.nome, j.pos); V.desenharRosto(ctx, t, v, cor || '#1d4ed8', '#ffffff'); return; }
    ctx.fillStyle = '#334155'; ctx.fillRect(0, 0, t, t);
  }
  // foto: reduz pra 256 x 256 JPG (cabe no limite da liga) sem mandar pra lugar nenhum
  // foto: a pessoa escolhe o recorte (arrasta, aproxima) antes de usar; o mesmo arquivo não pergunta duas vezes
  var recortesFeitos = [];
  function lerFoto(arquivo, cb) {
    if (!arquivo) return cb('');
    if (!/^image\/(png|jpeg|webp)$/.test(arquivo.type)) { aviso('A foto precisa ser PNG, JPG ou WEBP.', true); return cb(null); }
    for (var i = 0; i < recortesFeitos.length; i++) if (recortesFeitos[i].f === arquivo) return cb(recortesFeitos[i].img);
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        recortarFoto(im, function (img) {
          if (img) { recortesFeitos.push({ f: arquivo, img: img }); if (recortesFeitos.length > 6) recortesFeitos.shift(); }
          cb(img);
        });
      };
      im.onerror = function () { aviso('Não consegui abrir essa foto.', true); cb(null); };
      im.src = fr.result;
    };
    fr.readAsDataURL(arquivo);
  }
  function recorteQuadrado(im, cx, cy, lado, tam) {
    var cv = document.createElement('canvas'); cv.width = cv.height = tam;
    var ctx = cv.getContext('2d'); ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, tam, tam);
    ctx.drawImage(im, cx - lado / 2, cy - lado / 2, lado, lado, 0, 0, tam, tam);
    return cv;
  }
  function recortarFoto(im, cb) {
    var W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, base = Math.min(W, H);
    var dlg = $('dlg-jogador'), corpo = $('dlg-corpo');
    var st = { cx: W / 2, cy: H / 2, zoom: 1 }, feito = false;
    function fim(r) {
      if (feito) return; feito = true;
      if (dlg) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
      cb(r);
    }
    if (!dlg || !corpo) return fim(recorteQuadrado(im, W / 2, H / 2, base, 512).toDataURL('image/jpeg', 0.85));
    var cv = h('canvas', { width: 300, height: 300, class: 'recorte-foto', tabindex: '0', role: 'img', 'aria-label': 'Recorte da foto. Setas mexem, mais e menos aproximam.' });
    var zoom = h('input', { type: 'range', min: '1', max: '4', step: '0.05', value: '1', 'aria-label': 'Aproximar' });
    function prender() {
      var lado = base / st.zoom;
      st.cx = Math.max(lado / 2, Math.min(W - lado / 2, st.cx)); st.cy = Math.max(lado / 2, Math.min(H - lado / 2, st.cy));
    }
    function desenhar() {
      prender();
      var x = cv.getContext('2d'), lado = base / st.zoom;
      x.clearRect(0, 0, 300, 300); x.drawImage(im, st.cx - lado / 2, st.cy - lado / 2, lado, lado, 0, 0, 300, 300);
      // guia do rosto: o oval onde os olhos e a boca ficam melhor
      x.save(); x.strokeStyle = 'rgba(255,255,255,0.75)'; x.setLineDash([6, 5]); x.lineWidth = 2;
      x.beginPath(); x.ellipse(150, 140, 78, 100, 0, 0, Math.PI * 2); x.stroke(); x.restore();
    }
    var arrasto = null;
    cv.addEventListener('pointerdown', function (e) { arrasto = { x: e.clientX, y: e.clientY, cx: st.cx, cy: st.cy }; if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) {
      if (!arrasto) return;
      var k = (base / st.zoom) / (cv.clientWidth || 300);
      st.cx = arrasto.cx - (e.clientX - arrasto.x) * k; st.cy = arrasto.cy - (e.clientY - arrasto.y) * k; desenhar();
    });
    cv.addEventListener('pointerup', function () { arrasto = null; });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); st.zoom = Math.max(1, Math.min(4, st.zoom * (e.deltaY < 0 ? 1.08 : 0.93))); zoom.value = st.zoom; desenhar(); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      var passo = (base / st.zoom) * 0.05, m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (m) { st.cx += m[0] * passo; st.cy += m[1] * passo; }
      else if (e.key === '+' || e.key === '=') st.zoom = Math.min(4, st.zoom * 1.1);
      else if (e.key === '-') st.zoom = Math.max(1, st.zoom / 1.1);
      else return;
      e.preventDefault(); zoom.value = st.zoom; desenhar();
    });
    zoom.addEventListener('input', function () { st.zoom = +zoom.value; desenhar(); });
    corpo.textContent = '';
    corpo.appendChild(h('h2', { id: 'dlg-titulo' }, 'Ajustar a foto'));
    corpo.appendChild(h('p', { class: 'ajuda' }, 'Arraste pra mexer e use o controle pra aproximar. Deixe o rosto dentro do oval: é esse recorte que vai pro rosto do boneco e pras artes.'));
    corpo.appendChild(h('div', { class: 'recorte-caixa' }, cv));
    corpo.appendChild(campo('Aproximar', zoom));
    corpo.appendChild(h('div', { class: 'botoes' },
      botao('Usar esse recorte', function () { prender(); fim(recorteQuadrado(im, st.cx, st.cy, base / st.zoom, 512).toDataURL('image/jpeg', 0.85)); }, 'principal'),
      botao('Centralizar', function () { st = { cx: W / 2, cy: H / 2, zoom: 1 }; zoom.value = 1; desenhar(); }),
      botao('Cancelar', function () { fim(null); })));
    if (dlg.addEventListener) dlg.addEventListener('close', function () { fim(null); }, { once: true });
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    desenhar(); cv.focus();
  }

  // ---------- cabeçalho ----------
  function souAdmin() { if (servidor) return !!servidor.admin; return !liga.organizador || liga.organizador === pessoa(); }
  function abasDoPerfil() {
    // quem só assiste: só a liga (jogos, tabela e jogadores) e o 3D; quem joga sozinho: o jogador dele e a liga; dono de time: o time todo
    var l = pref.modo === 'sozinho' ? ['inicio', 'jogador', 'jogos', 'noticias', 'jogadores']
      : pref.modo === 'assistir' ? ['inicio', 'jogos', 'noticias', 'jogadores']
      : ['inicio', 'elenco', 'treino', 'mercado', 'jogos', 'noticias', 'jogadores', 'clube', 'estadio', 'treinador'];
    if (souAdmin() && pref.modo !== 'assistir') l.push('gestao');
    return l;
  }
  function clubesDoSeletor() {
    if (souAdmin()) return liga.ordem.slice();
    var m = meusClubes(); return m.length ? m : [];
  }
  function montarTopo() {
    ABAS = abasDoPerfil().map(function (k) { return [k, NOMES_ABAS[k]]; });
    var sel = $('sel-clube'); sel.textContent = '';
    var lista = clubesDoSeletor();
    if (lista.length && lista.indexOf(pref.sigla) < 0) { pref.sigla = lista[0]; salvarPref(); }
    lista.forEach(function (s) {
      var c = liga.clubes[s];
      sel.appendChild(h('option', { value: s, selected: s === pref.sigla }, c.nome + (souAdmin() && c.dono ? ' • ' + c.dono : '')));
    });
    $('caixa-clube').hidden = !(pref.entrou && pref.modo === 'time' && lista.length > 1);
    var cv = $('escudo-topo'), ctx = cv.getContext('2d'), c = clube();
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!(ESC && ESC.desenharDoTime(ctx, cv.width, c.sigla)) && V) V.desenharEscudo(ctx, cv.width, c.cores, c.sigla);
    $('link-escudo').href = 'escudo.html?time=' + encodeURIComponent(c.sigla);
    $('in-pessoa').value = pessoa();
    var nav = $('abas'); nav.textContent = ''; nav.hidden = !pref.entrou;
    // layout aplicativo: no celular as 4 primeiras abas ficam na barra de baixo e o resto no "Mais"
    var barra = $('barra-abas'), mais = $('btn-mais-abas'), atualExtra = false;
    if (barra) { barra.hidden = !pref.entrou; barra.classList.remove('aberta'); document.body.classList.toggle('com-abas', !!pref.entrou); }
    // na barra de baixo ficam as 4 mais usadas (Início, Jogos, Escalação ou Meu jogador, Mercado); o resto vai pro "Mais"
    var PRIOR = ['inicio', 'jogos', 'elenco', 'jogador', 'mercado', 'noticias'];
    var naBarra = ABAS.map(function (a) { return a[0]; }).sort(function (x, y) { var px = PRIOR.indexOf(x), py = PRIOR.indexOf(y); return (px < 0 ? 99 : px) - (py < 0 ? 99 : py); }).slice(0, 4);
    ABAS.forEach(function (a, i) {
      var extra = ABAS.length > 5 && naBarra.indexOf(a[0]) < 0;
      if (extra && a[0] === abaAtual) atualExtra = true;
      var b = h('button', { type: 'button', role: 'tab', id: 'aba-' + a[0], 'aria-selected': a[0] === abaAtual ? 'true' : 'false', 'aria-controls': 'conteudo', class: extra ? 'aba-extra' : '', style: ABAS.length > 5 && !extra ? '--ordem:' + naBarra.indexOf(a[0]) : null,
                           tabindex: a[0] === abaAtual ? '0' : '-1', onclick: function () { irPara(a[0]); } },
                h('span', { class: 'ic', 'aria-hidden': 'true' }, a[0] === 'inicio' ? '🏠' : (ICONES[a[0]] || '•')), h('span', {}, a[1]));
      nav.appendChild(b);
    });
    if (mais) {
      mais.hidden = !(ABAS.length > 5); mais.setAttribute('aria-expanded', 'false'); mais.classList.toggle('tem-atual', atualExtra);
      mais.onclick = function () { var ab = !barra.classList.contains('aberta'); barra.classList.toggle('aberta', ab); mais.setAttribute('aria-expanded', ab ? 'true' : 'false'); };
    }
  }
  function irPara(aba, focar) {
    abaAtual = aba; lugarEscolhido = -1; selEsc = null;
    try { if (location.hash !== '#' + aba) history.replaceState(null, '', '#' + aba); } catch (e) { /* arquivo aberto direto: sem endereço da aba */ }
    render();
    if (focar !== false) $('conteudo').focus();
  }

  var abertos = {}; // quais partes dobradas estão abertas (some ao recarregar a página)
  function render() {
    if (precisaCodigo && !servidor) return telaCodigo('');
    var main = $('conteudo');
    if (oficialFora && !pref.treino) return telaOficialFora(main);
    if (!pref.entrou) { main.textContent = ''; $('abas').hidden = true; if ($('barra-abas')) $('barra-abas').hidden = true; document.body.classList.remove('com-abas'); $('caixa-clube').hidden = true; return telaEntrada(main); }
    montarTopo();
    if (abaAtual !== 'ajuda' && !ABAS.some(function (a) { return a[0] === abaAtual; })) abaAtual = 'inicio';
    main.textContent = '';
    main.setAttribute('aria-labelledby', abaAtual === 'ajuda' ? '' : 'aba-' + abaAtual);
    var f = TELAS[abaAtual] || TELAS.inicio;
    f(main);
    if (['inicio', 'elenco', 'jogos', 'jogadores', 'noticias'].indexOf(abaAtual) < 0) dobrar(main);
  }
  // deixa aberta só a primeira parte de cada aba; o resto vira botão que abre (pra caber na tela sem rolar)
  function dobrar(main) {
    var cartoes = [].filter.call(main.children, function (x) { return x.tagName === 'SECTION' && x.classList.contains('cartao') && x.firstChild && x.firstChild.tagName === 'H3'; });
    cartoes.forEach(function (c, i) {
      if (i === 0) return;
      var titulo = c.firstChild.textContent, chave = abaAtual + '|' + titulo;
      var d = h('details', { class: 'cartao dobra', open: !!abertos[chave] }, h('summary', {}, titulo));
      var corpo = h('div', { class: 'dobra-corpo' });
      c.removeChild(c.firstChild);
      while (c.firstChild) corpo.appendChild(c.firstChild);
      d.appendChild(corpo);
      d.addEventListener('toggle', function () { abertos[chave] = d.open; });
      c.parentNode.replaceChild(d, c);
    });
  }

  // =================== ENTRADA PASSO A PASSO ===================
  function telaEntrada(m) {
    var passo = pref.passoEntrada || 1, caixa = h('div', { class: 'entrada' });
    m.appendChild(caixa);
    var bol = h('div', { class: 'bolinhas', 'aria-hidden': 'true' }); for (var i = 1; i <= 3; i++) bol.appendChild(h('span', { class: i <= passo ? 'feita' : '' }));
    caixa.appendChild(bol);
    caixa.appendChild(h('p', { class: 'passo-n' }, 'Passo ' + passo + ' de 3'));
    function ir(n) { pref.passoEntrada = n; salvarPref(); render(); var f = m.querySelector('input, button'); if (f) f.focus(); }
    if (passo === 1) {
      caixa.appendChild(h('h2', {}, 'Quem é você?'));
      var nome = entrada('text', servidor ? servidor.pessoa : pessoa(), { maxlength: 40, autocomplete: 'nickname', id: 'in-nome-inicio', disabled: !!servidor });
      var insta = entrada('text', pref.insta ? '@' + pref.insta : '', { maxlength: 31, autocomplete: 'off', id: 'in-insta-entrada', placeholder: '@seuperfil', spellcheck: 'false' });
      caixa.appendChild(campo(servidor ? 'Seu nome na liga (vem da sua conta)' : 'Seu nome', nome));
      caixa.appendChild(campo('Seu @ do Instagram', insta));
      caixa.appendChild(botao('Continuar', function () {
        var a = String(insta.value || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
        if (!/^[A-Za-z0-9._]{1,30}$/.test(a)) return aviso('Põe o seu @ do Instagram (só letras, números, ponto e _).', true);
        if (!servidor && !definirPessoa(nome.value, true)) return;
        pref.insta = a; ir(2);
      }, 'principal grande'));
      return;
    }
    if (passo === 2) {
      var perfis = [liga.config.instaOrganizador || 'detto.galo', liga.config.instaLiga].filter(Boolean);
      caixa.appendChild(h('h2', {}, perfis.length > 1 ? 'Siga as duas páginas' : 'Siga a página'));
      caixa.appendChild(h('p', {}, 'As novidades, os jogos ao vivo e os resultados saem lá.'));
      perfis.forEach(function (u) {
        caixa.appendChild(h('a', { class: 'botao grande', href: 'https://www.instagram.com/' + encodeURIComponent(u) + '/', target: '_blank', rel: 'noopener noreferrer' }, 'Seguir @' + u));
      });
      var ck = h('input', { type: 'checkbox', id: 'ck-sigo' }), seg;
      caixa.appendChild(h('label', { class: 'linha', for: 'ck-sigo' }, ck, perfis.length > 1 ? 'Já sigo as duas' : 'Já sigo'));
      caixa.appendChild(seg = botao('Continuar', function () { if (ck.checked) ir(3); }, 'principal grande', { disabled: true }));
      ck.addEventListener('change', function () { seg.disabled = !ck.checked; });
      caixa.appendChild(botao('Voltar', function () { ir(1); }));
      return;
    }
    caixa.appendChild(h('h2', {}, 'Como você quer entrar?'));
    var box = h('div', { class: 'escolha-modo' });
    [['sozinho', 'Como jogador', 'Crie o seu jogador (pode ser o seu RP) e treine ele. Fica livre no mercado ou pede pra entrar num time.'],
     ['time', 'Com um time', 'Você vira o dono: escalação, treino, mercado, estádio e uniforme.'],
     ['assistir', 'Só assistindo', 'Jogos ao vivo e tabela, sem precisar criar nada.']].forEach(function (x) {
      box.appendChild(h('button', { type: 'button', class: pref.modo === x[0] ? 'principal' : '', id: 'modo-' + x[0], onclick: function () {
        pref.modo = x[0]; pref.entrou = true; pref.passoEntrada = 1; salvarPref();
        irPara(x[0] === 'sozinho' ? 'jogador' : 'inicio');
      } }, h('strong', {}, x[1]), h('span', {}, x[2])));
    });
    caixa.appendChild(box);
    caixa.appendChild(botao('Voltar', function () { ir(2); }));
  }
  // ---------- várias contas no mesmo aparelho (pra testar: dono, amigo, quem só assiste) ----------
  var CHAVE_CONTAS = 'ligaHubLab.contas';
  function lerContas() { try { var c = JSON.parse(localStorage.getItem(CHAVE_CONTAS) || '{}'); return c && typeof c === 'object' ? c : {}; } catch (e) { return {}; } }
  function guardarContas(c) { try { localStorage.setItem(CHAVE_CONTAS, JSON.stringify(c)); } catch (e) { /* sem acesso */ } }
  function entrarNaConta(nome) {
    var contas = lerContas(), atual = pessoa();
    if (atual) contas[atual] = JSON.parse(JSON.stringify(pref));
    if (nome && contas[nome]) { pref = JSON.parse(JSON.stringify(contas[nome])); }
    else { pref = { contraste: pref.contraste, textoGrande: pref.textoGrande, passoEntrada: 1 }; }
    if (!pref.sigla || !liga.clubes[pref.sigla]) pref.sigla = liga.ordem[0];
    guardarContas(contas); salvarPref(); lugarEscolhido = -1;
    var dlg = $('dlg-jogador'); if (dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
    $('menu').open = false; abaAtual = 'inicio'; render();
    aviso(nome && pessoa() ? 'Agora você está na conta de ' + pessoa() + '.' : 'Conta nova: diga o nome dela.');
  }
  function telaContas() {
    $('menu').open = false;
    if (servidor) { sairDoServidor(); return; } // liga oficial: sai daqui e mostra os botões de Google, Discord e código
    var contas = lerContas(), atual = pessoa(), dlg = $('dlg-jogador'), corpo = $('dlg-corpo');
    if (atual) contas[atual] = pref;
    corpo.textContent = '';
    corpo.appendChild(h('h2', { id: 'dlg-titulo' }, 'Entrar com outra conta'));
    corpo.appendChild(h('p', { class: 'ajuda' }, 'Pra testar: cada conta tem o seu nome e o seu jeito de entrar (dono de time, jogador ou só assistindo), na mesma liga deste aparelho. Você troca quando quiser, e nada de uma conta se perde.'));
    var lista = h('div', { class: 'pilha' }), nomes = Object.keys(contas);
    nomes.forEach(function (n) {
      var c = contas[n] || {}, modo = { time: 'dono de time', sozinho: 'jogador', assistir: 'só assistindo' }[c.modo] || 'ainda não escolheu';
      lista.appendChild(h('div', { class: 'botoes' }, h('span', {}, h('strong', {}, n), ' • ' + modo + (n === atual ? ' (é esta)' : '')),
        n === atual ? null : botao('Entrar', function () { entrarNaConta(n); }, 'principal')));
    });
    if (nomes.length) corpo.appendChild(lista);
    corpo.appendChild(h('div', { class: 'botoes' },
      botao('Criar conta nova', function () { entrarNaConta(''); }, nomes.length ? '' : 'principal'),
      botao('Fechar', function () { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); })));
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
  }
  function trocarPerfil() { pref.entrou = false; pref.passoEntrada = 3; salvarPref(); $('menu').open = false; render(); }

  // =================== INÍCIO (limpo, estilo telão) ===================
  var ICONES = { elenco: '⚽', treino: '🏋', mercado: '💰', jogos: '📅', jogadores: '🥇', clube: '🛡', estadio: '🏟', treinador: '💼', jogador: '👤', gestao: '⚙', noticias: '📰' };
  function escudoCanvas(sigla, tam) {
    var c = liga.clubes[sigla], cv = h('canvas', { width: tam || 96, height: tam || 96, 'aria-hidden': 'true' }), ctx = cv.getContext('2d');
    if (!(ESC && ESC.desenharDoTime(ctx, cv.width, sigla)) && V && c) V.desenharEscudo(ctx, cv.width, c.cores, sigla);
    return cv;
  }
  function confronto(j) {
    var casa = liga.clubes[j.casa], fora = liga.clubes[j.fora];
    return h('div', { class: 'confronto', role: 'group', 'aria-label': casa.nome + ' contra ' + fora.nome },
      h('div', {}, escudoCanvas(j.casa), h('div', { class: 'time' }, casa.sigla), h('div', { class: 'ajuda' }, casa.nome)),
      h('div', { class: 'x', 'aria-hidden': 'true' }, j.placar ? j.placar[0] + ' x ' + j.placar[1] : 'x'),
      h('div', {}, escudoCanvas(j.fora), h('div', { class: 'time' }, fora.sigla), h('div', { class: 'ajuda' }, fora.nome)));
  }
  // o botão diz o que vai acontecer: esperar o horário, entrar ao vivo ou ver a reprise
  function botaoAssistir(j, cls) {
    var est = G.estadoHorario ? G.estadoHorario(liga, j) : (j.placar ? 'encerrado' : 'livre');
    var livre = !servidor && liga.config.livre && !j.placar;
    var txt = livre ? 'Jogar agora em 3D' : est === 'aovivo' ? '🔴 Ao vivo agora' : est === 'encerrado' ? 'Ver a reprise' : est === 'antes' ? 'Assistir (começa ' + G.horaLocal(j.inicio, liga.config.fuso) + ')' : 'Assistir em 3D';
    return h('a', { class: 'botao ' + (est === 'aovivo' ? 'principal ' : '') + (cls || ''), href: 'index.html?ligaJogo=' + encodeURIComponent(j.id) + (servidor ? '&oficial=1' : '&treino=1') + (livre ? '&autoplay=1' : '') }, txt);
  }
  // faixa de chamada do layout aplicativo: o selo, o nome e os dois botões que mais se usa
  function bannerApp(m, modo) {
    var temTime = souAdmin() || meusClubes().length;
    var prim = modo === 'sozinho' ? ['Meu jogador', 'jogador'] : modo === 'assistir' ? ['Ver jogos', 'jogos'] : temTime ? ['Montar meu time', 'elenco'] : ['Criar meu time', 'inicio'];
    var sub = modo === 'assistir' ? 'Jogos em 3D com narração, tabela, artilharia e notícias.' : 'Monte seu time ou seu jogador, jogue em 3D e acompanhe a narração ao vivo.';
    var bts = h('div', { class: 'botoes' });
    if (prim[1] !== 'inicio') bts.appendChild(botao(prim[0], function () { irPara(prim[1]); }, 'principal'));
    if (prim[1] !== 'jogos') bts.appendChild(botao('Ver jogos', function () { irPara('jogos'); }, 'vazado'));
    m.appendChild(h('section', { class: 'banner-app', 'aria-labelledby': 't-banner' },
      h('img', { src: 'simbolo/selo-128.png', alt: '', width: 128, height: 128 }),
      h('p', { class: 'marca-app' }, 'LIGA HUBLAB RP', h('span', { class: 'selo-modo ' + (servidor ? 'oficial' : 'treino') }, servidor ? 'Liga oficial' : 'Liga de treino')),
      h('h2', { id: 't-banner' }, 'O campeonato do RP'), h('p', { class: 'sub' }, sub), bts));
    if (!servidor) m.appendChild(avisoTreino());
  }
  // liga de treino: opcional, só neste aparelho, não vale ponto. A principal é a oficial.
  function avisoTreino() {
    return h('section', { class: 'cartao aviso-treino', 'aria-labelledby': 't-treino' },
      h('h3', { id: 't-treino' }, 'Você está na sua liga de treino'),
      h('p', {}, 'Ela fica só neste aparelho, pra você simular e testar o time à vontade. Nada daqui vale ponto nem conta no ranking.'),
      h('div', { class: 'botoes' }, botao('Voltar pra liga oficial', irOficial, 'principal')));
  }
  function cartaoIrTreino() {
    return cartao('Quer só treinar?', h('p', {}, 'A liga de treino é sua, fica só neste aparelho e não vale ponto. Dá pra simular jogos e testar o time à vontade.'),
      h('div', { class: 'botoes' }, botao('Abrir minha liga de treino', irTreino)));
  }
  function irTreino() { pref.treino = true; salvarPref(); try { $('menu').open = false; } catch (e) { /* ok */ } location.reload(); }
  function irOficial() { pref.treino = false; salvarPref(); try { $('menu').open = false; } catch (e) { /* ok */ } location.reload(); }
  // a liga oficial não respondeu: explica e oferece a de treino
  function telaOficialFora(m) {
    m.textContent = ''; $('abas').hidden = true; if ($('barra-abas')) $('barra-abas').hidden = true; document.body.classList.remove('com-abas'); $('caixa-clube').hidden = true;
    m.appendChild(h('section', { class: 'banner-app', 'aria-labelledby': 't-oficial' },
      h('img', { src: 'simbolo/selo-128.png', alt: '', width: 128, height: 128 }),
      h('p', { class: 'marca-app' }, 'LIGA HUBLAB RP', h('span', { class: 'selo-modo oficial' }, 'Liga oficial')),
      h('h2', { id: 't-oficial' }, 'O campeonato do RP'),
      h('p', { class: 'sub' }, 'Jogos com dia e hora marcados, que valem ponto e ranking. Cada pessoa tem a sua conta, com o progresso salvo, como num modo carreira.')));
    m.appendChild(cartao('A liga oficial está abrindo',
      h('p', {}, BASE_OFICIAL ? 'Não deu pra falar com o servidor da liga agora. Tente de novo daqui a pouco.' : 'O servidor da liga oficial ainda não está ligado aqui no site. Assim que estiver, você entra com a sua conta nesta mesma página.'),
      h('div', { class: 'botoes' }, botao('Tentar de novo', function () { location.reload(); }))));
    m.appendChild(cartaoIrTreino());
  }
  // linha curta embaixo do nome de cada cartão (o que tem de novo ali)
  function estadoDaAba(k) {
    try {
      var c = clube(), mj;
      if (k === 'jogos') {
        var vivo = (liga.jogos || []).concat(G.jogosTorneios ? G.jogosTorneios(liga) : []).filter(function (j) { return G.estadoHorario && G.estadoHorario(liga, j) === 'aovivo'; })[0];
        if (vivo) return [liga.clubes[vivo.casa].sigla + ' x ' + liga.clubes[vivo.fora].sigla + ' • ao vivo', 'vivo'];
        var p = G.proximaRodada(liga)[0];
        return p ? [liga.clubes[p.casa].sigla + ' x ' + liga.clubes[p.fora].sigla + ' • ' + G.horaLocal(p.inicio, liga.config.fuso)] : ['Temporada encerrada'];
      }
      if (k === 'elenco' && c) return [(c.formacao || '') + ' • ' + c.elenco.length + ' jogadores', 'ouro'];
      if (k === 'treino' && c) return [G.pontosTreino(liga, c) + ' treinos sobrando'];
      if (k === 'mercado' && c) { var n = (liga.propostas || []).filter(function (p) { return p.para === c.sigla && p.status === 'pendente' && !p.aceiteClube; }).length; return [n ? n + (n > 1 ? ' propostas chegando' : ' proposta chegando') : 'Livres e anúncios', n ? 'ouro' : '']; }
      if (k === 'noticias') { var q = (liga.noticias || []).length; return [q ? q + ' notícias' : 'Sem notícias ainda']; }
      if (k === 'jogadores') { var est = G.estatisticasJogadores ? G.estatisticasJogadores(liga) : null, art = est && est.artilharia && est.artilharia[0]; return [art ? 'Artilheiro: ' + art.nome + ', ' + art.gols : 'Artilharia e assistências']; }
      if (k === 'clube' && c) return [c.nome];
      if (k === 'estadio') return ['Arquibancada, gramado e entorno'];
      if (k === 'treinador' && c) return ['Caixa ' + dinheiro(c.caixa)];
      if (k === 'jogador') { mj = pessoa() && G.meuJogador(liga, pessoa()); return [mj ? mj.j.nome + ' • overall ' + G.geral(mj.j) : 'Crie o seu jogador', mj ? '' : 'ouro']; }
      if (k === 'gestao') return ['Rodadas, regras e times'];
      if (k === 'ajuda') return ['Passo a passo'];
    } catch (e) { /* cartão sem linha */ }
    return [''];
  }
  function telaInicio(m) {
    var modo = pref.modo || 'time';
    bannerApp(m, modo);
    var nots = (liga.noticias || []).slice(-10).reverse();
    if (nots.length) {
      var rolo = h('div', { class: 'rolo', 'aria-hidden': 'true' });
      nots.forEach(function (n) { rolo.appendChild(h('span', {}, n.texto)); });
      m.appendChild(h('div', { class: 'ticker', role: 'region', 'aria-label': 'Notícias da liga' }, rolo, h('span', { class: 'sr-only' }, 'Últimas notícias: ' + nots.map(function (n) { return n.texto; }).join('. '))));
    }
    m.appendChild(h('h2', { class: 'sr-only' }, 'Início'));
    var pilha = h('div', { class: 'pilha' }); m.appendChild(pilha);
    if (modo === 'sozinho') heroJogador(pilha); else if (modo === 'assistir') heroAssistir(pilha); else heroTime(pilha);
    var pend = blocoPendencias(true); if (pend) pilha.appendChild(pend);
    var lad = h('div', { class: 'cartoes-app' });
    if (temAoVivo) lad.appendChild(h('a', { class: 'botao principal', href: 'assistir', style: 'min-height:7rem;flex-direction:column;justify-content:center;font-weight:700;border-radius:.8rem' }, h('span', { class: 'ic', 'aria-hidden': 'true' }, '🔴'), 'Ao vivo agora'));
    ABAS.slice(1).forEach(function (x) {
      var e = estadoDaAba(x[0]);
      lad.appendChild(h('button', { type: 'button', onclick: function () { irPara(x[0]); } }, h('span', { class: 'ic', 'aria-hidden': 'true' }, ICONES[x[0]] || '•'),
        h('span', { class: 'tit' }, x[1]), e[0] ? h('span', { class: 'estado ' + (e[1] || '') }, e[0]) : null));
    });
    m.appendChild(lad);
  }
  function heroTime(pilha) {
    if (!souAdmin() && !meusClubes().length) { pilha.appendChild(cartaoCriarTime()); return; }
    var c = clube(), r = resumo();
    var prox = G.proximaRodada(liga).filter(function (j) { return j.casa === c.sigla || j.fora === c.sigla; })[0];
    var tab = G.tabela(liga), pos = 0; tab.forEach(function (t, i) { if (t.sigla === c.sigla) pos = i + 1; });
    var hero = h('section', { class: 'hero', 'aria-labelledby': 't-hero' }, h('p', { class: 'rotulo', id: 't-hero' }, prox ? 'Próximo jogo do ' + c.nome + ' • rodada ' + prox.rodada : c.acesso ? c.nome + ': na fila da liga de acesso' : c.nome + ': temporada encerrada'));
    if (c.acesso && !prox) hero.appendChild(h('p', {}, 'O seu time já é seu: monte o elenco, o uniforme e o escudo. Ele joga a próxima disputa que a organização montar (liga de acesso ou Série B).'));
    if (prox) {
      hero.appendChild(confronto(prox));
      hero.appendChild(h('p', { style: 'text-align:center;margin:0' }, G.horaLocal(prox.inicio, liga.config.fuso)));
      hero.appendChild(h('div', { class: 'botoes', style: 'justify-content:center' }, botaoAssistir(prox, 'principal')));
    }
    hero.appendChild(h('div', { class: 'chips' },
      pos ? h('span', { class: 'chip' }, h('b', {}, pos + 'º'), ' lugar') : null, pos ? h('span', { class: 'chip' }, h('b', {}, String(tab[pos - 1].pts)), ' pontos') : null,
      h('span', { class: 'chip' }, 'Caixa ', h('b', {}, dinheiro(c.caixa))), h('span', { class: 'chip' }, h('b', {}, String(G.pontosTreino(liga, c))), ' treinos sobrando')));
    var ul = h('ul', {});
    G.metas(liga, c.sigla).forEach(function (mt) { ul.appendChild(h('li', {}, h('span', { class: 'pill ' + (mt.ok ? 'ok' : 'ruim') }, mt.ok ? 'em dia' : 'atrasada'), ' ' + mt.texto + ': ' + mt.atual)); });
    hero.appendChild(h('details', {}, h('summary', {}, 'Metas da diretoria e folha (' + dinheiro(r.folha) + ' por rodada)'), ul));
    pilha.appendChild(hero);
  }
  function heroJogador(pilha) {
    var p = pessoa(), mj = p && G.meuJogador(liga, p);
    var hero = h('section', { class: 'hero', 'aria-labelledby': 't-hero' }, h('p', { class: 'rotulo', id: 't-hero' }, 'Seu jogador'));
    if (!mj) {
      hero.appendChild(h('p', {}, 'Você ainda não criou o seu jogador. Leva um minuto: nome, posição e o visual.'));
      hero.appendChild(botao('Criar meu jogador', function () { irPara('jogador'); }, 'principal grande'));
      pilha.appendChild(hero); return;
    }
    var j = mj.j, c = mj.c, cv = h('canvas', { width: 128, height: 128, class: 'rosto', role: 'img', 'aria-label': 'Rosto do seu jogador' });
    desenharRostoEm(cv, j, c ? c.cores.primaria : '#334155');
    hero.appendChild(h('div', { class: 'ficha' }, cv, h('div', {},
      h('p', { class: 'grande', style: 'margin:0' }, j.nome), h('p', { style: 'margin:.2rem 0' }, 'Overall ', ovrBadge(G.geral(j), 'natural'), ' • nº ' + j.numero),
      h('p', { style: 'margin:0' }, c ? 'Joga no ' + c.nome + '.' : 'Sem time: livre no mercado.'))));
    var prox = c && G.proximaRodada(liga).filter(function (x) { return x.casa === c.sigla || x.fora === c.sigla; })[0];
    if (prox) { hero.appendChild(confronto(prox)); hero.appendChild(h('div', { class: 'botoes', style: 'justify-content:center' }, botaoAssistir(prox))); }
    hero.appendChild(botao('Treinar meu jogador', function () { irPara('jogador'); }, 'principal grande'));
    pilha.appendChild(hero);
  }
  function heroAssistir(pilha) {
    var prox = G.proximaRodada(liga);
    var hero = h('section', { class: 'hero', 'aria-labelledby': 't-hero' }, h('p', { class: 'rotulo', id: 't-hero' }, prox.length ? 'Rodada ' + prox[0].rodada : 'Temporada encerrada'));
    if (temAoVivo) hero.appendChild(h('a', { class: 'botao principal grande', href: 'assistir' }, '🔴 Ver o jogo ao vivo'));
    prox.slice(0, 4).forEach(function (j) { hero.appendChild(confronto(j)); hero.appendChild(h('div', { class: 'botoes', style: 'justify-content:center' }, h('span', { class: 'ajuda' }, G.horaLocal(j.inicio, liga.config.fuso)), botaoAssistir(j))); });
    var tab = G.tabela(liga).slice(0, 3);
    hero.appendChild(h('div', { class: 'chips' }, tab.map(function (t, i) { return h('span', { class: 'chip' }, h('b', {}, (i + 1) + 'º'), ' ' + t.nome + ', ' + t.pts + ' pts'); })));
    pilha.appendChild(hero);
  }
  // os três jeitos de entrar na liga
  function cartaoModos() {
    var modos = [
      ['sozinho', 'Jogar sozinho', 'Crie o seu jogador (pode ser o seu RP, até de anime). Fica livre no mercado pra alguém contratar, ou já pede pra entrar num time.'],
      ['time', 'Criar ou pegar um time', 'Você vira o gestor. Pra inscrever um time precisa trazer pelo menos ' + (liga.config.minimoJogadoresReais || 5) + ' jogadores de verdade; o resto do elenco vem gerado.'],
      ['assistir', 'Só assistir', 'Veja os jogos no simulador 3D aqui no site ou na live, e acompanhe a tabela.']
    ];
    var box = h('div', { class: 'modos' });
    modos.forEach(function (x) {
      box.appendChild(h('div', { class: 'modo' + (pref.modo === x[0] ? ' escolhido' : '') },
        h('strong', {}, x[1]), h('p', {}, x[2]),
        botao(pref.modo === x[0] ? 'Escolhido' : 'Quero esse', function () {
          pref.modo = x[0]; salvarPref();
          if (x[0] === 'sozinho') irPara('jogador'); else if (x[0] === 'assistir') irPara('jogos'); else render();
        }, pref.modo === x[0] ? 'principal' : '', { 'aria-pressed': pref.modo === x[0] ? 'true' : 'false' })));
    });
    return cartao('Como você quer entrar?', box,
      pref.modo === 'assistir' ? h('div', { class: 'botoes' }, h('a', { class: 'botao principal', href: 'index.html' }, 'Abrir o simulador 3D')) : null);
  }
  // criar time pela regra (gestor + jogadores de verdade). Na 1ª liga (de teste) os times já existem e são passados pelos donos.
  // na liga oficial, quem não organiza pede o time; quem organiza analisa e aprova
  function cartaoPedirTime() {
    var p = pessoa(), meus = meusClubes();
    if (meus.length) return cartao('Seu time', h('p', {}, 'Você já cuida do ' + liga.clubes[meus[0]].nome + '.'), cartaoLinkTime(meus[0]));
    var meus_ped = (liga.pedidosTime || []).filter(function (x) { return x.dono === p; }), ultimo = meus_ped[meus_ped.length - 1];
    if (ultimo && ultimo.status === 'pendente') return cartao('Pedido de time enviado',
      h('p', {}, 'Você pediu o ' + (liga.clubes[ultimo.clube] ? liga.clubes[ultimo.clube].nome : ultimo.clube) + (ultimo.nome ? ' pra virar ' + ultimo.nome : '') + '. Quem organiza a liga analisa e responde aqui.'));
    var vagas = G.timesVagos ? G.timesVagos(liga) : [];
    if (!vagas.length) return cartao('Pedir um time', h('p', {}, 'Nenhum time vago agora. Você pode criar o seu jogador e entrar num time que já existe.'));
    var vaga = selecao(vagas.map(function (s) { return [s, liga.clubes[s].nome]; }), vagas[0]);
    var nome = entrada('text', '', { maxlength: 40, placeholder: 'Deixe vazio pra manter' }), insta = entrada('text', '', { maxlength: 31, placeholder: '@dotime' });
    var cidade = entrada('text', '', { maxlength: 40 }), msg = entrada('text', '', { maxlength: 200, placeholder: 'Ex.: tenho 5 amigos pra jogar' });
    return cartao('Pedir um time',
      ultimo && ultimo.status === 'recusado' ? h('p', { class: 'ajuda' }, 'O seu último pedido não foi aprovado. Pode pedir de novo.') : null,
      h('p', { class: 'ajuda' }, 'Escolha uma vaga e conte do seu time. Quem organiza a liga analisa e, aprovando, o time passa pra você (com o nome novo, se quiser). Os jogadores entram depois, pelo link de convite do time.'),
      h('div', { class: 'campos' }, campo('Vaga', vaga), campo('Nome do time', nome), campo('@ do time (ou o seu)', insta), campo('Cidade', cidade)),
      h('div', { class: 'campos' }, campo('Recado pra quem organiza', msg)),
      h('div', { class: 'botoes' }, botao('Mandar pedido', function () {
        acao(G.pedirTime(liga, p, vaga.value, { nome: nome.value, insta: insta.value, cidade: cidade.value, mensagem: msg.value }), 'Pedido enviado. Quem organiza a liga analisa e responde aqui.');
      }, 'principal')));
  }
  function cartaoCriarTime() {
    if (servidor && !servidor.admin) return cartaoPedirTime();
    var min = liga.config.minimoJogadoresReais || 5;
    if (liga.config.ligaDeTeste) {
      return cartao('Criar ou pegar um time',
        h('p', {}, 'Nesta primeira liga, de teste, os 8 times já estão prontos. Quem organiza passa um time pra você (em Treinador e dono, "Passar o time") e aí você já é o gestor.'),
        h('p', { class: 'ajuda' }, 'Da próxima liga em diante, pra inscrever um time vai precisar de um gestor e de pelo menos ' + min + ' jogadores de verdade, cada um com o @ e a autorização dele. O resto do elenco vem gerado.'));
    }
    var livres = liga.ordem.filter(function (s) { return !liga.clubes[s].dono; });
    if (!livres.length) return cartao('Criar ou pegar um time', h('p', {}, 'Todos os times já têm gestor. Fale com quem organiza a liga.'));
    var vaga = selecao(livres.map(function (s) { return [s, liga.clubes[s].nome + ' (gerado)']; }), livres[0]);
    var nome = entrada('text', '', { maxlength: 40 }), insta = entrada('text', '', { maxlength: 31, placeholder: '@dotime' }), cidade = entrada('text', '', { maxlength: 40 });
    var linhas = h('div', { class: 'reais' }), lista = [];
    function novaLinha() {
      var n = entrada('text', '', { maxlength: 30, 'aria-label': 'Nome do jogador ' + (lista.length + 1) });
      var i = entrada('text', '', { maxlength: 31, placeholder: '@', 'aria-label': '@ do jogador ' + (lista.length + 1) });
      var q = selecao(Sim.POSICOES.map(function (x) { return [x, NOME_POS[x]]; }), 'MEI', { 'aria-label': 'Posição do jogador ' + (lista.length + 1) });
      var ok = h('input', { type: 'checkbox', 'aria-label': 'Jogador ' + (lista.length + 1) + ' autorizou' });
      lista.push({ n: n, i: i, q: q, ok: ok });
      linhas.appendChild(h('div', { class: 'campos' }, campo('Jogador ' + lista.length, n), campo('@', i), campo('Posição', q), h('label', { class: 'linha' }, ok, 'Ele autorizou')));
    }
    for (var k = 0; k < min; k++) novaLinha();
    return cartao('Criar meu time',
      h('p', { class: 'ajuda' }, 'Seu time entra no lugar de um time gerado, sem mudar tabela nem calendário. Precisa de pelo menos ' + min + ' jogadores de verdade, cada um com o @ dele e autorização pra usar o nome.'),
      h('div', { class: 'campos' }, campo('Vaga', vaga), campo('Nome do time', nome), campo('@ do time', insta), campo('Cidade', cidade)),
      h('h3', {}, 'Jogadores de verdade'), linhas,
      h('div', { class: 'botoes' }, botao('Mais um jogador', function () { novaLinha(); }),
        botao('Inscrever o time', function () {
          if (!pessoa()) return aviso('Diga seu nome primeiro: você vai ser o gestor.', true);
          var jog = lista.filter(function (x) { return x.n.value.trim() || x.i.value.trim(); }).map(function (x) { return { nome: x.n.value, insta: x.i.value, pos: x.q.value, consentimento: x.ok.checked }; });
          var r = G.substituirTime(liga, vaga.value, { gestor: pessoa(), dono: pessoa(), nome: nome.value, insta: insta.value, cidade: cidade.value, jogadores: jog });
          if (acao(r, function () { return 'Time inscrito! Você é o gestor.'; })) { pref.sigla = vaga.value; salvarPref(); render(); }
        }, 'principal')));
  }
  function definirPessoa(nome, semRender) {
    if (servidor) { $('in-pessoa').value = servidor.pessoa; aviso('Na liga oficial, o seu nome é o da sua conta: ' + servidor.pessoa + '.', true); return false; }
    nome = String(nome || '').replace(/[<>]/g, '').trim().slice(0, 40);
    if (nome.length < 2) { aviso('Põe pelo menos 2 letras no nome.', true); return false; }
    var antes = pessoa(); pref.dono = nome; salvarPref();
    if (!antes && liga.ordem.every(function (s) { return !liga.clubes[s].dono; })) {
      liga.ordem.forEach(function (s) { liga.clubes[s].dono = nome; });
      liga.organizador = nome; delete liga.novaNoPainel; salvar();
      aviso('Pronto, ' + nome + '. Você organiza esta liga e os 8 times estão no seu nome.');
    } else {
      if (!liga.organizador && antes && liga.ordem.some(function (s) { return liga.clubes[s].dono === antes; })) { liga.organizador = nome; }
      liga.ordem.forEach(function (s) { if (antes && liga.clubes[s].dono === antes) liga.clubes[s].dono = nome; });
      if (antes) liga.ordem.map(function (s) { return liga.clubes[s].elenco; }).concat([liga.livres]).forEach(function (l) { l.forEach(function (j) { if (j.pessoa && j.dono === antes) j.dono = nome; }); });
      if (liga.organizador === antes) liga.organizador = nome;
      salvar(); aviso('Agora você é ' + nome + '.');
    }
    if (!semRender) render();
    return true;
  }
  function blocoPendencias(soSeTiver) {
    var p = pessoa(), box = cartao('Esperando sua resposta'), algo = false;
    if (!p) { if (soSeTiver) return null; box.appendChild(h('p', {}, 'Diga seu nome no menu pra ver o que espera por você.')); return box; }
    var pend = G.pendenciasDe(liga, p);
    if (servidor && servidor.admin) (liga.pedidosTime || []).filter(function (x) { return x.status === 'pendente'; }).forEach(function (x) {
      algo = true;
      box.appendChild(h('div', { class: 'botoes' }, h('span', {}, x.dono + ' pediu o ' + (liga.clubes[x.clube] ? liga.clubes[x.clube].nome : x.clube) + (x.nome ? ' pra virar ' + x.nome : '') + '.'),
        abaAtual === 'gestao' ? null : botao('Ver o pedido', function () { irPara('gestao'); }, 'principal')));
    });
    (pend.fichas || []).forEach(function (x) {
      algo = true;
      box.appendChild(h('div', { class: 'botoes' }, h('span', {}, 'O treinador do ' + liga.clubes[x.clube].nome + ' passou uma ficha pra ' + x.nome + ': ' + (x.ficha.atr ? 'treinar ' + NOME_ATR[x.ficha.atr] : 'aprender a jogar de ' + NOME_POS[x.ficha.pos]) + '. Cumprindo, você ganha confiança com ele.'),
        abaAtual === 'jogador' ? null : botao('Treinar agora', function () { irPara('jogador'); }, 'principal')));
    });
    (pend.numeros || []).forEach(function (x) {
      algo = true;
      var c = liga.clubes[x.clube], extra = function (v) { return v ? (v > 0 ? ' e ' + dinheiro(v) + ' a mais' : ' e ' + dinheiro(-v) + ' a menos') + ' de salário por rodada' : ''; };
      if (x.contraSalario !== null && x.donoJogador !== p) {
        box.appendChild(h('div', { class: 'botoes' }, h('span', {}, x.nome + ' topa vestir a ' + x.numero + ' no ' + c.nome + ' se o salário mudar' + (extra(x.contraSalario) || ' (sem mudança)') + '.'),
          botao('Fechar', function () { acao(G.responderNumero(liga, p, x.id, true), function (r) { return r.feito ? 'Fechado: ' + x.nome + ' com a ' + x.numero + '.' : 'Falta o outro jogador topar.'; }); }, 'principal'),
          botao('Não', function () { acao(G.responderNumero(liga, p, x.id, false), 'Conversa encerrada.'); })));
        return;
      }
      var meu = x.donoJogador === p, contra = entrada('number', '', { step: 500, 'aria-label': 'Salário a mais que você pede, por rodada', style: 'width:9rem', placeholder: 'ex.: 2000' });
      box.appendChild(h('div', { class: 'botoes' }, h('span', {}, meu
          ? 'O ' + c.nome + ' quer que ' + x.nome + ' vista a ' + x.numero + extra(x.salarioExtra) + (x.outroNome ? ' (a ' + x.numero + ' hoje é de ' + x.outroNome + ', que também precisa topar)' : '') + '. Topa?'
          : 'O ' + c.nome + ' quer dar a sua ' + x.numero + ' pra ' + x.nome + '. Você fica com a ' + x.de + '. Topa?'),
        botao('Topo', function () { acao(G.responderNumero(liga, p, x.id, true), function (r) { return r.feito ? 'Fechado! Número trocado.' : 'Você topou. Falta a outra parte.'; }); }, 'principal'),
        meu ? campo('Pedir outro salário', contra) : null,
        meu ? botao('Pedir esse salário', function () { if (contra.value === '') return aviso('Escreva quanto a mais (ou a menos) por rodada.', true); acao(G.responderNumero(liga, p, x.id, false, +contra.value), 'Pedido enviado pro dono do time.'); }) : null,
        botao('Não topo', function () { acao(G.responderNumero(liga, p, x.id, false), 'Você recusou.'); })));
    });
    pend.entradas.forEach(function (x) {
      algo = true;
      var cx = liga.clubes[x.clube], lugar = x.noLugarDe ? cx.elenco.filter(function (y) { return y.id === x.noLugarDe; })[0] : null;
      var cheio = cx.elenco.length >= G.LIMITE_ELENCO, sai = null;
      if (!lugar && cheio) sai = selecao([['', 'Quem sai pra abrir a vaga?']].concat(cx.elenco.filter(function (y) { return !y.pessoa || y.dono === cx.dono; })
        .map(function (y) { return [y.id, y.nome + ' (' + y.pos + ', ' + G.geral(y) + ')']; })), '');
      box.appendChild(h('div', { class: 'botoes' }, h('span', {}, x.nome + ' (' + (x.pos || '') + ', de ' + x.dono + ') quer entrar no ' + cx.nome +
          (lugar ? ', no lugar de ' + lugar.nome + ' (ele fica sem clube).' : cheio ? '. O elenco está com ' + G.LIMITE_ELENCO + ': alguém tem que sair.' : '.')),
        sai ? campo('Rescindir com', sai) : null,
        botao('Deixar entrar', function () {
          if (sai && !sai.value) return aviso('Escolha quem sai pra abrir a vaga.', true);
          acao(G.responderEntrada(liga, x.clube, x.id, true, sai ? sai.value : undefined), function (r) { return x.nome + ' entrou no time.' + (r.saiu ? ' ' + r.saiu + ' ficou sem clube.' : ''); });
        }, 'principal'),
        botao('Não deixar', function () { acao(G.responderEntrada(liga, x.clube, x.id, false), 'Pedido recusado.'); })));
    });
    pend.propostasPeloMeuJogador.forEach(function (x) {
      algo = true;
      box.appendChild(h('div', { class: 'botoes' }, h('span', {}, 'O ' + liga.clubes[x.de].nome + ' quer o seu jogador ' + x.nome + ' (' + (x.tipo === 'emprestimo' ? 'empréstimo' : 'compra') + ', ' + dinheiro(x.valor) + ' pro clube dele). Você topa ir?'),
        botao('Topo ir', function () { acao(G.responderComoJogador(liga, p, x.id, true), function (r) { return r.proposta && r.proposta.status === 'concluida' ? 'Fechado!' : 'Você topou. Falta o clube aceitar.'; }); }, 'principal'),
        botao('Não vou', function () { acao(G.responderComoJogador(liga, p, x.id, false), 'Você recusou.'); })));
    });
    var meus = meusClubes();
    (liga.propostas || []).filter(function (x) { return x.status === 'pendente' && meus.indexOf(x.para) >= 0 && !x.aceiteClube; }).forEach(function (x) {
      algo = true;
      box.appendChild(h('div', { class: 'botoes' }, h('span', {}, 'O ' + liga.clubes[x.de].nome + ' oferece ' + dinheiro(x.valor) + ' por ' + x.nome + ' (' + liga.clubes[x.para].sigla + ', ' + (x.tipo === 'emprestimo' ? 'empréstimo' : 'compra') + ')' + (x.precisaJogador ? '. O jogador também precisa topar.' : '.')),
        botao('Aceitar', function () { acao(G.responderProposta(liga, x.para, x.id, true), 'Proposta aceita.'); }, 'principal'),
        botao('Recusar', function () { acao(G.responderProposta(liga, x.para, x.id, false), 'Proposta recusada.'); })));
    });
    if (!algo) { if (soSeTiver) return null; box.appendChild(h('p', {}, 'Nada esperando por você agora.')); }
    return box;
  }
  // =================== ELENCO E ESCALAÇÃO ===================
  // escalação estilo futebol de botão: arraste o botão (ou toque num e depois no outro) pra trocar; banco do lado
  var selEsc = null; // { tipo: 'lugar'|'reserva', i|id }
  function corTexto(hex) { var n = parseInt(String(hex || '#000').slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#111' : '#fff'; }
  function disco(j, c, tam) {
    var d = h('span', { class: 'disco', 'aria-hidden': 'true', style: 'background:' + c.cores.primaria + ';border-color:' + c.cores.secundaria + ';color:' + corTexto(c.cores.primaria) }, String(j.numero || ''));
    if (j.img) { d.style.backgroundImage = 'url(' + j.img + ')'; d.style.backgroundSize = 'cover'; d.style.backgroundPosition = 'center'; d.textContent = ''; }
    return d;
  }
  function telaElenco(m) {
    var c = clube(), r = resumo(), n = liga.config.jogadoresPorTime, pode = podeMexer(), fun = c.funcoes || {};
    m.appendChild(h('h2', { class: 'sr-only' }, 'Escalação'));
    aviseSemPermissao(m);
    var forms = Object.keys(Sim.FORMACOES).filter(function (f) { return Sim.FORMACOES[f].length === n; });
    var esc = G.escalacaoAtual(liga, c.sigla) || [], ids = esc.map(function (x) { return x.id; });
    var porId = {}; r.elenco.forEach(function (j) { porId[j.id] = j; });
    var selF = selecao(forms, c.formacao, { disabled: !pode, 'aria-label': 'Formação' });
    selF.addEventListener('change', function () { acao(G.escalar(liga, c.sigla, ids, selF.value, true), 'Formação ' + selF.value + '.'); });
    var sel = selEsc, barraAcao = h('div', { class: 'barra-acao', role: 'status' });
    m.appendChild(h('div', { class: 'botoes' }, selF,
      pode ? botao('Escalar automático', function () { acao(G.escalar(liga, c.sigla, [], c.formacao, false), 'Escalei os melhores de cada posição.'); }) : null,
      h('span', { class: 'ajuda' }, pode ? 'Arraste um botão pro outro pra trocar, ou toque num e depois no outro.' : '')));
    var grade = h('div', { class: 'escalacao' }); m.appendChild(grade);
    var campo2 = h('div', { class: 'campo-botao', role: 'group', 'aria-label': 'Campo. O ataque é pra cima.' });
    function marca(j) { return (fun.capitao === j.id ? ' (C)' : ''); }
    esc.forEach(function (x, s) {
      var slot = Sim.FORMACOES[c.formacao][s], top = 90 - (slot[1] / 0.72) * 78, left = 10 + slot[2] * 80, j = porId[x.id] || x;
      var b = h('button', { type: 'button', class: 'botao-jog', 'data-lugar': s, style: 'top:' + top + '%;left:' + left + '%', 'aria-pressed': sel && sel.tipo === 'lugar' && sel.i === s ? 'true' : 'false',
                            'aria-label': NOME_POS[x.posLugar] + ': ' + x.nome + ', camisa ' + (j.numero || '') + ', overall ' + x.ovr + ' ali (' + NOME_ENC[x.encaixe] + ')' + (fun.capitao === x.id ? ', capitão' : ''), disabled: !pode },
        disco(j, c), ovrBadge(x.ovr, x.encaixe), h('span', { class: 'nome' }, x.nome.split(' ')[0] + marca(x)));
      campo2.appendChild(b);
    });
    grade.appendChild(h('div', {}, campo2, barraAcao));
    var banco = h('div', { class: 'banco', role: 'group', 'aria-label': 'Reservas' }, h('h3', {}, 'Reservas'));
    var reservas = r.elenco.filter(function (j) { return ids.indexOf(j.id) < 0; }).sort(function (a, b) { return b.geral - a.geral; });
    if (sel && sel.tipo === 'lugar' && esc[sel.i]) { var pl = esc[sel.i].posLugar; reservas.sort(function (a, b) { return b.ovrPos[pl].ovr - a.ovrPos[pl].ovr; }); }
    reservas.forEach(function (j) {
      var o = sel && sel.tipo === 'lugar' && esc[sel.i] ? j.ovrPos[esc[sel.i].posLugar] : { ovr: j.geral, encaixe: 'natural' };
      banco.appendChild(h('button', { type: 'button', class: 'reserva', 'data-reserva': j.id, disabled: !pode || j.lesao > 0, 'aria-pressed': sel && sel.tipo === 'reserva' && sel.id === j.id ? 'true' : 'false',
                                      'aria-label': j.nome + ', ' + j.pos + ', ' + j.idade + ' anos, overall ' + o.ovr + (j.lesao > 0 ? ', machucado' : '') },
        disco(j, c), h('span', { class: 'info' }, j.nome, h('small', {}, j.pos + ' • ' + j.idade + ' anos' + (j.lesao > 0 ? ' • machucado' : '') + (j.pessoa ? ' • de ' + j.dono : ''))), ovrBadge(o.ovr, o.encaixe)));
    });
    grade.appendChild(banco);
    // o que está escolhido
    if (sel) {
      var jj = sel.tipo === 'lugar' ? (esc[sel.i] && porId[esc[sel.i].id]) : porId[sel.id];
      if (jj) barraAcao.appendChild(h('span', {}, h('strong', {}, jj.nome), ' escolhido. Toque em quem vai trocar com ele.'));
      if (jj) barraAcao.appendChild(botao('Ficha de ' + jj.nome.split(' ')[0], function () { abrirFicha(jj.id); }));
      barraAcao.appendChild(botao('Cancelar', function () { selEsc = null; render(); }));
    }
    function trocar(a, b) { // a e b: { tipo, i | id }
      selEsc = null;
      var novos = ids.slice();
      if (a.tipo === 'lugar' && b.tipo === 'lugar') { var t = novos[a.i]; novos[a.i] = novos[b.i]; novos[b.i] = t; }
      else if (a.tipo === 'lugar' || b.tipo === 'lugar') { var L = a.tipo === 'lugar' ? a : b, R = a.tipo === 'lugar' ? b : a; novos[L.i] = R.id; }
      else { render(); return; }
      acao(G.escalar(liga, c.sigla, novos, c.formacao, true), 'Escalação salva.');
    }
    function alvoDe(el) {
      var x = el && el.closest && el.closest('[data-lugar],[data-reserva]'); if (!x || x.disabled) return null;
      return x.hasAttribute('data-lugar') ? { tipo: 'lugar', i: +x.getAttribute('data-lugar'), el: x } : { tipo: 'reserva', id: x.getAttribute('data-reserva'), el: x };
    }
    function tocar(alvo) {
      if (!pode || !alvo) return;
      if (!selEsc) { selEsc = { tipo: alvo.tipo, i: alvo.i, id: alvo.id }; render(); var f = document.querySelector(alvo.tipo === 'lugar' ? '[data-lugar="' + alvo.i + '"]' : '[data-reserva="' + alvo.id + '"]'); if (f) f.focus(); return; }
      if (selEsc.tipo === alvo.tipo && (alvo.tipo === 'lugar' ? selEsc.i === alvo.i : selEsc.id === alvo.id)) { selEsc = null; render(); return; }
      trocar(selEsc, alvo);
    }
    // arrastar com o dedo ou o mouse (pointer events), e clique/teclado pelo mesmo caminho
    var drag = null;
    grade.addEventListener('pointerdown', function (e) {
      var a = alvoDe(e.target); if (!a || !pode || e.button > 0) return;
      drag = { a: a, x: e.clientX, y: e.clientY, mov: false, fant: null, sobre: null };
      try { a.el.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
    });
    grade.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (!drag.mov && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 8) return;
      if (!drag.mov) { drag.mov = true; drag.a.el.classList.add('arrastando'); var d = drag.a.el.querySelector('.disco'); drag.fant = d.cloneNode(true); drag.fant.classList.add('fantasma'); document.body.appendChild(drag.fant); }
      drag.fant.style.left = e.clientX + 'px'; drag.fant.style.top = e.clientY + 'px';
      var sob = alvoDe(document.elementFromPoint(e.clientX, e.clientY));
      if (drag.sobre && (!sob || sob.el !== drag.sobre)) drag.sobre.classList.remove('alvo');
      drag.sobre = sob && sob.el !== drag.a.el ? sob.el : null; if (drag.sobre) drag.sobre.classList.add('alvo');
      e.preventDefault();
    });
    function soltar(e, cancelou) {
      if (!drag) return; var d = drag; drag = null;
      if (d.fant) d.fant.remove(); d.a.el.classList.remove('arrastando'); if (d.sobre) d.sobre.classList.remove('alvo');
      if (cancelou) return;
      if (!d.mov) return; // foi toque: o click cuida
      var b = alvoDe(document.elementFromPoint(e.clientX, e.clientY));
      if (b && b.el !== d.a.el) trocar(d.a, b);
      grade.dataset.semClique = '1'; setTimeout(function () { delete grade.dataset.semClique; }, 0);
    }
    grade.addEventListener('pointerup', function (e) { soltar(e, false); });
    grade.addEventListener('pointercancel', function (e) { soltar(e, true); });
    grade.addEventListener('click', function (e) { if (grade.dataset.semClique) return; var a = alvoDe(e.target); if (a) tocar(a); });
    // elenco completo (tabela) e tática, fechados pra caber na tela
    var tb = h('tbody', {});
    r.elenco.slice().sort(function (a, b) { return b.geral - a.geral; }).forEach(function (j) {
      var titular = ids.indexOf(j.id) >= 0;
      tb.appendChild(h('tr', { class: titular ? 'meu' : '' }, h('td', {}, disco(j, c)), h('td', {}, String(j.numero)), h('td', {}, j.nome + (titular ? ' (titular)' : '') + (j.pessoa ? ' • de ' + j.dono : '') + (j.lesao > 0 ? ' • machucado' : '')),
        h('td', {}, j.pos), h('td', { class: 'num' }, String(j.idade)), h('td', { class: 'num' }, ovrBadge(j.geral, 'natural')), h('td', {}, barra(j.energia)), h('td', {}, botao('Ficha', function () { abrirFicha(j.id); }))));
    });
    m.appendChild(h('details', { class: 'cartao dobra' }, h('summary', {}, 'Elenco completo (' + r.elenco.length + ')'), h('div', { class: 'dobra-corpo tabela-rolagem elenco-tab' },
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Nº'), h('th', {}, 'Jogador'), h('th', {}, 'Pos'), h('th', { class: 'num' }, 'Idade'), h('th', { class: 'num' }, 'Geral'), h('th', {}, 'Energia'), h('th', {}, ''))), tb))));
    var tat = blocoTatica(c, pode), t3 = tat.firstChild.textContent; tat.removeChild(tat.firstChild);
    m.appendChild(h('details', { class: 'cartao dobra' }, h('summary', {}, t3), h('div', { class: 'dobra-corpo' }, [].slice.call(tat.childNodes))));
    var artes = cartaoArtesTime(c, null); if (artes) m.appendChild(artes);
  }
  function blocoTatica(c, pode) {
    var t = c.tatica, dis = { disabled: !pode };
    var sm = selecao([['defensivo', 'Defensivo'], ['equilibrado', 'Equilibrado'], ['ofensivo', 'Ofensivo']], t.mentalidade, dis);
    var sp = selecao([['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']], t.pressao, dis);
    var se = selecao([['curto', 'Curto (toque de bola)'], ['misto', 'Misto'], ['longo', 'Longo (lançamentos)']], t.estiloPasse, dis);
    var sl = selecao([['recuada', 'Recuada'], ['media', 'Média'], ['alta', 'Alta']], t.linha, dis);
    var sf = selecao([['trabalhada', 'Trabalhar até a área'], ['normal', 'Normal'], ['de_longe', 'Arriscar de fora']], t.finalizacao || 'normal', dis);
    var sa = selecao([['lados', 'Pelos lados (abre e cruza)'], ['misto', 'Misturado'], ['meio', 'Pelo meio (tabela e profundidade)']], t.ataque || 'misto', dis);
    var sd = selecao([['lados', 'Nos lados'], ['equilibrada', 'Equilibrada'], ['meio', 'Fechar o meio']], t.defesaFoco || 'equilibrada', dis);
    function mudar() { acao(G.mudarTatica(liga, c.sigla, { mentalidade: sm.value, pressao: sp.value, estiloPasse: se.value, linha: sl.value, finalizacao: sf.value, ataque: sa.value, defesaFoco: sd.value }), 'Tática salva.'); }
    [sm, sp, se, sl, sf, sa, sd].forEach(function (s) { s.addEventListener('change', mudar); });
    return cartao('Como o time joga',
      h('div', { class: 'campos' }, campo('Postura', sm), campo('Marcação (pressão)', sp), campo('Passe', se), campo('Linha de defesa', sl), campo('Finalização', sf), campo('Atacar por onde', sa), campo('Marcar forte onde', sd)),
      h('p', { class: 'ajuda' }, 'Passe curto: o time troca passe e o goleiro sai jogando. Passe longo: mais lançamento e bola na área. Marcação alta rouba mais bola lá na frente, mas cansa e deixa espaço atrás. Finalização: trabalhar até a área só chuta em chance boa; arriscar de fora faz o time armar o chute na entrada da área e só entrar quando tiver espaço. Atacar pelos lados abre o time e cruza mais; pelo meio fecha, tabela e lança em profundidade. Fechar o meio junta o time no centro e põe dois pra apertar quem chega por ali; nos lados aperta quem vem pela ponta. Os 3 atacantes mais perigosos deles ganham marcador individual, a zaga sobe e desce junto e, quando o time perde a bola, aperta na hora. O jeito de cada jogador (passe, chute, drible) pesa junto, então a mesma tática rende diferente em cada time. Dá pra mudar tudo isso com o jogo rolando, na tela do jogo.'));
  }

  // ---------- ficha do jogador (janela) ----------
  // cartas de habilidade, de comportamento e estilo (mesmas regras do League-Soccer, em habilidades.js)
  function blocoCartas(j) {
    var Hab = window.LigaHabilidades; if (!Hab) return h('div', {});
    var n = Sim.normalizarJogador(j), caixa = h('div', {});
    caixa.appendChild(h('h3', {}, 'Estilo e cartas'));
    caixa.appendChild(h('p', {}, 'Estilo de jogo: ' + Hab.nomeEstilo(n.estilo)));
    var lista = function (titulo, ids, nomeFn) {
      if (!ids.length) return h('p', { class: 'ajuda' }, titulo + ': nenhuma ainda. Treinando, ele pode ganhar.');
      return h('div', {}, h('p', {}, titulo + ':'), h('ul', { class: 'cartas' }, ids.map(function (c) { return h('li', {}, nomeFn(c)); })));
    };
    caixa.appendChild(lista('Habilidades', n.habilidades, Hab.nomeHabilidade));
    caixa.appendChild(lista('Comportamento em campo', n.com, Hab.nomeCom));
    var fintas = Hab.ORDEM_FINTAS.filter(function (id) { var f = Hab.FINTAS[id]; return f.carta ? Hab.tem(n, f.carta) : Hab.tem(n, 'driblador'); });
    caixa.appendChild(h('p', { class: 'ajuda' }, fintas.length ? 'Fintas que ele faz no jogo: ' + fintas.map(Hab.nomeFinta).join(', ') + '.' : 'Ainda não faz finta: só corte e arrancada.'));
    return caixa;
  }
  function abrirFicha(id) {
    var o = acharJogador(id); if (!o) return aviso('Jogador não encontrado.', true);
    var j = o.j, c = o.c, meu = c && c.sigla === pref.sigla && podeMexer(), dlg = $('dlg-jogador'), corpo = $('dlg-corpo');
    corpo.textContent = '';
    var cv = h('canvas', { width: 96, height: 96, class: 'rosto', role: 'img', 'aria-label': j.img ? 'Foto de ' + j.nome : 'Rosto desenhado de ' + j.nome });
    desenharRostoEm(cv, j, c ? c.cores.primaria : '#334155');
    var ovrs = G.ovrPosicoes(j), geral = G.geral(j);
    var grid = h('div', { class: 'posicoes', role: 'list', 'aria-label': 'Overall em cada posição' });
    Sim.POSICOES.forEach(function (p) { grid.appendChild(h('div', { role: 'listitem' }, h('div', {}, p), ovrBadge(ovrs[p].ovr, ovrs[p].encaixe), h('div', { class: 'ajuda' }, NOME_ENC[ovrs[p].encaixe]))); });
    var atr = h('table', {}, h('tbody', {}, ATR.map(function (k) { return h('tr', {}, h('td', {}, NOME_ATR[k]), h('td', { class: 'num' }, String(j.atributos[k])), h('td', {}, barra(j.atributos[k]))); })));
    corpo.appendChild(h('h2', { id: 'dlg-titulo' }, j.nome + ' (' + j.pos + ', nº ' + (j.numero || '-') + ')'));
    corpo.appendChild(h('div', { class: 'ficha' }, cv, h('div', {},
      h('p', {}, 'Overall ', ovrBadge(geral, 'natural'), ' • potencial ' + (j.potencial || '?') + ' • ' + (j.idade || '?') + ' anos'),
      h('p', {}, (c ? c.nome : 'Sem time (livre)') + ' • valor ' + dinheiro(G.valor(j)) + ' • salário ' + dinheiro(G.salario(j)) + ' • contrato ' + (j.contrato || 0) + ' temporada(s)'),
      h('p', {}, 'Energia ', barra(j.energia), ' Forma ' + (j.forma === undefined ? 60 : j.forma)),
      j.pessoa ? h('p', {}, 'Jogador de ' + j.dono + ': pra sair do time, ele também precisa topar.') : null,
      (j.posicoes && j.posicoes.length) ? h('p', {}, 'Posições aprendidas: ' + j.posicoes.map(function (p) { return NOME_POS[p]; }).join(', ')) : null,
      j.aprendendo ? h('p', {}, 'Aprendendo a jogar de ' + NOME_POS[j.aprendendo.pos] + ': ' + j.aprendendo.pts + ' de ' + G.SESSOES_POSICAO + ' treinos.') : null)));
    corpo.appendChild(h('h3', {}, 'Overall em cada posição'));
    corpo.appendChild(grid);
    corpo.appendChild(h('h3', {}, 'Atributos'));
    corpo.appendChild(atr);
    corpo.appendChild(blocoCartas(j));
    var acoes = h('div', {});
    if (meu) {
      var sa = selecao(ATR.map(function (k) { return [k, NOME_ATR[k]]; }), 'vel');
      var sp = selecao(Sim.POSICOES.filter(function (p) { return p !== 'GOL' && p !== Sim.normalizarPos(j.pos); }).map(function (p) { return [p, NOME_POS[p]]; }), j.aprendendo ? j.aprendendo.pos : 'LAT');
      var anos = selecao([1, 2, 3, 4], 2), preco = entrada('number', G.valor(j), { min: 10000, step: 10000 });
      acoes.appendChild(h('h3', {}, 'O que fazer com ele'));
      acoes.appendChild(h('div', { class: 'campos' }, campo('Ficha: treinar atributo', sa), botao('Passar ficha (1 treino)', function () { fechar(); acao(G.passarFicha(liga, c.sigla, j.id, { atr: sa.value }), function (r) { return r.real ? 'Ficha enviada pra ' + r.dono + '.' : 'Ficha passada. No fim da rodada ele faz (ou não).'; }); })));
      if (Sim.normalizarPos(j.pos) !== 'GOL') acoes.appendChild(h('div', { class: 'campos' }, campo('Ficha: aprender posição', sp), botao('Passar ficha (1 treino)', function () { fechar(); acao(G.passarFicha(liga, c.sigla, j.id, { pos: sp.value }), function (r) { return r.real ? 'Ficha enviada pra ' + r.dono + '.' : 'Ficha passada.'; }); })));
      var real = j.pessoa && j.dono && j.dono !== c.dono, num = entrada('number', j.numero || '', { min: 1, max: 99, style: 'width:6rem' }), sal = entrada('number', 0, { step: 500, style: 'width:9rem' });
      acoes.appendChild(h('h3', {}, 'Número da camisa'));
      if (real) acoes.appendChild(h('p', { class: 'ajuda' }, 'Ele é jogador de ' + j.dono + ': o número é combinado. Você propõe (e pode mexer no salário), ele topa, recusa ou pede outro salário. Se o número já for de outro jogador de uma pessoa, ela também precisa topar.'));
      acoes.appendChild(h('div', { class: 'campos' }, campo('Número novo', num), real ? campo('Salário a mais por rodada (pode ser 0 ou negativo)', sal) : null,
        botao(real ? 'Propor número' : 'Trocar número', function () {
          fechar(); acao(G.mudarNumero(liga, c.sigla, j.id, +num.value, real ? +sal.value : 0), function (r) { return r.esperando ? 'Proposta enviada. Agora é com o jogador.' : 'Agora ele veste a ' + num.value + (r.troca ? ' (' + r.troca + ' ficou com a dele)' : '') + '.'; });
        })));
      var fun = (c.funcoes || {}), sf = selecao([['', 'Nenhuma']].concat(Object.keys(G.FUNCOES).map(function (k) { return [k, G.FUNCOES[k]]; })), Object.keys(G.FUNCOES).filter(function (k) { return fun[k] === j.id; })[0] || '');
      acoes.appendChild(h('div', { class: 'campos' }, campo('Função no time', sf), botao('Salvar função', function () { if (!sf.value) return aviso('Escolha uma função.', true); fechar(); acao(G.definirFuncao(liga, c.sigla, sf.value, j.id), j.nome + ' agora é ' + G.FUNCOES[sf.value] + '.'); })));
      acoes.appendChild(h('div', { class: 'botoes' },
        botao('Vitamina (+30 energia, ' + dinheiro(15000) + ')', function () { fechar(); acao(G.darVitamina(liga, c.sigla, j.id), 'Energia lá em cima.'); })));
      acoes.appendChild(h('div', { class: 'campos' }, campo('Renovar por', anos), botao('Renovar contrato', function () { fechar(); acao(G.renovarContrato(liga, c.sigla, j.id, +anos.value), 'Contrato renovado.'); })));
      acoes.appendChild(h('div', { class: 'campos' }, campo('Preço do anúncio', preco), botao('Anunciar pra venda', function () { fechar(); acao(G.anunciar(liga, c.sigla, j.id, +preco.value), 'Anúncio no mercado.'); })));
      if (!j.pessoa) acoes.appendChild(h('div', { class: 'botoes' }, botao('Vender pra liga agora (' + dinheiro(Math.round(G.valor(j) * 0.7)) + ')', function () {
        if (!confirmar('Vender ' + j.nome + ' agora por 70% do valor?')) return;
        fechar(); acao(G.venderParaLiga(liga, c.sigla, j.id), 'Vendido.');
      }, 'perigo')));
      acoes.appendChild(h('div', { class: 'botoes' }, botao('Rescindir contrato', function () {
        if (!confirmar('Rescindir com ' + j.nome + '? Ele sai do ' + c.nome + ' e fica sem clube.')) return;
        fechar(); acao(G.rescindir(liga, c.sigla, j.id), j.nome + ' saiu e está sem clube.');
      }, 'perigo')));
    } else if (c && podeMexer() && c.sigla !== pref.sigla) {
      var minhaC = clube(), ofer = entrada('number', G.precoPedido(c, j), { min: 10000, step: 10000 });
      acoes.appendChild(h('h3', {}, 'Negociar com o ' + c.nome));
      acoes.appendChild(h('p', { class: 'ajuda' }, 'O ' + c.nome + ' pede uns ' + dinheiro(G.precoPedido(c, j)) + '. Comissão do empresário: ' + dinheiro(G.comissao(+ofer.value || 0)) + '.' + (j.pessoa ? ' Como é jogador de ' + j.dono + ', ele também precisa aceitar.' : '')));
      acoes.appendChild(h('div', { class: 'campos' }, campo('Sua oferta', ofer),
        botao('Fazer proposta', function () { fechar(); acao(G.fazerProposta(liga, minhaC.sigla, j.id, +ofer.value, 'compra'), propostaMsg); }, 'principal'),
        botao('Pedir emprestado (' + dinheiro(G.custoEmprestimo(j)) + ')', function () { fechar(); acao(G.fazerProposta(liga, minhaC.sigla, j.id, G.custoEmprestimo(j), 'emprestimo'), propostaMsg); })));
    } else if (!c && podeMexer()) {
      acoes.appendChild(h('div', { class: 'botoes' }, j.pessoa ? h('p', {}, 'Jogador de ' + j.dono + ': ele escolhe o time pedindo entrada.') :
        botao('Contratar por ' + dinheiro(G.valor(j)), function () { fechar(); acao(G.comprarLivre(liga, pref.sigla, j.id), j.nome + ' contratado.'); }, 'principal')));
    }
    corpo.appendChild(acoes);
    corpo.appendChild(h('div', { class: 'botoes' }, botao('Fechar', fechar)));
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    function fechar() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  }
  function confirmar(t) { return window.confirm(t); }
  function propostaMsg(r) {
    var p = r.proposta || {};
    if (p.status === 'concluida') return 'Negócio fechado!';
    if (p.status === 'recusada') return 'Recusaram: ' + (p.motivo || 'sem motivo') + ' Dá pra melhorar em Mercado.';
    return 'Proposta enviada. A resposta aparece em Mercado.';
  }

  // =================== TREINO ===================
  var ultimoTreino = {};
  // desenho simples de cada treino (pra achar pelo olho, não só pelo nome)
  function iconeTreino(ctx, t, k, cor) {
    ctx.clearRect(0, 0, t, t); ctx.lineWidth = t / 14; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = cor; ctx.fillStyle = cor;
    function bola(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#111111'; ctx.lineWidth = t / 32; ctx.stroke(); ctx.fillStyle = '#111111'; ctx.beginPath(); ctx.arc(x, y, r * 0.35, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = t / 14; }
    function pessoa(x, y, e) { ctx.beginPath(); ctx.arc(x, y - e * 0.55, e * 0.28, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - e * 0.4, y + e * 0.5); ctx.quadraticCurveTo(x, y - e * 0.35, x + e * 0.4, y + e * 0.5); ctx.closePath(); ctx.fill(); }
    if (k === 'coletivo') { pessoa(t * 0.25, t * 0.55, t * 0.36); pessoa(t * 0.75, t * 0.55, t * 0.36); pessoa(t * 0.5, t * 0.48, t * 0.44); }
    else if (k === 'finalizacao') { ctx.strokeRect(t * 0.12, t * 0.18, t * 0.76, t * 0.5); ctx.beginPath(); ctx.moveTo(t * 0.12, t * 0.43); ctx.lineTo(t * 0.88, t * 0.43); ctx.moveTo(t * 0.5, t * 0.18); ctx.lineTo(t * 0.5, t * 0.68); ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1; bola(t * 0.5, t * 0.82, t * 0.12); }
    else if (k === 'drible') { ctx.beginPath(); ctx.moveTo(t * 0.12, t * 0.8); ctx.lineTo(t * 0.35, t * 0.5); ctx.lineTo(t * 0.55, t * 0.7); ctx.lineTo(t * 0.82, t * 0.28); ctx.stroke(); ctx.beginPath(); ctx.moveTo(t * 0.82, t * 0.28); ctx.lineTo(t * 0.62, t * 0.3); ctx.moveTo(t * 0.82, t * 0.28); ctx.lineTo(t * 0.8, t * 0.48); ctx.stroke(); bola(t * 0.2, t * 0.28, t * 0.11); }
    else if (k === 'passe') { pessoa(t * 0.2, t * 0.6, t * 0.32); pessoa(t * 0.8, t * 0.6, t * 0.32); ctx.setLineDash([t / 12, t / 14]); ctx.beginPath(); ctx.moveTo(t * 0.32, t * 0.42); ctx.quadraticCurveTo(t * 0.5, t * 0.15, t * 0.68, t * 0.42); ctx.stroke(); ctx.setLineDash([]); bola(t * 0.5, t * 0.3, t * 0.1); }
    else if (k === 'marcacao') { ctx.beginPath(); ctx.moveTo(t * 0.5, t * 0.1); ctx.lineTo(t * 0.85, t * 0.24); ctx.quadraticCurveTo(t * 0.85, t * 0.7, t * 0.5, t * 0.9); ctx.quadraticCurveTo(t * 0.15, t * 0.7, t * 0.15, t * 0.24); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#111111'; ctx.lineWidth = t / 16; ctx.beginPath(); ctx.moveTo(t * 0.34, t * 0.5); ctx.lineTo(t * 0.46, t * 0.62); ctx.lineTo(t * 0.68, t * 0.38); ctx.stroke(); }
    else if (k === 'goleiros') { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(t * 0.26, t * 0.36, t * 0.48, t * 0.5, t * 0.12); else ctx.rect(t * 0.26, t * 0.36, t * 0.48, t * 0.5); ctx.fill(); [0.3, 0.42, 0.54, 0.66].forEach(function (x) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(t * x - t * 0.045, t * 0.1, t * 0.09, t * 0.34, t * 0.045); else ctx.rect(t * x - t * 0.045, t * 0.1, t * 0.09, t * 0.34); ctx.fill(); }); }
    else { ctx.beginPath(); ctx.moveTo(t * 0.58, t * 0.06); ctx.lineTo(t * 0.22, t * 0.56); ctx.lineTo(t * 0.48, t * 0.56); ctx.lineTo(t * 0.4, t * 0.94); ctx.lineTo(t * 0.8, t * 0.4); ctx.lineTo(t * 0.53, t * 0.4); ctx.closePath(); ctx.fill(); }
  }
  function telaTreino(m) {
    var c = clube(), r = resumo(), pode = podeMexer(), pts = G.pontosTreino(liga, c);
    m.appendChild(h('h2', {}, 'Treino'));
    if (aviseSemPermissao(m)) return;
    var maxPts = liga.config.treinoPontos || 3, bolas = h('span', { class: 'bolas', 'aria-hidden': 'true' });
    for (var b = 0; b < maxPts; b++) bolas.appendChild(h('span', { class: 'bola' + (b < pts ? ' cheia' : '') }));
    m.appendChild(h('div', { class: 'pontos-treino', role: 'status' }, bolas,
      h('span', {}, h('strong', {}, pts + ' de ' + maxPts), pts === 1 ? ' treino sobrando nesta rodada' : ' treinos sobrando nesta rodada'),
      h('span', { class: 'ajuda' }, pts > 0 ? 'Cada clique gasta 1.' : 'Acabou por agora: depois do próximo jogo volta pra ' + maxPts + '.')));
    var ult = ultimoTreino[c.sigla];
    if (ult) m.appendChild(h('section', { class: 'cartao resultado-treino', 'aria-live': 'polite' }, h('h3', {}, 'Último treino: ' + ult.nome),
      h('p', {}, ult.subiram.length ? 'Subiu ' + ult.atr + ': ' + ult.subiram.join(', ') + '.' : 'Ninguém subiu atributo dessa vez, mas o ritmo de jogo melhorou.'),
      h('p', { class: 'ajuda' }, 'Treinos que sobram: ' + ult.pontos + '.')));
    var g = h('div', { class: 'ladrilhos treinos' }), nomesCansa = { baixo: 'Cansa pouco', medio: 'Cansa médio', alto: 'Cansa muito' };
    Object.keys(G.FOCOS).forEach(function (k) {
      var F = G.FOCOS[k], qt = c.elenco.filter(function (j) { return !(j.lesao > 0) && (!F.pos || F.pos.indexOf(Sim.normalizarPos(j.pos)) >= 0); }).length;
      var nivel = F.cansa >= 8 ? 'alto' : F.cansa >= 5 ? 'medio' : 'baixo', livre = pts > 0 && pode;
      var ic = h('canvas', { width: 64, height: 64, class: 'ic-treino', 'aria-hidden': 'true' }), ictx = ic.getContext && ic.getContext('2d');
      if (ictx) iconeTreino(ictx, 64, k, c.cores.secundaria === '#ffffff' ? '#fbbf24' : c.cores.secundaria);
      var quem = F.pos ? F.pos.map(function (p) { return NOME_POS[p]; }).join(', ') : 'elenco todo';
      g.appendChild(h('button', { type: 'button', class: 'treino-tile', 'aria-disabled': livre ? 'false' : 'true', onclick: function () {
        if (!pode) return aviso('Só o dono do time treina o elenco.', true);
        if (pts <= 0) return aviso('Acabaram os treinos desta rodada. Depois do próximo jogo tem mais.', true);
        var rt = G.treinar(liga, c.sigla, k);
        if (rt && rt.ok) ultimoTreino[c.sigla] = { nome: F.nome, atr: F.atr ? NOME_ATR[F.atr] || F.atr : 'ritmo', subiram: rt.melhoraram.slice(), pontos: rt.pontos };
        acao(rt, function (x) {
          return x.melhoraram.length ? 'Melhoraram: ' + x.melhoraram.join(', ') + '.' : 'Treino feito. Ninguém subiu atributo dessa vez, mas a forma melhorou.';
        });
      } }, ic, h('span', { class: 'txt-treino' },
        h('strong', {}, F.nome),
        h('span', {}, F.atr ? 'Sobe: ' + (NOME_ATR[F.atr] || F.atr) : 'Sobe: ritmo de jogo de todos'),
        h('span', {}, 'Quem: ' + quem + ' (' + qt + ')'),
        h('span', { class: 'chip-cansa ' + nivel }, nomesCansa[nivel]))));
    });
    m.appendChild(cartao('Treino do time todo', g));
    // como o elenco está: energia e ritmo, letra grande, cansados primeiro
    var lista = c.elenco.slice().sort(function (a, b) { return (a.energia || 0) - (b.energia || 0); });
    var tb = h('tbody', {});
    lista.forEach(function (j) {
      var e = Math.round(j.energia == null ? 100 : j.energia), f = Math.round(j.forma == null ? 60 : j.forma);
      tb.appendChild(h('tr', { class: e < 50 ? 'cansado' : '' }, h('td', {}, j.nome + (j.lesao > 0 ? ' (machucado)' : '')), h('td', {}, NOME_POS[Sim.normalizarPos(j.pos)] || j.pos),
        h('td', {}, barra(e, 100), ' ' + e + (e < 50 ? ' cansado' : '')), h('td', {}, barra(f, 100), ' ' + f)));
    });
    m.appendChild(h('details', { class: 'cartao dobra', open: true }, h('summary', {}, 'Como o elenco está (energia e ritmo)'),
      h('div', { class: 'dobra-corpo tabela-rolagem tabela-treino' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Jogador'), h('th', {}, 'Posição'), h('th', {}, 'Energia'), h('th', {}, 'Ritmo'))), tb),
        h('p', { class: 'ajuda' }, 'Treino puxado cansa; jogador cansado rende menos no jogo. A energia volta com o tempo e com descanso.'))));
    // ficha de treino: pra um jogador só, o treinador passa a ficha e o jogador cumpre (ou não)
    var sj = selecao(r.elenco.map(function (j) { return [j.id, j.nome + ' (' + j.pos + ', ' + j.geral + ')' + (j.pessoa && j.dono !== c.dono ? ' • de ' + j.dono : '')]; }), r.elenco[0] && r.elenco[0].id);
    var sa = selecao(ATR.map(function (k) { return [k, NOME_ATR[k]]; }).concat(Sim.POSICOES.filter(function (p) { return p !== 'GOL'; }).map(function (p) { return ['pos:' + p, 'Aprender a jogar de ' + NOME_POS[p]]; })), 'vel');
    m.appendChild(cartao('Ficha de treino pra um jogador',
      h('p', { class: 'ajuda' }, 'Você treina o time todo junto. Pra um jogador só, passe uma ficha (gasta 1 treino): se for jogador de uma pessoa, ela recebe e cumpre treinando no Meu jogador; os outros cumprem ou não no fim da rodada. Quem cumpre ganha confiança com você.'),
      h('div', { class: 'campos' }, campo('Jogador', sj), campo('O que treinar', sa),
        botao('Passar ficha', function () {
          var v = sa.value, d = v.indexOf('pos:') === 0 ? { pos: v.slice(4) } : { atr: v };
          acao(G.passarFicha(liga, c.sigla, sj.value, d), function (x) { return x.real ? 'Ficha enviada pra ' + x.dono + '. Quando ele treinar, conta pra você.' : 'Ficha passada. No fim da rodada ele faz (ou não).'; });
        }, 'principal', { disabled: pts <= 0 || !pode }))));
    var sug = G.sugestoes(liga, c.sigla);
    if (sug.length && pode) {
      var su = h('ul', {});
      sug.forEach(function (x) { su.appendChild(h('li', { class: 'botoes' }, h('span', {}, x.nome + ' ' + x.motivo + '. Que tal ' + G.FUNCOES[x.funcao] + '?'),
        botao('Fazer ' + G.FUNCOES[x.funcao], function () { acao(G.definirFuncao(liga, c.sigla, x.funcao, x.id), x.nome + ' agora é ' + G.FUNCOES[x.funcao] + '.'); }, 'principal'))); });
      m.appendChild(cartao('Sugestões pro time', su));
    }
    var fichas = r.elenco.filter(function (j) { return j.ficha; });
    if (fichas.length) {
      var fl = h('ul', {}); fichas.forEach(function (j) { fl.appendChild(h('li', {}, j.nome + ': ' + (j.ficha.atr ? NOME_ATR[j.ficha.atr] : 'aprender ' + NOME_POS[j.ficha.pos]) + (j.pessoa && j.dono !== c.dono ? ' (esperando ' + j.dono + ' treinar)' : ' (faz no fim da rodada)'))); });
      m.appendChild(cartao('Fichas passadas', fl));
    }
    var aprend = r.elenco.filter(function (j) { return j.aprendendo; });
    if (aprend.length) {
      var ul = h('ul', {}); aprend.forEach(function (j) { ul.appendChild(h('li', {}, j.nome + ' aprendendo ' + NOME_POS[j.aprendendo.pos] + ': ', barra(j.aprendendo.pts, G.SESSOES_POSICAO), ' ' + j.aprendendo.pts + '/' + G.SESSOES_POSICAO)); });
      m.appendChild(cartao('Aprendendo posição', ul));
    }
    // base
    var bl = h('ul', {});
    (r.base || []).forEach(function (j) {
      bl.appendChild(h('li', { class: 'botoes' }, h('span', {}, j.nome + ' (' + j.pos + ', ' + j.idade + ' anos) overall ' + j.geral + ', potencial ' + j.potencial),
        botao('Subir pro elenco', function () { acao(G.promoverBase(liga, c.sigla, j.id), j.nome + ' subiu.'); }),
        botao('Dispensar', function () { acao(G.dispensarBase(liga, c.sigla, j.id), 'Dispensado.'); }, 'perigo')));
    });
    m.appendChild(cartao('Categoria de base', h('p', { class: 'ajuda' }, 'Peneira: ' + dinheiro(60000) + ' por garoto. Ele chega fraco e com potencial alto. Até 5 na base.'),
      botao('Fazer peneira', function () { acao(G.peneira(liga, c.sigla), function (x) { return 'Chegou ' + x.jogador.nome + ', potencial ' + x.jogador.potencial + '.'; }); }, 'principal'), bl));
  }

  // =================== MERCADO ===================
  function telaMercado(m) {
    var c = clube(), pode = podeMexer();
    m.appendChild(h('h2', {}, 'Mercado'));
    if (aviseSemPermissao(m)) return;
    m.appendChild(h('p', {}, 'Caixa: ', h('strong', {}, dinheiro(c.caixa)), '. Elenco: ' + c.elenco.length + ' de 28 (mínimo 16).'));
    // propostas que eu fiz
    var minhas = (liga.propostas || []).filter(function (p) { return p.de === c.sigla && (p.status === 'pendente' || p.status === 'recusada'); });
    if (minhas.length) {
      var ul = h('ul', {});
      minhas.forEach(function (p) {
        var nv = entrada('number', p.valor + Math.max(50000, Math.round(p.valor / 10 / 1000) * 1000), { min: 0, step: 10000, 'aria-label': 'Novo valor por ' + p.nome });
        ul.appendChild(h('li', { class: 'botoes' }, h('span', {}, p.nome + ' (' + liga.clubes[p.para].sigla + '): ' + dinheiro(p.valor) + ', ' + (p.status === 'pendente' ? 'esperando' : 'recusada') + (p.motivo ? '. ' + p.motivo : '')),
          p.tipo === 'compra' ? nv : null, p.tipo === 'compra' ? botao('Melhorar', function () { acao(G.melhorarProposta(liga, c.sigla, p.id, +nv.value), propostaMsg); }) : null,
          botao('Desistir', function () { acao(G.cancelarProposta(liga, c.sigla, p.id), 'Você desistiu.'); })));
      });
      m.appendChild(cartao('Minhas propostas', ul));
    }
    // recebidas
    var rec = (liga.propostas || []).filter(function (p) { return p.para === c.sigla && p.status === 'pendente' && !p.aceiteClube; });
    if (rec.length) {
      var ur = h('ul', {});
      rec.forEach(function (p) {
        ur.appendChild(h('li', { class: 'botoes' }, h('span', {}, 'O ' + liga.clubes[p.de].nome + ' oferece ' + dinheiro(p.valor) + ' por ' + p.nome + (p.tipo === 'emprestimo' ? ' (empréstimo)' : '') + (p.precisaJogador ? '. ' + p.nome + ' também precisa topar.' : '.')),
          botao('Aceitar', function () { acao(G.responderProposta(liga, c.sigla, p.id, true), 'Aceita.'); }, 'principal'),
          botao('Recusar', function () { acao(G.responderProposta(liga, c.sigla, p.id, false), 'Recusada.'); })));
      });
      m.appendChild(cartao('Propostas pelos meus jogadores', ur));
    }
    // meus anúncios
    var meusAn = liga.anuncios.filter(function (a) { return a.clube === c.sigla; });
    if (meusAn.length) {
      var ua = h('ul', {});
      meusAn.forEach(function (a) {
        var o = acharJogador(a.id);
        ua.appendChild(h('li', { class: 'botoes' }, h('span', {}, (o ? o.j.nome : a.id) + ' anunciado por ' + dinheiro(a.preco)),
          botao('Tirar do mercado', function () { liga.anuncios = liga.anuncios.filter(function (x) { return x.id !== a.id; }); salvar(); render(); aviso('Anúncio retirado.'); })));
      });
      m.appendChild(cartao('Meus anúncios', ua));
    }
    // anúncios dos outros
    var outrosAn = liga.anuncios.filter(function (a) { return a.clube !== c.sigla; });
    var tA = tabelaJogadores(outrosAn.map(function (a) { var o = acharJogador(a.id); return o && { j: o.j, extra: liga.clubes[a.clube].sigla, preco: a.preco, id: a.id }; }).filter(Boolean),
      function (x) { return botao('Comprar por ' + dinheiro(x.preco), function () { acao(G.comprarAnunciado(liga, c.sigla, x.id), x.j.nome + ' é seu.'); }, 'principal', { disabled: !pode }); });
    m.appendChild(cartao('À venda nos outros times', outrosAn.length ? tA : h('p', {}, 'Ninguém anunciou jogador agora.')));
    // livres
    var fPos = selecao([['', 'Todas as posições']].concat(Sim.POSICOES.map(function (p) { return [p, NOME_POS[p]]; })), pref.filtroPos || '');
    fPos.addEventListener('change', function () { pref.filtroPos = fPos.value; salvarPref(); render(); });
    var livres = liga.livres.filter(function (j) { return !pref.filtroPos || Sim.normalizarPos(j.pos) === pref.filtroPos; })
      .sort(function (a, b) { return G.geral(b) - G.geral(a); }).slice(0, 30).map(function (j) { return { j: j, extra: 'livre' }; });
    m.appendChild(cartao('Jogadores livres', h('div', { class: 'campos' }, campo('Filtrar', fPos)),
      tabelaJogadores(livres, function (x) {
        return x.j.pessoa ? h('span', { class: 'ajuda' }, 'jogador de ' + x.j.dono + ' (ele pede entrada)')
          : botao('Contratar ' + dinheiro(G.valor(x.j)), function () { acao(G.comprarLivre(liga, c.sigla, x.j.id), x.j.nome + ' contratado.'); }, 'principal');
      })));
    // outros clubes
    var outros = liga.ordem.filter(function (s) { return s !== c.sigla; });
    if (!pref.olharClube || pref.olharClube === c.sigla || !liga.clubes[pref.olharClube]) pref.olharClube = outros[0];
    var sc = selecao(outros.map(function (s) { return [s, liga.clubes[s].nome]; }), pref.olharClube);
    sc.addEventListener('change', function () { pref.olharClube = sc.value; salvarPref(); render(); });
    var oc = liga.clubes[pref.olharClube];
    m.appendChild(cartao('Elenco dos outros times', h('div', { class: 'campos' }, campo('Time', sc)),
      tabelaJogadores(oc.elenco.slice().sort(function (a, b) { return G.geral(b) - G.geral(a); }).map(function (j) { return { j: j, extra: oc.sigla }; }),
        function (x) { return botao('Negociar', function () { abrirFicha(x.j.id); }); })));
  }
  function tabelaJogadores(lista, fnAcao) {
    var tb = h('tbody', {});
    lista.forEach(function (x) {
      tb.appendChild(h('tr', {}, h('td', {}, x.j.nome + (x.j.pessoa ? ' • de ' + x.j.dono : '')), h('td', {}, x.j.pos), h('td', { class: 'num' }, ovrBadge(G.geral(x.j), 'natural')),
        h('td', { class: 'num' }, String(x.j.idade || '')), h('td', {}, x.extra || ''), h('td', {}, botao('Ficha', function () { abrirFicha(x.j.id); }), fnAcao ? fnAcao(x) : null)));
    });
    return h('div', { class: 'tabela-rolagem' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Jogador'), h('th', {}, 'Pos'), h('th', { class: 'num' }, 'Geral'), h('th', { class: 'num' }, 'Idade'), h('th', {}, 'Onde'), h('th', {}, ''))), tb));
  }

  // =================== JOGOS E TABELA ===================
  function telaJogos(m) {
    var c = clube();
    m.appendChild(h('h2', {}, 'Jogos e tabela'));
    m.appendChild(h('p', { class: 'ajuda' }, servidor ? 'Liga oficial: jogos com dia e hora marcados, que valem ponto.' : 'Liga de treino: só neste aparelho, não vale ponto nem ranking.'));
    if (pref.modo !== 'time') c = { sigla: '', nome: '' };
    if (!servidor && liga.config.livre) m.appendChild(cartaoCarreira(c.sigla || pref.sigla));
    m.appendChild(cartaoAmistosoAgora(c.sigla || pref.sigla));
    m.appendChild(cartaoTabela(c.sigla));
    m.appendChild(cartaoAmistosos(c));
    // 23/12: sem o Ranking HubLab dos amistosos (pedido do Everton): fica só a tabela da liga principal
    var prox = G.proximaRodada(liga);
    if (prox.length) {
      var lista = h('div', { class: 'jogos-lista' });
      prox.forEach(function (j) { lista.appendChild(linhaJogo(j)); });
      m.appendChild(cartao('Rodada ' + prox[0].rodada, temAoVivo ? h('p', {}, h('a', { class: 'botao principal', href: 'assistir' }, '🔴 Ao vivo agora')) : null, lista,
        h('p', { class: 'ajuda' }, servidor || !liga.config.livre ? 'Jogo da liga passa no horário, ao vivo, sem acelerar nem pular. Depois que acaba, a reprise pode acelerar.'
          : 'Liga de treino: jogue quando quiser, um atrás do outro, e acelere à vontade.')));
    }
    var feitos = liga.jogos.filter(function (j) { return j.placar; });
    if (feitos.length) {
      var ult = feitos[feitos.length - 1].rodada, l2 = h('div', { class: 'jogos-lista' });
      feitos.filter(function (j) { return j.rodada === ult; }).forEach(function (j) { l2.appendChild(linhaJogo(j)); });
      m.appendChild(cartao('Resultados da rodada ' + ult, l2));
    }
    (liga.torneios || []).filter(function (t) { return t.status !== 'cancelado'; }).slice().reverse().forEach(function (t) { m.appendChild(cartaoTorneio(t, c.sigla)); });
    // calendário do meu time
    if (c.sigla) {
      var cal = h('div', { class: 'jogos-lista' });
      liga.jogos.concat(G.jogosTorneios ? G.jogosTorneios(liga) : []).filter(function (j) { return j.casa === c.sigla || j.fora === c.sigla; })
        .sort(function (a, b) { return Date.parse(a.inicio) - Date.parse(b.inicio); }).forEach(function (j) { cal.appendChild(linhaJogo(j)); });
      m.appendChild(cartao('Calendário do ' + c.nome, cal));
    }
  }
  // liga de treino (modo carreira): o próximo jogo do seu time na hora, ou simular sem assistir
  function cartaoCarreira(sigla) {
    var prox = G.proximoJogoLivre ? G.proximoJogoLivre(liga, sigla) : null;
    if (!prox) return cartao('Modo carreira', h('p', {}, 'Acabaram os jogos dessa temporada.'));
    var nome = function (s) { return liga.clubes[s].nome; };
    return cartao('Modo carreira: próximo jogo',
      h('p', {}, nome(prox.casa) + ' x ' + nome(prox.fora) + (prox.torneio ? ' (campeonato)' : ' (rodada ' + prox.rodada + ')') + '.'),
      h('p', { class: 'ajuda' }, 'Sem esperar horário: os jogos antes desse são simulados na hora, você joga o seu em 3D (pode acelerar até 16x) e, no fim, o resto da rodada fecha e aparece o próximo.'),
      h('div', { class: 'botoes' },
        h('a', { class: 'botao principal', href: 'index.html?ligaJogo=' + encodeURIComponent(prox.id) + '&treino=1&autoplay=1' }, 'Jogar agora em 3D'),
        botao('Simular sem assistir', function () {
          G.simularAte(liga, Date.parse(prox.inicio));
          var r = G.simularJogo(liga, prox.id);
          if (r.ok) G.fecharDiaDe(liga, prox.id);
          acao(r, function (x) { return nome(prox.casa) + ' ' + x.placar[0] + ' x ' + x.placar[1] + ' ' + nome(prox.fora) + '. O resto da rodada também foi simulado.'; });
        })));
  }
  // amistoso na hora, contra qualquer time: abre o 3D, não vale ponto nem ranking e não salva nada
  function cartaoAmistosoAgora(sigla) {
    var todos = liga.ordem.map(function (s) { return [s, liga.clubes[s].nome]; });
    var meus = souAdmin() || !servidor ? todos : todos.filter(function (t) { return meusClubes().indexOf(t[0]) >= 0; });
    if (!meus.length) meus = todos;
    var eu = selecao(meus, meus.some(function (t) { return t[0] === sigla; }) ? sigla : meus[0][0]);
    var adv = selecao(todos, (todos.filter(function (t) { return t[0] !== eu.value; })[0] || todos[0])[0]);
    var mando = selecao([['casa', 'Eu em casa'], ['fora', 'Eu fora de casa']], 'casa');
    var ir = h('a', { class: 'botao principal' }, 'Jogar o amistoso em 3D');
    function link() {
      var a = eu.value, b = adv.value;
      if (a === b) { ir.removeAttribute('href'); ir.setAttribute('aria-disabled', 'true'); return; }
      ir.removeAttribute('aria-disabled');
      ir.href = 'index.html?amistoso=' + encodeURIComponent(mando.value === 'casa' ? a + '-' + b : b + '-' + a) + '&autoplay=1';
    }
    [eu, adv, mando].forEach(function (x) { x.addEventListener('change', link); });
    link();
    ir.addEventListener('click', function (e) { if (eu.value === adv.value) { e.preventDefault(); aviso('Escolha dois times diferentes.', true); } });
    return cartao('Amistoso agora (fora da tabela)',
      h('p', { class: 'ajuda' }, 'Na hora que quiser, contra qualquer time da liga. Não vale ponto nem ranking e não cansa ninguém. Bom pra gravar story.'),
      h('div', { class: 'campos' }, campo('Seu time', eu), campo('Contra', adv), campo('Mando', mando)),
      h('div', { class: 'botoes' }, ir));
  }
  // um campeonato extra: tabela (pontos corridos ou grupos), chave do mata-mata e os jogos
  function tabelaSimples(t, grupo, minha) {
    var tab = G.tabelaTorneio(liga, t, grupo), tb = h('tbody', {}), n = tab.length;
    tab.forEach(function (x, i) {
      var zona = '';
      if (t.etapa === 'pontos' || t.formato === 'pontos') { if (i < t.cfg.sobem) zona = 'sobe'; else if (t.cfg.descem && i >= n - t.cfg.descem) zona = 'desce'; }
      if (grupo && i < t.cfg.passam) zona = 'sobe';
      tb.appendChild(h('tr', { class: (x.sigla === minha ? 'meu ' : '') + (zona ? 'zona-' + zona : '') },
        h('td', { class: 'pos' }, h('span', { class: 'pos-n' }, String(i + 1))),
        h('th', { scope: 'row', class: 'time-col' }, h('span', { class: 'time-cel' }, escudoCanvas(x.sigla, 36), h('span', { class: 'nome-time' }, x.nome))),
        h('td', { class: 'num pts' }, String(x.pts)), h('td', { class: 'num' }, String(x.j)), h('td', { class: 'num opc' }, String(x.v)),
        h('td', { class: 'num opc' }, String(x.e)), h('td', { class: 'num opc' }, String(x.d)), h('td', { class: 'num' }, (x.sg > 0 ? '+' : '') + x.sg),
        h('td', { class: 'num' }, zona === 'sobe' ? (grupo ? 'passa' : 'sobe') : zona === 'desce' ? 'desce' : '')));
    });
    var cab = [['Pos', 'pos'], ['Time', ''], ['Pts', 'num'], ['J', 'num'], ['V', 'num opc'], ['E', 'num opc'], ['D', 'num opc'], ['SG', 'num'], ['', 'num']];
    return h('div', { class: 'tabela-rolagem' }, h('table', { class: 'classificacao' }, h('caption', { class: grupo ? '' : 'sr-only' }, grupo ? 'Grupo ' + grupo : 'Classificação do ' + t.nome),
      h('thead', {}, h('tr', {}, cab.map(function (y) { return h('th', { class: y[1], scope: 'col' }, y[0]); }))), tb));
  }
  function cartaoTorneio(t, minha) {
    var fmt = (G.FORMATOS || {})[t.formato] || t.formato, tipo = (G.TIPOS_TORNEIO || {})[t.tipo] || '';
    var camp = t.campeao && liga.clubes[t.campeao];
    var sec = cartao(t.nome + (tipo && tipo !== 'Outro' && t.nome.indexOf(tipo) < 0 ? ' (' + tipo + ')' : ''),
      h('p', { class: 'ajuda' }, fmt + ' • ' + t.times.length + ' times' + (t.status === 'encerrado' ? ' • encerrado' : '')),
      camp ? h('p', {}, h('strong', {}, '🏆 Campeão: ' + camp.nome)) : null,
      t.sobem && t.sobem.length && t.formato === 'pontos' ? h('p', {}, 'Sobem: ' + t.sobem.map(function (s) { return liga.clubes[s] ? liga.clubes[s].nome : s; }).join(', ') + (t.descem && t.descem.length ? ' • Descem: ' + t.descem.map(function (s) { return liga.clubes[s] ? liga.clubes[s].nome : s; }).join(', ') : '')) : null);
    if (t.formato === 'pontos') sec.appendChild(tabelaSimples(t, '', minha));
    if (t.grupos) Object.keys(t.grupos).sort().forEach(function (g) { sec.appendChild(tabelaSimples(t, g, minha)); });
    var fases = {}, ordem = [];
    t.jogos.forEach(function (j) { var k = j.nomeFase || ('Fase ' + j.fase); if (!fases[k]) { fases[k] = []; ordem.push(k); } fases[k].push(j); });
    var abertas = ordem.filter(function (k) { return fases[k].some(function (j) { return !j.placar; }); });
    var dobra = h('details', {}, h('summary', {}, 'Todos os jogos (' + t.jogos.length + ')'));
    ordem.forEach(function (k) {
      var l = h('div', { class: 'jogos-lista' }); fases[k].forEach(function (j) { l.appendChild(linhaJogo(j)); });
      var bloco = h('div', {}, h('h4', {}, k), l);
      if (k === abertas[0]) sec.appendChild(bloco); else dobra.appendChild(bloco);
    });
    if (t.folgas && t.folgas.length && t.status === 'andamento') sec.appendChild(h('p', { class: 'ajuda' }, 'Passam direto pra próxima fase: ' + t.folgas.map(function (s) { return liga.clubes[s] ? liga.clubes[s].nome : s; }).join(', ') + '.'));
    sec.appendChild(dobra);
    return sec;
  }
  // gestão: criar campeonato (Série A/B, regional, copa, liga de acesso), cancelar, e o formato da liga principal
  function cartaoCriarCampeonato() {
    var DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    var nome = entrada('text', '', { maxlength: 40, placeholder: 'Ex.: Série B 2027, Copa Regional' });
    var tipo = selecao(Object.keys(G.TIPOS_TORNEIO).map(function (k) { return [k, G.TIPOS_TORNEIO[k]]; }), 'copa');
    var formato = selecao(Object.keys(G.FORMATOS).map(function (k) { return [k, G.FORMATOS[k]]; }), 'pontos');
    var ida = h('input', { type: 'checkbox' }), grupos = selecao([['2', '2 grupos'], ['4', '4 grupos']], '2'), passam = selecao([['1', 'Passa 1 por grupo'], ['2', 'Passam 2 por grupo']], '2');
    var sobem = entrada('number', 0, { min: 0, max: 32 }), descem = entrada('number', 0, { min: 0, max: 32 });
    var amanha = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
    var inicio = entrada('date', amanha), hora = entrada('time', liga.config.hora || '20:00');
    var dias = (liga.config.dias || [6]).slice(), caixasDias = h('div', { class: 'botoes', role: 'group', 'aria-label': 'Dias de jogo' });
    DIAS.forEach(function (d, i) {
      var cx = h('input', { type: 'checkbox', checked: dias.indexOf(i) >= 0 });
      cx.addEventListener('change', function () { dias = dias.filter(function (x) { return x !== i; }); if (cx.checked) dias.push(i); });
      caixasDias.appendChild(h('label', { class: 'linha' }, cx, d));
    });
    var marcados = {}, listaTimes = h('div', { class: 'cartas' });
    function desenharTimes() {
      listaTimes.innerHTML = '';
      liga.ordem.forEach(function (s) {
        var c = liga.clubes[s], cx = h('input', { type: 'checkbox', checked: !!marcados[s] });
        cx.addEventListener('change', function () { if (cx.checked) marcados[s] = Date.now() + Math.random(); else delete marcados[s]; });
        listaTimes.appendChild(h('label', { class: 'linha' }, cx, c.nome + (c.acesso ? ' (acesso)' : '')));
      });
    }
    desenharTimes();
    var extras = h('div', {});
    function mostrarExtras() {
      extras.innerHTML = '';
      var f = formato.value;
      if (f === 'pontos') extras.appendChild(h('div', { class: 'campos' }, h('label', { class: 'linha' }, ida, 'Ida e volta (sem marcar: turno único)'), campo('Quantos sobem (ficam em verde)', sobem), campo('Quantos descem', descem)));
      if (f === 'grupos') extras.appendChild(h('div', { class: 'campos' }, campo('Grupos', grupos), campo('Classificados', passam)));
      if (f === 'mata') extras.appendChild(h('p', { class: 'ajuda' }, 'Cada confronto tem ida e volta. Empate na soma vai pros pênaltis no jogo da volta.'));
      if (f === 'tiro') extras.appendChild(h('p', { class: 'ajuda' }, 'Jogo único: quem perde sai. Empate vai direto pros pênaltis.'));
    }
    formato.addEventListener('change', mostrarExtras); mostrarExtras();
    tipo.addEventListener('change', function () { // liga de acesso já marca os times novos
      if (tipo.value === 'acesso') { liga.ordem.forEach(function (s) { if (liga.clubes[s].acesso) marcados[s] = marcados[s] || Date.now() + Math.random(); }); desenharTimes(); }
    });
    var criar = botao('Criar campeonato', function () {
      var times = Object.keys(marcados).sort(function (a, b) { return marcados[a] - marcados[b]; });
      if (!confirm('Criar o campeonato ' + (nome.value || '') + ' com ' + times.length + ' times? Os jogos já entram no calendário com dia e hora.')) return;
      acao(G.criarTorneio(liga, { nome: nome.value, tipo: tipo.value, formato: formato.value, times: times, idaVolta: ida.checked, grupos: +grupos.value, passam: +passam.value,
        sobem: +sobem.value || 0, descem: +descem.value || 0, inicio: inicio.value, hora: hora.value, dias: dias }), function (r) { return 'Campeonato criado com ' + r.torneio.jogos + ' jogos marcados.'; });
    }, 'principal');
    return cartao('Criar campeonato',
      h('p', { class: 'ajuda' }, 'Série A, Série B, regional, copa ou liga de acesso. A ordem em que você marca os times vale como cabeça de chave no mata-mata e pra montar os grupos. Ninguém joga dois jogos no mesmo dia.'),
      h('div', { class: 'campos' }, campo('Nome', nome), campo('Tipo', tipo), campo('Formato', formato)), extras,
      h('h4', {}, 'Times'), listaTimes,
      h('div', { class: 'campos' }, campo('Começa em', inicio), campo('Hora dos jogos', hora)), h('h4', {}, 'Dias de jogo'), caixasDias,
      h('div', { class: 'botoes' }, criar));
  }
  function cartaoCampeonatosGestao() {
    var ts = (liga.torneios || []).filter(function (t) { return t.status === 'andamento'; });
    var sec = cartao('Campeonatos em andamento');
    if (!ts.length) sec.appendChild(h('p', {}, 'Nenhum campeonato extra em andamento. A liga principal continua do jeito que está.'));
    ts.forEach(function (t) {
      var falta = t.jogos.filter(function (j) { return !j.placar; }).length;
      sec.appendChild(h('div', { class: 'pilha' }, h('p', {}, h('strong', {}, t.nome), ' • ' + G.FORMATOS[t.formato] + ' • faltam ' + falta + ' jogos'),
        h('div', { class: 'botoes' }, botao('Cancelar campeonato', function () {
          if (!confirm('Cancelar o ' + t.nome + '? Os jogos que ainda não aconteceram saem do calendário. Isso não volta.')) return;
          acao(G.cancelarTorneio(liga, t.id), 'Campeonato cancelado.');
        }))));
    });
    return sec;
  }
  function cartaoFormatoLiga() {
    var comecou = liga.jogos.some(function (j) { return j.placar; }), cfg = liga.config, DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    if (comecou) return cartao('Formato da liga principal', h('p', {}, 'A liga principal é de pontos corridos (' + (cfg.turnos === 1 ? 'turno único' : 'ida e volta') + ') e já começou, então o formato fica até o fim. Pra mata-mata, tiro curto ou grupos, crie um campeonato aqui embaixo.'));
    var turnos = selecao([['2', 'Pontos corridos, ida e volta'], ['1', 'Pontos corridos, turno único']], String(cfg.turnos === 1 ? 1 : 2));
    var inicio = entrada('date', cfg.inicio), hora = entrada('time', cfg.hora), dias = (cfg.dias || []).slice(), cx = h('div', { class: 'botoes', role: 'group', 'aria-label': 'Dias de jogo da liga' });
    DIAS.forEach(function (d, i) {
      var b = h('input', { type: 'checkbox', checked: dias.indexOf(i) >= 0 });
      b.addEventListener('change', function () { dias = dias.filter(function (x) { return x !== i; }); if (b.checked) dias.push(i); });
      cx.appendChild(h('label', { class: 'linha' }, b, d));
    });
    return cartao('Formato da liga principal',
      h('p', { class: 'ajuda' }, 'Dá pra mudar só antes do primeiro jogo. O calendário inteiro é refeito.'),
      h('div', { class: 'campos' }, campo('Formato', turnos), campo('Estreia', inicio), campo('Hora', hora)), cx,
      h('div', { class: 'botoes' }, botao('Refazer o calendário', function () {
        if (!confirm('Refazer o calendário da liga principal? Os horários de todos os jogos mudam.')) return;
        acao(G.refazerCalendario(liga, { turnos: +turnos.value, inicio: inicio.value, hora: hora.value, dias: dias }), function (r) { return 'Calendário refeito: ' + r.jogos + ' jogos.'; });
      }, 'principal')));
  }
  // um jogo numa linha: escudo, sigla, placar (ou horário), sigla, escudo e o botão
  function linhaJogo(j) {
    var casa = liga.clubes[j.casa], fora = liga.clubes[j.fora];
    var pen = j.penaltis ? ' (pên. ' + j.penaltis[0] + ' x ' + j.penaltis[1] + ')' : '';
    var meio = j.placar ? h('strong', { class: 'placar' }, j.placar[0] + ' x ' + j.placar[1], pen ? h('small', {}, pen) : null) : h('span', { class: 'hora' }, j.inicio ? G.horaLocal(j.inicio, liga.config.fuso) : 'sem hora');
    var am = !j.rodada, tor = j.torneio && G.torneioDe ? G.torneioDe(liga, j.torneio) : null, nf = j.nomeFase || '';
    var curto = tor ? (/^Final/.test(nf) ? 'FIN' : /^Semi/.test(nf) ? 'SF' : /^Quartas/.test(nf) ? 'QF' : /^Oitavas/.test(nf) ? 'OIT' : /^Primeira/.test(nf) ? '1F' : 'R' + (String(nf).match(/\d+/) || [j.leva])[0]) : am ? 'AM' : 'R' + j.rodada;
    var rotulo = tor ? tor.nome + ', ' + nf : am ? 'Amistoso' : 'Rodada ' + j.rodada;
    return h('div', { class: 'linha-jogo', role: 'group', 'aria-label': rotulo + ': ' + casa.nome + (j.placar ? ' ' + j.placar[0] + ' x ' + j.placar[1] + pen + ' ' : ' contra ') + fora.nome },
      h('span', { class: 'rod', title: rotulo }, curto),
      h('span', { class: 'lado casa' }, h('span', { class: 'nome-time' }, casa.nome), escudoCanvas(j.casa, 48)),
      meio,
      h('span', { class: 'lado fora' }, escudoCanvas(j.fora, 48), h('span', { class: 'nome-time' }, fora.nome)),
      botaoAssistir(j));
  }
  // ranking (como o da Conmebol): jogos da liga e amistosos marcados, todos valem
  function cartaoRanking(minha) {
    var tb = h('tbody', {}), rk = G.ranking ? G.ranking(liga) : [];
    rk.forEach(function (t, i) {
      tb.appendChild(h('tr', { class: t.sigla === minha ? 'meu' : '' },
        h('td', { class: 'pos' }, h('span', { class: 'pos-n' }, String(i + 1))),
        h('th', { scope: 'row', class: 'time-col' }, h('span', { class: 'time-cel' }, escudoCanvas(t.sigla, 40), h('span', { class: 'nome-time' }, t.nome))),
        h('td', { class: 'num pts' }, String(t.pts)), h('td', { class: 'num' }, String(t.j)), h('td', { class: 'num opc' }, String(t.amistosos)),
        h('td', { class: 'num' }, (t.sg > 0 ? '+' : '') + t.sg)));
    });
    var cab = [['Pos', 'pos'], ['Time', ''], ['Pts', 'num'], ['J', 'num'], ['Amist.', 'num opc'], ['SG', 'num']];
    return cartao('Ranking HubLab', h('div', { class: 'tabela-rolagem' }, h('table', { class: 'classificacao' }, h('caption', { class: 'sr-only' }, 'Ranking com jogos da liga e amistosos'),
      h('thead', {}, h('tr', {}, cab.map(function (x) { return h('th', { class: x[1], scope: 'col' }, x[0]); }))), tb)),
      h('p', { class: 'ajuda' }, 'Como o ranking da Conmebol: conta os jogos da liga e os amistosos marcados. Vitória 3, empate 1. A classificação do campeonato continua só com os jogos da liga.'));
  }
  // amistosos: marcar com outro time, aceitar ou recusar, e a lista dos que vão acontecer
  function cartaoAmistosos(c) {
    var lista = (liga.amistosos || []).filter(function (a) { return a.status === 'aceito' || a.status === 'proposto'; });
    var corpo = h('div', {});
    var marcados = lista.filter(function (a) { return a.status === 'aceito'; });
    if (marcados.length) {
      var l = h('div', { class: 'jogos-lista' }); marcados.forEach(function (a) { l.appendChild(linhaJogo(a)); }); corpo.appendChild(l);
    } else corpo.appendChild(h('p', {}, 'Nenhum amistoso marcado ainda.'));
    lista.filter(function (a) { return a.status === 'proposto'; }).forEach(function (a) {
      var casa = liga.clubes[a.casa], fora = liga.clubes[a.fora], quando = a.inicio ? G.horaLocal(a.inicio, liga.config.fuso) : 'sem hora';
      var meu = podeMexer(a.fora) && (c.sigla === a.fora || (servidor && servidor.admin));
      corpo.appendChild(h('div', { class: 'linha-proposta' }, h('p', {}, casa.nome + ' chamou ' + fora.nome + ' pra um amistoso (' + quando + '). Esperando ' + fora.nome + ' responder.'),
        meu ? h('div', { class: 'botoes' },
          botao('Aceitar', function () { acao(G.responderAmistoso(liga, a.id, a.fora, true), 'Amistoso marcado. Ele não vale ponto.'); }, 'principal'),
          botao('Recusar', function () { acao(G.responderAmistoso(liga, a.id, a.fora, false), 'Amistoso recusado.'); })) : null));
    });
    if (c.sigla && podeMexer(c.sigla)) {
      var outros = liga.ordem.filter(function (s) { return s !== c.sigla; }).map(function (s) { return [s, liga.clubes[s].nome]; });
      var adv = selecao(outros, outros[0] && outros[0][0], { id: 'in-amistoso-adv' });
      var quando2 = entrada('datetime-local', '', { id: 'in-amistoso-hora', required: true });
      corpo.appendChild(h('div', { class: 'campos' }, campo('Contra quem', adv), campo('Dia e hora', quando2),
        botao('Chamar pro amistoso', function () {
          var ms = Date.parse(quando2.value);
          if (!quando2.value || isNaN(ms)) return aviso('Escolha o dia e a hora do amistoso.', true);
          if (ms < Date.now() + 10 * 60000) return aviso('Marque o amistoso pra daqui a pelo menos 10 minutos.', true);
          acao(G.proporAmistoso(liga, c.sigla, adv.value, new Date(ms).toISOString()), function (r) {
            return r.amistoso && r.amistoso.status === 'aceito' ? 'Amistoso marcado. Ele não vale ponto.' : r.amistoso && r.amistoso.status === 'recusado' ? 'O outro time recusou. Tente outro.' : 'Convite mandado. Falta o outro time aceitar.';
          });
        }, 'principal')));
    }
    return cartao('Amistosos', corpo, h('p', { class: 'ajuda' }, 'Os dois times precisam aceitar. O amistoso passa no horário, ao vivo, e não vale ponto (a classificação é só com os jogos da liga).'));
  }
  // próximo adversário na tabela: escudo pequeno e a sigla, com o nome pra quem usa leitor de tela
  function proximoNaTabela(sigla) {
    var j = G.proximoJogoDe ? G.proximoJogoDe(liga, sigla) : null; if (!j) return h('span', { class: 'ajuda' }, '–');
    var adv = j.casa === sigla ? j.fora : j.casa, c = liga.clubes[adv]; if (!c) return h('span', { class: 'ajuda' }, '–');
    return h('span', { class: 'prox', 'aria-label': (j.casa === sigla ? 'Em casa contra ' : 'Fora contra ') + c.nome }, escudoCanvas(adv, 40),
      h('span', { 'aria-hidden': 'true' }, (j.casa === sigla ? '' : '@') + adv));
  }
  // tabela de classificação: posição, escudo, pontos em destaque, últimos 5 jogos
  function cartaoTabela(minha) {
    var tb = h('tbody', {}), tab = G.tabela(liga);
    tab.forEach(function (t, i) {
      var forma = h('span', { class: 'forma', 'aria-label': t.forma.length ? 'Últimos jogos: ' + t.forma.map(function (x) { return x === 'V' ? 'vitória' : x === 'E' ? 'empate' : 'derrota'; }).join(', ') : 'Sem jogos' });
      t.forma.forEach(function (x) { forma.appendChild(h('span', { class: 'f-' + x, 'aria-hidden': 'true' }, x)); });
      if (!t.forma.length) forma.appendChild(h('span', { class: 'ajuda', 'aria-hidden': 'true' }, '–'));
      tb.appendChild(h('tr', { class: (t.sigla === minha ? 'meu ' : '') + (i === 0 && t.j > 0 ? 'lider' : '') },
        h('td', { class: 'pos' }, h('span', { class: 'pos-n' }, String(i + 1))),
        h('th', { scope: 'row', class: 'time-col' }, h('span', { class: 'time-cel' }, escudoCanvas(t.sigla, 48), h('span', {}, h('span', { class: 'nome-time' }, t.nome), h('small', {}, t.sigla)))),
        h('td', { class: 'num pts' }, String(t.pts)), h('td', { class: 'num' }, String(t.j)), h('td', { class: 'num opc' }, String(t.v)),
        h('td', { class: 'num opc' }, String(t.e)), h('td', { class: 'num opc' }, String(t.d)), h('td', { class: 'num opc' }, t.gp + ':' + t.gc),
        h('td', { class: 'num' }, (t.sg > 0 ? '+' : '') + t.sg),
        h('td', { class: 'num opc aprov-col' }, h('span', { class: 'aprov' }, h('span', { class: 'aprov-barra', 'aria-hidden': 'true' }, h('span', { style: 'width:' + Math.max(0, Math.min(100, t.aprov)) + '%' })), t.aprov + '%')),
        h('td', { class: 'forma-col' }, forma), h('td', { class: 'prox-col' }, proximoNaTabela(t.sigla))));
    });
    var cab = [['Pos', 'pos'], ['Time', ''], ['Pts', 'num'], ['J', 'num'], ['V', 'num opc'], ['E', 'num opc'], ['D', 'num opc'], ['Gols', 'num opc'], ['SG', 'num'], ['%', 'num opc'], ['Últimos 5', 'forma-col'], ['Próximo', 'prox-col']];
    var lider = tab[0], vice = tab[1], jogou = tab.some(function (t) { return t.j > 0; });
    var resumo = jogou && lider ? 'Rodada ' + (liga.rodadaAtual || 1) + ' • ' + lider.nome + ' lidera com ' + lider.pts + (lider.pts === 1 ? ' ponto' : ' pontos') +
      (vice ? (lider.pts - vice.pts > 0 ? ', ' + (lider.pts - vice.pts) + ' à frente do ' + vice.nome : ', empatado com o ' + vice.nome + ' nos pontos') : '') + '.' : 'A tabela começa a andar depois da primeira rodada.';
    return cartao('Classificação', h('p', { class: 'resumo-tabela' }, resumo), h('div', { class: 'tabela-rolagem' }, h('table', { class: 'classificacao' }, h('caption', { class: 'sr-only' }, 'Classificação da liga'),
      h('thead', {}, h('tr', {}, cab.map(function (x) { return h('th', { class: x[1], scope: 'col' }, x[0]); }))), tb)),
      h('p', { class: 'ajuda' }, 'Pts pontos • J jogos • V vitórias • E empates • D derrotas • SG saldo de gols • % aproveitamento • Próximo: o adversário do próximo jogo.'));
  }

  // =================== JOGADORES (artilharia, assistências, cartões) ===================
  function telaJogadores(m) {
    m.appendChild(h('h2', {}, 'Jogadores da liga'));
    var e = G.estatisticasJogadores(liga);
    if (!e.artilharia.length && !e.assistencias.length && !e.cartoes.length) {
      var prim = liga.jogos[0];
      m.appendChild(cartao('Ainda sem números', h('p', {}, 'Artilharia, assistências e cartões aparecem aqui depois da primeira rodada' + (prim ? ' (' + G.horaLocal(prim.inicio, liga.config.fuso) + ').' : '.'))));
      return;
    }
    function ranking(titulo, lista, valor, rotulo) {
      var ol = h('ol', { class: 'ranking' });
      lista.slice(0, 10).forEach(function (x, i) {
        ol.appendChild(h('li', {}, h('span', { class: 'pos-n' }, String(i + 1)), escudoCanvas(x.sigla, 40),
          h('span', { class: 'quem' }, h('span', { class: 'nome-time' }, x.nome), h('small', {}, x.time)), h('span', { class: 'valor', 'aria-label': rotulo(x) }, valor(x))));
      });
      if (!lista.length) ol.appendChild(h('li', { class: 'ajuda' }, 'Ninguém ainda.'));
      return h('section', { class: 'cartao' }, h('h3', {}, titulo), ol);
    }
    m.appendChild(h('div', { class: 'grade-rank' },
      ranking('⚽ Artilharia', e.artilharia, function (x) { return String(x.gols); }, function (x) { return x.gols + (x.gols > 1 ? ' gols' : ' gol'); }),
      ranking('🅰 Assistências', e.assistencias, function (x) { return String(x.assist); }, function (x) { return x.assist + (x.assist > 1 ? ' assistências' : ' assistência'); }),
      ranking('🟨 Cartões', e.cartoes, function (x) { return (x.amarelos ? '🟨' + x.amarelos : '') + (x.vermelhos ? ' 🟥' + x.vermelhos : ''); },
        function (x) { return x.amarelos + (x.amarelos === 1 ? ' amarelo' : ' amarelos') + (x.vermelhos ? ' e ' + x.vermelhos + (x.vermelhos > 1 ? ' vermelhos' : ' vermelho') : ''); })));
    m.appendChild(h('p', { class: 'ajuda' }, 'Conta só jogo da liga (amistoso não entra). Assistência é o último passe certo antes do gol.'));
  }

  // centros do clube (CT, médico e base) e descanso do elenco: dinheiro do jogo, nada cobra dinheiro de verdade
  function cartaoCentros(c, pode) {
    if (!G.CENTROS || !G.melhorarCentro) return null;
    var ce = G.centros ? G.centros(c) : (c.centros || {}), ul = h('ul', {});
    Object.keys(G.CENTROS).forEach(function (k) {
      var nv = ce[k] | 0, custo = nv < 5 ? G.CUSTO_CENTRO[nv + 1] : 0;
      ul.appendChild(h('li', {}, h('div', { class: 'botoes' }, h('span', {}, G.CENTROS[k].nome + ': nível ' + nv + ' de 5'), barra(nv, 5),
        custo ? botao('Subir pro nível ' + (nv + 1) + ' (' + dinheiro(custo) + ')', function () { acao(G.melhorarCentro(liga, c.sigla, k), G.CENTROS[k].nome + ' no nível ' + (nv + 1) + '.'); }, '', { disabled: !pode }) : h('span', { class: 'pill ok' }, 'no máximo')),
        h('p', { class: 'ajuda' }, G.CENTROS[k].desc)));
    });
    var cansados = c.elenco.filter(function (j) { return !(j.lesao > 0) && j.energia < 70; }).sort(function (a, b) { return a.energia - b.energia; });
    var sj = selecao(cansados.length ? cansados.map(function (j) { return [j.id, j.nome + ' (' + Math.round(j.energia) + '% de energia)']; }) : [['', 'Ninguém cansado agora']], cansados.length ? cansados[0].id : '', { disabled: !pode || !cansados.length });
    var folga = h('div', {},
      h('p', { class: 'ajuda' }, 'A energia volta sozinha com o tempo (mais rápido com centro médico) e no fim de cada rodada. Folga recupera na hora, mas o jogador perde um pouco de ritmo; cada um folga uma vez por rodada.'),
      h('div', { class: 'campos' }, campo('Folga pra um jogador (+25 de energia)', sj),
        botao('Dar folga', function () { if (!sj.value) return aviso('Ninguém cansado pra folgar.', true); acao(G.darFolga(liga, c.sigla, sj.value), 'Folga dada.'); }, '', { disabled: !pode || !cansados.length })),
      h('div', { class: 'botoes' }, botao('Folga pro elenco todo (+15 de energia)', function () { acao(G.darFolga(liga, c.sigla, 'todos'), function (r) { return r.quantos + ' jogadores folgaram.'; }); }, '', { disabled: !pode })));
    return cartao('Centros do clube e descanso', ul, folga);
  }

  // =================== ESTÁDIO ===================
  function telaEstadio(m) {
    var c = clube(), r = resumo(), pode = podeMexer(), e = c.estadio;
    m.appendChild(h('h2', {}, 'Estádio: ' + e.nome));
    if (aviseSemPermissao(m)) return;
    m.appendChild(h('p', {}, 'Capacidade: ', h('strong', {}, G.capacidade(e).toLocaleString('pt-BR') + ' lugares'), '. Nível ' + G.nivelEstadio(e) + '.'));
    var ul = h('ul', {});
    r.obras.forEach(function (o) {
      ul.appendChild(h('li', { class: 'botoes' }, h('span', {}, o.nome + ': nível ' + o.nivel + ' de ' + o.max), barra(o.nivel, o.max),
        o.custo > 0 ? botao('Melhorar (' + dinheiro(o.custo) + ')', function () { acao(G.melhorarEstadio(liga, c.sigla, o.setor), 'Obra feita.'); }, '', { disabled: !pode }) : h('span', { class: 'pill ok' }, 'no máximo')));
    });
    m.appendChild(cartao('Obras', ul));
    m.appendChild(cartaoCentros(c, pode));
    var EP = window.LigaEstadio;
    var nome = entrada('text', e.nome, { maxlength: 40 }), c1 = corVisual(e.corAssento || c.cores.primaria), c2 = corVisual(e.corAssento2 || c.cores.secundaria);
    var mos = selecao([['lisa', 'Lisa'], ['listras', 'Listras'], ['xadrez', 'Xadrez'], ['sigla', 'Sigla do time']], e.mosaico || 'lisa');
    var band = selecao([[0, 'Nenhuma'], [1, '1'], [2, '2'], [3, '3']], e.bandeiras || 0);
    var rasc = { pecas: EP ? EP.pecasDe(e) : {}, cantos: EP ? EP.cantosDe(e) : {}, teloes: EP && EP.teloesDe ? EP.teloesDe(e).slice() : ['norte'],
                 extras: EP && EP.extrasDe ? EP.extrasDe(e) : { estacionamento: 1, medico: false, ct: false },
                 patroGol: { txt: (e.patroGol && e.patroGol.txt) || '', arte: !(e.patroGol && e.patroGol.arte === false) },
                 rede: { tipo: (e.rede && e.rede.tipo) || 'quadrada', cor: (e.rede && e.rede.cor) || 'branca' },
                 placas: { fundo: (e.placas && e.placas.fundo) || 'liga', frente: (e.placas && e.placas.frente) || 'liga', arena: (e.placas && e.placas.arena) || '' } };
    function salvarTudo() {
      acao(G.personalizarEstadio(liga, c.sigla, { nome: nome.value, corAssento: c1.value, corAssento2: c2.value, mosaico: mos.value, bandeiras: +band.value,
        pecas: rasc.pecas, cantos: rasc.cantos, teloes: rasc.teloes, extras: rasc.extras, patroGol: rasc.patroGol, rede: rasc.rede, placas: rasc.placas }), 'Estádio salvo. Aparece no jogo 3D.');
    }
    if (EP) {
      var parte = 'leste';
      var mapa = h('canvas', { width: 700, height: 540, class: 'mapa-estadio', role: 'img', 'aria-label': 'Desenho do estádio visto de cima' });
      var descMapa = h('p', { class: 'dica', 'aria-live': 'polite' });
      function estRasc() { return Object.assign({}, e, { pecas: rasc.pecas, cantos: rasc.cantos, teloes: rasc.teloes, extras: rasc.extras, patroGol: rasc.patroGol, rede: rasc.rede, placas: rasc.placas, corAssento: c1.value, corAssento2: c2.value }); }
      // ver de cima (2D) ou o estádio de verdade em 3D, o mesmo do jogo
      var modoVer = '2d', previa3d = null, cv3d = h('canvas', { class: 'mapa-estadio mapa-3d', tabindex: '0', role: 'img', 'aria-label': 'Estádio em 3D. Arraste pra girar, roda ou pinça pra aproximar, setas também giram.', hidden: true });
      var aviso3d = h('p', { class: 'dica', 'aria-live': 'polite' });
      var bt2d = h('button', { type: 'button', 'aria-pressed': 'true', onclick: function () { verEm('2d'); } }, 'Ver de cima (2D)');
      var bt3d = h('button', { type: 'button', 'aria-pressed': 'false', onclick: function () { verEm('3d'); } }, 'Ver em 3D');
      var tempo3d = 0;
      function atualizar3d() {
        if (modoVer !== '3d' || !previa3d) return;
        clearTimeout(tempo3d);
        tempo3d = setTimeout(function () { try { previa3d.mostrar(Object.assign(estRasc(), { mosaico: mos.value, bandeiras: +band.value }), { primaria: c.cores.primaria, secundaria: c.cores.secundaria, sigla: c.sigla }); } catch (er) { aviso3d.textContent = 'Não deu pra montar o 3D agora.'; } }, 120);
      }
      function verEm(modo) {
        modoVer = modo; bt2d.setAttribute('aria-pressed', String(modo === '2d')); bt3d.setAttribute('aria-pressed', String(modo === '3d'));
        mapa.hidden = modo !== '2d'; cv3d.hidden = modo !== '3d';
        if (modo === '3d') {
          if (!window.LigaEstadio3D) { aviso3d.textContent = 'O 3D não carregou. Confira a internet.'; return; }
          aviso3d.textContent = previa3d ? '' : 'Carregando o estádio em 3D...';
          previa3d = previa3d || new window.LigaEstadio3D.Previa(cv3d);
          previa3d.abrir(Object.assign(estRasc(), { mosaico: mos.value, bandeiras: +band.value }), { primaria: c.cores.primaria, secundaria: c.cores.secundaria, sigla: c.sigla })
            .then(function () { aviso3d.textContent = 'Arraste pra girar. Roda do mouse ou pinça aproxima.'; cv3d.focus(); }, function () { verEm('2d'); aviso3d.textContent = 'Seu aparelho não abriu o 3D (ou está sem internet). Fica o desenho de cima.'; });
        } else aviso3d.textContent = '';
      }
      function desenharMapa() {
        atualizar3d();
        try { EP.desenharMapa(mapa.getContext('2d'), mapa.width, mapa.height, estRasc(), { destaque: EP.LADOS.indexOf(parte) >= 0 ? parte : null }); } catch (er) { /* sem canvas */ }
        var nomes = {}; EP.FORMAS.forEach(function (f) { nomes[f.id] = f.nome; }); var nc = {}; EP.CANTOS.forEach(function (f) { nc[f.id] = f.nome; });
        descMapa.textContent = EP.LADOS.map(function (l) { return l.charAt(0).toUpperCase() + l.slice(1) + ': ' + nomes[rasc.pecas[l]] + ' (nível ' + (e[l] | 0) + ')'; }).join('. ') +
          '. Cantos: ' + Object.keys(EP.CANTOS_LADO).map(function (k) { return nc[rasc.cantos[k]]; }).join(', ') + '.';
      }
      var abas = h('div', { class: 'abas-estadio', role: 'group', 'aria-label': 'Qual parte do estádio' });
      var area = h('div', {});
      function mostrar() {
        abas.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.parte === parte ? 'true' : 'false'); });
        area.innerHTML = '';
        if (parte === 'teloes') {
          var nTel = e.telao | 0;
          area.appendChild(h('h4', {}, 'Onde ficam os telões'));
          area.appendChild(h('p', { class: 'dica' }, nTel ? 'Os telões ficam em cima, atrás da arquibancada, sem tapar cadeira. Marque um ou mais lugares.' : 'O estádio ainda não tem telão: faça a obra "Telão" em Obras. Dá pra deixar os lugares escolhidos desde já.'));
          var gradeT = h('div', { class: 'campos' });
          (EP.LUGARES || []).forEach(function (l) {
            var cb = h('input', { type: 'checkbox' }); cb.checked = rasc.teloes.indexOf(l) >= 0;
            cb.addEventListener('change', function () {
              rasc.teloes = rasc.teloes.filter(function (x) { return x !== l; }); if (cb.checked) rasc.teloes.push(l);
              if (!rasc.teloes.length) { rasc.teloes = ['norte']; mostrar(); }
              desenharMapa();
            });
            gradeT.appendChild(h('label', { class: 'linha' }, cb, (EP.NOMES_LUGAR && EP.NOMES_LUGAR[l]) || l));
          });
          area.appendChild(gradeT);
          return;
        }
        if (parte === 'fora') {
          var est = selecao([[0, 'Sem estacionamento'], [1, 'Estacionamento pequeno'], [2, 'Estacionamento grande']], rasc.extras.estacionamento);
          var med = h('input', { type: 'checkbox' }), ct = h('input', { type: 'checkbox' }); med.checked = !!rasc.extras.medico; ct.checked = !!rasc.extras.ct;
          est.addEventListener('change', function () { rasc.extras.estacionamento = +est.value; desenharMapa(); });
          med.addEventListener('change', function () { rasc.extras.medico = med.checked; desenharMapa(); });
          ct.addEventListener('change', function () { rasc.extras.ct = ct.checked; desenharMapa(); });
          area.appendChild(h('h4', {}, 'Lado de fora do estádio'));
          area.appendChild(h('p', { class: 'dica' }, 'Aparece em volta do estádio, no desenho de cima, no 3D e no jogo.'));
          area.appendChild(h('div', { class: 'campos' }, campo('Estacionamento', est)));
          area.appendChild(h('label', { class: 'linha' }, med, 'Centro médico'));
          area.appendChild(h('label', { class: 'linha' }, ct, 'CT (centro de treinamento)'));
          return;
        }
        if (parte === 'placas') {
          var txt = entrada('text', rasc.patroGol.txt, { maxlength: 22, placeholder: 'Ex.: LOJA DO ZÉ' }), usaArte = h('input', { type: 'checkbox' }); usaArte.checked = rasc.patroGol.arte;
          txt.addEventListener('input', function () { rasc.patroGol.txt = txt.value; atualizar3d(); });
          usaArte.addEventListener('change', function () { rasc.patroGol.arte = usaArte.checked; atualizar3d(); });
          area.appendChild(h('h4', {}, 'Placas do lado do gol'));
          area.appendChild(h('p', { class: 'dica' }, 'São os tapetes de patrocínio no gramado, dos dois lados de cada gol, que a TV mostra em pé. Sem texto, vai o patrocínio da camisa.'));
          area.appendChild(h('div', { class: 'campos' }, campo('Texto da placa', txt)));
          area.appendChild(h('label', { class: 'linha' }, usaArte, 'Usar a arte de patrocínio que o time subiu (em Clube), quando tiver'));
          // placas de LED atrás dos gols e a do outro lado do campo (a que fica de frente pra câmera da TV)
          var pFundo = selecao([['liga', 'Patrocínios da liga (LED correndo)'], ['arena', 'Nome da arena'], ['time', 'Escudo e nome do time'], ['texto', 'Texto da placa do gol (acima)']], rasc.placas.fundo);
          var pFrente = selecao([['liga', 'Patrocínios da liga (LED correndo)'], ['arena', 'Nome da arena com o escudo']], rasc.placas.frente);
          var pArena = entrada('text', rasc.placas.arena, { maxlength: 30, placeholder: e.nome || 'Ex.: Detto Arena' });
          pFundo.addEventListener('change', function () { rasc.placas.fundo = pFundo.value; atualizar3d(); });
          pFrente.addEventListener('change', function () { rasc.placas.frente = pFrente.value; atualizar3d(); });
          pArena.addEventListener('input', function () { rasc.placas.arena = pArena.value; atualizar3d(); });
          area.appendChild(h('h4', {}, 'Placas de LED'));
          area.appendChild(h('div', { class: 'campos' }, campo('Atrás dos gols', pFundo), campo('Do outro lado (de frente pra TV)', pFrente), campo('Nome da arena nas placas', pArena)));
          area.appendChild(h('p', { class: 'dica' }, 'Sem nome aqui, vai o nome do estádio.'));
          // rede do gol
          var rTipo = selecao([['quadrada', 'Quadrada (caixote)'], ['veu', 'Véu (funda embaixo)'], ['favo', 'Favo (hexágono)']], rasc.rede.tipo);
          var rCor = selecao([['branca', 'Branca'], ['preta', 'Preta'], ['time', 'Cor do time'], ['listrada', 'Listrada nas cores do time']], rasc.rede.cor);
          rTipo.addEventListener('change', function () { rasc.rede.tipo = rTipo.value; atualizar3d(); });
          rCor.addEventListener('change', function () { rasc.rede.cor = rCor.value; atualizar3d(); });
          area.appendChild(h('h4', {}, 'Rede do gol'));
          area.appendChild(h('div', { class: 'campos' }, campo('Tipo da rede', rTipo), campo('Cor da rede', rCor)));
          area.appendChild(h('p', { class: 'dica' }, 'No gol a bola bate no fundo da rede e ela balança.'));
          return;
        }
        if (parte !== 'cantos') {
          var nivel = e[parte] | 0, nomesF = {}, descF = {}; EP.FORMAS.forEach(function (f) { nomesF[f.id] = f.nome; descF[f.id] = f.desc; });
          var info = h('p', { class: 'dica' });
          var esc = escolhaVisual(EP.FORMAS.map(function (f) { return f.id; }), rasc.pecas[parte], nomesF,
            function (ctx, w, hh, id) { EP.miniatura(ctx, w, hh, id, Math.max(1, nivel), c1.value, c2.value); }, 'Formato da arquibancada ' + parte, 96);
          function dizer() { info.textContent = nomesF[esc.value] + ': ' + descF[esc.value] + (nivel ? '' : ' Esse lado ainda está no nível 0: faça a obra pra ele aparecer.'); }
          esc.addEventListener('change', function () { rasc.pecas[parte] = esc.value; dizer(); desenharMapa(); });
          dizer();
          area.appendChild(h('h4', {}, EP.NOMES_LADO[parte] + ', nível ' + nivel));
          area.appendChild(esc); area.appendChild(info);
        } else {
          var nomesC = {}; EP.CANTOS.forEach(function (f) { nomesC[f.id] = f.nome; });
          var idsC = EP.CANTOS.map(function (f) { return f.id; }), primeiro = null;
          Object.keys(EP.CANTOS_LADO).forEach(function (k) {
            var ec = escolhaVisual(idsC, rasc.cantos[k], nomesC, function (ctx, w, hh, id) { EP.miniaturaCanto(ctx, w, hh, id, c1.value); }, 'Canto ' + EP.NOMES_CANTO[k], 72);
            ec.addEventListener('change', function () { rasc.cantos[k] = ec.value; desenharMapa(); });
            if (!primeiro) primeiro = ec;
            area.appendChild(h('h4', {}, 'Canto ' + EP.NOMES_CANTO[k])); area.appendChild(ec);
          });
          area.appendChild(h('div', { class: 'botoes' }, botao('Usar o do primeiro canto nos 4', function () {
            Object.keys(EP.CANTOS_LADO).forEach(function (k) { rasc.cantos[k] = primeiro.value; }); mostrar(); desenharMapa();
          })));
        }
      }
      var NOME_ABA = { cantos: 'Cantos', teloes: 'Telões', fora: 'Lado de fora', placas: 'Placas e rede' };
      EP.LADOS.concat(['cantos', 'teloes', 'fora', 'placas']).forEach(function (l) {
        abas.appendChild(h('button', { type: 'button', 'data-parte': l, onclick: function () { parte = l; mostrar(); desenharMapa(); } }, NOME_ABA[l] || l.charAt(0).toUpperCase() + l.slice(1)));
      });
      [c1, c2].forEach(function (x) { x.addEventListener('change', function () { desenharMapa(); mostrar(); }); });
      [mos, band].forEach(function (x) { x.addEventListener('change', atualizar3d); });
      mostrar(); desenharMapa();
      m.appendChild(cartao('Montar o estádio por peças (de graça)',
        h('p', { class: 'dica' }, 'Escolha o formato de cada arquibancada e dos cantos, que vão se encaixando no desenho. O nível de cada lado (obras) dá o tamanho; o formato muda o desenho, em todo nível.'),
        h('div', { class: 'estadio-montar' },
          h('div', { class: 'previa-fixa' }, h('div', { class: 'abas-estadio', role: 'group', 'aria-label': 'Como ver o estádio' }, bt2d, bt3d), mapa, cv3d, aviso3d),
          h('div', {}, descMapa, abas, area, h('div', { class: 'botoes' }, botao('Salvar estádio', salvarTudo, 'principal'))))));
    }
    m.appendChild(cartao('Deixar com a cara do time (de graça)',
      h('div', { class: 'campos' }, campo('Nome do estádio', nome), campo('Cor das cadeiras', c1), campo('Segunda cor', c2), campo('Mosaico', mos), campo('Bandeirões', band)),
      botao('Salvar estádio', salvarTudo, 'principal')));
  }

  // =================== CLUBE: dados, uniforme, bandeira e camisa da torcida ===================
  function telaClube(m) {
    var c = clube(), pode = podeMexer(), idt = c.identidade || {}, u = c.uniforme || {};
    m.appendChild(h('h2', {}, 'Clube e uniforme'));
    if (aviseSemPermissao(m)) return;
    // dados
    var nome = entrada('text', c.nome, { maxlength: 40 }), p1, p2, insta = entrada('text', c.insta || '', { maxlength: 31, placeholder: '@dotime' });
    var cartaoDados = h('section', {}); m.appendChild(cartaoDados);
    // uniforme
    var cvU = h('canvas', { width: 520, height: 400, class: 'previa', role: 'img' });
    var escudoFn = function (ctx, t) { if (!(ESC && ESC.desenharDoTime(ctx, t, c.sigla)) && V) V.desenharEscudo(ctx, t, c.cores, c.sigla); };
    p1 = corVisual(c.cores.primaria); p2 = corVisual(c.cores.secundaria);
    var dt = corVisual(u.detalhe || c.cores.secundaria), ca = corVisual(u.calcao || '#ffffff'), me = corVisual(u.meiao || c.cores.primaria), gk = corVisual(u.goleiro || '#f97316');
    var miniCamisa = function (cor1, cor2) { return function (ctx, w, hh, id) { A.miniaturaCamisa(ctx, w, hh, id, cor1().value, cor2().value); }; };
    var mod = escolhaVisual(A.MODELOS, u.modelo || 'lisa', A.NOMES_MODELOS, miniCamisa(function () { return p1; }, function () { return p2; }), 'Modelo da camisa');
    var pat = entrada('text', u.patrocinio || '', { maxlength: 20, placeholder: 'patrocínio' });
    var gol = selecao([['redonda', 'Redonda'], ['v', 'Em V'], ['polo', 'Polo (colarinho)'], ['alta', 'Gola alta'], ['henley', 'Com botão (henley)'], ['retro', 'Retrô larga'], ['friso', 'Redonda com friso']], u.gola || 'redonda');
    var mgt = selecao([['curta', 'Curta'], ['longa', 'Comprida']], u.mangaTipo || 'curta');
    var pun = selecao([['liso', 'Punho liso'], ['colorido', 'Punho colorido'], ['listrado', 'Punho listrado']], u.punho || 'liso');
    var tec = selecao([['liso', 'Liso'], ['dryfit', 'Dry-fit (furinhos)'], ['favo', 'Favo de mel'], ['listrinha', 'Listrinha fina'], ['diagonal', 'Diagonal'], ['algodao', 'Algodão retrô'], ['quadriculado', 'Quadriculado']], u.tecido || 'liso');
    var FONTES_UNI = [['bloco', 'Bloco (grossa)'], ['condensada', 'Condensada'], ['classica', 'Clássica (com serifa)'], ['arredondada', 'Arredondada'], ['moderna', 'Moderna'], ['retro', 'Retrô (inclinada)'], ['maquina', 'Máquina de escrever']];
    var fnum = selecao(FONTES_UNI, u.fonteNumero || 'bloco'), cnum = selecao([['sim', 'Com contorno'], ['nao', 'Sem contorno']], u.contornoNumero || 'sim');
    var emb = selecao([['escudo', 'Escudo do time'], ['sigla', 'Só a sigla'], ['circulo', 'Sigla no círculo'], ['bordado', 'Sigla bordada (círculo grosso)'], ['nenhum', 'Sem emblema']], u.emblema || 'escudo');
    var pemb = selecao([['peito', 'No peito'], ['centro', 'No meio do peito']], u.posEmblema || 'peito'), femb = selecao(FONTES_UNI, u.fonteEmblema || 'bloco');
    var cn = corVisual(u.numero || (A.claro && A.claro(c.cores.primaria) ? '#111111' : '#ffffff'));
    var rs = idt.reserva || {}, r1 = corVisual(rs.primaria || c.cores.secundaria), r2 = corVisual(rs.secundaria || c.cores.primaria);
    var rmod = escolhaVisual(A.MODELOS, rs.modelo || 'lisa', A.NOMES_MODELOS, miniCamisa(function () { return r1; }, function () { return r2; }), 'Modelo da camisa reserva', 52);
    function opU() { return { primaria: p1.value, secundaria: p2.value, modelo: mod.value, calcao: ca.value, meiao: me.value, goleiro: gk.value, detalhe: dt.value, patrocinio: pat.value, sigla: c.sigla, numero: 10, escudo: escudoFn, gola: gol.value, mangaTipo: mgt.value, punho: pun.value, tecido: tec.value, fonteNumero: fnum.value, contornoNumero: cnum.value, emblema: emb.value, posEmblema: pemb.value, fonteEmblema: femb.value, corNumero: cn.value, reserva: { modelo: rmod.value, primaria: r1.value, secundaria: r2.value } }; }
    function previaU() { var o = opU(); A.desenharUniforme(cvU.getContext('2d'), cvU.width, cvU.height, o); cvU.setAttribute('aria-label', A.descreverUniforme(o)); }
    [p1, p2].forEach(function (x) { x.addEventListener('change', function () { mod.redesenhar(); }); });
    [r1, r2].forEach(function (x) { x.addEventListener('change', function () { rmod.redesenhar(); }); });
    [mod, ca, me, gk, dt, pat, gol, mgt, pun, tec, fnum, cnum, emb, pemb, femb, cn, rmod, r1, r2, p1, p2].forEach(function (x) { x.addEventListener('input', previaU); x.addEventListener('change', previaU); });
    // uniformes prontos: um toque preenche modelo e cores (dá pra mexer depois em cada parte, e só vale ao salvar)
    var UNIF = window.LigaUniformes, prontos = h('div', { class: 'escolha-visual prontos-uni', role: 'group', 'aria-label': 'Uniformes prontos' });
    ((UNIF && UNIF.PRONTOS) || []).forEach(function (k) {
      var cvk = h('canvas', { width: 58, height: 58, 'aria-hidden': 'true' });
      try { A.miniaturaCamisa(cvk.getContext('2d'), 58, 58, k.modelo, k.primaria, k.secundaria); } catch (e) { /* sem canvas */ }
      prontos.appendChild(h('button', { type: 'button', class: 'opcao-img', title: k.nome, 'aria-label': 'Usar o uniforme pronto ' + k.nome, onclick: function () {
        p1.value = k.primaria; p2.value = k.secundaria; dt.value = k.detalhe; ca.value = k.calcao; me.value = k.meiao; gol.value = k.gola;
        cn.value = A.claro && A.claro(k.primaria) ? '#111111' : '#ffffff';
        mod.value = k.modelo; mod.redesenhar(); previaU();
        aviso('Uniforme pronto "' + k.nome + '" aplicado. Ajuste o que quiser e toque em Salvar uniforme.');
      } }, cvk, h('span', {}, k.nome)));
    });
    var sig = entrada('text', c.sigla, { maxlength: 3, autocapitalize: 'characters', 'aria-label': 'Sigla do time, 3 letras' });
    var trocarSig = botao('Trocar a sigla', function () {
      var nova = String(sig.value || '').trim().toUpperCase(), velha = c.sigla;
      if (nova === velha) { aviso('Essa já é a sigla do time.', true); return; }
      if (!/^[A-Z]{3}$/.test(nova)) { aviso('A sigla tem que ter 3 letras, sem número nem acento.', true); return; }
      if (!confirm('Trocar a sigla de ' + velha + ' pra ' + nova + '? Ela muda na tabela, nos jogos e no placar.')) return;
      var r = G.trocarSigla(liga, velha, nova);
      if (r && r.ok) {
        pref.sigla = nova; salvarPref();
        try { // o escudo feito neste aparelho fica guardado pela sigla: leva junto
          var k = 'ligaHubLab.escudos', e = JSON.parse(localStorage.getItem(k) || '{}') || {};
          if (e[velha] && !e[nova]) { e[nova] = e[velha]; delete e[velha]; localStorage.setItem(k, JSON.stringify(e)); }
        } catch (x) { /* sem escudo salvo aqui */ }
      }
      acao(r, 'Agora o time é ' + nova + '.');
    });
    var salvarCores = botao('Salvar nome e cores', function () { acao(G.editarClube(liga, c.sigla, { nome: nome.value, cores: { primaria: p1.value, secundaria: p2.value }, insta: insta.value }), 'Clube salvo.'); }, 'principal');
    m.replaceChild(cartao('Nome, cores e Instagram',
      h('div', { class: 'campos' }, campo('Nome do time', nome), campo('@ do Instagram (só o nome, nada é postado)', insta)),
      h('div', { class: 'campos' }, campo('Sigla (3 letras)', sig), h('div', { class: 'botoes' }, trocarSig)),
      h('div', { class: 'campos' }, campo('Cor principal', p1), campo('Segunda cor', p2)),
      h('div', { class: 'botoes' }, salvarCores, h('a', { class: 'botao', href: 'escudo.html?time=' + encodeURIComponent(c.sigla) }, 'Criar ou trocar o escudo'))), cartaoDados);
    m.appendChild(cartao('Uniforme', h('div', { class: 'dois' }, h('div', {},
      h('details', { class: 'dobra-prontos', open: true }, h('summary', {}, 'Uniformes prontos (' + prontos.childNodes.length + ')'), prontos),
      h('h3', {}, 'Modelo da camisa'), mod,
      h('div', { class: 'campos' }, campo('Detalhe e gola', dt), campo('Calção', ca), campo('Meião', me), campo('Goleiro', gk), campo('Patrocínio', pat)),
      h('div', { class: 'campos' }, campo('Gola', gol), campo('Manga', mgt), campo('Punho', pun), campo('Tecido', tec), campo('Cor do número', cn)),
      h('div', { class: 'campos' }, campo('Fonte do nome e número', fnum), campo('Contorno do número', cnum), campo('Emblema no peito', emb), campo('Lugar do emblema', pemb), campo('Fonte do emblema (sigla)', femb)),
      h('details', { class: 'dobra-reserva' }, h('summary', {}, 'Uniforme reserva'), rmod, h('div', { class: 'campos' }, campo('Cor 1', r1), campo('Cor 2', r2))),
      h('div', { class: 'botoes' }, botao('Salvar uniforme', function () {
        var o = opU();
        G.editarClube(liga, c.sigla, { cores: { primaria: o.primaria, secundaria: o.secundaria } });
        acao(G.editarIdentidade(liga, c.sigla, { uniforme: { modelo: o.modelo, calcao: o.calcao, meiao: o.meiao, goleiro: o.goleiro, detalhe: o.detalhe, patrocinio: o.patrocinio, gola: o.gola, mangaTipo: o.mangaTipo, punho: o.punho, tecido: o.tecido, fonteNumero: o.fonteNumero, contornoNumero: o.contornoNumero, emblema: o.emblema, posEmblema: o.posEmblema, fonteEmblema: o.fonteEmblema, numero: o.corNumero, reserva: o.reserva } }), 'Uniforme salvo. O jogo 3D usa ele.');
      }, 'principal'), botao('Baixar imagem', function () { A.baixarPNG(cvU, 'uniforme-' + c.sigla); }))), h('div', { class: 'previa-fixa' }, cvU))));
    // bandeira
    var b = idt.bandeira || {}, cvB = h('canvas', { width: 480, height: 320, class: 'previa', role: 'img' });
    var b1 = corVisual(b.cor1 || c.cores.primaria), b2 = corVisual(b.cor2 || c.cores.secundaria), b3 = corVisual(b.cor3 || '#111111'), bt = entrada('text', b.texto || '', { maxlength: 24, placeholder: 'frase da bandeira' });
    var des = escolhaVisual(A.DESENHOS_BANDEIRA, b.desenho || 'listras', A.NOMES_BANDEIRA, function (ctx, w, hh, id) { A.miniaturaBandeira(ctx, w, hh, id, b1.value, b2.value); }, 'Desenho da bandeira', 60);
    var bes = selecao([['meio', 'No meio'], ['canto', 'No canto'], ['nenhum', 'Sem escudo']], b.escudo || 'meio');
    [b1, b2].forEach(function (x) { x.addEventListener('change', function () { des.redesenhar(); }); });
    function opB() { return { desenho: des.value, cor1: b1.value, cor2: b2.value, cor3: b3.value, texto: bt.value, escudo: bes.value }; }
    function previaB() {
      var o = opB();
      A.desenharBandeira(cvB.getContext('2d'), cvB.width, cvB.height, o, c.sigla, c.cores, function (ctx, t) {
        if (ESC && ESC.desenharDoTime(ctx, t, c.sigla)) return true;
        if (V) { V.desenharEscudo(ctx, t, c.cores, c.sigla); return true; } return false;
      });
      cvB.setAttribute('aria-label', A.descreverBandeira(o));
    }
    [des, b1, b2, b3, bt, bes].forEach(function (x) { x.addEventListener('input', previaB); x.addEventListener('change', previaB); });
    m.appendChild(cartao('Bandeira', h('div', { class: 'dois' }, h('div', {},
      h('h3', {}, 'Desenho'), des,
      h('div', { class: 'campos' }, campo('Escudo', bes), campo('Cor 1', b1), campo('Cor 2', b2), campo('Borda e letra', b3), campo('Frase', bt)),
      h('div', { class: 'botoes' }, botao('Salvar bandeira', function () { acao(G.editarIdentidade(liga, c.sigla, { bandeira: opB() }), 'Bandeira salva.'); }, 'principal'),
        botao('Baixar imagem', function () { A.baixarPNG(cvB, 'bandeira-' + c.sigla); }))), h('div', { class: 'previa-fixa' }, cvB))));
    // camisa da torcida
    var t = idt.torcida || {}, cvT = h('canvas', { width: 520, height: 300, class: 'previa', role: 'img' });
    var antigo = { classica: 'lisa', listrada: 'listras', retro: 'gola', treino: 'faixa' };
    var t1 = corVisual(t.cor1 || c.cores.primaria), t2 = corVisual(t.cor2 || c.cores.secundaria), tf = entrada('text', t.frase || '', { maxlength: 26, placeholder: 'frase da frente' }), tn = entrada('number', t.numero || 12, { min: 0, max: 99 });
    var est = escolhaVisual(A.MODELOS, antigo[t.estilo] || t.estilo || 'lisa', A.NOMES_MODELOS, function (ctx, w, hh, id) { A.miniaturaCamisa(ctx, w, hh, id, t1.value, t2.value); }, 'Modelo da camisa da torcida', 52);
    var tes = h('input', { type: 'checkbox', checked: t.escudo !== false });
    [t1, t2].forEach(function (x) { x.addEventListener('change', function () { est.redesenhar(); }); });
    function opT() { return { estilo: est.value, cor1: t1.value, cor2: t2.value, frase: tf.value, numero: +tn.value || 12, escudo: tes.checked }; }
    function previaT() { var o = opT(); A.desenharCamisaTorcida(cvT.getContext('2d'), cvT.width, cvT.height, o, c.sigla, c.nome, c.cores, escudoFn); cvT.setAttribute('aria-label', A.descreverTorcida(o)); }
    [est, t1, t2, tf, tn, tes].forEach(function (x) { x.addEventListener('input', previaT); x.addEventListener('change', previaT); });
    m.appendChild(cartao('Camisa da torcida', h('div', { class: 'dois' }, h('div', {},
      h('h3', {}, 'Modelo'), est,
      h('div', { class: 'campos' }, campo('Cor 1', t1), campo('Cor 2', t2), campo('Frase', tf), campo('Número nas costas', tn), h('label', { class: 'linha' }, tes, 'Escudo no peito')),
      h('div', { class: 'botoes' }, botao('Salvar camisa', function () { acao(G.editarIdentidade(liga, c.sigla, { torcida: opT() }), 'Camisa da torcida salva.'); }, 'principal'),
        botao('Baixar imagem', function () { A.baixarPNG(cvT, 'camisa-torcida-' + c.sigla); }))), h('div', { class: 'previa-fixa' }, cvT))));
    m.appendChild(cartaoArtes(c, pode));
    previaU(); previaB(); previaT();
    if (ESC && ESC.preparar) ESC.preparar(function () { previaU(); previaB(); previaT(); }); // escudo enviado como imagem chega um pouco depois
    if (!pode) m.querySelectorAll('button, input, select').forEach(function (x) { x.disabled = true; });
  }

  // ---------- artes que o dono sobe: escudo, patrocínio, uniforme, bandeira e camisa da torcida ----------
  var ARTES = [
    { tipo: 'escudo', nome: 'Escudo', dica: 'PNG com fundo transparente fica melhor. Vai quadrado, 512 por 512.', max: 512, quadrado: true, png: true },
    { tipo: 'patrocinio', nome: 'Arte do patrocínio', dica: 'A logo do patrocinador. Aparece no peito da camisa, no painel e no jogo 3D.', max: 600, png: true },
    { tipo: 'uniforme', nome: 'Uniforme (frente ou completo)', dica: 'A camisa de frente, ou o uniforme inteiro numa imagem só: camisa em cima, calção embaixo, meião e chuteira no pé. Se vier a frente e as costas lado a lado, o jogo separa sozinho. A camisa veste o jogador todo, não fica colada no peito.', max: 1200, png: true },
    { tipo: 'uniformeCostas', nome: 'Camisa de costas', dica: 'Opcional. A camisa vista de trás, sem número e sem nome (o jogo põe o de cada jogador). Sem ela, as costas repetem o desenho da frente sem o patrocínio.', max: 1200, png: true },
    { tipo: 'uniformeLado', nome: 'Manga (lado)', dica: 'Opcional. A camisa vista de lado ou só a manga. Vira a manga do jogador.', max: 800, png: true },
    { tipo: 'uniformeCalcao', nome: 'Calção', dica: 'Opcional. O calção sozinho, de frente.', max: 800, png: true },
    { tipo: 'uniformeMeiao', nome: 'Meião', dica: 'Opcional. O meião sozinho. O jogo pega a cor e o detalhe dele.', max: 600, png: true },
    { tipo: 'uniformeChuteira', nome: 'Chuteira', dica: 'Opcional. A chuteira sozinha. O jogo pega a cor e o detalhe dela.', max: 600, png: true },
    { tipo: 'bandeira', nome: 'Bandeira', dica: 'Fica melhor deitada (mais larga que alta). Aparece no lugar do desenho da bandeira.', max: 1200 },
    { tipo: 'torcida', nome: 'Camisa da torcida', dica: 'Foto ou arte da camisa da torcida. Aparece no lugar do desenho.', max: 1200, png: true }
  ];
  // diminui a imagem no navegador antes de mandar (o servidor aceita até 900 KB)
  function prepararArte(arq, cfg) {
    return new Promise(function (ok, falha) {
      if (!/^image\/(png|jpeg|webp)$/.test(arq.type || '')) return falha(new Error('Mande PNG, JPG ou WEBP.'));
      if (arq.size > 15 * 1024 * 1024) return falha(new Error('Arquivo grande demais (até 15 MB).'));
      var url = URL.createObjectURL(arq), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(url); falha(new Error('Não consegui abrir essa imagem.')); };
      im.onload = function () {
        URL.revokeObjectURL(url);
        var lado = cfg.max, tentativa = 0;
        (function gerar() {
          var esc = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * esc)), hh = Math.max(1, Math.round(im.naturalHeight * esc));
          var cv = document.createElement('canvas'); cv.width = cfg.quadrado ? lado : w; cv.height = cfg.quadrado ? lado : hh;
          var ctx = cv.getContext('2d');
          if (!cfg.png) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height); }
          ctx.drawImage(im, (cv.width - w) / 2, (cv.height - hh) / 2, w, hh);
          var mime = cfg.png ? 'image/png' : 'image/jpeg', dados = cv.toDataURL(mime, 0.88).split(',')[1] || '';
          if (dados.length * 0.75 > 880 * 1024 && tentativa < 5) { tentativa++; lado = Math.round(lado * 0.75); return gerar(); }
          if (dados.length * 0.75 > 880 * 1024) return falha(new Error('Mesmo diminuindo, a imagem ficou pesada demais. Tenta uma mais simples.'));
          ok({ mime: mime, dados: dados, url: 'data:' + mime + ';base64,' + dados });
        })();
      };
      im.src = url;
    });
  }
  // quando chega uma imagem que o dono subiu, redesenha a tela uma vez (escudos, camisas, bandeiras)
  var redesenhoArte = 0;
  if (ESC && ESC.aoCarregar) ESC.aoCarregar(function () { clearTimeout(redesenhoArte); redesenhoArte = setTimeout(function () { if (liga) render(); }, 250); });
  function cartaoArtes(c, pode) {
    var sec = cartao('Artes do time (subir imagem)',
      h('p', { class: 'ajuda' }, 'Aqui você sobe as artes prontas do time. A imagem que você subir aparece no lugar do desenho feito aqui no painel, e vale no painel, no estádio e no jogo 3D. Pra voltar pro desenho, é só remover.'));
    if (!servidor || !BASE_OFICIAL) { sec.appendChild(h('p', { class: 'ajuda' }, 'Subir imagem só funciona na liga oficial, entrando com a sua conta.')); return sec; }
    var lista = h('div', { class: 'artes' }); sec.appendChild(lista);
    var uniOn = ESC && ESC.uniformeEnviadoLigado && ESC.uniformeEnviadoLigado();
    if (!uniOn) sec.insertBefore(h('p', { class: 'ajuda' }, 'O uniforme enviado como imagem está desligado enquanto a gente testa. Monte o uniforme no cartão Uniforme, com um dos modelos prontos.'), lista);
    ARTES.filter(function (cfg) { return uniOn || !/^uniforme/.test(cfg.tipo); }).forEach(function (cfg) {
      var tem = ((c.identidade || {}).imagens || {})[cfg.tipo], end = ESC && ESC.enderecoDoTime ? ESC.enderecoDoTime(c.sigla, cfg.tipo) : '';
      var previa = h('img', { class: 'arte-previa', alt: tem ? cfg.nome + ' que você subiu' : 'Sem imagem ainda', src: end || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', crossorigin: 'anonymous' });
      var arq = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': 'Escolher imagem: ' + cfg.nome });
      var estado = h('p', { class: 'ajuda', 'aria-live': 'polite' }, tem ? 'Usando a imagem que você subiu.' : 'Usando o desenho do painel.');
      var subir = botao('Subir', function () {
        var f = arq.files && arq.files[0]; if (!f) { aviso('Escolha a imagem primeiro.', true); return; }
        subir.disabled = true; estado.textContent = 'Preparando a imagem...';
        prepararArte(f, cfg).then(function (x) {
          previa.src = x.url; estado.textContent = 'Mandando...';
          return pedir('POST', urlOficial('liga/imagem'), { sigla: c.sigla, tipo: cfg.tipo, mime: x.mime, dados: x.dados });
        }).then(function (r) {
          if (!r.ok) throw new Error(r.erro || 'O servidor não aceitou a imagem.');
          aviso(cfg.nome + ' salvo.'); return baixarDoServidor();
        }).catch(function (e) { subir.disabled = false; estado.textContent = e.message || 'Não deu certo.'; aviso(e.message || 'Não deu certo.', true); });
      }, 'principal');
      var tirar = botao('Remover', function () {
        if (!confirm('Tirar a imagem de ' + cfg.nome.toLowerCase() + ' e voltar pro desenho?')) return;
        pedir('POST', urlOficial('liga/imagem'), { sigla: c.sigla, tipo: cfg.tipo, remover: true }).then(function (r) {
          if (!r.ok) throw new Error(r.erro || 'Não deu certo.');
          aviso('Voltou pro desenho.'); return baixarDoServidor();
        }).catch(function (e) { aviso(e.message || 'Não deu certo.', true); });
      });
      if (!tem) tirar.disabled = true;
      if (!pode) { arq.disabled = true; subir.disabled = true; tirar.disabled = true; }
      lista.appendChild(h('div', { class: 'arte' }, h('h4', {}, cfg.nome), previa, h('p', { class: 'ajuda' }, cfg.dica), arq, h('div', { class: 'botoes' }, subir, tirar), estado));
    });
    return sec;
  }

  // =================== MEU JOGADOR ===================
  function telaJogador(m) {
    var p = pessoa();
    m.appendChild(h('h2', {}, 'Meu jogador'));
    if (!p) { m.appendChild(cartao('Antes', h('p', {}, 'Diga seu nome no Menu, lá em cima.'), botao('Ir pro Início', function () { irPara('inicio'); }, 'principal'))); return; }
    var mj = G.meuJogador(liga, p);
    if (!mj) return formCriarJogador(m, p);
    if (timeDoConvite) m.appendChild(mj.c ? cartao('Convite do ' + timeDoConvite.nome, h('p', {}, mj.j.nome + ' já joga no ' + mj.c.nome + '. Pra aceitar o convite, ele precisa sair de lá antes.'))
      : cartao('Convite do ' + timeDoConvite.nome, h('p', {}, 'Você foi chamado pro ' + timeDoConvite.nome + '. ' + mj.j.nome + ' entra direto, sem esperar aprovação.'),
          h('div', { class: 'botoes' }, botao('Entrar no ' + timeDoConvite.nome, function () { entrarPeloConviteTime({}); }, 'principal'))));
    var j = mj.j, c = mj.c, cv = h('canvas', { width: 128, height: 128, class: 'rosto', role: 'img', 'aria-label': j.img ? 'Sua foto' : 'Rosto desenhado do seu jogador' });
    desenharRostoEm(cv, j, c ? c.cores.primaria : '#334155');
    var ovrs = G.ovrPosicoes(j), grid = h('div', { class: 'posicoes' });
    Sim.POSICOES.forEach(function (q) { grid.appendChild(h('div', {}, h('div', {}, q), ovrBadge(ovrs[q].ovr, ovrs[q].encaixe))); });
    m.appendChild(cartao(j.nome + ' (' + NOME_POS[Sim.normalizarPos(j.pos)] + ', nº ' + j.numero + ')', h('div', { class: 'ficha' }, cv, h('div', {},
      h('p', {}, 'Overall ', ovrBadge(G.geral(j), 'natural'), ' • potencial ' + j.potencial),
      h('p', {}, c ? 'Joga no ' + c.nome + '.' : 'Ainda sem time.'),
      botao('Ver ficha completa', function () { abrirFicha(j.id); }))), h('h3', {}, 'Overall em cada posição'), grid,
      h('p', { class: 'ajuda' }, 'Você treina o seu jogador aqui embaixo, com os seus treinos de cada rodada, tenha time ou não. O dono do time também pode treinar o elenco todo na aba Treino.')));
    m.appendChild(cartaoTreinoProprio(j));
    if (!c) {
      var sc = selecao(liga.ordem.map(function (s) { var x = liga.clubes[s]; return [s, x.nome + (x.dono && x.dono !== p ? ' (dono: ' + x.dono + ', precisa deixar)' : ' (entra direto)')]; }), pref.sigla);
      m.appendChild(cartao('Escolher time', h('p', { class: 'ajuda' }, 'Pode pedir pra entrar num time agora, ou ficar livre no mercado: qualquer dono pode fazer proposta, e você decide se topa.'), h('div', { class: 'campos' }, campo('Time', sc), botao('Pedir pra entrar', function () {
        acao(G.pedirEntrada(liga, p, sc.value), function (r) { return r.esperando ? 'Pedido enviado. O dono do time decide.' : 'Você entrou no time!'; });
      }, 'principal'))));
    }
    m.appendChild(blocoPendencias());
    // editar
    var nome = entrada('text', j.nome, { maxlength: 30 }), num = entrada('number', j.numero, { min: 1, max: 99 }), insta = entrada('text', j.insta || '', { maxlength: 31 });
    var foto = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' }), cons = h('input', { type: 'checkbox' });
    var vis = camposVisual(j.visual || (V && V.gerarVisual(j.id, j.pos)) || {}, function () { if (vit3d) vit3d.atualizar(); }, c ? c.cores : null);
    var fotoAtual = null;
    if (j.img) { fotoAtual = new Image(); fotoAtual.src = j.img; }
    var vit3d = cartaoVitrine3D(function () {
      return { jogador: { id: j.id, nome: nome.value || j.nome, pos: j.pos, numero: +num.value || j.numero, visual: vis.valor() },
               time: c ? { cores: c.cores, uniforme: c.uniforme, sigla: c.sigla } : null, foto: fotoAtual };
    });
    m.appendChild(vit3d);
    [nome, num].forEach(function (el) { el.addEventListener('input', function () { vit3d.atualizar(); }); });
    foto.addEventListener('change', function () { lerFoto(foto.files[0], function (img) { if (!img) return; var im = new Image(); im.onload = function () { fotoAtual = im; vit3d.atualizar(); }; im.src = img; }); });
    m.appendChild(cartao('Editar meu jogador',
      h('div', { class: 'campos' }, campo('Nome', nome), campo('Número', num), campo('@ do Instagram', insta)),
      h('h3', {}, 'Rosto desenhado'), vis.el,
      h('h3', {}, 'Ou foto de verdade'), h('div', { class: 'campos' }, campo('Foto (fica só neste aparelho)', foto)),
      h('label', { class: 'linha' }, cons, 'A foto é minha, ou tenho autorização de quem aparece nela.'),
      h('div', { class: 'botoes' }, botao('Salvar', function () {
        lerFoto(foto.files[0], function (img) {
          if (img === null) return;
          var dados = { nome: nome.value, numero: +num.value, insta: insta.value, visual: vis.valor() };
          if (img) { dados.img = img; dados.consentimento = cons.checked; }
          acao(G.editarJogador(liga, p, dados), 'Seu jogador foi salvo.');
        });
      }, 'principal'), j.img ? botao('Tirar a foto (volta o rosto desenhado)', function () { acao(G.editarJogador(liga, p, { img: '' }), 'Foto removida.'); }) : null)));
    // prévia ao vivo do rosto desenhado enquanto mexe nos selects
    function aoMexer() { if (!j.img && V) desenharRostoEm(cv, { id: j.id, nome: j.nome, pos: j.pos, visual: vis.valor() }, c ? c.cores.primaria : '#334155'); vit3d.atualizar(); }
    vis.el.addEventListener('change', aoMexer); vis.el.addEventListener('click', function () { setTimeout(aoMexer, 0); });
    var posts = cartaoPostsRP(j, c); if (posts) m.appendChild(posts);
    var artes = c ? cartaoArtesTime(c, j) : null; if (artes) m.appendChild(artes);
  }
  // treino do próprio jogador (vale pra quem está num time e pra quem está livre)
  function cartaoTreinoProprio(j) {
    var p = pessoa(), sobra = G.treinosProprios ? G.treinosProprios(liga, j) : 0;
    var atrSel = selecao(ATR.map(function (k) { return [k, NOME_ATR[k] + ' (' + j.atributos[k] + ')']; }), Sim.normalizarPos(j.pos) === 'GOL' ? 'goleiro' : 'drible');
    var outras = Sim.POSICOES.filter(function (q) { return q !== 'GOL' && q !== Sim.normalizarPos(j.pos) && (j.posicoes || []).indexOf(q) < 0; });
    var posSel = selecao(outras.map(function (q) { return [q, NOME_POS[q]]; }), j.aprendendo ? j.aprendendo.pos : outras[0]);
    function treinar(dados) {
      var r = G.treinarMeuJogador(liga, p, dados);
      acao(r, function (x) {
        if (dados.atr) return (x.subiu ? NOME_ATR[dados.atr] + ' subiu pra ' + x.valor + '.' : 'Treinou, mas não subiu dessa vez.') +
          (x.cartasNovas && x.cartasNovas.length ? ' Carta nova: ' + x.cartasNovas.map(nomeCarta).join(', ') + '!' : '') + ' Sobram ' + x.pontos + ' treinos.';
        return x.pronto ? 'Aprendeu a jogar de ' + NOME_POS[dados.pos] + '!' : 'Faltam ' + x.falta + ' treinos pra aprender ' + NOME_POS[dados.pos] + '. Sobram ' + x.pontos + ' nesta rodada.';
      });
    }
    var podeTreinar = sobra > 0 && !(j.lesao > 0);
    var c = cartao('Treinar meu jogador',
      h('p', {}, 'Treinos seus nesta rodada: ', h('strong', {}, String(sobra)), '. Energia: ' + Math.round(j.energia === undefined ? 100 : j.energia) + '.'),
      j.lesao > 0 ? h('p', { class: 'ajuda' }, 'Machucado: volta a treinar quando sarar.') : null,
      h('div', { class: 'campos' }, campo('Atributo', atrSel), botao('Treinar atributo', function () { treinar({ atr: atrSel.value }); }, 'principal', podeTreinar ? {} : { disabled: true })),
      outras.length && Sim.normalizarPos(j.pos) !== 'GOL' ? h('div', { class: 'campos' }, campo('Aprender posição', posSel), botao('Treinar posição', function () { treinar({ pos: posSel.value }); }, '', podeTreinar ? {} : { disabled: true })) : null,
      j.aprendendo ? h('p', { class: 'ajuda' }, 'Aprendendo ' + NOME_POS[j.aprendendo.pos] + ': ' + j.aprendendo.pts + ' treino(s) feitos.') : null,
      h('p', { class: 'ajuda' }, 'Subindo atributo, o jogador pode ganhar cartas de habilidade novas (pedalada, chapéu, bomba de longe...). Cada rodada jogada libera mais treinos.'));
    return c;
  }
  function nomeCarta(id) { var H = window.LigaHabilidades; if (!H) return id; var n = H.nomeHabilidade(id); return n !== id ? n : H.nomeCom(id); }
  // artes prontas pra postar: contratação, convocação e escalação, nas cores do time (artes-time.js). Nada é postado.
  function cartaoArtesTime(c, jFixo) {
    var AT = window.LigaArtes; if (!AT || !c) return null;
    var tipos = jFixo ? ['contratacao', 'convocacao', 'craque', 'renovacao', 'saida'] : AT.TIPOS;
    var tipo = selecao(tipos.map(function (t) { return [t, AT.NOMES_TIPO[t]]; }), tipos[0]);
    var estilo = selecao(AT.ESTILOS.map(function (e) { return [e, AT.NOMES_ESTILO[e]]; }), AT.ESTILOS.indexOf('minimal') >= 0 ? 'minimal' : AT.ESTILOS.indexOf('selecao') >= 0 ? 'selecao' : 'luta');
    var formato = selecao(Object.keys(AT.FORMATOS).map(function (f) { return [f, AT.NOMES_FORMATO[f]]; }), 'feed');
    var fonteT = selecao((AT.FONTES_TITULO || ['condensada']).map(function (f) { return [f, (AT.NOMES_FONTE_TITULO || {})[f] || f]; }), 'condensada');
    var elenco = (c.elenco || []).slice().sort(function (a, b) { return (a.numero || 99) - (b.numero || 99); });
    var selJ = jFixo ? null : selecao(elenco.map(function (j) { return [j.id, (j.numero != null ? j.numero + ' - ' : '') + j.nome]; }), elenco[0] && elenco[0].id);
    var titulo = entrada('text', '', { maxlength: 90, placeholder: 'Ex.: REFORÇO, É DO TREM, ou a manchete' });
    var frase = entrada('text', '', { maxlength: 70, placeholder: 'Ex.: Chega do Galo pra vestir a nossa camisa' });
    var adv = entrada('text', '', { maxlength: 40, placeholder: 'Adversário' }), data = entrada('text', '', { maxlength: 12, placeholder: '12/12' }), hora = entrada('text', '', { maxlength: 8, placeholder: '20h' });
    var arqFoto = entrada('file', undefined, { accept: 'image/png,image/jpeg,image/webp' });
    // fim de jogo: placar, gols e assistências (lista separada por vírgula)
    var golsNos = entrada('number', '', { min: 0, max: 30, placeholder: '0' }), golsEles = entrada('number', '', { min: 0, max: 30, placeholder: '0' });
    var quemGol = entrada('text', '', { maxlength: 120, placeholder: 'Ex.: Biel 2, Zé Silva' }), quemAss = entrada('text', '', { maxlength: 120, placeholder: 'Ex.: Zé Silva, Lucas' });
    var nota = entrada('text', '', { maxlength: 4, inputmode: 'decimal', placeholder: 'Ex.: 9,2' });
    // escudo de qualquer time da liga (o que o dono mandou ou o gerado), pras artes com adversário e tabela
    var escudoDe = function (s) { var cl = liga.clubes[s]; if (!cl) return null; return function (ctx, t) { if (!(ESC && ESC.desenharDoTime(ctx, t, s)) && V) V.desenharEscudo(ctx, t, cl.cores, s); }; };
    var cv = h('canvas', { width: 432, height: 540, class: 'post-rp', role: 'img', 'aria-label': 'Prévia da arte' });
    var desc = h('p', { class: 'ajuda', 'aria-live': 'polite' }), estado = h('p', { class: 'dica', 'aria-live': 'polite' });
    var fotos = {}; // id do jogador -> { img, recortada }
    var escudo = function (ctx, t) { if (!(ESC && ESC.desenharDoTime(ctx, t, c.sigla)) && V) V.desenharEscudo(ctx, t, c.cores, c.sigla); };
    function jogadorAtual() { if (jFixo) return jFixo; var id = selJ.value; return elenco.filter(function (x) { return x.id === id; })[0] || elenco[0] || {}; }
    function rostoDe(j) {
      var k = j.id || j.nome; if (fotos[k]) return fotos[k];
      var r = { img: null, recortada: false }; fotos[k] = r;
      if (j.img) { var im = new Image(); im.onload = function () { r.img = im; previa(); }; im.src = j.img; }
      else if (V) { var rc = document.createElement('canvas'); rc.width = rc.height = 512; var x = rc.getContext && rc.getContext('2d');
        if (x) { V.desenharRosto(x, 512, V.normalizarVisual(j.visual || V.gerarVisual(j.id || j.nome, j.pos), j.nome, j.pos), c.cores.primaria, c.cores.secundaria); r.img = rc; r.desenho = true; } }
      return r;
    }
    function escalacao() {
      var esc = G.escalacaoAtual(liga, c.sigla) || [], ids = esc.map(function (x) { return x.id; });
      var tit = AT.titularesDaEscalacao(esc, Sim.FORMACOES, c.formacao, c.elenco);
      var res = c.elenco.filter(function (j) { return ids.indexOf(j.id) < 0; }).sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, 9)
        .map(function (j) { return { nome: j.nome, numero: j.numero }; });
      tit.forEach(function (p, i) { var e = esc[i], j = e && c.elenco.filter(function (x) { return x.id === e.id; })[0]; if (j) p.rosto = rostoDe(j).img; });
      return { titulares: tit, reservas: res, formacao: c.formacao };
    }
    function op() {
      var j = jogadorAtual(), f = rostoDe(j), o = {
        estilo: estilo.value, fonteTitulo: fonteT.value, clube: { nome: c.nome, sigla: c.sigla, cores: c.cores, insta: c.insta, uniforme: c.uniforme }, escudo: escudo,
        titulo: titulo.value.trim(), texto: frase.value.trim(), insta: c.insta || '',
        jogador: { nome: j.nome, numero: j.numero, pos: Sim.normalizarPos(j.pos), img: f.img, recortada: f.recortada, desenho: !!f.desenho, nota: nota.value.trim() },
        jogo: { adversario: adv.value.trim(), data: data.value.trim(), hora: hora.value.trim() },
        treinador: (c.treinador && c.treinador.nome) || c.dono || '' };
      if (tipo.value === 'escalacao') Object.assign(o, escalacao());
      if (AT.dadosDaLiga) Object.assign(o, AT.dadosDaLiga(liga, c.sigla, G, escudoDe)); // próximo jogo, último resultado e tabela, de verdade
      o.elenco = elenco.map(function (x) { return { nome: x.nome, numero: x.numero, pos: Sim.normalizarPos(x.pos) }; });
      var band = (c.identidade || {}).bandeira;
      if (A && A.desenharBandeira) o.bandeira = function (bx, w, hh) { A.desenharBandeira(bx, w, hh, band || {}, c.sigla, c.cores, null); };
      if (tipo.value === 'fimDeJogo') {
        var lista = function (t) { return String(t || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 5); };
        o.placar = { nos: golsNos.value === '' ? null : +golsNos.value, eles: golsEles.value === '' ? null : +golsEles.value, gols: lista(quemGol.value), assist: lista(quemAss.value) };
      }
      return o;
    }
    function mostrarCampos() {
      var esc = tipo.value === 'escalacao';
      if (selJ) selJ.parentNode.hidden = esc; botaoRec.hidden = esc; arqFoto.parentNode.hidden = esc;
      var semJogo = ['contratacao', 'lista', 'numeracoes', 'noticia', 'renovacao', 'saida'].indexOf(tipo.value) >= 0, fim = tipo.value === 'fimDeJogo';
      frase.parentNode.hidden = ['contratacao', 'convocacao', 'lista', 'noticia', 'craque', 'renovacao', 'saida'].indexOf(tipo.value) < 0;
      adv.parentNode.hidden = semJogo; data.parentNode.hidden = hora.parentNode.hidden = semJogo || fim || tipo.value === 'craque';
      golsNos.parentNode.hidden = golsEles.parentNode.hidden = quemGol.parentNode.hidden = quemAss.parentNode.hidden = !fim;
      if (selJ) selJ.parentNode.hidden = esc || (tipo.value === 'lista' && !(AT.ehMinimal && AT.ehMinimal(estilo.value))) || tipo.value === 'numeracoes'; // no minimalista a lista pode ter um jogador de fundo
      // artes do estilo minimalista que vêm prontas da liga: só aparece o que dá pra trocar
      var t2 = tipo.value, soLiga = t2 === 'classificacao' || t2 === 'notaOficial' || t2 === 'capa' || t2 === 'proximoJogo';
      if (soLiga) { if (selJ) selJ.parentNode.hidden = true; botaoRec.hidden = true; arqFoto.parentNode.hidden = true; }
      if (t2 === 'proximoJogo') { adv.parentNode.hidden = data.parentNode.hidden = hora.parentNode.hidden = false; }
      if (t2 === 'classificacao') { frase.parentNode.hidden = true; adv.parentNode.hidden = data.parentNode.hidden = hora.parentNode.hidden = true; }
      if (t2 === 'notaOficial' || t2 === 'capa') { frase.parentNode.hidden = false; adv.parentNode.hidden = data.parentNode.hidden = hora.parentNode.hidden = true; }
      nota.parentNode.hidden = t2 !== 'craque';
      var auto = AT.dadosDaLiga ? AT.dadosDaLiga(liga, c.sigla, G, escudoDe) : {}, px = auto.proximo || {};
      adv.placeholder = px.adversario || 'Adversário'; data.placeholder = px.dia || '12/12'; hora.placeholder = px.hora || '20h';
    }
    function tamanho() { return AT.FORMATOS[formato.value] || AT.FORMATOS.feed; }
    function previa() {
      var t = tamanho(); cv.height = Math.round(cv.width * t[1] / t[0]);
      var ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return;
      ctx.save(); ctx.clearRect(0, 0, cv.width, cv.height); ctx.scale(cv.width / t[0], cv.width / t[0]);
      AT.desenhar(tipo.value, ctx, t[0], t[1], op()); ctx.restore();
      desc.textContent = AT.descrever(tipo.value, op());
    }
    var botaoRec = botao('Tirar o fundo da foto', function () {
      var j = jogadorAtual(), f = rostoDe(j);
      if (!f.img) return aviso('Esse jogador ainda não tem foto nem rosto pronto.', true);
      if (f.recortada) { f.recortada = false; f.img = f.original || f.img; botaoRec.textContent = 'Tirar o fundo da foto'; previa(); return; }
      estado.textContent = 'Tirando o fundo aqui no seu aparelho... a primeira vez demora um pouco.';
      AT.recortarIA(f.img).then(function (r) {
        f.original = f.img; f.img = r.canvas; f.recortada = true; botaoRec.textContent = 'Voltar a foto com fundo';
        estado.textContent = r.modo === 'ia' ? 'Fundo tirado.' : 'Fundo tirado no modo simples (funciona melhor com parede lisa atrás).';
        previa();
      }).catch(function () { estado.textContent = 'Não deu pra tirar o fundo dessa foto. A arte sai com a foto inteira.'; });
    });
    arqFoto.addEventListener('change', function () {
      var a = arqFoto.files && arqFoto.files[0]; if (!a) return;
      if (a.size > 8 * 1024 * 1024) return aviso('Foto grande demais (máximo 8 MB).', true);
      var fr = new FileReader(); fr.onload = function () { var im = new Image(); im.onload = function () {
        var j = jogadorAtual(); fotos[j.id || j.nome] = { img: im, recortada: false }; botaoRec.textContent = 'Tirar o fundo da foto'; previa();
        estado.textContent = 'Foto trocada só pra essa arte (não muda a foto do jogador).'; }; im.src = fr.result; };
      fr.readAsDataURL(a);
    });
    [tipo, estilo, formato, selJ, fonteT].forEach(function (x) { if (x) x.addEventListener('change', function () { if (x === selJ) botaoRec.textContent = rostoDe(jogadorAtual()).recortada ? 'Voltar a foto com fundo' : 'Tirar o fundo da foto'; mostrarCampos(); previa(); }); });
    [titulo, frase, adv, data, hora, golsNos, golsEles, quemGol, quemAss, nota].forEach(function (x) { x.addEventListener('input', previa); });
    var sec = cartao('Artes pra postar',
      h('p', { class: 'ajuda' }, 'Contratação, convocação, craque do jogo, renovação, despedida' + (jFixo ? '' : ', notícia, escalação, numerações, fim de jogo, próximo jogo, classificação, nota oficial e capa') + ' nas cores do ' + c.nome + ', com escudo, nome e número certos. No estilo Minimalista preto, próximo jogo, resultado, escalação e tabela já vêm da liga. A arte é feita aqui no seu aparelho; postar é com você.'),
      h('div', { class: 'campos' }, campo('Arte', tipo), campo('Estilo', estilo), campo('Letra do título', fonteT), campo('Tamanho', formato), selJ ? campo('Jogador', selJ) : null),
      h('div', { class: 'campos' }, campo('Título ou manchete (opcional)', titulo), campo('Frase (opcional)', frase), campo('Adversário', adv), campo('Data', data), campo('Hora', hora)),
      h('div', { class: 'campos' }, campo('Gols do ' + c.sigla, golsNos), campo('Gols do adversário', golsEles), campo('Quem fez os gols', quemGol), campo('Assistências', quemAss)),
      h('div', { class: 'campos' }, campo('Nota do jogador (opcional)', nota)),
      h('div', { class: 'campos' }, campo('Outra foto só pra arte', arqFoto)),
      h('div', { class: 'botoes' }, botaoRec), estado,
      h('div', { class: 'previa-fixa' }, cv), desc,
      h('div', { class: 'botoes' }, botao('Baixar arte', function () {
        var t = tamanho(), big = document.createElement('canvas'); big.width = t[0]; big.height = t[1];
        var bctx = big.getContext && big.getContext('2d'); if (!bctx) return aviso('Esse navegador não deixa gerar a imagem.', true);
        AT.desenhar(tipo.value, bctx, t[0], t[1], op());
        A.baixarPNG(big, tipo.value + '-' + c.sigla + (tipo.value === 'escalacao' ? '' : '-' + jogadorAtual().nome) + '-' + formato.value);
      }, 'principal')));
    mostrarCampos(); previa();
    if (ESC && ESC.preparar) ESC.preparar(previa);
    if (AT.prepararSelecao) AT.prepararSelecao(previa);
    return sec;
  }
  // posts do RP: imagem 1080 x 1350 que a pessoa baixa e posta se quiser
  function cartaoPostsRP(j, c) {
    if (!A || !A.desenharPostRP) return null;
    var nomesPost = { contratado: 'Fui contratado', estreia: 'Dia de estreia', gol: 'Gol', treino: 'Dia de treino', livre: 'Disponível no mercado', diario: 'Dia a dia' };
    var tipo = selecao(A.POSTS.map(function (t) { return [t, nomesPost[t] || t]; }), c ? 'contratado' : 'livre');
    var frase = entrada('text', '', { maxlength: 80, placeholder: 'Frase (opcional)' });
    var estilo = selecao((A.ESTILOS_POST || ['circulo']).map(function (e) { return [e, (A.NOMES_ESTILO_POST || {})[e] || e]; }), 'circulo');
    var fotoArte = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
    var cv = h('canvas', { width: 540, height: 675, class: 'post-rp', role: 'img', 'aria-label': 'Prévia do post' });
    var rosto = document.createElement('canvas'); rosto.width = rosto.height = 512;
    var desc = h('p', { class: 'ajuda', 'aria-live': 'polite' });
    function op() {
      return { tipo: tipo.value, estilo: estilo.value, nome: j.nome, numero: j.numero, pos: NOME_POS[Sim.normalizarPos(j.pos)], texto: frase.value.trim(), insta: j.insta || '',
        clube: c ? { nome: c.nome, sigla: c.sigla, cores: c.cores } : null, rosto: rosto,
        escudo: c ? function (ctx, t) { if (!(ESC && ESC.desenharDoTime(ctx, t, c.sigla)) && V) V.desenharEscudo(ctx, t, c.cores, c.sigla); } : null };
    }
    function previa() {
      var ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      A.desenharPostRP(ctx, cv.width, cv.height, op());
      desc.textContent = A.descreverPost(op());
    }
    var rctx = rosto.getContext && rosto.getContext('2d');
    if (rctx) {
      var porFoto = function (src) { var im = new Image(); im.onload = function () {
        var e = Math.max(512 / im.width, 512 / im.height), w = im.width * e, hh = im.height * e;
        rctx.clearRect(0, 0, 512, 512); rctx.drawImage(im, (512 - w) / 2, (512 - hh) / 2, w, hh); previa(); }; im.src = src; };
      fotoArte.addEventListener('change', function () { lerFoto(fotoArte.files[0], function (img) { if (img) porFoto(img); }); });
      if (j.img) porFoto(j.img);
      else if (V) V.desenharRosto(rctx, 512, V.normalizarVisual(j.visual || V.gerarVisual(j.id || j.nome, j.pos), j.nome, j.pos), c ? c.cores.primaria : '#1d4ed8', '#ffffff');
    }
    tipo.addEventListener('change', previa); frase.addEventListener('input', previa); estilo.addEventListener('change', previa);
    var sec = cartao('Posts do RP',
      h('p', { class: 'ajuda' }, 'Monte a arte do seu momento: contratação, estreia, gol, treino, mercado ou dia a dia. A imagem fica no seu aparelho; postar é com você.'),
      h('div', { class: 'campos' }, campo('Tipo', tipo), campo('Estilo', estilo), campo('Frase', frase), campo('Outra foto só pra arte (você ajusta o recorte)', fotoArte)),
      cv, desc,
      h('div', { class: 'botoes' }, botao('Baixar imagem (1080 x 1350)', function () {
        var big = document.createElement('canvas'); big.width = 1080; big.height = 1350;
        var bctx = big.getContext && big.getContext('2d'); if (!bctx) return aviso('Esse navegador não deixa gerar a imagem.', true);
        A.desenharPostRP(bctx, 1080, 1350, op()); A.baixarPNG(big, 'post-' + tipo.value + '-' + j.nome);
      }, 'principal')));
    previa();
    return sec;
  }
  // tudo pela imagem: cada opção mostra o rosto já com ela; acessórios com o desenho do item e a vaga (grátis ou paga)
  var NOMES_PELE = { 1: 'Pele 1 (bem clara)', 2: 'Pele 2', 3: 'Pele 3', 4: 'Pele 4', 5: 'Pele 5', 6: 'Pele 6', 7: 'Pele 7 (bem escura)' };
  function camposVisual(v, aoMudar, coresTime) {
    var box = h('div', { class: 'visual-grupos' }), grades = [], sels = {};
    if (!V) return { el: box, valor: function () { return {}; } };
    var cores = function () { var c = typeof coresTime === 'function' ? coresTime() : coresTime; return c || { primaria: '#1d4ed8', secundaria: '#ffffff' }; };
    var atual = Object.assign({}, v, { acessorios: (V.limparAcessorios ? V.limparAcessorios(v.acessorios || []) : []) });
    if (!v.acessorios && V.normalizarVisual) atual.acessorios = V.normalizarVisual(v, 'x').acessorios;
    function mudou() { grades.forEach(function (g) { g.redesenhar(); }); if (aoMudar) aoMudar(); }
    // cada opção aparece no próprio boneco 3D do jogo (o desenho 2D fica só enquanto o 3D carrega, ou se o aparelho não tiver 3D)
    var L3 = window.LigaVitrine3D, ENQUADRA = { cabelo: 'cabelo', estiloChuteira: 'pe', chuteira: 'pe', corChuteira2: 'pe', cano: 'pe', estiloMeiao: 'meiao', meiao: 'meiao' }, GIRO = { cabelo: 0.6, nariz: 0.45, queixo: 0.5, macas: 0.45, orelhas: 1.25, marca: 0.25 };
    if (L3 && L3.limparFila) L3.limparFila();
    function rostoCom(k, val, desenho2d) { return function (ctx, w, hh, id) {
      var o = {}; o[k] = val ? val(id) : id; var c = cores(), vis = V.normalizarVisual(Object.assign({}, atual, o, { acessorios: [] }), 'x');
      var cv = ctx.canvas, chave = k + '|' + JSON.stringify(vis) + '|' + c.primaria; cv.dataset.chave3d = chave;
      if (cv.dataset.feito3d !== chave) (desenho2d || function (x, ww) { V.desenharRosto(x, ww, vis, c.primaria, c.secundaria); })(ctx, w, vis, c);
      if (!L3 || !L3.miniatura || !window.WebGLRenderingContext) return;
      L3.miniatura({ jogador: { visual: vis, pos: 'ATA' }, time: { cores: c, uniforme: {} } }, ENQUADRA[k] || 'rosto', GIRO[k] || 0).then(function (img) {
        if (cv.dataset.chave3d !== chave) return;
        var x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height);
        x.fillStyle = '#0f172a'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height); cv.dataset.feito3d = chave;
      }, function () { /* sem 3D: fica o desenho */ });
    }; }
    function grade(k, ids, nomes, rotulo, conv, tam, desenho2d) {
      var g = escolhaVisual(ids, String(atual[k]), nomes, rostoCom(k, conv, desenho2d), rotulo, tam || 72);
      g.addEventListener('change', function () { atual[k] = conv ? conv(g.value) : g.value; mudou(); });
      grades.push(g); return g;
    }
    function nomesDe(lista) { var o = {}; lista.forEach(function (t, i) { o[String(i)] = t; }); return o; }
    function idx(lista) { return lista.map(function (t, i) { return String(i); }); }
    var num = function (x) { return +x; };
    // bolinhas de cor do cabelo (com nome)
    function bolinhasCor(k, mapa, nomes) {
      var linha = h('div', { class: 'paleta', role: 'radiogroup', 'aria-label': V.NOMES[k] || k });
      Object.keys(mapa).forEach(function (id) {
        var b = h('button', { type: 'button', class: 'bolinha', role: 'radio', title: nomes[id] || id, 'aria-label': nomes[id] || id, style: 'background:' + mapa[id], 'aria-checked': atual[k] === id ? 'true' : 'false',
          onclick: function () { atual[k] = id; linha.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); mudou(); } });
        b.setAttribute('aria-pressed', atual[k] === id ? 'true' : 'false');
        linha.appendChild(b);
      });
      return linha;
    }
    var gRosto = h('div', {},
      h('h4', {}, 'Tom de pele'), grade('pele', V.OPCOES.pele, NOMES_PELE, 'Tom de pele', null, 64),
      h('h4', {}, 'Formato do rosto'), grade('formato', idx(V.FORMATOS_ROSTO), nomesDe(V.FORMATOS_ROSTO), 'Formato do rosto', num),
      h('h4', {}, 'Olhos'), grade('olhos', idx(V.NOMES_OLHOS), nomesDe(V.NOMES_OLHOS), 'Olhos', num),
      h('h4', {}, 'Nariz'), grade('nariz', idx(V.NOMES_NARIZ), nomesDe(V.NOMES_NARIZ), 'Nariz', num),
      h('h4', {}, 'Barba'), grade('barba', V.OPCOES.barba, V.NOMES_BARBA, 'Barba'),
      h('h4', {}, 'Cor da barba'), bolinhasCor('corBarba', (function () { var m = {}; (V.OPCOES.corBarba || []).forEach(function (id) { m[id] = id === 'cabelo' ? (V.COR_CABELO[atual.corCabelo] || '#3b2a1e') : V.COR_CABELO[id]; }); return m; })(), V.NOMES_COR_BARBA || {}));
    // detalhes do rosto (cada um muda o próprio boneco 3D)
    var gDetalhes = h('div', {});
    if (V.DETALHES_ROSTO) Object.keys(V.DETALHES_ROSTO).forEach(function (k) {
      if (atual[k] === undefined) atual[k] = 0;
      gDetalhes.appendChild(h('h4', {}, V.NOMES_DETALHE[k]));
      gDetalhes.appendChild(grade(k, idx(V.DETALHES_ROSTO[k]), nomesDe(V.DETALHES_ROSTO[k]), V.NOMES_DETALHE[k], num));
    });
    // 60 ajustes finos (barrinhas): cada um mexe no próprio boneco 3D
    var gAjustes = h('div', {}), barras = [];
    if (V.AJUSTES_ROSTO) {
      atual.rosto = Object.assign({}, atual.rosto || {});
      var txtAj = function (a, n) { return n === 0 ? 'No meio' : (n < 0 ? a.menos : a.mais) + ' (' + Math.abs(n) + '%)'; };
      gAjustes.appendChild(h('p', { class: 'dica' }, 'Arraste pra mudar o rosto do seu boneco: cabeça, testa, sobrancelha, olhos, nariz, boca, queixo, bochechas e orelhas. O meio é o rosto normal.'));
      V.AJUSTES_ROSTO.forEach(function (g) {
        var corpoG = h('div', { class: 'ajustes-rosto' });
        g.itens.forEach(function (a) {
          var val = Math.round((atual.rosto[a.id] || 0) * 100);
          var rng = entrada('range', val, { min: a.dois ? -100 : 0, max: 100, step: 5, 'aria-label': g.nome + ': ' + a.nome });
          var saida = h('span', { class: 'dica', 'aria-hidden': 'true' }, txtAj(a, val));
          rng.value = val;
          rng.setAttribute('aria-valuetext', txtAj(a, val));
          rng.addEventListener('input', function () { var n = +rng.value; saida.textContent = txtAj(a, n); rng.setAttribute('aria-valuetext', txtAj(a, n)); });
          rng.addEventListener('change', function () { var n = +rng.value / 100; if (n) atual.rosto[a.id] = n; else delete atual.rosto[a.id]; if (aoMudar) aoMudar(); });
          barras.push({ a: a, rng: rng, saida: saida });
          corpoG.appendChild(h('label', { class: 'ajuste' }, h('span', {}, a.nome), rng, saida));
        });
        gAjustes.appendChild(h('details', { class: 'grupo-visual' }, h('summary', {}, g.nome + ' (' + g.itens.length + ')'), corpoG));
      });
      var acertaBarras = function () { barras.forEach(function (b) { var n = Math.round((atual.rosto[b.a.id] || 0) * 100); b.rng.value = n; b.saida.textContent = txtAj(b.a, n); b.rng.setAttribute('aria-valuetext', txtAj(b.a, n)); }); if (aoMudar) aoMudar(); };
      gAjustes.appendChild(h('div', { class: 'botoes' },
        botao('Sortear um rosto', function () { var sem = 'r' + Date.now(); atual.rosto = V.normalizarVisual({}, sem).rosto; acertaBarras(); }),
        botao('Voltar tudo pro meio', function () { atual.rosto = {}; acertaBarras(); })));
    }
    var gCabelo = h('div', {},
      grade('cabelo', V.OPCOES.cabelo, V.NOMES_CABELO, 'Cabelo', null, 80),
      h('h4', {}, 'Cor do cabelo'), bolinhasCor('corCabelo', V.COR_CABELO, V.NOMES_COR_CABELO));
    // acessórios
    var contador = h('p', { class: 'dica', 'aria-live': 'polite' }), gradeA = h('div', { class: 'escolha-visual acessorios', role: 'group', 'aria-label': 'Acessórios' });
    function marcarA() {
      var l = atual.acessorios, gr = Math.min(l.length, V.VAGAS.gratis), pg = Math.max(0, l.length - V.VAGAS.gratis);
      contador.textContent = 'Vagas usadas: ' + gr + ' de ' + V.VAGAS.gratis + ' grátis e ' + pg + ' de ' + (V.VAGAS.total - V.VAGAS.gratis) + ' pagas (as pagas estão liberadas de graça no teste).' +
        (l.length ? ' Usando: ' + l.map(function (id, i) { return V.ACESSORIO[id].nome + (i >= V.VAGAS.gratis ? ' (vaga paga)' : ''); }).join(', ') + '.' : '');
      gradeA.querySelectorAll('button').forEach(function (b) { var i = l.indexOf(b.dataset.id); b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false'); b.querySelector('.vaga').textContent = i < 0 ? '' : (i < V.VAGAS.gratis ? 'vaga ' + (i + 1) + ' grátis' : 'vaga ' + (i + 1) + ' paga'); });
    }
    V.ACESSORIOS.forEach(function (a) {
      var cv = h('canvas', { width: 72, height: 72, 'aria-hidden': 'true' });
      var b = h('button', { type: 'button', class: 'opcao-img', 'data-id': a.id, title: a.nome, onclick: function () {
        var l = atual.acessorios.slice(), i = l.indexOf(a.id);
        if (i >= 0) l.splice(i, 1);
        else {
          l = l.filter(function (id) { return !(V.ACESSORIO[id].grupo === a.grupo && ['orelha', 'cabeca', 'olhos'].indexOf(a.grupo) >= 0); });
          if (l.length >= V.VAGAS.total) return aviso('Já tem ' + V.VAGAS.total + ' acessórios. Tire um pra pôr outro.', true);
          l.push(a.id);
        }
        atual.acessorios = V.limparAcessorios(l); marcarA(); mudou();
      } }, cv, h('span', {}, a.nome), h('span', { class: 'preco' + (a.pago ? ' pago' : '') }, (a.pago ? 'Item pago (grátis no teste)' : 'Grátis') + (a.onde === 'fora' ? ' • só fora de campo' : '')), h('span', { class: 'vaga' }));
      try { V.miniaturaAcessorio(cv.getContext('2d'), 72, 72, a.id, cores().primaria); } catch (e) { /* sem canvas */ }
      gradeA.appendChild(b);
    });
    marcarA();
    var gAcess = h('div', {}, h('p', { class: 'dica' }, 'Toque pra pôr ou tirar. As 3 primeiras vagas são grátis; da 4ª à 6ª são vagas pagas, liberadas de graça enquanto a liga está em teste. Os itens "só fora de campo" aparecem na vitrine, nas artes e na entrevista, e somem no jogo.'), contador, gradeA);
    // corpo e uniforme (o resto continua em lista)
    var linhaCorpo = h('div', { class: 'campos' });
    // desenho 2D simples enquanto o 3D carrega (ou se o aparelho não tiver 3D)
    function peca2d(tipo) { return function (x, w, vis, c) {
      var H = x.canvas.height, cc = V.COR_CHUTEIRA || {}, k1 = vis.estiloChuteira === 'time' ? c.primaria : (cc[vis.chuteira] || '#121212'), k2 = vis.estiloChuteira === 'time' ? c.secundaria : (cc[vis.corChuteira2] || '#f2f2f2');
      x.fillStyle = '#0f172a'; x.fillRect(0, 0, w, H);
      x.fillStyle = c.primaria; x.fillRect(w * 0.34, tipo === 'meiao' ? H * 0.08 : 0, w * 0.2, tipo === 'meiao' ? H * 0.66 : H * 0.5);
      if (tipo === 'meiao' && vis.estiloMeiao !== 'liso') { x.fillStyle = c.secundaria; x.fillRect(w * 0.34, H * 0.16, w * 0.2, H * 0.08); if (vis.estiloMeiao === 'metade' || vis.estiloMeiao === 'punho') x.fillRect(w * 0.34, H * 0.08, w * 0.2, H * 0.24); }
      x.fillStyle = k1; x.beginPath(); x.moveTo(w * 0.3, H * (tipo === 'meiao' ? 0.72 : 0.48)); x.lineTo(w * 0.58, H * (tipo === 'meiao' ? 0.72 : 0.48));
      x.quadraticCurveTo(w * 0.9, H * 0.8, w * 0.88, H * 0.9); x.lineTo(w * 0.26, H * 0.9); x.closePath(); x.fill();
      if (vis.estiloChuteira && vis.estiloChuteira !== 'lisa') { x.fillStyle = k2; x.fillRect(w * 0.4, H * 0.76, w * 0.38, H * 0.05); }
    }; }
    function cores2(k) { var m = {}; Object.keys(V.COR_CHUTEIRA || {}).forEach(function (id) { m[id] = V.COR_CHUTEIRA[id]; }); return bolinhasCor(k, m, V.NOMES_COR_CHUTEIRA || {}); }
    var gChut = h('div', {},
      h('p', { class: 'dica' }, 'Desenhos sem marca de fábrica. "Cores do time" pinta a chuteira com as cores do seu time.'),
      grade('estiloChuteira', V.OPCOES.estiloChuteira, V.NOMES_EST_CHUT || {}, 'Desenho da chuteira', null, 80, peca2d('pe')),
      h('h4', {}, 'Cor da chuteira'), cores2('chuteira'),
      h('h4', {}, 'Segunda cor (do desenho)'), cores2('corChuteira2'),
      h('h4', {}, 'Cano'), grade('cano', V.OPCOES.cano, { baixo: 'Cano baixo', alto: 'Cano alto' }, 'Cano da chuteira', null, 72, peca2d('pe')));
    var gMeiao = h('div', {},
      grade('estiloMeiao', V.OPCOES.estiloMeiao, V.NOMES_EST_MEIAO || {}, 'Desenho do meião', null, 80, peca2d('meiao')),
      h('h4', {}, 'Altura do meião'), grade('meiao', V.OPCOES.meiao, { alto: 'Meião alto', baixo: 'Meião baixo' }, 'Altura do meião', null, 72, peca2d('meiao')));
    // corpo (o resto continua em lista)
    var linhaCorpo = h('div', { class: 'campos' });
    [['porte', null], ['altura', null], ['manga', null], ['luva', null]].forEach(function (par) {
      var k = par[0], el;
      if (!V.OPCOES[k] && k !== 'altura') return;
      if (k === 'altura') el = entrada('number', atual.altura || 178, { min: 150, max: 210 });
      else el = selecao(V.OPCOES[k].map(function (id) { return [id, id]; }), atual[k] || V.OPCOES[k][0]);
      sels[k] = el; el.addEventListener('change', function () { atual[k] = k === 'altura' ? +el.value : el.value; if (aoMudar) aoMudar(); });
      linhaCorpo.appendChild(campo(V.NOMES[k] || k, el));
    });
    [['Rosto', gRosto, true], ['Detalhes do rosto', gDetalhes, false], ['Ajustes finos do rosto (60)', gAjustes, false], ['Cabelo', gCabelo, true], ['Acessórios', gAcess, false], ['Chuteira', gChut, false], ['Meião', gMeiao, false], ['Corpo e uniforme', linhaCorpo, false]].forEach(function (g) {
      box.appendChild(h('details', { class: 'grupo-visual', open: g[2] }, h('summary', {}, g[0]), g[1]));
    });
    return { el: box, valor: function () { return Object.assign({}, atual, { acessorios: atual.acessorios.slice(), rosto: Object.assign({}, atual.rosto || {}) }); }, redesenhar: mudou };
  }
  // vitrine 3D: o boneco do jogo girando, com a foto moldada no rosto
  function cartaoVitrine3D(dadosFn) {
    var cv = h('canvas', { class: 'vitrine3d', tabindex: '0', role: 'img', 'aria-label': 'Seu jogador em 3D. Setas giram, mais e menos aproximam.' });
    var estado = h('p', { class: 'dica', 'aria-live': 'polite' }, 'O 3D só carrega quando você pedir (é mais pesado).');
    var vit = null;
    var abrir = botao('Ver meu jogador em 3D', function () {
      if (!window.LigaVitrine3D) return aviso('A vitrine 3D não carregou neste aparelho.', true);
      estado.textContent = 'Carregando o 3D...';
      vit = vit || new window.LigaVitrine3D.Vitrine(cv);
      cv.style.display = 'block';
      vit.abrir(dadosFn()).then(function () { estado.textContent = 'Arraste pra girar. Roda do mouse ou + e - aproximam do rosto.'; abrir.textContent = 'Atualizar o 3D'; })
        .catch(function () { estado.textContent = 'Não deu pra abrir o 3D neste aparelho. O resto do painel funciona normal.'; });
    }, 'principal');
    var c = cartao('Seu jogador em 3D', h('p', { class: 'ajuda' }, 'O mesmo boneco do jogo, com o uniforme do time, o cabelo, os acessórios e a sua foto moldada no rosto.'), cv, estado, h('div', { class: 'botoes' }, abrir));
    // muda junto com o que a pessoa escolhe (espera parar de mexer um tiquinho pra não pesar)
    var tempo = null;
    c.atualizar = function () { if (!vit || !vit.ok) return; clearTimeout(tempo); tempo = setTimeout(function () { if (vit && vit.ok) vit.trocar(dadosFn()); }, 220); };
    return c;
  }
  function formCriarJogador(m, p) {
    var nome = entrada('text', '', { maxlength: 30, autocomplete: 'off', placeholder: 'Nome do jogador' }), pos = selecao(Sim.POSICOES.map(function (q) { return [q, NOME_POS[q]]; }), 'ATA');
    var num = entrada('number', 10, { min: 1, max: 99 }), idade = entrada('number', 22, { min: 16, max: 45 }), insta = entrada('text', '', { maxlength: 31, placeholder: '@seuinsta (opcional)' });
    var foto = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' }), cons = h('input', { type: 'checkbox' });
    var conv = servidor && timeDoConvite && liga.clubes[timeDoConvite.sigla] ? timeDoConvite : null;
    var sc = selecao([['', 'Escolho depois']].concat(liga.ordem.map(function (s) { return [s, liga.clubes[s].nome]; })), conv ? conv.sigla : '');
    if (conv) sc.disabled = true;
    var lugar = selecao([['', 'Só entrar no elenco']], ''), infoTime = h('p', { class: 'ajuda', 'aria-live': 'polite' });
    var cv = h('canvas', { width: 220, height: 220, class: 'avatar-previa', role: 'img', 'aria-label': 'Prévia do seu jogador' });
    var legenda = h('p', { class: 'avatar-nome' }), desc = h('p', { class: 'ajuda avatar-desc', 'aria-live': 'polite' });
    var fotoImg = '', fotoIm = null, vit3dC = null;
    var vis = camposVisual(V ? V.gerarVisual(p, 'ATA') : {}, previa, function () { return corTime(); });
    function corTime() { var c = sc.value && liga.clubes[sc.value]; return c ? c.cores : { primaria: '#1d4ed8', secundaria: '#ffffff' }; }
    function previa() {
      var ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return;
      var cor = corTime();
      if (fotoImg) desenharRostoEm(cv, { img: fotoImg });
      else if (V) { ctx.clearRect(0, 0, cv.width, cv.height); V.desenharRosto(ctx, cv.width, V.normalizarVisual(vis.valor(), nome.value || p, pos.value), cor.primaria, cor.secundaria || '#ffffff'); }
      legenda.textContent = (nome.value.trim() || 'Seu jogador') + ' • ' + (+num.value || '') + ' • ' + NOME_POS[pos.value] + ' • ' + (+idade.value || 22) + ' anos';
      desc.textContent = V && V.descrever ? V.descrever(V.normalizarVisual(vis.valor(), nome.value || p, pos.value)) : '';
      if (vit3dC) vit3dC.atualizar();
    }
    function atualizarTime() {
      lugar.textContent = ''; lugar.appendChild(h('option', { value: '' }, 'Só entrar no elenco'));
      var c = sc.value && liga.clubes[sc.value];
      if (!c) { infoTime.textContent = 'Sem time agora: ele fica livre no mercado.'; lugar.disabled = true; previa(); return; }
      lugar.disabled = false;
      c.elenco.filter(function (j) { return !j.pessoa && !j.criado && Sim.normalizarPos(j.pos) === Sim.normalizarPos(pos.value); })
        .sort(function (a, b) { return G.geral(a) - G.geral(b); })
        .forEach(function (j) { lugar.appendChild(h('option', { value: j.id }, 'No lugar de ' + j.nome + ' (' + G.geral(j) + ')')); });
      var cheio = c.elenco.length >= G.LIMITE_ELENCO;
      if (conv) { infoTime.textContent = 'Você veio pelo convite do ' + c.nome + ': entra direto, sem esperar aprovação.' + (cheio ? ' O elenco está cheio, então escolha no lugar de quem você entra.' : ''); previa(); return; }
      infoTime.textContent = 'O ' + c.nome + ' tem ' + c.elenco.length + ' de ' + G.LIMITE_ELENCO + ' jogadores. ' +
        (!c.dono || c.dono === p ? 'Sem treinador de outra pessoa: entra na hora' + (cheio ? ', no lugar do gerado mais fraco da posição.' : '.')
                                 : 'Tem treinador (' + c.dono + '): ele recebe o pedido e aprova' + (cheio ? ', escolhendo quem sai.' : '.')) +
        ' Quem sai pra você entrar fica sem clube.';
      previa();
    }
    [nome, num, idade].forEach(function (el) { el.addEventListener('input', previa); });
    pos.addEventListener('change', atualizarTime); sc.addEventListener('change', atualizarTime);
    foto.addEventListener('change', function () { lerFoto(foto.files[0], function (img) {
      fotoImg = img || ''; fotoIm = null;
      if (!img) return previa();
      var im = new Image(); im.onload = function () { fotoIm = im; previa(); }; im.src = img;
    }); });
    // o boneco 3D do jogo na criação, mudando junto com cada escolha
    vit3dC = cartaoVitrine3D(function () {
      var c = sc.value && liga.clubes[sc.value];
      return { jogador: { id: 'novo-' + p, nome: nome.value || 'Seu jogador', pos: pos.value, numero: +num.value || 10, visual: vis.valor() },
               time: c ? { cores: c.cores, uniforme: c.uniforme, sigla: c.sigla } : { cores: corTime(), uniforme: {} }, foto: fotoIm };
    });
    var lado = h('div', { class: 'avatar-lado' }, cv, legenda, desc,
      h('p', { class: 'ajuda' }, 'Mais roupas, cabelos e itens feitos com IA entram aqui depois.'));
    var form = h('div', { class: 'avatar-form' },
      h('div', { class: 'campos' }, campo('Nome', nome), campo('Posição', pos), campo('Número', num), campo('Idade', idade), campo('Instagram', insta)),
      h('div', { class: 'campos' }, campo('Time', sc), campo('Como entra', lugar)), infoTime,
      vis.el,
      h('details', { class: 'grupo-visual' }, h('summary', {}, 'Ou foto de verdade'), h('div', { class: 'campos' }, campo('Foto (fica só neste aparelho)', foto))),
      h('label', { class: 'linha' }, cons, 'Autorizo usar esse nome no jogo e, se mandei foto, ela é minha ou tenho autorização.'),
      botao(conv ? 'Criar jogador e entrar no ' + conv.nome : 'Criar jogador', function () {
        if (conv) {
          if (!cons.checked) return aviso('Marque que você autoriza usar esse nome.', true);
          return entrarPeloConviteTime({ nome: nome.value, pos: pos.value, numero: +num.value, idade: +idade.value, insta: insta.value, img: fotoImg || '', visual: vis.valor(),
                                         consentimento: true, noLugarDe: lugar.value || undefined });
        }
        acao(G.criarMeuJogador(liga, { dono: p, nome: nome.value, pos: pos.value, numero: +num.value, idade: +idade.value, insta: insta.value, img: fotoImg || '', visual: vis.valor(),
                                       consentimento: cons.checked, clube: sc.value || undefined, noLugarDe: lugar.value || undefined }),
          function (r) { return r.entrada && r.entrada.entrou ? 'Jogador criado e já no time!' + (r.entrada.saiu ? ' ' + r.entrada.saiu + ' ficou sem clube.' : '')
                         : r.entrada && r.entrada.esperando ? 'Jogador criado. O pedido foi pro treinador do time aprovar.'
                         : r.entrada && r.entrada.erro ? 'Jogador criado, mas não entrou no time: ' + r.entrada.erro : 'Jogador criado.'; });
      }, 'principal'));
    m.appendChild(cartao(conv ? 'Criar meu jogador pro ' + conv.nome : 'Criar meu jogador', h('div', { class: 'criar-jogador' }, lado, form)));
    m.appendChild(vit3dC);
    atualizarTime();
  }

  // =================== TREINADOR E DONO ===================
  function telaTreinador(m) {
    var c = clube(), r = resumo(), pode = podeMexer(), tr = c.treinador || {};
    m.appendChild(h('h2', {}, 'Treinador e dono'));
    if (aviseSemPermissao(m)) return;
    if (servidor) m.appendChild(cartaoLinkTime(c.sigla));
    var cv = h('canvas', { width: 96, height: 96, class: 'rosto', role: 'img', 'aria-label': tr.img ? 'Foto do treinador' : 'Sem foto do treinador' });
    if (tr.img) desenharRostoEm(cv, { img: tr.img }); else desenharRostoEm(cv, { nome: tr.nome || 'Treinador', pos: 'MEI', id: 'treinador-' + c.sigla }, '#111827');
    var nome = entrada('text', tr.nome || '', { maxlength: 30 }), foto = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
    // avatar do treinador (23/12): monta igual ao do jogador; começa no avatar salvo, ou no do jogador do dono
    var base = rostoTreinador(c), visIni = tr.visual || base.visual || (V ? V.gerarVisual('treinador-' + c.sigla, 'MEI') : {});
    var cvAv = h('canvas', { width: 96, height: 96, class: 'rosto', role: 'img', 'aria-label': 'Avatar do treinador' });
    var visT = camposVisual(visIni, function () { desenharRostoEm(cvAv, { id: 'treinador-' + c.sigla, nome: tr.nome || 'Treinador', pos: 'MEI', visual: visT.valor() }, c.cores.primaria); }, c.cores);
    var usarAv = h('input', { type: 'checkbox' }); usarAv.checked = !!tr.usarAvatar || (!tr.img && !!tr.visual);
    desenharRostoEm(cvAv, { id: 'treinador-' + c.sigla, nome: tr.nome || 'Treinador', pos: 'MEI', visual: visT.valor() }, c.cores.primaria);
    m.appendChild(cartao('Treinador', h('div', { class: 'ficha' }, cv, h('div', {},
      h('div', { class: 'campos' }, campo('Nome do treinador', nome), campo('Foto', foto)),
      botao('Salvar treinador', function () {
        lerFoto(foto.files[0], function (img) { if (img === null) return; var d = { nome: nome.value }; if (img) d.img = img; acao(G.editarTreinador(liga, c.sigla, d), 'Treinador salvo.'); });
      }, 'principal'))),
      h('details', { class: 'grupo-visual', open: !tr.img }, h('summary', {}, 'Avatar do treinador (montar o rosto)'),
        h('p', { class: 'ajuda' }, 'Monte o treinador do seu jeito. Ele aparece na coletiva, nas artes e na beira do campo. Se marcar a opção abaixo, ele vale mesmo tendo foto.'),
        h('div', { class: 'ficha' }, cvAv, h('label', { class: 'linha' }, usarAv, ' Usar este avatar no lugar da foto')),
        visT.el,
        h('div', { class: 'botoes' }, botao('Salvar avatar do treinador', function () {
          acao(G.editarTreinador(liga, c.sigla, { visual: visT.valor(), usarAvatar: usarAv.checked }), 'Avatar do treinador salvo. Ele fica igual a esse em todo lugar.');
        }, 'principal'), botao('Voltar pro rosto do meu jogador', function () {
          acao(G.editarTreinador(liga, c.sigla, { visual: null, usarAvatar: false }), 'Pronto: o treinador volta a usar o rosto do seu jogador.');
        })))));
    // dono
    var novo = entrada('text', c.dono || '', { maxlength: 40 });
    m.appendChild(cartao('Dono do time',
      h('p', {}, 'Hoje o dono é: ', h('strong', {}, c.dono || 'ninguém (a liga cuida)'), '.'),
      h('p', { class: 'ajuda' }, 'Pra entregar o time pra um amigo, escreva o nome dele igual ele vai usar em "Você é". Depois disso só ele mexe no time.'),
      h('div', { class: 'campos' }, campo('Novo dono', novo), botao('Passar o time', function () {
        var v = String(novo.value || '').replace(/[<>]/g, '').trim().slice(0, 40);
        if (v === (c.dono || '')) return aviso('Esse já é o dono.', true);
        if (!confirmar(v ? 'Passar o ' + c.nome + ' pra ' + v + '? Depois só ' + v + ' mexe nele.' : 'Deixar o ' + c.nome + ' sem dono?')) return;
        acao(G.passarTime(liga, c.sigla, v), v ? 'O ' + c.nome + ' agora é de ' + v + '.' : 'O time ficou sem dono.');
      }, 'perigo'))));
    // finanças
    var tb = h('tbody', {});
    r.financas.slice().reverse().forEach(function (f) { tb.appendChild(h('tr', {}, h('td', { class: 'num' }, String(f.rodada)), h('td', {}, f.desc), h('td', { class: 'num' }, (f.valor > 0 ? '+' : '') + dinheiro(f.valor)))); });
    m.appendChild(cartao('Dinheiro', h('p', {}, 'Caixa: ', h('strong', {}, dinheiro(c.caixa)), '. Folha: ' + dinheiro(r.folha) + ' por rodada.'),
      tb.children.length ? h('div', { class: 'tabela-rolagem' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { class: 'num' }, 'Rod.'), h('th', {}, 'O quê'), h('th', { class: 'num' }, 'Valor'))), tb)) : h('p', {}, 'Nenhum lançamento ainda.')));
    if (!pode) m.querySelectorAll('button, input').forEach(function (x) { x.disabled = true; });
  }

  // =================== PASSO A PASSO ===================
  function telaAjuda(m) {
    m.appendChild(h('h2', {}, 'Passo a passo'));
    var passos = [
      ['Entre passo a passo', 'Nome e @, seguir as páginas e escolher como entra: como jogador, com um time ou só assistindo. Dá pra trocar depois no Menu.'],
      ['Escolha o time', 'Se você tem mais de um time, troque lá em cima, do lado do escudo.'],
      ['Deixe o time com a sua cara', 'Em Clube e uniforme: nome, cores, @ do Instagram, escudo, uniforme (camisa, calção, meião, goleiro, patrocínio e reserva), bandeira e camisa da torcida. Cada arte tem "Baixar imagem".'],
      ['Monte a escalação', 'Em Escalação: arraste um botão pro outro (ou toque num e depois no outro). O banco fica do lado. O número verde, amarelo ou vermelho é o overall dele naquela posição.'],
      ['Ensine posição nova', 'Em Treino ou na ficha do jogador: "Treinar posição". Em ' + G.SESSOES_POSICAO + ' treinos ele aprende e quase não perde overall ali. Dá pra subir atributos de outra posição também (ex.: velocidade, passe e marcação pra virar lateral).'],
      ['Treine o time', 'Cada rodada tem ' + (liga.config.treinoPontos || 3) + ' treinos pro time todo. Pra um jogador só, passe uma ficha: ele cumpre (ou não) e ganha confiança com você.'],
      ['Ajuste como o time joga', 'Em Elenco, "Como o time joga": postura, pressão, passe curto/misto/longo e linha de defesa. Passe curto faz o time tocar a bola; longo faz lançar.'],
      ['Contrate e venda', 'No Mercado: livres, anúncios dos outros, proposta por jogador de outro time (ou empréstimo) e as propostas que chegam pra você.'],
      ['Crie o seu jogador', 'Em Meu jogador: nome, posição, número, rosto desenhado ou foto (com autorização). Ele entra direto em time seu ou sem dono; em time de outra pessoa, o dono precisa deixar.'],
      ['Jogue', 'No Início ou em Jogos: "Assistir em 3D" abre a partida com os seus times e salva o placar na liga; "Simular" joga na hora.'],
      ['Entregue times pros amigos', 'Em Treinador e dono: "Passar o time". Depois disso só o novo dono mexe naquele time.'],
      ['Acessibilidade', 'Tudo funciona com teclado (Tab e setas nas abas). Tem Alto contraste e Letra grande lá em cima, e os avisos são lidos pelo leitor de tela.']
    ];
    var ol = h('ol', { class: 'passos' });
    passos.forEach(function (p) { ol.appendChild(h('li', {}, h('strong', {}, p[0] + ': '), p[1])); });
    m.appendChild(cartao('Do zero até o primeiro jogo', ol));
    m.appendChild(cartao('Bom saber',
      servidor ? h('p', {}, 'A liga está no servidor: cada um entra com a própria conta (Google, Discord ou código) e mexe só no que é seu. ', botao('Sair da liga neste navegador', sairDoServidor))
        : h('p', {}, 'Por enquanto a liga fica salva neste aparelho e neste navegador.'),
      h('p', {}, 'Nada aqui publica nem posta em rede social. O @ do Instagram é só o nome que aparece no jogo.')));
  }

  // pedidos de vários seguidores de uma vez: cola os comentários ou o Direct, confere e cria os marcados
  function jaTemJogador(insta) {
    var k = String(insta || '').toLowerCase(), achou = false;
    var ver = function (j) { if (j && String(j.insta || '').toLowerCase() === k) achou = true; };
    (liga.livres || []).forEach(ver);
    (liga.ordem || []).forEach(function (sg) { (liga.clubes[sg].elenco || []).forEach(ver); });
    (servidor.convites || []).forEach(function (x) { if (String(x.insta || '').toLowerCase() === k) achou = true; });
    return achou;
  }
  function textoDirect(nome, insta, pos, link) {
    return 'Fala, @' + insta + '! Criei teu jogador ' + nome + ' (' + (NOME_POS[pos] || pos) + ') na Liga HubLab RP. ' +
      'Abre esse link, entra com Google ou Discord e ele fica seu: ' + link;
  }
  function cartaoPedidosSeguidores() {
    var area = h('textarea', { rows: 8, style: 'width:100%;box-sizing:border-box', 'aria-label': 'Comentários ou mensagens colados',
      placeholder: 'Cole aqui os comentários do post ou as mensagens do Direct, do jeito que vierem.\nEx.:\njoao.silva_10\nQuero! atacante camisa 9' });
    var meu = entrada('text', '', { maxlength: 31, placeholder: '@seuperfil (fica de fora)' });
    var lista = h('div', { class: 'pilha' }), saida = h('div', { class: 'pilha' }), linhas = [];
    var criar = botao('Criar os marcados', function () { criarMarcados(); }, 'principal');
    criar.disabled = true;
    function ler() {
      lista.textContent = ''; saida.textContent = ''; linhas = [];
      var achados = G0.lerPedidosSeguidores(area.value, [meu.value]);
      if (!achados.length) { lista.appendChild(h('p', {}, 'Não achei nenhum @ com pedido. Confira se o nome de quem comentou veio junto no que você colou.')); criar.disabled = true; return; }
      achados.forEach(function (p) {
        var tem = jaTemJogador(p.insta);
        var marca = h('input', { type: 'checkbox', 'aria-label': 'Criar o jogador do @' + p.insta });
        marca.checked = p.claro && !tem; marca.disabled = tem;
        var nome = entrada('text', p.nome, { maxlength: 30, 'aria-label': 'Nome do jogador do @' + p.insta });
        var pos = selecao(Sim.POSICOES.map(function (q) { return [q, NOME_POS[q]]; }), p.pos);
        pos.setAttribute('aria-label', 'Posição do @' + p.insta);
        var num = entrada('number', p.numero, { min: 1, max: 99, 'aria-label': 'Número do @' + p.insta });
        var obs = [];
        if (tem) obs.push('já tem jogador ou link esperando');
        else {
          if (!p.quer) obs.push('não ficou claro que quer jogar');
          if (!p.posDita) obs.push('não falou a posição');
          if (!p.nomeDito) obs.push('nome tirado do @');
        }
        linhas.push({ p: p, marca: marca, nome: nome, pos: pos, num: num });
        lista.appendChild(h('div', { class: 'pilha' },
          h('label', { class: 'linha' }, marca, h('strong', {}, '@' + p.insta), obs.length ? ' (' + obs.join(', ') + ')' : ''),
          h('p', { class: 'ajuda' }, '"' + p.trecho + '"'),
          h('div', { class: 'campos' }, campo('Nome', nome), campo('Posição', pos), campo('Número', num))));
      });
      var claros = linhas.filter(function (l) { return l.marca.checked; }).length;
      lista.insertBefore(h('p', {}, achados.length + ' pessoa(s) achada(s), ' + claros + ' já marcada(s) porque pediram com clareza. Confira o nome de cada um antes de criar.'), lista.firstChild);
      criar.disabled = false;
    }
    function criarMarcados() {
      var fila = linhas.filter(function (l) { return l.marca.checked && !l.marca.disabled; });
      if (!fila.length) return aviso('Marque pelo menos um.', true);
      criar.disabled = true; saida.textContent = '';
      var feitos = 0, erros = 0, i = 0;
      var status = h('p', { role: 'status' }, 'Criando 1 de ' + fila.length + '...'); saida.appendChild(status);
      function proximo() {
        if (i >= fila.length) {
          status.textContent = 'Pronto: ' + feitos + ' criado(s)' + (erros ? ', ' + erros + ' com problema (veja abaixo)' : '') + '. Mande cada link no Direct da pessoa.';
          criar.disabled = false;
          pedir('GET', urlOficial('liga')).then(function (x) { if (x.convites) servidor.convites = x.convites; });
          return;
        }
        var l = fila[i++]; status.textContent = 'Criando ' + i + ' de ' + fila.length + '...';
        pedir('POST', urlOficial('liga/convite'), { criar: { nome: l.nome.value, insta: l.p.insta, pos: l.pos.value, numero: +l.num.value, consentimento: true } }).then(function (r) {
          if (!r.ok) { erros++; saida.appendChild(h('p', {}, h('strong', {}, 'Não deu, @' + l.p.insta + ': '), r.erro || 'erro desconhecido.')); }
          else {
            feitos++; l.marca.checked = false; l.marca.disabled = true;
            var link = PAGINA_LIGA + '?convite=' + encodeURIComponent(r.codigo);
            var dm = entrada('text', textoDirect(r.jogador.nome, r.insta, l.pos.value, link), { readonly: true, style: 'width:100%', 'aria-label': 'Mensagem pro @' + r.insta });
            saida.appendChild(h('div', { class: 'pilha' }, caixaLink(link, 'Link pro @' + r.insta + ' (' + r.jogador.nome + ')'),
              campo('Mensagem pronta pro Direct', dm),
              h('div', { class: 'botoes' }, botao('Copiar mensagem', function () {
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(dm.value).then(function () { aviso('Mensagem copiada.'); }, function () { dm.select(); });
                else dm.select();
              }))));
          }
        }).catch(function () { erros++; saida.appendChild(h('p', {}, h('strong', {}, 'Não deu, @' + l.p.insta + ': '), 'sem conexão.')); })
          .then(function () { setTimeout(proximo, i < fila.length ? 3200 : 0); }); // o servidor aceita uns 20 por minuto
      }
      proximo();
    }
    return cartao('Pedidos dos seguidores (vários de uma vez)',
      h('p', { class: 'ajuda' }, 'Copie os comentários do post (ou as mensagens do Direct) e cole aqui. Eu acho cada @ que pediu jogador, a posição, o número e o nome, se a pessoa falou. Já vem marcado só quem pediu com clareza. Marcar é você confirmar que a pessoa topou entrar com esse nome.'),
      campo('Comentários ou mensagens', area), h('div', { class: 'campos' }, campo('Seu @ (pra eu pular)', meu)),
      h('div', { class: 'botoes' }, botao('Achar os pedidos', ler), criar), lista, saida,
      h('p', { class: 'ajuda' }, 'Ler os comentários sozinho, sem colar, precisa ligar o seu Instagram profissional num app da Meta. Isso só com o seu ok.'));
  }
  // =================== GESTÃO DA LIGA (só quem organiza) ===================
  // partes da gestão que só existem na liga oficial: pedidos de time, jogador pra seguidor, links e o login do site
  function gestaoOficial(m) {
    var pend = (liga.pedidosTime || []).filter(function (x) { return x.status === 'pendente'; });
    var bp = cartao('Pedidos de time');
    if (!pend.length) bp.appendChild(h('p', {}, 'Nenhum pedido esperando.'));
    pend.forEach(function (x) {
      var c = liga.clubes[x.clube];
      bp.appendChild(h('div', { class: 'pilha' },
        h('p', {}, h('strong', {}, x.dono), ' pediu o ' + (c ? c.nome : x.clube) + (x.nome ? ', pra virar ' + x.nome : '') + ' • @' + x.insta + (x.cidade ? ' • ' + x.cidade : '')),
        x.mensagem ? h('p', { class: 'ajuda' }, 'Recado: ' + x.mensagem) : null,
        h('div', { class: 'botoes' },
          botao('Aprovar', function () { acao(G.responderPedidoTime(liga, x.id, true), function () { return 'Aprovado: o time agora é de ' + x.dono + '.'; }); }, 'principal'),
          botao('Recusar', function () { acao(G.responderPedidoTime(liga, x.id, false), 'Pedido recusado.'); }))));
    });
    bp.appendChild(h('p', { class: 'ajuda' }, 'Ao aprovar, o time passa pra pessoa com o nome e o @ que ela mandou. Ela pode mudar o resto depois, em Clube.'));
    var semPed = liga.contasSemPedido || [];
    if (semPed.length) {
      bp.appendChild(h('p', {}, h('strong', {}, 'Entraram e ainda não mandaram pedido: '), semPed.map(function (x) { return x.pessoa + (x.desde ? ' (desde ' + x.desde.split('-').reverse().join('/') + ')' : ''); }).join(', ') + '.'));
      bp.appendChild(h('p', { class: 'ajuda' }, 'Essas pessoas fizeram a conta, mas não escolheram time nem criaram jogador. Pra pedir um time, elas abrem o Painel do time, preenchem o cartão "Pedir um time" e mandam; aí o pedido aparece aqui pra você aprovar. Se mandaram enquanto o servidor estava fora do ar, o pedido não chegou e precisa ser mandado de novo.'));
    }
    m.appendChild(bp);
    // jogador pra seguidor
    var nome = entrada('text', '', { maxlength: 30 }), insta = entrada('text', '', { maxlength: 31, placeholder: '@doseguidor' });
    var pos = selecao(Sim.POSICOES.map(function (q) { return [q, NOME_POS[q]]; }), 'ATA'), num = entrada('number', 10, { min: 1, max: 99 });
    var ok = h('input', { type: 'checkbox' }), lugar = h('div', {});
    var lista = h('div', { class: 'pilha' });
    (servidor.convites || []).forEach(function (x) {
      lista.appendChild(h('div', { class: 'botoes' }, h('span', {}, x.nome + ' • @' + x.insta + ' (esperando entrar)'),
        botao('Fazer outro link', function () {
          pedir('POST', urlOficial('liga/convite'), { refazer: x.id }).then(function (r) {
            if (!r.ok) return aviso(r.erro || 'Não deu certo.', true);
            lugar.textContent = ''; lugar.appendChild(caixaLink(PAGINA_LIGA + '?convite=' + encodeURIComponent(r.codigo), 'Link pro @' + r.insta));
          });
        })));
    });
    m.appendChild(cartao('Criar jogador pra um seguidor',
      h('p', { class: 'ajuda' }, 'Você cria o jogador e recebe um link pra mandar no Direct. A pessoa abre, entra com Google ou Discord, e o jogador fica dela, livre no mercado. Só crie se ela topou entrar com esse nome.'),
      h('div', { class: 'campos' }, campo('Nome do jogador', nome), campo('@ do seguidor', insta), campo('Posição', pos), campo('Número', num)),
      h('label', { class: 'linha' }, ok, 'Ele topou entrar na liga com esse nome.'),
      h('div', { class: 'botoes' }, botao('Criar e fazer o link', function () {
        pedir('POST', urlOficial('liga/convite'), { criar: { nome: nome.value, insta: insta.value, pos: pos.value, numero: +num.value, consentimento: ok.checked } }).then(function (r) {
          if (!r.ok) return aviso(r.erro || 'Não deu certo.', true);
          lugar.textContent = ''; lugar.appendChild(caixaLink(PAGINA_LIGA + '?convite=' + encodeURIComponent(r.codigo), 'Link pro @' + r.insta));
          aviso(r.jogador.nome + ' criado. Mande o link pro @' + r.insta + '.');
          nome.value = ''; insta.value = ''; ok.checked = false;
          pedir('GET', urlOficial('liga')).then(function (x) { if (x.convites) servidor.convites = x.convites; });
        });
      }, 'principal')), lugar,
      (servidor.convites || []).length ? h('h3', {}, 'Esperando entrar') : null, (servidor.convites || []).length ? lista : null));
    m.appendChild(cartaoPedidosSeguidores());
    m.appendChild(cartaoLinkDono());
    // link de convite de qualquer time
    var st = selecao(liga.ordem.map(function (x) { return [x, liga.clubes[x].nome]; }), pref.sigla), lt = h('div', {});
    function mostra() { lt.textContent = ''; var c = cartaoLinkTime(st.value); if (c) lt.appendChild(c); }
    st.addEventListener('change', mostra);
    m.appendChild(cartao('Links de convite dos times', h('p', { class: 'ajuda' }, 'O dono de cada time faz o link dele em Treinador e dono. Aqui você faz de qualquer time.'), h('div', { class: 'campos' }, campo('Time', st)), lt));
    mostra();
    // ligar o login do site na conta: quem entrou com o código, ou quem organiza ligando o outro login (Google e Discord)
    if (!servidor.site || souAdmin()) {
      var ligarAgora = function () {
        fetch('/api/usuario?tipo=liga-token', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
          if (!j || !j.bilhete) { aviso('Não achei login do site neste navegador. Entre com o Google ou o Discord e volte aqui.', true); return; }
          var antes = servidor.logins || 0;
          return pedir('POST', urlOficial('liga/vincular'), { bilhete: j.bilhete }).then(function (r) {
            if (!r.ok) return aviso(r.erro || 'Não deu certo.', true);
            baixarDoServidor().then(function () {
              aviso((servidor.logins || 0) > antes ? 'Pronto: esse login agora entra nesta conta.' : 'Esse login do site já era desta conta. Pra ligar o outro, entre com ele primeiro.');
            });
          });
        }).catch(function () { aviso('Sem conexão.', true); });
      };
      m.appendChild(cartao('Entrar com o Google e o Discord',
        servidor.site
          ? h('p', {}, 'Logins do site ligados nesta conta: ' + (servidor.logins || 1) + '. Pra entrar aqui também pelo outro: aperte o botão dele, entre e, quando voltar pra esta tela, aperte "Ligar o login que está no site". Você continua nesta conta o tempo todo.')
          : h('p', {}, 'Você entrou com o código. Ligando o seu login do site nesta conta, da próxima vez você entra direto com o Google ou o Discord. O código continua valendo.'),
        NO_SITE ? h('div', { class: 'botoes' },
          h('a', { class: 'botao', href: linkLogin(true) }, 'Entrar com Google'),
          h('a', { class: 'botao', href: linkLogin(false) }, 'Entrar com Discord'),
          botao('Ligar o login que está no site', ligarAgora, 'principal'))
          : h('p', { class: 'ajuda' }, 'Abra a liga pelo site (hublab.agency) pra ligar.')));
    }
  }
  function telaGestao(m) {
    m.appendChild(h('h2', {}, 'Gestão da liga'));
    if (!souAdmin()) { m.appendChild(h('p', {}, 'Só quem organiza a liga vê essa parte.')); return; }
    var prox = G.proximaRodada(liga);
    if (prox.length) {
      var ul = h('ul', {});
      prox.forEach(function (j) {
        ul.appendChild(h('li', { class: 'botoes' }, h('span', {}, j.casa + ' x ' + j.fora + ', ' + G.horaLocal(j.inicio, liga.config.fuso)),
          j.placar ? h('strong', {}, j.placar[0] + ' x ' + j.placar[1]) : botaoAssistir(j)));
      });
      m.appendChild(cartao('Rodada ' + prox[0].rodada, ul,
        h('p', { class: 'ajuda' }, 'Jogo da liga acontece no horário marcado, ao vivo, sem acelerar e sem pular (nem pra quem organiza). O placar entra na tabela sozinho quando o jogo termina. Depois, a reprise pode acelerar.')));
    } else m.appendChild(cartao('Rodada', h('p', {}, 'A temporada acabou.')));
    m.appendChild(cartaoFormatoLiga()); m.appendChild(cartaoCampeonatosGestao()); m.appendChild(cartaoCriarCampeonato());
    if (servidor) gestaoOficial(m);
    // passar times
    var st = selecao(liga.ordem.map(function (x) { return [x, liga.clubes[x].nome + ' (dono: ' + (liga.clubes[x].dono || 'ninguém') + ')']; }), pref.sigla);
    var novo = entrada('text', '', { maxlength: 40 });
    m.appendChild(cartao('Passar times pros amigos',
      h('p', { class: 'ajuda' }, servidor ? 'Escreva o nome igual ao da conta da pessoa, do jeito que aparece na liga.' : 'Escreva o nome igual a pessoa vai usar no menu, em "Seu nome".'),
      h('div', { class: 'campos' }, campo('Time', st), campo('Novo dono', novo), botao('Passar o time', function () {
        var v = String(novo.value || '').replace(/[<>]/g, '').trim().slice(0, 40), c = liga.clubes[st.value];
        if (v === (c.dono || '')) return aviso('Esse já é o dono.', true);
        if (!confirmar(v ? 'Passar o ' + c.nome + ' pra ' + v + '?' : 'Deixar o ' + c.nome + ' sem dono?')) return;
        acao(G.passarTime(liga, c.sigla, v), v ? 'O ' + c.nome + ' agora é de ' + v + '.' : 'O time ficou sem dono.');
      }, 'principal'))));
    // instagram
    var il = entrada('text', liga.config.instaLiga ? '@' + liga.config.instaLiga : '', { maxlength: 31, placeholder: '@paginadaliga' });
    var io = entrada('text', '@' + (liga.config.instaOrganizador || 'detto.galo'), { maxlength: 31 });
    m.appendChild(cartao('Páginas pra seguir na entrada',
      h('p', { class: 'ajuda' }, 'Quem entra vê o botão de seguir essas páginas. O Instagram não deixa o site conferir sozinho se a pessoa segue, então ela marca "Já sigo".'),
      h('div', { class: 'campos' }, campo('Seu perfil', io), campo('Página da liga', il), botao('Salvar', function () { acao(G.configurarLiga(liga, { instaOrganizador: io.value, instaLiga: il.value }), 'Páginas salvas.'); }, 'principal'))));
    // códigos
    m.appendChild(cartao('Códigos de acesso', servidor
      ? h('p', {}, 'Cada pessoa entra com o login do site (Google ou Discord), sem código. Se quiser, ainda dá pra criar um código no PC do servidor (LIGA-NO-SERVIDOR.bat): ele aparece uma vez só, mande no privado.')
      : h('p', {}, 'A liga está só neste aparelho. Pra cada amigo entrar com o próprio código, rode a liga no servidor (LIGA-NO-SERVIDOR.bat).')));
    // cópia
    m.appendChild(cartao('Narração com a sua voz',
      h('p', { class: 'ajuda' }, 'Grave as falas do narrador uma a uma (lances e nomes dos times). O jogo monta a narração com elas; quem assiste liga ou desliga a narração.'),
      h('div', { class: 'botoes' }, h('a', { class: 'botao principal', href: 'gravar-narracao.html', target: '_blank', rel: 'noopener' }, '🎙️ Abrir o estúdio de narração'))));
    m.appendChild(cartao('Cópia da liga',
      h('div', { class: 'botoes' },
        botao('Baixar cópia da liga (arquivo)', function () {
          var a = document.createElement('a'); a.download = 'liga-hublab-rp.json';
          a.href = URL.createObjectURL(new Blob([JSON.stringify(liga)], { type: 'application/json' })); document.body.appendChild(a); a.click(); a.remove();
        }),
        servidor ? null : (function () {
          var f = h('input', { type: 'file', accept: 'application/json', class: 'sr-only', id: 'in-carregar-liga' });
          f.addEventListener('change', function () {
            var arq = f.files[0]; if (!arq) return;
            var fr = new FileReader();
            fr.onload = function () {
              try { var x = JSON.parse(fr.result); if (!x || !x.clubes || !x.ordem) throw new Error('x'); liga = x; salvar(); render(); aviso('Liga carregada.'); }
              catch (e) { aviso('Esse arquivo não é uma liga.', true); }
            };
            fr.readAsText(arq);
          });
          return h('span', {}, f, h('label', { for: 'in-carregar-liga', class: 'botao' }, 'Carregar cópia da liga'));
        })(),
        servidor ? null : botao('Começar a liga do zero', function () {
          if (!confirmar('Apagar a liga deste aparelho e começar de novo? Baixe uma cópia antes se quiser guardar.')) return;
          liga = G.criarLiga({}); if (pessoa()) { liga.ordem.forEach(function (s) { liga.clubes[s].dono = pessoa(); }); liga.organizador = pessoa(); }
          salvar(); irPara('inicio'); aviso('Liga nova criada.');
        }, 'perigo'))));
  }

  // =================== NOTÍCIAS (central da liga e coletivas) ===================
  // A central junta as manchetes, os resultados e as coletivas. A coletiva: o repórter pergunta (voz do navegador, de graça),
  // o treinador responde escrevendo ou gravando a própria voz. Publicada, vira notícia e um clipe que roda aqui e pode ser baixado.
  // Nada é postado em rede social daqui: o clipe baixa no aparelho.
  var COL = window.LigaColetiva, CENA = window.LigaCenaEntrevista;
  var rascunhos = {}, filtroNoticia = 'todas', gravando = null;
  var DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  // ---- áudio: no aparelho (IndexedDB) ou no servidor da liga ----
  function bancoAudios() {
    return new Promise(function (ok, falha) {
      if (!window.indexedDB) return falha(new Error('sem IndexedDB'));
      var r = indexedDB.open('ligaHubLab.audios', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('audios'); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { falha(r.error); };
    });
  }
  function guardarAudioLocal(blob) {
    var id = 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    return bancoAudios().then(function (db) {
      return new Promise(function (ok, falha) {
        var tx = db.transaction('audios', 'readwrite'); tx.objectStore('audios').put(blob, id);
        tx.oncomplete = function () { ok('local:' + id); }; tx.onerror = function () { falha(tx.error); };
      });
    });
  }
  function subirAudio(colId, i, blob) {
    return new Promise(function (ok, falha) {
      var fr = new FileReader();
      fr.onload = function () {
        var b64 = String(fr.result).split(',')[1] || '';
        filaServidor = filaServidor.then(function () {
          return pedir('POST', 'liga/audio', { coletiva: colId, pergunta: i, tipo: blob.type, dados: b64 })
            .then(function (r) { if (r.ok && r.ref) ok(r.ref); else falha(new Error(r.erro || 'O servidor não guardou o áudio.')); }, falha);
        });
      };
      fr.onerror = function () { falha(new Error('Não consegui ler o áudio.')); };
      fr.readAsDataURL(blob);
    });
  }
  // devolve um endereço tocável pro áudio (ou null se ele não está neste aparelho)
  function urlDoAudio(ref) {
    if (!ref) return Promise.resolve(null);
    if (/^audio\//.test(ref)) return Promise.resolve('liga/audio/' + ref.slice(6));
    if (/^local:/.test(ref)) return bancoAudios().then(function (db) {
      return new Promise(function (ok) {
        var g = db.transaction('audios').objectStore('audios').get(ref.slice(6));
        g.onsuccess = function () { ok(g.result ? URL.createObjectURL(g.result) : null); }; g.onerror = function () { ok(null); };
      });
    }).catch(function () { return null; });
    return Promise.resolve(null);
  }
  // ---- vozes da coletiva (as do navegador, sem custo) ----
  // escolhe pelo gênero e prefere as vozes mais naturais (Edge: "Natural"/"Online"; Chrome: Google). Sem pt-BR, qualquer pt.
  var NOMES_FEM = /francisca|thalita|maria|luciana|vit[óo]ria|leila|helo[íi]sa|camila|fernanda|raquel|manuela|brenda|elza|giovanna|leticia|let[íi]cia|yara|female|feminin|mulher|google portugu[êe]s/i;
  var NOMES_MASC = /ant[ôo]nio|daniel|donato|f[áa]bio|j[úu]lio|humberto|val[ée]rio|nicolau|felipe|ricardo|duarte|\bmale\b|masculin|homem/i;
  function escolherVoz(genero) {
    if (!window.speechSynthesis) return null;
    var todas = speechSynthesis.getVoices() || [];
    var br = todas.filter(function (v) { return /^pt[-_]BR/i.test(v.lang); }), pt = br.length ? br : todas.filter(function (v) { return /^pt/i.test(v.lang); });
    if (!pt.length) return null;
    var nota = function (v) {
      var n = v.name || '', g = NOMES_FEM.test(n) ? 'fem' : (NOMES_MASC.test(n) ? 'masc' : '');
      var x = 0;
      if (g === genero) x += 10; else if (g) x -= 10;
      if (/natural|neural|online/i.test(n)) x += 6;
      if (/google/i.test(n)) x += 3;
      if (!v.localService) x += 1;
      return x;
    };
    return pt.slice().sort(function (a, b) { return nota(b) - nota(a); })[0];
  }
  function generoDoReporter(nome) { return COL && COL.generoReporter ? COL.generoReporter(nome) : 'masc'; }
  // voz de IA da liga (Kokoro no servidor da liga): mais natural que a do navegador. Se não responder, usa a do navegador.
  var vozIA = { desligada: false, tocando: null };
  function urlVozIA(texto, genero) { return servidor && BASE_OFICIAL && !vozIA.desligada ? urlOficial('liga/voz?v=' + (genero === 'fem' ? 'fem' : 'masc') + '&t=' + encodeURIComponent(String(texto).slice(0, 600))) : ''; }
  function falarIA(texto, genero) {
    var u = urlVozIA(texto, genero); if (!u) return Promise.reject(new Error('sem voz IA'));
    return new Promise(function (ok, falha) {
      if (vozIA.tocando) try { vozIA.tocando.pause(); } catch (e) { /* ok */ }
      var a = new Audio(), comecou = false; a.preload = 'auto'; a.src = u; vozIA.tocando = a;
      var desiste = setTimeout(function () { if (!comecou) { a.pause(); falha(new Error('demorou')); } }, 9000);
      a.onplaying = function () { comecou = true; vozIA.confirmada = true; clearTimeout(desiste); };
      a.onended = function () { clearTimeout(desiste); ok(); };
      a.onerror = function () { clearTimeout(desiste); if (!comecou) { vozIA.desligada = true; falha(new Error('sem voz IA')); } else ok(); };
      var p = a.play(); if (p && p.catch) p.catch(function () { clearTimeout(desiste); if (!comecou) falha(new Error('não tocou')); });
    });
  }
  function falar(texto, op) {
    op = op || {};
    if (texto && !op.soNavegador && urlVozIA(texto, op.genero)) return falarIA(texto, op.genero || 'masc').catch(function () { return falar(texto, Object.assign({}, op, { soNavegador: true })); });
    return new Promise(function (ok) {
      if (!texto) return ok();
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return setTimeout(ok, Math.min(9000, 1200 + texto.length * 55));
      try { speechSynthesis.cancel(); } catch (e) { /* ok */ }
      var u = new SpeechSynthesisUtterance(texto), v = escolherVoz(op.genero || 'masc');
      u.lang = (v && v.lang) || 'pt-BR'; if (v) u.voice = v;
      // um pouco mais rápido e com o tom natural soa menos robótico; a voz natural do Edge já vem boa em 1.05
      u.rate = v && /natural|neural|online/i.test(v.name) ? 1.05 : 1.15; u.pitch = 1;
      var feito = false, fim = function () { if (!feito) { feito = true; ok(); } };
      u.onend = fim; u.onerror = fim; setTimeout(fim, 2000 + texto.length * 90); // se a voz travar, segue assim mesmo
      speechSynthesis.speak(u);
    });
  }
  if (window.speechSynthesis && speechSynthesis.addEventListener) { try { speechSynthesis.addEventListener('voiceschanged', function () { /* a lista chega depois no Chrome */ }); speechSynthesis.getVoices(); } catch (e) { /* ok */ } }
  var vozResposta = {}; // por coletiva: 'masc' ou 'fem' (a voz que lê a resposta escrita)
  // rosto do treinador: a foto dele; sem foto, a foto ou o rosto do jogador do dono do time
  function rostoTreinador(c) {
    var t = c.treinador || {}, m = c.dono ? G0.meuJogador(liga, c.dono) : null, j = m && m.j;
    if (t.visual && (t.usarAvatar || !t.img)) return { img: '', visual: t.visual }; // avatar montado do treinador
    return { img: t.img || (j && j.img) || '', visual: (j && j.visual) || null };
  }
  // ---- gravar a resposta (até 1 minuto) ----
  function tipoGravacao() {
    var op = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (var i = 0; i < op.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(op[i])) return op[i];
    return '';
  }
  function comecarGravacao(chave, aoTerminar) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { aviso('Este navegador não grava áudio. Escreva a resposta.', true); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var mime = tipoGravacao(), partes = [], rec;
      try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined); } catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); return aviso('Não consegui começar a gravar.', true); }
      rec.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
      rec.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); }); clearTimeout(gravando && gravando.limite); gravando = null;
        var tipo = (rec.mimeType || mime || 'audio/webm').split(';')[0];
        aoTerminar(partes.length ? new Blob(partes, { type: tipo }) : null);
      };
      gravando = { rec: rec, chave: chave, limite: setTimeout(function () { if (rec.state === 'recording') rec.stop(); }, 60000) };
      rec.start(); render(); aviso('Gravando. Fale a sua resposta (até 1 minuto) e aperte Parar.');
    }).catch(function () { aviso('O navegador não deixou usar o microfone. Libere o microfone ou escreva a resposta.', true); });
  }
  function nomeTreinador(c) { return (c.treinador && c.treinador.nome) || c.dono || 'Treinador do ' + c.nome; }
  function fusoMin(f) { var m = /^([+-])(\d\d):(\d\d)$/.exec(f || '-03:00'); return m ? (m[1] === '-' ? -1 : 1) * (m[2] * 60 + +m[3]) : -180; }
  function dataCurta(iso) {
    var t = Date.parse(iso); if (isNaN(t)) return '';
    var d = new Date(t + fusoMin(liga.config.fuso) * 60000);
    return DIAS_CURTOS[d.getUTCDay()] + ' ' + G.horaLocal(iso, liga.config.fuso);
  }

  function telaNoticias(m) {
    m.appendChild(h('h2', {}, 'Notícias da liga'));
    var c = clube(), dono = pref.modo === 'time' && c && podeMexer();
    if (dono) m.appendChild(cartaoSuaColetiva(c));
    m.appendChild(cartaoManchetes());
    m.appendChild(cartaoColetivas());
    m.appendChild(cartaoResumoLiga());
    if (dono) m.appendChild(cartaoAgenda(c));
  }
  function cartaoManchetes() {
    var todas = (liga.noticias || []).slice().reverse(), tipos = {};
    todas.forEach(function (n) { tipos[COL ? COL.tipoNoticia(n) : 'geral'] = true; });
    var opcoes = [['todas', 'Todas']].concat(Object.keys(tipos).map(function (t) { return [t, (COL && COL.NOMES_TIPO[t]) || t]; }));
    if (!tipos[filtroNoticia]) filtroNoticia = 'todas';
    var sel = selecao(opcoes, filtroNoticia, { id: 'sel-filtro-noticia' });
    sel.addEventListener('change', function () { filtroNoticia = sel.value; render(); var s = $('sel-filtro-noticia'); if (s) s.focus(); });
    var lista = todas.filter(function (n) { return filtroNoticia === 'todas' || (COL ? COL.tipoNoticia(n) : 'geral') === filtroNoticia; }).slice(0, 20);
    var ul = h('ul', { class: 'lista-noticias' });
    lista.forEach(function (n) {
      var tipo = COL ? COL.tipoNoticia(n) : 'geral';
      ul.appendChild(h('li', {}, h('span', { class: 'pill tipo-' + tipo }, (COL && COL.NOMES_TIPO[tipo]) || 'Liga'), ' ', h('span', {}, n.texto),
        n.rodada ? h('span', { class: 'ajuda' }, ' • rodada ' + n.rodada) : null));
    });
    return cartao('Manchetes', campo('Mostrar', sel), lista.length ? ul : h('p', { class: 'ajuda' }, 'Ainda sem notícias. Elas aparecem com os jogos, as contratações e as coletivas.'));
  }
  function cartaoResumoLiga() {
    var tab = G.tabela(liga), est = G.estatisticasJogadores ? G.estatisticasJogadores(liga) : null, art = est && est.artilharia && est.artilharia[0];
    var feitos = liga.jogos.filter(function (j) { return j.placar; }).sort(function (a, b) { return Date.parse(b.inicio) - Date.parse(a.inicio); }).slice(0, 4);
    var prox = G.proximaRodada(liga).slice(0, 4);
    var top = h('ol', {}); tab.slice(0, 3).forEach(function (t) { top.appendChild(h('li', {}, liga.clubes[t.sigla].nome + ' • ' + t.pts + ' pts')); });
    var res = h('ul', {}); feitos.forEach(function (j) { res.appendChild(h('li', {}, liga.clubes[j.casa].nome + ' ' + j.placar[0] + ' x ' + j.placar[1] + ' ' + liga.clubes[j.fora].nome)); });
    var pr = h('ul', {}); prox.forEach(function (j) { pr.appendChild(h('li', {}, liga.clubes[j.casa].nome + ' x ' + liga.clubes[j.fora].nome + ' • ' + dataCurta(j.inicio))); });
    return cartao('Resumo da liga',
      h('div', { class: 'grade-resumo' },
        h('div', {}, h('h4', {}, 'Ponta da tabela'), top),
        art ? h('div', {}, h('h4', {}, 'Artilheiro'), h('p', {}, art.nome + ' (' + (liga.clubes[art.sigla] ? liga.clubes[art.sigla].sigla : '') + ') • ' + art.gols + ' gols')) : null,
        feitos.length ? h('div', {}, h('h4', {}, 'Últimos resultados'), res) : null,
        prox.length ? h('div', {}, h('h4', {}, 'Próximos jogos'), pr) : null));
  }
  function cartaoColetivas() {
    var pubs = (liga.coletivas || []).filter(function (x) { return x.status === 'publicada'; }).slice(-8).reverse();
    var box = h('div', { class: 'pilha' });
    pubs.forEach(function (col) {
      var c = liga.clubes[col.sigla]; if (!c) return;
      box.appendChild(h('article', { class: 'coletiva-item' }, escudoCanvas(col.sigla, 48),
        h('div', {}, h('strong', {}, COL ? COL.manchete(col, c.nome) : c.nome),
          h('p', { class: 'ajuda' }, 'Coletiva de ' + nomeTreinador(c) + ' • repórter ' + col.reporter + ' • ' + col.perguntas.length + (col.perguntas.length === 1 ? ' pergunta' : ' perguntas') + (col.temAudio ? ' • com a voz do treinador' : '')),
          h('div', { class: 'botoes' }, botao('Assistir', function () { abrirPlayer(col, false); }, 'principal'), botao('Baixar clipe', function () { abrirPlayer(col, true); })))));
    });
    return cartao('Coletivas', pubs.length ? box : h('p', { class: 'ajuda' }, 'Nenhuma coletiva publicada ainda.'),
      h('p', { class: 'ajuda' }, 'O clipe baixa no seu aparelho. Postar no perfil de notícias da liga só quando o organizador liberar.'));
  }
  function proximaColetivaDo(c) {
    var ev = G.agendaTime(liga, c.sigla, Date.now(), 21).filter(function (e) { return e.tipo === 'coletiva'; })[0];
    return ev || null;
  }
  function cartaoSuaColetiva(c) {
    var aberta = (liga.coletivas || []).filter(function (x) { return x.sigla === c.sigla && x.status === 'aberta'; }).slice(-1)[0];
    if (!aberta) {
      var ev = proximaColetivaDo(c), prox = G.proximoJogoDe(liga, c.sigla);
      return cartao('Sua coletiva',
        h('p', {}, ev ? 'Próxima coletiva: ' + dataCurta(ev.quando) + '. ' + ev.texto + '.' : prox ? 'Sem coletiva marcada na agenda.' : 'Sem jogo marcado agora.'),
        h('p', { class: 'ajuda' }, 'O repórter faz 4 perguntas: campeonato, próximo jogo, o time e um jogador. Você responde escrevendo ou com a sua voz.'),
        h('div', { class: 'botoes' }, botao('Abrir coletiva', function () {
          var r = G.abrirColetiva(liga, c.sigla);
          acao(r, function (x) { return 'Coletiva aberta. O repórter ' + x.coletiva.reporter + ' já está com o microfone.'; });
        }, 'principal', { id: 'btn-abrir-coletiva' })));
    }
    var lista = h('ol', { class: 'perguntas-coletiva' });
    aberta.perguntas.forEach(function (q, i) { lista.appendChild(blocoPergunta(c, aberta, q, i)); });
    var respondidas = aberta.perguntas.filter(function (q) { return q.resposta; }).length;
    var jaVoz = (aberta.perguntas.filter(function (q) { return q.resposta && q.resposta.voz; })[0] || {}).resposta;
    if (!vozResposta[aberta.id]) vozResposta[aberta.id] = (jaVoz && jaVoz.voz) || 'masc';
    var selVoz = selecao([['masc', 'Masculina'], ['fem', 'Feminina']], vozResposta[aberta.id], { id: 'sel-voz-resposta' });
    selVoz.addEventListener('change', function () { vozResposta[aberta.id] = selVoz.value; });
    return cartao('Sua coletiva',
      h('p', {}, 'Repórter ' + aberta.reporter + (aberta.adversario ? ' • antes do jogo contra o ' + aberta.adversario : '') + '. Respondidas: ' + respondidas + ' de ' + aberta.perguntas.length + '.'),
      h('div', { class: 'campos' }, campo('Voz que lê as suas respostas escritas', selVoz),
        botao('Ouvir essa voz', function () { falar('Boa noite a todos. O time trabalhou bem a semana inteira e vai entrar pra vencer.', { genero: selVoz.value }); })),
      h('p', { class: 'ajuda' }, 'Resposta gravada com o microfone sai com a sua voz de verdade. A voz escolhida aqui vale pras respostas que você guardar depois de escolher.'),
      lista,
      h('div', { class: 'botoes' },
        botao('Publicar coletiva', function () {
          var r = G.publicarColetiva(liga, c.sigla, aberta.id);
          acao(r, 'Coletiva publicada. Ela já está na central de notícias.');
        }, 'principal', { id: 'btn-publicar-coletiva', disabled: !respondidas }),
        respondidas ? null : h('span', { class: 'ajuda' }, 'Responda pelo menos uma pergunta pra publicar.')),
      h('p', { class: 'ajuda' }, 'Pergunta sem resposta fica de fora quando você publica.'));
  }
  function blocoPergunta(c, col, q, i) {
    var chave = col.id + '|' + i, resp = q.resposta;
    var txt = h('textarea', { rows: 3, maxlength: 600, id: 'resp-' + i, 'aria-label': 'Sua resposta à pergunta ' + (i + 1) });
    txt.value = rascunhos[chave] !== undefined ? rascunhos[chave] : (resp && resp.texto) || '';
    txt.addEventListener('input', function () { rascunhos[chave] = txt.value; });
    var audioRef = resp && resp.audio, tocador = h('div', { class: 'tocador' });
    if (audioRef) urlDoAudio(audioRef).then(function (u) { if (u) tocador.appendChild(h('audio', { controls: true, src: u, preload: 'none', 'aria-label': 'Sua resposta gravada' })); else tocador.appendChild(h('span', { class: 'ajuda' }, 'Áudio gravado em outro aparelho.')); });
    function salvarResposta(audio) {
      var r = G.responderColetiva(liga, c.sigla, col.id, i, { texto: txt.value, audio: audio !== undefined ? audio : (audioRef || ''), voz: vozResposta[col.id] || (resp && resp.voz) || 'masc' });
      if (acao(r, audio ? 'Resposta gravada.' : 'Resposta guardada.')) delete rascunhos[chave];
    }
    var gravandoAqui = gravando && gravando.chave === chave;
    var bGravar = botao(gravandoAqui ? 'Parar' : (audioRef ? 'Gravar de novo' : 'Gravar resposta'), function () {
      if (gravando) { if (gravando.rec.state === 'recording') gravando.rec.stop(); return; }
      rascunhos[chave] = txt.value;
      comecarGravacao(chave, function (blob) {
        render();
        if (!blob) return aviso('Não gravou nada. Tente de novo.', true);
        if (blob.size > 1200 * 1024) return aviso('O áudio ficou grande demais. Grave uma resposta mais curta (até 1 minuto).', true);
        aviso('Guardando o áudio…');
        (servidor ? subirAudio(col.id, i, blob) : guardarAudioLocal(blob)).then(function (ref) { salvarResposta(ref); })
          .catch(function (e) { aviso((e && e.message) || 'Não consegui guardar o áudio.', true); });
      });
    }, gravandoAqui ? 'perigo' : '', { 'aria-pressed': gravandoAqui ? 'true' : 'false' });
    return h('li', { class: 'pergunta-coletiva' + (resp ? ' respondida' : '') },
      h('p', {}, h('span', { class: 'pill' }, (COL && COL.NOMES_TEMA[q.tema]) || q.tema), ' ', h('strong', {}, q.texto)),
      h('div', { class: 'botoes' }, botao('Ouvir pergunta', function () { falar(q.texto, { genero: generoDoReporter(col.reporter) }); }), bGravar),
      campo('Escrever a resposta', txt), tocador,
      h('div', { class: 'botoes' }, botao(resp ? 'Guardar mudança' : 'Guardar resposta', function () { salvarResposta(); }, resp ? '' : 'principal'),
        resp ? h('span', { class: 'pill ok' }, 'respondida') : null));
  }
  function cartaoAgenda(c) {
    var a = G.agendaDe(c);
    var antes = selecao([[0, 'No dia do jogo'], [1, 'Na véspera'], [2, '2 dias antes'], [3, '3 dias antes']], a.antes, { id: 'sel-coletiva-antes' });
    var hora = entrada('time', a.hora, { id: 'in-coletiva-hora', min: '06:00', max: '23:00', step: 300 });
    var dias = h('fieldset', { class: 'dias-treino' }, h('legend', {}, 'Dias de treino'));
    DIAS_CURTOS.forEach(function (d, k) {
      var ck = h('input', { type: 'checkbox', id: 'ck-treino-' + k, value: k }); ck.checked = a.treinos.indexOf(k) >= 0;
      dias.appendChild(h('label', { class: 'linha', for: 'ck-treino-' + k }, ck, d));
    });
    var ul = h('ul', { class: 'agenda-lista' });
    G.agendaTime(liga, c.sigla, Date.now(), 10).forEach(function (e) {
      ul.appendChild(h('li', {}, h('span', { class: 'pill tipo-' + e.tipo }, { jogo: 'Jogo', coletiva: 'Coletiva', treino: 'Treino' }[e.tipo] || e.tipo), ' ' + dataCurta(e.quando) + ' • ' + e.texto));
    });
    return cartao('Agenda do time',
      h('p', { class: 'ajuda' }, 'A agenda se monta sozinha pelos jogos. Mude quando quiser.'),
      ul.children.length ? ul : h('p', { class: 'ajuda' }, 'Nada marcado nos próximos 10 dias.'),
      h('div', { class: 'campos' }, campo('Coletiva', antes), campo('Hora da coletiva', hora)), dias,
      h('div', { class: 'botoes' }, botao('Salvar agenda', function () {
        var ds = [].slice.call(dias.querySelectorAll('input:checked')).map(function (x) { return +x.value; });
        acao(G.editarAgenda(liga, c.sigla, { antes: +antes.value, hora: hora.value, treinos: ds }), 'Agenda salva.');
      }, 'principal')));
  }

  // ---- o clipe da coletiva: cena da entrevista, pergunta do repórter e a resposta do treinador ----
  function abrirPlayer(col, baixar) {
    var c = liga.clubes[col.sigla], dlg = $('dlg-jogador'), corpo = $('dlg-corpo');
    corpo.textContent = '';
    var cv = h('canvas', { width: 960, height: 540, class: 'cena-coletiva', role: 'img', 'aria-label': 'Coletiva do ' + c.nome });
    var legenda = h('p', { class: 'legenda-coletiva', 'aria-live': 'polite' }), parar = false, foto = null;
    corpo.appendChild(h('h2', { id: 'dlg-titulo' }, COL ? COL.manchete(col, c.nome) : 'Coletiva'));
    corpo.appendChild(cv); corpo.appendChild(legenda);
    var bFechar = botao('Fechar', function () { parar = true; try { speechSynthesis.cancel(); } catch (e) { /* ok */ } if (vozIA.tocando) try { vozIA.tocando.pause(); } catch (e) { /* ok */ } if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); });
    corpo.appendChild(h('div', { class: 'botoes' }, bFechar));
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    dlg.addEventListener('close', function () { parar = true; }, { once: true });
    var est = { quemFala: '', legenda: '', t0: performance.now() };
    var rosto = rostoTreinador(c), generoRep = generoDoReporter(col.reporter), escudoPainel = escudoCanvas(c.sigla, 128);
    var patroPainel = (window.LIGA_PATROCINIOS_CONFIG || []).slice(0, 4); if (c.uniforme && c.uniforme.patrocinio) patroPainel.unshift({ placa: c.uniforme.patrocinio });
    if (rosto.img) { foto = new Image(); foto.src = rosto.img; }
    function quadro() {
      if (parar) return;
      if (CENA) {
        try {
          CENA.desenhar(cv, { jogador: { id: 'treinador-' + c.sigla, nome: nomeTreinador(c), pos: 'Treinador', img: rosto.img, visual: rosto.visual }, time: { nome: c.nome, sigla: c.sigla, cores: c.cores, uniforme: c.uniforme },
            reporter: col.reporter, reporterGenero: generoRep, patrocinios: patroPainel, escudo: escudoPainel, quemFala: est.quemFala, legenda: est.legenda, t: (performance.now() - est.t0) / 1000,
            foto: foto && foto.complete && foto.naturalWidth ? foto : null, contraste: document.body.classList.contains('alto-contraste') });
        } catch (e) { /* a cena é enfeite */ }
      }
      requestAnimationFrame(quadro);
    }
    if (window.requestAnimationFrame) requestAnimationFrame(quadro);
    function fala(quem, texto) { est.quemFala = quem; est.legenda = texto; legenda.textContent = (quem === 'reporter' ? col.reporter : nomeTreinador(c)) + ': ' + texto; }
    function esperar(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
    function tocarAudio(url, destino) {
      return new Promise(function (ok) {
        var a = new Audio(); a.src = url; a.crossOrigin = 'anonymous';
        if (destino) { try { destino.ctx.createMediaElementSource(a).connect(destino.no); } catch (e) { /* toca sem entrar no clipe */ } }
        a.onended = ok; a.onerror = ok; setTimeout(ok, 65000);
        var p = a.play(); if (p && p.catch) p.catch(ok);
      });
    }
    // roda as perguntas em ordem; no download a pergunta vira legenda (a voz do navegador não entra no arquivo)
    function roteiro(destino) {
      var passo = Promise.resolve();
      col.perguntas.forEach(function (q) {
        passo = passo.then(function () {
          if (parar) return;
          fala('reporter', q.texto);
          var uq = destino && vozIA.confirmada ? urlVozIA(q.texto, generoRep) : '';
          return destino ? (uq ? tocarAudio(uq, destino) : esperar(Math.min(9000, 1800 + q.texto.length * 55))) : falar(q.texto, { genero: generoRep });
        }).then(function () {
          if (parar) return;
          var r = q.resposta || {};
          fala('jogador', r.texto || 'Resposta em áudio');
          return urlDoAudio(r.audio).then(function (u) {
            if (u) return tocarAudio(u, destino);
            var ur = destino && r.texto && vozIA.confirmada ? urlVozIA(r.texto, r.voz || 'masc') : '';
            return destino ? (ur ? tocarAudio(ur, destino) : esperar(Math.min(12000, 2000 + (r.texto || '').length * 60))) : falar(r.texto || '', { genero: r.voz || 'masc' });
          });
        }).then(function () { est.quemFala = ''; return esperar(500); });
      });
      return passo.then(function () { fala('', 'Fim da coletiva.'); est.quemFala = ''; });
    }
    if (!baixar) { roteiro(null); return; }
    if (!cv.captureStream || !window.MediaRecorder) { legenda.textContent = 'Este navegador não grava o clipe. Use o Chrome ou o Edge no computador.'; return; }
    var AC = window.AudioContext || window.webkitAudioContext, destino = null, stream = cv.captureStream(30);
    if (AC) { try { var ctx = new AC(), no = ctx.createMediaStreamDestination(); destino = { ctx: ctx, no: no }; no.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); }); } catch (e) { destino = null; } }
    var ops = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'], mime = '';
    for (var i = 0; i < ops.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(ops[i])) { mime = ops[i]; break; }
    var partes = [], rec;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 4000000 } : undefined); } catch (e) { legenda.textContent = 'Não consegui gravar o clipe neste navegador.'; return; }
    rec.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
    rec.onstop = function () {
      if (destino) try { destino.ctx.close(); } catch (e) { /* ok */ }
      if (parar && !partes.length) return;
      var blob = new Blob(partes, { type: 'video/webm' }), url = URL.createObjectURL(blob);
      var a = h('a', { class: 'botao principal', href: url, download: 'coletiva-' + c.sigla.toLowerCase() + '-rodada-' + col.rodada + '.webm' }, 'Salvar o clipe');
      corpo.insertBefore(h('div', { class: 'botoes' }, a), bFechar.parentNode);
      legenda.textContent = 'Clipe pronto. Aperte Salvar o clipe.'; a.focus(); a.click();
    };
    legenda.textContent = 'Gravando o clipe. Deixe esta janela aberta até o fim.';
    rec.start(500);
    // confere uma vez se a voz de IA do servidor está ligada: ligada, ela entra no arquivo; senão o clipe sai com legenda
    var sonda = urlVozIA('Coletiva.', 'fem') && !vozIA.confirmada ? fetch(urlVozIA('Coletiva.', 'fem')).then(function (r) { if (r.ok) vozIA.confirmada = true; else vozIA.desligada = true; }, function () { vozIA.desligada = true; }) : Promise.resolve();
    sonda.then(function () { return roteiro(destino); }).then(function () { return esperar(800); }).then(function () { if (rec.state === 'recording') rec.stop(); });
  }

  var TELAS = { inicio: telaInicio, elenco: telaElenco, treino: telaTreino, mercado: telaMercado, jogos: telaJogos, jogadores: telaJogadores, estadio: telaEstadio,
                clube: telaClube, jogador: telaJogador, treinador: telaTreinador, ajuda: telaAjuda, gestao: telaGestao, noticias: telaNoticias };

  // ---------- ligar a página ----------
  function iniciar() {
    carregar();
    var hash = (location.hash || '').slice(1); if (TELAS[hash]) abaAtual = hash;
    try { var pa = JSON.parse(localStorage.getItem('ligaHubLab.pref') || '{}'); if (pa.contraste) document.body.classList.add('alto-contraste'); if (pa.textoGrande) document.body.classList.add('texto-grande'); } catch (e) { /* ok */ }
    if (pref.contraste) document.body.classList.add('alto-contraste');
    if (pref.textoGrande) document.body.classList.add('texto-grande');
    $('btn-contraste').setAttribute('aria-pressed', document.body.classList.contains('alto-contraste') ? 'true' : 'false');
    $('btn-texto').setAttribute('aria-pressed', document.body.classList.contains('texto-grande') ? 'true' : 'false');
    $('sel-clube').addEventListener('change', function () { pref.sigla = this.value; salvarPref(); lugarEscolhido = -1; render(); aviso('Agora gerindo o ' + clube().nome + '.'); });
    $('in-pessoa').addEventListener('change', function () { definirPessoa(this.value); });
    $('btn-contraste').addEventListener('click', function () { var on = document.body.classList.toggle('alto-contraste'); pref.contraste = on; salvarPref(); this.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('btn-texto').addEventListener('click', function () { var on = document.body.classList.toggle('texto-grande'); pref.textoGrande = on; salvarPref(); this.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('btn-perfil').addEventListener('click', trocarPerfil);
    $('btn-conta').addEventListener('click', telaContas);
    $('btn-ajuda').addEventListener('click', function () { $('menu').open = false; irPara('ajuda'); });
    document.addEventListener('click', function (e) { var mn = $('menu'); if (mn.open && !mn.contains(e.target)) mn.open = false; });
    $('abas').addEventListener('keydown', function (e) {
      var i = ABAS.map(function (a) { return a[0]; }).indexOf(abaAtual), n = ABAS.length;
      if (e.key === 'ArrowRight') i = (i + 1) % n; else if (e.key === 'ArrowLeft') i = (i - 1 + n) % n; else if (e.key === 'Home') i = 0; else if (e.key === 'End') i = n - 1; else return;
      e.preventDefault(); irPara(ABAS[i][0], false); $('aba-' + ABAS[i][0]).focus();
    });
    window.addEventListener('hashchange', function () { var x = location.hash.slice(1); if (TELAS[x] && x !== abaAtual) irPara(x); });
    window.addEventListener('storage', function (e) { if (e.key === CHAVE && !servidor) { carregar(); render(); aviso('A liga foi atualizada (jogo terminou em outra aba).'); } });
    // botão do menu: ir pra liga de treino ou voltar pra oficial
    var bm = $('btn-modo');
    if (bm) { bm.textContent = pref.treino ? 'Voltar pra liga oficial' : 'Abrir minha liga de treino'; bm.addEventListener('click', pref.treino ? irOficial : irTreino); }
    // a principal é a liga oficial; a de treino só abre se a pessoa escolheu
    if (pref.treino) render();
    else if (/^https?:$/.test(location.protocol) && window.fetch) {
      fetch(urlOficial('liga/info'), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (info) {
        temAoVivo = !!info && !BASE_OFICIAL;
        if (!info || info.modo !== 'servidor') { oficialFora = true; render(); return; }
        var cod = ''; try { cod = localStorage.getItem(CHAVE_CODIGO) || ''; } catch (e) { /* ok */ }
        $('in-pessoa').disabled = true; precisaCodigo = true;
        if (!cod) return tentarLoginSite().then(function (ok) { if (ok) baixarDoServidor(); else telaCodigo(''); });
        baixarDoServidor();
      }).catch(function () { oficialFora = true; render(); });
    } else { oficialFora = true; render(); }
    if (ESC && ESC.preparar) ESC.preparar(function () { montarTopo(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
