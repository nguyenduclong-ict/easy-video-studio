from __future__ import annotations

import mimetypes
import os
import secrets
import threading
from dataclasses import dataclass
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse


def _normalize_root(path: str) -> str:
    return os.path.normcase(os.path.abspath(path))


def _parse_range_header(header_value: str, file_size: int) -> tuple[int, int] | None:
    if not header_value.startswith("bytes="):
        return None

    range_value = header_value[len("bytes=") :].strip()
    if "," in range_value:
        return None

    start_text, sep, end_text = range_value.partition("-")
    if sep != "-":
        return None

    if start_text == "" and end_text == "":
        return None

    if start_text == "":
        suffix_length = int(end_text)
        if suffix_length <= 0:
            return None
        start = max(file_size - suffix_length, 0)
        end = file_size - 1
        return (start, end)

    start = int(start_text)
    if start < 0 or start >= file_size:
        return None

    if end_text == "":
        return (start, file_size - 1)

    end = int(end_text)
    if end < start:
        return None

    return (start, min(end, file_size - 1))


@dataclass(frozen=True)
class MediaServerConfig:
    host: str = "127.0.0.1"


class _MediaRequestHandler(BaseHTTPRequestHandler):
    server_version = "EasyVideoEditorMediaServer/1.0"
    protocol_version = "HTTP/1.1"

    def __init__(
        self,
        media_server: "MediaServer",
        *args,
        **kwargs,
    ):
        self._media_server = media_server
        super().__init__(*args, **kwargs)

    def log_message(self, format: str, *args) -> None:  # noqa: A003
        return

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        if parsed.path != "/media":
            self.send_error(HTTPStatus.NOT_FOUND)
            return

        qs = parse_qs(parsed.query, keep_blank_values=False)
        token = qs.get("token", [None])[0]
        raw_path = qs.get("path", [None])[0]
        if not isinstance(token, str) or not isinstance(raw_path, str):
            self.send_error(HTTPStatus.BAD_REQUEST, "Missing token or path")
            return

        normalized_file = self._media_server.validate_and_resolve_file(
            requested_path=raw_path,
            token=token,
        )
        if normalized_file is None:
            self.send_error(HTTPStatus.FORBIDDEN, "Path not allowed")
            return

        if not os.path.isfile(normalized_file):
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        file_size = os.path.getsize(normalized_file)
        mime_type, _ = mimetypes.guess_type(normalized_file)
        content_type = mime_type or "application/octet-stream"

        range_header = self.headers.get("Range")
        byte_range = None
        if isinstance(range_header, str):
            try:
                byte_range = _parse_range_header(range_header, file_size)
            except ValueError:
                byte_range = None

        if byte_range is None and isinstance(range_header, str):
            self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes */{file_size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        start, end = byte_range if byte_range is not None else (0, file_size - 1)
        content_length = max(end - start + 1, 0)

        status = HTTPStatus.PARTIAL_CONTENT if byte_range is not None else HTTPStatus.OK
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(content_length))
        if byte_range is not None:
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
        self.end_headers()

        if content_length == 0:
            return

        with open(normalized_file, "rb") as source:
            source.seek(start)
            remaining = content_length
            chunk_size = 64 * 1024
            while remaining > 0:
                chunk = source.read(min(chunk_size, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)


class MediaServer:
    def __init__(
        self,
        config: MediaServerConfig | None = None,
        initial_allowed_roots: list[str] | None = None,
    ):
        self._config = config or MediaServerConfig()
        self._token = secrets.token_urlsafe(24)
        self._lock = threading.RLock()
        self._allowed_roots: set[str] = set()
        self._server: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self._port: int | None = None
        self.set_allowed_roots(initial_allowed_roots or [])

    @property
    def token(self) -> str:
        return self._token

    @property
    def port(self) -> int:
        if self._port is None:
            raise RuntimeError("Media server has not started")
        return self._port

    @property
    def base_url(self) -> str:
        return f"http://{self._config.host}:{self.port}"

    def start(self) -> None:
        with self._lock:
            if self._server is not None:
                return

            def handler(*args, **kwargs) -> _MediaRequestHandler:
                return _MediaRequestHandler(self, *args, **kwargs)

            server = ThreadingHTTPServer((self._config.host, 0), handler)
            server.daemon_threads = True

            thread = threading.Thread(
                target=server.serve_forever,
                kwargs={"poll_interval": 0.1},
                daemon=True,
                name="media-server",
            )
            thread.start()

            self._server = server
            self._thread = thread
            self._port = int(server.server_port)

    def stop(self) -> None:
        with self._lock:
            server = self._server
            thread = self._thread
            self._server = None
            self._thread = None
            self._port = None

        if server is not None:
            server.shutdown()
            server.server_close()
        if thread is not None and thread.is_alive():
            thread.join(timeout=1.0)

    def set_allowed_roots(self, roots: list[str]) -> None:
        normalized = {_normalize_root(root) for root in roots if root}
        with self._lock:
            self._allowed_roots = normalized

    def allow_path(self, path: str) -> None:
        if not path:
            return
        target = Path(path)
        root = target if target.is_dir() else target.parent
        normalized = _normalize_root(str(root))
        with self._lock:
            self._allowed_roots.add(normalized)

    def is_allowed(self, file_path: str) -> bool:
        normalized = _normalize_root(file_path)
        with self._lock:
            roots = tuple(self._allowed_roots)

        for root in roots:
            try:
                if os.path.commonpath([normalized, root]) == root:
                    return True
            except ValueError:
                continue
        return False

    def validate_and_resolve_file(self, requested_path: str, token: str) -> str | None:
        if token != self._token:
            return None

        normalized = _normalize_root(requested_path)
        if not self.is_allowed(normalized):
            return None
        return normalized
