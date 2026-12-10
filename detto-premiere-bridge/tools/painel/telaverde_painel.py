#!/usr/bin/env python3
"""Aba REAGIR — card TELA VERDE (09/dez, estilo Eduardo Bellini): ele grava SÓ FALANDO o roteiro, escolhe a gravação
aqui e o tools/telaverde/telaverde.py corta os silêncios, acha a imagem do que ele fala, põe a imagem num quadro em cima dele (ele inteiro, com o fundo dele).
Sai em `Meu Drive\\DETTO\\TelaVerde\\<nome da gravação>` com a folha de conferência e os créditos.

Mesmo molde do react_painel.py: um processo por vez, o registro ao vivo na tela e os prontos para assistir/baixar.

SOZINHO (09/dez, pedido dele: "eu coloquei na pasta dentro tela verde... já faça os primeiros que já estão na pasta"):
o `laco` olha a pasta `TelaVerde` do Drive (os arquivos soltos nela e em `entrada`) a cada minuto; gravação nova,
que já terminou de sincronizar (tamanho parado e mais de 1 min sem mudar) e ainda sem vídeo pronto, é montada.
Uma de cada vez; a que falhar não é tentada de novo sozinha (fica em `<DETTO>\telaverde\fila.json`; o botão Montar
tenta de novo).
"""
import json
import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
TOOLS = AQUI.parent
PONTE = TOOLS.parent

VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}
PROC = {"p": None, "o_que": "", "log": []}


def nome_da(grav):
    """o mesmo nome de pasta que o telaverde.py dá"""
    return re.sub(r"[^\w\- ]+", "", Path(str(grav)).stem).strip() or "telaverde"


def destino():
    """`Meu Drive\\DETTO\\TelaVerde` (uma subpasta por gravação) — a mesma conta do telaverde.destino_padrao"""
    try:
        import edicao
        raiz = edicao.drive_raiz()
    except Exception:  # noqa: BLE001
        raiz = None
    if raiz:
        return Path(raiz) / "DETTO" / "TelaVerde"
    for v in ("DETTO_MIDIA", "DETTO_RAIZ"):
        if os.environ.get(v):
            return Path(os.environ[v]) / "telaverde" / "prontos"
    for d in ("E:/DETTO", "D:/DETTO", "C:/DETTO"):
        if Path(d).exists():
            return Path(d) / "telaverde" / "prontos"
    return Path.home() / "DETTO" / "telaverde" / "prontos"


def pastas_drive():
    """as pastas do Drive onde ele joga a gravação: `TelaVerde` (solto nela — foi onde ele pôs as primeiras),
    `TelaVerde\\entrada` e qualquer pasta irmã chamada "Tela verde" / "tela_verde" que ele crie na mão"""
    base = destino()
    achadas = [base, base / "entrada"]
    try:
        (base / "entrada").mkdir(parents=True, exist_ok=True)
    except OSError:
        pass
    try:
        for d in base.parent.iterdir():
            if d.is_dir() and re.sub(r"[^a-z]", "", d.name.lower()) == "telaverde" and d not in achadas:
                achadas += [d, d / "entrada"]
    except OSError:
        pass
    return [p for p in achadas if p.is_dir()]


def pastas_gravacao():
    """onde procurar as gravações: as pastas do Drive (gravou no celular, joga lá), o OBS e Vídeos"""
    achadas = pastas_drive()
    try:
        import react_painel
        achadas += [p for p in react_painel.pastas_obs() if p not in achadas]
    except Exception:  # noqa: BLE001
        for p in (Path.home() / "Videos", Path.home() / "Vídeos"):
            if p not in achadas:
                achadas.append(p)
    return [p for p in achadas if p.is_dir()]


def gravacoes(n=10):
    vs = []
    for d in pastas_gravacao():
        try:
            for f in d.iterdir():
                if f.is_file() and f.suffix.lower() in VIDEO_EXT and f.stat().st_size > 500_000:
                    vs.append(f)
        except OSError:
            continue
    vs.sort(key=lambda f: f.stat().st_mtime, reverse=True)
    return [{"arq": str(f), "nome": f.name, "mb": round(f.stat().st_size / 1e6),
             "quando": time.strftime("%d/%m %H:%M", time.localtime(f.stat().st_mtime))} for f in vs[:n]]


def rodando():
    return PROC["p"] is not None and PROC["p"].poll() is None


def pronto_de(grav):
    nome = nome_da(grav)
    return destino() / nome / f"{nome}.mp4"


FILA = {"arq": None, "tamanhos": {}}


def _fila_arq():
    """fora do Drive (é estado do PC): <DETTO>\\telaverde\\fila.json"""
    raiz = next((Path(os.environ[v]) for v in ("DETTO_MIDIA", "DETTO_RAIZ") if os.environ.get(v)), None)
    if raiz is None:
        raiz = next((Path(d) for d in ("E:/DETTO", "D:/DETTO", "C:/DETTO") if Path(d).exists()), Path.home() / "DETTO")
    p = raiz / "telaverde"
    p.mkdir(parents=True, exist_ok=True)
    return p / "fila.json"


def _fila():
    try:
        return json.loads(_fila_arq().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


# muda quando o JEITO de montar muda: o que foi feito no jeito antigo é refeito sozinho (09/dez: ele não quis o
# recorte; agora é ele inteiro com o fundo dele e a imagem num quadro em cima)
JEITO = "quadro-4"


def _marca(grav, estado_):
    f = _fila()
    f[str(grav)] = {"estado": estado_, "quando": time.strftime("%d/%m %H:%M"), "jeito": JEITO}
    try:
        _fila_arq().write_text(json.dumps(f, ensure_ascii=False, indent=1), encoding="utf-8")
    except OSError:
        pass


def _jeito_do_pronto(grav):
    try:
        txt = (pronto_de(grav).parent / "conferencia.txt").read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""
    m = re.search(r"^jeito: (\S+)", txt, re.M)
    jeito = m.group(1) if m else ""
    # 10/dez: o quadro-3 que saiu conferido e com a IA entendendo o assunto (Cartola) fica; só refaz o que
    # saiu com o assunto virando frase (Palmeiras: a IA respondeu fora do formato e pegou lance de outro jogo)
    if jeito == "quadro-3" and "CONFERIDO" in txt:
        a = re.search(r"assunto: (.*)$", txt, re.M)
        if a and a.group(1).strip() not in ("", "-") and len(a.group(1).split()) <= 4:
            return JEITO
    return jeito


def proxima_nova():
    """a gravação do Drive mais antiga que ainda não virou vídeo, não falhou e já terminou de sincronizar"""
    fila = _fila()
    agora = time.time()
    cands = []
    for d in pastas_drive():
        try:
            fs = [f for f in d.iterdir() if f.is_file() and f.suffix.lower() in VIDEO_EXT]
        except OSError:
            continue
        for f in fs:
            try:
                st = f.stat()
            except OSError:
                continue
            ja = fila.get(str(f)) or {}
            if st.st_size < 500_000 or ja.get("jeito") == JEITO:
                continue
            if pronto_de(f).exists() and _jeito_do_pronto(f) == JEITO:
                continue
            antes = FILA["tamanhos"].get(str(f))
            FILA["tamanhos"][str(f)] = st.st_size
            if antes != st.st_size or agora - st.st_mtime < 60:   # ainda descendo do celular/Drive
                continue
            cands.append((st.st_mtime, f))
    cands.sort()
    return cands[0][1] if cands else None


def laco(log=print, intervalo=60):
    """monta SOZINHO as gravações novas que caem na pasta TelaVerde do Drive, uma de cada vez"""
    time.sleep(20)
    while True:
        try:
            if FILA["arq"] and not rodando():
                ok = PROC["p"] is not None and PROC["p"].returncode == 0 and pronto_de(FILA["arq"]).exists()
                _marca(FILA["arq"], "feito" if ok else "falhou")
                log(f"tela verde: {Path(FILA['arq']).name} {'pronto' if ok else 'FALHOU (veja o registro no cartão)'}")
                FILA["arq"] = None
            if not rodando():
                f = proxima_nova()
                if f:
                    r = _roda([str(f)], f"tela verde (sozinho): {f.name}")
                    if r.get("ok"):
                        FILA["arq"] = str(f)
                        _marca(f, "montando")    # se o painel reiniciar no meio, não começa de novo em dobro
                        log(f"tela verde: montando sozinho {f.name}")
        except Exception as e:  # noqa: BLE001
            log(f"tela verde: laço: {e}")
        time.sleep(intervalo)


def prontos():
    base = destino()
    out = []
    try:
        dirs = sorted((d for d in base.iterdir() if d.is_dir() and d.name != "entrada"),
                      key=lambda d: d.stat().st_mtime, reverse=True)[:6]
    except OSError:
        return out
    for d in dirs:
        for f in sorted(d.iterdir()):
            if f.suffix.lower() == ".mp4":
                out.append({"pasta": d.name, "nome": f.name, "conferir": (d / "conferir.jpg").exists(),
                            "problemas": _problemas(d)})
    return out[:12]


def _problemas(d):
    """a 1ª linha de problema da conferencia.txt (vazio = conferido)"""
    try:
        txt = (d / "conferencia.txt").read_text(encoding="utf-8")
    except OSError:
        return ""
    m = re.search(r"PROBLEMAS[^\n]*\n- ([^\n]+)", txt)
    return m.group(1)[:140] if m else ""


def estado():
    try:
        gs = gravacoes()
    except Exception:  # noqa: BLE001
        gs = []
    try:
        fila = _fila()
        espera = [g["nome"] for g in gs if any(Path(g["arq"]).parent == d for d in pastas_drive())
                  and g["arq"] not in fila and not pronto_de(g["arq"]).exists()]
    except Exception:  # noqa: BLE001
        espera = []
    return {"rodando": rodando(), "o_que": PROC["o_que"], "log": PROC["log"][-16:], "gravacoes": gs,
            "destino": str(destino()), "prontos": prontos(), "na_fila": espera}


def arquivo(pasta, nome):
    f = destino() / Path(str(pasta)).name / Path(str(nome)).name
    return f if f.exists() and f.suffix.lower() in VIDEO_EXT | {".jpg", ".txt"} else None


def _roda(args, o_que):
    if rodando():
        return {"ok": False, "erro": "já estou montando um vídeo — espere terminar"}
    exe = Path(sys.executable)
    if exe.name.lower() == "pythonw.exe":
        exe = exe.with_name("python.exe")
    PROC["o_que"] = o_que
    PROC["log"] = []
    cmd = [str(exe), "-u", str(TOOLS / "telaverde" / "telaverde.py"), *[str(a) for a in args]]
    pr = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                          errors="replace", cwd=str(PONTE), env={**os.environ, "PYTHONIOENCODING": "utf-8"},
                          **({"creationflags": 0x08000000} if os.name == "nt" else {}))
    PROC["p"] = pr

    def lendo():
        for linha in pr.stdout:
            l = linha.rstrip()
            # o MediaPipe/TFLite fala muito: só o que é nosso vai para a tela
            if re.match(r"^(INFO|WARNING|[IWE]\d{4} |=== Source|third_party|E0000)", l) or "net_impl_backend" in l:
                continue
            PROC["log"].append(l)
            del PROC["log"][:-300]
        pr.wait()

    threading.Thread(target=lendo, daemon=True).start()
    return {"ok": True}


def acao(nome, d):
    if nome == "telaverde_fazer":
        grav = str(d.get("gravacao") or "").strip().strip('"')
        if not grav:
            gs = gravacoes(1)
            grav = gs[0]["arq"] if gs else ""
        if not grav or not Path(grav).is_file():
            return {"ok": False, "erro": "não achei a gravação — escolha na lista ou cole o caminho do arquivo"}
        args = [grav]
        tit = re.sub(r"\s+", " ", str(d.get("titulo") or "")).strip()
        if tit:
            args += ["--titulo", tit[:120]]
        rot = str(d.get("roteiro") or "").strip()
        if rot:   # o roteiro colado vai num .txt ao lado do trabalho (dá a grafia certa dos nomes para a busca)
            pasta = destino() / nome_da(grav)
            pasta.mkdir(parents=True, exist_ok=True)
            f = pasta / "roteiro.txt"
            f.write_text(rot[:20000], encoding="utf-8")
            args += ["--roteiro", str(f)]
        if d.get("refazer"):
            args += ["--refazer"]
        if d.get("so_livre"):
            args += ["--so-livre"]
        r = _roda(args, f"tela verde: {Path(grav).name}")
        if r.get("ok"):
            FILA["arq"] = None
            _marca(grav, "pelo botão")
        if r.get("ok"):
            r["msg"] = f"montando — vai para {destino()}\\{nome_da(grav)}"
        return r
    if nome == "telaverde_parar":
        if rodando():
            if os.name == "nt":     # leva junto o ffmpeg que estiver rodando
                subprocess.run(["taskkill", "/PID", str(PROC["p"].pid), "/T", "/F"], capture_output=True,
                               creationflags=0x08000000)
            else:
                PROC["p"].terminate()
        return {"ok": True}
    return {"ok": False, "erro": f"ação desconhecida: {nome}"}
