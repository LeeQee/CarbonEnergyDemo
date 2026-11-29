"""从可信的本地门户下载交付包，逐个解压验收。运行 uv run --python 3.12 --with playwright python menu-labs/verify_packages.py。"""
import argparse
from datetime import datetime
import hashlib
import importlib.util
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from verify_flow import launch
from catalog import EXISTING, menus

PORTAL = Path(__file__).resolve().parents[1]/"metro-portal"
def command(args, folder):
    p=subprocess.run(args,cwd=folder,encoding="utf-8",errors="replace",capture_output=True,
                     timeout=600,env={**os.environ,"PYTHONUTF8":"1","PYTHONIOENCODING":"utf-8"})
    if p.returncode:
        raise RuntimeError((p.stderr or p.stdout)[-1500:])
    return p.stdout


def verify(browser, item, base):
    key=item["key"]
    slug=EXISTING.get(key)
    source=(f"{slug}/downloads/{slug.removesuffix('-demo')}-source.zip" if slug
            else f"menu-labs/downloads/{key}-source.zip")
    if key=="bigdata":
        source="forecast-demo/downloads/forecast-training-kit.zip"
    with urlopen(base+source,timeout=10) as response:
        data=response.read()
    with tempfile.TemporaryDirectory() as temp:
        folder=Path(temp)
        with ZipFile(BytesIO(data)) as z:
            z.extractall(folder)
        if key=="bigdata":
            folder=folder/"forecast-training-kit"
            command(["uv","run","--python","3.12","--with-requirements","requirements.txt","python","verify.py"],folder)
            detail="造数、训练、独立日期回测、96 点预测、两类削峰结论、导出文件"
        else:
            command(["node","verify.mjs"],folder)
            if not (folder/"verify_flow.py").is_file():
                raise RuntimeError("下载包缺少闭环测试脚本")
            test_spec=importlib.util.spec_from_file_location("package_flow",folder/"verify_flow.py")
            tests=importlib.util.module_from_spec(test_spec)
            test_spec.loader.exec_module(tests)
            detail=tests.browser_check(browser,folder)
    return detail,hashlib.sha256(data).hexdigest()


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=65472)
    args=parser.parse_args()
    entries=[]
    failed=0
    with sync_playwright() as runtime:
        browser=launch(runtime)
        for item in menus():
            try:
                detail,digest=verify(browser,item,f"http://127.0.0.1:{args.port}/")
                status="通过"
            except Exception as error:
                detail=str(error)
                digest=""
                status="失败"
                failed+=1
            entries.append(dict(menu=item["name"],key=item["key"],status=status,scope=detail,sha256=digest))
            print(status,item["name"],detail,flush=True)
        browser.close()
    report={"checkedAt":datetime.now().astimezone().isoformat(),"passed":len(entries)-failed,"failed":failed,"items":entries}
    (PORTAL/"独立闭环验收.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    raise SystemExit(bool(failed))
