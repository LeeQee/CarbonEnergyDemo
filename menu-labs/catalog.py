"""从原型侧栏读取交付边界、顺序与页面文件。"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
PROTOTYPE = ROOT.parent / "nocc/原型/CarbonEnergyManagement/prototype"
EXISTING = {"bigdata": "forecast-demo", "diagnosis": "diagnosis-demo",
            "saving-effect": "savings-demo", "device-health": "health-demo",
            "power-quality": "power-quality-demo"}

def menus():
    source = (PROTOTYPE / "assets/app.js").read_text(encoding="utf-8")
    tree = source.split("var NAV_TREE = [", 1)[1].split("\n  ];", 1)[0]
    group = None
    items = []
    for line in tree.splitlines():
        heading = re.search(r'group: "([^"]+)"', line)
        if heading:
            group = heading[1]
        item = re.search(r'key: "([^"]+)", label: "([^"]+)".*?href: "([^"]+)"', line)
        if item:
            key, name, page = item.groups()
            if not (PROTOTYPE / page.partition("?")[0]).is_file():
                raise ValueError(page)
            items.append(dict(key=key, name=name, group=group, page=page))
    if not items or len({m["key"] for m in items}) != len(items):
        raise ValueError("菜单重复或清单为空")
    return items
