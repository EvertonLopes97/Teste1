# Prompts pra outra IA de imagem (Liga HubLab RP)

Use numa IA de imagem que você já tem. Gere em PNG com fundo transparente quando der, e coloque os arquivos em `dados/arte/` com o nome indicado. Não use marca, escudo ou jogador real de clube profissional.

## Escudo (um por time)
> Escudo de clube de futebol fictício, estilo moderno e limpo, vetorial flat, contorno grosso, cores {COR1} e {COR2}, símbolo de {SÍMBOLO, ex.: trem, pinhão, onda}, faixa com o nome "{NOME DO TIME}", sem texto além do nome, fundo transparente, 1024x1024, centralizado.

Arquivo: `dados/arte/escudo-{SIGLA}.png`

## Uniforme (camisa de frente e de costas)
> Camisa de futebol fictícia vista de frente e de costas lado a lado, estilo mockup flat, cores {COR1} com detalhes em {COR2}, padrão {listras verticais / faixa diagonal / degradê / gola V}, escudo pequeno no peito esquerdo, costas com número 10 e espaço pro nome, sem marca de fornecedor, fundo transparente, 1600x900.

Arquivo: `dados/arte/uniforme-{SIGLA}.png`

## Estádio (vista de cima)
> Estádio de futebol visto de cima, estilo ilustração de game, arquibancada {oval / retangular}, cadeiras nas cores {COR1} e {COR2}, escrito "{TEXTO}" nas cadeiras de um lado, grama com corte {listras / xadrez / círculos}, um setor sem arquibancada atrás de um gol, sem logotipos reais, 2048x2048.

Arquivo: `dados/arte/estadio-{SIGLA}.png`

## Jogador estilo avatar
> Avatar de jogador de futebol fictício, corpo inteiro, estilo {anime / cartoon 3D tipo Pixar / realista de game}, de frente, pose neutra, pele {TOM}, cabelo {ESTILO e COR}, barba {TIPO}, uniforme {COR1} e {COR2} com número {N}, chuteira {COR}, fundo transparente, 1024x1536.

Arquivo: `dados/arte/jogador-{NOME}.png`



# Tudo que dá pra personalizar (lista de 07/12)

Regra geral: PNG, fundo transparente (menos os fundos), sem marca, escudo ou jogador real. Ponha cada arquivo em `imagens/liga/` com o nome indicado e me avise: eu ligo cada um no lugar certo, e onde não tiver arquivo continua o desenho de hoje.
Estilo base pra repetir em todos (pra ficar tudo da mesma família): "estilo esportivo moderno, flat com leve relevo, contorno grosso, cores verde-limão #C6F432, amarelo #FFCF00 e preto, sem texto além do indicado".

## 1. Marca da liga
- `logo-liga.png` (1024x1024): logo da Liga HubLab RP, bola + coroa ou escudo, com o texto "LIGA HUBLAB RP".
- `logo-liga-horizontal.png` (1600x400): a mesma logo deitada, pra topo de página e artes.
- `icone-app.png` (512x512): só o símbolo, sem texto, pra aba do navegador e atalho no celular.
- `fundo-painel.jpg` (1920x1080): fundo escuro de estádio desfocado à noite, sem pessoas.
- `carregando.jpg` (1920x1080): tela de carregamento do jogo 3D, estádio iluminado visto da arquibancada.

## 2. Ícones das abas e botões do painel (256x256 cada)
`aba-inicio`, `aba-escalacao`, `aba-treino`, `aba-mercado`, `aba-jogos`, `aba-estadio`, `aba-clube`, `aba-meu-jogador`, `aba-dono-caixa`, `aba-gestao`, `aba-noticias`, `aba-jogadores`, `aba-ajuda`, `botao-tabela`, `botao-artilharia`, `botao-campeonatos`, `botao-ao-vivo`, `botao-palpite`.
> Ícone de app de futebol para "{NOME DA ABA}", estilo esportivo moderno, flat com leve relevo, cores #C6F432, #FFCF00 e preto, sem texto, fundo transparente, 256x256, centralizado.

## 3. Emblemas de prêmio (512x512)
`emblema-artilheiro` (chuteira de ouro), `emblema-assistencias` (garçom), `emblema-craque-jogo`, `emblema-craque-rodada`, `emblema-selecao-rodada`, `emblema-luva-ouro` (goleiro menos vazado), `emblema-fair-play`, `emblema-revelacao`, `emblema-da-torcida` (estrela dourada), `emblema-dono-time`, `emblema-capitao` (braçadeira), `emblema-hat-trick`, `emblema-gol-bonito`.
> Emblema/medalha de prêmio de liga de futebol para "{PRÊMIO}", formato de escudo ou medalha, metal dourado com detalhe verde-limão #C6F432, estilo game, fundo transparente, 512x512.

## 4. Troféus (1024x1024)
`trofeu-liga` (pontos corridos), `trofeu-copa` (mata-mata), `trofeu-tiro-curto`, `trofeu-torneio`, `trofeu-serie-a`, `trofeu-serie-b`, `trofeu-acesso`, `trofeu-regional`.
> Troféu de futebol fictício "{NOME DA COMPETIÇÃO}", 3D realista, dourado com base preta e faixa verde-limão, iluminação de estúdio, fundo transparente, 1024x1024.

## 5. Molduras da plaquinha de nome e foto no jogo 3D (512x128, centro vazio)
`imagens/molduras/lenda.png` já está esperando. Dá pra fazer mais: `ouro`, `prata`, `neon`, `fogo`, `diamante`, `campeao`, `aniversario`, `natal`. Ficam prontas pra vender depois (hoje só quem organiza a liga dá).
> Moldura retangular arredondada para plaquinha de nome de jogador, borda {ESTILO: fogo / neon / diamante / ouro}, miolo 100% transparente, 512x128, PNG.

## 6. Transmissão 3D
`tv-placar.png` (1024x128, barra do placar), `tv-gol.png` (1024x512, selo GOL), `tv-cartao-amarelo.png` e `tv-cartao-vermelho.png` (256x256), `tv-substituicao.png` (256x256), `tv-intervalo.jpg` e `tv-fim-de-jogo.jpg` (1920x1080), `tv-replay.png` (512x256, vinheta de replay), `tv-var.png` (256x256).

## 7. Estádio
`led-patrocinio-{SIGLA}.png` (1024x128, placa de LED do patrocinador do time), `telao-vinheta.jpg` (1280x720), `bandeira-{SIGLA}.png` (1024x640, já dá pra subir no Clube).

## 8. Fundos das artes de postar (1080x1350, sem texto)
`fundo-dia-de-jogo`, `fundo-resultado`, `fundo-gol`, `fundo-convocacao`, `fundo-contratacao`, `fundo-mercado`, `fundo-artilharia`, `fundo-tabela`, `fundo-craque-rodada`, `fundo-selecao-rodada`.
> Fundo para arte de Instagram de liga de futebol, tema "{TEMA}", estádio à noite com luz de refletor, faixas diagonais verde-limão #C6F432 e amarelo #FFCF00, espaço vazio no meio pra foto do jogador, sem texto, 1080x1350.

## 9. Cartas e mercado (750x1050)
`carta-comum`, `carta-rara`, `carta-epica`, `carta-lendaria`, `carta-da-torcida`: moldura da carta do jogador, miolo transparente pra foto, espaço embaixo pro nome e overall.
> Moldura de carta colecionável de jogador de futebol, raridade {RARIDADE}, cores {bronze / prata / roxo / dourado}, miolo transparente, 750x1050.

## 10. Uniforme no boneco 3D
`uniforme-{SIGLA}-frente.png` e `uniforme-{SIGLA}-costas.png` (1024x1024): a camisa chapada, vista reta, sem fundo. É a que vai "vestida" no boneco 3D e aparece em todas as telas.
