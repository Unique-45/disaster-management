"""Private Unix-socket transport for the PDF extractor."""
import os
from http.server import BaseHTTPRequestHandler
from pathlib import Path
import signal
from socketserver import UnixStreamServer
import subprocess
import sys

MAX_BYTES = 600 * 1024
EXTRACTOR = Path(__file__).with_name("extract.py").resolve()


class ExtractRequest(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(5)
        super().setup()

    def log_message(self, *_):
        # This endpoint handles confidential evidence.
        pass

    def respond(self, status, body=b""):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/extract":
            return self.respond(404)
        try:
            size = int(self.headers.get("Content-Length", ""))
        except ValueError:
            return self.respond(400)
        if self.headers.get_content_type() != "application/pdf" or self.headers.get("Transfer-Encoding") or size < 1:
            return self.respond(400)
        if size > MAX_BYTES:
            return self.respond(413)
        data = self.rfile.read(size)
        if len(data) != size:
            return self.respond(400)
        try:
            worker = subprocess.run(
                [sys.executable, "-I", "-B", str(EXTRACTOR)],
                input=data, capture_output=True, timeout=3, env={"LANG": "C.UTF-8"},
            )
        except (OSError, subprocess.TimeoutExpired):
            return self.respond(503)
        if worker.returncode == 2:
            return self.respond(422)
        if worker.returncode or len(worker.stdout) > 128 * 1024:
            return self.respond(503)
        return self.respond(200, worker.stdout)


if __name__ == "__main__":
    if len(sys.argv) != 2 or not os.path.isabs(sys.argv[1]):
        sys.exit("Provide an absolute socket path inside the protected socket directory.")
    socket_path = sys.argv[1]
    os.umask(0o117)
    def stop(_signal, _frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, stop)
    with UnixStreamServer(socket_path, ExtractRequest) as server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            Path(socket_path).unlink(missing_ok=True)
