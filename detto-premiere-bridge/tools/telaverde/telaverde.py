# -*- coding: utf-8 -*-
"""TELA VERDE — vídeo no estilo do Eduardo Bellini (09/dez): você grava SÓ FALANDO o roteiro e sai o vídeo pronto.

    python tools\\telaverde\\telaverde.py "<gravação>" [--titulo "A nova bola do Brasileirão é a mais bonita?"]
           [--roteiro roteiro.txt] [--imagens <pasta>] [--saida <pasta>] [--refazer] [--sem-internet]

O que sai (9:16, 1080x1920, 30 fps):
  - os SILÊNCIOS e as frases que você recomeçou ("o Neymar… o Neymar chorou") saem; sobra só a fala, em cortes secos;
  - você RECORTADO (sem o fundo, como o efeito "Tela Verde" do TikTok) na metade de baixo;
  - em cima, a IMAGEM DO QUE VOCÊ ESTÁ FALANDO, trocando a cada frase (2,5 a 6 s), com zoom lento; atrás de você a
    mesma imagem desfocada. Você NUNCA fica em cima da imagem principal (a conferência mede);
  - o TÍTULO amarelo com contorno preto e a sirene, logo acima da sua cabeça — SÓ se você der um (--titulo ou linha
    "TÍTULO:" no roteiro); sem título, sem nada escrito (pedido dele 09/dez: "não precisa de título agora");
  - trilha baixinha se tiver música em `<DETTO>\\telaverde\\trilhas` (mp3/m4a/wav).

De onde vêm as imagens, nesta ordem (09/dez, ELE decidiu: "pode ser mesmo com direitos... pode ser de transmissão,
como vai ser para Reels do TikTok e do Instagram, mesmo que seja lances curtos"):
  1. a SUA pasta `imagens` (ao lado da gravação, ou --imagens): `03.jpg` (ou `03 - qualquer.mp4`) vai na cena 3;
     `neymar santos.jpg` vai na 1ª cena que fala "neymar" e "santos";
  2. CLIPE do YouTube (lance, melhores momentos, notícia): só um pedaço de ~8 s, com os cookies do PC (reels.ytdlp);
  3. FOTO da internet (Bing/DuckDuckGo/Commons pelo busca_imagem.py, o título tem de citar o nome);
  4. Pexels/Pixabay/Commons/Openverse livres. `--so-livre` = só estes (o modo antigo, para o YouTube monetizado).
  De onde veio cada uma vai para `creditos.txt`.
  Sem imagem: um cartão escuro com o assunto escrito (fica em VERMELHO na folha de conferência).

Saída: `Meu Drive\\DETTO\\TelaVerde\\<nome da gravação>\\` (sem Drive: `<DETTO>\\telaverde\\prontos\\...`):
  `<nome>.mp4`, `creditos.txt`, `conferir.jpg` (um quadro por cena), `conferencia.txt`, `cenas.json`.
TROCAR UMA IMAGEM: ponha a sua em `imagens\\NN.jpg` (NN = número da cena na folha) OU edite `cenas.json` (mude o
"termo" e apague o "arquivo") e rode de novo com --refazer: não transcreve de novo, só refaz o que mudou.
"""
import argparse
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

os.environ.setdefault("GLOG_minloglevel", "2")      # o MediaPipe fala muito no terminal
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
AQUI = Path(__file__).resolve().parent
TOOLS = AQUI.parent
PONTE = TOOLS.parent
FONTES = PONTE / "fonts"
W, H, FPS = 1080, 1920, 30
AREA = 1010            # altura da imagem principal (de cima até aqui); você fica embaixo
ALT_PESSOA = 1000      # altura máxima do seu recorte (de baixo para cima)
IMG_EXT = {".jpg", ".jpeg", ".png", ".webp"}
VID_EXT = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}
MUS_EXT = {".mp3", ".m4a", ".wav", ".aac", ".ogg"}
UA = "DETTO-telaverde/1.0 (editor de video pessoal)"
# licenças que deixam usar em vídeo monetizado e recortar (NC = não comercial e ND = sem modificar ficam FORA)
LIVRES = ("cc0", "pdm", "public domain", "domínio público", "cc-by", "cc by", "by", "by-sa", "cc-by-sa", "cc by-sa", "pd")
PALAVRA_VAZIA = set("""a o as os um uma uns umas de do da dos das no na nos nas em e é ou que se pra para por com sem
mais menos muito muita mas mesmo isso esse essa este esta aqui ali la lá ele ela eles elas eu voce você vocês tu nós
nos me te lhe meu minha seu sua teu tua já ja não nao sim tá ta né ne então entao tipo assim aí ai cara gente
ser foi era vai vou tem ter tinha está estão estava fazer faz fez como quando onde porque pq qual quais quem
ao aos à às pelo pela pelos pelas num numa até ate também tambem só so agora hoje ontem amanhã depois antes
coisa coisas vez vezes ano anos dia dias aqui lá bem bom boa todo toda todos todas nada tudo algo alguém""".split())
INICIO_FRASE_COMUM = {"Mas", "E", "O", "A", "Os", "As", "Eu", "Ele", "Ela", "Então", "Isso", "Esse", "Essa", "Agora",
                      "Rapaziada", "Pessoal", "Fala", "Bom", "Bora", "Vamos", "Ontem",
                      "Hoje", "Gente", "Cara", "Galera", "Olha", "Porque", "Só", "Tipo", "Aí", "Já", "Não", "Sim"}


def log(m):
    print(m, flush=True)


def norm(s):
    s = unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def le_json(f, padrao=None):
    try:
        return json.loads(Path(f).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return padrao


def grava_json(f, d):
    tmp = Path(str(f) + ".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, f)


def roda(cmd, tempo=1800, o_que="ffmpeg"):
    """roda com PRAZO e devolve o erro REAL (as últimas linhas do ffmpeg), nunca um 'falhou' sem motivo"""
    try:
        r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=tempo)
    except subprocess.TimeoutExpired:
        raise RuntimeError(f"{o_que}: passou de {tempo} s e foi parado")
    if r.returncode != 0:
        fim = " | ".join([l for l in (r.stderr or "").strip().splitlines() if l.strip()][-4:])
        raise RuntimeError(f"{o_que} falhou: {fim[:600]}")
    return r


def sonda(f):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate:format=duration",
                        "-of", "json", str(f)], capture_output=True, text=True, timeout=60)
    d = json.loads(r.stdout or "{}")
    v = next((s for s in d.get("streams", []) if s.get("codec_type") == "video"), {})
    a = any(s.get("codec_type") == "audio" for s in d.get("streams", []))
    try:
        n, q = (v.get("r_frame_rate") or "30/1").split("/")
        fps = float(n) / float(q or 1)
    except (ValueError, ZeroDivisionError):
        fps = 30.0
    return {"w": int(v.get("width") or 0), "h": int(v.get("height") or 0), "dur": float(d.get("format", {}).get("duration") or 0),
            "fps": fps, "audio": a}


# ------------------------------------------------------------------ pastas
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
        sys.path.insert(0, str(TOOLS / "painel"))
        import edicao
        r = edicao.drive_raiz()
        return Path(r) if r else None
    except Exception:  # noqa: BLE001
        return None


def destino_padrao(gravacao):
    nome = re.sub(r"[^\w\- ]+", "", Path(str(gravacao)).stem).strip() or time.strftime("%Y-%m-%d_%H%M")
    r = drive_raiz()
    if r:
        return Path(r) / "DETTO" / "TelaVerde" / nome
    return raiz_local() / "telaverde" / "prontos" / nome


def pasta_cache():
    p = Path(os.environ.get("DETTO_TELAVERDE_CACHE") or (raiz_local() / "telaverde" / "cache"))
    p.mkdir(parents=True, exist_ok=True)
    return p


# ------------------------------------------------------------------ fala: transcrição, frases, retomadas, cortes
def transcreve(video, saida):
    if Path(saida).exists():
        return le_json(saida, [])
    sys.path.insert(0, str(TOOLS))
    try:
        import transcrever as T
    except ImportError as e:
        raise RuntimeError(f"não consegui abrir o transcrever.py ({e})")
    import importlib.util
    if importlib.util.find_spec("faster_whisper") is None:
        raise RuntimeError("falta o faster-whisper (pip install faster-whisper) para achar as palavras da fala")
    T.dlls_nvidia()
    pal = None
    try:
        pal = T.transcrever(str(video), "small", "cuda")
    except Exception as e:  # noqa: BLE001 — sem placa/CUDA: processador
        log(f"\n   placa de vídeo indisponível ({str(e)[:80]}); transcrevendo no processador…")
    if pal is None:
        pal = T.transcrever(str(video), "small", "cpu")
    print("", flush=True)
    grava_json(saida, pal)
    return pal


def frases(pal, gap=0.45, maxdur=7.0):
    """palavras → frases: quebra em pausa > gap, em ponto final ou passando de maxdur"""
    out, cur = [], []
    for w in pal:
        if cur and (w["s"] - cur[-1]["e"] > gap or w["s"] - cur[0]["s"] > maxdur or re.search(r"[.!?]$", cur[-1]["w"])):
            out.append(cur)
            cur = []
        cur.append(w)
    if cur:
        out.append(cur)
    return [{"palavras": f, "s": f[0]["s"], "e": f[-1]["e"], "texto": " ".join(x["w"] for x in f).strip()} for f in out]


def _sem_retomada_interna(f):
    """dentro da frase: "o Galo vai o Galo vai brigar" → tira o 1º "o Galo vai" (2+ palavras repetidas logo em seguida)"""
    ps = f["palavras"]
    a = [norm(w["w"]) for w in ps]
    fora = set()
    p = 0
    while p < len(a) - 3:
        achou = None
        for q in range(p + 2, min(len(a) - 1, p + 9)):
            k = 2
            while q + k < len(a) and p + k < q and a[p + k] == a[q + k]:
                k += 1
            forte = k >= 3 or any(w not in PALAVRA_VAZIA for w in a[p:p + 2])   # "e a … e a" não é retomada
            if a[p] and a[p:p + 2] == a[q:q + 2] and forte:
                achou = q
                break
        if achou is not None:
            fora.update(range(p, achou))
            p = achou
        else:
            p += 1
    if not fora:
        return f, None
    ficam = [w for i, w in enumerate(ps) if i not in fora]
    tirado = " ".join(ps[i]["w"] for i in sorted(fora))
    return {"palavras": ficam, "s": ficam[0]["s"], "e": ficam[-1]["e"], "texto": " ".join(w["w"] for w in ficam)}, tirado


def tira_retomadas(fs):
    """frase que você RECOMEÇOU sai: a seguinte começa com as mesmas 2+ palavras, ou ela é o começo da seguinte
    ("o Neymar chorou depois…" / "o Neymar chorou depois do jogo"). Devolve (ficam, saíram)."""
    ficam, sairam = [], []
    for i, f in enumerate(fs):
        a = norm(f["texto"]).split()
        prox = norm(fs[i + 1]["texto"]).split() if i + 1 < len(fs) else []
        repete = False
        if a and prox:
            k = min(len(a), 3)
            if len(a) >= 2 and a[:k] == prox[:k]:
                repete = True
            elif len(a) <= len(prox) and prox[:len(a)] == a:
                repete = True
        if repete:
            sairam.append(f)
            continue
        f2, tirado = _sem_retomada_interna(f)
        if tirado:
            sairam.append({"texto": tirado})
        ficam.append(f2)
    return ficam, sairam


def trechos(fs, folga_ini=0.08, folga_fim=0.16, pausa_max=0.40, dur=None):
    """o que FICA da gravação (tempo da gravação): cada frase com uma folguinha; pausa > pausa_max no MEIO da frase
    também sai. Trechos colados (< 0,12 s) se juntam."""
    peda = []
    for f in fs:
        ini = f["palavras"][0]["s"]
        ant = f["palavras"][0]
        for w in f["palavras"][1:]:
            if w["s"] - ant["e"] > pausa_max:
                peda.append([ini - folga_ini, ant["e"] + folga_fim])
                ini = w["s"]
            ant = w
        peda.append([ini - folga_ini, ant["e"] + folga_fim])
    peda.sort()
    out = []
    for a, b in peda:
        a = max(0.0, a)
        if dur:
            b = min(dur, b)
        if b - a < 0.15:
            continue
        if out and a - out[-1][1] < 0.12:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return [[round(a, 3), round(b, 3)] for a, b in out]


def para_saida(t, tr):
    """tempo da gravação → tempo do vídeo editado (o que caiu num corte vai para a borda)"""
    acc = 0.0
    for a, b in tr:
        if t < a:
            return acc
        if t <= b:
            return acc + (t - a)
        acc += b - a
    return acc


def monta_cenas(fs, tr, minimo=2.0, maximo=4.0):
    """frases (as que ficaram) → cenas de 2 a 4 s no vídeo editado (ritmo de Reels): uma imagem por cena"""
    total = sum(b - a for a, b in tr)
    itens = []
    for f in fs:
        s, e = para_saida(f["s"], tr), para_saida(f["e"], tr)
        if e - s > 0.05:
            itens.append((s, e, f["texto"]))
    cenas, cur = [], None
    for s, e, txt in itens:
        if cur is None:
            cur = {"ini": s, "fim": e, "texto": txt}
        elif (e - cur["ini"] <= maximo) or (cur["fim"] - cur["ini"] < minimo):
            cur["fim"], cur["texto"] = e, (cur["texto"] + " " + txt).strip()
        else:
            cenas.append(cur)
            cur = {"ini": s, "fim": e, "texto": txt}
    if cur:
        cenas.append(cur)
    # sem buracos: cada cena vai até o começo da próxima; a 1ª começa no 0 e a última vai até o fim
    for i, c in enumerate(cenas):
        c["ini"] = 0.0 if i == 0 else cenas[i - 1]["fim"]
        c["fim"] = cenas[i + 1]["ini"] if i + 1 < len(cenas) else total
    # cena longa demais (frase comprida sem pausa) vira duas, a mesma fala
    out = []
    for c in cenas:
        d = c["fim"] - c["ini"]
        partes = max(1, int(round(d / maximo + 0.49))) if d > maximo * 1.4 else 1
        for k in range(partes):
            out.append({"ini": round(c["ini"] + d * k / partes, 3), "fim": round(c["ini"] + d * (k + 1) / partes, 3),
                        "texto": c["texto"], "parte": k + 1 if partes > 1 else 0})
    for i, c in enumerate(out):
        c["n"] = i + 1
    return out


# ------------------------------------------------------------------ o que buscar para cada cena
# nomes que a transcrição automática costuma errar (sem IA, a busca usaria o nome errado)
NOME_CERTO = {
    "flacolopes": "Flaco López", "flacolopez": "Flaco López",
    "leina": "Leila Pereira", "leyla": "Leila Pereira", "ferrera": "Ferreira",
}


def nomes_proprios(txt):
    """palavras com maiúscula que não abrem a frase ("Neymar", "Santos", "Vasco") + números de ano"""
    ws = re.findall(r"[\wÀ-ÿ'-]+", txt)
    out = []
    for i, w in enumerate(ws):
        if (w[:1].isupper() and w not in INICIO_FRASE_COMUM and len(w) > 2) or re.fullmatch(r"(19|20)\d\d", w):
            if norm(w) not in PALAVRA_VAZIA:
                out.append(NOME_CERTO.get(w.lower(), w))
    return list(dict.fromkeys(out))


def termo_simples(txt):
    """sem IA: os nomes próprios; sem nome, as 3 palavras mais longas que não são vazias"""
    np_ = nomes_proprios(txt)
    if np_:
        return " ".join(np_[:3]), "pessoa" if len(np_) <= 2 else "geral"
    ws = [w for w in norm(txt).split() if w not in PALAVRA_VAZIA and len(w) > 3]
    ws = sorted(dict.fromkeys(ws), key=len, reverse=True)[:3]
    return " ".join(ws) or "futebol estadio", "geral"


def ia_json(prompt):
    """IA de TEXTO barata (Gemini → IAs grátis). Nunca o Claude: isto roda a cada vídeo. None = sem IA."""
    sys.path.insert(0, str(TOOLS))
    try:
        import roteiro_ia as R
    except Exception as e:  # noqa: BLE001
        log(f"   IA: não abri o roteiro_ia ({str(e)[:80]})")
        return None
    txt = None
    if os.environ.get("GEMINI_API_KEY"):
        try:
            corpo = json.dumps({"contents": [{"parts": [{"text": prompt}]}],
                                "generationConfig": {"temperature": 0.3, "responseMimeType": "application/json"}}).encode()
            r = R.gerar(corpo, log=log)
            txt = r["candidates"][0]["content"]["parts"][0]["text"]
        except BaseException as e:  # noqa: BLE001 — o gerar pode sair com SystemExit (chave recusada)
            log(f"   IA: o Gemini não respondeu ({str(e)[:120]})")
    if not txt:
        try:
            txt = R.texto_gratis(prompt, json_mode=True, log=log)
        except BaseException as e:  # noqa: BLE001
            log(f"   IA: as grátis não responderam ({str(e)[:120]})")
    if not txt:
        return None
    m = re.search(r"\{.*\}", txt, re.S)
    try:
        return json.loads(m.group(0) if m else txt)
    except (ValueError, AttributeError):
        log("   IA: resposta sem JSON; sigo sem ela")
        return None


PROMPT_TERMOS = """Você edita Reels de futebol: a pessoa fala para a câmera e, num QUADRO em cima dela, passa o
que ela está falando NAQUELE momento (o lance, o gol, a taça, a pessoa). Para CADA cena abaixo, diga o que buscar.

Regras:
- A fala vem de TRANSCRIÇÃO AUTOMÁTICA e erra nomes: "Flacolopes" = Flaco López, "Leina" = Leila Pereira,
  "Abel Ferrera" = Abel Ferreira. Na "busca" e no "exige" escreva SEMPRE o nome CERTO, como a imprensa escreve.
- Mostre EXATAMENTE o que ela cita na cena: "o gol do Flaco López" → o gol do Flaco López; "levantando a taça do
  Derby das Américas" → o Palmeiras levantando essa taça; "a Leila comemorando" → Leila Pereira comemorando.
- Use as cenas vizinhas para entender "ele", "o gol dele", "esse título" (de quem/do quê se falava).
- "busca": 3 a 7 palavras para achar NO YOUTUBE ou no Google: quem + o quê + time/competição (+ ano se ela disse).
  Ex.: "gol Flaco López Palmeiras", "Palmeiras campeão Derby das Américas taça", "Leila Pereira comemorando título".
  Nada abstrato ("polêmica", "opinião"). Sem lance citado, mostre o assunto (o jogador, o clube, o estádio, o logo).
- "midia": "video" quando é AÇÃO (gol, lance, defesa, drible, comemoração, levantando taça, torcida cantando, entrevista);
  "foto" quando é a pessoa/coisa parada (jogador, presidente, técnico, escudo, logo, app, estádio).
- "en": a mesma busca em inglês. "tipo": "pessoa", "lugar", "objeto" ou "geral".
- "exige": 1 ou 2 palavras que TÊM de estar no título do vídeo/foto (o sobrenome do jogador, o nome do clube ou do
  jogo). Vazio só para cena genérica.
- Se a cena só continua o assunto da anterior, mostre OUTRA coisa do mesmo assunto (outro ângulo, a comemoração,
  o jogador), não a mesma busca.
- Para o Cartola FC: "Cartola FC" (logo/app); para jogo: os dois times e o que aconteceu ("Palmeiras x Flamengo gol").

- "assunto": o assunto do vídeo todo em 1 a 3 palavras ("Cartola FC", "Palmeiras", "Galo").
- Jogo que AINDA NÃO aconteceu (a final de sábado) não tem vídeo: "midia" "foto" (os dois escudos, a taça).
- "jogo": o JOGO de que ela fala no vídeo todo, se fala de um ("Palmeiras x Toluca"); vazio se não é sobre um jogo.
  Num lance desse jogo, a "busca" leva o jogador + os DOIS times ("gol Flaco López Palmeiras x Toluca") e o "exige"
  leva o sobrenome do jogador e o adversário (["López", "Toluca"]). Nunca busque programa de TV/debate/notícia.

Responda SÓ o JSON: {"assunto": "...", "jogo": "...", "cenas": [{"n": 1, "busca": "...", "midia": "video", "en": "...", "tipo": "...", "exige": ["..."]}]}
"""


IA_STATUS = {"termos": ""}


def assunto_da_fala(texto):
    """sem IA: o assunto do vídeo todo = a palavra que mais se repete na fala (com o "FC"/"de" que vem junto).
    Ex.: "o cartola FC vai ser extinto … o cartola …" → "cartola FC". Número solto ("2027") nunca é assunto."""
    ws = re.findall(r"[\wÀ-ÿ'-]+", texto)
    conta = {}
    for w in ws:
        k = norm(w)
        if len(k) > 3 and k not in PALAVRA_VAZIA and not k.isdigit():
            conta[k] = conta.get(k, 0) + 1
    if not conta:
        return ""
    top = max(conta, key=conta.get)
    if conta[top] < 2:
        return ""
    for i, w in enumerate(ws[:-1]):
        if norm(w) == top and re.fullmatch(r"[A-Z]{2,4}", ws[i + 1]):
            return f"{w} {ws[i + 1]}"
    return next(w for w in ws if norm(w) == top)


def _cenas_da_ia(resp, cenas):
    """a resposta da IA por número de cena. Aceita o que as IAs grátis devolvem fora do formato: "n" como texto
    ("cena 3"), lista sem "n" (vale a posição), "termo"/"query" no lugar de "busca", ou só o texto da busca."""
    if not isinstance(resp, dict):
        return {}
    lista = resp.get("cenas") or resp.get("scenes") or []
    if not isinstance(lista, list):
        return {}
    por_n = {}
    for i, x in enumerate(lista):
        if isinstance(x, str):
            x = {"busca": x}
        if not isinstance(x, dict):
            continue
        busca = next((str(x.get(k) or "").strip() for k in ("busca", "termo", "query", "search", "pesquisa")
                      if str(x.get(k) or "").strip()), "")
        if not busca:
            continue
        m = re.search(r"\d+", str(x.get("n") if x.get("n") is not None else x.get("cena") or ""))
        n = int(m.group(0)) if m else (cenas[i]["n"] if i < len(cenas) else None)
        if n is not None:
            por_n[n] = dict(x, busca=busca)
    return por_n


def jogo_da_fala(texto, assunto):
    """sem IA: "Palmeiras … contra o Toluca" → "Palmeiras x Toluca" (o time do assunto contra quem ele cita)"""
    m = re.search(r"\b([A-ZÀ-Ý][\wÀ-ÿ]+)\s+(?:x|X|vs\.?|versus)\s+([A-ZÀ-Ý][\wÀ-ÿ]+)", texto)
    if m:
        return f"{m.group(1)} x {m.group(2)}"
    time_ = (assunto or "").split()[0] if assunto else ""
    m = re.search(r"\bcontra\s+(?:o|a|os|as)?\s*([A-ZÀ-Ý][\wÀ-ÿ]+)", texto)
    if m and time_ and norm(m.group(1)) != norm(time_) and time_[:1].isupper():
        return f"{time_} x {m.group(1)}"
    return ""


def decide_termos(cenas, titulo="", roteiro="", sem_ia=False):
    """preenche termo/en/tipo/exige de cada cena (IA; sem IA, os nomes próprios) e devolve o título"""
    resp, por_n = None, {}
    IA_STATUS["termos"] = "sem IA (pedido)" if sem_ia else ""
    if not sem_ia:
        txt = PROMPT_TERMOS
        if roteiro:
            txt += f"\nROTEIRO QUE ELE LEU (para acertar a grafia dos nomes):\n{roteiro[:4000]}\n"
        txt += "\nCENAS (o que ele FALA em cada uma):\n" + "\n".join(f'{c["n"]}. "{c["texto"]}"' for c in cenas)
        for tentativa in range(3):
            if tentativa:
                log("   a IA respondeu fora do formato (sem a busca de cada cena); tento de novo em 25 s…")
                time.sleep(25)
            log(f"   pedindo à IA o que buscar em {len(cenas)} cena(s)…")
            resp = ia_json(txt)
            por_n = _cenas_da_ia(resp, cenas)
            if len(por_n) >= max(1, int(len(cenas) * 0.6)):
                break
        else:
            resp, por_n = None, {}
        IA_STATUS["termos"] = "IA" if por_n else "sem IA"
    fala = " ".join(c["texto"] for c in cenas)
    jogo = str(resp.get("jogo") or "").strip()[:60] if isinstance(resp, dict) else ""
    assunto = str(resp.get("assunto") or "").strip()[:40] if isinstance(resp, dict) else ""
    if len(assunto.split()) > 4:   # a IA mandou uma frase ("Palmeiras ganha títulos e está…"): não serve de assunto
        assunto = ""
    assunto = assunto or assunto_da_fala(fala)
    jogo = jogo or jogo_da_fala(fala, assunto)
    if assunto:
        log(f"   assunto do vídeo: {assunto}")
    if jogo:
        log(f"   jogo do vídeo: {jogo}")
    for c in cenas:
        c["jogo"], c["assunto"] = jogo, assunto
        x = por_n.get(c["n"])
        if x:
            c["termo"] = str(x["busca"]).strip()[:80]
            c["en"] = str(x.get("en") or "").strip()[:80]
            c["tipo"] = str(x.get("tipo") or "geral").strip().lower()
            ex = x.get("exige") or []
            ex = [ex] if isinstance(ex, str) else ex
            c["exige"] = [str(e).strip() for e in ex if str(e).strip()][:2]
            c["midia"] = "foto" if str(x.get("midia") or "").strip().lower().startswith("f") else "video"
            c["termo_de"] = "IA"
        else:
            c["termo"], c["tipo"] = termo_simples(c["texto"])
            c["en"], c["exige"], c["termo_de"] = "", [w for w in nomes_proprios(c["texto"])[:1]], "nomes da fala"
            # sem IA: a busca leva SEMPRE o assunto do vídeo ("cartola FC devolvendo dinheiro", não "2027")
            sobra = [w for w in c["termo"].split() if not w.isdigit() and norm(w) not in norm(assunto).split()]
            if assunto:
                c["termo"] = " ".join([assunto] + sobra[:2])
                c["exige"] = [assunto.split()[0]]
            c["midia"] = "video" if re.search(r"\b(gol|golaco|lance|defesa|drible|comemor|taca|titulo|campeao|levant)", norm(c["texto"])) else "foto"
    return titulo   # sem título dado, fica sem título (a IA não inventa)


# ------------------------------------------------------------------ achar a mídia de cada cena
def _pega(url, tempo=40, binario=True, headers=None):
    req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=tempo) as r:
        b = r.read(60 * 1024 * 1024)
    return b if binario else b.decode("utf-8", "replace")


def _baixa(url, destino, headers=None):
    if destino.exists() and destino.stat().st_size > 10_000:
        return destino
    tmp = destino.with_suffix(destino.suffix + ".baixando")
    tmp.write_bytes(_pega(url, tempo=120, headers=headers))
    os.replace(tmp, destino)
    return destino


def _ok_imagem(f, minimo=400):
    try:
        from PIL import Image
        with Image.open(f) as im:
            return min(im.size) >= minimo
    except Exception:  # noqa: BLE001
        return False


def da_pasta_dele(cena, pasta, usados):
    """`03.jpg`/`03 - x.mp4` = cena 3; senão o nome do arquivo com palavras que ele FALOU na cena"""
    if not pasta or not Path(pasta).is_dir():
        return None
    arqs = [f for f in sorted(Path(pasta).iterdir()) if f.suffix.lower() in IMG_EXT | VID_EXT]
    for f in arqs:
        m = re.match(r"^(\d{1,3})(\D|$)", f.stem)
        if m and int(m.group(1)) == cena["n"]:
            return {"arquivo": str(f), "fonte": "sua pasta de imagens", "credito": "", "licenca": "sua"}
    fala = set(norm(cena["texto"]).split()) | set(norm(cena.get("termo", "")).split())
    melhor, nota = None, 0
    for f in arqs:
        if re.match(r"^\d{1,3}(\D|$)", f.stem):
            continue
        ws = [w for w in norm(f.stem).split() if w not in PALAVRA_VAZIA and not w.isdigit()]
        if ws and all(w in fala for w in ws):
            n = len(ws) - (0.5 if str(f) in usados else 0)
            if n > nota:
                melhor, nota = f, n
    if melhor:
        return {"arquivo": str(melhor), "fonte": "sua pasta de imagens", "credito": "", "licenca": "sua"}
    return None


def pexels(termo, cache, video=True):
    chave = os.environ.get("PEXELS_API_KEY")
    if not chave or not termo:
        return None
    h = {"Authorization": chave}
    if video:
        d = json.loads(_pega("https://api.pexels.com/videos/search?" + urllib.parse.urlencode(
            {"query": termo, "orientation": "portrait", "per_page": 6}), binario=False, headers=h))
        for v in d.get("videos", []):
            arqs = sorted([f for f in v.get("video_files", []) if (f.get("height") or 0) >= 720 and (f.get("width") or 0) <= 1440],
                          key=lambda f: (f.get("height") or 0))
            if arqs:
                f = _baixa(arqs[0]["link"], cache / f"pexels_v{v['id']}.mp4")
                return {"arquivo": str(f), "fonte": "Pexels", "licenca": "Licença Pexels (uso livre)",
                        "credito": f"{v.get('user', {}).get('name', '')} — Pexels {v.get('url', '')}"}
        return None
    d = json.loads(_pega("https://api.pexels.com/v1/search?" + urllib.parse.urlencode({"query": termo, "per_page": 6}),
                         binario=False, headers=h))
    for p in d.get("photos", []):
        u = (p.get("src") or {}).get("large2x") or (p.get("src") or {}).get("original")
        if u:
            f = _baixa(u, cache / f"pexels_f{p['id']}.jpg")
            return {"arquivo": str(f), "fonte": "Pexels", "licenca": "Licença Pexels (uso livre)",
                    "credito": f"{p.get('photographer', '')} — Pexels {p.get('url', '')}"}
    return None


def pixabay(termo, cache, video=True):
    chave = os.environ.get("PIXABAY_API_KEY")
    if not chave or not termo:
        return None
    if video:
        d = json.loads(_pega("https://pixabay.com/api/videos/?" + urllib.parse.urlencode(
            {"key": chave, "q": termo, "per_page": 6, "safesearch": "true"}), binario=False))
        for v in d.get("hits", []):
            x = (v.get("videos") or {}).get("medium") or (v.get("videos") or {}).get("large") or {}
            if x.get("url"):
                f = _baixa(x["url"], cache / f"pixabay_v{v['id']}.mp4")
                return {"arquivo": str(f), "fonte": "Pixabay", "licenca": "Licença Pixabay (uso livre)",
                        "credito": f"{v.get('user', '')} — Pixabay {v.get('pageURL', '')}"}
        return None
    d = json.loads(_pega("https://pixabay.com/api/?" + urllib.parse.urlencode(
        {"key": chave, "q": termo, "per_page": 6, "safesearch": "true", "image_type": "photo"}), binario=False))
    for p in d.get("hits", []):
        u = p.get("largeImageURL") or p.get("webformatURL")
        if u:
            f = _baixa(u, cache / f"pixabay_f{p['id']}.jpg")
            return {"arquivo": str(f), "fonte": "Pixabay", "licenca": "Licença Pixabay (uso livre)",
                    "credito": f"{p.get('user', '')} — Pixabay {p.get('pageURL', '')}"}
    return None


def licenca_livre(txt):
    t = (txt or "").lower().replace("_", " ")
    if not t or "nc" in re.findall(r"[a-z]+", t) or "nd" in re.findall(r"[a-z]+", t) or "fair use" in t or "non-free" in t:
        return False
    return any(l in t for l in LIVRES)


def _limpa_html(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", str(s or ""))).strip()


def commons(termo, exige, cache):
    """Wikimedia Commons, só arquivo com licença livre p/ uso comercial; o título tem de citar o que 'exige'"""
    u = ("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=15"
         "&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1400&gsrsearch=" + urllib.parse.quote(termo))
    pages = (json.loads(_pega(u, binario=False)).get("query") or {}).get("pages") or {}
    for p in sorted(pages.values(), key=lambda p: p.get("index", 99)):
        ii = (p.get("imageinfo") or [{}])[0]
        meta = ii.get("extmetadata") or {}
        lic = (meta.get("LicenseShortName") or {}).get("value", "")
        tit = p.get("title", "")
        if not str(ii.get("mime", "")).startswith("image/") or "svg" in str(ii.get("mime", "")):
            continue
        if min(ii.get("width") or 0, ii.get("height") or 0) < 500 or not licenca_livre(lic):
            continue
        if exige and not all(norm(e) in norm(tit + " " + _limpa_html((meta.get("ImageDescription") or {}).get("value", "")))
                             for e in exige):
            continue
        url = ii.get("thumburl") or ii.get("url")
        f = _baixa(url, cache / f"commons_{hashlib.md5(url.encode()).hexdigest()[:12]}.jpg")
        if not _ok_imagem(f):
            continue
        autor = _limpa_html((meta.get("Artist") or {}).get("value", "")) or "autor no Commons"
        return {"arquivo": str(f), "fonte": "Wikimedia Commons", "licenca": lic,
                "credito": f"{tit.replace('File:', '')} — {autor} — {lic} — {ii.get('descriptionurl', '')}"}
    return None


def openverse(termo, exige, cache):
    u = ("https://api.openverse.org/v1/images/?page_size=15&license_type=commercial,modification&q=" + urllib.parse.quote(termo))
    for r in json.loads(_pega(u, binario=False)).get("results", []):
        tit = r.get("title", "") or ""
        if exige and not all(norm(e) in norm(tit + " " + " ".join(t.get("name", "") for t in r.get("tags") or [])) for e in exige):
            continue
        if min(r.get("width") or 0, r.get("height") or 0) and min(r.get("width") or 0, r.get("height") or 0) < 500:
            continue
        lic = f"CC {str(r.get('license', '')).upper()} {r.get('license_version', '')}".strip()
        if not licenca_livre(lic):
            continue
        url = r.get("url")
        if not url:
            continue
        try:
            f = _baixa(url, cache / f"openverse_{hashlib.md5(url.encode()).hexdigest()[:12]}.jpg")
        except Exception:  # noqa: BLE001
            continue
        if not _ok_imagem(f):
            continue
        return {"arquivo": str(f), "fonte": "Openverse", "licenca": lic,
                "credito": f"{tit} — {r.get('creator') or 'autor'} — {lic} — {r.get('foreign_landing_url', '')}"}
    return None


def _ytdlp(args, tempo=240):
    """o yt-dlp do projeto (cookies do PC + solver do YouTube já configurados no reels.py), com prazo"""
    sys.path.insert(0, str(TOOLS / "reels"))
    try:
        from reels import ytdlp as y
        return y(args, timeout=tempo)
    except Exception:  # noqa: BLE001
        try:
            return subprocess.run([sys.executable, "-m", "yt_dlp", "--no-warnings", "--no-playlist", *args],
                                  capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=tempo)
        except subprocess.TimeoutExpired:
            return subprocess.CompletedProcess(args, 1, "", f"yt-dlp passou de {tempo} s")


FORA_YT = re.compile(r"\b(ao vivo|live|en vivo|react|reagindo|reacao|podcast|efootball|pes 20|fifa 2\d|fifa mobile|ea fc|ea sports fc|"
                     r"ultimate team|modo carreira|career mode|ps5|ps4|xbox|fc 2\d|simulacao|gameplay|tutorial|"
                     r"jogo aberto|donos da bola|mesa redonda|bate bola|linha de passe|fox sports radio|redacao sportv|"
                     r"seleção sportv|selecao sportv|g1|jornal|noticias|noticia|boletim|debate|debatem|opiniao|analise|"
                     r"analisa|comentarista|comentaristas|resenha|cortes|corte|entrevista|coletiva|programa|pod|"
                     r"craque neto|vampeta|mauro cezar|pvc|youtuber|vlog|bastidores|treino|fala|falou|diz|disse|apos o|pos jogo|"
                     r"explica|reage|zoa|zoeira|resposta|responde|manda recado|desabafa|detona|critica|opina|parodia|vidente|"
                     r"previsao|perde a linha|perder a linha|enlouquece|surta)\b")
# canal de programa/debate (o título pode até ser "gol de fulano", mas o vídeo é gente falando)
FORA_CANAL = re.compile(r"\b(jogo aberto|donos da bola|mesa redonda|craque neto|vampeta|podcast|pod|react|resenha|"
                        r"debate|g1|ge globo|uol esporte|jovem pan|os donos)\b")
# cara de lance (o que ele quer no quadro quando fala de jogo): sem isto no título, não é o lance
LANCE_YT = re.compile(r"\b(gol|gols|golaco|golacos|lance|lances|melhores momentos|highlights|goal|goals|defesa|defesaca|"
                      r"penalti|penalty|falta|drible|assistencia|campeao|campeoes|taca|trofeu|titulo|comemora\w*|"
                      r"levanta\w*|festa|torcida|resumo|compacto|vitoria|virada|classifica\w*|goles|golazo|resumen|"
                      r"mejores momentos|jugada|jugadas|campeon|campeones|celebra\w*|festeja\w*|vence|venceu|bate|goleia|goleada|avanca)\b")
_YT_BUSCAS = {}
# 12/dez: o Palmeiras saiu com 1 lance só e não deu pra saber por quê; agora a conferência lista o que o YouTube
# devolveu em cada busca de lance e por que cada vídeo ficou de fora
YT_DIAG = []


def cita(palavra, titulo_norm):
    """a palavra exigida está no título? Aceita o nome que a transcrição errou um pouco
    ("flacolopes" acha "Flaco López", "leina" acha "Leila"): compara sem espaço/acento, por parecença."""
    from difflib import SequenceMatcher
    e = norm(palavra)
    if not e:
        return True
    if e in titulo_norm:
        return True
    ec = e.replace(" ", "")
    if len(ec) < 4:
        return False
    ts = titulo_norm.split()
    pedacos = set(ts) | {a + b for a, b in zip(ts, ts[1:])} | {a + b + c for a, b, c in zip(ts, ts[1:], ts[2:])}
    return any(abs(len(p) - len(ec)) <= 3 and SequenceMatcher(None, ec, p).ratio() >= 0.8 for p in pedacos)
_MM_USO = {}


def youtube(termo, exige, cache, usados, lance=False, recente=False, ini_fixo=None):
    """um pedaço de ~8 s de um vídeo do YouTube sobre o termo (lance, melhores momentos, notícia). Pula o começo
    (vinheta/apresentador) e não repete o mesmo vídeo no mesmo vídeo dele."""
    if not termo:
        return None
    chave = f"{termo}|{'recente' if recente else 'relevante'}"
    if chave not in _YT_BUSCAS:
        # recente: os MAIS NOVOS primeiro (o jogo de ontem, não o de 2019)
        r = _ytdlp(["--flat-playlist", "--dump-json", f"{'ytsearchdate' if recente else 'ytsearch'}25:{termo}"], tempo=150)
        achados = []
        for linha in (r.stdout or "").splitlines():
            try:
                v = json.loads(linha)
            except ValueError:
                continue
            if isinstance(v, dict) and v.get("id"):
                achados.append(v)
        if not achados and r.returncode != 0:
            raise RuntimeError((r.stderr or "busca falhou").strip().splitlines()[-1][:160])
        _YT_BUSCAS[chave] = achados
    ex = [e for e in exige if norm(e)]
    if lance:
        YT_DIAG.append(f"busca “{termo}” ({'mais novos' if recente else 'relevância'}): {len(_YT_BUSCAS[chave])} vídeo(s)")
    # 1º os vídeos curtos (até 2 min: quase sempre É o lance), depois os longos (melhores momentos/notícia)
    todos = _YT_BUSCAS[chave]
    curtos = [v for v in todos if 0 < float(v.get("duration") or 0) <= 120]
    for v in curtos + [v for v in todos if v not in curtos]:
        tit = v.get("title") or ""
        dur = float(v.get("duration") or 0)
        if v["id"] in usados or FORA_YT.search(norm(tit)) or (dur and not 6 <= dur <= 1800) or v.get("live_status") == "is_live":
            if lance and v["id"] not in usados and len(YT_DIAG) < 400:
                m = FORA_YT.search(norm(tit))
                YT_DIAG.append(f"  pulei “{tit[:60]}” ({'palavra ' + repr(m.group(0)) if m else 'duração/ao vivo'})")
            continue
        if ex and not all(cita(e, norm(tit)) for e in ex):
            if lance:
                log(f"      YouTube: pulei “{tit[:60]}” (não cita {', '.join(ex)})")
                YT_DIAG.append(f"  pulei “{tit[:60]}” (não cita {', '.join(ex)})")
            continue
        canal = norm(v.get("channel") or v.get("uploader") or "")
        if FORA_CANAL.search(canal) or (lance and not LANCE_YT.search(norm(tit))):
            if lance:
                log(f"      YouTube: pulei “{tit[:60]}” (programa/canal de debate ou sem cara de lance)")
                YT_DIAG.append(f"  pulei “{tit[:60]}” (canal de debate ou sem cara de lance)")
            continue
        if lance and dur and dur > 900:    # lance/melhores momentos não passam de 15 min (jogo inteiro/programa sim)
            YT_DIAG.append(f"  pulei “{tit[:60]}” (mais de 15 min)")
            continue
        # lance curto: o lance costuma estar no meio (antes é a jogada armando, depois o replay)
        ini = 0.0 if dur <= 15 else dur * 0.3 if dur <= 120 else min(dur * 0.22, 75.0)
        if ini_fixo is not None and dur:
            ini = min(ini_fixo, max(0.0, dur - 9))
        dest = cache / f"yt_{v['id']}_{int(ini)}.mp4"
        if not (dest.exists() and dest.stat().st_size > 50_000):
            _ytdlp(["-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080]/b", "--download-sections",
                    f"*{ini:.0f}-{ini + 8:.0f}", "--force-keyframes-at-cuts", "--match-filter", "!is_live",
                    "--merge-output-format", "mp4", "-o", str(dest), f"https://www.youtube.com/watch?v={v['id']}"], tempo=300)
        if not (dest.exists() and dest.stat().st_size > 50_000):
            YT_DIAG.append(f"  não baixou “{tit[:60]}” (o YouTube recusou o pedaço {ini:.0f}-{ini + 8:.0f} s)")
        if dest.exists() and dest.stat().st_size > 50_000 and sonda(dest)["dur"] >= 2:
            if ini_fixo is None:
                usados.add(v["id"])
            return {"arquivo": str(dest), "fonte": "YouTube", "licenca": "do dono do vídeo",
                    "credito": f"{tit} — https://www.youtube.com/watch?v={v['id']}"}
    return None


# fotos já usadas no vídeo (endereço + impressão "dh:"): 12/dez o Palmeiras saiu com a mesma foto do elenco
# em 9 cenas, porque cada busca salvava a mesma foto com outro nome e o "usados" só olhava o nome do arquivo
PULA_FOTO = set()


def foto_web(termo, exige, cache, prefere=()):
    """foto da internet (Bing/DuckDuckGo/Commons) pelo busca_imagem.py do projeto, que exige o nome no título"""
    sys.path.insert(0, str(TOOLS))
    import busca_imagem as BI
    dest = cache / f"web_{hashlib.md5((termo + '|' + ','.join(exige)).encode()).hexdigest()[:12]}.jpg"
    try:
        r = BI.buscar(termo, exige=exige, destino=dest, minimo=450, log=lambda m: None, prazo=45, pula=PULA_FOTO,
                      prefere=prefere)
    except TypeError:    # busca_imagem antigo (sem pula/prefere)
        r = BI.buscar(termo, exige=exige, destino=dest, minimo=450, log=lambda m: None, prazo=45)
    if not r:
        return None
    return {"arquivo": r["file"], "fonte": f"foto da internet ({r.get('fonte', '')})", "licenca": "do dono da foto",
            "credito": f"{r.get('titulo', '')[:80]} — {r.get('pagina') or r.get('url', '')}",
            "url_foto": r.get("url", ""), "hash_foto": r.get("hash", "")}


def busca_internet(cena, cache, falhas, so_livre=False, usados_yt=None, usados=None):
    """banco livre na ordem certa para o tipo da cena; fonte que falhou 3x seguidas é pulada no resto do vídeo"""
    termo, en, tipo, exige = cena.get("termo", ""), cena.get("en") or cena.get("termo", ""), cena.get("tipo", "geral"), cena.get("exige") or []
    usados_yt = usados_yt if usados_yt is not None else set()
    usados = usados if usados is not None else set()
    if not so_livre:   # o que ELE pediu: o LANCE de verdade do jogo que ele fala (o mais recente), ou a foto da pessoa
        jogo, assunto = cena.get("jogo") or "", cena.get("assunto") or ""
        lance = bool(jogo) or cena.get("midia") == "video"
        times = [t.strip() for t in re.split(r"\s+(?:x|vs\.?|v|versus|contra)\s+", jogo, flags=re.I) if t.strip()][:2]
        # vídeo de jogo: o título TEM de citar os dois times (nada de Chelsea 2022, interclasse, outro jogo)
        ex_clipe = list(dict.fromkeys(exige + times)) if len(times) == 2 else exige

        def melhores_momentos():
            if len(times) != 2:
                return None
            k = _MM_USO.get(jogo, 0)
            _MM_USO[jogo] = k + 1
            # sem o clipe do lance exato: um pedaço DIFERENTE dos melhores momentos do jogo a cada cena
            for q, rec in ((f"{times[0]} x {times[1]} melhores momentos", True), (f"{times[0]} x {times[1]} melhores momentos", False),
                           (f"{times[0]} {times[1]} gols", True), (f"{times[0]} vs {times[1]} highlights", False),
                           (f"{times[1]} vs {times[0]} resumen goles", False)):
                r = youtube(q, times, cache, usados_yt, lance=True, recente=rec, ini_fixo=12 + 23 * k)
                if r:
                    return r
            return None

        # foto do jogo/torneio de agora na frente (12/dez: sem isso vinha foto do elenco na Copa do Brasil)
        prefere = times + [time.strftime("%Y")] + [w for w in norm(termo).split() if len(w) > 4][:4]

        def foto(termo_, exige_):
            r = foto_web(termo_, exige_, cache, prefere=prefere)
            return r if r and r["arquivo"] not in usados else None

        clipe = [("YouTube", lambda: youtube(termo, ex_clipe, cache, usados_yt, lance=lance, recente=bool(jogo))),
                 ("YouTube", lambda: youtube(termo, ex_clipe, cache, usados_yt, lance=lance) if jogo else None),
                 ("YouTube", melhores_momentos)]
        fotos = [("Fotos", lambda: foto(termo, exige))]
        # o nome que a transcrição errou derruba o exige: tenta a mesma busca só com o time/assunto
        frouxo = times[:1] or ([assunto.split()[0]] if assunto else [])
        if jogo:   # antes da busca frouxa: "Palmeiras" sozinho dá foto de qualquer jogo/ano
            fotos.append(("Fotos", lambda: foto(f"{jogo} {termo}", times)))
        elif assunto and norm(assunto) not in norm(termo):
            fotos.append(("Fotos", lambda: foto(f"{assunto} {termo}", frouxo)))
        if frouxo and [norm(e) for e in exige] != [norm(e) for e in frouxo]:
            fotos.append(("Fotos", lambda: foto(termo, frouxo)))
        # fala de gol/empate/lance do jogo: o LANCE antes da foto, mesmo que a IA tenha pedido foto
        fala_de_lance = bool(jogo) and re.search(r"\b(gol|empat|lance|chut|defes|brocou|marc|virad|penalt|cabec)", norm(cena.get("texto", "")))
        ordem_web = fotos + clipe if cena.get("midia") == "foto" and not fala_de_lance else clipe + fotos
        for nome, fn in ordem_web:
            if falhas.get(nome, 0) >= 3:
                continue
            try:
                r = fn()
                falhas[nome] = 0
                if r:
                    return r
            except Exception as e:  # noqa: BLE001
                falhas[nome] = falhas.get(nome, 0) + 1
                log(f"      {nome}: {str(e)[:120]}")
    if tipo == "pessoa":    # jogador não está em banco de stock: direto às licenças livres, com o nome no título
        ordem = [("Commons", lambda: commons(termo, exige, cache)), ("Openverse", lambda: openverse(termo, exige, cache)),
                 ("Commons", lambda: commons(" ".join(exige) or termo, exige, cache))]
    else:
        ordem = [("Pexels", lambda: pexels(en, cache, True)), ("Pixabay", lambda: pixabay(en, cache, True)),
                 ("Pexels", lambda: pexels(en, cache, False)), ("Pixabay", lambda: pixabay(en, cache, False)),
                 ("Commons", lambda: commons(termo, exige, cache)), ("Openverse", lambda: openverse(termo, exige, cache))]
    for nome, fn in ordem:
        if falhas.get(nome, 0) >= 3:
            continue
        try:
            r = fn()
            falhas[nome] = 0
            if r:
                return r
        except Exception as e:  # noqa: BLE001
            falhas[nome] = falhas.get(nome, 0) + 1
            log(f"      {nome}: {str(e)[:100]}")
    return None


def acha_midias(cenas, pasta_imagens, sem_internet=False, so_livre=False):
    cache = pasta_cache()
    falhas, usados, usados_yt = {}, set(), set()
    PULA_FOTO.clear()
    YT_DIAG.clear()
    for c in cenas:
        if c.get("arquivo") and Path(c["arquivo"]).exists():
            usados.add(c["arquivo"])
            continue
        r = da_pasta_dele(c, pasta_imagens, usados)
        if not r and not sem_internet:
            r = busca_internet(c, cache, falhas, so_livre=so_livre, usados_yt=usados_yt, usados=usados)
            if r and r["arquivo"] in usados and c["n"] > 1 and cenas[c["n"] - 2].get("arquivo") == r["arquivo"]:
                pass  # a mesma da cena anterior: ok, é o mesmo assunto
        if r:
            c.update(r)
            usados.add(r["arquivo"])
            PULA_FOTO.update(x for x in (r.get("url_foto"), r.get("hash_foto")) if x)
            log(f"   cena {c['n']:>2}: {r['fonte']:<20} ← “{c.get('termo', '')}”")
        if not r and not sem_internet and not so_livre and c.get("jogo"):
            # 13/dez: sem foto nova, antes de repetir a anterior entra outro pedaço dos melhores momentos do jogo
            r = busca_internet(dict(c, midia="video", termo=f"{c['jogo']} melhores momentos", exige=[]), cache, falhas,
                               usados_yt=usados_yt, usados=usados)
            r = r if r and r.get("fonte") == "YouTube" else None   # só o lance; foto solta sem o nome não serve
            if r:
                c.update(r)
                usados.add(r["arquivo"])
                log(f"   cena {c['n']:>2}: {r['fonte']:<20} ← melhores momentos (não achei foto nova)")
                continue
        if r:
            pass
        elif c["n"] > 1 and cenas[c["n"] - 2].get("arquivo"):   # quadro vazio no meio quebra o ritmo: segue a anterior
            ant = cenas[c["n"] - 2]
            c.update({k: ant.get(k, "") for k in ("arquivo", "fonte", "credito", "licenca")})
            c["repetida"] = True
            log(f"   cena {c['n']:>2}: segue a imagem da cena {c['n'] - 1} ← “{c.get('termo', '')}” (não achei outra)")
        else:
            c.update({"arquivo": "", "fonte": "", "credito": "", "licenca": ""})
            log(f"   cena {c['n']:>2}: SEM IMAGEM ← “{c.get('termo', '')}” (ponha {c['n']:02d}.jpg na pasta imagens)")
    return cenas


# ------------------------------------------------------------------ desenho: título, cartão
def fonte(tam):
    from PIL import ImageFont
    for nome in ("Inter-ExtraBold.otf", "TikTokSans.ttf", "Inter-Bold.otf", "Anton-Regular.ttf"):
        f = FONTES / nome
        if f.exists():
            try:
                ft = ImageFont.truetype(str(f), tam)
                if nome == "TikTokSans.ttf":
                    try:
                        ft.set_variation_by_axes([800])
                    except Exception:  # noqa: BLE001 — fonte sem eixo de peso
                        pass
                return ft
            except OSError:
                continue
    return ImageFont.load_default()


def quebra(txt, ft, largura, draw):
    linhas, cur = [], ""
    for w in txt.split():
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=ft) <= largura or not cur:
            cur = t
        else:
            linhas.append(cur)
            cur = w
    if cur:
        linhas.append(cur)
    return linhas


def sirene(tam):
    """a 🚨 desenhada (emoji colorido não sai igual em todo PC)"""
    from PIL import Image, ImageDraw
    im = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([tam * 0.12, tam * 0.74, tam * 0.88, tam * 0.94], radius=tam * 0.06, fill=(70, 70, 78, 255))
    d.pieslice([tam * 0.2, tam * 0.16, tam * 0.8, tam * 1.3], 180, 360, fill=(232, 30, 37, 255))
    d.rectangle([tam * 0.2, tam * 0.72, tam * 0.8, tam * 0.76], fill=(232, 30, 37, 255))
    d.ellipse([tam * 0.34, tam * 0.3, tam * 0.5, tam * 0.5], fill=(255, 190, 190, 255))
    for x0, y0, x1, y1 in ((0.02, 0.26, 0.14, 0.3), (0.86, 0.26, 0.98, 0.3), (0.47, 0.0, 0.53, 0.12)):
        d.rectangle([tam * x0, tam * y0, tam * x1, tam * y1], fill=(255, 214, 0, 255))
    return im


def titulo_png(txt, saida, base_y=AREA - 26, largura=960):
    """o título amarelo com contorno preto (e a sirene), terminando logo acima da sua cabeça. Devolve (y0, y1)."""
    from PIL import Image, ImageDraw
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    txt = re.sub(r"\s+", " ", str(txt or "")).strip()
    if not txt:
        im.save(saida)
        return 0, 0
    tam = 66
    while True:
        ft = fonte(tam)
        ls = quebra(txt, ft, largura - (tam if tam else 0), d)
        if len(ls) <= 3 or tam <= 44:
            break
        tam -= 4
    alt = int(tam * 1.18)
    y0 = base_y - alt * len(ls)
    sir = sirene(int(tam * 0.95))
    for i, l in enumerate(ls):
        lw = d.textlength(l, font=ft) + (sir.width + 10 if i == 0 else 0)
        x = (W - lw) / 2
        y = y0 + i * alt
        if i == 0:
            im.alpha_composite(sir, (int(x), int(y + alt * 0.06)))
            x += sir.width + 10
        d.text((x, y), l, font=ft, fill=(255, 222, 54, 255), stroke_width=max(5, tam // 9), stroke_fill=(0, 0, 0, 255))
    im.save(saida)
    return y0, y0 + alt * len(ls)


def cartao(txt, saida):
    """sem imagem: um cartão escuro com o assunto escrito (fica marcado na conferência)"""
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (W, AREA), (18, 20, 26))
    d = ImageDraw.Draw(im)
    for y in range(AREA):
        k = y / AREA
        d.line([(0, y), (W, y)], fill=(int(18 + 30 * k), int(20 + 60 * k), int(26 + 20 * k)))
    ft = fonte(80)
    ls = quebra(str(txt or "").upper(), ft, 900, d)[:4]
    y = AREA / 2 - len(ls) * 50
    for l in ls:
        d.text(((W - d.textlength(l, font=ft)) / 2, y), l, font=ft, fill=(255, 255, 255), stroke_width=4, stroke_fill=(0, 0, 0))
        y += 100
    im.save(saida, quality=92)
    return saida


# ------------------------------------------------------------------ render
def enc():
    return ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS)]


def fundo_da_cena(c, tmp, i):
    """1080x1920: a imagem/vídeo da cena NÍTIDA em cima (0..AREA, zoom lento) + a mesma DESFOCADA no resto"""
    d = max(0.2, c["fim"] - c["ini"])
    out = tmp / f"fundo_{i:03d}.mp4"
    arq = c.get("arquivo") or ""
    if not arq or not Path(arq).exists():
        arq = str(cartao(c.get("termo") or c.get("texto", "")[:40], tmp / f"cartao_{i:03d}.jpg"))
    eh_video = Path(arq).suffix.lower() in VID_EXT
    n = max(1, int(round(d * FPS)))
    if eh_video:
        entrada = ["-stream_loop", "-1", "-i", arq]
        base = f"[0:v]fps={FPS},setsar=1,split[a][b];"
        nitida = f"[a]scale={W}:{AREA}:force_original_aspect_ratio=increase,crop={W}:{AREA}[n];"
    else:
        entrada = ["-loop", "1", "-framerate", str(FPS), "-i", arq]
        base = "[0:v]setsar=1,split[a][b];"
        # zoom lento (Ken Burns) de 1.00 a ~1.08 durante a cena, no centro
        nitida = (f"[a]scale={W * 2}:{AREA * 2}:force_original_aspect_ratio=increase,crop={W * 2}:{AREA * 2},"
                  f"zoompan=z='1+0.08*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{AREA}:fps={FPS}[n];")
    fc = (base + nitida +
          f"[b]scale={W // 4}:{H // 4}:force_original_aspect_ratio=increase,crop={W // 4}:{H // 4},boxblur=12:2,"
          f"eq=brightness=-0.12:saturation=1.1,scale={W}:{H},fps={FPS}[f];"
          f"[f][n]overlay=0:0:shortest=1,format=yuv420p[v]")
    roda(["ffmpeg", "-y", "-v", "error", *entrada, "-filter_complex", fc, "-map", "[v]", "-frames:v", str(n), "-an", *enc(), out],
         tempo=600, o_que=f"fundo da cena {c['n']}")
    return out


def junta_fundos(arqs, saida, tmp):
    lista = tmp / "fundos.txt"
    lista.write_text("".join(f"file '{Path(a).as_posix()}'\n" for a in arqs), encoding="utf-8")
    roda(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", saida], o_que="juntar os fundos")
    return saida


def corta_fala(video, tr, saida, tmp):
    """a gravação só com os trechos que ficam (vídeo + áudio, com 8 ms de fade em cada corte: sem estalo)"""
    partes = []
    for i, (a, b) in enumerate(tr):
        p = tmp / f"fala_{i:03d}.mp4"
        d = b - a
        roda(["ffmpeg", "-y", "-v", "error", "-ss", f"{a:.3f}", "-i", video, "-t", f"{d:.3f}",
              "-af", f"afade=t=in:d=0.008,afade=t=out:st={max(0.0, d - 0.012):.3f}:d=0.012", "-ar", "48000", "-ac", "2",
              "-vf", f"fps={FPS},setsar=1", *enc(), "-c:a", "aac", "-b:a", "192k", p], tempo=600, o_que=f"corte {i + 1}")
        partes.append(p)
    lista = tmp / "falas.txt"
    lista.write_text("".join(f"file '{p.as_posix()}'\n" for p in partes), encoding="utf-8")
    roda(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", saida], o_que="juntar os cortes")
    return saida


def segmentador():
    """MediaPipe (o mesmo modelo do motion/recorte.py: cabelo, boné e mãos bem recortados)"""
    sys.path.insert(0, str(TOOLS / "motion"))
    import recorte as RC
    if not RC.importa_mediapipe():
        raise RuntimeError("sem o mediapipe não dá para recortar você do fundo (pip install mediapipe)")
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions, vision
    arq, multi = RC.modelo()
    try:
        seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
            base_options=BaseOptions(model_asset_path=str(arq)), output_confidence_masks=True, output_category_mask=False))
    except Exception as e:  # noqa: BLE001
        sys.path.insert(0, str(TOOLS))
        import mp_ajuda
        dica = mp_ajuda.dica(e)
        raise RuntimeError(dica or f"o MediaPipe não abriu ({str(e)[:160]})")
    return seg, multi, mp


def mascara(seg, multi, mp, rgb, larg=384):
    import cv2
    import numpy as np
    h, w = rgb.shape[:2]
    alt = max(2, int(round(h * larg / w)))
    peq = cv2.resize(rgb, (larg, alt), interpolation=cv2.INTER_AREA)
    r = seg.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(peq)))
    m = r.confidence_masks[0].numpy_view()
    m = (1.0 - m) if multi else m
    return np.asarray(m, np.float32).squeeze()


def caixa_da_pessoa(video, seg, multi, mp, info):
    """onde você está no quadro (várias amostras): x0,x1,y0 da gravação (y1 = o pé do quadro)"""
    import numpy as np
    w, h = info["w"], info["h"]
    xs0, xs1, ys0 = [], [], []
    for k in range(12):
        t = info["dur"] * (k + 0.5) / 12
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1", "-f", "rawvideo",
                            "-pix_fmt", "rgb24", "-"], capture_output=True, timeout=60)
        if len(r.stdout) != w * h * 3:
            continue
        rgb = np.frombuffer(r.stdout, np.uint8).reshape(h, w, 3)
        m = mascara(seg, multi, mp, rgb) > 0.5
        if m.mean() < 0.02:
            continue
        ys, xs = np.nonzero(m)
        mh, mw = m.shape
        xs0.append(np.percentile(xs, 1) / mw * w)
        xs1.append(np.percentile(xs, 99) / mw * w)
        ys0.append(np.percentile(ys, 0.5) / mh * h)
    if not xs0:
        raise RuntimeError("não achei você na gravação (nenhum quadro com pessoa): a câmera estava tampada/escura?")
    x0, x1, y0 = min(xs0), max(xs1), min(ys0)
    mx = (x1 - x0) * 0.08
    x0, x1 = max(0, x0 - mx), min(w, x1 + mx)
    y0 = max(0, y0 - (h - y0) * 0.06)
    # largura par e proporção que cabe embaixo (no máx. W x ALT_PESSOA)
    cw, ch = x1 - x0, h - y0
    esc = min(ALT_PESSOA / ch, W / cw)
    ow, oh = int(cw * esc) // 2 * 2, int(ch * esc) // 2 * 2
    return {"x": int(x0) // 2 * 2, "y": int(y0) // 2 * 2, "w": int(cw) // 2 * 2, "h": int(ch) // 2 * 2, "ow": ow, "oh": oh}


def compoe(fala, fundo, titulo, saida, cx, lado="centro"):
    """quadro a quadro: fundo + você recortado embaixo + título. Mede quanto você cobre a imagem principal."""
    import cv2
    import numpy as np
    from PIL import Image
    seg, multi, mp = segmentador()
    info = sonda(fala)
    ow, oh = cx["ow"], cx["oh"]
    px = {"centro": (W - ow) // 2, "direita": W - ow, "esquerda": 0}.get(lado, (W - ow) // 2)
    py = H - oh
    leitor_cam = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(fala), "-vf",
                                   f"crop={cx['w']}:{cx['h']}:{cx['x']}:{cx['y']},scale={ow}:{oh}", "-f", "rawvideo",
                                   "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    leitor_fun = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(fundo), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                                  stdout=subprocess.PIPE)
    grava = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                              "-i", "-", *enc(), "-an", str(saida)], stdin=subprocess.PIPE)
    tit = np.asarray(Image.open(titulo).convert("RGBA"), np.float32)
    ta = tit[:, :, 3:4] / 255.0
    linhas_tit = np.nonzero(ta[:, :, 0].max(axis=1) > 0)[0]
    t0, t1 = (int(linhas_tit.min()), int(linhas_tit.max()) + 1) if len(linhas_tit) else (0, 0)
    tit_rgb, ta = tit[t0:t1, :, :3], ta[t0:t1]
    anterior = None
    n, cobre, sem_voce = 0, [], 0
    total = int(round(info["dur"] * FPS))
    try:
        while True:
            b1 = leitor_cam.stdout.read(ow * oh * 3)
            b2 = leitor_fun.stdout.read(W * H * 3)
            if len(b2) < W * H * 3:
                break
            q = np.frombuffer(b2, np.uint8).reshape(H, W, 3).astype(np.float32)
            if len(b1) == ow * oh * 3:
                cam = np.frombuffer(b1, np.uint8).reshape(oh, ow, 3)
                m = mascara(seg, multi, mp, cam)
                m = cv2.resize(m, (ow, oh), interpolation=cv2.INTER_LINEAR)
                if anterior is not None:
                    m = 0.6 * m + 0.4 * anterior   # sem tremedeira na borda
                anterior = m
                a = np.clip((m - 0.35) / 0.3, 0, 1)
                a = cv2.GaussianBlur(a, (5, 5), 0)[:, :, None]
                reg = q[py:py + oh, px:px + ow]
                q[py:py + oh, px:px + ow] = reg * (1 - a) + cam.astype(np.float32) * a
                if a.mean() < 0.02:
                    sem_voce += 1
                # quanto de VOCÊ entra na imagem principal (de cima até AREA), exceto a faixa do título
                if py < AREA:
                    dentro = a[: AREA - py, :, 0]
                    cobre.append(float((dentro > 0.5).sum()) / float(W * AREA))
            if t1 > t0:
                q[t0:t1] = q[t0:t1] * (1 - ta) + tit_rgb * ta
            grava.stdin.write(q.clip(0, 255).astype(np.uint8).tobytes())
            n += 1
            if n % 150 == 0:
                log(f"   montando: {n}/{total} quadros")
    finally:
        for p in (leitor_cam, leitor_fun):
            p.kill()
        grava.stdin.close()
        grava.wait(timeout=600)
        try:
            seg.close()
        except Exception:  # noqa: BLE001
            pass
    if grava.returncode != 0:
        raise RuntimeError("o ffmpeg não gravou o vídeo montado")
    return {"quadros": n, "cobre_max": max(cobre) if cobre else 0.0, "cobre_media": sum(cobre) / len(cobre) if cobre else 0.0,
            "sem_voce": sem_voce, "y_voce": py}


# ------------------------------------------------------------------ jeito QUADRO (o que ele pediu em 09/dez à noite)
# Você fica INTEIRO, com o fundo de onde gravou; a imagem/o lance passa num QUADRO em cima de você (como os do
# @lucastylty que ele mandou). O quadro nunca desce até a sua cabeça: se faltar espaço, o vídeo desce um pouco e o
# alto vira o seu próprio fundo desfocado.
JEITO = "quadro-5"       # o painel refaz sozinho o que foi montado num jeito antigo (igual ao JEITO do telaverde_painel)
TOPO_QUADRO = 150        # acima disso ficam o nome do perfil e a hora no Instagram/TikTok
QUADRO_W_MAX = 960
QUADRO_H_MAX = 540
QUADRO_H_MIN = 420
FOLGA_CABECA = 28


def par(x):
    return max(2, int(x) // 2 * 2)


def geometria_base(info):
    """como a sua gravação vira 1080x1920: escala até cobrir e corta o centro"""
    esc = max(W / info["w"], H / info["h"])
    sw, sh = par(info["w"] * esc + 1), par(info["h"] * esc + 1)
    return {"sw": sw, "sh": sh, "cx": (sw - W) // 2, "cy": (sh - H) // 2}


def topo_da_cabeca(fala, info, base, amostras=16):
    """o ponto mais alto da SUA CABEÇA (no quadro 1080x1920 já cortado), olhando várias amostras.
    Só as colunas do meio de você contam: mão levantada do lado não puxa o quadro pra baixo."""
    import numpy as np
    seg, multi, mp = segmentador()
    tops = []
    try:
        for k in range(amostras):
            t = info["dur"] * (k + 0.5) / amostras
            r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(fala), "-frames:v", "1", "-vf",
                                f"scale={base['sw']}:{base['sh']},crop={W}:{H}:{base['cx']}:{base['cy']}", "-f", "rawvideo",
                                "-pix_fmt", "rgb24", "-"], capture_output=True, timeout=60)
            if len(r.stdout) != W * H * 3:
                continue
            rgb = np.frombuffer(r.stdout, np.uint8).reshape(H, W, 3)
            m = mascara(seg, multi, mp, rgb) > 0.5
            if m.mean() < 0.02:
                continue
            mh, mw = m.shape
            ys, xs = np.nonzero(m)
            meio = np.median(xs)
            faixa = m[:, max(0, int(meio - mw * 0.12)):int(meio + mw * 0.12) + 1]
            linhas = np.nonzero(faixa.sum(axis=1) >= max(2, faixa.shape[1] * 0.08))[0]
            if len(linhas):
                tops.append(float(linhas.min()) / mh * H)
    finally:
        try:
            seg.close()
        except Exception:  # noqa: BLE001
            pass
    if not tops:
        return None
    return int(min(tops))


def plano_do_quadro(topo):
    """onde o quadro fica e quanto o seu vídeo desce (0 = nada) para o quadro não encostar na cabeça"""
    if topo is None:
        topo = int(H * 0.42)
    livre = topo - FOLGA_CABECA - TOPO_QUADRO
    desce = 0
    if livre < QUADRO_H_MAX:   # quadro grande como no Lucas Tylty (960x540): o seu vídeo desce o que faltar
        desce = min(480 if livre < QUADRO_H_MIN else 320, QUADRO_H_MAX - livre)
        livre += desce
    h = par(min(QUADRO_H_MAX, livre))
    y = TOPO_QUADRO + max(0, (livre - h) // 3)
    return {"topo_cabeca": topo + desce, "desce": desce, "h": h, "y": y}


def tamanho_midia(arq):
    if Path(arq).suffix.lower() in VID_EXT:
        i = sonda(arq)
        return i["w"] or 16, i["h"] or 9
    from PIL import Image
    try:
        with Image.open(arq) as im:
            return im.size
    except OSError:
        return 16, 9


def caixa_da_cena(c, plano):
    """o quadro da cena: a altura é a do plano; a largura segue a forma da imagem (de quase quadrado a 16:9)"""
    arq = c.get("arquivo") or ""
    if not arq or not Path(arq).exists():
        return None
    mw, mh = tamanho_midia(arq)
    a = min(16 / 9, max(0.8, mw / max(1, mh)))
    h = plano["h"]
    w = par(min(QUADRO_W_MAX, h * a))
    return {"x": (W - w) // 2, "y": plano["y"], "w": w, "h": h, "arquivo": arq}


def filtro_base(base, desce, rotulo="p"):
    """[0:v] → você em 1080x1920 (descido 'desce' px, com o seu fundo desfocado no alto)"""
    f = f"[0:v]fps={FPS},setsar=1,scale={base['sw']}:{base['sh']},crop={W}:{H}:{base['cx']}:{base['cy']}"
    if not desce:
        return f + f"[{rotulo}];"
    return (f + ",split[b1][b2];"
            f"[b2]scale={W // 4}:{H // 4},boxblur=14:2,scale={W}:{H}[bf];"
            f"[bf][b1]overlay=0:{desce}[{rotulo}];")


def cena_quadro(c, i, fala, base, plano, n0, n, tmp, titulo_png_=None):
    """a cena i: você (a fala dela) + o quadro com a mídia da cena + título (se tiver)"""
    out = tmp / f"cena_{i:03d}.mp4"
    cx = caixa_da_cena(c, plano)
    entrada = ["-ss", f"{n0 / FPS:.4f}", "-i", str(fala)]
    fc = filtro_base(base, plano["desce"])
    ult = "p"
    k = 1
    if cx:
        if Path(cx["arquivo"]).suffix.lower() in VID_EXT:
            entrada += ["-stream_loop", "-1", "-i", cx["arquivo"]]
            fc += (f"[{k}:v]fps={FPS},setsar=1,scale={cx['w']}:{cx['h']}:force_original_aspect_ratio=increase,"
                   f"crop={cx['w']}:{cx['h']}[m];")
        else:
            entrada += ["-loop", "1", "-framerate", str(FPS), "-i", cx["arquivo"]]
            # foto: corta puxando para cima (rosto) e zoom lento de 1.00 a 1.06
            fc += (f"[{k}:v]setsar=1,scale={cx['w'] * 2}:{cx['h'] * 2}:force_original_aspect_ratio=increase,"
                   f"crop={cx['w'] * 2}:{cx['h'] * 2}:(iw-ow)/2:(ih-oh)/4,"
                   f"zoompan=z='1+0.06*on/{max(1, n)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={cx['w']}x{cx['h']}:fps={FPS}[m];")
        if c.get("arquivo") != c.get("_anterior"):   # imagem nova entra rápida (fade de 0,15 s), não seca
            fc += "[m]format=rgba,fade=t=in:st=0:d=0.15:alpha=1[m2];"
        else:
            fc += "[m]format=rgba[m2];"
        fc += f"[{ult}][m2]overlay={cx['x']}:{cx['y']}:eof_action=repeat:format=auto[q{k}];"
        ult, k = f"q{k}", k + 1
    if titulo_png_:
        entrada += ["-loop", "1", "-i", str(titulo_png_)]
        fc += f"[{ult}][{k}:v]overlay=0:0[q{k}];"
        ult, k = f"q{k}", k + 1
    fc += f"[{ult}]format=yuv420p[v]"
    roda(["ffmpeg", "-y", "-v", "error", *entrada, "-filter_complex", fc, "-map", "[v]", "-frames:v", str(n), "-an",
          *enc(), out], tempo=900, o_que=f"cena {c['n']}")
    return out, cx


def monta_quadro(fala, cenas, tmp, titulo=""):
    """o vídeo inteiro no jeito QUADRO. Devolve o arquivo (sem som) e as medidas para a conferência."""
    info = sonda(fala)
    base = geometria_base(info)
    try:
        topo = topo_da_cabeca(fala, info, base)
        achou = topo is not None
    except Exception as e:  # noqa: BLE001
        log(f"   não consegui medir onde está a sua cabeça ({str(e)[:120]}); uso 42% da altura")
        topo, achou = None, False
    plano = plano_do_quadro(topo)
    log(f"   sua cabeça começa em y={plano['topo_cabeca']} · quadro em y={plano['y']}, altura {plano['h']}"
        + (f" · seu vídeo desceu {plano['desce']} px pra caber" if plano["desce"] else ""))
    tit = None
    if titulo:
        tit = tmp / "titulo.png"
        titulo_png(titulo, tit, base_y=min(plano["y"] + plano["h"] + 90, plano["topo_cabeca"] + 60))
    total = int(round(info["dur"] * FPS))
    partes, caixas = [], []
    for i, c in enumerate(cenas):
        c["_anterior"] = cenas[i - 1].get("arquivo") if i else None
        a = int(round(c["ini"] * FPS))
        b = total if i == len(cenas) - 1 else int(round(c["fim"] * FPS))
        if b - a < 1:
            continue
        out, cx = cena_quadro(c, i, fala, base, plano, a, b - a, tmp, tit)
        partes.append(out)
        caixas.append((c, cx))
        if (i + 1) % 5 == 0:
            log(f"   montando: cena {i + 1}/{len(cenas)}")
    montado = junta_fundos(partes, tmp / "montado.mp4", tmp)
    return montado, {"modo": "quadro", "base": base, "plano": plano, "caixas": caixas, "achou_cabeca": achou,
                     "quadros": total, "sem_voce": 0, "cobre_max": 0.0}


def confere_quadro(fala, med):
    """no meio de cada cena: quanto de VOCÊ fica escondido atrás do quadro (tem de ser ~0)"""
    import numpy as np
    out = []
    try:
        seg, multi, mp = segmentador()
    except Exception as e:  # noqa: BLE001
        return None, f"não deu pra conferir o quadro x você ({str(e)[:100]})"
    base, desce = med["base"], med["plano"]["desce"]
    try:
        for c, cx in med["caixas"]:
            if not cx:
                continue
            t = (c["ini"] + c["fim"]) / 2
            vf = f"scale={base['sw']}:{base['sh']},crop={W}:{H}:{base['cx']}:{base['cy']}"
            if desce:
                vf += f",pad={W}:{H + desce}:0:{desce},crop={W}:{H}:0:0"
            r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(fala), "-frames:v", "1", "-vf", vf,
                                "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, timeout=60)
            if len(r.stdout) != W * H * 3:
                continue
            m = mascara(seg, multi, mp, np.frombuffer(r.stdout, np.uint8).reshape(H, W, 3)) > 0.5
            mh, mw = m.shape
            y0, y1 = int(cx["y"] / H * mh), int((cx["y"] + cx["h"]) / H * mh)
            x0, x1 = int(cx["x"] / W * mw), int((cx["x"] + cx["w"]) / W * mw)
            voce = max(1, int(m.sum()))
            out.append((c["n"], float(m[y0:y1, x0:x1].sum()) / voce))
    finally:
        try:
            seg.close()
        except Exception:  # noqa: BLE001
            pass
    return out, None


def trilha():
    p = raiz_local() / "telaverde" / "trilhas"
    try:
        ms = [f for f in p.iterdir() if f.suffix.lower() in MUS_EXT]
    except OSError:
        return None
    return random.choice(ms) if ms else None


def finaliza(montado, fala, saida, dur):
    """som: a sua voz em -14 LUFS (2 passadas) + trilha baixinha (se tiver) → mp4 final"""
    musica = trilha()
    med = roda(["ffmpeg", "-v", "info", "-i", fala, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
               o_que="medir o volume").stderr
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", med, re.S)
    ln = "loudnorm=I=-14:TP=-1.5:LRA=11"
    if m:
        j = json.loads(m.group(0))
        ln += (f":measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}"
               f":measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", montado, "-i", fala]
    if musica:
        cmd += ["-stream_loop", "-1", "-i", str(musica)]
        fc = (f"[1:a]{ln},aresample=48000[v];[2:a]volume=0.07,afade=t=out:st={max(0.0, dur - 1.5):.2f}:d=1.5,aresample=48000[m];"
              f"[v][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]")
    else:
        fc = f"[1:a]{ln},aresample=48000,alimiter=limit=0.95[a]"
    cmd += ["-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
            "-t", f"{dur:.3f}", "-movflags", "+faststart", saida]
    roda(cmd, o_que="som final")
    return musica


# ------------------------------------------------------------------ conferência
def confere(final, cenas, med, fala_dur, destino, tmp):
    """antes de entregar: duração, você presente, você fora da imagem principal, silêncio que sobrou, cenas sem imagem"""
    from PIL import Image, ImageDraw
    problemas, notas = [], []
    info = sonda(final)
    if info["w"] != W or info["h"] != H:
        problemas.append(f"tamanho {info['w']}x{info['h']} (esperado {W}x{H})")
    if abs(info["dur"] - fala_dur) > 0.5:
        problemas.append(f"duração {info['dur']:.1f} s, a fala cortada tem {fala_dur:.1f} s")
    if med.get("modo") == "quadro":
        if not med.get("achou_cabeca"):
            problemas.append("não achei a sua cabeça na gravação: pus o quadro no alto às cegas, confira se não tampa você")
        tampa = [(n, f) for n, f in (med.get("tampa") or []) if f > 0.03]
        if tampa:
            problemas.append("o quadro tampa parte de você na(s) cena(s) " + ", ".join(f"{n} ({100 * f:.0f}%)" for n, f in tampa))
        elif med.get("tampa"):
            pior = max(f for _, f in med["tampa"])
            notas.append("o quadro não encosta em você em nenhuma cena" if pior < 0.002 else
                         f"o quadro encosta em no máximo {100 * pior:.1f}% de você (ponta do cabelo)")
        elif med.get("tampa_erro"):
            notas.append(med["tampa_erro"])
        if med["plano"]["desce"]:
            notas.append(f"você estava alto no quadro: o vídeo desceu {med['plano']['desce']} px pra imagem caber em cima")
    else:
        if med["quadros"] and med["sem_voce"] / med["quadros"] > 0.15:
            problemas.append(f"em {100 * med['sem_voce'] / med['quadros']:.0f}% dos quadros não achei você (luz? câmera?)")
        if med["cobre_max"] > 0.08:
            problemas.append(f"você chegou a cobrir {100 * med['cobre_max']:.0f}% da imagem principal (limite 8%)")
        else:
            notas.append("você ficou fora da imagem principal o vídeo todo" if med["cobre_max"] < 0.001 else
                         f"você encosta em no máximo {100 * med['cobre_max']:.1f}% da imagem principal (só a ponta da cabeça)")
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", str(final), "-af", "silencedetect=n=-42dB:d=0.7", "-f", "null", "-"],
                       capture_output=True, text=True, timeout=300)
    sil = re.findall(r"silence_duration: ([\d.]+)", r.stderr or "")
    if sil:
        problemas.append(f"sobrou {len(sil)} silêncio(s) de mais de 0,7 s (maior {max(map(float, sil)):.1f} s)")
    vol = re.search(r"mean_volume: (-?[\d.]+)", subprocess.run(["ffmpeg", "-v", "info", "-i", str(final), "-af", "volumedetect",
                                                                  "-f", "null", "-"], capture_output=True, text=True, timeout=300).stderr or "")
    if vol and float(vol.group(1)) < -30:
        problemas.append(f"som baixo demais (média {vol.group(1)} dB)")
    if IA_STATUS.get("termos") == "sem IA":
        problemas.append("a IA não respondeu (Gemini fora/limite): as buscas saíram só das palavras da fala e ficam fracas; "
                         "o painel refaz quando você mandar de novo")
    rep_ = [c["n"] for c in cenas if c.get("repetida")]
    if len(rep_) > max(2, len(cenas) // 5):
        problemas.append(f"{len(rep_)} cena(s) repetem a imagem da anterior (não achei outra): {', '.join(map(str, rep_))}")
    elif rep_:
        notas.append(f"cena(s) que repetem a imagem da anterior: {', '.join(map(str, rep_))}")
    # a MESMA foto com outro nome de arquivo (12/dez: a foto do elenco em 9 cenas passou como "nada fora do lugar")
    try:
        sys.path.insert(0, str(TOOLS))
        import cv2
        from busca_imagem import dhash, _parecida
        grupos = []
        for c in cenas:
            if not c.get("arquivo") or c.get("repetida") or Path(c["arquivo"]).suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
                continue
            img = cv2.imread(c["arquivo"])
            if img is None:
                continue
            dh = dhash(img)
            for g in grupos:
                if _parecida(dh, {g[0]}):
                    g[1].append(c["n"])
                    break
            else:
                grupos.append((dh, [c["n"]]))
        for _, ns in grupos:
            if len(ns) > 2:
                problemas.append(f"a mesma foto aparece em {len(ns)} cenas: {', '.join(map(str, ns))}")
            elif len(ns) == 2:
                notas.append(f"a mesma foto nas cenas {ns[0]} e {ns[1]}")
    except Exception as e:  # noqa: BLE001
        notas.append(f"não conferi foto repetida ({str(e)[:60]})")
    times = [t.strip() for t in re.split(r"\s+(?:x|vs\.?|v|versus|contra)\s+", (cenas[0].get("jogo") or "") if cenas else "",
                                         flags=re.I) if t.strip()][:2]
    if len(times) == 2:
        n_lance = sum(1 for c in cenas if c.get("fonte") == "YouTube")
        if n_lance < max(3, len(cenas) // 4):
            problemas.append(f"só {n_lance} lance(s) de {times[0]} x {times[1]} em {len(cenas)} cenas (veja YOUTUBE embaixo)")
        fora = [c["n"] for c in cenas if c.get("fonte") == "YouTube" and not all(cita(t, norm(c.get("credito", ""))) for t in times)]
        if fora:
            problemas.append(f"clipe que não é de {times[0]} x {times[1]} na(s) cena(s) {', '.join(map(str, fora))}")
    if fala_dur < 60:
        notas.append(f"ficou com {fala_dur:.0f} s depois de tirar os silêncios (a meta é 1 min): grave uns 5 s a mais")
    sem = [c["n"] for c in cenas if not c.get("arquivo")]
    if sem:
        problemas.append(f"cena(s) sem imagem: {', '.join(map(str, sem))} — ponha NN.jpg na pasta imagens e rode --refazer")
    # folha: um quadro do meio de cada cena
    th_w, th_h = 216, 384
    cols = 6
    linhas = (len(cenas) + cols - 1) // cols
    folha = Image.new("RGB", (cols * th_w, linhas * (th_h + 54)), (16, 16, 16))
    d = ImageDraw.Draw(folha)
    ft = fonte(16)
    for i, c in enumerate(cenas):
        t = (c["ini"] + c["fim"]) / 2
        q = Path(tmp) / f"q_{i:03d}.jpg"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.2f}", "-i", str(final), "-frames:v", "1", "-vf",
                        f"scale={th_w}:{th_h}", str(q)], timeout=60)
        x, y = (i % cols) * th_w, (i // cols) * (th_h + 54)
        try:
            folha.paste(Image.open(q), (x, y))
        except OSError:
            pass
        cor = (230, 60, 60) if not c.get("arquivo") else (240, 240, 240)
        d.text((x + 6, y + th_h + 4), f"{c['n']:02d} · {c.get('fonte') or 'SEM IMAGEM'}", font=ft, fill=cor)
        d.text((x + 6, y + th_h + 26), (c.get("termo") or "")[:26], font=ft, fill=(170, 170, 170))
    folha.save(Path(destino) / "conferir.jpg", quality=88)
    return problemas, notas


def creditos(cenas, saida):
    ls = [c for c in cenas if c.get("credito")]
    txt = ["DE ONDE VEIO CADA IMAGEM/CLIPE (as de licença CC BY pedem o crédito na legenda)", ""]
    vistos = set()
    for c in ls:
        if c["credito"] in vistos:
            continue
        vistos.add(c["credito"])
        txt.append(f"- {c['credito']}")
    if len(txt) == 2:
        txt.append("(nenhuma imagem da internet: só as suas)")
    Path(saida).write_text("\n".join(txt) + "\n", encoding="utf-8")


# ------------------------------------------------------------------ principal
def le_roteiro(f):
    if not f:
        return "", ""
    try:
        txt = Path(f).read_text(encoding="utf-8-sig", errors="replace")
    except OSError:
        return "", ""
    m = re.search(r"^\s*(?:T[ÍI]TULO|GANCHO)\s*:\s*(.+)$", txt, re.M | re.I)
    return txt, (m.group(1).strip().strip('"“”') if m else "")


def faz(gravacao, titulo="", roteiro=None, imagens=None, saida=None, refazer=False, sem_internet=False, sem_ia=False,
        palavras=None, lado="centro", so_livre=False, modo="quadro"):
    t_ini = time.time()
    gravacao = Path(gravacao)
    if not gravacao.is_file():
        raise RuntimeError(f"não achei a gravação: {gravacao}")
    destino = Path(saida) if saida else destino_padrao(gravacao)
    job = raiz_local() / "telaverde" / "trabalho" / destino.name
    tmp = job / "tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    destino.mkdir(parents=True, exist_ok=True)
    if roteiro is None:   # roteiro com o MESMO NOME da gravação, na mesma pasta
        irmao = gravacao.with_suffix(".txt")
        roteiro = irmao if irmao.exists() else None
    rot_txt, rot_titulo = le_roteiro(roteiro)
    titulo = titulo or rot_titulo
    if imagens is None:
        imagens = next((p for p in (gravacao.parent / "imagens", destino / "imagens") if p.is_dir()), destino / "imagens")
    Path(imagens).mkdir(parents=True, exist_ok=True)
    log(f"TELA VERDE: {gravacao.name} → {destino}")
    log(f"   suas imagens: {imagens}")

    info = sonda(gravacao)
    if not info["audio"]:
        raise RuntimeError("a gravação não tem som: não dá para achar a fala")
    sys.path.insert(0, str(TOOLS))
    try:
        import cor
        video = Path(cor.sdr_se_preciso(gravacao, tmp))
    except Exception as e:  # noqa: BLE001
        log(f"   cor: não converti o HDR ({str(e)[:100]}); sigo com a original")
        video = gravacao
    info = sonda(video)

    plano_f = destino / "cenas.json"
    plano = le_json(plano_f) if refazer else None
    if plano and plano.get("gravacao") == str(gravacao) and plano.get("cenas"):
        tr, cenas = plano["trechos"], plano["cenas"]
        titulo = titulo or plano.get("titulo", "")
        log(f"   --refazer: {len(cenas)} cenas do cenas.json (sem transcrever de novo)")
    else:
        log("1/5 achando as palavras da fala…")
        pal = le_json(palavras, []) if palavras else transcreve(video, job / "palavras.json")
        if not pal:
            raise RuntimeError("não achei fala nenhuma na gravação")
        fs = frases(pal)
        ficam, sairam = tira_retomadas(fs)
        if sairam:
            log(f"   {len(sairam)} frase(s) recomeçada(s) saem: " + " | ".join(f"“{f['texto'][:40]}”" for f in sairam[:5]))
        tr = trechos(ficam, dur=info["dur"])
        total = sum(b - a for a, b in tr)
        log(f"   {info['dur']:.1f} s gravados → {total:.1f} s de fala ({info['dur'] - total:.1f} s de silêncio/retomada fora)")
        cenas = monta_cenas(ficam, tr)
        log(f"2/5 o que mostrar em cada uma das {len(cenas)} cenas…")
        titulo = decide_termos(cenas, titulo, rot_txt, sem_ia=sem_ia)
    log(f"   título: “{titulo}”" if titulo else "   sem título (só se você escrever um)")
    log("3/5 procurando as imagens (sua pasta → YouTube/fotos da internet → bancos livres)…")
    acha_midias(cenas, imagens, sem_internet=sem_internet, so_livre=so_livre)
    grava_json(plano_f, {"gravacao": str(gravacao), "titulo": titulo, "trechos": tr, "cenas": cenas,
                         "ajuda": "mude o 'termo' e apague o 'arquivo' de uma cena (ou ponha NN.jpg na pasta imagens) e rode com --refazer"})

    log("4/5 montando (fala cortada, você inteiro com o seu fundo, a imagem de cada cena num quadro em cima)…"
        if modo != "recorte" else "4/5 montando (fala cortada, fundos, você recortado, título)…")
    fala = corta_fala(video, tr, tmp / "fala.mp4", tmp)
    fala_dur = sonda(fala)["dur"]
    cenas[-1]["fim"] = round(fala_dur, 3)
    if modo == "recorte":   # o 1º jeito (você recortado embaixo, imagem atrás) — ele não quis; fica só por opção
        fundos = [fundo_da_cena(c, tmp, i) for i, c in enumerate(cenas)]
        fundo = junta_fundos(fundos, tmp / "fundo.mp4", tmp)
        seg, multi, mp = segmentador()
        cx = caixa_da_pessoa(fala, seg, multi, mp, sonda(fala))
        try:
            seg.close()
        except Exception:  # noqa: BLE001
            pass
        titulo_png(titulo, tmp / "titulo.png", base_y=min(AREA - 26, H - cx["oh"] - 10) if cx["oh"] < ALT_PESSOA else AREA - 26)
        med = compoe(fala, fundo, tmp / "titulo.png", tmp / "montado.mp4", cx, lado=lado)
    else:
        _, med = monta_quadro(fala, cenas, tmp, titulo)
        med["tampa"], med["tampa_erro"] = confere_quadro(fala, med)
    nome = re.sub(r"[^\w\- ]+", "", destino.name).strip() or "telaverde"
    final = destino / f"{nome}.mp4"
    log("5/5 som e conferência…")
    musica = finaliza(tmp / "montado.mp4", fala, final, fala_dur)
    creditos(cenas, destino / "creditos.txt")
    problemas, notas = confere(final, cenas, med, fala_dur, destino, tmp)
    rel = [f"TELA VERDE — {gravacao.name}", f"título: {titulo}", f"duração: {fala_dur:.1f} s (gravado {info['dur']:.1f} s)",
           f"cenas: {len(cenas)} · trilha: {musica.name if musica else 'nenhuma (ponha mp3 em ' + str(raiz_local() / 'telaverde' / 'trilhas') + ')'}",
           f"feito em {time.time() - t_ini:.0f} s", f"jeito: {JEITO if modo != 'recorte' else 'recorte'}",
           f"buscas: {IA_STATUS.get('termos') or 'do cenas.json'} · jogo: {(cenas[0].get('jogo') if cenas else '') or '-'} · "
           f"assunto: {(cenas[0].get('assunto') if cenas else '') or '-'}", ""]
    rel += ["PROBLEMAS (confira antes de postar):"] + [f"- {p}" for p in problemas] if problemas else ["CONFERIDO: nada fora do lugar."]
    rel += ["", "OBS:"] + [f"- {n}" for n in notas] if notas else []
    if YT_DIAG:
        rel += ["", "YOUTUBE (o que cada busca de lance achou e por que ficou de fora):"] + YT_DIAG[:60]
    rel += ["", "CENAS:"] + [f"{c['n']:02d} [{c['ini']:.1f}–{c['fim']:.1f}] {c.get('fonte') or 'SEM IMAGEM'} ← {c.get('termo', '')} | “{c['texto'][:70]}”"
                             for c in cenas]
    (destino / "conferencia.txt").write_text("\n".join(rel) + "\n", encoding="utf-8")
    if not os.environ.get("DETTO_MANTER_TMP"):
        shutil.rmtree(tmp, ignore_errors=True)
    log("\n".join(rel[:8 + len(problemas) + 1]))
    log(f"PRONTO: {final}")
    return {"ok": True, "video": str(final), "problemas": problemas, "pasta": str(destino)}


def main():
    p = argparse.ArgumentParser(description="vídeo no estilo tela verde (Eduardo Bellini) a partir da sua gravação falando")
    p.add_argument("gravacao")
    p.add_argument("--titulo", default="")
    p.add_argument("--roteiro", default=None, help="o roteiro que você leu (.txt); linha 'TÍTULO: ...' vira o título")
    p.add_argument("--imagens", default=None, help="pasta com as suas imagens (padrão: 'imagens' ao lado da gravação)")
    p.add_argument("--saida", default=None)
    p.add_argument("--refazer", action="store_true", help="usa o cenas.json (troca de imagem/termo sem transcrever de novo)")
    p.add_argument("--sem-internet", action="store_true", help="só as suas imagens (o resto vira cartão)")
    p.add_argument("--sem-ia", action="store_true", help="o que buscar sai dos nomes da fala, sem IA")
    p.add_argument("--palavras", default=None, help="words.json já pronto (teste)")
    p.add_argument("--lado", default="centro", choices=["centro", "direita", "esquerda"])
    p.add_argument("--so-livre", action="store_true", help="só imagens de licença livre (nada do YouTube/Google)")
    p.add_argument("--recorte", action="store_true", help="o 1º jeito: você recortado embaixo e a imagem atrás")
    a = p.parse_args()
    try:
        faz(a.gravacao, a.titulo, a.roteiro, a.imagens, a.saida, a.refazer, a.sem_internet, a.sem_ia, a.palavras, a.lado,
            so_livre=a.so_livre, modo="recorte" if a.recorte else "quadro")
    except RuntimeError as e:
        log(f"ERRO: {e}")
        return 1
    return 0


if __name__ == "__main__":
    code = main()
    sys.stdout.flush()
    os._exit(code)  # o mediapipe às vezes trava ao fechar
