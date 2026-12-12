#!/usr/bin/env python3
"""TEMAS PARA REAGIR — o pauteiro da aba Reagir (28/nov, pedido dele).

Ele mandou 4 vídeos-modelo e quer TEMAS assim — mas NADA vira vídeo sozinho: o fluxo é
    gerar temas → ele APROVA no painel → o vídeo é feito → ele revisa e grava a reação.

Fila: `<Meu Drive>\\DETTO\\Narrados\\temas_reagir.json`
    {"temas": [{id, titulo, categoria, gancho, por_que, origem, status, busca, n, texto, clip, legenda, criado}],
     "modelos": [{link, titulo, formato, como_e, gancho, por_que, views}], "usados": [...]}
OS MODELOS (abertos aqui com o yt-dlp em 28/nov, quadros e fala conferidos):
  · @manoelpdg "NICO PAZ, O NOVO ZIDANE" (60 s, 130 mil curtidas): lances de UM jogador em cima, frase-hype na tela, ele
    reagindo embaixo (~25%) — áudio da transmissão, sem narração.
  · @dineyreels "NEYMAR PRIME ESTÁ VOLTANDO" (78 s): o MESMO layout, narrado (~270 palavras, 1 frase por lance:
    "repare que...", "na jogada seguinte se vingou com uma caneta") e legenda palavra a palavra — é o narrado do Reagir.
  · o DELE, "NA GAVETA 🤣🤣" (10,6 s, 55 mil curtidas): o começo dele fazendo cara + texto "Filho, quando estiver jogando
    bola tenta acertar seu maior alvo" → "Eu:" + clipe de futsal (o menino acerta a bola no goleiro). É o reels automático.
categoria: reacao (notícia/polêmica/hype de jogador → narrado de sempre) | ranking (lances do YouTube em contagem
           regressiva) | meme (texto + clipe engraçado → reels automático com um começo dele, `reels.py --clip`)
status: pendente → aprovado (lista.txt dos narrados, ou pedido de reels para o meme) | descartado

    python tools\\narrado\\temas_reagir.py --gerar [--n 10] [--modelo <link> ...]
    python tools\\narrado\\temas_reagir.py --ranking "Os 10 golaços do Brasileirão 2026 | golaço brasileirão 2026 | 10" --pasta X

Os FATOS vêm só do material (portais, títulos do YouTube, os vídeos que ele mandou): a IA não pode inventar
placar, transferência nem frase. Lance de TRANSMISSÃO de jogo leva Content ID no YouTube — o ranking vai só para
o Drive, para ele decidir onde posta (Instagram/TikTok costumam aceitar; YouTube costuma bloquear).
"""
import argparse
import datetime as dt
import json
import re
import subprocess
import sys
import time
import unicodedata
import urllib.parse
from pathlib import Path

AQUI = Path(__file__).resolve().parent
TOOLS = AQUI.parent
for _p in (AQUI, TOOLS, TOOLS / "reels", TOOLS / "canal", TOOLS / "viral", TOOLS / "shop"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

CATEGORIAS = ("reacao", "ranking", "meme")
BUSCAS_YT = ("atlético mineiro galo", "brasileirão 2026 polêmica", "futebol brasileiro viral",
             "golaço brasileirão 2026", "libertadores 2026")
# assunto pesado: não vira tema de reação (nem com IA, nem sem)
SENSIVEL = re.compile(r"\b(assedi|agress|violencia|preso|presa|prisao|morre|morte|morto|falece|acidente|abuso|estupr|crianca|"
                      r"policia|baleado|esfaque|luto|velorio|tragedia|racis|injuria|ameac)")
# título que NÃO é um lance só (compilado, ranking de outro canal, react, jogo inteiro)
NAO_E_LANCE = ("top ", "top10", "ranking", "melhores", "todos os gols", "compilado", "compilacao", "react", "reagindo",
               "reacao", "ao vivo", "live", "melhores momentos", "highlights", "resumo", "gols da rodada", "jogo completo",
               "podcast", "entrevista", "coletiva", "analise", "debate", "mais bonitos", "mais bonito", " vs ", "pes ", "fifa ",
               "efootball", "fc 2", "fc2", "gameplay", "aovivo", " e outro", "todos os", "comentamos", "corte")
INGLES = {"the", "and", "goal", "wins", "with", "from", "their", "victory", "stunner", "way", "into", "against", "by", "great",
          "round", "scores", "amazing"}


def log(m):
    print(f"{dt.datetime.now():%H:%M} {m}", flush=True)


def norm(t):
    return unicodedata.normalize("NFKD", (t or "").lower()).encode("ascii", "ignore").decode()


def _le(f, padrao):
    try:
        return json.loads(Path(f).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return padrao


def _grava(f, d):
    f = Path(f)
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(f)


def fila_arq(destino):
    return Path(destino) / "temas_reagir.json"


def le(destino):
    d = _le(fila_arq(destino), {})
    d.setdefault("temas", [])
    d.setdefault("modelos", [])
    d.setdefault("usados", [])
    return d


# ------------------------------------------------------------------ 1) o material (o que está em alta hoje)
def material_portais(log=log):
    try:
        import viral as V
    except Exception as e:   # noqa: BLE001
        log(f"   portais: {str(e)[:80]}")
        return []
    out = []
    # SÓ OS FEEDS DE ESPORTE: no 1º teste com os portais de verdade (28/nov) o G1/CNN geral trouxe "técnico preso após
    # mortes em hospital" e "foragido que usou criança como escudo" como tema de reação
    for url in [f for f in getattr(V, "FEEDS", []) if "ge.globo" in f or "esporte" in f]:
        try:
            itens = V._itens_do_feed(url)
        except Exception:   # noqa: BLE001
            continue
        for it in itens[:40]:
            tit = it[0] if isinstance(it, (tuple, list)) else (it.get("titulo") if isinstance(it, dict) else "")
            n = norm(tit)
            if not tit or any(f in n for f in getattr(V, "FRIAS", [])) or any(p in n for p in getattr(V, "PROIBIDO", [])) \
                    or SENSIVEL.search(n):
                continue
            peso = sum(1 for q in getattr(V, "QUENTES", []) if q in n) + (2 if "atletico" in n or "galo" in n else 0)
            out.append({"origem": "portal", "texto": tit[:200], "peso": peso})
    out.sort(key=lambda x: -x["peso"])
    return out[:45]


def material_youtube(log=log):
    from reels import ytdlp
    out = []
    for q in BUSCAS_YT:
        try:
            r = ytdlp(["--flat-playlist", "--dump-json", "--playlist-end", "10", "https://www.youtube.com/results?search_query="
                       + urllib.parse.quote(q) + "&sp=CAI%253D"], timeout=120)
        except Exception as e:   # noqa: BLE001
            log(f"   youtube '{q}': {str(e)[:80]}")
            continue
        for ln in (r.stdout or "").splitlines():
            try:
                v = json.loads(ln)
            except ValueError:
                continue
            if v.get("title"):
                out.append({"origem": f"youtube {v.get('channel') or ''}".strip(), "texto": v["title"][:160],
                            "peso": int(v.get("view_count") or 0) // 1000})
    out.sort(key=lambda x: -x["peso"])
    return out[:30]


def material_dele(log=log):
    """os posts DELE que mais renderam (views do Instagram que o painel já guarda) — o que já funcionou com o público dele"""
    try:
        import narrado as N
        base = N.raiz() / "postar" / "postados"
    except Exception:   # noqa: BLE001
        return []
    achados = []
    for f in list(base.glob("*/*.json"))[-400:] if base.is_dir() else []:
        d = _le(f, {})
        v = int(d.get("views") or 0)
        nome = str(d.get("legenda") or d.get("titulo") or d.get("video") or f.stem).split("\n")[0][:120]
        if v > 0 and nome:
            achados.append({"origem": "post SEU", "texto": nome, "peso": v})
    achados.sort(key=lambda x: -x["peso"])
    return [{**a, "texto": f"{a['texto']} ({a['peso']} views)"} for a in achados[:8]]


# ------------------------------------------------------------------ 2) os vídeos-modelo que ele manda
PEDIDO_MODELO = """Você analisa um vídeo curto (Reels/TikTok/Shorts) de futebol que o dono de um perfil (@detto.galo, atleticano
de BH, faz vídeos REAGINDO a notícias) mandou como MODELO. Diga o FORMATO, não os fatos.
Dados do vídeo: {dados}

Responda SÓ JSON: {{"formato":"reacao|ranking|meme|outro","como_e":"1-2 frases: o que aparece na tela, quem fala, ritmo, texto na tela",
"gancho":"a frase/ideia dos 2 primeiros segundos","por_que":"por que viralizou (1 frase)","assunto":"o assunto do vídeo em 6 palavras"}}"""


def analisa_modelo(url, pasta, log=log):
    """título/descrição/views (yt-dlp) + a fala (whisper) + o vídeo para a IA olhar (Gemini assiste; sem ele, quadros
    para as IAs grátis que enxergam). Instagram costuma pedir login: o cookies.txt da pasta dos reels é usado."""
    from reels import baixa, gemini_json, video_pequeno, parte_video, ytdlp
    pasta = Path(pasta)
    tmp = pasta / "modelos_tmp"
    info, arq = {}, None
    try:
        import narrado as N
        ck = N.raiz() / "reels" / "cookies.txt"
    except Exception:   # noqa: BLE001
        ck = None
    try:
        arq, info = baixa(url, tmp, txt=ck if ck and ck.exists() else None, timeout=300)
        info = info if isinstance(info, dict) else {}
    except Exception as e:   # noqa: BLE001
        log(f"   modelo não baixou ({str(e)[:90]})")
        arq = None
    if not info:
        try:
            r = ytdlp(["--skip-download", "--dump-json", url], timeout=120)
            info = json.loads((r.stdout or "").strip().splitlines()[-1])
        except Exception:   # noqa: BLE001
            info = {}
    if not info and not arq:
        log(f"   ⚠ o link NÃO abriu ({url}) — Instagram costuma pedir login: ponha o cookies.txt em reels\\")
        return {"link": url, "titulo": "", "formato": "?", "como_e": "o link não abriu (login do Instagram?)", "erro": True}
    fala = ""
    if arq:
        try:
            from transcrever import transcrever
            ps = transcrever(str(arq), "base", "cpu", idioma=None)
            ps = ps[0] if isinstance(ps, tuple) else ps
            fala = " ".join(p["w"] for p in ps)[:1200]
        except Exception as e:   # noqa: BLE001
            log(f"   sem a fala do modelo ({str(e)[:70]})")
    dados = (f"título: {(info.get('title') or '')[:150]} | legenda: {(info.get('description') or '')[:400]} | "
             f"{info.get('view_count', '?')} views, {info.get('like_count', '?')} curtidas, {int(info.get('duration') or 0)} s | "
             f"perfil: {info.get('uploader') or info.get('channel') or '?'}" + (f" | FALA: {fala}" if fala else ""))
    partes = [{"text": PEDIDO_MODELO.format(dados=dados)}]
    peq = video_pequeno(arq, tmp / "peq.mp4", segundos=40) if arq else None
    if peq:
        partes.append(parte_video(peq))
    d = gemini_json(partes, temperatura=0.4) or {}
    for f in (arq, peq):
        try:
            if f:
                Path(f).unlink(missing_ok=True)
        except OSError:
            pass
    m = {"link": url, "titulo": (info.get("title") or info.get("description") or "")[:120],
         "views": int(info.get("view_count") or 0), "formato": str(d.get("formato") or "?")[:20],
         "como_e": str(d.get("como_e") or "")[:300], "gancho": str(d.get("gancho") or "")[:160],
         "por_que": str(d.get("por_que") or "")[:200], "assunto": str(d.get("assunto") or "")[:80]}
    log(f"   modelo lido: {m['formato']} — {m['como_e'][:90] or m['titulo'][:90]}")
    return m


def chave_link(url):
    m = re.search(r"instagram\.com/(?:p|reel|reels|tv)/([\w-]+)", url) or re.search(r"(?:v=|youtu\.be/|shorts/)([\w-]{11})", url) \
        or re.search(r"tiktok\.com/.*/video/(\d+)", url)
    return m.group(1) if m else url.strip().rstrip("/")


# ------------------------------------------------------------------ 3) a IA transforma tudo em temas
PEDIDO = """Você é o pauteiro do @detto.galo (Instagram/TikTok/YouTube): atleticano de BH que grava a própria REAÇÃO
embaixo de um vídeo narrado (conteúdo em cima, ele reagindo embaixo). Hoje é {hoje}. Crie {n} TEMAS de vídeo.

OS 3 FORMATOS ("categoria"):
- "reacao": notícia/polêmica/curiosidade do futebol que dá vontade de opinar (o Galo primeiro, depois o que está bombando no
  Brasil). "titulo" = o assunto com o FATO concreto (nome, número). É narrado e ele reage.
- "ranking": contagem regressiva de LANCES em vídeo ("Os 10 golaços mais bonitos do Brasileirão 2026", "5 defesas absurdas do
  Everson", "os dribles mais humilhantes da Libertadores"). "busca" = o que pesquisar no YouTube para achar CADA lance sozinho
  (ex.: "golaço brasileirão 2026"), "n" = 5 a 10.
- "meme": reels de 8-15 s no formato do viral DELE "NA GAVETA" (55 mil curtidas): um começo dele fazendo cara + "texto" na tela
  (a expectativa: conselho de pai/técnico/mãe, "quando o professor disse...") → um CLIPE engraçado real de futebol/futsal/várzea
  que quebra a expectativa. "texto" = a frase da tela (até 90 letras, entre aspas se for fala de alguém); "busca" = o que
  pesquisar no YouTube Shorts para achar ESSE clipe (ex.: "chute na cara do goleiro futsal"); "legenda" = 2-4 palavras + emoji
  ("NA GAVETA 🤣🤣"). O "titulo" resume a piada.
Faça a mistura: cerca de metade "reacao", 1/4 "ranking", 1/4 "meme" — a menos que os MODELOS do dono puxem para um formato.
"reacao" inclui o HYPE de jogador dos modelos ("NICO PAZ, O NOVO ZIDANE", "NEYMAR PRIME ESTÁ VOLTANDO"): título curto em
caixa alta, uma comparação ou uma volta, sobre jogador que está em alta no material.

REGRAS:
- FATOS só do MATERIAL abaixo (portais, vídeos, posts dele). NUNCA invente placar, contratação, frase, lesão ou número.
  Boato vira "RUMOR: ..." no título. Ranking não cita lance específico (os lances vêm da busca).
- "gancho": a 1ª frase falada (até 12 palavras), forte, com pergunta ou número, sem "fala galera".
- "fato" (reacao): a manchete/título EXATO do material em que o tema se apoia — é o que o vídeo pode afirmar.
- "por_que": 1 frase — por que isso vai dar view AGORA (o que está em alta, o que o público dele já mostrou que gosta).
- Os MODELOS mandam no estilo: copie o TIPO de assunto, o jeito do gancho e o formato, NÃO o texto deles.
- Nada de tragédia, crime, violência, assédio ou vida pessoal/família de jogador. Nada de ofensa a torcida rival (zoeira sim, ódio não).
- Não repita: {usados}

MODELOS DO DONO (o que ele quer parecido):
{modelos}

MATERIAL:
{material}

Responda SÓ JSON: {{"temas":[{{"categoria":"reacao","titulo":"...","gancho":"...","fato":"...","por_que":"...","origem":"portal/youtube/post seu/modelo",
"busca":"(ranking e meme)","n":10,"texto":"(só meme)","legenda":"(só meme)"}}]}}"""


def _id(t):
    return re.sub(r"[^a-z0-9]+", "-", norm(t))[:40].strip("-") + "-" + format(int(time.time() * 1000) % 100000, "05d")


def _limpa_tema(t):
    if not isinstance(t, dict):
        return None
    cat = str(t.get("categoria") or "reacao").lower().strip()
    cat = {"reação": "reacao", "reaction": "reacao", "top": "ranking", "lances": "ranking", "esquete": "meme",
           "sketch": "meme"}.get(cat, cat)
    if cat not in CATEGORIAS:
        cat = "reacao"
    tit = " ".join(str(t.get("titulo") or t.get("tema") or "").split())[:120]
    if len(tit) < 6:
        return None
    if SENSIVEL.search(norm(tit)):
        return None
    try:
        import viral as V
        if any(p in norm(tit) for p in getattr(V, "PROIBIDO", [])):
            return None
    except Exception:   # noqa: BLE001
        pass
    out = {"id": _id(tit), "titulo": tit, "categoria": cat, "gancho": " ".join(str(t.get("gancho") or "").split())[:140],
           "por_que": " ".join(str(t.get("por_que") or "").split())[:200], "origem": str(t.get("origem") or "")[:40],
           "fato": " ".join(str(t.get("fato") or "").split())[:220],
           "status": "pendente", "criado": dt.datetime.now().isoformat(timespec="minutes")}
    if cat == "ranking":
        out["busca"] = " ".join(str(t.get("busca") or tit).split())[:80]
        try:
            out["n"] = max(3, min(10, int(t.get("n") or 10)))
        except (TypeError, ValueError):
            out["n"] = 10
    if cat == "meme":
        out["texto"] = " ".join(str(t.get("texto") or "").split())[:110]
        out["busca"] = " ".join(str(t.get("busca") or "").split())[:80]
        out["legenda"] = " ".join(str(t.get("legenda") or "").split())[:120]
        if not out["texto"] or not out["busca"]:
            return None
    return out


def temas_sem_ia(material, n, usados):
    """SEM NENHUMA IA: as manchetes quentes viram reação (o fato é a própria manchete) + rankings genéricos de lance.
    Esquete sem IA não sai (piada de modelo pronto seria pior que nada)."""
    us = {norm(u) for u in usados}
    out = []
    for m in material:
        if m["origem"] == "portal" and norm(m["texto"]) not in us and len(out) < max(1, n - 2):
            out.append({"categoria": "reacao", "titulo": m["texto"], "fato": m["texto"], "gancho": "", "por_que": "está nos portais agora",
                        "origem": "portal"})
    ano = dt.date.today().year
    for tit, busca in ((f"Os 10 golaços mais bonitos do Brasileirão {ano}", f"golaço brasileirão {ano}"),
                       (f"Os 5 gols mais bonitos do Galo em {ano}", f"golaço atlético mineiro {ano}"),
                       (f"As 5 defesas mais absurdas do Brasileirão {ano}", f"defesa incrível brasileirão {ano}")):
        if norm(tit) not in us and len(out) < n:
            out.append({"categoria": "ranking", "titulo": tit, "busca": busca, "n": 10 if "10" in tit else 5,
                        "por_que": "ranking de lance é o formato que você mandou", "origem": "modelo"})
    return [t for t in (_limpa_tema(x) for x in out) if t]


def gera(destino, n=10, links=(), log=log):
    """lê os vídeos-modelo novos, junta o material do dia e põe N temas PENDENTES na fila (nada vira vídeo sem ele aprovar)"""
    from reels import gemini_json
    fila = le(destino)
    ja = {chave_link(m["link"]) for m in fila["modelos"]}
    for url in links:
        url = url.strip()
        if not url or chave_link(url) in ja:
            continue
        log(f"lendo o vídeo-modelo: {url}")
        fila["modelos"].append(analisa_modelo(url, destino, log))
        ja.add(chave_link(url))
        _grava(fila_arq(destino), fila)
    log("juntando o que está em alta (portais, YouTube, os seus posts que mais renderam)...")
    material = material_dele(log) + material_portais(log) + material_youtube(log)
    log(f"   {len(material)} itens de material")
    usados = fila["usados"][-60:] + [t["titulo"] for t in fila["temas"][-60:]]
    modelos = "\n".join(f"- [{m.get('formato')}] {m.get('titulo') or m['link']} — {m.get('como_e', '')} gancho: {m.get('gancho', '')} "
                        f"({m.get('views', 0)} views; {m.get('por_que', '')})" for m in fila["modelos"][-8:] if not m.get("erro")) or "nenhum lido"
    mat = "\n".join(f"- [{m['origem']}] {m['texto']}" for m in material)[:12000]
    d = gemini_json([{"text": PEDIDO.format(hoje=dt.date.today().strftime("%d/%m/%Y"), n=n, usados="; ".join(usados) or "nada",
                                            modelos=modelos, material=mat or "(nada — use só temas de ranking/meme atemporais)")}],
                    temperatura=0.85) or {}
    novos = [t for t in (_limpa_tema(x) for x in (d.get("temas") or [])) if t]
    if not novos:
        log("⚠ nenhuma IA devolveu temas: fiz temas sem IA (manchetes reais + rankings de lance)")
        novos = temas_sem_ia(material, n, usados)
    vistos = {norm(t["titulo"]) for t in fila["temas"]}
    novos = [t for t in novos if norm(t["titulo"]) not in vistos][:n]
    clipes_dos_memes(novos, log)
    fila = le(destino)       # relê: ele pode ter aprovado algo enquanto eu pesquisava
    fila["temas"] = (novos + fila["temas"])[:150]
    fila["atualizado"] = dt.datetime.now().isoformat(timespec="minutes")
    _grava(fila_arq(destino), fila)
    log(f"PRONTO: {len(novos)} tema(s) para você aprovar")
    return novos


def acha_clipe_meme(busca, log=log, usados=()):
    """o clipe engraçado do meme: Shorts de até 60 s da busca, o mais visto que ainda não usei"""
    from reels import ytdlp
    cands = []
    # RELEVÂNCIA (testado 28/nov): só pelas views vinha "Nike Football: Cristiano Ronaldo Free Kick" para "chutão para fora do
    # estádio". O título tem de ter ao menos uma palavra forte da busca (pelo começo: "bolada" casa com "bola")
    fortes = [w[:5] for w in norm(busca).split() if len(w) >= 4 and w not in ("para", "com", "que", "cara", "shorts")]
    # a busca do YouTube não filtra Shorts pelo "#shorts" (testado: "furada bizarra várzea #shorts" trouxe só vídeo longo),
    # então tento 3 jeitos e fico com o que tem até 60 s
    for q in (f"{busca} shorts", busca, " ".join(busca.split()[:3]) + " engraçado"):
        try:
            r = ytdlp(["--flat-playlist", "--dump-json", f"ytsearch20:{q}"], timeout=120)
        except Exception as e:   # noqa: BLE001
            log(f"   clipe do meme '{q}': {str(e)[:80]}")
            continue
        for ln in (r.stdout or "").splitlines():
            try:
                v = json.loads(ln)
            except ValueError:
                continue
            d = v.get("duration") or 0
            url = f"https://www.youtube.com/shorts/{v.get('id')}"
            nt = f" {norm(v.get('title') or '')} "
            if not v.get("id") or not (3 <= d <= 60) or url in usados or \
                    any(x in nt for x in ("react", "reagindo", "compilado", "top ", " ao vivo", "aovivo", "fifa", " pes ", "efootball",
                                           "gameplay", " fc 2", "roblox", "minecraft")):
                continue
            casa = sum(1 for f in fortes if any(w.startswith(f[:4]) for w in nt.split()))
            if fortes and not casa:
                continue
            cands.append({"url": url, "titulo": (v.get("title") or "")[:100], "views": int(v.get("view_count") or 0), "casa": casa})
        if cands:
            break
    cands.sort(key=lambda x: (-x["casa"], -x["views"]))
    return cands[0] if cands else None


def clipes_dos_memes(temas, log=log):
    """já acha o clipe de cada meme na hora de gerar: ele vê o clipe ANTES de aprovar (e troca o link se não gostar)"""
    usados = set()
    for t in temas:
        if t["categoria"] != "meme" or t.get("clip"):
            continue
        c = acha_clipe_meme(t["busca"], log, usados)
        if c:
            t.update(clip=c["url"], clip_titulo=c["titulo"])
            usados.add(c["url"])
        else:
            log(f"   ⚠ meme sem clipe por enquanto ({t['busca']}): cole um link no tema antes de aprovar")


def pedido_do_meme(t):
    """o que o painel manda ao reels.py: o clipe, o texto da tela e a legenda (o começo dele o reels escolhe)"""
    return {"url": t.get("clip", ""), "modo": "novo", "texto": t.get("texto", ""), "legenda": t.get("legenda") or t["titulo"]}


# ------------------------------------------------------------------ 4) ele aprova
def linha_da_lista(t):
    """o que entra na lista.txt dos narrados (o auto faz em sequência)"""
    if t["categoria"] == "ranking":
        return f"RANKING: {t['titulo']} | {t.get('busca') or t['titulo']} | {int(t.get('n') or 10)}"
    # o FATO (a manchete de onde o tema saiu) vai junto: é o material que o narrado pode afirmar
    return (t["titulo"] + (f" — fato: {t['fato']}" if t.get("fato") and norm(t["fato"]) != norm(t["titulo"]) else "")
            + (f" (gancho: {t['gancho']})" if t.get("gancho") else ""))


def aprova(destino, tid, titulo=None, busca=None, n=None, texto=None, clip=None):
    fila = le(destino)
    t = next((x for x in fila["temas"] if x["id"] == tid), None)
    if not t:
        return None, "não achei esse tema (a lista mudou?)"
    if titulo and len(titulo.strip()) >= 6:
        t["titulo"] = " ".join(titulo.split())[:120]
    if busca and t["categoria"] == "ranking":
        t["busca"] = " ".join(busca.split())[:80]
    if n and t["categoria"] == "ranking":
        t["n"] = max(3, min(10, int(n)))
    if t["categoria"] == "meme":
        if texto and texto.strip():
            t["texto"] = " ".join(texto.split())[:110]
        if clip and re.match(r"https?://\S+$", clip.strip()):
            t["clip"] = clip.strip()
        if not t.get("clip"):
            achado = acha_clipe_meme(t.get("busca") or t["titulo"])
            if not achado:
                return None, "não achei um clipe para esse meme — cole o link do clipe no campo e aprove de novo"
            t.update(clip=achado["url"], clip_titulo=achado["titulo"])
    t["status"] = "aprovado"
    t["aprovado_em"] = dt.datetime.now().isoformat(timespec="minutes")
    linha = None if t["categoria"] == "meme" else linha_da_lista(t)
    if linha:
        t["linha"] = linha
    fila["usados"] = (fila["usados"] + [t["titulo"]])[-200:]
    _grava(fila_arq(destino), fila)
    return t, linha


def muda_status(destino, tid, status):
    fila = le(destino)
    t = next((x for x in fila["temas"] if x["id"] == tid), None)
    if not t:
        return False
    t["status"] = status
    if status == "descartado":
        fila["usados"] = (fila["usados"] + [t["titulo"]])[-200:]
    _grava(fila_arq(destino), fila)
    return True


# ------------------------------------------------------------------ 5) RANKING de lances (contagem regressiva)
VERBOS = {"marca", "contra", "para", "pelo", "pela", "depois", "abre", "placar", "empata", "quarto", "terceiro", "segundo",
          "primeiro", "acerta", "manda", "chuta", "veja", "vitoria", "derrota", "time", "goleiro", "atacante", "camisa"}


TIMES = {"flamengo", "palmeiras", "corinthians", "atletico", "athletico", "cruzeiro", "gremio", "internacional", "vasco", "botafogo",
         "fluminense", "santos", "bahia", "fortaleza", "vitoria", "sport", "ceara", "juventude", "mirassol", "bragantino", "paulo",
         "mengao", "timao", "verdao", "colorado", "tricolor", "paranaense", "mineiro", "maracana", "mineirao", "arena", "allianz",
         "estadio", "brasileirao", "rodada"}


def _parecido(a, b):
    """1 = o mesmo lance. Dois títulos com o MESMO nome (2 palavras fortes iguais: "Matheus Pereira") são o mesmo gol postado
    por canais diferentes (testado: o gol de falta do Matheus Pereira veio 3 vezes)"""
    sa = {w for w in re.split(r"[^a-z0-9]+", norm(a)) if len(w) > 3}
    sb = {w for w in re.split(r"[^a-z0-9]+", norm(b)) if len(w) > 3}
    if not sa or not sb:
        return 0
    # nome de TIME não conta: dois golaços diferentes do mesmo jogo (Athletico x Flamengo) têm os dois times no título
    if len({w for w in sa & sb if len(w) >= 5 and w not in GENERICOS and w not in VERBOS and w not in TIMES}) >= 2:
        return 1.0
    return len(sa & sb) / max(1, min(len(sa), len(sb)))


GENERICOS = {"golaco", "golacos", "gol", "gols", "defesa", "defesas", "defesaca", "incrivel", "incriveis", "absurda", "absurdo",
             "absurdas", "bonito", "bonitos", "lance", "lances", "drible", "dribles", "jogada", "jogadas", "brasileirao", "libertadores",
             "sul-americana", "sulamericana", "copa", "brasil", "serie", "campeonato", "mais", "melhor", "melhores", "falta", "bicicleta",
             "voleio", "chapeu", "caneta", "shorts", "lindo", "lindos", "historico", "historicos", "contra"}


def _sujeito_da_busca(busca):
    """as palavras que dizem DE QUEM é o lance (time/jogador): "golaço atlético mineiro 2026" → atletico, mineiro"""
    return [w for w in re.split(r"[^a-z0-9]+", norm(busca)) if len(w) >= 3 and w not in GENERICOS and not w.isdigit()]


def _cita_cedo(titulo, sujeito):
    """o time/jogador aparece nas 7 primeiras palavras? ("GOLAÇO DO ATLÉTICO-MG! RENAN LODI..." sim; "GOLAÇO de bicicleta do
    Martín Benítez no Mineirão! Atlético-MG 0x1 Vasco" não — esse gol é do Vasco)"""
    if not sujeito:
        return True
    ws = [w for w in re.split(r"[^a-z0-9]+", norm(titulo)) if w][:7]
    alias = {"mineiro": ("mg", "galo"), "galo": ("atletico",)}
    for s_ in sujeito:
        if any(w.startswith(s_[:5]) or w in alias.get(s_, ()) for w in ws):
            return True
    return False


def acha_lances(busca, n, log=log):
    """vídeos de UM lance cada (8 s a 110 s), os mais vistos primeiro, sem repetir o mesmo lance de outro canal.
    MEDIDO na busca de verdade (28/nov): para "golaço brasileirão 2026" os de 120-180 s da TNT eram os melhores momentos do
    jogo (vários gols), "#aovivo" é canal de transmissão narrada e a TNT repete o mesmo gol com título em inglês; para "golaço
    atlético mineiro 2026" vinham gols do Athletico-PR e do Vasco CONTRA o Galo; para "defesa incrível brasileirão 2026", o
    Higuita de 1995. Por isso: o time/jogador da busca nas primeiras palavras do título e, com ano na busca, só vídeo deste ano."""
    from reels import ytdlp
    sujeito = _sujeito_da_busca(busca)
    ano = re.search(r"\b(20\d\d)\b", busca)
    vistos, out = set(), []
    for q in (busca, busca + " lance", busca + " shorts"):
        if ano:      # filtro "este ano" da própria busca do YouTube (o resultado rápido não traz a data do vídeo)
            alvo = ["--playlist-end", "40", "https://www.youtube.com/results?search_query=" + urllib.parse.quote(q) + "&sp=EgIIBQ%253D%253D"]
        else:
            alvo = [f"ytsearch40:{q}"]
        r = ytdlp(["--flat-playlist", "--dump-json", *alvo], timeout=180)
        for ln in (r.stdout or "").splitlines():
            try:
                v = json.loads(ln)
            except ValueError:
                continue
            vid, tit, d = v.get("id"), v.get("title") or "", v.get("duration") or 0
            if not vid or vid in vistos:
                continue
            vistos.add(vid)
            nt = f" {norm(tit)} "
            if not (8 <= d <= 110) or any(x in nt for x in NAO_E_LANCE) or v.get("live_status") in ("is_live", "is_upcoming") \
                    or len(INGLES & set(nt.split())) >= 2 or nt.strip().startswith("gols") or not _cita_cedo(tit, sujeito):
                continue
            outro_ano = [a for a in re.findall(r"\b(19\d\d|20\d\d)\b", tit) if ano and a != ano.group(1)]
            if outro_ano or any(_parecido(tit, o["titulo"]) >= 0.7 for o in out):
                continue
            out.append({"id": vid, "titulo": tit.strip()[:120], "dur": d, "views": int(v.get("view_count") or 0),
                        "canal": v.get("channel") or v.get("uploader") or "", "url": f"https://www.youtube.com/watch?v={vid}"})
        if len(out) >= n * 2:
            break
    out.sort(key=lambda x: -x["views"])
    log(f"   {len(out)} lance(s) achados para \"{busca}\"" + (f"; uso os {min(n, len(out))} mais vistos" if out else ""))
    return out[:n]


PEDIDO_RANKING = """Escreva a NARRAÇÃO de um vídeo curto em contagem regressiva: "{tema}". Português do Brasil, como um torcedor
empolgado contando para os amigos (o dono, atleticano de BH, reage embaixo). Os lances, do número {n} ao 1 (o 1 é o mais visto):
{lista}

REGRAS: "abertura" = 1 frase (até 14 palavras) que prende, sem "fala galera". Para CADA lance, 1 frase de 10 a 18 palavras que
COMEÇA com "Número N" e diz quem/o quê SÓ com o que está no título (não invente minuto, placar, adversário ou detalhe que o título
não tem). "quem" = o nome do jogador citado no título (ou ""). "fecho" = 1 pergunta para os comentários (qual foi o mais bonito?).
Responda SÓ JSON: {{"abertura":"...","itens":[{{"numero":{n},"frase":"Número {n}: ...","quem":"..."}}],"fecho":"...","titulo":"título do post (até 70 letras)","legenda":"legenda do post com pergunta","tags":["#..."]}}"""


def _frase_sem_ia(k, tit):
    t = re.sub(r"[#|\[\]]+.*$", "", tit).strip(" -–—!") or tit
    t = re.sub(r"\s+", " ", t)[:90]
    return f"Número {k}: {t}."


def prepara_ranking(tema, busca, n, pasta, log=log):
    """acha os lances, escreve a narração (uma frase por lance) e grava texto + cenas para o narrado.py.
    Devolve (texto.txt, cenas.json) ou levanta erro dizendo o motivo."""
    from reels import gemini_json
    n = max(3, min(10, int(n or 10)))
    lances = acha_lances(busca or tema, n, log)
    if len(lances) < 3:
        raise RuntimeError(f"achei só {len(lances)} lance(s) para \"{busca}\" no YouTube — troque a busca do ranking")
    n = len(lances)
    ordem = list(reversed(lances))          # do número n (o menos visto dos escolhidos) ao 1 (o mais visto)
    lista = "\n".join(f"{n - i}. {v['titulo']} ({v['views']} views, canal {v['canal']})" for i, v in enumerate(ordem))
    d = gemini_json([{"text": PEDIDO_RANKING.format(tema=tema, n=n, lista=lista)}], temperatura=0.7) or {}
    itens = {int(x.get("numero") or 0): x for x in (d.get("itens") or []) if isinstance(x, dict)}
    abertura = " ".join(str(d.get("abertura") or "").split()) or f"{tema}. O primeiro é de cair o queixo."
    frases, cenas = [abertura], []
    for i, v in enumerate(ordem):
        k = n - i
        it = itens.get(k) or {}
        fr = " ".join(str(it.get("frase") or "").split())
        if not fr or not norm(fr).startswith("numero"):
            fr = _frase_sem_ia(k, v["titulo"])
        frases.append(fr)
        quem = str(it.get("quem") or "").strip()[:40]
        cenas.append({"frase": fr, "sujeito": quem or v["titulo"][:40], "pessoa": False,
                      "busca": v["titulo"][:90], "url": v["url"], "numero": k, "titulo_lance": v["titulo"],
                      "canal": v["canal"], "dur_fonte": v["dur"]})
    # a ABERTURA mostra o COMEÇO do número 1 e corta antes do gol (gancho: "o primeiro é coisa de outro planeta")
    um = ordem[-1]
    cenas.insert(0, {"frase": abertura, "sujeito": cenas[-1]["sujeito"], "pessoa": False, "busca": um["titulo"][:90],
                     "url": um["url"], "numero": None, "teaser": True, "titulo_lance": um["titulo"], "canal": um["canal"],
                     "dur_fonte": um["dur"]})
    fecho = " ".join(str(d.get("fecho") or "").split()) or "E pra você, qual foi o mais bonito? Comenta aí!"
    frases.append(fecho)
    pasta = Path(pasta) / "rankings" / re.sub(r"[^a-z0-9]+", "_", norm(tema))[:40]
    pasta.mkdir(parents=True, exist_ok=True)
    texto = pasta / "texto.txt"
    texto.write_text(" ".join(frases) + "\n", encoding="utf-8")
    creditos = "\n".join(f"#{c['numero']}: {c['titulo_lance']} — {c['canal']} ({c['url']})" for c in cenas if c.get("numero"))
    legenda = str(d.get("legenda") or f"{tema} 🔥 Qual foi o mais bonito? Comenta aí!")
    cj = pasta / "cenas.json"
    _grava(cj, {"titulo": str(d.get("titulo") or tema)[:90], "sujeito": tema[:40], "cenas": cenas,
                "legenda": legenda + "\n\nLances: " + ", ".join(c["canal"] for c in cenas if c["canal"] and c.get("numero")),
                "tags": [str(x) for x in (d.get("tags") or ["#futebol", "#brasileirao", "#golaco"])][:8],
                "creditos": creditos, "aviso": "lance de TRANSMISSÃO leva Content ID no YouTube: confira antes de postar lá"})
    (pasta / "creditos.txt").write_text(creditos + "\n", encoding="utf-8")
    log(f"   ranking pronto para narrar: {n} lances, {len(' '.join(frases).split())} palavras")
    return texto, cj


# ------------------------------------------------------------------ o momento do lance dentro do vídeo (pelo som)
def pico_do_lance(arq, ate=40):
    """o segundo em que a torcida/o narrador EXPLODE (o grito do gol vem 1-2 s depois do chute). None = sem som/sem pico"""
    try:
        import numpy as np
        r = subprocess.run(["ffmpeg", "-v", "error", "-t", str(ate), "-i", str(arq), "-vn", "-ac", "1", "-ar", "8000",
                            "-f", "s16le", "-"], capture_output=True, timeout=120)
        a = np.frombuffer(r.stdout, dtype=np.int16).astype(np.float32)
    except Exception:   # noqa: BLE001
        return None
    jan = 2000                       # 0,25 s
    if a.size < jan * 12:
        return None
    blocos = a[: a.size // jan * jan].reshape(-1, jan).astype(np.float64)
    rms = np.convolve(np.sqrt((blocos ** 2).mean(axis=1)), np.ones(6) / 6, mode="same")     # média de 1,5 s
    med, topo = float(np.median(rms)), float(rms.max())
    if topo < med * 1.8 or topo < 300:
        return None
    k = int(rms.argmax())
    while k > 0 and rms[k - 1] > med + (topo - med) * 0.55:   # volta até onde o grito COMEÇOU
        k -= 1
    return k * 0.25


def main():
    ap = argparse.ArgumentParser(description="temas para reagir (aprovados por ele) e ranking de lances")
    ap.add_argument("--gerar", action="store_true")
    ap.add_argument("--n", type=int, default=10)
    ap.add_argument("--modelo", action="append", default=[], help="link de vídeo-modelo (pode repetir)")
    ap.add_argument("--destino", default="", help="a pasta Narrados (padrão: Meu Drive\\DETTO\\Narrados)")
    ap.add_argument("--ranking", default="", help="\"tema | busca | n\": só prepara o texto e as cenas")
    ap.add_argument("--pasta", default="")
    a = ap.parse_args()
    if a.destino:
        destino = Path(a.destino)
    else:
        sys.path.insert(0, str(TOOLS / "painel"))
        import narrado_painel as NAR
        destino = NAR.destino()
    if a.ranking:
        tema, _, resto = a.ranking.partition("|")
        busca, _, n = resto.partition("|")
        print(prepara_ranking(tema.strip(), busca.strip() or tema.strip(), int(n.strip() or 10), Path(a.pasta or destino)))
        return
    if a.gerar:
        gera(destino, a.n, a.modelo)
        return
    ap.print_help()


if __name__ == "__main__":
    main()
