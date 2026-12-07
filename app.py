#!/usr/bin/env python
import argparse
import asyncio
import base64
import io
import json
import logging
import os
import tempfile
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

import numpy as np

from catprinter import cmds, logger
from catprinter.ble import run_ble
from catprinter.img import read_img

WEB_DIR = os.path.join(os.path.dirname(__file__), "web")


def configure_logger(log_level):
    logger.setLevel(log_level)
    if not logger.handlers:
        h = logging.StreamHandler()
        h.setLevel(log_level)
        fmt = logging.Formatter("%(levelname)s: %(message)s")
        h.setFormatter(fmt)
        logger.addHandler(h)


class Handler(BaseHTTPRequestHandler):
    server_version = "PhotoBooth/1.0"

    def _send(self, status, body, content_type="text/plain; charset=utf-8"):
        data = body if isinstance(body, (bytes, bytearray)) else body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, status, payload):
        self._send(status, json.dumps(payload), "application/json; charset=utf-8")

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/":
            path = "/index.html"
        # prevent path traversal
        safe = os.path.normpath(path.lstrip("/"))
        full = os.path.join(WEB_DIR, safe)
        if not full.startswith(WEB_DIR) or not os.path.isfile(full):
            self._send(HTTPStatus.NOT_FOUND, "Not found")
            return
        ctype = "text/plain; charset=utf-8"
        if full.endswith(".html"):
            ctype = "text/html; charset=utf-8"
        elif full.endswith(".js"):
            ctype = "text/javascript; charset=utf-8"
        elif full.endswith(".css"):
            ctype = "text/css; charset=utf-8"
        elif full.endswith(".png"):
            ctype = "image/png"
        with open(full, "rb") as f:
            self._send(HTTPStatus.OK, f.read(), ctype)

    def do_POST(self):
        path = urlparse(self.path).path
        if path != "/api/print":
            self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "Not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
            image_data = payload.get("image")
            if not image_data or not isinstance(image_data, str):
                self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Missing image"})
                return

            # data URL: data:image/png;base64,....
            if "," in image_data:
                image_data = image_data.split(",", 1)[1]
            img_bytes = base64.b64decode(image_data)

            dither = payload.get("dither", "floyd-steinberg")
            if dither not in ["mean-threshold", "floyd-steinberg", "atkinson", "halftone", "none"]:
                dither = "floyd-steinberg"
            intensity = payload.get("intensity", 0x5D)
            try:
                intensity = int(intensity)
            except Exception:
                intensity = 0x5D
            intensity = max(0, min(255, intensity))
            device = payload.get("device", "") or ""
            top_first = bool(payload.get("top_first", False))

            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                tmp.write(img_bytes)
                tmp_path = tmp.name

            try:
                bin_img_bool = read_img(tmp_path, cmds.PRINTER_WIDTH_PIXELS, dither)
                # rotate for bottom-first like print.py
                if not top_first:
                    bin_img_bool = np.rot90(bin_img_bool, k=2)
                image_buffer = cmds.prepare_image_data_buffer(bin_img_bool)
                result = asyncio.run(run_ble(image_buffer, device=device or None, intensity=intensity))
            finally:
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

            if result is False:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "error": "Printer failed. Check power/connection and server logs."})
                return

            self._send_json(HTTPStatus.OK, {"ok": True, "message": "Print job sent"})
        except Exception as e:
            logger.exception("Print failed")
            self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "error": str(e)})

    def log_message(self, fmt, *args):
        logger.info("%s - %s", self.address_string(), fmt % args)


def main():
    parser = argparse.ArgumentParser(description="Photo booth web UI for MXW01 cat printer")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--log-level", default="info", choices=["debug", "info", "warn", "error"])
    args = parser.parse_args()

    configure_logger(getattr(logging, args.log_level.upper()))
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    logger.info(f"Photo booth running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
