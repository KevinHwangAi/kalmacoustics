#!/usr/bin/env python3
"""
KalmSpace Local Development Server (Default Port: 3008)
Features:
  1. Process Supervisor Auto-Restart: Watches dev_server.py itself and restarts automatically on change.
  2. Browser Live-Reload: Watches .html / .css / .js / .json files and auto-refreshes connected browser tabs.
  3. HTTP Range (206 Partial Content) Streaming: Required by Chrome/Safari HTML5 <video> for instant .mp4 playback & seeking.
"""
import argparse
import http.server
import json
import mimetypes
import os
import re
import signal
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

SUPABASE_URL = "https://wbhtriawmyermoecktst.supabase.co"
SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Wsjf_pC94cHV5WHWzEndxg_upyVCSRm"

WEB_ROOT = os.path.dirname(os.path.abspath(__file__))
WATCH_EXTENSIONS = {".html", ".css", ".js", ".json", ".svg"}

LIVERELOAD_SNIPPET = b"""
<!-- KalmSpace Auto-Reload Dev Hook -->
<script>
(function() {
  let lastVersion = null;
  async function poll() {
    try {
      const res = await fetch('/__livereload_version', { cache: 'no-store' });
      if (res.ok) {
        const ver = await res.text();
        if (lastVersion !== null && ver !== lastVersion) {
          console.log('[KalmSpace Hot-Reload] Change detected, reloading...');
          window.location.reload();
          return;
        }
        lastVersion = ver;
      }
    } catch (_) {}
    setTimeout(poll, 900);
  }
  poll();
})();
</script>
"""


def compute_workspace_version(root_dir: str) -> str:
    latest_mtime = 0.0
    file_count = 0
    for dirpath, dirnames, filenames in os.walk(root_dir):
        dirnames[:] = [d for d in dirnames if not d.startswith(".")]
        for fname in filenames:
            ext = os.path.splitext(fname)[1].lower()
            if ext in WATCH_EXTENSIONS:
                file_count += 1
                full = os.path.join(dirpath, fname)
                try:
                    m = os.path.getmtime(full)
                    if m > latest_mtime:
                        latest_mtime = m
                except OSError:
                    pass
    return f"{file_count}:{latest_mtime:.6f}"


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class RangeAndLiveReloadHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_ROOT, **kwargs)

    def log_message(self, fmt, *args):
        if len(args) > 0 and ("/__livereload_version" in str(args[0]) or "/api/track" in str(args[0])):
            return
        try:
            super().log_message(fmt, *args)
        except OSError:
            pass

    def do_POST(self):
        if not self.path.startswith("/api/track"):
            self.send_response(404)
            self.end_headers()
            return

        length = int(self.headers.get("Content-Length", "0") or "0")
        raw_body = self.rfile.read(min(length, 65536)) if length > 0 else b"{}"
        try:
            body = json.loads(raw_body.decode("utf-8"))
        except Exception:
            body = {}

        xff = self.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        client_ip = xff or (self.client_address[0] if self.client_address else "127.0.0.1")
        is_local = client_ip in ("127.0.0.1", "::1", "localhost")

        row = {
            "visitor_id": str(body.get("visitor_id") or "")[:64],
            "ip_address": f"{client_ip} (本地测试)" if is_local else client_ip[:80],
            "country": str(body.get("country") or ("本地环境 (Local)" if is_local else ""))[:80],
            "city": str(body.get("city") or ("Localhost" if is_local else ""))[:80],
            "device_type": str(body.get("device_type") or "")[:60],
            "source_label": str(body.get("source_label") or "直接访问")[:120],
            "referrer_url": str(body.get("referrer_url") or "")[:1900],
            "page_path": str(body.get("page_path") or "/")[:480],
            "event_type": str(body.get("event_type") or "page_view")[:50],
            "target_code": str(body.get("target_code") or "")[:180],
            "is_admin_device": bool(body.get("is_admin_device")),
        }

        resp_payload = {
            "ok": True,
            "ip": row["ip_address"],
            "country": row["country"],
            "city": row["city"],
        }
        status_code = 200
        try:
            req = urllib.request.Request(
                f"{SUPABASE_URL}/rest/v1/visitor_logs",
                data=json.dumps(row).encode("utf-8"),
                method="POST",
                headers={
                    "apikey": SUPABASE_PUBLISHABLE_KEY,
                    "Content-Type": "application/json",
                    "Prefer": "return=minimal",
                },
            )
            with urllib.request.urlopen(req, timeout=4) as _:
                pass
        except urllib.error.HTTPError as e:
            status_code = 202
            resp_payload["ok"] = False
            resp_payload["status"] = e.code
        except Exception as e:
            status_code = 202
            resp_payload["ok"] = False
            resp_payload["network_fallback"] = True
            resp_payload["error"] = str(e)[:160]

        out = json.dumps(resp_payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def do_GET(self):
        if self.path.startswith("/__livereload_version"):
            ver = compute_workspace_version(WEB_ROOT).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(ver)))
            self.end_headers()
            self.wfile.write(ver)
            return

        if self.path.startswith("/api/ip-intel"):
            qs = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            raw_ip = (qs.get("ip", [""])[0] or "").strip()
            clean_ip = re.sub(r"\(.*?\)", "", raw_ip).strip().split(",")[0].strip()
            is_local = (
                not clean_ip
                or clean_ip in ("127.0.0.1", "::1", "localhost")
                or clean_ip.startswith(("192.168.", "10."))
                or "本地" in raw_ip
            )
            if is_local:
                payload = {
                    "ok": True,
                    "ip": clean_ip or "127.0.0.1",
                    "isLocal": True,
                    "org": "本地开发环境 / 内网地址",
                    "isp": "Local Loopback",
                    "asn": "",
                    "domain": "",
                    "networkType": "local",
                }
                status_code = 200
            else:
                payload = {"ok": False, "ip": clean_ip, "fallbackClient": True}
                status_code = 202
                try:
                    req = urllib.request.Request(
                        f"https://ipwho.is/{urllib.parse.quote(clean_ip)}",
                        headers={"Accept": "application/json", "User-Agent": "KalmAcoustics-Dev/1.0"},
                    )
                    with urllib.request.urlopen(req, timeout=4) as r:
                        d = json.loads(r.read().decode("utf-8"))
                        if d and d.get("success") is not False:
                            conn = d.get("connection") or {}
                            org = str(conn.get("org") or "").strip()
                            isp = str(conn.get("isp") or "").strip()
                            domain = str(conn.get("domain") or "").strip()
                            payload = {
                                "ok": True,
                                "ip": clean_ip,
                                "org": org or isp or "未公开注册机构",
                                "isp": isp or org or "",
                                "asn": f"AS{conn.get('asn')}" if conn.get("asn") else "",
                                "domain": domain,
                                "country": d.get("country") or "",
                                "city": d.get("city") or "",
                                "networkType": "corporate" if (org and org.lower() != isp.lower()) else "isp",
                            }
                            status_code = 200
                except Exception:
                    pass
            out = json.dumps(payload).encode("utf-8")
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)
            return

        path = self.translate_path(self.path)
        if os.path.isdir(path):
            parts = urllib.parse.urlsplit(self.path)
            if not parts.path.endswith("/"):
                new_url = urllib.parse.urlunsplit(
                    (parts[0], parts[1], parts[2] + "/", parts[3], parts[4])
                )
                self.send_response(301)
                self.send_header("Location", new_url)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            index_candidate = os.path.join(path, "index.html")
            if os.path.exists(index_candidate):
                path = index_candidate

        if not os.path.isfile(path):
            super().do_GET()
            return

        ext = os.path.splitext(path)[1].lower()
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if ext == ".js":
            ctype = "application/javascript; charset=utf-8"
        elif ext == ".css":
            ctype = "text/css; charset=utf-8"

        # Inject Live-Reload hook into HTML pages
        if ext == ".html":
            with open(path, "rb") as f:
                raw = f.read()
            if b"</body>" in raw:
                body = raw.replace(b"</body>", LIVERELOAD_SNIPPET + b"</body>", 1)
            else:
                body = raw + LIVERELOAD_SNIPPET
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # Support HTTP Byte-Range Requests for smooth MP4 / PDF streaming
        file_size = os.path.getsize(path)
        range_header = self.headers.get("Range")
        if range_header:
            m = re.match(r"bytes=(\d+)-(\d*)", range_header)
            if m:
                start = int(m.group(1))
                end = int(m.group(2)) if m.group(2) else file_size - 1
                end = min(end, file_size - 1)
                if start <= end < file_size:
                    length = end - start + 1
                    self.send_response(206)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
                    self.send_header("Content-Length", str(length))
                    self.end_headers()
                    with open(path, "rb") as f:
                        f.seek(start)
                        remaining = length
                        while remaining > 0:
                            chunk = f.read(min(65536, remaining))
                            if not chunk:
                                break
                            try:
                                self.wfile.write(chunk)
                            except (BrokenPipeError, ConnectionResetError):
                                break
                            remaining -= len(chunk)
                    return

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Content-Length", str(file_size))
        self.end_headers()
        with open(path, "rb") as f:
            while True:
                chunk = f.read(65536)
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    break


def run_worker(host: str, port: int):
    parent_pid = os.getppid()

    def _watch_parent():
        while True:
            time.sleep(1.5)
            if os.getppid() != parent_pid:
                os._exit(0)

    threading.Thread(target=_watch_parent, daemon=True).start()
    server = ThreadedHTTPServer((host, port), RangeAndLiveReloadHandler)
    print(f"[KalmSpace Server] Running on http://localhost:{port} (Live-Reload + Range Video Enabled)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


def run_supervisor(host: str, port: int):
    script_path = os.path.abspath(__file__)
    last_mtime = os.path.getmtime(script_path)
    cmd = [sys.executable, script_path, "--worker", "--host", host, "--port", str(port)]
    proc = subprocess.Popen(cmd)

    def _shutdown(signum, _frame):
        proc.terminate()
        sys.exit(0)

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)
    print(f"[KalmSpace Supervisor] Watching {script_path} for auto-restart...", flush=True)
    try:
        while True:
            time.sleep(1.0)
            try:
                cur_mtime = os.path.getmtime(script_path)
            except OSError:
                cur_mtime = last_mtime
            if cur_mtime != last_mtime:
                print("[KalmSpace Supervisor] Server script modified -> Auto-restarting server...", flush=True)
                last_mtime = cur_mtime
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                proc = subprocess.Popen(cmd)
            elif proc.poll() is not None:
                print("[KalmSpace Supervisor] Worker exited -> Auto-restarting...", flush=True)
                proc = subprocess.Popen(cmd)
    except KeyboardInterrupt:
        proc.terminate()


def main():
    parser = argparse.ArgumentParser(description="KalmSpace Hot-Reload B2B Web Dev Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3008)
    parser.add_argument("--worker", action="store_true")
    args = parser.parse_args()

    if args.worker:
        run_worker(args.host, args.port)
    else:
        run_supervisor(args.host, args.port)


if __name__ == "__main__":
    main()
