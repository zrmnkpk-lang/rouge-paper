"""Local game server with durable parameter storage on this machine."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit
import argparse
import json
import os
import socket
import tempfile

ROOT = Path(__file__).resolve().parent
CONFIG_FILE = ROOT / 'config' / 'game-parameters.json'
API = '/__game_config'
LOCK = Lock()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def reply(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if urlsplit(self.path).path != API:
            return super().do_GET()
        with LOCK:
            try:
                value = json.loads(CONFIG_FILE.read_text(encoding='utf-8')) if CONFIG_FILE.exists() else None
                if value is not None and not isinstance(value, dict):
                    raise ValueError('Invalid saved config')
                self.reply(200, {'config': value})
            except (OSError, ValueError):
                self.reply(500, {'error': '读取参数文件失败，请检查文件是否完整'})

    def do_PUT(self):
        if urlsplit(self.path).path != API:
            return self.reply(404, {'error': 'not found'})
        # Restrict writes to pages served by this exact loopback origin.
        host = self.headers.get('Host', '')
        origin = self.headers.get('Origin', '')
        if host not in (f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}') or origin != f'http://{host}':
            return self.reply(403, {'error': 'origin rejected'})
        if self.headers.get_content_type() != 'application/json':
            return self.reply(415, {'error': 'JSON required'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length <= 0 or length > 1048576:
                raise ValueError('invalid length')
            value = json.loads(self.rfile.read(length).decode('utf-8'))
            if not isinstance(value, dict):
                raise ValueError('object required')
        except (ValueError, UnicodeError):
            return self.reply(400, {'error': 'invalid JSON'})
        with LOCK:
            tmp = None
            try:
                CONFIG_FILE.parent.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=CONFIG_FILE.parent, delete=False, suffix='.tmp') as stream:
                    tmp = stream.name
                    json.dump(value, stream, ensure_ascii=False, indent=2, allow_nan=False)
                    stream.write('\n')
                    stream.flush()
                    os.fsync(stream.fileno())
                os.replace(tmp, CONFIG_FILE)
                self.reply(200, {'ok': True})
            except (OSError, ValueError):
                if tmp and os.path.exists(tmp):
                    os.unlink(tmp)
                self.reply(500, {'error': '保存参数文件失败'})

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self):
        # Windows otherwise permits another server to bind the same port.
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='启动折昼残章并保存本地参数')
    parser.add_argument('--port', type=int, default=4178)
    options = parser.parse_args()
    server = LocalServer(('127.0.0.1', options.port), Handler)
    print(f'游戏地址：http://127.0.0.1:{options.port}/ashen-vigil.html', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
