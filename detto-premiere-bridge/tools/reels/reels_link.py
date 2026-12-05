# -*- coding: utf-8 -*-
"""REELS DE LINK (05/dez, pedido dele por voz): ele manda o LINK de um vídeo e sai um reel pronto, igual ao do
@heroireact que ele deu de exemplo: o vídeo em CIMA e ele reagindo EMBAIXO. Posta sozinho como REELS TESTE; o que
não subir vai para o Drive (`DETTO\\reels_teste\\<conta>`) e ele recebe aviso no celular para postar pelos apps.
Decisão dele (05/dez): "Pode postar sozinho como teste, e se não subir, ele deve ser enviado para o Drive, me avisar".

    python tools/reels/reels_link.py                 # uma rodada: lê os links novos e faz no máx. `max_por_rodada`
    python tools/reels/reels_link.py --link URL      # só este link (não posta se --sem-postar)
    python tools/reels/reels_link.py --sem-postar    # monta e confere, mas não põe na fila do Instagram

PASTA (`<DETTO>\\reels_link`, criada na 1ª vez):
  links.txt        um link por linha (Instagram, TikTok, YouTube). Também lê `Meu Drive\\DETTO\\reels_link\\links.txt`.
  reacoes\\         os vídeos curtos DELE reagindo (gravados uma vez só). O NOME diz a reação: "surpreso 1.mp4",
                   "rindo.mp4", "raiva.mp4", "comemorando.mp4", "triste.mp4"... Também importa `Meu Drive\\DETTO\\Reações`.
  config.json      ver CONFIG_PADRAO.
  feitos.json      link já feito não é feito de novo (identidade do vídeo: reels.chave_link).
  prontos\\AAAA-MM-DD\\NN - título.mp4 + .txt (legenda com crédito).
  reels_link.log   o registro.

Reação embaixo: a que combina com o ASSUNTO do vídeo (palavras do título/legenda do post → nome do arquivo); entre
as que servem, a usada há mais tempo (não repete a mesma seguida). Sem nenhum vídeo dele na pasta → a FOTO dele
(`DETTO_FOTO` ou `<DETTO>\\marca\\eu.jpg`) com zoom lento. Reel com foto parada embaixo (CazéTV) perde a foto: em cima
fica só a parte que mexe (react_lote.faixa_util).

CONFERÊNCIA antes de postar (regra dele: "deve sempre conferir para não ter erros"): 1080x1920, tem som, duração
certa, a parte de CIMA mexe (o lance aparece, não ficou congelado nem preto) e a de baixo não está preta. Nada fica por
cima do lance: a reação só ocupa a parte de baixo (o crédito é um selo pequeno no canto). Reprovado = não posta, vai
para `falhas\\` com o motivo e avisa no celular.

DIRECT DO INSTAGRAM ("ler_direct", DESLIGADO): ler os links que ele manda na conversa do Direct precisa da permissão
de mensagens (instagram_business_manage_messages) no app da Meta — só com o OK dele. Ligado, lê as conversas pela API
e só aceita link mandado pela própria conta ou pelos @ de "direct_de" (link de estranho NUNCA vira post).
NÃO TESTADO no PC dele nem com o Instagram de verdade.
"""
import argparse
import datetime as dt
import json
import os
import random
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.parse
from pathlib import Path

AQUI = Path(__file__).resolve().parent
TOOLS = AQUI.parent
PONTE = TOOLS.parent
for _p in (TOOLS, TOOLS / "react", TOOLS / "postar", AQUI):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

W, H, FPS = 1080, 1920, 30
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".webm"}
FOTO_EXT = {".jpg", ".jpeg", ".png", ".webp"}
LINK_RE = re.compile(r"https?://[^\s<>\"']+", re.I)
ACEITOS = re.compile(r"(instagram\.com/|tiktok\.com/|youtu\.be/|youtube\.com/)", re.I)

CONFIG_PADRAO = {
    "ligado": True,                 # o painel roda sozinho a cada 10 min (só faz algo se tiver link novo)
    "destinos": ["instagram:detto.galo"],   # a fila do postar.py (a conta posta como REELS TESTE)
    "postar": True,                 # false = só monta e confere (fica em prontos\\)
    "so_instagram": True,           # não repete na página do Facebook (ele aprovou só reels teste no Instagram)
    "max_por_rodada": 3,
    "max_seg": 90,                  # vídeo mais longo é cortado aqui
    "hashtags": "#futebol #react #detto",
    "volume_reacao": 0.0,           # 0 = só o som do vídeo; 0.5 = a voz da reação junto, mais baixa
    "ler_direct": False,            # precisa do OK dele (permissão de mensagens no app da Meta)
    "direct_conta": "detto.galo",   # de qual Instagram ler o Direct (token do postar.py)
    "direct_de": [],                # @ que podem mandar link além da própria conta
}

# assunto do vídeo → reações que combinam (palavras sem acento; o nome do arquivo da reação tem que ter uma delas)
HUMOR = [
    (r"kkk|engracad|meme|zoeira|resenha|piada|rindo|hahah|comedia|vergonha alheia", ["rindo", "risada", "engracado"]),
    (r"gol\b|golaco|comemor|titulo|campeao|classific|vitoria|virada", ["comemorando", "comemora", "surpreso", "feliz"]),
    (r"penalti|juiz|arbitr|\bvar\b|roubo|roubad|expuls|briga|confusao|polemic|vergonha",
     ["raiva", "indignado", "bravo", "revoltado"]),
    (r"lesao|machuc|rebaix|derrota|eliminad|chorando|triste|despedida", ["triste", "chateado"]),
    (r"drible|caneta|chapeu|lance|insano|incrivel|absurdo|skill|defesa|golaco|bicicleta|falta", ["surpreso", "choque", "uau"]),
]


def log(m):
    linha = f"{dt.datetime.now():%d/%m %H:%M:%S} {m}"
    print(linha, flush=True)
    if LOG_F["f"]:
        try:
            with open(LOG_F["f"], "a", encoding="utf-8") as f:
                f.write(linha + "\n")
        except OSError:
            pass


LOG_F = {"f": None}


def norm(t):
    return unicodedata.normalize("NFKD", (t or "").lower()).encode("ascii", "ignore").decode()


def le_json(f, padrao):
    try:
        return json.loads(Path(f).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return padrao


def grava_json(f, d):
    tmp = Path(str(f) + ".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, f)


def raiz_local():
    for v in ("DETTO_MIDIA", "DETTO_RAIZ"):
        if os.environ.get(v):
            return Path(os.environ[v])
    if os.name == "nt":
        for d in ("E:/DETTO", "D:/DETTO", "C:/DETTO"):
            if Path(d).exists():
                return Path(d)
    return Path.home() / "DETTO"


def drive_raiz():
    try:
        import postar as P
        r = P.drive_raiz()
        return Path(r) if r else None
    except Exception:  # noqa: BLE001
        return None


def prepara(base=None):
    base = Path(base) if base else raiz_local() / "reels_link"
    for p in ("reacoes", "prontos", "falhas", "trabalho"):
        (base / p).mkdir(parents=True, exist_ok=True)
    LOG_F["f"] = base / "reels_link.log"
    cfg_f = base / "config.json"
    if not cfg_f.exists():
        grava_json(cfg_f, CONFIG_PADRAO)
    cfg = {**CONFIG_PADRAO, **le_json(cfg_f, {})}
    lt = base / "links.txt"
    if not lt.exists():
        lt.write_text("# um link por linha (Instagram, TikTok, YouTube). Link já feito é pulado.\n", encoding="utf-8")
    return base, cfg


# ------------------------------------------------------------------ links
def links_do_texto(txt):
    out = []
    for m in LINK_RE.findall(txt or ""):
        u = m.rstrip(").,;!")
        if ACEITOS.search(u):
            out.append(u)
    return out


def links_dos_arquivos(base):
    arqs = [base / "links.txt"]
    d = drive_raiz()
    if d:
        arqs.append(d / "DETTO" / "reels_link" / "links.txt")
    out = []
    for a in arqs:
        try:
            out += links_do_texto(a.read_text(encoding="utf-8-sig"))
        except OSError:
            pass
    return out


def links_do_direct(cfg, log=log):
    """os links mandados no Direct (só da própria conta ou dos @ de direct_de). Precisa do token do postar.py com a
    permissão de mensagens — sem ela, avisa no registro e devolve vazio."""
    if not cfg.get("ler_direct"):
        return []
    import postar as P
    conta = str(cfg.get("direct_conta") or "").lstrip("@")
    pb = P.pasta_padrao()
    pcfg = P.prepara(pb)
    tk = P.ig_token(pcfg, pb, conta)
    if not tk:
        log(f"Direct: sem login do Instagram @{conta} no postar.py")
        return []
    host, v, token = P.ig_host(tk), pcfg["instagram"]["versao"], tk["token"]
    pode = {conta.lower()} | {str(x).lower().lstrip("@") for x in cfg.get("direct_de") or []}

    def get(caminho, **q):
        q["access_token"] = token
        return P.http("GET", f"{host}/{v}/{caminho}?" + urllib.parse.urlencode(q), tempo=60)

    out = []
    try:
        convs = get("me/conversations", platform="instagram").get("data") or []
        for c in convs[:20]:
            msgs = (get(c["id"], fields="messages").get("messages") or {}).get("data") or []
            for m in msgs[:20]:       # a API só detalha as 20 mais novas de cada conversa
                d = get(m["id"], fields="id,created_time,from,message,shares,attachments")
                quem = str((d.get("from") or {}).get("username") or "").lower()
                if quem not in pode:
                    continue
                txt = d.get("message") or ""
                for s in ((d.get("shares") or {}).get("data") or []):
                    txt += " " + str(s.get("link") or "")
                for a in ((d.get("attachments") or {}).get("data") or []):
                    txt += " " + str((a.get("video_data") or {}).get("url") or a.get("url") or "")
                out += links_do_texto(txt)
    except Exception as e:  # noqa: BLE001
        t = str(e)
        if "permission" in t.lower() or '"code": 10' in t or '"code": 200' in t or '"code": 3,' in t:
            log("Direct: o login do Instagram não tem a permissão de mensagens (falta ligar no app da Meta) — leio só o links.txt")
        else:
            log(f"Direct: não consegui ler ({t[:200]})")
    return out


# ------------------------------------------------------------------ reação embaixo
def importa_reacoes(base, log=log):
    """copia os vídeos novos de `Meu Drive\\DETTO\\Reações` (ou `Reacoes`) para reacoes\\"""
    d = drive_raiz()
    if not d:
        return 0
    n = 0
    for nome in ("Reações", "Reacoes"):
        src = d / "DETTO" / nome
        if not src.is_dir():
            continue
        for f in src.iterdir():
            if f.suffix.lower() in VIDEO_EXT | FOTO_EXT and not (base / "reacoes" / f.name).exists():
                try:
                    shutil.copyfile(f, base / "reacoes" / f.name)
                    n += 1
                except OSError as e:
                    log(f"reação {f.name}: não copiei do Drive ({e})")
    if n:
        log(f"{n} reação(ões) nova(s) do Drive")
    return n


def humores_do(texto):
    t = norm(texto)
    out = []
    for padrao, hs in HUMOR:
        if re.search(padrao, t):
            out += [h for h in hs if h not in out]
    return out


def escolhe_reacao(base, texto, usadas):
    """(arquivo, tipo) — tipo "video" ou "foto"; (None, None) sem nada"""
    vids = sorted(p for p in (base / "reacoes").glob("*") if p.suffix.lower() in VIDEO_EXT)
    if vids:
        hs = humores_do(texto)
        servem = [p for p in vids if any(h in norm(p.stem) for h in hs)] or vids
        servem.sort(key=lambda p: (usadas.get(p.name, ""), random.random()))   # a usada há mais tempo primeiro
        return servem[0], "video"
    fotos = sorted(p for p in (base / "reacoes").glob("*") if p.suffix.lower() in FOTO_EXT)
    cands = [Path(os.environ["DETTO_FOTO"])] if os.environ.get("DETTO_FOTO") else []
    cands += fotos + [raiz_local() / "marca" / "eu.jpg"]
    for c in cands:
        if c.exists():
            return c, "foto"
    return None, None


def caixa_rosto(arq, tipo):
    """(cx, cy, altura_do_rosto, largura, altura) no vídeo/foto da reação"""
    import cv2
    if tipo == "foto":
        im = cv2.imread(str(arq))
        gh, gw = im.shape[:2]
        modelo = PONTE / "yunet.onnx"
        if modelo.exists():
            det = cv2.FaceDetectorYN.create(str(modelo), "", (gw, gh), 0.7)
            _, faces = det.detect(im)
            if faces is not None and len(faces):
                x, y, w, h = max(faces, key=lambda f: f[2] * f[3])[:4]
                return x + w / 2, y + h / 2, h, gw, gh
        return gw / 2, gh * 0.4, gh / 3.4, gw, gh
    from react_lote import dur, rosto
    cap = cv2.VideoCapture(str(arq))
    gw, gh = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    cap.release()
    c = rosto(arq, 0, max(0.5, dur(arq)))
    if c:
        return c[0] + c[2] / 2, c[1] + c[3] / 2, c[3], gw, gh
    return gw / 2, gh * 0.4, gh / 3.4, gw, gh


# ------------------------------------------------------------------ montagem
def tem_audio(arq):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0",
                        str(arq)], capture_output=True, text=True, timeout=60)
    return bool(r.stdout.strip())


def monta(video, reacao, tipo, saida, credito, tmp, max_seg=90, volume_reacao=0.0):
    """o reel: em cima a faixa útil do vídeo, embaixo a reação (vídeo em loop ou foto com zoom lento)"""
    from react_lote import dur, ff, faixa_util, recorte, selo_credito
    tmp.mkdir(parents=True, exist_ok=True)
    D = round(min(dur(video), float(max_seg)), 2)
    if D < 1:
        raise RuntimeError("vídeo vazio ou não abriu")
    ya, yb, hs = faixa_util(video)
    top_h = yb - ya
    bh = H - top_h
    cx, cy, fh, gw, gh = caixa_rosto(reacao, tipo)
    x, y, w, h = recorte(cx, cy, gw, gh, W / bh, fh * 2.6)
    cred = tmp / "credito.png"
    selo_credito(credito, cred)
    ins = ["-t", D, "-i", video]
    if tipo == "video":
        ins += ["-stream_loop", "-1", "-i", reacao]
        baixo = f"[1:v]crop={w}:{h}:{x}:{y},scale={W}:{bh},setsar=1,fps={FPS},trim=duration={D},setpts=PTS-STARTPTS[cam]"
    else:
        ins += ["-loop", "1", "-framerate", FPS, "-t", D + 1, "-i", reacao]
        n = int(D * FPS) + 2
        baixo = (f"[1:v]crop={w}:{h}:{x}:{y},scale={W * 2}:{bh * 2},setsar=1,"
                 f"zoompan=z='min(1+0.0006*on,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{bh}:fps={FPS},"
                 f"trim=end_frame={n},setpts=PTS-STARTPTS[cam]")
    ins += ["-i", cred]
    topo = f"[0:v]scale={W}:{hs},crop={W}:{top_h}:0:{ya},setsar=1,fps={FPS}[topo]"
    if tem_audio(video):
        som = "[0:a]aresample=48000,aformat=channel_layouts=stereo[va]"
    else:
        ins += ["-f", "lavfi", "-t", D, "-i", "anullsrc=r=48000:cl=stereo"]
        som = "[3:a]anull[va]"
    if tipo == "video" and volume_reacao > 0 and tem_audio(reacao):
        som += (f";[1:a]aresample=48000,aformat=channel_layouts=stereo,volume={volume_reacao:.2f},atrim=duration={D}[ra];"
                f"[va][ra]amix=inputs=2:normalize=0:duration=first[vm];[vm]loudnorm=I=-14:TP=-1.5[a]")
    else:
        som += ";[va]loudnorm=I=-14:TP=-1.5[a]"
    fc = f"{topo};{baixo};[topo][cam]vstack=2[m];[m][2:v]overlay=24:24[v];{som}"
    ff([*ins, "-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-t", D, "-r", FPS,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", saida], timeout=1800)
    return {"dur": D, "topo": [ya, yb], "baixo_h": bh, "reacao": Path(reacao).name, "tipo": tipo}


def confere(arq, plano):
    """lista de problemas (vazia = pode postar)"""
    import cv2
    import numpy as np
    from react_lote import dur
    prob = []
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "json", str(arq)],
                       capture_output=True, text=True, timeout=60)
    ss = (le_json_txt(r.stdout) or {}).get("streams") or []
    vs = [s for s in ss if s.get("codec_type") == "video"]
    if not vs or (vs[0].get("width"), vs[0].get("height")) != (W, H):
        prob.append(f"tamanho errado ({vs[0].get('width') if vs else '?'}x{vs[0].get('height') if vs else '?'})")
    if not any(s.get("codec_type") == "audio" for s in ss):
        prob.append("sem som")
    d = dur(arq)
    if abs(d - plano["dur"]) > 1.0:
        prob.append(f"duração {d:.1f} s, esperado {plano['dur']:.1f} s")
    top_h = plano["topo"][1] - plano["topo"][0]
    cap = cv2.VideoCapture(str(arq))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    cima, baixo = [], []
    for k in range(10):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(n * (k + 0.5) / 10))
        ok, f = cap.read()
        if not ok:
            continue
        g = cv2.cvtColor(cv2.resize(f, (270, 480)), cv2.COLOR_BGR2GRAY).astype(np.float32)
        corte = int(480 * top_h / H)
        cima.append(g[:corte])
        baixo.append(g[corte:])
    cap.release()
    if len(cima) < 4:
        prob.append("não consegui ler os quadros")
        return prob
    mov = float(np.mean([np.abs(a - b).mean() for a, b in zip(cima, cima[1:])]))
    if mov < 1.5:
        prob.append(f"o vídeo em cima quase não mexe (movimento {mov:.1f}): congelou ou saiu parado")
    if float(np.mean([c.mean() for c in cima])) < 12:
        prob.append("o vídeo em cima saiu preto")
    if float(np.mean([b.mean() for b in baixo])) < 12:
        prob.append("a reação embaixo saiu preta")
    return prob


def le_json_txt(t):
    try:
        return json.loads(t)
    except ValueError:
        return None


# ------------------------------------------------------------------ rodada
def avisa(texto):
    try:
        sys.path.insert(0, str(TOOLS / "painel"))
        import auto
        return auto.avisa_celular(texto, log)
    except Exception as e:  # noqa: BLE001
        log(f"aviso no celular falhou ({str(e)[:100]})")
        return False


def slug(t):
    t = "".join(c for c in (t or "") if ord(c) < 0x2600 or 0x2E80 <= ord(c) < 0xFE00)
    t = re.sub(r"[\\/:*?\"<>|#\n\r“”]+", " ", t).strip()
    return re.sub(r"\s+", " ", t)[:60] or "reel"


def faz_um(base, cfg, url, n, usadas, postar=True):
    """baixa → escolhe a reação → monta → confere → fila do Instagram. Devolve (status, detalhe)."""
    from reels import baixa
    from react_lote import arroba, ja_baixado, titulo_do
    trab = base / "trabalho"
    mp4, info = ja_baixado(url, trab / "videos")
    if not mp4:
        log(f"baixando {url}")
        mp4, info = baixa(url, trab / "videos", timeout=600)
    if not mp4:
        return "erro", f"não baixou: {str(info)[:200]}"
    info = info if isinstance(info, dict) else {}
    titulo, autor = titulo_do(info), arroba(info)
    texto = " ".join([titulo, info.get("description") or "", " ".join(info.get("tags") or [])])
    reacao, tipo = escolhe_reacao(base, texto, usadas)
    if not reacao:
        return "erro", "não tenho reação: ponha vídeos seus em reels_link\\reacoes (ou a foto em marca\\eu.jpg)"
    dia = base / "prontos" / f"{dt.date.today():%Y-%m-%d}"
    dia.mkdir(parents=True, exist_ok=True)
    nome = f"{n:02d} - {slug(titulo)}"
    arq = dia / f"{nome}.mp4"
    credito = f"vídeo: @{autor}" if autor else "vídeo original"
    log(f"[{n}] {titulo[:60]} · reação: {reacao.name} ({tipo})")
    plano = monta(mp4, reacao, tipo, arq, credito, trab / f"m{n}", cfg.get("max_seg", 90), float(cfg.get("volume_reacao") or 0))
    shutil.rmtree(trab / f"m{n}", ignore_errors=True)
    usadas[reacao.name] = dt.datetime.now().isoformat(timespec="seconds")
    leg = f"{titulo}\n\n{credito}\n\n{cfg.get('hashtags', '')}".strip()
    nota = f"\n---\nlink: {url}\nreação: {reacao.name}\n" + ("so_instagram\n" if cfg.get("so_instagram", True) else "")
    txt = arq.with_suffix(".txt")
    txt.write_text(leg + nota, encoding="utf-8")
    prob = confere(arq, plano)
    if prob:
        for f in (arq, txt):
            shutil.move(str(f), str(base / "falhas" / f.name))
        avisa(f"⚠ Reel de link NÃO postado ({titulo[:60]}): " + "; ".join(prob))
        return "reprovado", "; ".join(prob)
    log(f"[{n}] conferência ok ({plano['dur']:.0f} s)")
    if postar and cfg.get("postar", True):
        import postar as P
        P.enfileira(P.pasta_padrao(), arq, cfg.get("destinos") or [], txt)
        return "na_fila", str(arq)
    return "pronto", str(arq)


def rodada(base=None, links_extra=(), postar=True):
    base, cfg = prepara(base)
    from reels import chave_link
    feitos_f = base / "feitos.json"
    feitos = le_json(feitos_f, {})
    usadas = feitos.setdefault("_reacoes", {})
    importa_reacoes(base)
    links = list(links_extra) or (links_dos_arquivos(base) + links_do_direct(cfg))
    novos, vistos = [], set()
    for u in links:
        k = chave_link(u)
        if k in vistos:
            continue
        vistos.add(k)
        f = feitos.get(k) or {}
        if links_extra or (f.get("status") not in ("na_fila", "pronto", "reprovado") and int(f.get("tentativas") or 0) < 3):
            novos.append((k, u))
    if not novos:
        return 0
    lim = len(novos) if links_extra else int(cfg.get("max_por_rodada") or 3)
    log(f"{len(novos)} link(s) novo(s); faço {min(lim, len(novos))} agora")
    hoje = sum(1 for v in feitos.values() if isinstance(v, dict) and str(v.get("quando", "")).startswith(f"{dt.date.today():%Y-%m-%d}"))
    feitos_agora = 0
    for k, u in novos[:lim]:
        f = feitos.setdefault(k, {"link": u})
        try:
            st, det = faz_um(base, cfg, u, hoje + feitos_agora + 1, usadas, postar=postar)
        except Exception as e:  # noqa: BLE001
            st, det = "erro", str(e)[-300:]
        f.update(status=st, detalhe=det, quando=dt.datetime.now().isoformat(timespec="seconds"))
        if st == "erro":
            f["tentativas"] = int(f.get("tentativas") or 0) + 1
            log(f"⚠ {u}: {det}")
            if f["tentativas"] >= 3:
                avisa(f"⚠ Reel de link desisti depois de 3 tentativas: {u} ({det[:120]})")
        else:
            feitos_agora += 1
            log(f"{u}: {st}")
        grava_json(feitos_f, feitos)
    return feitos_agora


def main():
    ap = argparse.ArgumentParser(description="reels de link: vídeo em cima, sua reação embaixo, posta como teste")
    ap.add_argument("--link", action="append", default=[])
    ap.add_argument("--pasta", default="")
    ap.add_argument("--sem-postar", action="store_true")
    a = ap.parse_args()
    rodada(a.pasta or None, a.link, postar=not a.sem_postar)


if __name__ == "__main__":
    main()
