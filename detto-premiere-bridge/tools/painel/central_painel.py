"""CENTRAL (05/dez, pedido dele por voz): "planejar tudo que vai ser criado em um painel visível... para que eu não
esqueça de nada, e inclusive dê para gerir tudo". + "o painel geral fica com acesso meu também, pra você mandar o
comando só aqui na conversa".

A aba Central junta tarefas, prazos, agenda e projetos. A FONTE DA VERDADE é a lista de Tarefas do app do Claude,
que o PC não lê direto. O caminho é a pasta do Drive (o mesmo do status.json, no sentido contrário):

  <Meu Drive>\\DETTO\\central\\
    central.json          ← ESCRITO PELO CLAUDE (3x por dia): hoje, itens, projetos, prazos, vendas
    marcas.json           ← ESCRITO PELO PAINEL: o que ele marcou aqui (feito / adiar / nota). O Claude lê e
                            PERGUNTA numa linha antes de fechar no app (arquivo no Drive não é mensagem dele).
    pedidos.json          ← ESCRITO PELO CLAUDE: comandos que ele deu no chat. O painel só faz os da lista
                            PEDIDOS_PERMITIDOS (nada de postar, apagar, pagar ou mandar mensagem).
    pedidos_feitos.json   ← ESCRITO PELO PAINEL: o resultado de cada pedido (o Claude confere aqui).
    painel_agora.json     ← ESCRITO PELO PAINEL (a cada minuto): resumo do PC para o Claude ler.

Sem Drive montado, tudo isso fica em <DETTO>\\central (e o Claude não alcança — a tela avisa).
"""

import datetime as dt
import json
import os
import re
import time
from pathlib import Path

ESTADOS = ("voce", "claude", "parado")
VELHO_H = 12             # central.json mais velho que isso = aviso de desatualizado
PEDIDO_VALE_H = 24       # pedido mais velho que isso não é feito (o Claude manda de novo se ainda valer)
MAX_PEDIDOS = 20         # por leitura
MAX_MARCAS = 200
LINK_OK = re.compile(r"^https://(www\.)?(instagram\.com|tiktok\.com|vm\.tiktok\.com|youtube\.com|youtu\.be|m\.youtube\.com)/\S+$")

# o que o Claude pode pedir pelo Drive. Cada um é leve e se desfaz numa palavra.
PEDIDOS_PERMITIDOS = {
    "aviso": "mostra um recado no topo da Central",
    "pausar_postagem": "pausa a postagem automática",
    "retomar_postagem": "liga a postagem automática de novo",
    "reels_link": "põe um link (Instagram/TikTok/YouTube) na lista dos reels de link",
}

ESTADO = {"pasta": None, "drive": False, "lido_mtime": 0.0, "central": None, "erro": "", "ult_laco": 0.0}


def _agora():
    return dt.datetime.now()


def le_json(f, padrao):
    try:
        return json.loads(Path(f).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return padrao


def grava_json(f, dados):
    """grava inteiro e troca de uma vez (o Drive não pega arquivo pela metade)"""
    f = Path(f)
    tmp = f.with_name(f.name + ".tmp")
    tmp.write_text(json.dumps(dados, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, f)


def pasta(drive_raiz=None, detto=None):
    """<Meu Drive>\\DETTO\\central quando o Drive está montado; senão <DETTO>\\central"""
    try:
        raiz = drive_raiz() if callable(drive_raiz) else drive_raiz
    except Exception:   # noqa: BLE001
        raiz = None
    if raiz:
        p, drive = Path(raiz) / "DETTO" / "central", True
    else:
        try:
            base = detto() if callable(detto) else detto
        except Exception:   # noqa: BLE001
            base = None
        p, drive = Path(base or Path.home() / "DETTO") / "central", False
    p.mkdir(parents=True, exist_ok=True)
    ESTADO["pasta"], ESTADO["drive"] = p, drive
    return p


def _txt(v, n=240):
    return str(v or "").strip()[:n]


def _data(v):
    """'2026-12-11' ou '2026-12-11T09:00' → datetime (ou None)"""
    v = str(v or "").strip()
    for fmt, n in (("%Y-%m-%dT%H:%M", 16), ("%Y-%m-%d %H:%M", 16), ("%Y-%m-%d", 10)):
        try:
            return dt.datetime.strptime(v[:n], fmt)
        except ValueError:
            pass
    return None


def _link(v):
    v = _txt(v, 500)
    return v if v.startswith("https://") else ""


def limpa_central(c):
    """confere o que o Claude escreveu: só campos conhecidos, texto curto, link só https"""
    if not isinstance(c, dict):
        raise ValueError("central.json não é um objeto")
    itens = []
    for x in (c.get("itens") or [])[:200]:
        if not isinstance(x, dict) or not x.get("titulo"):
            continue
        est = x.get("estado") if x.get("estado") in ESTADOS else "voce"
        itens.append({"id": _txt(x.get("id") or x.get("titulo"), 80), "titulo": _txt(x["titulo"], 160),
                      "estado": est, "projeto": _txt(x.get("projeto"), 60), "proximo": _txt(x.get("proximo")),
                      "prazo": _txt(x.get("prazo"), 16), "link": _link(x.get("link"))})
    hoje = [{"hora": _txt(x.get("hora"), 5), "o_que": _txt(x.get("o_que"), 160)}
            for x in (c.get("hoje") or [])[:40] if isinstance(x, dict) and x.get("o_que")]
    projetos = [{"nome": _txt(x.get("nome"), 60), "situacao": _txt(x.get("situacao")), "proximo": _txt(x.get("proximo")),
                 "prazo": _txt(x.get("prazo"), 16)}
                for x in (c.get("projetos") or [])[:30] if isinstance(x, dict) and x.get("nome")]
    prazos = [{"data": _txt(x.get("data"), 16), "o_que": _txt(x.get("o_que"), 160)}
              for x in (c.get("prazos") or [])[:60] if isinstance(x, dict) and _data(x.get("data")) and x.get("o_que")]
    prazos.sort(key=lambda x: _data(x["data"]))
    v = c.get("vendas") if isinstance(c.get("vendas"), dict) else {}
    vendas = {"ligado": bool(v.get("ligado")), "resumo": _txt(v.get("resumo")),
              "leads": [{"nome": _txt(x.get("nome"), 80), "situacao": _txt(x.get("situacao"), 120),
                         "proximo": _txt(x.get("proximo"))}
                        for x in (v.get("leads") or [])[:50] if isinstance(x, dict) and x.get("nome")]}
    return {"gerado_em": _txt(c.get("gerado_em"), 25), "itens": itens, "hoje": hoje, "projetos": projetos,
            "prazos": prazos, "vendas": vendas}


def le_central(p=None):
    p = Path(p or ESTADO["pasta"] or pasta())
    f = p / "central.json"
    if not f.exists():
        ESTADO.update(central=None, erro="", lido_mtime=0.0)
        return None
    m = f.stat().st_mtime
    if m != ESTADO["lido_mtime"]:
        try:
            ESTADO["central"] = limpa_central(json.loads(f.read_text(encoding="utf-8")))
            ESTADO["erro"] = ""
        except (OSError, ValueError) as e:
            ESTADO["erro"] = f"não consegui ler o central.json ({str(e)[:120]})"
        ESTADO["lido_mtime"] = m
    return ESTADO["central"]


def idade_h(p=None):
    """horas desde que o Claude gravou o central.json (pelo gerado_em; sem ele, pela data do arquivo)"""
    c = ESTADO["central"] or {}
    g = _data((c.get("gerado_em") or "").replace("Z", ""))
    if not g:
        f = Path(p or ESTADO["pasta"] or ".") / "central.json"
        if not f.exists():
            return None
        g = dt.datetime.fromtimestamp(f.stat().st_mtime)
    return round((_agora() - g).total_seconds() / 3600, 1)


def marcas(p=None):
    return le_json(Path(p or ESTADO["pasta"] or pasta()) / "marcas.json", [])


def marca(d, p=None):
    """ele marcou um item aqui: feito / adiar / nota / desfazer"""
    p = Path(p or ESTADO["pasta"] or pasta())
    tipo = d.get("acao")
    if tipo not in ("feito", "adiar", "nota", "desfazer"):
        raise ValueError("ação inválida")
    iid = _txt(d.get("id"), 80)
    if not iid:
        raise ValueError("falta o item")
    L = [x for x in marcas(p) if x.get("id") != iid or x.get("lido")]
    if tipo != "desfazer":
        texto = _txt(d.get("texto"), 500)
        if tipo == "nota" and not texto:
            raise ValueError("escreva a nota")
        L.append({"id": iid, "titulo": _txt(d.get("titulo"), 160), "acao": tipo, "texto": texto,
                  "quando": _agora().strftime("%Y-%m-%dT%H:%M")})
    grava_json(p / "marcas.json", L[-MAX_MARCAS:])
    return {"ok": True, "msg": {"feito": "Marcado como feito. O Claude confirma com você antes de fechar no app.",
                                "adiar": "Adiado 1 dia.", "nota": "Nota guardada para o Claude.",
                                "desfazer": "Desfeito."}[tipo]}


def _faz_pedido(x, executa, reels_links):
    tipo = x.get("acao")
    dados = x.get("dados") if isinstance(x.get("dados"), dict) else {}
    if tipo == "aviso":
        return True, "recado mostrado"
    if tipo in ("pausar_postagem", "retomar_postagem"):
        executa("pausar", {"pausado": tipo == "pausar_postagem"})
        return True, "postagem " + ("pausada" if tipo == "pausar_postagem" else "ligada")
    if tipo == "reels_link":
        url = _txt(dados.get("url"), 500)
        if not LINK_OK.match(url):
            return False, "link recusado (só Instagram, TikTok ou YouTube com https)"
        f = Path(reels_links) if reels_links else None
        if not f:
            return False, "não achei a pasta dos reels de link"
        f.parent.mkdir(parents=True, exist_ok=True)
        tem = f.read_text(encoding="utf-8").splitlines() if f.exists() else []
        if url in (l.strip() for l in tem):
            return True, "link já estava na lista"
        with open(f, "a", encoding="utf-8") as fh:
            fh.write(url + "\n")
        return True, "link posto na lista dos reels de link"
    return False, "pedido que o painel não faz"


def processa_pedidos(executa, reels_links=None, p=None, log=print):
    """faz os pedidos novos do pedidos.json (só os permitidos), uma vez cada, e grava o resultado"""
    p = Path(p or ESTADO["pasta"] or pasta())
    ped = le_json(p / "pedidos.json", [])
    if not isinstance(ped, list):
        return []
    feitos = le_json(p / "pedidos_feitos.json", [])
    feitos = feitos if isinstance(feitos, list) else []
    ja = {x.get("id") for x in feitos}
    novos = []
    for x in ped[:MAX_PEDIDOS * 3]:
        if not isinstance(x, dict) or not x.get("id") or x.get("id") in ja:
            continue
        if len(novos) >= MAX_PEDIDOS:
            break
        iid = _txt(x["id"], 80)
        q = _data(str(x.get("quando") or "").replace("Z", ""))
        if x.get("acao") not in PEDIDOS_PERMITIDOS:
            ok, msg = False, "pedido que o painel não faz"
        elif not q or (_agora() - q).total_seconds() > PEDIDO_VALE_H * 3600:
            ok, msg = False, f"pedido sem data ou com mais de {PEDIDO_VALE_H} h: não fiz"
        else:
            try:
                ok, msg = _faz_pedido(x, executa, reels_links)
            except Exception as e:   # noqa: BLE001
                ok, msg = False, f"deu erro: {str(e)[:120]}"
        r = {"id": iid, "acao": _txt(x.get("acao"), 40), "ok": ok, "msg": msg,
             "texto": _txt((x.get("dados") or {}).get("texto") if isinstance(x.get("dados"), dict) else "", 300),
             "feito_em": _agora().strftime("%Y-%m-%dT%H:%M")}
        novos.append(r)
        ja.add(iid)
        log(f"central: pedido {r['acao']} → {'ok' if ok else 'NÃO'} ({msg})")
    if novos:
        grava_json(p / "pedidos_feitos.json", (feitos + novos)[-300:])
    return novos


def grava_resumo(resumo, p=None):
    """painel_agora.json: o que o PC está fazendo, para o Claude ler junto das marcas"""
    p = Path(p or ESTADO["pasta"] or pasta())
    grava_json(p / "painel_agora.json", {"quando": _agora().strftime("%Y-%m-%dT%H:%M"), **(resumo or {})})


def estado(p=None):
    p = Path(p or ESTADO["pasta"] or pasta())
    c = le_central(p)
    h = idade_h(p) if c else None
    M = marcas(p)
    pend = {x["id"]: x for x in M if not x.get("lido")}
    feitos = le_json(p / "pedidos_feitos.json", [])
    feitos = feitos if isinstance(feitos, list) else []
    limite = (_agora() - dt.timedelta(hours=48)).strftime("%Y-%m-%dT%H:%M")
    avisos = [x for x in feitos[-10:] if x.get("acao") == "aviso" and x.get("texto") and x.get("feito_em", "") >= limite]
    return {"pasta": str(p), "drive": ESTADO["drive"], "tem": bool(c), "erro": ESTADO["erro"],
            "idade_h": h, "velho": bool(h is not None and h > VELHO_H), "central": c or {},
            "marcas": pend, "n_marcas": len(pend), "avisos": avisos[-3:], "pedidos": feitos[-8:][::-1],
            "permitidos": PEDIDOS_PERMITIDOS}


def acao(nome, d, p=None):
    if nome == "central_marcar":
        return marca(d, p)
    if nome == "central_recarregar":
        ESTADO["lido_mtime"] = 0.0
        le_central(p)
        return {"ok": True, "msg": "Relido."}
    raise ValueError("ação da central desconhecida")


def laco(executa, resumo=None, reels_links=None, drive_raiz=None, detto=None, log=print):
    """a cada minuto: acha a pasta (o Drive pode montar depois), faz os pedidos e grava o resumo do PC"""
    time.sleep(15)
    while True:
        try:
            p = pasta(drive_raiz, detto)
            processa_pedidos(executa, reels_links() if callable(reels_links) else reels_links, p, log)
            if resumo:
                grava_resumo(resumo(), p)
            ESTADO["ult_laco"] = time.time()
        except Exception as e:   # noqa: BLE001
            log(f"central: erro no laço ({str(e)[:160]})")
        time.sleep(60)
