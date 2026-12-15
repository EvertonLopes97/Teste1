#!/usr/bin/env node
'use strict';
// Liga a liga: primeiro traz do Supabase a versão salva (liga, contas, histórico, áudios),
// depois sobe o servidor. É este arquivo que o pm2 roda no servidor do bot.
const NUVEM = require('./nuvem.js');
NUVEM.restaurar()
  .catch(e => console.log('[nuvem] não restaurei:', e.message))
  .then(() => { require('./servidor.js'); });
