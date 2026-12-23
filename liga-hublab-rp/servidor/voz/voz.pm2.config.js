// Voz de IA da liga (Kokoro) ligada 24 horas pelo pm2, só pra dentro da máquina (127.0.0.1:8790).
// Quem usa este arquivo é o servidor/instalar-voz.sh.
const path = require('path');
module.exports = {
  apps: [{
    name: 'voz-liga',
    script: path.join(__dirname, 'kokoro_servico.py'),
    interpreter: path.join(__dirname, '.venv', 'bin', 'python'),
    cwd: __dirname,
    autorestart: true,
    max_restarts: 20,
    restart_delay: 10000,
    max_memory_restart: '1200M',
    env: { VOZ_PORTA: '8790', OMP_NUM_THREADS: '2' },
  }],
};
