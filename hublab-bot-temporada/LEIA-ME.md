# Bot do bolão: pausa sem jogo + temporada 2027

O que faz (no servidor bot.hublab.agency, no processo hublab-bot do pm2):
- Mensagens de jogo e ranking no WhatsApp (JOGOS DE HOJE, BOLÃO, COMEÇOU, GOL, FIM, GREEN,
  odds/📢, RECAP, Ranking) só saem quando tem jogo de ontem, hoje ou amanhã na tabela jogos_bot.
  Sem jogo, ficam paradas; voltam sozinhas com os primeiros jogos (Estaduais em janeiro contam).
- Aviso de live e avisos manuais continuam normais.
- O recap usa o ranking da temporada 2027 (o mesmo do site: total menos o retrato de 2026
  guardado em hublab_dados, chave bolao_fechamento_2026). HubCoins não mudam.

Como ligar: rodar ENVIAR-PAUSA-DO-BOT.bat e arrastar o hublabsever.pem.

Chave manual (opcional), no .env do bot: ANUNCIOS_JOGOS=auto (padrão) | pausado | ligado,
depois `pm2 restart hublab-bot --update-env`.

Desfazer: no servidor, `node ~/hublab-bot-temporada/aplicar-no-servidor.js --desfazer`
(volta whatsapp.js e supabase-sync.js das cópias *.antes-temporada).
