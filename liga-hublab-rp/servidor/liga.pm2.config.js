// Liga HubLab RP no servidor do bot, ligada 24 horas pelo pm2 (o mesmo que já mantém o bot de pé).
// Quem usa este arquivo é o instalar-no-servidor.sh. Tudo fica salvo também no Supabase (ver nuvem.js). A liga fica só pra dentro da máquina (127.0.0.1:8787)
// e chega na internet pelo Caddy, em https://bot.hublab.agency/liga...
const path = require('path');
module.exports = {
  apps: [{
    name: 'liga-hublab',
    script: path.join(__dirname, 'iniciar.js'),
    cwd: path.join(__dirname, '..'),
    autorestart: true,
    max_restarts: 50,
    restart_delay: 5000,
    kill_timeout: 8000, // dá tempo de mandar pro Supabase o que estiver na fila antes de desligar
    env: {
      PORT: '8787',
      HOST: '127.0.0.1',
      LIGA_AUTO: '1',
      ATRAS_DE_PROXY: '1',
    },
  }],
};
