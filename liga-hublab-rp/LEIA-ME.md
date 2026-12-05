# Liga HubLab RP: primeiro esboço do jogo

Esboço do jogo simulado da Liga HubLab RP: partidas em 3D ou em bolinhas, narração em português, jogador criado pela torcida entrando em campo com a própria foto, treinador mexendo no time durante o jogo, clipe vertical e card prontos pras redes, e um servidor que roda jogo ao vivo 24 horas.

Tudo aqui é arquivo. Nada foi publicado, nada subiu pro site nem pro seu servidor, e nenhuma conta foi criada.

## O que tem na pasta

| Arquivo | Pra que serve |
|---|---|
| `index.html` | A página do jogo. Abre direto no navegador. |
| `app.js` | Tela 3D, bolinhas, narração, acessibilidade, treinador, exportação, ao vivo. |
| `sim.js` | O motor da partida. O mesmo arquivo roda no navegador e no servidor. |
| `dados/times.js` | Os 8 times fictícios da liga, com 18 jogadores cada. |
| `servidor/servidor.js` | Servidor dos jogos ao vivo, pro seu servidor 24h. |
| `servidor/*.exemplo.json` | Modelos dos códigos dos treinadores e da lista de jogadores da torcida. |
| `teste/teste-sim.js` | 7 testes do motor. |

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
| `DURACAO_SEG` | 600 | Duração de cada partida em segundos reais (mínimo 60). |
| `INTERVALO_SEG` | 120 | Pausa entre uma partida e outra. |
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
curl -X POST http://localhost:8787/jogador -H "Authorization: Bearer SEU_ADMIN" -d '{"nome":"Zé da Laje","pos":"MEI","time":"UAI","numero":10,"img":"https://.../foto.png","alt":"Rapaz de cabelo black power"}'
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
index.html?jogador=Zé da Laje;MEI;https://exemplo.com/ze.png;UAI;10;Rapaz de cabelo black power, camisa verde
```

- Posições: `GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `ATA` (também aceita goleiro, zagueiro, atacante…).
- Times: `TRB` Trem Bão FC, `UAI` Uai Sô EC, `PDQ` Pão de Queijo AC, `TRO` Tropeiro FC, `SAZ` Serra Azul FC, `CAF` Cafezal EC, `HUB` HubLab Stars, `QUI` Quintal FC.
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
```

Os 7 testes passam: jogo igual com a mesma semente, comando do treinador repetível, jogador da torcida entrando, 100 jogos com média de 2,6 gols, fut7 e futsal.

Também testei, num navegador sem tela, uma partida inteira, a troca e a postura do treinador, o card, o replay, o formulário de jogador, o 3D montando os 22 jogadores com foto, o servidor rodando um jogo até o fim e começando o próximo, e a página assistindo ao vivo e mandando troca pro servidor.

**Ainda não vi o 3D numa tela de verdade**, nem gravei um clipe real. Isso é a primeira coisa pra conferir no seu PC.

## Custo

Zero. Node e three.js são gratuitos e de código aberto, e o servidor roda na máquina que você já tem. Gasto só aparece se um dia for pra uma hospedagem paga ou se usar IA paga pra gerar imagem.

## Próximos passos

1. Você abrir no PC e me falar o que achou do 3D e da narração.
2. Testar com leitor de tela e com pessoas com deficiência visual.
3. Bonecos 3D de verdade (modelos gratuitos animados, tipo Mixamo) no lugar das cápsulas.
4. Deixar o servidor ligado no seu servidor do bot, com https.
5. O bot ler o `/estado` e montar post. Só posta com o seu ok.
6. Mais pra frente: a própria pessoa controlar o jogador dela, estilo Pro Clubs.
