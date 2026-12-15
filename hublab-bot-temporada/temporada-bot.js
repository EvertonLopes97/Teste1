// temporada-bot.js — fim de temporada do bolão (15/12/2026). Vai na pasta do hublab-bot.
//
// 1) PAUSA AUTOMÁTICA dos anúncios de JOGO e RANKING no WhatsApp:
//    só saem quando tem jogo de ontem, hoje ou amanhã na tabela jogos_bot (a mesma que o
//    site usa). Sem jogo (férias do futebol), ficam quietos. Quando o calendário
//    voltar (Estaduais em janeiro), voltam sozinhos. Aviso de live e avisos
//    manuais continuam saindo normal.
//    Pra forçar: no .env do bot, ANUNCIOS_JOGOS=pausado (nunca) ou
//    ANUNCIOS_JOGOS=ligado (sempre). Sem essa linha = automático.
//
// 2) RANKING DA TEMPORADA no recap: o ranking_site guarda os pontos de sempre;
//    o site agora mostra a temporada 2027 (do zero), descontando o retrato de
//    2026 guardado em hublab_dados (chave bolao_fechamento_2026). O recap do
//    bot passa a mostrar o mesmo ranking do site.

const CHAVE_FECHAMENTO = 'bolao_fechamento_2026';

// Mensagens do bot que são de JOGO ou RANKING (começo do texto).
const ANUNCIOS_DE_JOGO = [
  /^⚽ \*JOGOS DE HOJE/, /^🎯 \*BOLÃO DA RODADA/, /^🎯👑 \*BOLÃO EXATO/,
  /^🟢 \*COMEÇOU/, /^🏁 \*FIM/, /^⚽ \*GOL/, /^❌ \*Gol anulado/,
  /^🌙 \*RECAP DO DIA/, /^📢 \*/, /^🟢 \*GREEN/, /^🏆 \*Ranking/i,
];

let supabase = null;
function cliente() {
  if (supabase) return supabase;
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return null;
  const { createClient } = require('@supabase/supabase-js');
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
    realtime: { params: { eventsPerSecond: 0 } }, auth: { persistSession: false },
  });
  return supabase;
}

const diaSP = (d) => d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

let cacheJogo = { em: 0, tem: true };
async function temJogoPerto() {
  if (Date.now() - cacheJogo.em < 10 * 60 * 1000) return cacheJogo.tem;
  const sb = cliente();
  if (!sb) return true; // sem Supabase não dá pra saber: não cala o bot
  try {
    // ontem entra pro FIM/recap de jogo que acabou depois da meia-noite
    const ontem = diaSP(new Date(Date.now() - 24 * 3600 * 1000));
    const amanha = diaSP(new Date(Date.now() + 24 * 3600 * 1000));
    const { data, error } = await sb.from('jogos_bot').select('api_id, status')
      .gte('data', ontem).lte('data', amanha).limit(50);
    if (error) throw error;
    const tem = (data || []).some((j) => !['CANCELLED', 'POSTPONED', 'SUSPENDED'].includes(j.status));
    cacheJogo = { em: Date.now(), tem };
    return tem;
  } catch (e) {
    console.error('[TEMPORADA] não consegui ver os jogos, deixando enviar:', e.message);
    return true;
  }
}

let ultimoAvisoPausa = '';
async function podeEnviar(texto) {
  const t = String(texto || '').trim();
  if (!ANUNCIOS_DE_JOGO.some((re) => re.test(t))) return true;
  const modo = String(process.env.ANUNCIOS_JOGOS || 'auto').toLowerCase();
  if (modo === 'ligado') return true;
  const pode = modo === 'pausado' ? false : await temJogoPerto();
  if (!pode) {
    const dia = diaSP(new Date());
    if (ultimoAvisoPausa !== dia) {
      ultimoAvisoPausa = dia;
      console.log(`[TEMPORADA] anúncios de jogo/ranking em pausa (${modo === 'pausado' ? 'ANUNCIOS_JOGOS=pausado' : 'sem jogo de ontem a amanhã'})`);
    }
  }
  return pode;
}

// Embrulha o buscarRankingSite do supabase-sync: mesma resposta, mas da temporada.
function comTemporada(buscarOriginal) {
  return async function buscarRankingSite(limite = 10) {
    const todos = await buscarOriginal(5000);
    const sb = cliente();
    if (!sb) return todos.slice(0, limite);
    let fech = null;
    try {
      const { data } = await sb.from('hublab_dados').select('dados').eq('chave', CHAVE_FECHAMENTO).maybeSingle();
      fech = data?.dados || null;
    } catch (e) { console.error('[TEMPORADA] retrato 2026:', e.message); }
    if (!fech) return todos.slice(0, limite);
    const base = {};
    for (const r of fech.ranking || []) base[r.chave] = r;
    const n = (v) => Number(v) || 0;
    return todos.map((r) => {
      const b = base[r.discord_id ? 'd:' + r.discord_id : 'n:' + (r.nome || '')] || {};
      return { ...r,
        pontos: Math.max(0, n(r.pontos) - n(b.pontos)),
        exatos: Math.max(0, n(r.exatos) - n(b.exatos)),
        participacoes: Math.max(0, n(r.participacoes) - n(b.participacoes)) };
    }).filter((r) => r.participacoes > 0 || r.pontos > 0)
      .sort((a, b) => b.pontos - a.pontos || b.exatos - a.exatos)
      .slice(0, limite)
      .map((r, i) => ({ ...r, posicao: i + 1 }));
  };
}

module.exports = { podeEnviar, comTemporada, temJogoPerto };
