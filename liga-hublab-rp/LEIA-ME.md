# Liga HubLab RP: esboço V2 do jogo

Esboço do jogo simulado da Liga HubLab RP: partidas em 3D ou em bolinhas, narração em português, jogador criado pela torcida entrando em campo com a própria foto, treinador mexendo no time durante o jogo, clipe vertical e card prontos pras redes, e um servidor que roda jogo ao vivo 24 horas.

Tudo aqui é arquivo. Nada foi publicado, nada subiu pro site nem pro seu servidor, e nenhuma conta foi criada.

## O que mudou na V2

- **3D novo**: jogador de corpo inteiro com a camisa do time (nome e número nas costas), manga, chuteira, meião e cabelo do jeito que foi montado, rosto com a foto da pessoa (ou o rosto desenhado). Estádio do time da casa com arquibancada, cobertura, torcida, refletores, telão, bandeiras e brilho. Dá pra escolher jogo à noite ou de dia, e efeitos leves pra computador mais fraco.
- **A bola sai de verdade**: no lateral, escanteio e tiro de meta a bola rola pra fora, quem cobra vai buscar, traz na mão (ou no pé) e recomeça.
- **Duração**: padrão de 2 tempos de 10 minutos com 5 minutos de intervalo (uns 25 min por jogo). Dá pra escolher 2x5, 2x10, 2x15, 2x20 ou 2x45, e intervalo de 0 a 6 minutos. No servidor, 6 minutos entre um jogo e outro pra sua live.
- **Transmissão estilo TV**: placar no alto com escudos (desenho próprio, não é o da Globo), faixa de patrocínio girando, placas de LED com os patrocinadores **da liga** e os escudos dos dois times, tela cheia ou janela menor (botão ou tecla F).
- **Notas estilo Sofascore** (desenho próprio): nota de cada jogador ao vivo, quem entrou e saiu, posse, finalizações, passes, desarmes.
- **Narração com falas prontas**, tipo as do eFootball e EA FC mas escritas do zero: gol que abre, empata, vira, goleada, defesa, trave, passe, e chamada de patrocinador a cada 15 minutos. As falas encaixam time, jogador, placar, minuto, estádio e patrocinador.
- **Força justa**: time com elenco melhor ganha mais, mas cada jogo é um jogo. Veja "Força e zebra" abaixo.
- **Gestão estilo Top Eleven** (`liga.js`, só o motor por enquanto): caixa, ingresso, prêmio, salário, compra e venda, estádio com setores e personalização, amistoso aceito pelos dois clubes, cansaço, lesão, vitamina, time de fantasia com cartas compradas com fichas virtuais.
- **Times por estado**, com nome provisório que você troca à vontade: TRB (MG), GAR (SP), MAR (RJ), DEN (BA), FRE (PE), CHI (RS), PIN (PR), PEQ (GO).

### Segunda parte da V2

- **Substituição de verdade**: o treinador pede, o árbitro para o jogo na próxima bola parada (ou para com a bola no pé, se demorar), aparece a placa com quem sai e quem entra, o jogador vai até a linha lateral, o outro entra correndo pra posição, e o jogo volta. No 3D quem entra chega com o corpo dele (cabelo, número, chuteira).
- **Formação do seu jeito**: no painel do treinador, escolha 4-4-2, 4-3-3 ou 3-5-2, ou arraste cada jogador no campinho (ou clique e use as setas). Aperte Aplicar no jogo.
- **Overall (OVR)**: aparece no cartão do jogador, no campinho da formação e na lista de troca. É o mesmo número no jogo e na gestão da liga.
- **Entrevista**: no intervalo e no fim, o repórter chama quem fez o gol (empate, virada, abriu o placar), o goleiro que pegou tudo ou o melhor em campo. Quem é o jogador escolhe uma das 3 respostas ou escreve a dele. Em 30 segundos sem resposta vai a automática. No intervalo sem pausa, o jogo espera a entrevista.
- **Primeira liga gerada, depois gente de verdade**: todos os times e jogadores começam gerados. Depois, um amigo cria o time dele e entra no lugar de um gerado (`substituirTime`, precisa do @ do time). Jogador de verdade entra no lugar de um gerado da mesma posição (`substituirJogador`).
- **Seguidores viram jogadores, só com autorização**: você posta um chamado, quem comentar ou mandar o nome autorizando entra na fila (`inscreverSeguidor`, exige o ok da pessoa e o @) e o `usarInscritos` espalha a fila pelos times. Ninguém entra sem ter topado, e nada é puxado da sua lista de seguidores.
- **Calendário**: estreia terça 22/12, rodadas às terças e quintas às 20h (horário de Brasília), 4 jogos em sequência (20h00, 20h31, 21h02, 21h33), ida e volta, sem jogo em 24/12, 31/12 e no Carnaval (09/02). Última rodada terça 16/02. Você muda em `CONFIG_PADRAO` (`inicio`, `dias`, `hora`, `pularDatas`) no `liga.js`.

### Sua voz na narração (plano, ainda não ligado)

O Voice Studio do seu PC é o VoiceStudio que já faz a voz dos canais (fica em `http://127.0.0.1:3900`, com o seu perfil de voz). Como o jogo é igual pra todo mundo com a mesma semente, dá pra gerar a narração antes: a página exporta as falas da partida, uma ferramenta passa cada fala no VoiceStudio e salva os áudios, e o jogo toca esses áudios no lugar da voz do navegador. Nada disso mexe no Video Studio nem no painel dos canais. Fica pra próxima atualização.

### O que ainda é marcador (não está pronto)

- Painel de gestão na tela (comprar, vender, melhorar estádio): o motor existe em `liga.js`, a tela ainda não.
- Calendário de rodadas, intervalo e partida de amistoso no servidor ao vivo.
- Patrocinadores: os nomes são de mentira ("Seu anúncio aqui", "Patrocinador oficial"). Troque em `window.LIGA_PATROCINIOS` quando fechar.
- Narração com a sua voz do VoiceStudio: plano acima, falta ligar o áudio.
- Entrevista ao vivo no servidor, cada jogador respondendo com o próprio código: hoje responde quem está assistindo no navegador.
- Tela de inscrição de seguidor e de troca de time: o motor existe em `liga.js`, a tela ainda não.
- Rosto 3D moldado a partir da foto: hoje a foto vai no rosto do boneco, o formato da cabeça ainda é o padrão.
- Instagram dos times, jogadores e notícias da liga: só plano. Criar conta e postar é com você.

## O que tem na pasta

| Arquivo | Pra que serve |
|---|---|
| `index.html` | A página do jogo. Abre direto no navegador. |
| `app.js` | Junta tudo: placar de TV, bolinhas, narração, acessibilidade, treinador, exportação, ao vivo. |
| `visao3d.js` | O 3D novo: jogadores, estádio, torcida, refletores, placas de LED, telão. |
| `narrador.js` | As falas prontas da narração (dá pra listar todas pra gravar com voz própria). |
| `painel-jogo.js` | Notas dos jogadores e estatísticas ao vivo. |
| `liga.js` | Gestão da liga: dinheiro, estádio, mercado, amistoso, lesão, fantasia, calendário, troca de gerado por gente de verdade. |
| `entrevista.js` | Perguntas do repórter e respostas prontas do intervalo e do fim. |
| `dados/visual.js` | Rosto, cabelo, uniforme e escudo desenhados. |
| `sim.js` | O motor da partida. O mesmo arquivo roda no navegador e no servidor. |
| `dados/times.js` | Os 8 times provisórios (um por estado), com 20 jogadores cada. |
| `servidor/servidor.js` | Servidor dos jogos ao vivo, pro seu servidor 24h. |
| `servidor/*.exemplo.json` | Modelos dos códigos dos treinadores e da lista de jogadores da torcida. |
| `teste/teste-sim.js` | 7 testes do motor. |
| `teste/teste-liga.js` | 5 testes da liga, do overall e da entrevista. |
| `teste/teste-forca.js` | Roda vários jogos e mostra quanto o favorito ganha e quanto dá zebra. |

## Jeito 1: abrir no computador (mais fácil)

1. Rode o `ATUALIZAR.ps1` de sempre. A pasta chega em `C:\Users\guebe\Teste1\liga-hublab-rp`.
2. Clique duas vezes no `index.html` dessa pasta.
3. Aperte **Começar** (ou a barra de espaço).

O 3D vem da internet (biblioteca three.js). Sem internet a página mostra as bolinhas, que funcionam do mesmo jeito.

## Jeito 2: rodar o servidor ao vivo (no seu servidor do bot)

Precisa do Node 18 ou mais novo. Não tem nada pra instalar.

```
cd liga-hublab-rp
TOKEN_TREINADOR=um-codigo-grande-e-dificil node servidor/servidor.js
```

Depois abra `http://localhost:8787/?aovivo=/` no navegador. O servidor roda um jogo atrás do outro, todos contra todos, ida e volta, e quem abrir a página assiste ao mesmo jogo, na mesma hora.

Pra gerar um código difícil:

```
node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"
```

Configurações (todas opcionais):

| Variável | Padrão | O que muda |
|---|---|---|
| `PORT` | 8787 | Porta. |
| `HOST` | 127.0.0.1 | Só o próprio servidor enxerga. Use `0.0.0.0` pra abrir pra internet, de preferência atrás de um proxy com https (Nginx ou Caddy). |
| `DURACAO_SEG` | 1200 | Duração de cada partida em segundos reais (mínimo 60). 1200 = 2 tempos de 10 min. |
| `INTERVALO_SEG` | 360 | Pausa entre uma partida e outra (6 min pra sua live). |
| `JOGADORES` | 11 | 11, 7 ou 5 por time. |
| `TOKEN_TREINADOR` | vazio | Código mestre, comanda qualquer time. |
| `TOKEN_ADMIN` | vazio | Código pra cadastrar jogador da torcida pelo `POST /jogador`. |
| `PASTA_DADOS` | `servidor/dados-servidor` | Onde ficam estado, histórico e jogadores. |

Códigos por time: copie `servidor/treinadores.exemplo.json` pra `servidor/dados-servidor/treinadores.json` e troque os códigos. Cada treinador só mexe no próprio time.

O que o servidor oferece:

| Endereço | O que faz |
|---|---|
| `GET /` | A página do jogo. A pasta `servidor/` nunca é servida, então os códigos ficam protegidos. |
| `GET /ao-vivo` | O jogo ao vivo (Server-Sent Events): `init`, `quadro`, `evento`, `escalacao`, `intervalo-entre-jogos`. |
| `GET /estado` | Placar, relógio, quantos estão assistindo, próximo jogo. Bom pro bot postar. |
| `POST /comando` | Treinador muda a postura ou faz troca. Precisa de `Authorization: Bearer <código>`. |
| `POST /jogador` | Cadastra jogador da torcida. Precisa do `TOKEN_ADMIN`. Entra na próxima partida do time. |
| `GET /historico/` | Lista as últimas 50 partidas gravadas. |

Exemplos de comando:

```
curl -X POST http://localhost:8787/comando -H "Authorization: Bearer SEU_CODIGO" -d '{"time":0,"mentalidade":"ofensivo"}'
curl -X POST http://localhost:8787/comando -H "Authorization: Bearer SEU_CODIGO" -d '{"time":1,"substituir":{"sai":4,"entra":0}}'
curl -X POST http://localhost:8787/jogador -H "Authorization: Bearer SEU_ADMIN" -d '{"nome":"Zé da Laje","pos":"MEI","time":"GAR","numero":10,"img":"https://.../foto.png","alt":"Rapaz de cabelo black power"}'
```

`time` 0 é o mandante e 1 é o visitante. As posturas são `defensivo`, `equilibrado` e `ofensivo`. São até 5 trocas por jogo.

Pra deixar ligado depois de reiniciar a máquina, dá pra usar o mesmo esquema do bot (pm2, systemd ou o agendador do Windows). Isso fica pra quando você der o ok.

## Jogador criado fora do site (IA de fora)

A pessoa cria o jogador em qualquer IA, sobe a imagem em algum lugar com link **https** e manda um link assim:

```
index.html?jogador=Nome;POSIÇÃO;link-da-imagem;SIGLA-DO-TIME;número;descrição da imagem
```

Exemplo:

```
index.html?jogador=Zé da Laje;MEI;https://exemplo.com/ze.png;GAR;10;Rapaz de cabelo black power, camisa verde
```

- Posições: `GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `ATA` (também aceita goleiro, zagueiro, atacante…).
- Times (nomes provisórios): `TRB` Trem Bão FC (MG), `GAR` Garoa FC (SP), `MAR` Maré Alta EC (RJ), `DEN` Dendê FC (BA), `FRE` Frevo AC (PE), `CHI` Chimarrão FC (RS), `PIN` Pinhão EC (PR), `PEQ` Pequi FC (GO).
- Pode repetir `jogador=` várias vezes no mesmo link, ou usar `?jogadores=https://.../lista.json` com uma lista igual ao `jogadores-extra.exemplo.json`.
- O jogador da torcida entra sempre no time titular, ganha a narração de estreia e fica com o número que pediu (o do elenco troca de camisa).
- A descrição vira o texto alternativo, que é o que o leitor de tela lê pra quem não enxerga a foto.
- Sem imagem, aparece um rosto com as iniciais.
- No site, a parte **Colocar meu jogador** faz o mesmo com formulário, e também aceita foto do próprio computador. A foto do computador fica só no navegador da pessoa.

## Acessibilidade (principalmente pra quem não enxerga)

- **Narração por voz** em português, com velocidade ajustável.
- Os lances também saem em texto pro leitor de tela (NVDA, JAWS, VoiceOver, TalkBack). Gol, defesa difícil e fim de jogo têm prioridade.
- Dá pra escolher quanto quer ouvir: todos os lances, só os importantes, só gols, ou nada.
- **Bola sonora**: um som que segue a bola. Esquerda e direita no fone mostram onde ela está. Agudo é o mandante com a bola, grave é o visitante. Fica mais rápido perto do gol.
- Apito, chute e grito de gol com som próprio.
- Botão **Situação agora** (tecla P): minuto, placar, quem tem a bola e em que parte do campo.
- Lista de lances navegável por teclado (tecla L).
- Mandante em círculos e visitante em quadrados, pra não depender só de cor.
- Alto contraste, texto grande e menos movimento (respeita a configuração do aparelho).
- Os atalhos de uma tecla podem ser desligados, pra não brigar com o leitor de tela.

Atalhos: Espaço começa ou pausa. P fala a situação. L vai pros lances. N liga a voz. B liga a bola sonora. V troca 3D e bolinhas. K troca a câmera. C liga o alto contraste. + e − mudam a velocidade. R mostra o replay do último gol. 1, 2 e 3 mudam a postura do time. ? abre a ajuda.

Ainda falta testar com leitor de tela de verdade e com gente que usa no dia a dia. Isso é o mais importante antes de lançar.

## Material pras redes

Na parte **Exportar**:

- **Gravar clipe vertical** (1080x1920, pra Reels, TikTok e Shorts): placar em cima, lance no meio e legenda embaixo, já queimada no vídeo. Escolha 15, 30 ou 60 segundos.
- **Gravar replay do último gol**.
- **Baixar card do resultado** (1080x1350, PNG) com placar, gols e o jogador da torcida.
- Junto vem uma **legenda sugerida**, que já avisa que o jogo é simulado por IA, e um **texto alternativo** pra colar no campo de acessibilidade da rede.

A gravação funciona no Chrome, Edge e Firefox de computador. A voz da narração não entra no vídeo, só a legenda. Alguns navegadores salvam em `.webm`. Se a rede não aceitar, converta pra `.mp4`, por exemplo com o comando `ffmpeg -i clipe.webm clipe.mp4`.

Nada é postado automático. Postar pelo seu bot é um passo pra depois, só com o seu ok.

## Rever um jogo lance por lance

Toda partida do servidor fica gravada em `servidor/dados-servidor/historico/`. Abra:

```
http://localhost:8787/?partida=historico/NOME-DO-ARQUIVO.json
```

O motor é determinístico: mesma semente, mesmos times e mesmos comandos dão exatamente o mesmo jogo. Também dá pra repetir um jogo local com `?semente=`.

Outros parâmetros do link: `casa=` e `fora=` (siglas), `n=` (11, 7 ou 5), `duracao=` (segundos), `visao=3d` ou `bolinhas`, `camera=tv`, `cima` ou `bola`, `contraste=1`, `narracao=1`, `autoplay=1`, `aovivo=` (endereço do servidor).

## Testes

```
node teste/teste-sim.js
node teste/teste-liga.js
node teste/teste-forca.js
```

Os 7 testes passam: jogo igual com a mesma semente, comando do treinador repetível, jogador da torcida entrando, 100 jogos com placar de futebol, fut7 e futsal. O teste de força confere que o favorito ganha mais e que zebra acontece.

Também testei, num navegador sem tela, uma partida inteira, a troca e a postura do treinador, o card, o replay, o formulário de jogador, o 3D montando os 22 jogadores com foto, o servidor rodando um jogo até o fim e começando o próximo, e a página assistindo ao vivo e mandando troca pro servidor.

Na V2 testei, num navegador sem tela, uma partida inteira no 3D novo: placar de TV, intervalo com contagem e botão de pular, faixa de patrocínio, notas, narração com patrocinador, troca de céu e de efeitos, tela cheia e jogo novo.

**Ainda não vi o 3D numa tela de verdade.** Isso é a primeira coisa pra conferir no seu PC. Se ficar pesado, escolha "Efeitos leves".

## Força e zebra

Cada jogador tem atributos (velocidade, passe, chute, drible, defesa, goleiro). Time com atributos melhores leva vantagem de verdade. Mas todo time tem o seu dia: cada partida sorteia uma "forma do dia" pra cada lado, e a sorte do lance faz o resto. Rodando 160 jogos por confronto (2 tempos de 10 min):

| Confronto | Mandante vence | Empate | Visitante vence |
|---|---|---|---|
| Times iguais | 45% | 23% | 33% |
| Mandante um pouco melhor | 58% | 23% | 19% |
| Mandante bem melhor | 72% | 15% | 13% |

No futebol de verdade das ligas grandes fica perto de 45% / 26% / 29% entre times parelhos, e o favoritão perde por volta de 1 em cada 10 jogos. Pra conferir de novo: `node teste/teste-forca.js 160`. Os dois números que regulam isso ficam no começo do `sim.js` (`PESO_FORCA` e `FORMA_DIA`).

## Custo

Zero. Node e three.js são gratuitos e de código aberto, e o servidor roda na máquina que você já tem. Gasto só aparece se um dia for pra uma hospedagem paga ou se usar IA paga pra gerar imagem.

## Próximos passos

1. Você abrir no PC e me falar o que achou do 3D e da narração.
2. Testar com leitor de tela e com pessoas com deficiência visual.
3. Painel de gestão na tela, usando o `liga.js`.
4. Deixar o servidor ligado no seu servidor do bot, com https.
5. O bot ler o `/estado` e montar post. Só posta com o seu ok.
6. Mais pra frente: a própria pessoa controlar o jogador dela, estilo Pro Clubs.

## Narração com a sua voz (VoiceStudio) e patrocínio de teste (05/12)

**Gravar as falas (uma vez, e de novo quando mudar a lista):**
1. Rode o ATUALIZAR.ps1 como sempre.
2. Abra o VoiceStudio no PC, com o seu perfil de voz (detto ou everton).
3. Dois cliques em `C:\Users\guebe\Teste1\liga-hublab-rp\GERAR-NARRACAO.bat`. Ele grava 104 falas em `liga-hublab-rp\audio\narracao\`.
   Se o perfil tiver outro nome: `GERAR-NARRACAO.bat --voz "NOME DO PERFIL"`.
4. Abra `index.html`: a narração por voz já vem ligada e os lances principais saem com a sua voz.

- O que tem voz gravada: início, grito de gol, "gol do <time>" pros 8 times, empate, virada, goleada, gol no fim, gol contra,
  defesa, espalmada, trave, chute pra fora, bloqueio, desarme, falta, pênalti, escanteio por time, substituição, intervalo,
  fim de jogo com vitória de cada time ou empate, e as chamadas de patrocínio (Detto.Galo, Detto TV, HubLab Agency, Seu anúncio aqui).
- Nome de jogador e passe ainda não têm voz gravada (seriam centenas de falas); esses seguem na voz do aparelho se ela estiver ligada.
- O gravador só conversa com o VoiceStudio pela API local dele (127.0.0.1:3900). Não mexe em config nem perfil do Studio,
  não instala nada, não usa internet. Fala já gravada com o mesmo texto e a mesma voz não é gravada de novo.
- As falas ficam em `ferramentas/narracao/falas.json`. Os áudios ficam só no seu PC (fora do Git).

**Patrocinadores:** a lista fica em `dados/patrocinios.js` (nome, texto da faixa, texto da placa de LED e chamada do narrador).
Teste atual: "Oferecimento: Detto.Galo · siga @detto.galo no Instagram" e "Transmissão Detto TV · kick.com/dettotv",
rodando na faixa do canto, nas placas de LED e na chamada a cada 15 minutos. Patrocinador de verdade entra do mesmo jeito.


## Bonecos animados, jeito de correr e escudos (05/12, tarde)

- **Bonecos com animação de verdade:** os jogadores agora são um modelo 3D com esqueleto (Quaternius, CC0). Parado, andando e correndo se misturam pela velocidade; por cima tem chute com a perna certa (1 em 5 é canhoto), cabeceio, mergulho do goleiro e palmas no gol. Camisa (lisa, listras, aros, metade, faixa, gola), calção, meião, chuteira e luva do goleiro saem com as cores do time. Cabelos da liga continuam; foto/IA do jogador aparece no rosto.
- Se o modelo não carregar, o jogo volta sozinho pros bonecos simples. Pra forçar os simples: `index.html?bonecos=simples`.
- **Jeito de correr:** baseado no League-Soccer (Apache-2.0): acelera e freia com limite e não vira em ângulo reto correndo. A média de gols caiu de 3,4 pra 2,6 por jogo, mais perto do futebol de verdade.
- **Escudos:** abra `escudo.html` (tem link no topo do jogo). Dá pra criar no gerador (10 formatos, 11 desenhos de fundo, 4 cores, letras com 5 fontes e 5 posições, 10 símbolos, estrelas, borda dupla, ano) ou mandar o seu: ele é convertido pro padrão da liga (256 x 256, fundo transparente, centralizado) e aparece no placar, nas placas e na tabela. Fica salvo no navegador.
- De onde veio cada parte: `TERCEIROS.md`.

## Jogo mais real e gestão nova (05/12, fim da manhã)

- **Chute**: dentro da área o jogador chuta em vez de ficar tocando. Ele só finaliza quando a chance de gol (xG) passa de 14%, a régua do League-Soccer; com chance menor ele conduz pra mais perto, toca ou dribla. Dentro da área só rola pro lado se o colega estiver bem mais livre.
- **Goleiro**: bola perto do corpo (até 1,25 m) ele segura; bola no canto ele espalma pra frente, a bola fica viva e ele levanta e vai buscar. Não tem mais bola que "teletransporta" pra mão dele.
- **Passe**: o passe curto e apoiado (6 a 18 m) e o passe entre linhas valem mais. Lançamento só quando é longe de verdade ou tem alguém no meio do caminho. Os lançamentos caíram de metade dos passes pra uns 15%. O goleiro também sai jogando curto quando tem zagueiro livre.
- **Drible**: com marcador em cima, quem tem drible bom parte pra cima e tenta passar. Dá certo ou não conforme drible contra defesa. Uns 30 dribles certos por jogo, com narração.
- **Força**: time bem melhor em casa ganha uns 68% e perde uns 15%, como no futebol de verdade (`node teste/teste-forca.js`).
- **Patrocínios nas placas**: o nome encolhe até caber na placa e as bordas finas ficam pretas (era lá que as letras apareciam empilhadas).
- **Gestão (motor, no `liga.js`)**: treino com 3 sessões por rodada (coletivo, finalização, drible, passe, marcação, goleiros, físico), peneira na base, renovação de contrato, proposta com negociação e comissão, empréstimo de 5 rodadas, oferta dos outros clubes pelos seus reservas, metas da diretoria, perfil do treinador, forma e estatística de cada jogador, e "jogar a rodada" rápido.

## Painel do time e passo a passo (05/12, tarde)

Abra o **liga.html** com dois cliques (ou pelo link "Painel do time" no jogo). Tudo fica salvo neste aparelho; nada é publicado.

1. **Diga quem você é**: no Início, escreva seu nome. Na primeira vez os 8 times ficam no seu nome.
2. **Escolha o time** em "Time que estou gerindo", lá em cima.
3. **Clube e uniforme**: nome, cores, @ do Instagram (só o nome, nada é postado), escudo, uniforme (6 modelos de camisa, calção, meião, goleiro, patrocínio e reserva), bandeira (6 desenhos e frase) e camisa da torcida (4 estilos, frase e número 12). Cada arte tem "Baixar imagem".
4. **Elenco e escalação**: escolha a formação, toque numa posição do campo e depois no jogador. O número é o overall dele **naquela posição**: verde na posição dele, amarelo parecida ou aprendida, vermelho fora de posição (cai de 7% a 16%).
5. **Treino**: 3 treinos por rodada. Coletivo e por foco, treino individual de atributo (dá pra subir atributo de outra posição) e treino de posição: em 6 treinos o jogador aprende a posição nova e lá cai só 2%. Até 3 posições a mais. Peneira na base.
6. **Como o time joga**: postura, pressão, passe curto/misto/longo e linha. No curto o time troca passe e o goleiro sai jogando; no longo, mais lançamento.
7. **Mercado**: livres, anúncios, propostas e empréstimos com os outros times, propostas recebidas.
8. **Meu jogador**: cada pessoa cria um jogador (nome, posição, número, rosto desenhado ou foto com autorização). Entra direto em time seu ou sem dono; em time de outra pessoa, o dono precisa deixar. Pra outro time contratar, o clube aceita a oferta **e** o jogador precisa topar.
9. **Jogos**: "Assistir em 3D" abre a partida com os times da liga e, no fim, o placar entra na tabela sozinho. "Simular" joga na hora.
10. **Entregar time pra amigo**: em Treinador e dono, "Passar o time". Depois disso só o novo dono mexe nele.
11. **Cópia da liga**: no Passo a passo dá pra baixar e carregar a liga em arquivo.

Por enquanto cada aparelho tem a sua liga. Pra cada amigo mexer no próprio time do celular dele, a liga precisa rodar no servidor, e isso só vai ao ar quando você liberar.

Também nesta leva: passe longo só quando a tática manda (curto 4,5% de lançamentos, misto 7%, longo 20%), sete tipos de drible escolhidos pelo atributo de drible (quem tem drible alto tenta os mais bonitos e erra menos), goleiro que mergulha pro canto certo e fica caído, gandulas que devolvem a bola, e a entrevista com o repórter, o microfone e o painel de patrocínio atrás.


## Dribles, fintas e cartas de habilidade (05/12, tarde)

Veio do League-Soccer (licença aberta Apache-2.0, ver TERCEIROS.md), reescrito no arquivo `habilidades.js`:

- Cada jogador tem um **estilo de jogo** (matador, camisa 10, ponta que corta, cabeça de área...), até 10 **cartas de habilidade** (pedalada, chapéu, roleta, chute de longe, enfiada...) e até 5 **cartas de comportamento** (Driblador, Bala, Lançador...).
- Os gerados ganham as cartas por sorteio fixo do nome, cada um diferente do outro; quanto melhor o atributo, mais carta. Treinando o atributo, ele pode ganhar carta nova.
- Jogador descrito por você (nome e jeito) pode vir com as cartas escolhidas à mão: campos `estilo`, `habilidades` e `com`.
- No jogo, **só faz a finta quem tem a carta dela** (caneta, ginga e finta de chute: só o Driblador). Quem dribla mal se enrola mais e a bola escapa; o narrador fala cada finta pelo nome.
- No 3D dá pra ver a bola: o chapéu sobe por cima do marcador, a caneta passa por entre as pernas, o elástico vai e volta.
- A ficha do jogador (painel) mostra o estilo, as cartas e as fintas que ele faz.
- Média medida em 40 jogos: uns 8 tentativas de finta por jogo, umas 2 ou 3 dão errado.

## Jogador RP, três jeitos de entrar e regra de time (05/12, noite)

- **Três jeitos de entrar** (Início): jogar sozinho (cria o jogador, pode ser um RP seu, até de anime), criar ou pegar um time (você vira o gestor) e só assistir (simulador 3D e tabela).
- **Treinar meu jogador** (aba Meu jogador): cada pessoa tem 2 treinos próprios por rodada, tenha time ou esteja livre no mercado. Treina atributo (pode ganhar carta de habilidade nova) ou aprende posição. O dono do time continua treinando o elenco todo na aba Treino.
- **Acessórios**: brinco (ponto, argola, cruz, dois), cor do brinco, corrente, munhequeira e tatuagem. Ficam numa "loja" com preço 0: nada é cobrado. Cobrar só depois, com o ok do Everton.
- **Posts do RP**: arte 1080 x 1350 (fui contratado, estreia, gol, treino, disponível no mercado, dia a dia) com rosto ou foto, número, escudo e @. A imagem é baixada no aparelho; postar é com a pessoa.
- **Regra de time**: `config.ligaDeTeste = true` nesta 1ª liga (os 8 times já existem e são passados pelos donos). Com `ligaDeTeste = false`, um time só entra com gestor e pelo menos `minimoJogadoresReais` (5) jogadores de verdade, cada um com @ e autorização; o resto do elenco vem gerado.
- **Ainda não tem**: contas e liga no servidor. Hoje a liga fica guardada no navegador de cada um. Pra amigos jogarem pela internet, a liga precisa morar no servidor do bot, com um código de acesso por pessoa. Isso é o próximo passo, e abrir pra internet só com o ok do Everton.

## A liga no servidor, com código pra cada pessoa (05/12, noite)

Até aqui a liga ficava no navegador de cada um. Agora ela também pode morar no servidor (o mesmo `servidor/servidor.js` do jogo ao vivo), e cada pessoa entra com um código.

**Testar no PC (só neste computador, nada vai pra internet):** dê dois cliques em `LIGA-NO-SERVIDOR.bat`.
1. Opção 1: cria o seu código de administrador. Anote: ele só aparece uma vez.
2. Opção 2: cria o código de um amigo (pra testar, crie um "Nathan" e entre com ele numa janela anônima).
3. Opção 4: liga a liga e abre `http://localhost:8787/liga.html`. Entre com o seu código: os 8 times estão no seu nome.

Pelo terminal é a mesma coisa: `node servidor/contas.js nova "Everton" --admin`, `node servidor/contas.js nova "Nathan"`, `node servidor/contas.js lista`, `node servidor/contas.js tirar "Nathan"` e `node servidor/servidor.js`.

**Quem mexe no quê (o servidor confere, não só a tela):**
- time: só o dono daquele time (ou o administrador);
- jogador: cada um só cria, edita e treina o próprio, e o nome do dono é sempre o do código;
- passar time: o dono atual ou o administrador;
- simular jogo: só o administrador. Com `LIGA_AUTO=1` (padrão), o servidor simula sozinho os jogos meia hora depois do horário marcado. É a mesma semente do 3D, então quem assistiu sem mexer nos times vê o mesmo placar.

**Onde fica:** `servidor/dados-servidor/liga.json` (a liga) e `contas.json` (nome e código embaralhado; o código em si não fica salvo). A pasta não vai pro Git e o site não mostra ela.

**Abrir pros amigos pela internet** é outro passo (HOST=0.0.0.0 atrás de https, no servidor do bot) e só acontece quando o Everton liberar.

## Painel enxuto, ao vivo e estúdio de narração (05/12, tarde)
- **Entrada passo a passo:** 1) nome e @; 2) seguir o @detto.galo (e a página da liga, se tiver) pelos links e marcar "Já sigo"; 3) escolher como entra: só meu jogador, tenho time ou só assistir. Conferir se a pessoa segue de verdade precisa da API da Meta, que não está ligada; por isso é o "Já sigo".
- **Painel por perfil:** quem entra só com o jogador vê Início, Meu jogador e Jogos; quem tem time vê Escalação, Treino, Mercado, Clube, Estádio e Dono; quem só assiste vê Início e Jogos. **Gestão da liga** aparece só pra quem organiza (o primeiro nome que entra na liga deste aparelho, ou o admin no servidor). Simular jogo e rodada ficou só na Gestão.
- **Início estilo UFC:** notícias correndo no topo, o próximo confronto grande com os escudos, pendências só quando tem, e botões grandes pras outras partes. Partes compridas viram blocos que abrem e fecham, pra caber na tela.
- **Escalação:** campo com botões redondos (futebol de botão), arrasta um em cima do outro pra trocar (ou toca em um e depois no outro), banco de reservas do lado. Tabela completa do elenco num bloco que abre.
- **Número da camisa:** jogador gerado troca na hora; jogador de uma pessoa real vira conversa: o dono propõe (com ajuste de salário, se quiser), o jogador topa, recusa ou pede outro salário. Se o número é de outro jogador real, ele também precisa topar.
- **Treino:** o técnico treina o time todo, ou passa uma **ficha de treino** pra um jogador. Se o jogador cumpre a ficha, ganha confiança com o técnico. O painel sugere capitão, batedor de falta e de pênalti pelos mais assíduos.
- **Criar jogador:** o avatar aparece do lado e muda na hora (rosto, cabelo, corpo, uniforme, acessórios). Escolhe o time: sem treinador de outra pessoa, entra na hora; com treinador, ele recebe o pedido e aprova. Pode entrar no lugar de um gerado da posição (ele fica sem clube). O elenco vai até **30**: cheio, alguém sai (rescisão). O dono do time também pode **rescindir** pela ficha do jogador.
- **Escudo:** a prévia fica parada na tela enquanto você mexe nas opções.
- **Ao vivo no site:** `http://SEU-SERVIDOR:8080/assistir` abre a transmissão sem login, mostra quantas pessoas estão assistindo e o chat do lado. Comentar só quem entrou com código; o admin apaga comentário. Nada vai pra internet sem você abrir o servidor.
- **Estúdio de narração** (`gravar-narracao.html`, link na Gestão): mostra as falas uma a uma (lances, gols, nomes dos times da liga salva), você grava pelo microfone na sequência (espaço grava e para). Clique em "Salvar na pasta do projeto" e escolha a pasta `liga-hublab-rp` (Chrome ou Edge): cada fala vira arquivo em `audio/narracao` com o `manifesto.js`, e o jogo passa a narrar com a sua voz. Dá pra acrescentar falas suas. Isso substitui a narração do VoiceStudio; o GERAR-NARRACAO.bat continua lá se quiser.

### Fica pra depois
- Editor de estádio (cores, cadeiras, texto na arquibancada, grama, formato oval ou quadrado, setor sem arquibancada).
- Arte melhor de uniforme e escudo, numa tela só, e editor de jogador estilo avatar de game (girar, foto ou anime aplicado). Os prompts pra outra IA de imagem estão em `PROMPTS-ARTE.md`.
- Layout especial de jogos e tabela, e foto do jogador em todas as telas (hoje aparece no botão da escalação e na ficha).
- Central de notícias, coletivas com perguntas da IA e resposta em texto ou áudio, e o corte em vídeo. Postar em rede só com o seu ok e nas contas que você liberar.

## Regras do futebol de verdade e tela única (05/12, tarde)

Base: as Regras do Jogo da IFAB (Laws of the Game, texto público). Escrito do zero em `sim.js`; nada copiado de jogo nenhum.

O que entrou no simulador:
- **Juiz e dois bandeirinhas** correndo: o juiz na diagonal, perto da jogada; cada bandeirinha na linha do penúltimo zagueiro do seu lado, e no escanteio ele vai até a bandeira de canto e aponta (regras 5 e 6).
- **Faltas e cartões** (regra 12): falta por entrada atrasada ou puxão, mais quando o time pressiona alto e contra quem dribla. Amarelo por falta tática, vermelho por impedir chance clara de gol (raro dentro da área), segundo amarelo vira vermelho e o expulso sai pelo túnel. Lei da vantagem quando o time atacando segue com a bola.
- **Falta direta com barreira** a 9,15 m, cobrança em cruzamento quando é de lado, **pênalti** com o batedor escolhido no time (regras 13 e 14).
- **Impedimento** marcado pelo bandeirinha, com tiro livre indireto; não tem em lateral, escanteio e tiro de meta (regra 11).
- **Lateral com as duas mãos acima da cabeça**, sem impedimento (regra 15). No 3D o cobrador segura a bola lá em cima.
- **Escanteio com cabeçada**: cruzamento na altura da cabeça, disputa no alto, cabeçada pro gol ou corte de zagueiro.
- **Acréscimo** no fim de cada tempo, conforme as paradas (gols, trocas, cartões, lesões); o relógio passa de 45:00 e 90:00 e a placa "+X" aparece na TV (regra 7).
- **Cansaço e substituições**: o fôlego cai com a corrida; o treinador do computador troca quem está mais cansado do meio do segundo tempo em diante (até 3), e o seu treinador troca pela aba Tática. Lesão às vezes obriga a troca.

Na tela:
- **Tudo numa tela só, sem rolar a página.** O jogo e o placar à esquerda; à direita, botões: Lances, Escalação e notas, Tática, Chat (quando é ao vivo), Jogo, Meu jogador, Exportar e Opções. Só o conteúdo da aba rola. No celular fica um embaixo do outro, também sem rolar a página.
- **Cartão na TV** com a cor, o time, o número e o nome; ícone do cartão na lista de lances; minuto do acréscimo como "45+2".
- **Notas e estatísticas** contam cartões (amarelo tira 0,3; vermelho tira mais), impedimentos e cortes de cabeça.
- **Ao vivo e notas sem login**: o link `/assistir` do servidor (ou `index.html?tv=1`) mostra o jogo, os lances, as notas e o chat pra qualquer um, sem código. Comentar no chat continua pedindo o código.
- Sons: apito curto em falta, cartão, impedimento e pênalti.
- Narração gravada: novas falas pra gravar (cartão amarelo, vermelho, impedimento, cabeçada, acréscimo, vantagem, falta direta) em `gravar-narracao.html` e `ferramentas/narracao/falas.json`. Enquanto não gravar, a voz do aparelho fala esses lances.

Números de 60 jogos (o jogo comprime 90 minutos em menos tempo de bola rolando, então os lances corridos aparecem menos que na TV): uns 3 gols, 14 faltas, 3,6 amarelos, 1 vermelho a cada 4 ou 5 jogos, 10 escanteios, 10 laterais, meio pênalti e 2 a 4 minutos de acréscimo por tempo.

### Fica pra depois (regras)
VAR, prorrogação e pênaltis em mata-mata, mão na bola, recuo pro goleiro, bola ao chão, comemoração tirando a camisa (amarelo), braçadeira de capitão no boneco, quarto árbitro na beira do campo com a placa em 3D, e mais impedimentos (hoje ainda ficam abaixo do jogo real).

## Ao vivo no horário, jogadores da liga e tabela nova (05/12, tarde)

**Jogo da liga e amistoso marcado acontecem no horário, ao vivo de verdade.**
- Se o jogo é dia 12 às 20h, ele começa dia 12 às 20h para todo mundo. Antes disso a tela mostra quanto falta.
- Abriu no meio do jogo? Entra direto no minuto que está passando, com os lances de antes já na lista.
- Ao vivo não tem velocidade, não tem "pular intervalo" e nem quem organiza consegue simular antes (nem no servidor).
- "Pausar a tela" só congela a imagem; ao voltar, pula pro ao vivo.
- O intervalo também segue o relógio.
- Quando o jogo termina, o placar entra na tabela sozinho. Se ninguém assistiu naquele aparelho, entra na próxima vez que abrir o painel; no servidor, entra sozinho.
- Depois que acabou, o botão vira "Ver a reprise": aí pode acelerar e pular.
- Jogo fora da liga (partida livre, amistoso sem horário) continua com velocidade e pular.

**Aba Jogadores** (todo perfil vê): artilharia, assistências e cartões (amarelo e vermelho), top 10 de cada. Conta só jogo da liga. Assistência é o último passe certo do mesmo time nos 15 segundos de jogo antes do gol.

**Quem vê o quê**
- Só assistir: Início, Jogos e Jogadores, mais o jogo em 3D.
- Jogar sozinho: o jogador dele e a liga.
- Dono de time: o time todo.
- No 3D de um jogo da liga, as abas "Jogo" e "Meu jogador" somem. A aba Tática só aparece pro dono de um dos dois times, e só com o time dele.

**Tabela nova**: escudo, pontos em destaque, últimos 5 jogos (V, E, D em cor), aproveitamento, líder marcado. Os jogos da rodada viraram uma linha cada (escudo, placar ou horário, botão). No celular, as colunas menos importantes somem pra nada ficar encavalado.

Os layouts finais podem vir de imagens que o Everton gerar com IA; é só mandar que a gente aplica.

Fica pra depois: tabela de notas médias por jogador, seleção da rodada, artilharia do amistoso separada.

## Entrar com outra conta, pra testar (05/12)
No menu do painel, "Entrar com outra conta": cria uma conta nova (nome, @ e como entra) ou volta pra uma que já existe. Todas usam a mesma liga deste aparelho, e nada de uma conta se perde. Serve pra testar como dono de time, como jogador e como quem só assiste. Na liga do servidor, cada conta é um código.

## Uniforme, estádio, jogador, artes e treino (05/12, noite)

1. **Uniforme**: 20 desenhos de camisa e 24 cores prontas (ou qualquer cor), tudo escolhido pela imagem. O escudo do time aparece na camisa, na bandeira e na camisa da torcida.
2. **Estádio**: editor de peças. Cada lado (norte, sul, leste, oeste) escolhe uma de 10 formas (reta, curva, dois andares, em degrau e outras) e cada canto um de 5 tipos; as peças se encaixam em qualquer nível. O mapa mostra de cima e o 3D monta igual.
3. **Meu jogador**: tudo pela imagem. 7 tons de pele, 6 formatos de rosto, 4 olhos, 4 narizes, barba, 17 cabelos, cor do cabelo, 31 acessórios com o desenho de cada um (brinco de cruz, corrente, boné, óculos, colar só fora de campo e outros). Vagas: 3 grátis e mais 3 pagas; a cobrança está desligada no teste. Botão "Ver meu jogador em 3D" mostra o boneco girando, com a foto ou o rosto aplicado.
4. **Artes pra postar** (no Escalação, pra quem é dono, e no Meu jogador, pra quem está num time): contratação, convocação e escalação, em 6 estilos (noite de luta, diagonal, neon, clássico, ouro, claro) e 3 tamanhos (feed, story, quadrado), nas cores do time, com escudo, nome e número certos. "Tirar o fundo da foto" recorta o jogador ali mesmo no aparelho, de graça. Nada é postado.
5. **Treino**: bolinhas grandes com os treinos que sobram, cada treino com desenho, o que sobe, quem treina e quanto cansa, o resultado do último treino na tela e a tabela de energia e ritmo, com os cansados em destaque.

## Central de notícias e coletivas (05/12, noite)

- **Aba Notícias** (todo perfil vê): manchetes com filtro (resultado, mercado, departamento médico, base, coletiva), resumo da liga (ponta da tabela, artilheiro, últimos resultados, próximos jogos) e as coletivas publicadas.
- **Agenda do time**: monta sozinha pelos jogos. Padrão: coletiva na véspera às 18h e treino seg/qua/sex às 10h. O dono muda na aba Notícias (dia da coletiva, hora e dias de treino).
- **Coletiva**: o dono abre a coletiva do próximo jogo. O repórter faz 4 perguntas (campeonato, próximo jogo, time, jogador), montadas com os dados da liga, sem IA paga. "Ouvir pergunta" usa a voz do navegador (grátis). O treinador responde escrevendo ou gravando a própria voz (até 1 minuto). Publicada, vira manchete.
- **Clipe**: "Assistir" passa a cena da entrevista com a pergunta falada e a resposta (o áudio gravado ou a voz do navegador lendo o texto). "Baixar clipe" grava um vídeo .webm no aparelho (Chrome ou Edge no computador). No arquivo, a pergunta aparece como legenda, porque o navegador não deixa gravar a voz dele.
- **Nada vai pra rede social daqui.** Postar no perfil de notícias da liga fica pra quando o organizador liberar.
- **Onde fica o áudio**: na liga do aparelho, no próprio navegador (IndexedDB). Na liga do servidor, na pasta `servidor/dados-servidor/audios`, com nome sorteado; só o dono do time (ou quem organiza) grava, e só enquanto a coletiva está aberta.
- **No jogo 3D**: no intervalo, a TV mostra as últimas manchetes da liga, com as coletivas primeiro.
- Teste: `node teste/teste-coletiva.js`.

## Liga oficial 24 horas no servidor do bot (07/12)

A liga oficial mora no mesmo servidor da internet que roda o bot (o do `bot.hublab.agency`), não no PC. O site `hublab.agency/liga-rp/liga` conversa com ela em `https://bot.hublab.agency/liga...`.

**Pra ligar (uma vez, e de novo sempre que quiser atualizar):** no PC, dê dois cliques em `ENVIAR-LIGA-PRO-SERVIDOR.bat`, arraste o arquivo `.pem` de acesso do servidor e confirme o usuário (normalmente `ubuntu`). Ele:

1. empacota esta pasta (sem os dados de teste do PC) e manda pro servidor;
2. roda `servidor/instalar-no-servidor.sh` lá, que liga a liga no pm2 com o nome `liga-hublab` (porta 8787, só pra dentro da máquina) e salva, pra voltar sozinha se o servidor reiniciar;
3. na primeira vez cria a sua conta de administrador e mostra o código uma vez só;
4. no Caddy, faz `https://bot.hublab.agency/liga` apontar pra liga, guardando cópia do Caddyfile antes e voltando a cópia sozinho se o Caddy não aceitar;
5. testa por dentro e por fora.

Não mexe no bot, nos dados da liga que já estão no servidor, nem abre porta nova. Os dados ficam em `~/liga-hublab-rp/servidor/dados-servidor` no servidor **e no Supabase**.

**Tudo salvo no Supabase:** a liga, as contas (só o código embaralhado), o estado do ao vivo, o histórico das partidas, os jogadores da torcida e os áudios das coletivas vão pra tabela `hublab_dados` do bot (a mesma que ele já usa), com chaves que começam por `liga_rp:`. O instalador copia só `SUPABASE_URL` e `SUPABASE_KEY` do `.env` do bot pra `servidor/.env-nuvem` (que não vai pro Git). Quando a liga liga, ela puxa a versão do Supabase; se o servidor perder o disco ou for trocado, nada se perde. `node servidor/nuvem.js --testar` confere se está gravando.

**Ao vivo 24h:** o jogo ao vivo roda junto, no mesmo servidor: `https://bot.hublab.agency/liga-aovivo/assistir`.

No servidor: `pm2 logs liga-hublab` mostra o que está acontecendo, `pm2 restart liga-hublab` reinicia e `node servidor/contas.js nova "Nome"` (dentro de `~/liga-hublab-rp`) cria o código de um amigo.

## Entrar com o login do site, pedido de time e links de convite (07/12)

- **Sem código pra jogador:** na página da liga no site (hublab.agency/liga-rp/liga), a pessoa entra com o mesmo login do HubLab (Google ou Discord). O site dá um bilhete de 5 minutos que só serve pra liga (assinado com uma chave derivada, não vira login do site); o servidor da liga confere o bilhete com o site (`/api/usuario?tipo=liga-conferir`) e devolve um código de sessão, guardado só naquele navegador. A conta na liga nasce com o nome do site (repetido ganha número). O código de acesso antigo continua valendo.
- **Organizador com o Google:** em Gestão da liga, "Ligar meu login do site" liga o seu Google ou Discord na conta de administrador.
- **Pedido de time:** quem não organiza não pega time direto. Em "Criar ou pegar um time" a pessoa escolhe uma vaga (time sem dono ou ainda com quem organiza), põe nome, @ e recado. Você aprova ou recusa em Gestão da liga; aprovando, o time passa pra ela com o nome e o @ novos.
- **Jogador pra seguidor:** em Gestão da liga, "Criar jogador pra um seguidor" (nome, @, posição e a confirmação de que ele topou). Sai um link `...liga?convite=...` pra mandar no Direct; ele entra com Google ou Discord e o jogador vira dele. Perdeu o link: "Fazer outro link".
- **Link de convite do time:** em Treinador e dono (ou em Gestão, pra qualquer time), "Fazer o link de convite". Quem abre `...liga?time=...` entra e cai direto na criação do jogador, já naquele time, sem esperar aprovação. Um link por time; fazer outro desliga o anterior.
- Os links e códigos só aparecem uma vez e ficam guardados embaralhados (`convites.json` e `contas.json` na pasta de dados, com cópia no Supabase).
- Testes: `node teste/teste-login-liga.js`.


## Vídeo de melhores momentos, música e pedidos dos seguidores (15/12)

- **Gravar melhores momentos** (na tela do jogo, junto do "Gravar o gol"): monta um vídeo em pé (1080x1920, uns 60 segundos) do jogo que está na tela: capa com o placar, os gols e as chances mais fortes com legenda, narração e torcida, e no fim um convite "Quer jogar na liga?". Se o jogo ainda não acabou, ele simula até o fim (mesmo resultado que daria assistindo). A legenda do post já sai pronta na caixa de legenda.
- **Música de fundo (opcional)**: escolha um MP3 (pode ser do Suno) antes de gravar. Ela abaixa sozinha quando a narração fala. A música da biblioteca do Instagram não entra no arquivo; essa só dá pra pôr na hora de postar.
- **Sua voz no vídeo**: as falas gravadas (gravar-narracao.html ou GERAR-NARRACAO.bat) entram no arquivo quando a liga é aberta por http (no site, ou num servidor local). Aberta direto do arquivo (duplo clique), o navegador não deixa misturar a voz na gravação; aí ela só toca na caixa de som.
- **Pedidos dos seguidores** (Gestão da liga, só na liga oficial): cole os comentários do post ou as mensagens do Direct. Ele acha cada @, a posição, o número e o nome (se a pessoa falou), já marca quem pediu com clareza, pula quem já tem jogador e cria os marcados de uma vez (uns 20 por minuto). Pra cada um sai o link e a mensagem pronta pro Direct. Marcar é você confirmar que a pessoa topou entrar com aquele nome.
- **Postar e agendar**: o vídeo e as artes baixam no aparelho; agende no Muse ou no agendador do próprio Instagram. Ler comentários e postar sozinho precisa ligar o Instagram profissional num app da Meta, e isso só com o seu ok.

## Atualização grande de 23/12

- **Coletiva:** a voz do repórter segue o gênero do repórter (a Bia Fontes fala com voz de mulher), um pouco mais rápida e com a voz mais natural do navegador. Você escolhe a voz que lê as suas respostas escritas. Sem foto do treinador, entra a foto ou o rosto do seu jogador. O painel atrás tem o escudo do clube e o patrocínio da camisa.
- **Voz de IA no servidor (Kokoro):** grátis, roda 24 horas no servidor da liga, sem o seu PC ligado. Instala sozinha quando você roda o ENVIAR-LIGA-PRO-SERVIDOR. Ligada, a coletiva fala com ela (e ela entra no clipe baixado). Se não instalar, tudo segue com a voz do navegador.
- **Substituição:** o boneco de quem entra aparece em campo no lugar do que saiu.
- **Troca automática:** time com dono só troca sozinho em emergência (sem perna ou pendurado no amarelo e fazendo falta). O jogador de gente só sai sem perna nenhuma. Pra deixar o computador trocar como antes, é a opção trocaAutomatica do clube.
- **Ao vivo (aba Tática):** mapa dos últimos 15 minutos (bola com cada time, bola no ataque, pressão sofrida, por onde o adversário chega) e uma dica com botão que manda a mudança na hora.
- **Gol contra:** o goleiro não leva mais a bola pra dentro do próprio gol, e a cabeçada no caminho é de quem cabeceou. Em 120 jogos de teste, gol contra do goleiro caiu de 55 pra 4. Vale pros jogos novos (regras 2); jogo já salvo continua igualzinho na reprise.
- **3D:** falta mostrada na hora (quem sofreu cai, quem fez reclama), trave tremendo quando a bola bate, chute pra fora voando até a torcida e o gandula jogando outra, entradas de movimento mais macias, cabeceio sem encolher as pernas de uma vez.
- **Tabela:** resumo do líder, aproveitamento com barrinha e o próximo adversário de cada time.
- **Lances (23/12, segunda parte):** no escanteio quem bate põe a bola, recua dois passos por fora do campo e vem correndo; na falta perigosa e no pênalti ele espera uns passos atrás e corre pra bola (regras 2, só jogos novos). No lateral os braços vão de trás da cabeça pra frente na hora de soltar. Quem marca o dono da bola abaixa o corpo e encara ele. Com o gol contra falso do goleiro fora, o chute certo entra um pouco mais e o placar médio continua o mesmo (uns 2 gols por jogo nos testes).

## Terceira leva de 23/12 (refino de lances, uniformes, escudos e avatar)

- **Lances (regras 3, só em jogo novo; jogo salvo, inclusive os da leva anterior, continua igual):** cabeceio virou um salto com o tronco na bola; goleiro espalma de verdade (a bola bate na mão e sai por cima, vira escanteio) e no gol ele pula e a bola passa por ele; faltas com jeito (carrinho, puxão de camisa, empurrão, calço, trombada), um pouco mais de falta; jogador rápido mais rápido e lento mais lento; mais chute de fora. Placar médio mantido (243 gols em 120 jogos, eram 244).
- **Impedimento:** só marca quem estava mesmo à frente; linha amarela no gramado e o tira-teima num quadradinho no canto da tela, sem parar o jogo.
- **Estádio:** gandula com bola reserva do lado, placas de LED e do gol maiores, árvores com copa redonda e uma cidade de prédios em volta.
- **Uniformes:** 32 uniformes prontos (um toque veste o time), 51 modelos de camisa. O uniforme enviado como imagem está desligado enquanto testa (pra ligar: `window.LIGA_UNIFORME_ENVIADO = true`).
- **Escudos:** 28 formas, 32 fundos, 62 símbolos e 15 tipos de letra, tudo desenho próprio.
- **Avatar:** o jogo lê o avatar do jogador igual à tela de montar; 11 barbas; o treinador tem avatar próprio (Dono e caixa > Treinador).
- **Amistoso:** sem o Ranking HubLab; fica só a tabela da liga.
- **Ponto de volta:** a versão de antes desta leva está no ramo `claude/volta-liga-2312` (neste repositório e no do site).
- As barbas novas e o avatar do treinador só ficam salvos na liga oficial depois de rodar o ENVIAR-LIGA-PRO-SERVIDOR.

## 293 movimentos novos (30/12)

- Os jogadores ganharam os 293 movimentos do Gameplay Football / League-Soccer (Apache-2.0, crédito em TERCEIROS.md): domínio, matar no peito e na coxa, passe e chute por ângulo, cabeçada pulando, bicicleta, peixinho, defesas do goleiro (segura no chão, no joelho, no peito e no alto; espalma), carrinho, proteger a bola, tropeção e queda, levantar do chão, arremesso lateral, comemoração (feliz, muito feliz, triste) e o juiz mostrando o cartão.
- Entram sozinhos no lance certo do jogo 3D (`visao3d.js`, `lances` e `lanceGF`); a escolha fica em `movimentos.js`. Canhoto faz o movimento espelhado. Com "menos movimento" ligado nas opções, eles não entram.
- Só mudam o desenho: o simulador e os jogos salvos continuam iguais.
- `movimentos.html` mostra todos, um por um, por grupo. `?gravar=1` é o modo de gravar vídeo.
- `chamada.html` é a chamada do campeonato em pé (9:16), com os 8 times e os jogadores, sem narração.
- Engatilhados em `movimentos.js` (EXTRAS): rabona, letra, elástico, pedalada, chapéu, caneta, reposição com a mão, tiro de meta, duas comemorações, reclamar com o juiz e aquecimento. As fintas do jogo (elástico, caneta, chapéu, pedalada, giro, roleta...) já tocam o movimento mais parecido dos 293; os outros esperam. Quando chegar um movimento próprio no mesmo formato, é só trocar o nome em `usaHoje`.
- Pra reconverter: `node ferramentas/converter-movimentos-gf.mjs <pasta data/media/animations do League-Soccer> modelos/movimentos-gf.js`.

## Artes no estilo Minimalista preto (30/12)

- `artes-minimal.js`: fundo preto, escudo grande e apagado na esquerda, título em letra estreita (Anton) e traço fino na cor do time (o Detto FC usa o verde #1DB954).
- Sete artes: próximo jogo, fim de jogo com quem fez os gols, escalação no campo, classificação, destaque da partida, nota oficial e capa (título livre, ex.: BASTIDORES).
- Próximo jogo, último resultado, tabela e escalação vêm da liga, pra qualquer time. Os campos de adversário, data e placar continuam valendo por cima, se a pessoa digitar.
- Destaque: sai com a foto que o dono subir (em preto e branco); sem foto, mostra o número da camisa gigante. O site não gera rosto de gente.

## Leva de 30/12 (noite): rosto, boca, barba, uniforme, artes, marcação, táticas, energia e centros

- Rosto: 60 ajustes finos (cabeça, testa, sobrancelha, olhos, nariz, boca, queixo, bochechas, orelhas) no painel, em "Ajustes finos do rosto". Vem do MakeHuman (CC0) dentro do `modelos/atleta.js`. Jogador sem ajuste ganha uns leves sorteados.
- Boca: 20 formas (A, E, I, O, U, M, F, L, S, CH, R, N, AA, sorriso, risada, triste, bravo, surpresa, piscar cada olho), dentes e língua. Na coletiva a boca mexe letra a letra com a legenda e o boneco pisca.
- Barba: mais 10 tipos (21 no total).
- Uniforme: 7 golas, punho colorido ou listrado, 7 tecidos, 7 fontes de nome e número (com ou sem contorno), emblema escudo, sigla, sigla no círculo, bordado ou nenhum, no peito ou no meio.
- Artes: minimalista na cor do time, com escudo grande no fundo, claro, e 4 letras de título.
- Jogo (regras 4, só jogos novos): marcação individual nos 3 mais perigosos, antecipação, linha de defesa que sobe e desce junto, bloco compacto, pressão logo depois de perder a bola. Táticas novas: atacar pelos lados/pelo meio e marcar forte nos lados/no meio. Arriscar de fora agora arma o chute na entrada da área. Todo mundo decide olhando o mesmo instante (antes o visitante levava uma vantagem escondida).
- Energia volta sozinha com o tempo (o servidor faz a cada 15 min), folga de um jogador ou do elenco (uma por rodada) e os centros do clube (treinamento, médico e base, nível 0 a 5, pago com dinheiro do jogo). Nada cobra dinheiro de verdade.
- Jogo ao vivo: mudar a tática não remonta mais o 3D de quem assiste.
- Goleiro: mergulho pro lado com o movimento do Gameplay Football; passe no sufoco, arrancada e freada usam os movimentos que nunca apareciam.
- Pro servidor usar tudo isso (regras 4, energia que volta sozinha, folga, centros e o rosto salvo), rode ATUALIZAR e depois ENVIAR-LIGA-PRO-SERVIDOR.
- Artes minimalistas (30/12, segunda leva): o bloco do meio fica centrado em feed, story e quadrado; a convocação em lista voltou, com o jogador escolhido de fundo e a lista do lado; foto sem fundo entra inteira (não corta a testa) e o recorte ficou mais folgado; reforço, renovação e saída com foto mostram o jogador.
- Uniforme enviado como imagem voltou ligado: a manga veste o desenho da manga da foto. Pra desligar: `?uniformeEnviado=0` no endereço.

## Leva de 31/12 (madrugada): faltas, gol na rede, redes, placas, cara a cara

- Regras 4 (só jogo novo; o servidor só usa depois do ENVIAR): na falta quem sofreu fica no chão uns 2,5 s e levanta; a bola fica parada no lugar e só sai quando quem bate está em cima dela.
- Tiro de meta: o goleiro pega a bola do gandula, põe no chão, recua e bate (antes andava segurando a bola).
- Cara a cara (ninguém perto e ninguém entre ele e o gol): vai no gol na maioria e o goleiro segura menos; ficou mais raro porque o zagueiro cola no atacante na área e o segundo homem fecha. Goleiro fecha o ângulo e sai no cara a cara. Normal chuta mais de fora.
- 3D: a bola do gol segue até o fundo da rede, a rede estufa e balança. Rede quadrada, véu ou favo; branca, preta, cor do time ou listrada (Estádio > Placas e rede).
- Placas atrás dos gols (LED da liga, nome da arena, escudo e nome do time ou texto) e a placa da frente da TV com o nome da arena.
- Lado ou canto sem arquibancada: bandeirão do time no lugar do muro cinza.
- Finta (rabona, chapéu...) aparece desde o começo; quando dá errado, o jogador perde o equilíbrio e a bola escapa. Vantagem: quem sofreu tropeça e segue.
- Tira-teima do impedimento também no jogo ao vivo.
- Gestão: lista de quem entrou e ainda não mandou pedido de time.
- Instalador do servidor espera até 3 minutos a liga voltar.
- ?depurar=1 no index.html deixa window.__app e window.__pular(tick) pra conferir lances.
