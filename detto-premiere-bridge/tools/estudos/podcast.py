# -*- coding: utf-8 -*-
"""ESTUDOS EM ÁUDIO (29/nov, pedido dele: "podendo colocar 2 vozes na conversa do podcast... a minha voz, Detto
responde, conversa, e a outra voz responde"): roteiro de estudo (Delegado PCMG) → podcast de ~40 min em DUAS vozes →
MP3 na pasta `Apostilas em áudio` do Drive (o Google Drive para computador sobe sozinho para o celular dele).

    python tools\\estudos\\podcast.py              (faz o próximo roteiro da fila e sai)
    python tools\\estudos\\podcast.py --listar     (só mostra a fila)
    python tools\\estudos\\podcast.py --arquivo "G:\\Meu Drive\\DETTO\\Estudos\\roteiros\\x.txt"

ROTEIROS: `<Meu Drive>\\DETTO\\Estudos\\roteiros\\*.txt` (por ordem do nome; o Claude escreve um por dia, o nome começa
pela data: "2026-12-07 Seg - Penal - Tipicidade.txt"). Depois vem `roteiros\\extras\\` (aulas gerais, para quando
sobrar tempo); o MP3 delas vai para `Apostilas em áudio\\Extras`.
Formato (uma fala por linha; linha sem rótulo continua a fala anterior; # é comentário):
    TITULO: Seg 07-12 - Penal - Tipicidade, dolo e culpa
    DETTO: E aí, professor, bora de tipicidade hoje?
    PROFESSOR: Bora. Tipicidade é...
VOZES (05/dez, ele: "a voz vai ser gerada com o Voice Studio, com o perfil dentro"): DETTO = SEMPRE o perfil da voz
dele no VoiceStudio (detto/everton; `DETTO_VS_VOZ` troca) — NUNCA cai na voz neural sozinho. VoiceStudio fechado:
espera (sai com código 3; o painel tenta de novo em 10 min); roteiro esperando há mais de 6 h sai com código 4 e o
painel AVISA no celular para abrir o VoiceStudio. Voz neural para o Detto só com `--neural`, rodado à mão.
PROFESSOR = perfil do VoiceStudio em `DETTO_VS_PROFESSOR`; sem ele, um perfil chamado "professor"/"professora" se
existir no VoiceStudio; senão a voz neural da Microsoft (`DETTO_VOZ_PROFESSOR`, padrão pt-BR-FranciscaNeural).
Cada fala fica guardada em `<DETTO>\\estudos\\trabalho\\<roteiro>\\` (refazer não regrava o que já saiu).
Pronto: roteiro vai para `roteiros\\feitos\\`; 3 falhas: `roteiros\\falhou\\` com o motivo ao lado.
Prazo: 3 h por roteiro (`--prazo-min`). Saída: 0 = feito ou fila vazia, 3 = esperando o VoiceStudio,
4 = esperando o VoiceStudio há mais de 6 h (avisar), 1 = falhou.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent / "canal"))

ROTULOS = {"DETTO": "detto", "EVERTON": "detto", "PROFESSOR": "professor", "PROF": "professor",
           "PROFESSORA": "professor"}
PAUSA_TROCA = 0.45      # silêncio quando muda quem fala
PAUSA_MESMO = 0.25      # silêncio entre dois blocos da mesma pessoa
ESPERA_VS_H = 6         # VoiceStudio fechado há isso de fila: continua esperando, mas pede aviso no celular (código 4)
PROF_EDGE = os.environ.get("DETTO_VOZ_PROFESSOR", "pt-BR-FranciscaNeural")
DETTO_EDGE = os.environ.get("DETTO_VOZ_EDGE", "pt-BR-AntonioNeural")
INSTRUCAO_DETTO = ("Conversa de podcast de estudo em português do Brasil, sotaque mineiro leve e natural, tom animado e "
                   "claro, como quem conversa com um professor, sem exagero e sem pressa.")
PALAVRAS_MIN = 150      # fala ~150 palavras por minuto: áudio bem mais curto que isso = algo cortou


def raiz_detto():
    if os.environ.get("DETTO"):
        return Path(os.environ["DETTO"])
    if os.name == "nt" and Path("E:/").exists():
        return Path("E:/DETTO")
    return Path.home() / "DETTO"


def drive_raiz():
    """o Google Drive para computador (mesma busca do painel: DETTO_DRIVE ou G:\\Meu Drive, H:\\..., ~\\Google Drive)"""
    cands = [os.environ.get("DETTO_DRIVE", "")]
    for letra in "GHIJKFE":
        for nome in ("Meu Drive", "My Drive"):
            cands.append(f"{letra}:/{nome}")
    cands += [str(Path.home() / "Google Drive"), str(Path.home() / "Meu Drive")]
    for c in cands:
        if c and Path(c).is_dir():
            return Path(c)
    return None


def pastas(drive=None):
    d = Path(drive) if drive else drive_raiz()
    if not d:
        return None
    return {"roteiros": d / "DETTO" / "Estudos" / "roteiros", "extras": d / "DETTO" / "Estudos" / "roteiros" / "extras",
            "saida": d / "Apostilas em áudio", "saida_extras": d / "Apostilas em áudio" / "Extras"}


def fila(p):
    """(roteiro, pasta_de_saida) na ordem: os do dia primeiro (pelo nome = pela data), depois os extras"""
    out = []
    for chave, saida in (("roteiros", "saida"), ("extras", "saida_extras")):
        if p[chave].is_dir():
            out += [(f, p[saida]) for f in sorted(p[chave].glob("*.txt"))]
    return out


def le_roteiro(texto):
    """devolve (titulo, [(quem, fala)]). Linha sem rótulo continua a fala anterior; falas seguidas da mesma
    pessoa ficam separadas (a voz respira entre elas)."""
    titulo, falas = "", []
    for linha in texto.replace("\r", "").split("\n"):
        s = linha.strip()
        if not s or s.startswith("#"):
            continue
        m = re.match(r"^(T[IÍ]TULO|[A-Za-zÀ-ú]+)\s*:\s*(.*)$", s)
        rot = m.group(1).upper() if m else ""
        if m and rot in ("TITULO", "TÍTULO"):
            titulo = m.group(2).strip()
            continue
        if m and rot in ROTULOS:
            if m.group(2).strip():
                falas.append([ROTULOS[rot], m.group(2).strip()])
            else:
                falas.append([ROTULOS[rot], ""])
            continue
        if falas:
            falas[-1][1] = (falas[-1][1] + " " + s).strip()
        else:
            falas.append(["professor", s])
    return titulo, [(q, t) for q, t in falas if t]


def pedacos(texto, maximo=900):
    """fala longa em blocos de frases (o VoiceStudio repete/embola em texto muito longo)"""
    partes, atual = [], ""
    for fr in re.split(r"(?<=[.!?…])\s+", texto.strip()):
        if atual and len(atual) + len(fr) > maximo:
            partes.append(atual)
            atual = fr
        else:
            atual = (atual + " " + fr).strip()
    if atual:
        partes.append(atual)
    return partes


def nome_saida(titulo, roteiro):
    base = titulo or Path(roteiro).stem
    base = re.sub(r'[<>:"/\\|?*]+', "-", base).strip(" .-")
    return (base or "aula")[:120] + ".mp3"


def duracao(f):
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)],
                           capture_output=True, text=True, timeout=60)
        return float(r.stdout.strip() or 0)
    except (ValueError, OSError, subprocess.SubprocessError):
        return 0.0


def silencio(f, seg):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{seg:.2f}",
                    str(f)], check=True, timeout=60)


class Vozes:
    """decide UMA vez por roteiro quem fala com qual voz, e fala"""

    def __init__(self, log, permite_neural_detto):
        import voz as V
        self.V = V
        self.log = log
        self.vs = V.voicestudio_pronto(tempo=5)
        self.detto_vs = self.prof_vs = None
        if self.vs:
            self.detto_vs, nome = V.voicestudio_escolhe(pedida=os.environ.get("DETTO_VS_VOZ", "detto"), log=log)
            log(f"estudos: Detto = VoiceStudio, perfil {nome}")
            self.prof_vs = self.perfil_professor(V, log)
            if self.prof_vs and self.prof_vs == self.detto_vs:
                self.prof_vs = None       # nunca as duas vozes iguais na conversa
        elif not permite_neural_detto:
            raise EsperaVoiceStudio()
        else:
            log(f"estudos: AVISO — rodado com --neural: o Detto sai na voz neural ({DETTO_EDGE}), não na sua voz")
        log(f"estudos: Professor = {'VoiceStudio ' + self.prof_vs if self.prof_vs else 'voz neural ' + PROF_EDGE}")

    @staticmethod
    def perfil_professor(V, log):
        """o perfil do professor no VoiceStudio: DETTO_VS_PROFESSOR, senão um perfil chamado professor/professora"""
        vozes = V.voicestudio_vozes()
        pedida = os.environ.get("DETTO_VS_PROFESSOR", "").strip()
        for v in vozes:
            if pedida and (pedida == v["id"] or V.norm_txt(pedida) == V.norm_txt(v["nome"])):
                return v["id"]
        if pedida:
            log(f"estudos: o perfil do professor \"{pedida}\" não está no VoiceStudio — procurando \"professor\"")
        for v in vozes:
            if V.norm_txt(v["nome"]).startswith("professor"):
                return v["id"]
        return None

    def assinatura(self, quem):
        if quem == "detto":
            return f"vs:{self.detto_vs}" if self.detto_vs else f"edge:{DETTO_EDGE}"
        return f"vs:{self.prof_vs}" if self.prof_vs else f"edge:{PROF_EDGE}"

    def fala(self, quem, texto, saida):
        t = self.V.pronuncia(texto).strip()
        voz_vs = self.detto_vs if quem == "detto" else self.prof_vs
        if voz_vs:
            self.V.voicestudio_fala(t, str(saida), voz=voz_vs, instrucao=INSTRUCAO_DETTO if quem == "detto" else "")
            return
        for tent in range(3):     # a voz neural às vezes falha na rede: tenta 3x
            try:
                self.V.edge_fala(t, str(saida), voz=DETTO_EDGE if quem == "detto" else PROF_EDGE)
                return
            except Exception as e:  # noqa: BLE001
                if tent == 2:
                    raise RuntimeError(f"voz neural falhou 3x ({str(e)[:120]})") from None
                time.sleep(5)


class EsperaVoiceStudio(Exception):
    """VoiceStudio fechado; args[0] (se houver) = há quantas horas o roteiro espera na fila"""

    def horas(self):
        return float(self.args[0]) if self.args else 0.0


def faz(roteiro, saida_dir, trabalho, log=print, prazo_min=180, forcar_neural=False):
    """um roteiro → um MP3. Devolve o caminho do MP3."""
    ini = time.monotonic()
    texto = Path(roteiro).read_text(encoding="utf-8-sig")
    titulo, falas = le_roteiro(texto)
    if len(falas) < 2:
        raise RuntimeError("o roteiro não tem falas (use DETTO: e PROFESSOR: no começo das linhas)")
    palavras = sum(len(t.split()) for _, t in falas)
    idade_h = (time.time() - Path(roteiro).stat().st_mtime) / 3600
    try:
        vozes = Vozes(log, permite_neural_detto=forcar_neural)
    except EsperaVoiceStudio:
        raise EsperaVoiceStudio(idade_h) from None
    pasta = Path(trabalho) / re.sub(r"[^\w.-]+", "_", Path(roteiro).stem)[:80]
    pasta.mkdir(parents=True, exist_ok=True)
    pausa_troca, pausa_mesmo = pasta / "_pausa_troca.wav", pasta / "_pausa_mesmo.wav"
    silencio(pausa_troca, PAUSA_TROCA)
    silencio(pausa_mesmo, PAUSA_MESMO)
    lista, ant, n = [], None, 0
    total = sum(len(pedacos(t)) for _, t in falas)
    log(f"estudos: \"{titulo or Path(roteiro).stem}\" — {len(falas)} falas, {palavras} palavras (~{palavras // PALAVRAS_MIN} min)")
    for quem, fala in falas:
        for parte in pedacos(fala):
            if (time.monotonic() - ini) / 60 > prazo_min:
                raise RuntimeError(f"passou do prazo de {prazo_min} min (fiz {n} de {total} trechos; refazer continua daqui)")
            h = hashlib.sha1(f"{vozes.assinatura(quem)}|{parte}".encode("utf-8")).hexdigest()[:16]
            w = pasta / f"{h}.wav"
            if not w.exists() or w.stat().st_size < 2000:
                tmp = pasta / f"{h}.tmp.wav"
                vozes.fala(quem, parte, tmp)
                tmp.replace(w)
            if ant is not None:
                lista.append(pausa_mesmo if ant == quem else pausa_troca)
            lista.append(w)
            ant = quem
            n += 1
            if n % 25 == 0:
                log(f"estudos: {n}/{total} trechos prontos ({(time.monotonic() - ini) / 60:.0f} min)")
    lst = pasta / "_lista.txt"
    lst.write_text("".join(f"file '{p.as_posix()}'\n" for p in lista), encoding="utf-8")
    saida_dir = Path(saida_dir)
    saida_dir.mkdir(parents=True, exist_ok=True)
    final = saida_dir / nome_saida(titulo, roteiro)
    tmp_mp3 = pasta / "_final.mp3"     # monta FORA do Drive e só copia pronto (o Drive não sobe arquivo pela metade)
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
                        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "24000", "-ac", "1", "-b:a", "64k", str(tmp_mp3)],
                       capture_output=True, text=True, timeout=1800)
    if r.returncode != 0 or not tmp_mp3.exists():
        raise RuntimeError(f"não emendei o áudio ({r.stderr[-200:]})")
    d = duracao(tmp_mp3)
    esperado = palavras / PALAVRAS_MIN * 60
    if d < esperado * 0.6:
        raise RuntimeError(f"o áudio saiu curto demais ({d / 60:.0f} min para ~{esperado / 60:.0f} min de texto)")
    shutil.copyfile(tmp_mp3, final)
    log(f"estudos: PRONTO {final} ({d / 60:.1f} min) em {(time.monotonic() - ini) / 60:.0f} min")
    return final


def roda(args, log=print):
    p = pastas(args.drive)
    if not p:
        log("estudos: NÃO achei o Google Drive no PC (DETTO_DRIVE ou G:\\Meu Drive)")
        return 1
    trabalho = raiz_detto() / "estudos" / "trabalho"
    estado_f = raiz_detto() / "estudos" / "estado.json"
    try:
        estado = json.loads(estado_f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        estado = {}
    if args.arquivo:
        itens = [(Path(args.arquivo), p["saida"])]
    else:
        itens = fila(p)
    if args.listar:
        for f, s in itens:
            log(f"{f.name}  →  {s}")
        log(f"{len(itens)} roteiro(s) na fila")
        return 0
    if not itens:
        log("estudos: nenhum roteiro na fila")
        return 0
    roteiro, saida = itens[0]
    try:
        faz(roteiro, saida, trabalho, log, args.prazo_min, args.neural)
    except EsperaVoiceStudio as e:
        h = e.horas()
        if h >= ESPERA_VS_H:
            log(f"estudos: AVISO — VoiceStudio fechado e \"{roteiro.name}\" espera há {h:.0f} h. Abra o VoiceStudio: "
                f"o áudio de estudo só sai na sua voz")
            return 4
        log("estudos: VoiceStudio fechado — espero ele abrir (o áudio de estudo só sai na sua voz)")
        return 3
    except Exception as e:  # noqa: BLE001
        motivo = str(e)[:300]
        n = estado.get(roteiro.name, 0) + 1
        estado[roteiro.name] = n
        log(f"estudos: FALHOU ({n}x) {roteiro.name}: {motivo}")
        if n >= 3 and not args.arquivo:
            dest = roteiro.parent / "falhou"
            dest.mkdir(exist_ok=True)
            shutil.move(str(roteiro), str(dest / roteiro.name))
            (dest / (roteiro.stem + " - MOTIVO.txt")).write_text(motivo + "\n", encoding="utf-8")
            estado.pop(roteiro.name, None)
        estado_f.parent.mkdir(parents=True, exist_ok=True)
        estado_f.write_text(json.dumps(estado, ensure_ascii=False), encoding="utf-8")
        return 1
    if not args.arquivo:
        feitos = roteiro.parent / "feitos"
        feitos.mkdir(exist_ok=True)
        shutil.move(str(roteiro), str(feitos / roteiro.name))
    shutil.rmtree(trabalho / re.sub(r"[^\w.-]+", "_", roteiro.stem)[:80], ignore_errors=True)
    estado.pop(roteiro.name, None)
    estado["ultimo"] = {"roteiro": roteiro.name, "quando": dt.datetime.now().isoformat(timespec="minutes")}
    estado_f.parent.mkdir(parents=True, exist_ok=True)
    estado_f.write_text(json.dumps(estado, ensure_ascii=False), encoding="utf-8")
    return 0


def main():
    ap = argparse.ArgumentParser(description="roteiro de estudo → podcast em 2 vozes no Drive")
    ap.add_argument("--drive", default="", help="pasta do Google Drive (padrão: a que o painel acha)")
    ap.add_argument("--arquivo", default="", help="faz só este roteiro (não mexe na fila)")
    ap.add_argument("--listar", action="store_true")
    ap.add_argument("--neural", action="store_true", help="só à mão: não espera o VoiceStudio (Detto na voz neural)")
    ap.add_argument("--prazo-min", type=int, default=180)
    sys.exit(roda(ap.parse_args(), log=lambda m: print(m, flush=True)))


if __name__ == "__main__":
    main()
