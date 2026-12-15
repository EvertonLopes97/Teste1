#!/usr/bin/env python3
"""Aba REAGIR — REACT EM LOTE (01/dez): ele grava UMA vez no OBS assistindo os vídeos em sequência, cola os links na
mesma ordem e o tools/react/react_lote.py acha cada vídeo na gravação pelo som, edita (vídeo em cima, ele embaixo, zoom
quando fala, comentário final em tela cheia) e põe em `Meu Drive\\DETTO\\Reacts\\<nome da gravação>`.

Mesmo molde do narrado_painel.py: um processo por vez, o registro ao vivo na tela e os prontos para assistir/baixar.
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

VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm"}
PROC = {"p": None, "o_que": "", "log": []}


def destino():
    """`Meu Drive\\DETTO\\Reacts` (uma subpasta por gravação) — a mesma conta do react_lote.destino_padrao, sem importar
    o react_lote aqui (ele mexe no sys.path)"""
    try:
        import edicao
        raiz = edicao.drive_raiz()
    except Exception:  # noqa: BLE001
        raiz = None
    if raiz:
        return Path(raiz) / "DETTO" / "Reacts"
    for v in ("DETTO_MIDIA", "DETTO_RAIZ"):
        if os.environ.get(v):
            return Path(os.environ[v]) / "reacts"
    for d in ("E:/DETTO", "D:/DETTO", "C:/DETTO"):
        if Path(d).exists():
            return Path(d) / "reacts"
    return Path.home() / "DETTO" / "reacts"


def pastas_obs():
    """onde o OBS grava: lê os perfis (%APPDATA%\\obs-studio\\basic\\profiles\\*\\basic.ini) + a pasta Vídeos"""
    achadas = []
    ad = os.environ.get("APPDATA")
    if ad:
        for ini in Path(ad, "obs-studio", "basic", "profiles").glob("*/basic.ini"):
            try:
                txt = ini.read_text(encoding="utf-8-sig", errors="replace")
            except OSError:
                continue
            for m in re.finditer(r"^(?:FilePath|RecFilePath|FFFilePath)=(.+)$", txt, re.M):
                p = Path(m.group(1).strip())
                if p.is_dir() and p not in achadas:
                    achadas.append(p)
    for p in (Path.home() / "Videos", Path.home() / "Vídeos"):
        if p.is_dir() and p not in achadas:
            achadas.append(p)
    return achadas


def gravacoes(n=8):
    """as gravações mais novas das pastas do OBS (a 1ª é a padrão do botão)"""
    vs = []
    for d in pastas_obs():
        try:
            for f in d.iterdir():
                if f.is_file() and f.suffix.lower() in VIDEO_EXT and f.stat().st_size > 1_000_000:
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
        dirs = sorted((d for d in base.iterdir() if d.is_dir()), key=lambda d: d.stat().st_mtime, reverse=True)[:4]
    except OSError:
        return out
    for d in dirs:
        for f in sorted(d.iterdir()):
            if f.suffix.lower() == ".mp4":
                out.append({"pasta": d.name, "nome": f.name})
    return out[:24]


def estado():
    try:
        gs = gravacoes()
    except Exception:  # noqa: BLE001
        gs = []
    return {"rodando": rodando(), "o_que": PROC["o_que"], "log": PROC["log"][-16:], "gravacoes": gs,
            "destino": str(destino()), "prontos": prontos()}


def arquivo(pasta, nome):
    f = destino() / Path(str(pasta)).name / Path(str(nome)).name
    return f if f.exists() and f.suffix.lower() in VIDEO_EXT else None


def _roda(args, o_que):
    if rodando():
        return {"ok": False, "erro": "já estou editando um lote — espere terminar"}
    exe = Path(sys.executable)
    if exe.name.lower() == "pythonw.exe":
        exe = exe.with_name("python.exe")
    PROC["o_que"] = o_que
    PROC["log"] = []
    cmd = [str(exe), "-u", str(TOOLS / "react" / "react_lote.py"), *[str(a) for a in args]]
    pr = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                          errors="replace", cwd=str(PONTE), env={**os.environ, "PYTHONIOENCODING": "utf-8"},
                          **({"creationflags": 0x08000000} if os.name == "nt" else {}))
    PROC["p"] = pr

    def lendo():
        for linha in pr.stdout:
            if "WARN:" in linha and "net_impl_backend" in linha:     # aviso inofensivo do OpenCV
                continue
            PROC["log"].append(linha.rstrip())
            del PROC["log"][:-300]
        pr.wait()

    threading.Thread(target=lendo, daemon=True).start()
    return {"ok": True}


def links_do_texto(txt):
    """um link por linha (ou separados por espaço), na ordem; linha com # é ignorada"""
    out = []
    for l in str(txt or "").splitlines():
        if l.strip().startswith("#"):
            continue
        out += re.findall(r"https?://\S+", l)
    return out


def acao(nome, d):
    if nome == "react_fazer":
        links = links_do_texto(d.get("links"))
        if not links:
            return {"ok": False, "erro": "cole os links dos vídeos, um por linha, na ordem em que você reagiu"}
        grav = str(d.get("gravacao") or "").strip().strip('"')
        if not grav:
            gs = gravacoes(1)
            grav = gs[0]["arq"] if gs else ""
        if not grav or not Path(grav).is_file():
            return {"ok": False, "erro": "não achei a gravação — escolha na lista ou cole o caminho do arquivo"}
        args = ["--gravacao", grav]
        for l in links:
            args += ["--link", l]
        if d.get("refazer"):
            args += ["--refazer"]
        r = _roda(args, f"{len(links)} react(s) da gravação {Path(grav).name}")
        if r.get("ok"):
            r["msg"] = f"editando {len(links)} react(s) — vão para {destino()}\\{Path(grav).stem}"
        return r
    if nome == "react_parar":
        if rodando():
            if os.name == "nt":     # leva junto o ffmpeg que estiver rodando
                subprocess.run(["taskkill", "/PID", str(PROC["p"].pid), "/T", "/F"], capture_output=True,
                               creationflags=0x08000000)
            else:
                PROC["p"].terminate()
        return {"ok": True}
    return {"ok": False, "erro": f"ação desconhecida: {nome}"}
