# -*- coding: utf-8 -*-
"""Liga HubLab RP: grava as falas do narrador com a SUA voz no VoiceStudio que já roda no seu PC.

    Dois cliques em GERAR-NARRACAO.bat (na pasta liga-hublab-rp), com o VoiceStudio ABERTO.

O que faz:
  - lê ferramentas/narracao/falas.json (a lista de falas, cada uma com o lance a que pertence);
  - pede cada fala ao VoiceStudio pela API local dele (http://127.0.0.1:3900, POST /v1/audio/speech);
  - salva em audio/narracao/<id>.wav e escreve audio/narracao/manifesto.js, que a página do jogo lê.
  - fala que já foi gravada com o mesmo texto e a mesma voz NÃO é gravada de novo.

O que NÃO faz: não mexe em nada do VoiceStudio (nem config, nem perfis), não instala nada, não usa internet,
não cai em outra voz. Se o VoiceStudio estiver fechado, para e avisa.

Opções:
  --voz NOME        perfil do VoiceStudio (padrão: procura "detto", depois "everton")
  --modelo NOME     motor do VoiceStudio (padrão omnivoice, o mesmo dos vídeos)
  --velocidade 1.0  velocidade da fala
  --url ENDERECO    onde o VoiceStudio está (padrão http://127.0.0.1:3900; procura em outras portas se não achar)
  --refazer         grava tudo de novo
  --so GRUPO        grava só um grupo (ex.: grito_gol)
"""
import argparse
import hashlib
import json
import os
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent  # liga-hublab-rp/
SAIDA = RAIZ / "audio" / "narracao"
PORTAS = [3900, 8000, 7860, 5000, 8080, 3000]
SEM_EXTRAS = {"sim": False}  # versão do VoiceStudio que recusa "language"/"instructions"

INSTRUCAO = ("Narrador de futebol brasileiro, português do Brasil, sotaque mineiro leve, voz masculina natural, "
             "energia de transmissão ao vivo, pronunciando bem cada palavra, sem sotaque europeu.")
CLIMA = {
    "comemorando": "explodindo de emoção, gritando gol como narrador de rádio, energia máxima",
    "surpreso": "surpreso e empolgado, subindo o tom, como quem quase viu um gol",
    "atencao": "tom de alerta, firme e empolgado, lance decisivo",
    "falando": "natural e animado, ritmo de transmissão",
}


def norm(t):
    return "".join(c for c in unicodedata.normalize("NFD", str(t).lower()) if unicodedata.category(c) != "Mn").strip()


def responde(url, tempo=3):
    for caminho in ("/v1/audio/voices", "/v1/models", "/health", "/"):
        try:
            with urllib.request.urlopen(url + caminho, timeout=tempo) as r:
                if r.status < 500:
                    return True
        except urllib.error.HTTPError as e:
            if 400 <= e.code < 500:
                return True
        except Exception:  # noqa: BLE001
            pass
    return False


def achar_voicestudio(pedido):
    alvo = (pedido or os.environ.get("DETTO_VOICESTUDIO") or "http://127.0.0.1:3900").rstrip("/")
    if responde(alvo):
        return alvo
    if pedido:
        return ""
    for p in PORTAS:
        outro = f"http://127.0.0.1:{p}"
        if outro != alvo and responde(outro, 2):
            return outro
    return ""


def vozes(url):
    try:
        d = json.loads(urllib.request.urlopen(url + "/v1/audio/voices", timeout=20).read())
    except Exception:  # noqa: BLE001
        return []
    itens = d.get("data") if isinstance(d, dict) else d
    out = []
    for v in itens or []:
        if isinstance(v, dict):
            vid = str(v.get("id") or v.get("voice_id") or v.get("name") or "")
            out.append((vid, str(v.get("name") or vid)))
        elif isinstance(v, str):
            out.append((v, v))
    return [x for x in out if x[0]]


def escolher_voz(url, pedida):
    lista = vozes(url)
    pedida = (pedida or os.environ.get("DETTO_VS_VOZ") or "").strip()
    if pedida:
        for vid, nome in lista:
            if pedida in (vid, nome) or norm(pedida) == norm(nome):
                return vid, nome
        return pedida, pedida + " (não apareceu na lista, vou tentar pelo nome)"
    for alvo in ("detto", "everton", "minha voz"):
        for vid, nome in lista:
            if alvo in norm(nome):
                return vid, nome
    if not lista:
        return "everton", "everton (a lista de vozes veio vazia, vou tentar pelo nome)"
    return "", ""


def falar(url, texto, voz, modelo, velocidade, instrucao):
    corpo = {"model": modelo, "input": texto, "voice": voz, "response_format": "wav", "speed": float(velocidade),
             "language": "pt", "instructions": instrucao}
    if SEM_EXTRAS["sim"]:
        corpo.pop("language", None)
        corpo.pop("instructions", None)
    for tentativa in range(2):
        req = urllib.request.Request(url + "/v1/audio/speech", data=json.dumps(corpo).encode("utf-8"), method="POST",
                                     headers={"Content-Type": "application/json"})
        try:
            dados = urllib.request.urlopen(req, timeout=600).read()
            break
        except urllib.error.HTTPError as e:
            detalhe = e.read()[:200].decode("utf-8", "replace")
            if tentativa == 0 and e.code in (400, 404, 422):
                corpo.pop("language", None)   # versão do VoiceStudio sem esses campos extras
                corpo.pop("instructions", None)
                SEM_EXTRAS["sim"] = True
                continue
            raise RuntimeError(f"VoiceStudio respondeu {e.code}: {detalhe}") from None
    if len(dados) < 2000 or dados[:4] != b"RIFF":
        raise RuntimeError(f"o VoiceStudio devolveu um áudio vazio ou que não é WAV ({len(dados)} bytes)")
    return dados


def escrever_manifesto(feitas):
    grupos = {}
    for f in feitas:
        grupos.setdefault(f["grupo"], []).append({"arq": f["id"] + ".wav", "texto": f["texto"]})
    js = ("/* Gerado por ferramentas/narracao/gerar_narracao.py em " + time.strftime("%d/%m/%Y %H:%M") +
          ". Não edite: rode GERAR-NARRACAO.bat de novo. */\n"
          "window.LigaVozManifesto = " + json.dumps({"pasta": "audio/narracao/", "grupos": grupos}, ensure_ascii=False, indent=1) + ";\n")
    (SAIDA / "manifesto.js").write_text(js, encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description="Grava as falas do narrador da Liga HubLab RP no VoiceStudio")
    ap.add_argument("--voz", default="")
    ap.add_argument("--modelo", default=os.environ.get("DETTO_MODELO_VS", "omnivoice"))
    ap.add_argument("--velocidade", type=float, default=1.0)
    ap.add_argument("--url", default="")
    ap.add_argument("--refazer", action="store_true")
    ap.add_argument("--so", default="")
    ap.add_argument("--falas", default=str(AQUI / "falas.json"))
    a = ap.parse_args()

    falas = json.loads(Path(a.falas).read_text(encoding="utf-8"))["falas"]
    url = achar_voicestudio(a.url)
    if not url:
        print("\nO VoiceStudio não respondeu. Abra o VoiceStudio no PC (com o seu perfil de voz) e rode de novo.")
        return 3
    voz, nome = escolher_voz(url, a.voz)
    if not voz:
        print("\nO VoiceStudio está aberto, mas não achei um perfil com o nome detto ou everton.")
        print("Vozes que ele mostrou: " + ", ".join(n for _, n in vozes(url)))
        print("Rode de novo dizendo qual usar, por exemplo:  GERAR-NARRACAO.bat --voz \"NOME DO PERFIL\"")
        return 4
    print(f"VoiceStudio em {url}, voz \"{nome}\", motor {a.modelo}.")
    SAIDA.mkdir(parents=True, exist_ok=True)
    reg_arq = SAIDA / "feitas.json"
    try:
        reg = json.loads(reg_arq.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        reg = {}

    feitas, erros, novas = [], [], 0
    total = len(falas)
    for k, f in enumerate(falas, 1):
        instr = INSTRUCAO + " Nesta fala: " + CLIMA.get(f.get("clima"), CLIMA["falando"]) + "."
        marca = hashlib.sha1(f"{voz}|{a.modelo}|{a.velocidade}|{instr}|{f['texto']}".encode("utf-8")).hexdigest()[:12]
        wav = SAIDA / (f["id"] + ".wav")
        if a.so and f["grupo"] != a.so and not f["grupo"].startswith(a.so + ":"):
            if wav.exists():
                feitas.append(f)
            continue
        if not a.refazer and wav.exists() and reg.get(f["id"]) == marca:
            feitas.append(f)
            continue
        print(f"[{k}/{total}] {f['texto']}", flush=True)
        try:
            wav.write_bytes(falar(url, f["texto"], voz, a.modelo, a.velocidade, instr))
            reg[f["id"]] = marca
            feitas.append(f)
            novas += 1
            reg_arq.write_text(json.dumps(reg, indent=1), encoding="utf-8")
        except Exception as e:  # noqa: BLE001
            erros.append((f["id"], str(e)[:200]))
            print(f"   falhou: {str(e)[:200]}", flush=True)
            if len(erros) >= 3 and novas == 0:
                print("\nTrês falas seguidas falharam logo de cara. Confira se o VoiceStudio está aberto e com a sua voz, e rode de novo.")
                break
    escrever_manifesto(feitas)
    print(f"\nPronto: {len(feitas)} de {total} falas com a sua voz ({novas} gravadas agora).")
    if erros:
        print(f"{len(erros)} falharam; rode de novo que ele grava só as que faltam.")
    print("Abra a liga (index.html), ligue \"Narração por voz\" e a narração sai com a sua voz nos lances principais.")
    return 0 if not erros else 1


if __name__ == "__main__":
    sys.exit(main())
