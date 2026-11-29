"""将单项验证的演示、跟练、复测和运行源码交付到同一目录。"""
from html import escape
import re
from shutil import copy2
from zipfile import ZipFile, ZIP_DEFLATED
import json
from catalog import ROOT

LESSONS = json.loads((ROOT / "lessons.json").read_text(encoding="utf-8"))

def render_page(menu, title, content, script=None):
    name = escape(menu["name"])
    links = [("index.html","成品演示"),("tutorial.html","跟练教程"),("validation.html","功能验证")]
    nav = "".join(f'<a href="{url}"'+(' aria-current="page"' if label==title else '')+f'>{label}</a>' for url,label in links)
    js = f'<script type="module" src="{script}"></script>' if script else ""
    return f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{name} · {title}</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="lab.css"></head><body>
<header><strong>{name}</strong><!--host--><a href="../../index.html">返回门户</a><a href="../../prototype/{menu["page"]}">查看原型</a><!--endhost--></header>
<main><nav class="subnav">{nav}<!--host--><a href="../downloads/{menu["key"]}-source.zip" download>下载完整子项目</a><!--endhost--></nav>
<p class="muted">{escape(menu["group"])} · 模拟数据</p><h1>{name}</h1>{content}</main>{js}</body></html>'''

def publish(target, menu, outcome):
    key=menu["key"]
    folder=target/key
    (folder/"common").mkdir(parents=True,exist_ok=True)
    copy2(ROOT/"common/rules.mjs",folder/"common/rules.mjs")
    copy2(ROOT/"modules"/(key+".mjs"),folder/"model.mjs")
    for name in ("style.css","lab.css"):
        copy2(target/name,folder/name)
    for name in ("demo-view.mjs","workbench.mjs","start.py","verify_flow.py"):
        copy2(ROOT/name,folder/name)
    spec=outcome["spec"]
    examples=outcome["examples"]
    demo=f'''<p>{escape(spec["question"])}</p><section class="toolbar"><label>演示场景 <select id="scenario"></select></label>
    <strong id="verdict" aria-live="polite"></strong><a id="practice">用此样本跟练复测</a></section>
    <div class="grid metric-cards" id="facts"></div><section><h2>判断依据</h2><p>{escape(spec["basis"])}</p><p>{escape(spec["action"])}</p></section>
    <h2>本次输入</h2><div id="inputs" class="input-grid"></div>'''
    lesson=LESSONS[key]
    steps=[]
    for i, sample in enumerate(examples):
        expected="、".join(f'{k}为 {v}' for k,v in sample["actual"]["facts"].items())
        steps.append(f'<tr><td><a href="index.html?case={i}">{escape(sample["name"])}</a></td><td>{escape(sample["status"])}</td><td>{escape(expected)}</td></tr>')
    tutorial=f'''<p>{escape(spec["question"])}</p><section><h2>准备模拟数据</h2><p>从<a href="samples.json" download>场景数据</a>取第一组作为对照。逐笔输入使用 {escape("、".join(spec["base"]))}。</p>
    <h2>跟着算一次</h2><p>{escape(lesson)}</p><a href="index.html?case=1">打开第二个场景看结果</a></section>
    <section><h2>逐个核对场景</h2><p>{escape(spec["basis"])}</p><div class="scroll"><table><thead><tr><th>点击回放</th><th>预期判断</th><th>复算结果</th></tr></thead><tbody>{"".join(steps)}</tbody></table></div></section>
    <section><h2>动手验证与交接</h2><ol><li>进入<a href="validation.html?case=1">功能验证</a>，用上表第二个场景对照输入并重算。</li><li>{escape(spec["action"])} 填写依据并记录复核。</li>
    <li>切换到表中预期通过的场景并复测，核对指标后归档、导出前后证据。</li>
    <li>解压本项目，运行 <code>python start.py</code> 复现页面；运行 <code>node verify.mjs</code> 对照每个预期值。要从网页操作一直验到归档下载，在装有 Edge 的电脑执行 <code>uv run --with playwright python verify_flow.py</code>。开发可在 model.mjs 调整口径并复跑反例。</li></ol></section>'''
    validation='<p>'+escape(spec["question"])+'</p>'+(ROOT/"validation-panel.html").read_text(encoding="utf-8")
    for filename,title,body,script in [
        ("index.html","成品演示",demo,"demo-view.mjs"),("tutorial.html","跟练教程",tutorial,None),
        ("validation.html","功能验证",validation,"validation.mjs")]:
        (folder/filename).write_text(render_page(menu,title,body,script),encoding="utf-8")
    (folder/"validation.mjs").write_text("import * as model from './model.mjs'\nimport {lab} from './workbench.mjs'\nlab("+json.dumps(menu,ensure_ascii=False)+",model)\n",encoding="utf-8")
    (folder/"verify.mjs").write_text("""import * as model from './model.mjs'
import {cases} from './common/rules.mjs'
const results=cases(model)
for(const r of results) console.log(r.passed?'PASS':'FAIL',r.name,r.actual)
if(results.some(r=>!r.passed))process.exitCode=1
""",encoding="utf-8")
    (folder/"samples.json").write_text(json.dumps([{"场景":s["name"],"输入":s["input"],"预期":s["status"]} for s in examples],ensure_ascii=False,indent=2),encoding="utf-8")
    readme = f"""# {menu["name"]}

{spec["question"]}

## 跟练

在本目录运行 `python start.py`，打开终端显示的地址。进入成品演示，切换模拟场景，再打开跟练教程核对判断。

{lesson}

{spec["basis"]}

{spec["action"]}

在功能验证页记录依据，先用待处理或资料不足的输入复测，再换成通过样本复测。归档时当前输入应与最近一次通过的复测一致。刷新后导出证据，核对复核前输入、每次复测和归档状态。

## 代码复验

在解压目录运行以下命令。第一条使用 Node.js 22 或更新版本，比对 model.mjs 中的规则与预期。第二条由 uv 准备 Python 3.12 和 Playwright，启动本项目并用新的浏览器会话操作到归档，最后读回下载文件。需要本机 Edge，或用 BROWSER_EXE 指定 Chromium；首次准备 Python 依赖需要联网。

```powershell
node verify.mjs
uv run --python 3.12 --with playwright python verify_flow.py
```

samples.json 提供模拟输入和预期状态。脚本以非零退出码报告失败。验收范围为本页业务问题及其模拟复核流程。
"""
    (folder/"README.md").write_text(readme, encoding="utf-8")
    with ZipFile(target/"downloads"/f"{key}-source.zip","w",ZIP_DEFLATED) as archive:
        for path in sorted(folder.rglob("*")):
            if path.is_file():
                rel=path.relative_to(folder).as_posix()
                if path.suffix==".html":
                    archive.writestr(rel,re.sub("<!--host-->.*?<!--endhost-->","",path.read_text(encoding="utf-8"),flags=re.S))
                else:
                    archive.write(path,rel)
