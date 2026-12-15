#!/usr/bin/env python3
"""INSTAGRAM PELA API OFICIAL (05/dez, pedido dele: "tudo interligado com a API das próprias redes, fiel aos números").

O login é o mesmo do postar.py (token do Instagram colado em Configurações). Aqui ficam só três coisas, e NADA roda
sozinho — cada uma é um clique dele no painel:
  meta_conferir  → o que o login salvo consegue: postar, estatísticas, mensagens do Direct (só lê);
  meta_numeros   → seguidores e números dos últimos 28 dias (só lê);
  meta_direct    → liga/desliga "ler os links do Direct" no reels_link (config.json do reels_link: ler_direct).
O Direct só é lido pelo reels_link.py quando ele liga a chave; sem a permissão de mensagens, ele avisa no registro e
segue só com o links.txt.
"""
import sys
import threading
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
TOOLS = AQUI.parent

EST = {"rodando": "", "permissoes": [], "permissoes_quando": "", "numeros": {}, "erro": ""}
TRAVA = threading.Lock()


def _rl():
    if str(TOOLS / "reels") not in sys.path:
        sys.path.insert(0, str(TOOLS / "reels"))
    import reels_link as RL
    return RL


def _direct_cfg():
    try:
        base, c = _rl().prepara()
        return base, c
    except Exception:  # noqa: BLE001
        return None, {}


def estado():
    _, c = _direct_cfg()
    return {**EST, "direct": bool(c.get("ler_direct")), "direct_conta": c.get("direct_conta", "detto.galo")}


def _roda(o_que, faz):
    with TRAVA:
        if EST["rodando"]:
            raise ValueError("já estou conferindo, espere terminar")
        EST.update(rodando=o_que, erro="")

    def corre():
        try:
            faz()
        except Exception as e:  # noqa: BLE001
            EST["erro"] = str(e)[:300]
        finally:
            EST["rodando"] = ""
    threading.Thread(target=corre, daemon=True).start()
    return {"ok": True}


def acao(nome, d, P, base):
    """P = o módulo postar já importado pelo painel; base = a pasta da postagem"""
    conta = str(d.get("conta") or estado()["direct_conta"] or "detto.galo").lstrip("@")
    if nome == "meta_conferir":
        def faz():
            EST["permissoes"] = P.ig_permissoes(P.prepara(base), base, conta)
            EST["permissoes_quando"] = time.strftime("%d/%m %H:%M")
        return _roda("conferindo o login", faz)
    if nome == "meta_numeros":
        def faz():
            EST["numeros"] = P.ig_numeros(P.prepara(base), base, conta)
        return _roda("lendo os números", faz)
    if nome == "meta_direct":
        rb, _ = _direct_cfg()
        if rb is None:
            raise ValueError("não achei a pasta do reels_link")
        RL = _rl()
        f = rb / "config.json"
        c = RL.le_json(f, {})
        c["ler_direct"] = bool(d.get("ligado"))
        c["direct_conta"] = conta
        RL.grava_json(f, c)
        return {"ok": True}
    raise ValueError(f"ação desconhecida: {nome}")
