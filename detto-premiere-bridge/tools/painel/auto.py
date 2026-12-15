"""AUTOMÁTICO DO PAINEL (06/nov, pedido dele: "quero que faça isso automático").

Três laços leves, todos com prazo e sem derrubar o painel se falharem:
 1. RELATÓRIO: a cada 5 min escreve status.json/status.txt em <Drive>\\DETTO\\status (ou <DETTO>\\status) —
    é o que o assistente agendado lê para dizer o que está acontecendo e consertar.
 2. ALERTAS: rodada passando de N min, "NÃO RODEI"/Traceback novo no registro, atualização feita/revertida
    → celular (Telegram/Discord, o mesmo `viral.avisa`). Cada aviso só sai 1x.
 3. ATUALIZAÇÃO SOZINHA: git fetch; atrasado e NADA rodando → pull --ff-only → teste_rapido → se quebrar,
    volta à versão de antes; se passar, reinicia o painel (os._exit(7), como o botão).
Chaves em painel.json de config da postagem: ("painel": {"auto_atualizar": true, "alerta_rodada_min": 60}).
"""

import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
TOOLS = AQUI.parent
PONTE = TOOLS.parent
RAIZ_GIT = PONTE.parent

AVISADOS = {}      # chave -> quando (aviso 1x por janela)
RODADA = {}        # canal -> começo (monotonic) da rodada em andamento
ULTIMO = {"status": "", "update": "", "update_msg": ""}


def agora():
    return dt.datetime.now().strftime("%d/%m %H:%M")


def _git(*args, tempo=90):
    try:
        r = subprocess.run(["git", "-C", str(RAIZ_GIT), *args], capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=tempo)
        return r.returncode, (r.stdout + r.stderr).strip()
    except Exception as e:   # noqa: BLE001
        return 1, str(e)[:200]


def pasta_status(drive_raiz, detto):
    """<Meu Drive>\\DETTO\\status quando o Drive está montado; senão <DETTO>\\status"""
    if drive_raiz:
        d = Path(drive_raiz) / "DETTO" / "status"
    else:
        d = Path(detto) / "status"
    d.mkdir(parents=True, exist_ok=True)
    return d


def avisa_celular(texto, log=print):
    try:
        sys.path.insert(0, str(TOOLS / "viral"))
        import viral

        cfg = viral.config(Path(os.environ["DETTO_VIRAL"]) if os.environ.get("DETTO_VIRAL") else _viral_pasta())
        return viral.avisa(texto, cfg)
    except Exception as e:   # noqa: BLE001
        log(f"auto: não consegui avisar no celular ({str(e)[:100]})")
        return False


def _viral_pasta():
    for r in (Path("E:/DETTO"), Path.home() / "DETTO"):
        if (r / "viral").is_dir():
            return r / "viral"
    return Path.home() / "DETTO" / "viral"


def avisa_1x(chave, texto, log=print, janela_min=60):
    t = time.time()
    if t - AVISADOS.get(chave, 0) < janela_min * 60:
        return
    AVISADOS[chave] = t
    log(f"auto: ALERTA — {texto[:140]}")
    avisa_celular(texto, log)


def _ultima_linha_ruim(linhas):
    for l in reversed(linhas):
        if re.search(r"NÃO RODEI|Traceback|SEM VOZ|Error:|ERROR:", l):
            return l.strip()[:220]
    return ""


REELS_PASTA = {"p": None}   # o painel diz onde fica a pasta dos reels (E:\\DETTO\\reels)


def status_reels():
    """os REELS AUTOMÁTICOS no relatório (26/nov): "não está criando mais, sempre dá erro" e o status.json não dizia
    nada dos reels — o registro deles ficava só no PC. Agora vão as últimas linhas, os links que falharam e quem
    está com a trava."""
    b = REELS_PASTA["p"]
    if not b:
        return {}
    b = Path(b)
    r = {}
    try:
        linhas = (b / "painel_reels.log").read_text(encoding="utf-8", errors="replace").splitlines()
        r["ultimas_linhas"] = [l[:220] for l in linhas if l.strip()][-25:]
    except OSError:
        r["ultimas_linhas"] = []
    try:
        r["links_na_lista"] = len([l for l in (b / "links.txt").read_text(encoding="utf-8").splitlines() if l.strip().startswith("http")])
    except OSError:
        r["links_na_lista"] = 0
    try:
        r["falhos"] = (b / "links_falhos.txt").read_text(encoding="utf-8", errors="replace").splitlines()[-6:]
    except OSError:
        r["falhos"] = []
    try:
        r["trava"] = (b / ".reels_rodando").read_text(encoding="utf-8", errors="replace").strip()[:80]
    except OSError:
        r["trava"] = ""
    try:
        dia = b / "prontos" / dt.date.today().isoformat()
        r["prontos_hoje"] = len(list(dia.glob("*.mp4"))) if dia.is_dir() else 0
    except OSError:
        r["prontos_hoje"] = -1
    return r


def status_ia():
    """que IA de texto o PC tem (só se a chave EXISTE, nunca o valor) e se o Claude parou — é a causa nº 1 de vídeo
    que não sai (10/nov, 11/nov, 26/nov)"""
    chaves = [k for k in ("GEMINI_API_KEY", "GROQ_API_KEY", "CEREBRAS_API_KEY", "MISTRAL_API_KEY", "OPENROUTER_API_KEY")
              if os.environ.get(k)]
    r = {"chaves": chaves}
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
        import roteiro_ia
        u = roteiro_ia.le_uso_claude()
        r["claude"] = {"parado": bool(u.get("parado")), "motivo": str(u.get("motivo", ""))[:160],
                       "hoje": u.get("n", 0), "falhas": u.get("falhas", 0)}
    except Exception as e:  # noqa: BLE001
        r["claude"] = {"erro": str(e)[:100]}
    return r


def monta_status(CAN, SHP, EDI, versao):
    """o retrato do sistema para o assistente ler (tudo texto simples)"""
    rc, head = _git("rev-parse", "--short", "HEAD", tempo=15)
    s = {"quando": dt.datetime.now().isoformat(timespec="seconds"), "painel_versao": versao,
         "commit": head if rc == 0 else "?", "canais": {}, "shop_rodando": bool(SHP.rodando()),
         "edicao_rodando": bool(EDI.PROC["p"] and EDI.PROC["p"].poll() is None),
         "montando": CAN.PESADO["id"] if CAN.ocupado() else "", "fila_espera": [x["c"] for x in CAN.ESPERA],
         "ultima_atualizacao": ULTIMO["update_msg"]}
    for c in CAN.CANAIS:
        try:
            p = CAN.pasta(c)
            el = CAN.estado_local(c)
            log = CAN._tail(p / "canal.log", 60) if (p / "canal.log").exists() else []
            desde = RODADA.get(c)
            s["canais"][c] = {
                "ligado": bool(el.get("ligado")), "ultimo": el.get("ultimo", ""),
                "rodando": CAN.PESADO["id"] == c and CAN.ocupado(),
                "rodando_ha_min": round((time.monotonic() - desde) / 60) if desde else 0,
                "erro_botao": el.get("erro", ""), "ultimo_problema_no_log": _ultima_linha_ruim(log),
                "ultimas_linhas": [l[:200] for l in log[-6:]],
            }
        except Exception as e:   # noqa: BLE001
            s["canais"][c] = {"erro_ao_ler": str(e)[:150]}
    s["shop_ultimas_linhas"] = [l[:200] for l in SHP.PROC["log"][-6:]]
    try:
        import narrado_painel as _NAR
        s["narrado_ultimas_linhas"] = [l[:200] for l in _NAR.PROC["log"][-10:]]   # o REAGIR/shorts: o motivo de não ter saído
    except Exception:  # noqa: BLE001
        pass
    try:
        _dl = (CAN.pasta("gta6") / "documentario.log").read_text(encoding="utf-8", errors="replace").splitlines()
        s["documentario_ultimas_linhas"] = _dl[-12:]
    except Exception:  # noqa: BLE001
        pass
    try:
        base = SHP.pasta()
        dia = dt.date.today().isoformat()
        s["shop_prontos_hoje"] = len(list((base / "prontos" / dia).glob("*.mp4"))) if (base / "prontos" / dia).is_dir() else 0
    except Exception:   # noqa: BLE001
        s["shop_prontos_hoje"] = -1
    try:
        raiz = Path("E:/") if Path("E:/").exists() else Path.home()
        s["disco_livre_gb"] = round(shutil.disk_usage(raiz).free / 1e9, 1)
    except Exception:   # noqa: BLE001
        s["disco_livre_gb"] = -1
    try:
        v = subprocess.run([sys.executable, "-m", "yt_dlp", "--version"], capture_output=True, text=True, timeout=20).stdout.strip()
        s["yt_dlp"] = v
    except Exception:   # noqa: BLE001
        s["yt_dlp"] = "?"
    try:
        s["cookies"] = CAN.cookies_info()
    except Exception:   # noqa: BLE001
        s["cookies"] = "?"
    try:
        s["reels"] = status_reels()
    except Exception as e:   # noqa: BLE001
        s["reels"] = {"erro_ao_ler": str(e)[:150]}
    try:
        s["ia"] = status_ia()
    except Exception as e:   # noqa: BLE001
        s["ia"] = {"erro_ao_ler": str(e)[:150]}
    return s


def texto_do_status(s):
    L = [f"STATUS {s['quando']} · commit {s['commit']} · painel {s['painel_versao']} · disco livre {s['disco_livre_gb']} GB",
         f"montando: {s['montando'] or '-'} · fila: {', '.join(s['fila_espera']) or '-'} · shop rodando: {s['shop_rodando']} "
         f"(prontos hoje: {s.get('shop_prontos_hoje')}) · edição: {s['edicao_rodando']} · yt-dlp {s['yt_dlp']}"]
    for c, x in s["canais"].items():
        L.append(f"[{c}] ligado={x.get('ligado')} rodando={x.get('rodando')} ({x.get('rodando_ha_min', 0)} min) "
                 f"último={x.get('ultimo')} problema={x.get('ultimo_problema_no_log') or '-'} erro_botao={x.get('erro_botao') or '-'}")
    rl = s.get("reels") or {}
    if rl:
        L.append(f"[reels] prontos hoje={rl.get('prontos_hoje')} links na lista={rl.get('links_na_lista')} "
                 f"trava={rl.get('trava') or '-'} última linha={(rl.get('ultimas_linhas') or ['-'])[-1][:160]}")
    ia_ = s.get("ia") or {}
    if ia_:
        cl = ia_.get("claude") or {}
        L.append(f"[ia] chaves={', '.join(ia_.get('chaves') or []) or 'NENHUMA'} · claude parado={cl.get('parado')} "
                 f"{cl.get('motivo') or ''}")
    L.append("atualização: " + (s.get("ultima_atualizacao") or "-"))
    return "\n".join(L) + "\n"


def grava_status(s, pasta):
    (pasta / "status.json").write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")
    (pasta / "status.txt").write_text(texto_do_status(s), encoding="utf-8")


def confere_alertas(s, cfg_painel, log=print):
    lim = int(cfg_painel.get("alerta_rodada_min", 60))
    for c, x in s["canais"].items():
        if x.get("rodando") and x.get("rodando_ha_min", 0) >= lim:
            avisa_1x(f"lenta-{c}", f"⏱ canal {c}: rodada há {x['rodando_ha_min']} min (limite {lim}). "
                     f"Última linha: {(x.get('ultimas_linhas') or ['-'])[-1][:120]}", log, janela_min=45)
        pb = x.get("ultimo_problema_no_log")
        if pb and not x.get("rodando"):
            avisa_1x(f"erro-{c}-{hash(pb) % 100000}", f"⚠ canal {c}: {pb}", log, janela_min=360)
    if s.get("disco_livre_gb", 99) != -1 and s["disco_livre_gb"] < 8:
        avisa_1x("disco", f"💾 pouco espaço no disco: {s['disco_livre_gb']} GB livres", log, janela_min=240)


def acompanha_rodadas(CAN):
    for c in CAN.CANAIS:
        rod = CAN.PESADO["id"] == c and CAN.ocupado()
        if rod and c not in RODADA:
            RODADA[c] = time.monotonic()
        elif not rod:
            RODADA.pop(c, None)


def _prio_narrado():
    try:
        import narrado_painel as NAR
        return NAR.prioridade()
    except Exception:  # noqa: BLE001
        return False


def tudo_parado(CAN, SHP, EDI):
    # item da lista do Reagir com PRIORIDADE (!): nada novo começa antes dele (só ele passa por `livre_para_prioridade`)
    return not (CAN.ocupado() or CAN.ESPERA or SHP.rodando() or CAN.POSTANDO["fila"]
                or (EDI.PROC["p"] and EDI.PROC["p"].poll() is None) or _prio_narrado())


def livre_para_prioridade(CAN, SHP, EDI):
    """o que está rodando terminou? (a fila de espera dos canais NÃO conta: o pedido com prioridade passa na frente dela)"""
    return not (CAN.ocupado() or SHP.rodando() or CAN.POSTANDO["fila"] or (EDI.PROC["p"] and EDI.PROC["p"].poll() is None))


def atualiza_se_preciso(CAN, SHP, EDI, log=print):
    """pull seguro; devolve True quando o painel deve reiniciar"""
    rc, _ = _git("fetch", "--quiet", tempo=120)
    if rc != 0:
        return False
    rc, atras = _git("rev-list", "--count", "HEAD..@{u}", tempo=20)
    if rc != 0 or not atras.strip().isdigit() or int(atras) == 0:
        return False
    if not tudo_parado(CAN, SHP, EDI):
        return False
    rc, antes = _git("rev-parse", "HEAD", tempo=15)
    if rc != 0:
        return False
    # 12/dez: travou com "arquivos alterados" e ninguém sabia quais. Agora: arquivo gerado (__pycache__/.pyc)
    # volta ao do repositório; arquivo alterado que o código novo NÃO mexe fica como está (o pull não toca nele);
    # só trava quando o código novo mexe num arquivo que foi mudado no PC, e diz qual.
    _, a = _git("diff", "--name-only", tempo=30)
    _, b = _git("diff", "--name-only", "--cached", tempo=30)
    sujos = sorted({x.strip() for x in (a + "\n" + b).splitlines() if x.strip()})
    gerados = [x for x in sujos if "__pycache__/" in x or x.endswith(".pyc")]
    if gerados:
        _git("checkout", "--", *gerados, tempo=30)
        sujos = [x for x in sujos if x not in gerados]
    if sujos:
        _, novos = _git("diff", "--name-only", "HEAD", "@{u}", tempo=30)
        batem = [x for x in sujos if x in {n.strip() for n in novos.splitlines()}]
        if batem:
            ULTIMO["update_msg"] = (f"{agora()}: há {atras} commit(s) novos, mas o código novo mexe em arquivo alterado "
                                    f"no PC ({', '.join(batem[:4])}) — não puxei")
            avisa_1x("upd-sujo", f"🔄 atualização pendente: {', '.join(batem[:4])} foi alterado no PC. Rode ATUALIZAR.ps1.", log, 720)
            return False
    rc, saida = _git("pull", "--ff-only", tempo=180)
    if rc != 0:
        ULTIMO["update_msg"] = f"{agora()}: pull falhou: {saida[-160:]}"
        avisa_1x("upd-pull", f"🔄 atualização automática falhou no pull: {saida[-160:]}", log, 360)
        return False
    t = subprocess.run([sys.executable, str(TOOLS / "teste_rapido.py")], capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=600, cwd=str(PONTE))
    if t.returncode != 0:
        _git("reset", "--hard", antes.strip(), tempo=60)
        ULTIMO["update_msg"] = f"{agora()}: código novo FALHOU no teste, voltei para {antes[:8]}"
        avisa_1x("upd-teste", f"🔄 atualização automática: o teste reprovou e VOLTEI para {antes[:8]}.\n{(t.stdout + t.stderr)[-300:]}", log, 120)
        return False
    (PONTE / ".ultima_boa").write_text(antes.strip() + "\n", encoding="utf-8")
    ULTIMO["update_msg"] = f"{agora()}: atualizei {antes[:8]} → novo ({atras} commit(s)), reiniciando"
    avisa_1x("upd-ok", f"✅ painel atualizado sozinho ({atras} commit(s)) e reiniciando.", log, 1)
    return True


SHOP_ESPERA = {"ate": 0.0}


def shop_meta(CAN, SHP, EDI, cp, log=print):
    """30 vídeos de Shop por dia (06/nov): quando o PC está livre e faltam vídeos, completa a lista de
    produtos (viral_shop.py) e manda o shop.py fazer um lote pequeno — um lote por vez, nunca junto com canal."""
    meta = int(cp.get("shop_meta_dia", 30))
    if meta <= 0 or not tudo_parado(CAN, SHP, EDI):
        return
    base = SHP.pasta()
    try:
        if not SHP.estado().get("auto", True):    # botão do painel (aba Shop): desligado = só faz o que ele mandar
            return
    except Exception:   # noqa: BLE001
        pass
    dia = dt.date.today().isoformat()
    feitos = len(list((base / "prontos" / dia).glob("*.mp4"))) if (base / "prontos" / dia).is_dir() else 0
    if feitos >= meta:
        return
    nf = base / "produtos_nomes.txt"

    def nomes():
        return [l for l in nf.read_text(encoding="utf-8").splitlines() if l.strip()] if nf.exists() else []

    if len(nomes()) < 3:
        if time.time() < SHOP_ESPERA["ate"]:     # a última busca não achou nada: não repete a cada 2 min a noite inteira
            return
        log(f"auto: lista de nomes do Shop com {len(nomes())} — buscando virais")
        try:
            subprocess.run([sys.executable, str(TOOLS / "shop" / "viral_shop.py"), "--pasta", str(base), "--quantos", "40"],
                           capture_output=True, text=True, timeout=900, cwd=str(PONTE))
        except Exception as e:   # noqa: BLE001
            log(f"auto: viral_shop falhou ({str(e)[:100]})")
            return
    if not nomes():
        SHOP_ESPERA["ate"] = time.time() + 3600      # espera 1 h antes de buscar de novo
        avisa_1x("shop-sem-produto", f"🛒 Shop: {feitos}/{meta} hoje e não achei produto novo.", log, 240)
        return
    r = SHP.acao("shop_fazer", {"nomes_lista": True, "quantos": min(2, meta - feitos)})
    log(f"auto: Shop {feitos}/{meta} hoje → lote de até 3 ({'ok' if r.get('ok') else r.get('erro')})")


LANCAMENTO_PADRAO = "2026-11-18"   # GTA 6 sai dia 19; a partir do dia 18 às 8h o ritmo sobe


def modo_lancamento(cp):
    """True a partir da data de lançamento (cp["lancamento_inicio"], padrão 18/11/2026) e até 7 dias depois"""
    try:
        ini = dt.date.fromisoformat(str(cp.get("lancamento_inicio") or LANCAMENTO_PADRAO))
    except ValueError:
        return False
    hoje = dt.date.today()
    return ini <= hoje <= ini + dt.timedelta(days=7)


def reels_gta_meta(CAN, SHP, EDI, cp, log=print):
    """SHORTS O DIA TODO EM CADA CANAL (pedido dele, 09/nov: "pelo menos 30 por dia em cada canal"): das 6h às 23h,
    alternando GTA 6 e Galo, faz um reel 9:16 por vez com o assunto mais novo que o canal já coletou (na voz dele,
    clipes do YouTube, direto na fila de postagem). Meta: `shorts_dia` (30) por canal; no modo lançamento do GTA
    vale `reels_gta_dia` se for maior. `shorts_auto: false` desliga."""
    if not cp.get("shorts_auto", cp.get("reels_gta_auto", True)):
        return
    agora = dt.datetime.now()
    if not (6 <= agora.hour <= 23) or not tudo_parado(CAN, SHP, EDI):
        return
    import narrado_painel as NAR
    if NAR.rodando():
        return
    metas = {"gta": int(cp.get("shorts_dia", 30)), "galo": int(cp.get("shorts_dia_galo", cp.get("shorts_dia", 30)))}
    if modo_lancamento(cp):
        metas["gta"] = max(metas["gta"], int(cp.get("reels_gta_dia", 24)))
    base = NAR.pasta()
    praiz = base / "prontos"
    hoje = dt.date.today().isoformat()
    dia = praiz / hoje

    def _feitos():
        return len([p for p in dia.glob("*/completo.mp4")]) if dia.is_dir() else 0

    # espaço: o disco dele chegou a 5 GB; sem folga o short não roda (e o topo.mp4 de dias anteriores é cópia do completo)
    try:
        for d_ in praiz.iterdir():
            if d_.is_dir() and d_.name < hoje:
                for t_ in d_.glob("*/topo.mp4"):
                    t_.unlink(missing_ok=True)
        livre = shutil.disk_usage(str(base)).free / 1e9
    except OSError:
        livre = 99
    if livre < 4:
        avisa_1x("shorts-disco", f"💾 shorts parados: só {livre:.1f} GB livres. Apague vídeos antigos (E:\\DETTO) para voltar.", log, 120)
        return
    arq = base / "shorts_contagem.json"
    try:
        cont = json.loads(arq.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        cont = {}
    if cont.get("dia") != hoje:
        cont = {"dia": hoje, "gta": 0, "galo": 0, "falhas": {}, "pausa": {}}
    cont.setdefault("falhas", {})
    cont.setdefault("pausa", {})
    # CONFERE o short anterior: "ok" só dizia que o processo começou. Conta só se saiu um completo.mp4 novo.
    pend = cont.pop("pendente", None)
    if pend:
        if _feitos() > cont.get("n_antes", 0):
            cont[pend] = cont.get(pend, 0) + 1
            cont["falhas"][pend] = 0
        else:
            cont["falhas"][pend] = cont["falhas"].get(pend, 0) + 1
            motivo = next((l for l in reversed(NAR.PROC["log"]) if l.strip() and not l.startswith("   ")), "") or "sem registro"
            log(f"auto: short {pend} NÃO saiu ({cont['falhas'][pend]}x seguidas): {motivo[:200]}")
            if cont["falhas"][pend] >= 3:
                cont["pausa"][pend] = time.time() + 3600
                cont["falhas"][pend] = 0
                avisa_1x(f"shorts-{pend}", f"⚠ shorts do canal {pend} falharam 3x seguidas; pausa de 1 h. Último motivo: {motivo[:160]}", log, 60)
    falta = {k: metas[k] - cont.get(k, 0) for k in metas if metas[k] > 0 and cont["pausa"].get(k, 0) < time.time()}
    falta = {k: v for k, v in falta.items() if v > 0}
    try:
        arq.write_text(json.dumps(cont), encoding="utf-8")
    except OSError:
        pass
    if not falta:
        return
    canal = max(falta, key=lambda k: falta[k])          # o que está mais atrasado
    seg = int(cp.get("shorts_seg", cp.get("reels_gta_seg", 45)))
    if canal == "gta":
        d = {"tema": "gta", "fonte_canal": str(CAN.pasta("gta6")), "segundos": seg}
        # O JOGO JÁ SAIU (19/11): sem notícia/rumor. De cada 3 shorts: 2 da fila de TEMAS (curiosidade, humor, desafio)
        # e 1 HIGHLIGHT COMENTADO (jogo em cima + espaço da reação DELE embaixo, vai para Meu Drive\\DETTO\\Narrados)
        d["viral"] = True
        if cont.get("gta", 0) % 3 == 0 and cp.get("highlight_gta", True):
            d["highlight"] = True
            d["segundos"] = int(cp.get("highlight_seg", 35))
    else:
        d = {"tema": "futebol", "tela_cheia": True, "fonte_canal": str(CAN.pasta("noticias")), "segundos": seg}
    cont["n_antes"] = _feitos()
    r = NAR.acao("narrado_fazer", d)
    if r.get("ok"):
        cont["pendente"] = canal
    try:
        arq.write_text(json.dumps(cont), encoding="utf-8")
    except OSError:
        pass
    log(f"auto: short {canal} {cont.get(canal, 0)}/{metas[canal]} feitos hoje (começou: {'sim' if r.get('ok') else r.get('erro')})")


def narrados_meta(CAN, SHP, EDI, cp, drive_raiz, log=print):
    """NARRADOS VIRAIS (pedido dele, 09/nov): pelo menos `narrados_dia` (5) por dia, das 7h às 22h, com assunto viral
    (jogador do momento, possibilidade/opinião ou notícia quente), 1080x1920 com uma reação PROVISÓRIA dele embaixo
    (vídeo da pasta `Narrados\\reacoes` ou fotos de `Narrados\\fotos`) + o topo para ele regravar a reação,
    copiados para `Meu Drive\\DETTO\\Narrados`.
    28/nov (pedido dele): o automático VIRAL é desligado por padrão (`narrados_auto`, interruptor na aba Reagir) — ele quer
    aprovar o tema antes (Temas para aprovar → lista.txt). A LISTA dele (temas aprovados, roteiros, rankings) roda sempre."""
    sozinho = bool(cp.get("narrados_auto", False))
    agora = dt.datetime.now()
    import narrado_painel as NAR
    if NAR.rodando() or not (livre_para_prioridade(CAN, SHP, EDI) if NAR.prioridade() else tudo_parado(CAN, SHP, EDI)):
        return
    # a LISTA dele roda a qualquer hora; os 5 automáticos só das 7h às 22h
    if not (7 <= agora.hour <= 22) and not NAR.lista_linhas():
        return
    meta = int(cp.get("narrados_dia", 5))
    destino = NAR.destino()
    base = NAR.pasta()
    hoje = dt.date.today().isoformat()
    dia = base / "prontos" / hoje
    feitos = len(list(dia.glob("*/no_drive.txt"))) if dia.is_dir() else 0
    arq = base / "narrados_estado.json"
    try:
        est = json.loads(arq.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        est = {}
    if est.get("dia") != hoje:
        est = {"dia": hoje, "falhas": 0, "pausa": 0}
    if est.pop("pendente", False) and feitos <= est.get("n_antes", 0):
        est["falhas"] = est.get("falhas", 0) + 1
        est["falhou_da_lista"] = True
        motivo = next((l for l in reversed(NAR.PROC["log"]) if l.strip() and not l.startswith("   ")), "") or "sem registro"
        log(f"auto: narrado NÃO saiu ({est['falhas']}x): {motivo[:200]}")
        if est["falhas"] >= 3:
            est["pausa"] = time.time() + 3600
            est["falhas"] = 0
            avisa_1x("narrados-falha", f"⚠ narrados falharam 3x; pausa de 1 h. Último motivo: {motivo[:160]}", log, 60)
    elif feitos > est.get("n_antes", 0):
        est["falhas"] = 0
    try:
        livre = shutil.disk_usage(str(base)).free / 1e9
    except OSError:
        livre = 99
    # LISTA DELE: `Narrados\\lista.txt`, um assunto por linha, feita em sequência (vale além da meta de 5)
    lista_f = destino / "lista.txt"
    try:
        linhas = [l for l in lista_f.read_text(encoding="utf-8-sig").splitlines()]
    except OSError:
        linhas = []
    falhou = est.pop("falhou_da_lista", None)
    if falhou and est.get("da_lista", "").lstrip("!").strip().upper().startswith("RANKING") and \
            any("lance(s) para" in l_ for l_ in NAR.PROC["log"][-40:]):
        # ranking sem lances suficientes no YouTube: tentar de novo dá o mesmo resultado — sai da lista (o painel avisa)
        log(f"auto: ranking sem lances suficientes, tirei da lista: {est['da_lista'][:120]}")
        avisa_1x("ranking-sem-lances", f"⚠ ranking sem lances no YouTube (troque a busca): {est['da_lista'][:120]}", log, 60)
        est["da_lista"] = ""
    if falhou and est.get("da_lista"):
        linhas.insert(0, est["da_lista"])           # a tentativa falhou: o assunto volta para o topo
        est["da_lista"] = ""
        try:
            lista_f.write_text("\n".join(linhas) + "\n", encoding="utf-8")
        except OSError:
            pass
    pend_lista = [l for l in linhas if l.strip() and not l.strip().startswith("#")]
    if ((feitos >= meta or not sozinho) and not pend_lista) or est.get("pausa", 0) > time.time() or livre < 4:
        arq.write_text(json.dumps(est), encoding="utf-8")
        return
    est["n_antes"] = feitos
    d = {"drive": str(destino), "segundos": int(cp.get("narrados_seg", 55))}
    est["da_lista"] = ""
    if pend_lista:
        item = next((l.strip() for l in pend_lista if l.strip().startswith("!")), pend_lista[0].strip())   # prioridade primeiro
        est["da_lista"] = item
        item = item.lstrip("!").strip()
        dr = NAR.args_do_roteiro(item, CAN.pasta("gta6"))
        if dr:       # roteiro colado por ele: narra IGUAL e monta as cenas em cima (no formato que ele escolheu)
            d.update(dr)   # o short vai para a fila/canal E fica uma cópia no Drive (é por ela que o auto sabe que saiu)
        else:
            d["assunto"] = item
        resto = list(linhas)
        resto.remove(next(l for l in resto if l.strip() == est["da_lista"]))
        try:
            lista_f.write_text("\n".join(resto) + "\n", encoding="utf-8")
        except OSError:
            pass
    else:
        d["viral"] = True
    r = NAR.acao("narrado_fazer", d)
    if r.get("ok"):
        est["pendente"] = True
    arq.write_text(json.dumps(est), encoding="utf-8")
    log(f"auto: narrado {feitos}/{meta} no Drive hoje (começou: {'sim' if r.get('ok') else r.get('erro')})")


DOC = {"p": None}


def documentario_meta(CAN, SHP, EDI, cp, log=print):
    """DOCUMENTÁRIO DIÁRIO DO GTA 6 (10/nov, pedido dele): 1 por dia, 12+ min, ele narrando (narrado/documentario.py).
    Roda como a montagem do card GTA 6 (CAN.PESADO): enquanto isso canal, Shop, edição e shorts esperam.
    `doc_gta_auto: false` desliga; até 6 tentativas por dia (30 min entre elas); das 8h às 22h."""
    p = DOC["p"]
    if p is not None and p.poll() is None:
        return
    DOC["p"] = None
    agora = dt.datetime.now()
    pasta = CAN.pasta("gta6")
    # O ROTEIRO DELE primeiro (26/nov, card GTA 6 → Meu roteiro → Documentário): a qualquer hora, com o PC livre,
    # mesmo que o documentário automático do dia já tenha saído
    pend = sorted((pasta / "roteiros_doc").glob("*.txt")) if (pasta / "roteiros_doc").is_dir() else []
    if pend and tudo_parado(CAN, SHP, EDI):
        import narrado_painel as NAR
        if NAR.rodando():
            return
        usados = pasta / "roteiros_doc" / "usados"
        usados.mkdir(exist_ok=True)
        arq = usados / pend[0].name
        shutil.move(str(pend[0]), str(arq))
        exe, extra = CAN.py()
        logf = open(pasta / "documentario.log", "a", encoding="utf-8")
        logf.write(f"\n===== {agora:%d/%m %H:%M} documentário com o SEU roteiro ({arq.name}) =====\n")
        logf.flush()
        proc = subprocess.Popen([exe, "-u", str(Path(__file__).resolve().parent.parent / "narrado" / "documentario.py"),
                                 "--pasta", str(pasta), "--texto-arquivo", str(arq)], stdout=logf, stderr=subprocess.STDOUT,
                                cwd=str(Path(__file__).resolve().parent.parent.parent),
                                env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1"}, **extra)
        DOC["p"] = proc
        CAN.PESADO.update(id="gta6", p=proc, o_que="documentário com o seu roteiro")
        log(f"auto: documentário com o SEU roteiro começou ({arq.name})")
        return
    if not cp.get("doc_gta_auto", True) or not (8 <= agora.hour <= 22) or not tudo_parado(CAN, SHP, EDI):
        return
    import narrado_painel as NAR
    if NAR.rodando():
        return
    hoje = dt.date.today().isoformat()
    try:
        if (pasta / "documentario_feito.txt").read_text(encoding="utf-8").strip() == hoje:
            return
    except OSError:
        pass
    est_f = pasta / "documentario_estado.json"
    try:
        est = json.loads(est_f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        est = {}
    if est.get("dia") != hoje:
        est = {"dia": hoje, "tentativas": 0}
    if est["tentativas"] >= 6:
        return
    if time.time() - est.get("ultima", 0) < 1800:  # 30 min entre tentativas (IA sem cota volta sozinha)
        return
    est["tentativas"] += 1
    est["ultima"] = time.time()
    est_f.write_text(json.dumps(est), encoding="utf-8")
    exe, extra = CAN.py()
    logf = open(pasta / "documentario.log", "a", encoding="utf-8")
    logf.write(f"\n===== {agora:%d/%m %H:%M} documentário (tentativa {est['tentativas']}) =====\n")
    logf.flush()
    proc = subprocess.Popen([exe, "-u", str(Path(__file__).resolve().parent.parent / "narrado" / "documentario.py"),
                             "--pasta", str(pasta)], stdout=logf, stderr=subprocess.STDOUT,
                            cwd=str(Path(__file__).resolve().parent.parent.parent),
                            env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1"}, **extra)
    DOC["p"] = proc
    CAN.PESADO.update(id="gta6", p=proc, o_que="documentário do dia")
    log(f"auto: documentário do GTA 6 começou (tentativa {est['tentativas']}; registro em {pasta / 'documentario.log'})")


ESTUDOS = {"p": None, "depois": 0.0}


def estudos_meta(CAN, SHP, EDI, cp, log=print):
    """ESTUDOS EM ÁUDIO (29/nov, pedido dele): roteiro de estudo no Drive (`DETTO\\Estudos\\roteiros`) → podcast em
    2 vozes (estudos/podcast.py) → MP3 em `Apostilas em áudio`. Um roteiro por vez, só com o PC livre (depois dos
    vídeos), a qualquer hora. `estudos_auto: false` desliga. VoiceStudio fechado (código 3) → tenta de novo em 10 min;
    esperando há mais de 6 h (código 4, 05/dez: a voz é sempre a dele no VoiceStudio) → avisa no celular a cada 3 h."""
    p = ESTUDOS["p"]
    if p is not None and p.poll() is None:
        return
    if p is not None:
        rc = p.returncode
        ESTUDOS["p"] = None
        ESTUDOS["depois"] = time.time() + (600 if rc in (3, 4) else 1800 if rc else 0)
        if rc == 4:
            avisa_1x("estudos-vs", "🎙 abra o VoiceStudio: tem áudio de estudo esperando a sua voz", log, 180)
        if rc == 1:
            avisa_1x("estudos-falha", "⚠ áudio de estudo falhou (motivo em <DETTO>\\estudos\\estudos.log)", log, 180)
    if not cp.get("estudos_auto", True) or time.time() < ESTUDOS["depois"] or not tudo_parado(CAN, SHP, EDI):
        return
    try:
        import narrado_painel as NAR
        if NAR.rodando():
            return
    except Exception:  # noqa: BLE001
        pass
    sys.path.insert(0, str(TOOLS / "estudos"))
    import podcast as POD
    ps = POD.pastas()
    if not ps or not POD.fila(ps):
        ESTUDOS["depois"] = time.time() + 600
        return
    exe, extra = CAN.py()
    logd = POD.raiz_detto() / "estudos"
    logd.mkdir(parents=True, exist_ok=True)
    logf = open(logd / "estudos.log", "a", encoding="utf-8")
    logf.write(f"\n===== {dt.datetime.now():%d/%m %H:%M} áudio de estudo =====\n")
    logf.flush()
    proc = subprocess.Popen([exe, "-u", str(TOOLS / "estudos" / "podcast.py")], stdout=logf, stderr=subprocess.STDOUT,
                            cwd=str(PONTE), env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1"},
                            **extra)
    ESTUDOS["p"] = proc
    CAN.PESADO.update(id=None, p=proc, o_que="áudio de estudo")   # id None: não é canal; os outros esperam
    log("auto: áudio de estudo começou (registro em <DETTO>\\estudos\\estudos.log)")


REELS_LINK = {"p": None, "depois": 0.0}


def reels_link_meta(CAN, SHP, EDI, cp, log=print):
    """REELS DE LINK (05/dez, pedido dele): link novo em <DETTO>\\reels_link\\links.txt (ou no Drive) → reel com o
    vídeo em cima e a reação dele embaixo → fila do Instagram (Reels TESTE; sem vaga vai pro Drive com aviso).
    A cada 10 min, só com o PC livre. `reels_link_auto: false` desliga."""
    p = REELS_LINK["p"]
    if p is not None and p.poll() is None:
        return
    if p is not None:
        REELS_LINK["p"] = None
        if p.returncode:
            avisa_1x("reels-link-falha", "⚠ reels de link falharam (motivo em <DETTO>\\reels_link\\reels_link.log)", log, 180)
    if not cp.get("reels_link_auto", True) or time.time() < REELS_LINK["depois"] or not tudo_parado(CAN, SHP, EDI):
        return
    REELS_LINK["depois"] = time.time() + 600
    sys.path.insert(0, str(TOOLS / "reels"))
    import reels_link as RL
    base, cfg = RL.prepara()
    if not cfg.get("ligado", True):
        return
    from reels import chave_link
    feitos = RL.le_json(base / "feitos.json", {})
    def falta(u):
        f = feitos.get(chave_link(u)) or {}
        return f.get("status") not in ("na_fila", "pronto", "reprovado") and int(f.get("tentativas") or 0) < 3
    if not cfg.get("ler_direct") and not any(falta(u) for u in RL.links_dos_arquivos(base)):
        return   # nada novo: nem abre o processo
    exe, extra = CAN.py()
    logf = open(base / "reels_link.saida.log", "a", encoding="utf-8")
    proc = subprocess.Popen([exe, "-u", str(TOOLS / "reels" / "reels_link.py")], stdout=logf, stderr=subprocess.STDOUT,
                            cwd=str(PONTE), env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1"},
                            **extra)
    REELS_LINK["p"] = proc
    CAN.PESADO.update(id=None, p=proc, o_que="reels de link")
    log("auto: reels de link começaram (registro em <DETTO>\\reels_link\\reels_link.log)")


def laco(CAN, SHP, EDI, versao, drive_raiz, detto, cfg_painel, reinicia, log=print):
    """roda para sempre na thread do painel; qualquer erro só vai para o registro"""
    ult_status = ult_upd = ult_shop = ult_gta = 0.0
    time.sleep(20)
    while True:
        try:
            acompanha_rodadas(CAN)
            cp = cfg_painel() or {}
            t = time.time()
            if t - ult_status >= 300:
                ult_status = t
                s = monta_status(CAN, SHP, EDI, versao)
                grava_status(s, pasta_status(drive_raiz(), detto()))
                confere_alertas(s, cp, log)
            if t - ult_shop >= 120 and cp.get("shop_auto", True):
                ult_shop = t
                shop_meta(CAN, SHP, EDI, cp, log)
            if t - ult_gta >= 150:
                ult_gta = t
                documentario_meta(CAN, SHP, EDI, cp, log)
                narrados_meta(CAN, SHP, EDI, cp, drive_raiz, log)
                reels_gta_meta(CAN, SHP, EDI, cp, log)
                estudos_meta(CAN, SHP, EDI, cp, log)
                reels_link_meta(CAN, SHP, EDI, cp, log)
            if cp.get("auto_atualizar", True) and t - ult_upd >= 1800:
                ult_upd = t
                if atualiza_se_preciso(CAN, SHP, EDI, log):
                    time.sleep(3)
                    reinicia()
                    return
        except Exception as e:   # noqa: BLE001
            log(f"auto: erro no laço ({str(e)[:160]})")
        time.sleep(30)
