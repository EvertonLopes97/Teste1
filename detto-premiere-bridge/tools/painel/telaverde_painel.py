#!/usr/bin/env python3
"""Aba REAGIR — card TELA VERDE (09/dez, estilo Eduardo Bellini): ele grava SÓ FALANDO o roteiro, escolhe a gravação
aqui e o tools/telaverde/telaverde.py corta os silêncios, acha a imagem do que ele fala, recorta ele e põe o título.
Sai em `Meu Drive\\DETTO\\TelaVerde\\<nome da gravação>` com a folha de conferência e os créditos.

Mesmo molde do react_painel.py: um processo por vez, o registro ao vivo na tela e os prontos para assistir/baixar.
"""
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


def pastas_gravacao():
    """onde procurar as gravações: `TelaVerde\\entrada` no Drive (gravou no celular, joga lá), o OBS e Vídeos"""
    achadas = [destino() / "entrada"]
    try:
        achadas[0].mkdir(parents=True, exist_ok=True)
    except OSError:
        pass
    try:
        import react_painel
        achadas += [p for p in react_painel.pastas_obs() if p not in achadas]
    except Exception:  # noqa: BLE001
        for p in (Path.home() / "Videos", Path.home() / "Vídeos"):
            if p not in achadas:
                achadas.append(p)
    return [p for p in achadas if p.is_dir()]


def gravacoes(n=8):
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
    return {"rodando": rodando(), "o_que": PROC["o_que"], "log": PROC["log"][-16:], "gravacoes": gs,
            "destino": str(destino()), "prontos": prontos()}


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
        r = _roda(args, f"tela verde: {Path(grav).name}")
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
