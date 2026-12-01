"""将门户、原型及本地验证项目合成一份静态站点。"""

import argparse
import json
from html import escape
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copy2, copytree, ignore_patterns
from subprocess import run
from sys import executable

PORTAL = Path(__file__).resolve().parent
WORKSPACE = PORTAL.parent
OUTPUT = PORTAL / "dist"
PROTOTYPE = WORKSPACE / "nocc" / "原型" / "CarbonEnergyManagement"
FORECAST = WORKSPACE / "forecast-demo"
DIAGNOSIS = WORKSPACE / "diagnosis-demo"
SAVINGS = WORKSPACE / "savings-demo"
HEALTH = WORKSPACE / "health-demo"
POWER_QUALITY = WORKSPACE / "power-quality-demo"
MENU_LABS = WORKSPACE / "menu-labs"
PACKAGED_MODULES = (DIAGNOSIS, SAVINGS, HEALTH, POWER_QUALITY)


def build():
    for module in PACKAGED_MODULES:
        run([executable, str(module / "start.py"), "--package-only"], check=True)
    for required in [PROTOTYPE / "prototype/net-overview.html", PROTOTYPE / "artifacts/net-overview.png", FORECAST / "index.html"]:
        if not required.is_file():
            raise SystemExit(f"找不到入口或预览图：{required}")

    OUTPUT.mkdir(exist_ok=True)
    copy2(PORTAL / "子系统验收说明.md", OUTPUT / "子系统验收说明.md")
    copytree(PORTAL / "assets", OUTPUT / "assets", dirs_exist_ok=True)
    copy2(PROTOTYPE / "artifacts/net-overview.png", OUTPUT / "assets/net-overview.png")
    copytree(PROTOTYPE / "prototype", OUTPUT / "prototype", dirs_exist_ok=True,
             ignore=ignore_patterns("*.py", "__pycache__", ".git*"))
    copytree(FORECAST, OUTPUT / "forecast-demo", dirs_exist_ok=True,
             ignore=ignore_patterns(".git*", ".venv", "__pycache__", "*.pyc"))
    for module in PACKAGED_MODULES:
        copytree(module, OUTPUT / module.name, dirs_exist_ok=True,
                 ignore=ignore_patterns(".git*", "__pycache__", "*.pyc", "output"))
    run([executable, str(MENU_LABS / "build.py"), str(OUTPUT / MENU_LABS.name)], check=True)
    entries = json.loads((OUTPUT / "menu-labs/catalog.json").read_text(encoding="utf-8"))
    groups = {}
    for item in entries:
        url = item["url"].removeprefix("../") if item["url"].startswith("../") else "menu-labs/" + item["url"]
        description = f'<span>{escape(item["question"])}</span>' if item["question"] else ""
        groups.setdefault(item["group"], []).append(
            f'<a href="{escape(url)}"><b>{escape(item["name"])}</b>{description}</a>')
    blocks = [f'<section><h3>{escape(group)}</h3><div class="system-links">{"".join(cards)}</div></section>'
              for group, cards in groups.items()]
    template = (PORTAL / "index.html").read_text(encoding="utf-8")
    (OUTPUT / "index.html").write_text(template.replace("<!-- subsystem entries -->", "\n".join(blocks)), encoding="utf-8")
    print(f"门户已生成：{OUTPUT / 'index.html'}", flush=True)


def serve(host, port):
    SimpleHTTPRequestHandler.extensions_map[".mjs"] = "text/javascript"
    handler = partial(SimpleHTTPRequestHandler, directory=OUTPUT)
    with ThreadingHTTPServer((host, port), handler) as server:
        print(f"预览地址 http://{host}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serve", action="store_true", help="生成后启动本地预览")
    parser.add_argument("--host", default="127.0.0.1", help="预览监听地址，默认仅本机访问")
    parser.add_argument("--port", type=int, default=0, help="本地端口，默认自动选择空闲端口")
    args = parser.parse_args()
    build()
    if args.serve:
        serve(args.host, args.port)


if __name__ == "__main__":
    main()
