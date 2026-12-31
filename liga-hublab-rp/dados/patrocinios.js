/*
 * Liga HubLab RP: patrocinadores e chamadas da transmissão.
 * Pra trocar, é só editar esta lista (um bloco por patrocinador). Patrocinador de verdade entra do mesmo jeito.
 *   nome:     como o narrador fala o nome (e como aparece na lista de lances)
 *   faixa:    o texto que roda na faixa do canto da tela durante o jogo
 *   placa:    o texto das placas de LED em volta do campo (curto, até 22 letras)
 *   icone:    (opcional) 'kick' ou 'instagram': o símbolo da rede ao lado do texto da placa (icones-marcas.js)
 *   chamada:  a frase da chamada de patrocínio que sai a cada 15 minutos de jogo
 * A voz gravada procura a fala "patro:<nome>" em ferramentas/narracao/falas.json (rode GERAR-NARRACAO.bat depois de mudar).
 * TESTE (05/12): Detto.Galo e Detto TV (kick.com/dettotv, confirmado por ele).
 */
window.LIGA_PATROCINIOS_CONFIG = [
  { nome: 'Detto.Galo',
    faixa: 'Oferecimento: Detto.Galo · siga @detto.galo no Instagram',
    placa: '@DETTO.GALO', icone: 'instagram',
    chamada: 'Este jogo é um oferecimento de Detto.Galo. Siga @detto.galo no Instagram!' },
  { nome: 'Detto TV',
    faixa: 'Transmissão Detto TV · kick.com/dettotv',
    placa: 'DETTOTV', icone: 'kick',
    chamada: 'Transmissão Detto TV, ao vivo no Kick: kick.com/dettotv.' },
  { nome: 'HubLab Agency',
    faixa: 'Liga HubLab RP · HubLab Agency',
    placa: 'HUBLAB.AGENCY',
    chamada: 'Esta transmissão tem o oferecimento da HubLab Agency.' },
  { nome: 'Seu anúncio aqui',
    faixa: 'Seu anúncio aqui · fale com a HubLab Agency',
    placa: 'SEU ANÚNCIO AQUI',
    chamada: 'Seu anúncio aqui! Anuncie na Liga HubLab RP.' }
];
window.LIGA_PATROCINIOS = window.LIGA_PATROCINIOS_CONFIG.map(function (p) { return p.nome; });
