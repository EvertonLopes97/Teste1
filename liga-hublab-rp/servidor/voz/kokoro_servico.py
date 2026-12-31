#!/usr/bin/env python3
"""
Liga HubLab RP: voz de IA da liga (Kokoro, grátis, roda no próprio servidor, sem placa de vídeo).

Fica só pra dentro da máquina (127.0.0.1:8790). Quem conversa com ele é o servidor da liga
(rota /liga/voz), que guarda cada fala num arquivo pra não gerar a mesma coisa duas vezes.

POST /falar  {"texto": "...", "voz": "fem" | "masc", "vel": 1.0}  ->  áudio OGG
GET  /saude                                                     ->  {"ok": true}

Modelo Kokoro-82M (Apache-2.0) pelo kokoro-onnx (MIT). Vozes em português do Brasil: pf_dora (mulher),
pm_alex e pm_santa (homem). Créditos em TERCEIROS.md.
"""
import io, json, os, sys, threading
from http.server import BaseHTTPRequestHandler, HTTPServer

AQUI = os.path.dirname(os.path.abspath(__file__))
MODELO = os.path.join(AQUI, 'modelos', 'kokoro-v1.0.onnx')
VOZES_ARQ = os.path.join(AQUI, 'modelos', 'voices-v1.0.bin')
PORTA = int(os.environ.get('VOZ_PORTA', '8790'))
VOZES = {'fem': 'pf_dora', 'masc': 'pm_alex', 'masc2': 'pm_santa'}
MAX_TEXTO = 600

try:
    import soundfile as sf
    from kokoro_onnx import Kokoro
except Exception as e:  # sem as bibliotecas: avisa e sai (o pm2 tenta de novo depois)
    print('voz-liga: faltam as bibliotecas (rode servidor/instalar-voz.sh):', e, file=sys.stderr)
    sys.exit(1)

KOKORO = Kokoro(MODELO, VOZES_ARQ)
TRAVA = threading.Lock()  # uma fala por vez: o servidor é pequeno


class Pedido(BaseHTTPRequestHandler):
    def log_message(self, *a):  # sem log de cada pedido
        pass

    def _json(self, cod, obj):
        b = json.dumps(obj).encode('utf-8')
        self.send_response(cod)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path == '/saude':
            return self._json(200, {'ok': True, 'vozes': list(VOZES)})
        self._json(404, {'erro': 'não encontrado'})

    def do_POST(self):
        if self.path != '/falar':
            return self._json(404, {'erro': 'não encontrado'})
        try:
            tam = int(self.headers.get('Content-Length') or 0)
            if tam <= 0 or tam > 8192:
                return self._json(400, {'erro': 'pedido grande demais'})
            d = json.loads(self.rfile.read(tam).decode('utf-8'))
            texto = ' '.join(str(d.get('texto') or '').split())[:MAX_TEXTO]
            voz = VOZES.get(d.get('voz'), VOZES['masc'])
            vel = min(1.3, max(0.8, float(d.get('vel') or 1.05)))
            if not texto:
                return self._json(400, {'erro': 'sem texto'})
            with TRAVA:
                audio, taxa = KOKORO.create(texto, voice=voz, speed=vel, lang='pt-br')
            buf = io.BytesIO()
            sf.write(buf, audio, taxa, format='OGG', subtype='VORBIS')
            b = buf.getvalue()
            self.send_response(200)
            self.send_header('Content-Type', 'audio/ogg')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)
        except Exception as e:
            print('voz-liga: erro', e, file=sys.stderr)
            try:
                self._json(500, {'erro': 'falhou'})
            except Exception:
                pass


if __name__ == '__main__':
    print('voz-liga: pronta em 127.0.0.1:%d' % PORTA)
    HTTPServer(('127.0.0.1', PORTA), Pedido).serve_forever()
