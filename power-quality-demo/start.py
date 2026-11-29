"""启动供电损耗与电能质量关联演示，或仅生成可下载的独立源码包。"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent


def package(source=ROOT, output=None):
    destination = output or source / "downloads" / "power-quality-source.zip"
    destination.parent.mkdir(exist_ok=True, parents=True)
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        for path in sorted(source.iterdir()):
            if path.is_file() and path.suffix in {".mjs", ".css", ".html", ".py", ".md"}:
                archive.write(path, path.name)
        # 在门户构建时附上真实浏览器验收脚本，解压后可独立复验。
        if not (source / "verify_flow.py").exists():
            flow = source.parent / "menu-labs/verify_flow.py"
            if flow.is_file():
                archive.write(flow, "verify_flow.py")
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package-only", action="store_true")
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    print(package(), flush=True)
    if not args.package_only:
        SimpleHTTPRequestHandler.extensions_map[".mjs"] = "text/javascript"
        handler = partial(SimpleHTTPRequestHandler, directory=ROOT)
        with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
            print(f"打开 http://127.0.0.1:{server.server_port}/", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
