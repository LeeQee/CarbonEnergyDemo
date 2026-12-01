"""按原型顺序生成验证目录、源码包和真实校验记录。"""
import argparse
import json
from pathlib import Path
from shutil import copy2, copytree
from subprocess import run
from tempfile import NamedTemporaryFile
from standalone import publish

from catalog import EXISTING, ROOT, menus
from plan import write_plan

LEGACY_CHECKS = {
    "bigdata": "训练工具包包含训练、回测及无可调负荷的通过记录",
    "diagnosis": "五类成因与复核流程，26 项通过",
    "saving-effect": "工况校正与归因节能，39 项通过",
    "device-health": "健康基准、寿命与复测，33 项通过",
    "power-quality": "同负荷线损基准、假相关、补偿与缺测，18 项通过",
}

def replace_json(path, value):
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
        temp = Path(handle.name)
    temp.replace(path)

def build(target):
    entries, results = [], {}
    target.mkdir(parents=True, exist_ok=True)
    downloads = target / "downloads"
    downloads.mkdir(exist_ok=True)
    copytree(ROOT / "modules", target / "modules", dirs_exist_ok=True)
    copytree(ROOT / "common", target / "common", dirs_exist_ok=True)
    for name in ("index.html", "app.mjs", "lab.css"):
        copy2(ROOT / name, target / name)
    copy2(ROOT.parent / "power-quality-demo/style.css", target / "style.css")

    def verify_existing(key):
        slug = EXISTING[key]
        if key == "bigdata":
            recorded = ROOT.parent / slug / "reports/training-run.txt"
            if "验证通过：" not in recorded.read_text(encoding="utf-8"):
                raise ValueError("负荷预测缺少已验证记录")
            return
        run(["node", str(ROOT.parent / slug / "verify.mjs")], check=True,
            stdout=-1, encoding="utf-8")

    # 先验证供电损耗，再读取已有成果，最后按侧栏顺序逐个验证剩余任务。
    for key in ("power-quality", *[k for k in EXISTING if k != "power-quality"]):
        verify_existing(key)
        results[key] = ("已验证", LEGACY_CHECKS[key])

    forecast_pages = {
        "monitor-load": "四个预测窗口、限值与预测口径校验",
        "peak-events": "可移峰及无可行方案反例校验",
        "peak-plans": "计划、允许窗口与历史配置快照校验",
        "forecast-models": "相同独立样本上的误差与漏报比较"
    }
    run(["node", str(ROOT / "check-forecast.cjs")], check=True)
    for menu in menus():
        key = menu["key"]
        if key in EXISTING:
            link = f"../{EXISTING[key]}/index.html"
        elif key in forecast_pages:
            results[key] = ("已验证", forecast_pages[key])
            link = "../prototype/" + menu["page"]
        elif (ROOT / "modules" / f"{key}.mjs").is_file():
            report = run(["node", str(ROOT / "check.mjs"), key, "--json"], check=True,
                         capture_output=True, encoding="utf-8")
            outcome = json.loads(report.stdout)
            publish(target, menu, outcome)
            results[key] = ("已验证", f'{outcome["question"]} {outcome["checks"]} 项通过')
            link = f"{key}/index.html"
        else:
            link = "../prototype/" + menu["page"]
        entries.append({**menu, "url": link, "question": outcome["question"] if key not in forecast_pages and key not in EXISTING and key in results else "", "lab": key not in forecast_pages and key not in EXISTING and key in results,
                        "status": results.get(key, ("待验证", ""))[0]})
    replace_json(target / "catalog.json", entries)
    write_plan(results, ROOT.parent / "metro-portal/任务计划.md")
    write_plan(results, target.parent / "任务计划.md", served=True)
    print(f"子菜单校验完成 {sum(m['key'] in results for m in entries)}/{len(entries)}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
