# -*- coding: utf-8 -*-
"""REACT EM LOTE (01/dez, pedido dele): ele grava UMA vez a câmera reagindo a vários vídeos em sequência, cola os links
na mesma ordem e recebe cada react editado (vídeo em cima, ele embaixo) no Drive.

    python tools/react/react_lote.py --gravacao "C:/.../2026-12-01_17-59-23.mp4" --link URL1 --link URL2 ... [--saida DIR]

Como acha cada vídeo na gravação: o microfone dele pega o som do vídeo tocando (bem baixo, ~-65 dB, por baixo da voz).
Comparo os INÍCIOS de som (fluxo espectral em 40 faixas, 100 quadros/s) de janelas de 3 s do vídeo com a gravação
inteira — medido no 1º teste: o reel do Neymar bateu em +19,28 s em 31 de 35 janelas. Os vídeos são procurados EM ORDEM
(cada um depois do anterior) e o deslocamento pode MUDAR no meio: é ele pausando para falar (o vídeo fica parado em
cima enquanto ele comenta).

Montagem (1080x1920, 30 fps):
  · vídeo tocando → em cima o vídeo (só a parte que mexe + a legenda dele: a foto parada embaixo do reel sai), embaixo a
    câmera enquadrada no rosto (YuNet); quando ele FALA, corte seco de zoom na câmera (é o estilo do react);
  · pausa → o quadro onde ele pausou fica parado em cima, a câmera com zoom;
  · depois do vídeo → o comentário final dele em TELA CHEIA; silêncio de mais de 1,2 s é cortado;
  · comentário IMPORTANTE no meio (as falas mais longas, ≥ 1,4 s, no máx. uma a cada 7 s) → ele em TELA CHEIA, igual
    ao final, e o vídeo abaixa mais (pedido de 01/dez: "alguns zooms como o do final no meio do vídeo");
  · som: o vídeo LIMPO (do arquivo baixado, não o que vazou no microfone) abaixando com rampa quando ele fala (-10 dB;
    -18 dB no comentário importante) + a voz dele com ganho medido (fica ~5 dB acima do vídeo; no 1º teste estava 7 dB
    abaixo), compressor nos picos e o microfone fechado quando ele não fala; volume final em 2 passadas (linear).
Fala dele = volume da gravação acima de -45 dB (a voz dele fica em -35..-16 dB; o vazamento do vídeo, em -65).

Saída: `<saida>\\NN - <título>.mp4` + `.txt` (legenda com crédito) e `react_lote.json` (o que foi achado: corrija ali e
rode com --refazer). Padrão de saída: `Meu Drive\\DETTO\\Reacts\\<nome da gravação>` (downloads e pedaços ficam fora do
Drive, em `<DETTO>\\reacts_trabalho`).
Formatos (2º teste, 3 vídeos numa gravação de 4 min 49 s): reel 9:16, quadrado 720x720 (vídeo 1080x1080 em cima,
câmera 1080x840) e deitado 768x448 (vídeo 1080x630 em cima, câmera 1080x1290). A contagem "1, 2, 3" que ele faz antes
do play é achada pelo whisper e cortada. Link já baixado não baixa de novo (o Instagram barra o 2º download).
ATENÇÃO: com fone de ouvido fechado o som do vídeo não chega ao microfone e não dá para achar o vídeo na gravação.
"""
import argparse
import datetime as dt
import json
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
TOOLS = AQUI.parent
PONTE = TOOLS.parent
for _p in (TOOLS, TOOLS / "reels", TOOLS / "narrado"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

W, H, FPS = 1080, 1920, 30
SR, HOP = 16000, 160            # 100 quadros de análise por segundo
JAN, PASSO = 300, 150           # janela de 3 s, a cada 1,5 s
LIMIAR_FALA_DB = -45.0
LIMITA = "alimiter=limit=0.95:level=false"      # a voz dele leva até +20 dB: nenhum pico passa de 0 dB antes do AAC
ZOOM_FALA = 1.28


def log(m):
    print(f"{dt.datetime.now():%H:%M:%S} {m}", flush=True)


def ff(args, timeout=1800):
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], capture_output=True, text=True, timeout=timeout)
    if r.returncode:
        raise RuntimeError((r.stderr or "")[-900:])


def dur(arq):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(arq)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def norm(t):
    return unicodedata.normalize("NFKD", (t or "").lower()).encode("ascii", "ignore").decode()


# ------------------------------------------------------------------ áudio
def pcm(arq):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(arq), "-vn", "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"],
                       capture_output=True, timeout=900)
    return np.frombuffer(r.stdout, dtype=np.int16).astype(np.float32) / 32768


def fluxo(a):
    """início de som por faixa (40 faixas log de 150 a 4000 Hz): o que casa mesmo com o vídeo vazando baixo no microfone"""
    n = 512
    if a.size < n * 4:
        return np.zeros((1, 40), np.float32)
    win = np.hanning(n).astype(np.float32)
    fr = np.lib.stride_tricks.sliding_window_view(np.pad(a, (0, n)), n)[::HOP] * win
    S = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / SR)
    ed = np.geomspace(150, 4000, 41)
    M = np.log(np.stack([S[:, (f >= ed[i]) & (f < ed[i + 1])].sum(1) for i in range(40)], 1) + 1e-9)
    return np.maximum(np.diff(M, axis=0, prepend=M[:1]), 0).astype(np.float32)


def _z(x):
    x = x - x.mean(0)
    return x / (np.linalg.norm(x) + 1e-9)


def correlacao(q, D, ini, fim):
    """produto normalizado da janela q (JAN x 40) contra D[o:o+JAN] para o em [ini, fim) — por FFT, faixa a faixa"""
    fim = min(fim, len(D) - JAN)
    if fim <= ini:
        return np.array([]), ini
    seg = D[ini:fim + JAN]
    q = _z(q)
    n = len(seg) + JAN
    nfft = 1 << (n - 1).bit_length()
    num = np.zeros(len(seg) - JAN + 1)
    F = np.fft.rfft(seg, nfft, axis=0)
    Q = np.fft.rfft(q[::-1], nfft, axis=0)
    num = np.fft.irfft(F * Q, nfft, axis=0)[JAN - 1:JAN - 1 + len(seg) - JAN + 1].sum(1)
    # norma de cada janela de D (com a média tirada por faixa)
    c1 = np.cumsum(np.vstack([np.zeros((1, 40)), seg]), 0)
    c2 = np.cumsum(np.vstack([np.zeros((1, 40)), seg ** 2]), 0)
    s1 = c1[JAN:] - c1[:-JAN]
    s2 = c2[JAN:] - c2[:-JAN]
    var = np.maximum(s2 - s1 ** 2 / JAN, 0).sum(1)
    # trecho mudo (o microfone tem porta de ruído: silêncio digital) deixa var ~0 e o resto de conta da FFT vira um
    # "casamento" enorme. Janela quase muda não casa com nada.
    piso = 0.02 * float(np.median(var[var > 0])) if np.any(var > 0) else 1.0
    sc = num[:len(var)] / np.sqrt(np.maximum(var, 1e-12))
    sc[var < piso] = 0.0
    return sc, ini


def acha_trechos(Dv, Dg, cursor, log=log):
    """onde cada pedaço do vídeo tocou na gravação. Devolve [(rec_ini, rec_fim, vid_ini)] em segundos (trechos tocados
    sem pausa no meio) ou [] se não achou."""
    jans = []
    for st in range(0, max(1, len(Dv) - JAN), PASSO):
        q = Dv[st:st + JAN]
        if q.shape[0] < JAN or q.sum() < 1:
            continue
        sc, base = correlacao(q, Dg, cursor, len(Dg))
        if not len(sc):
            continue
        o = int(np.argmax(sc))
        s1 = float(sc[o])
        viz = sc.copy()
        viz[max(0, o - 100):o + 100] = -1
        s2 = float(viz.max()) if len(viz) else 0
        jans.append({"v": st, "r": base + o, "s": s1, "m": s1 - s2})
    boas = [j for j in jans if j["s"] >= 0.12 and j["m"] >= 0.025]
    if len(boas) < max(2, len(jans) * 0.25):
        return [], jans
    # deslocamento (gravação - vídeo) de cada janela boa; as pausas fazem ele CRESCER. Agrupa em degraus.
    for j in boas:
        j["d"] = j["r"] - j["v"]
    boas.sort(key=lambda j: j["v"])
    # degrau mais votado primeiro = âncora; janelas incoerentes (deslocamento que volta) saem
    grupos = []
    for j in boas:
        if grupos and abs(j["d"] - grupos[-1]["d"]) <= 6:
            grupos[-1]["js"].append(j)
        else:
            grupos.append({"d": j["d"], "js": [j]})
    grupos = [g for g in grupos if len(g["js"]) >= 2 or len(boas) <= 3]
    # uma janela solta no meio separava o mesmo degrau em dois ("3 pausas" sem pausa nenhuma no 2º teste): junta de novo
    juntos = []
    for g in grupos:
        if juntos and abs(g["d"] - juntos[-1]["d"]) <= 6:
            juntos[-1]["js"] += g["js"]
        else:
            juntos.append(g)
    grupos = juntos
    limpos = []
    for g in grupos:
        d = int(np.median([j["d"] for j in g["js"]]))
        if limpos and d < limpos[-1]["d"]:
            # voltou atrás (ele voltou o vídeo ou casamento errado): fica o grupo com mais janelas
            if len(g["js"]) > len(limpos[-1]["js"]):
                limpos[-1] = {"d": d, "js": g["js"]}
            continue
        limpos.append({"d": d, "js": g["js"]})
    trechos = []
    for i, g in enumerate(limpos):
        v0 = min(j["v"] for j in g["js"])
        v1 = max(j["v"] for j in g["js"]) + JAN
        trechos.append([v0, v1, g["d"]])
    # emenda: os degraus encostam (o fim de um é o começo do outro, no tempo do vídeo); o primeiro começa em 0 e o
    # último vai até o fim do vídeo
    trechos[0][0] = 0
    trechos[-1][1] = len(Dv)
    for a, b in zip(trechos, trechos[1:]):
        meio = refina_corte(Dv, Dg, a, b)
        a[1] = b[0] = meio
    return [((v0 + d) / 100, (v1 + d) / 100, v0 / 100) for v0, v1, d in trechos if v1 > v0], jans


def refina_corte(Dv, Dg, a, b):
    """ponto (tempo do vídeo) onde ele pausou: entre o fim das janelas do degrau a e o começo das do b, o lugar em que o
    casamento com o deslocamento de a cai e o de b sobe"""
    lo, hi = max(a[0], a[1] - JAN), min(b[1], b[0] + JAN)
    if hi - lo < 20:
        return (a[1] + b[0]) // 2
    melhor, pos = -1e9, (lo + hi) // 2
    for p in range(lo + 10, hi - 10, 5):
        sa = _pedaco(Dv, Dg, max(lo, p - 150), p, a[2])
        sb = _pedaco(Dv, Dg, p, min(hi, p + 150), b[2])
        if sa + sb > melhor:
            melhor, pos = sa + sb, p
    return pos


def _pedaco(Dv, Dg, v0, v1, d):
    if v1 - v0 < 10 or v0 + d < 0 or v1 + d > len(Dg):
        return 0.0
    x, y = _z(Dv[v0:v1]), _z(Dg[v0 + d:v1 + d])
    return float((x * y).sum())


def fala(a):
    """trechos em que ELE fala (volume da gravação acima do limiar), em segundos, juntando pausas curtas"""
    j = 800   # 50 ms
    r = np.sqrt((a[:a.size // j * j].reshape(-1, j) ** 2).mean(1)) if a.size >= j else np.zeros(1)
    db = 20 * np.log10(r + 1e-9)
    db = np.convolve(db, np.ones(4) / 4, mode="same")
    on = db > LIMIAR_FALA_DB
    segs, i = [], 0
    while i < len(on):
        if on[i]:
            k = i
            while k < len(on) and on[k]:
                k += 1
            segs.append([i * 0.05, k * 0.05])
            i = k
        else:
            i += 1
    out = []
    for s in segs:
        if out and s[0] - out[-1][1] < 0.6:
            out[-1][1] = s[1]
        else:
            out.append(s)
    return [(round(a_, 2), round(b_, 2)) for a_, b_ in out if b_ - a_ >= 0.3]


# ------------------------------------------------------------------ imagem
def faixa_util(video):
    """(ya, yb, hs): a parte do vídeo que vai em cima, em pixels do vídeo já na largura 1080 (altura hs).
    Vídeo em pé (9:16): as linhas que MEXEM + a legenda escura colada nelas — reel com foto parada embaixo (o da CazéTV)
    perde a foto; 9:16 cheio fica com o meio (1152 px). Quadrado, 4:5 e deitado (16:9): o quadro inteiro (o 4:5 perde as
    pontas para a câmera não ficar pequena) — 2º teste dele: 2 reels 720x720 e o Galvão em 768x448."""
    import cv2
    cap = cv2.VideoCapture(str(video))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    w0, h0 = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or W), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or H)
    hs = max(2, int(round(W * h0 / max(1, w0) / 2)) * 2)

    def meio(alt):
        alt = min(alt, hs) // 2 * 2
        a_ = (hs - alt) // 4 * 2
        return a_, a_ + alt, hs

    if h0 / max(1, w0) < 1.5:              # quadrado, 4:5, 16:9: inteiro (no máx. 1152 de altura)
        cap.release()
        return meio(1152) if hs > 1344 else (0, hs, hs)
    linhas = int(round(270 * h0 / w0))
    fator = hs / linhas
    qs = []
    for k in range(18):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(n * (k + 1) / 20))
        ok, f = cap.read()
        if ok:
            qs.append(cv2.cvtColor(cv2.resize(f, (270, linhas)), cv2.COLOR_BGR2GRAY).astype(np.float32))
    cap.release()
    if len(qs) < 4:
        return meio(1152)
    st = np.stack(qs)
    mov = np.abs(np.diff(st, axis=0)).mean(axis=(0, 2))           # movimento por linha
    escuro = (st.mean(0) < 35).mean(1)                             # fração de pixel quase preto na linha (fundo de legenda)
    ativo = np.where(mov > max(2.0, np.percentile(mov, 90) * 0.25))[0]
    if not len(ativo):
        return meio(1152)
    a, b = int(ativo.min()), int(ativo.max())
    legenda = lambda r: mov[r] <= 2.0 and escuro[r] >= 0.35       # parado e com fundo escuro (texto branco no preto)
    while b + 1 < linhas and legenda(b + 1) and (b - a) < linhas * 0.83:     # legenda embaixo do vídeo
        b += 1
    while a - 1 >= 0 and legenda(a - 1):                           # legenda em cima
        a -= 1
    a, b = int(a * fator) // 2 * 2, int(min(linhas, b + 2) * fator) // 2 * 2
    alt = b - a
    if alt > 1344:                       # vídeo cheio: fica o miolo
        c = (a + b) // 2
        alt = 1152
        a = max(0, min(hs - alt, c - alt // 2)) // 2 * 2
    elif alt < 900:                      # faixa fina (16:9 com tarja): pega mais em volta, centrado
        c = (a + b) // 2
        alt = min(900, hs)
        a = max(0, min(hs - alt, c - alt // 2)) // 2 * 2
    return a, a + alt, hs


def rosto(gravacao, t0, t1):
    """caixa média do rosto (x, y, w, h) na gravação entre t0 e t1 (YuNet). None = sem rosto."""
    import cv2
    modelo = PONTE / "yunet.onnx"
    if not modelo.exists():
        return None
    cap = cv2.VideoCapture(str(gravacao))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    caixas = []
    det = None
    for k in range(12):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int((t0 + (t1 - t0) * (k + 0.5) / 12) * fps))
        ok, f = cap.read()
        if not ok:
            continue
        h, w = f.shape[:2]
        if det is None:
            det = cv2.FaceDetectorYN.create(str(modelo), "", (w, h), 0.7)
        _, faces = det.detect(f)
        if faces is not None and len(faces):
            caixas.append(max(faces, key=lambda x: x[2] * x[3])[:4])
    cap.release()
    if not caixas:
        return None
    return tuple(float(v) for v in np.median(np.array(caixas), axis=0))


def recorte(cx, cy, gw, gh, asp, h):
    """janela (x, y, w, h) na câmera com proporção asp (largura/altura) e altura h, rosto no terço de cima, sem sair do
    quadro"""
    h = min(gh, h)
    w = h * asp
    if w > gw:
        w = gw
        h = w / asp
    x = min(max(0, cx - w / 2), gw - w)
    y = min(max(0, cy - h * 0.42), gh - h)
    p = lambda v: int(v) // 2 * 2
    return p(x), p(y), p(w), p(h)


# ------------------------------------------------------------------ plano de edição
NUMEROS = {"1": 1, "um": 1, "uma": 1, "2": 2, "dois": 2, "duas": 2, "3": 3, "três": 3, "tres": 3}


def palavras_dele(a_rec, cache, log=log):
    """o que ele fala, palavra por palavra (faster-whisper; placa de vídeo se der, senão processador). Guardado em
    `cache` (refazer não transcreve de novo). None = sem whisper neste PC."""
    try:
        if Path(cache).exists():
            return json.loads(Path(cache).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        pass
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        log("   (sem faster-whisper: não consigo achar a contagem 1, 2, 3 — a abertura antes do play fica de fora)")
        return None
    try:
        import transcrever as TR
        TR.dlls_nvidia()
    except Exception:  # noqa: BLE001
        pass
    for dev, ct in (("cuda", "int8_float16"), ("cpu", "int8")):
        try:
            m = WhisperModel("small", device=dev, compute_type=ct)
            segs, _ = m.transcribe(a_rec, language="pt", word_timestamps=True, vad_filter=True,
                                   condition_on_previous_text=False)
            ws = [{"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2)} for sg in segs for w in (sg.words or [])]
            Path(cache).write_text(json.dumps(ws, ensure_ascii=False), encoding="utf-8")
            return ws
        except Exception as e:  # noqa: BLE001
            log(f"   (whisper na {dev} falhou: {str(e)[:90]})")
    return None


def contagens(ws):
    """onde ele conta "1, 2, 3" antes de dar o play (2º teste: antes de 2 dos 3 vídeos). Só a sequência COMPLETA
    1→2→3 em até 5 s conta — "2 a 1" de placar não é contagem. Devolve [(ini, fim)] para tirar das falas."""
    nums = [(NUMEROS[re.sub(r"[^\wêã]", "", w["w"].lower())], w["s"], w["e"]) for w in ws or []
            if re.sub(r"[^\wêã]", "", w["w"].lower()) in NUMEROS]
    out = []
    for k in range(len(nums) - 2):
        a, b, c = nums[k:k + 3]
        if (a[0], b[0], c[0]) == (1, 2, 3) and c[2] - a[1] <= 5.0:
            out.append((a[1] - 0.15, c[2] + 0.2))
    return out


def tira(falas, cortes, minimo=0.3):
    """as falas sem os trechos de `cortes` (a contagem)"""
    out = []
    for a, b in falas:
        pedacos = [(a, b)]
        for c0, c1 in cortes:
            novos = []
            for x, y in pedacos:
                if c1 <= x or c0 >= y:
                    novos.append((x, y))
                    continue
                if c0 > x:
                    novos.append((x, c0))
                if c1 < y:
                    novos.append((c1, y))
            pedacos = novos
        out += [(round(x, 2), round(y, 2)) for x, y in pedacos if y - x >= minimo]
    return out


def plano_do_video(trechos, falas, dur_video, prox_ini, ant_fim, abertura=True):
    """peças na linha do tempo da GRAVAÇÃO: tocando / pausa / depois (comentário final)."""
    pecas = []
    r0 = trechos[0][0]
    # fala dele colada antes do play (até 2,5 s antes) entra como abertura em tela cheia
    # (sem whisper não dá para separar da contagem "1, 2, 3" que ele faz antes do play: aí não tem abertura)
    antes = [f for f in falas if r0 - 2.5 <= f[1] <= r0 + 0.3 and f[0] >= ant_fim and f[0] < r0] if abertura else []
    if antes:
        pecas.append({"tipo": "depois", "a": max(ant_fim, antes[0][0] - 0.15), "b": r0})
    for i, (a, b, v) in enumerate(trechos):
        pecas.append({"tipo": "toca", "a": a, "b": b, "v": v})
        if i + 1 < len(trechos):
            prox = trechos[i + 1][0]
            if prox - b > 0.15:
                pecas.append({"tipo": "pausa", "a": b, "b": prox, "v": v + (b - a)})
    fim_vid = trechos[-1][1]
    # depois do vídeo: as falas dele em sequência (no máx. 6 s de silêncio entre elas), até o próximo vídeo começar
    limite = prox_ini if prox_ini else 1e9
    depois, ult = [], fim_vid
    for f in falas:
        if f[1] <= fim_vid or f[0] >= limite:
            continue
        if f[0] - ult > 6:
            break
        depois.append(f)
        ult = f[1]
    if depois:
        pecas.append({"tipo": "depois", "a": fim_vid, "b": min(limite, depois[-1][1] + 0.35)})
    return enxuga(pecas, falas)


def enxuga(pecas, falas):
    """corta silêncio dele de mais de 1,2 s dentro das pausas e do comentário final (deixa 0,4 s)"""
    out = []
    for p in pecas:
        if p["tipo"] == "toca":
            out.append(p)
            continue
        dentro = [(max(p["a"], f[0] - 0.2), min(p["b"], f[1] + 0.25)) for f in falas if f[1] > p["a"] and f[0] < p["b"]]
        if not dentro:
            if p["tipo"] == "pausa" and p["b"] - p["a"] <= 1.2:
                out.append(p)
            continue
        blocos = []
        for a, b in dentro:
            if blocos and a - blocos[-1][1] <= 1.2:
                blocos[-1][1] = max(blocos[-1][1], b)
            else:
                blocos.append([a, b])
        for a, b in blocos:
            q = dict(p, a=round(a, 2), b=round(b, 2))
            out.append(q)
    return out


def destaques(pecas, falas, minimo=1.4, espaco=7.0):
    """os comentários MAIS IMPORTANTES no meio do vídeo (pedido de 01/dez: "alguns zooms como o do final no meio"): as
    falas mais longas (≥ 1,4 s) enquanto o vídeo toca ou está pausado, no máx. uma a cada 7 s. Nelas a câmera vai para
    TELA CHEIA e o vídeo abaixa mais."""
    meio = [p for p in pecas if p["tipo"] in ("toca", "pausa")]
    cands = [f for f in falas if f[1] - f[0] >= minimo and any(p["a"] - 0.2 <= f[0] and f[1] <= p["b"] + 0.5 for p in meio)]
    cands.sort(key=lambda f: f[0] - f[1])             # mais longa primeiro
    escolhidas = []
    for f in cands:
        if all(abs(f[0] - e[0]) >= espaco for e in escolhidas):
            escolhidas.append(f)
    return [(round(max(0, a - 0.1), 2), round(b + 0.3, 2)) for a, b in sorted(escolhidas)]


def nivel(a, janelas=None, limiar=-50.0):
    """volume típico (mediana em dB dos pedaços de 50 ms acima do limiar), só dentro das janelas se vierem"""
    j = 800
    if a.size < j:
        return -30.0
    q = 20 * np.log10(np.sqrt((a[:a.size // j * j].reshape(-1, j) ** 2).mean(1)) + 1e-9)
    if janelas:
        m = np.zeros(q.size, bool)
        for s_, e_ in janelas:
            m[int(s_ * 20):int(e_ * 20)] = True
        q = q[m]
    q = q[q > limiar]
    return float(np.median(q)) if q.size else -30.0


def _env(janelas, pre, pos):
    """0→1→0 com rampa (pre s antes, pos s depois) em cada janela — expressão do ffmpeg em t"""
    if not janelas:
        return "0"
    return "min(1," + "+".join(f"clip((t-{a - pre:.3f})/{pre},0,1)*clip(({b + pos:.3f}-t)/{pos},0,1)" for a, b in janelas) + ")"


# ------------------------------------------------------------------ render
def render(peca_lst, gravacao, video, falas, faixa, cam_box, cam_full, saida, credito, tmp, ganho=0.0, alvo=-16.0,
           dest=()):
    """cada peça vira um mp4 1080x1920/30 fps com áudio; depois tudo emendado e o volume nivelado.
    ganho/alvo: a voz dele sobe `ganho` dB e o que passar de `alvo` dB é comprimido (no 1º teste ela ficou 9 dB abaixo
    do vídeo). dest: os comentários importantes (tempo da gravação) → tela cheia e o vídeo abaixa mais."""
    tmp.mkdir(parents=True, exist_ok=True)
    voz = (f"highpass=f=90,volume={ganho:.1f}dB,"
           f"acompressor=threshold={alvo + 3:.1f}dB:ratio=3:attack=8:release=200:makeup=1")   # só os picos
    ya, yb = faixa[:2]
    hs = faixa[2] if len(faixa) > 2 else H
    top_h = yb - ya
    cam_h = H - top_h
    x, y, w, h = cam_box[:4]
    zx, zy, zw, zh = cam_box[4:]
    fx, fy, fw, fh = cam_full
    partes = []
    cred = tmp / "credito.png"
    selo_credito(credito, cred)
    for i, p in enumerate(peca_lst):
        d = round(p["b"] - p["a"], 3)
        n = max(1, round(d * FPS))
        out = tmp / f"p{i:03d}.mp4"
        fz = [(max(0.0, f[0] - p["a"]), min(d, f[1] - p["a"])) for f in falas if f[1] > p["a"] and f[0] < p["b"]]
        zoom_en = "+".join(f"between(t,{a:.2f},{b:.2f})" for a, b in fz) or "0"
        fd = [(max(0.0, a - p["a"]), min(d, b - p["a"])) for a, b in dest if b > p["a"] and a < p["b"]]
        cheia_en = "+".join(f"between(t,{a:.2f},{b:.2f})" for a, b in fd)
        if p["tipo"] == "depois":
            fc = (f"[0:v]crop={fw}:{fh}:{fx}:{fy},scale={W}:{H},setsar=1,fps={FPS}[v];"
                  f"[0:a]aresample=48000,aformat=channel_layouts=stereo,{voz},{LIMITA}[a]")
            ins = ["-ss", p["a"], "-t", d + 0.5, "-i", gravacao]
        else:
            if p["tipo"] == "toca":
                ins = ["-ss", p["a"], "-t", d + 0.5, "-i", gravacao, "-ss", p["v"], "-t", d + 0.5, "-i", video]
                topo = f"[1:v]scale={W}:{hs},crop={W}:{top_h}:0:{ya},setsar=1,fps={FPS}[topo]"
                # o vídeo limpo abaixa quando ele fala (0,32 ≈ -10 dB) e mais no comentário importante (0,12 ≈ -18 dB),
                # com rampa (sem degrau); o microfone só abre quando ele fala (o vídeo vazando nele não dobra o som)
                duck = f"max(0.1,1-0.68*{_env(fz, 0.12, 0.3)}-0.2*{_env(fd, 0.12, 0.3)})"
                som = (f"[1:a]aresample=48000,aformat=channel_layouts=stereo,volume='{duck}':eval=frame[va];"
                       f"[0:a]aresample=48000,aformat=channel_layouts=stereo,{voz},"
                       f"volume='{_env(fz, 0.15, 0.35)}':eval=frame[ca];"
                       f"[va][ca]amix=inputs=2:normalize=0:duration=first,{LIMITA}[a]")
            else:   # pausa: o quadro em que ele parou, congelado
                ins = ["-ss", p["a"], "-t", d + 0.5, "-i", gravacao, "-ss", max(0, p["v"] - 0.05), "-i", video]
                topo = (f"[1:v]trim=end_frame=1,scale={W}:{hs},crop={W}:{top_h}:0:{ya},setsar=1,loop=-1:1,"
                        f"trim=duration={d + 0.4},fps={FPS}[topo]")
                som = f"[0:a]aresample=48000,aformat=channel_layouts=stereo,{voz},{LIMITA}[a]"
            ins += ["-i", cred]
            cam = (f"[0:v]split={3 if fd else 2}[c1][c2]{'[c3]' if fd else ''};"
                   f"[c1]crop={w}:{h}:{x}:{y},scale={W}:{cam_h},setsar=1[cb];"
                   f"[c2]crop={zw}:{zh}:{zx}:{zy},scale={W}:{cam_h},setsar=1[cz];"
                   f"[cb][cz]overlay=0:0:enable='{zoom_en if p['tipo'] == 'toca' else 1}',fps={FPS}[cam]")
            if fd:   # comentário importante: ele em TELA CHEIA por cima de tudo (igual ao final)
                cam += f";[c3]crop={fw}:{fh}:{fx}:{fy},scale={W}:{H},setsar=1,fps={FPS}[cf]"
                fc = (f"{topo};{cam};[topo][cam]vstack=2[m];[m][2:v]overlay=24:24[mc];"
                      f"[mc][cf]overlay=0:0:enable='{cheia_en}'[v];{som}")
            else:
                fc = (f"{topo};{cam};[topo][cam]vstack=2[m];[m][2:v]overlay=24:24[v];{som}")
        ff([*ins, "-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-frames:v", n, "-t", n / FPS,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-r", FPS,
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out])
        partes.append(out)
    lst = tmp / "lista.txt"
    lst.write_text("".join(f"file '{Path(a).as_posix()}'\n" for a in partes), encoding="utf-8")
    junto = tmp / "junto.mp4"
    ff(["-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", junto])
    ff(["-i", junto, "-c:v", "copy", "-af", volume_final(junto), "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart", saida])
    return saida


def volume_final(arq):
    """loudnorm em 2 passadas (linear): sobe/abaixa TUDO por igual até -14 LUFS. O de 1 passada é dinâmico e achatava a
    diferença voz × vídeo que a montagem acertou."""
    base = "loudnorm=I=-14:TP=-1.5:LRA=20"
    try:
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(arq), "-vn", "-af", base + ":print_format=json",
                            "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
        m = json.loads(r.stderr[r.stderr.rindex("{"):r.stderr.rindex("}") + 1])
        return (f"{base}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
                f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    except Exception:  # noqa: BLE001
        return base


def selo_credito(txt, saida):
    from PIL import Image, ImageDraw, ImageFont
    try:
        f = ImageFont.truetype(str(PONTE / "fonts" / "TikTokSans.ttf"), 30)
    except OSError:
        f = ImageFont.load_default()
    larg = int(f.getlength(txt)) + 36
    im = Image.new("RGBA", (max(larg, 40), 50), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rounded_rectangle([0, 0, im.width - 1, 49], radius=25, fill=(0, 0, 0, 150))
    dr.text((18, 25), txt, font=f, fill=(255, 255, 255, 230), anchor="lm")
    im.save(saida)


# ------------------------------------------------------------------ principal
def destino_padrao(gravacao=None):
    """`Meu Drive\\DETTO\\Reacts\\<nome da gravação>` (o OBS já nomeia com data e hora: cada sessão numa pasta)"""
    sub = Path(str(gravacao)).stem if gravacao else f"{dt.date.today():%Y-%m-%d}"
    try:
        sys.path.insert(0, str(TOOLS / "painel"))
        import edicao as ED
        r = ED.drive_raiz()
        if r:
            return Path(r) / "DETTO" / "Reacts" / sub
    except Exception:  # noqa: BLE001
        pass
    return raiz_local() / "reacts" / sub


def raiz_local():
    import os
    for v in ("DETTO_MIDIA", "DETTO_RAIZ"):
        if os.environ.get(v):
            return Path(os.environ[v])
    for d in ("E:/DETTO", "D:/DETTO", "C:/DETTO"):
        if Path(d).exists():
            return Path(d)
    return Path.home() / "DETTO"


def ja_baixado(url, pasta):
    """o vídeo deste link já está na pasta de trabalho? (refazer não baixa de novo: no 2º teste o Instagram barrou o
    2º download do mesmo post — "rate-limit for accessing posts anonymously")"""
    try:
        for ij in Path(pasta).glob("*.info.json"):
            info = json.loads(ij.read_text(encoding="utf-8"))
            vid = str(info.get("id") or "")
            mp4 = ij.with_name(ij.name[:-len(".info.json")] + ".mp4")
            if len(vid) >= 6 and vid in url and mp4.exists() and mp4.stat().st_size > 50_000:
                return mp4, info
    except (OSError, ValueError):
        pass
    return None, None


def titulo_do(info):
    """1ª linha da legenda do post sem hashtag; legenda que não é em português/inglês (os reels de anime japonês do 2º
    teste) vira react @perfil"""
    t = (info.get("description") or info.get("title") or "").split("\n")[0]
    t = re.sub(r"#\S+", " ", t)
    t = re.sub(r"\s+", " ", t).strip(" -|·")[:90]
    if len(re.findall(r"[A-Za-zÀ-ÿ]", t)) < 4:
        a = arroba(info)
        return f"react @{a}" if a else "react"
    return t


def arroba(info):
    """@ do perfil: no Instagram o uploader_id é número e o @ vem em channel; no TikTok o @ é o uploader; no YouTube é o
    uploader_id (@canal)"""
    for k in ("uploader_id", "channel", "uploader"):
        v = str(info.get(k) or "").strip().lstrip("@")
        if v and not v.isdigit() and re.fullmatch(r"[A-Za-z0-9._-]{2,40}", v):
            return v
    return str(info.get("uploader") or info.get("channel") or "").strip()


def slug(t):
    t = "".join(c for c in (t or "") if ord(c) < 0x2600 or 0x2E80 <= ord(c) < 0xFE00)    # sem emoji no nome do arquivo
    t = re.sub(r"[\\/:*?\"<>|#\n\r“”]+", " ", t).strip()
    return re.sub(r"\s+", " ", t)[:70] or "react"


def roda(gravacao, links, saida=None, refazer=False, trabalho=None, log=log):
    from reels import baixa
    gravacao = Path(gravacao)
    saida = Path(saida) if saida else destino_padrao(gravacao)
    saida.mkdir(parents=True, exist_ok=True)
    # downloads e pedaços ficam FORA do Drive (não sincroniza lixo de 40 MB); no Drive só os prontos
    tmp = Path(trabalho) if trabalho else raiz_local() / "reacts_trabalho" / saida.name
    tmp.mkdir(parents=True, exist_ok=True)
    estado_arq = saida / "react_lote.json"
    est = json.loads(estado_arq.read_text(encoding="utf-8")) if estado_arq.exists() and refazer else {}
    log(f"gravação: {gravacao.name} ({dur(gravacao):.0f} s) · {len(links)} link(s)")
    a_rec = pcm(gravacao)
    Dg = fluxo(a_rec)
    falas = fala(a_rec)
    voz_db = nivel(a_rec, falas, LIMIAR_FALA_DB)
    log(f"   você fala em {len(falas)} trecho(s) (sua voz em {voz_db:.0f} dB)")
    # a contagem "1, 2, 3" antes do play não entra no vídeo (nem como fala, nem como abertura)
    ws = palavras_dele(a_rec, tmp / f"palavras_{gravacao.stem}.json", log)
    cont = contagens(ws)
    if cont:
        falas = tira(falas, cont)
        log(f"   achei {len(cont)} contagem(ns) \"1, 2, 3\" ({', '.join(f'{a:.0f} s' for a, _ in cont)}): fica(m) de fora")
    videos = []
    for i, url in enumerate(links):
        mp4, info = ja_baixado(url, tmp / "videos")
        if mp4:
            log(f"[{i + 1}/{len(links)}] já baixado: {url}")
        else:
            log(f"[{i + 1}/{len(links)}] baixando {url}")
            mp4, info = baixa(url, tmp / "videos", timeout=600)
        if not mp4:
            log(f"   ⚠ NÃO baixou ({str(info)[:160]}) — pulo este e sigo")
            videos.append(None)
            continue
        info = info if isinstance(info, dict) else {}
        videos.append({"url": url, "arq": str(mp4), "titulo": titulo_do(info),
                       "autor": arroba(info),
                       "dur": dur(mp4)})
    cursor, feitos = 0, []
    planos = est.get("videos") or [None] * len(videos)
    for i, v in enumerate(videos):
        if not v:
            continue
        if planos[i] and planos[i].get("trechos"):
            trechos = [tuple(t) for t in planos[i]["trechos"]]
            log(f"[{i + 1}] uso os trechos do react_lote.json")
        else:
            Dv = fluxo(pcm(v["arq"]))
            trechos, jans = acha_trechos(Dv, Dg, cursor, log)
            if not trechos:
                log(f"[{i + 1}] ⚠ NÃO achei este vídeo na gravação (o som dele não apareceu no microfone?). "
                    f"{len([j for j in jans if j['s'] >= 0.12])}/{len(jans)} janelas boas.")
                continue
            boas = sum(1 for j in jans if j["s"] >= 0.12 and j["m"] >= 0.025)
            log(f"[{i + 1}] achado: começa em {trechos[0][0]:.2f} s da gravação, termina em {trechos[-1][1]:.2f} s"
                + (f", {len(trechos) - 1} pausa(s)" if len(trechos) > 1 else "") + f" ({boas}/{len(jans)} janelas casaram)")
        v["trechos"] = [list(map(lambda x: round(x, 2), t)) for t in trechos]
        cursor = max(cursor, int(trechos[-1][1] * 100) - 50)
        feitos.append(i)
    # o próximo vídeo limita o comentário final do anterior
    for k, i in enumerate(feitos):
        v = videos[i]
        prox = videos[feitos[k + 1]]["trechos"][0][0] if k + 1 < len(feitos) else None
        ant = videos[feitos[k - 1]]["trechos"][-1][1] if k > 0 else 0
        v["pecas"] = plano_do_video([tuple(t) for t in v["trechos"]], falas, v["dur"], prox, ant, abertura=ws is not None)
        p_ant = (planos[i] or {}) if i < len(planos) else {}
        v["destaques"] = [list(x) for x in (p_ant.get("destaques") if "destaques" in p_ant
                                            else destaques(v["pecas"], falas))]
        # voz dele ~5 dB acima do vídeo no resultado (o compressor come ~2,5 dB) (no 1º teste ficou 9 dB abaixo: "meu áudio ficou muito baixo")
        alvo = nivel(pcm(v["arq"])) + 8
        v["voz"] = {"ganho": round(max(0.0, min(20.0, alvo - voz_db)), 1), "alvo": round(alvo, 1)}
    estado_arq.write_text(json.dumps({"gravacao": str(gravacao), "videos": videos}, ensure_ascii=False, indent=1),
                          encoding="utf-8")
    prontos = []
    for k, i in enumerate(feitos):
        v = videos[i]
        a0, a1 = v["pecas"][0]["a"], v["pecas"][-1]["b"]
        cara = rosto(gravacao, a0, a1)
        gw, gh = 1920, 1080
        try:
            import cv2
            cap = cv2.VideoCapture(str(gravacao))
            gw, gh = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            cap.release()
        except Exception:  # noqa: BLE001
            pass
        faixa = faixa_util(v["arq"])
        cam_h = H - (faixa[1] - faixa[0])
        if cara:
            cx, cy, fh = cara[0] + cara[2] / 2, cara[1] + cara[3] / 2, cara[3]
        else:
            cx, cy, fh = gw / 2, gh * 0.4, gh / 3.4
            log("   ⚠ não achei seu rosto: enquadro o meio da câmera")
        # normal: rosto com ~1/2,6 da altura (webcam perto = quadro inteiro); falando: o mesmo quadro 1,28x mais perto
        base = recorte(cx, cy, gw, gh, W / cam_h, fh * 2.6)
        zoom = recorte(cx, cy, gw, gh, W / cam_h, base[3] / ZOOM_FALA)
        cheia = recorte(cx, cy, gw, gh, W / H, fh * 3.2)
        nome = f"{i + 1:02d} - {slug(v['titulo'])}"     # o número é a posição do link na lista dele
        arq = saida / f"{nome}.mp4"
        log(f"[{i + 1}] montando: em cima {faixa[0]}-{faixa[1]} px do vídeo, câmera {base[2]}x{base[3]} (zoom {zoom[2]}x{zoom[3]})"
            f", {len(v['pecas'])} peça(s), {len(v['destaques'])} comentário(s) em tela cheia no meio, sua voz +{v['voz']['ganho']} dB")
        credito = f"📹 @{v['autor']}" if v["autor"] else "📹 vídeo original"
        render(v["pecas"], gravacao, v["arq"], falas, faixa, base + zoom, cheia, arq, credito.replace("📹 ", "vídeo: "), tmp / f"v{i}",
               ganho=v["voz"]["ganho"], alvo=v["voz"]["alvo"], dest=[tuple(x) for x in v["destaques"]])
        shutil.rmtree(tmp / f"v{i}", ignore_errors=True)
        (saida / f"{nome}.txt").write_text(
            f"REAGINDO: {v['titulo']}\n\nVídeo original: @{v['autor']} ({v['url']})\n\n#react #futebol #detto\n",
            encoding="utf-8")
        log(f"[{i + 1}] PRONTO: {arq} ({dur(arq):.0f} s)")
        prontos.append(str(arq))
    log(f"FIM: {len(prontos)} de {len(links)} react(s) prontos em {saida}")
    return prontos


def main():
    ap = argparse.ArgumentParser(description="react em lote: uma gravação, vários links na ordem")
    ap.add_argument("--gravacao", required=True)
    ap.add_argument("--link", action="append", default=[])
    ap.add_argument("--links", default="", help="arquivo .txt com um link por linha (na ordem em que você reagiu)")
    ap.add_argument("--saida", default="")
    ap.add_argument("--refazer", action="store_true", help="usa os trechos corrigidos no react_lote.json")
    ap.add_argument("--trabalho", default="", help="pasta dos downloads e pedaços (padrão: <DETTO>/reacts_trabalho)")
    a = ap.parse_args()
    links = list(a.link)
    if a.links:
        links += [l.strip() for l in Path(a.links).read_text(encoding="utf-8-sig").splitlines() if l.strip().startswith("http")]
    if not links:
        ap.error("nenhum link")
    roda(a.gravacao, links, a.saida or None, a.refazer, a.trabalho or None)


if __name__ == "__main__":
    main()
