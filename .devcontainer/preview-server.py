"""Read-only Codespaces preview of website assets, not repository internals."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
SUFFIXES = {".html", ".css", ".js", ".json", ".xml", ".svg", ".png", ".ico"}
class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def send_head(self):
        raw = unquote(urlsplit(self.path).path)
        parts = [p for p in raw.split("/") if p]
        if not parts:
            parts = ["index.html"]
        if parts == ["admin"]:
            parts.append("index.html")
        allowed = len(parts) == 1 or (len(parts) == 2 and parts[0] in {"components", "admin"})
        target = ROOT.joinpath(*parts)
        if (not allowed or any(p.startswith(".") or "\\" in p for p in parts)
                or target.suffix.lower() not in SUFFIXES
                or not target.is_file() or target.resolve() != target):
            self.send_error(404)
            return None
        self.path = "/" + "/".join(parts)
        return super().send_head()
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        super().end_headers()

if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8000), PreviewHandler).serve_forever()
