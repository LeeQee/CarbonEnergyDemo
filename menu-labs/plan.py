"""根据真实菜单和本地运行记录生成可交接的任务表。"""
from catalog import EXISTING, menus

def write_plan(results, path, *, served=False):
    items = menus()
    results = {m["key"]: results[m["key"]] for m in items if m["key"] in results}
    todo = [m for m in items if m["key"] not in EXISTING]
    text = ["# 原型子菜单验证任务计划与完成记录", "",
            "范围取自原型 assets/app.js 的 NAV_TREE，合并线网与线路层级。详情页、新增编辑页为菜单内流程。每项均保留原型成品入口，完成标记指本地最小功能验证。", "",
            f"共 {len(items)} 个子菜单。接手时已有 4 项，优先完成供电损耗后余 {len(todo)} 项。后续按侧栏自上而下执行。当前已验证 {len(results)} 项，剩余 {len(items)-len(results)} 项。", "",
            "## 逐项执行与验收约束", "",
            "每行记录该菜单的规则或训练验证。独立源码包的闭环验收另行执行，按本次下载包核对结果。跟练步骤和各类子系统的证据要求见[子系统验收说明](子系统验收说明.md)。", "",
            "1. 对照菜单、页面规格和业务对象，写明这个实验回答的问题与本次覆盖范围。",
            "2. 列出输入、单位、时间窗、统计边界和数据来源。提供可以复现的正常、业务反例及缺失数据。",
            "3. 计量和流程采用可手算的公式或状态规则；基准或预测任务分开训练与检验。逐步解释判断、依据与可能误判。",
            "4. 从门户首页进入独立子系统。负荷预测重跑训练、回测和建议输出。带复核流程的菜单重算样本、登记依据、复测并导出结果。29 项共享跟练页面要求归档时的输入与最近通过的复测一致。",
            "5. 开发人员可取源码离线运行，测试须比较实际结果与预期。至少覆盖正常、异常和数据不足。通过后才登记命令及结果。",
            "6. 原型是完整交互示意，验证实验聚焦表内业务问题。真实现场投用另需接入、校准、权限和独立验收。", "",
            "## 任务顺序与记录", "",
            "|原型序号|执行批次|模块|子菜单|本次验证与验收记录|状态|", "|---:|---|---|---|---|---|"]
    pending = 0
    for i, m in enumerate(items,1):
        k=m["key"]
        if k not in EXISTING:
            pending+=1
            order=f"后续 {pending:02d}"
        else:
            order="优先" if k=="power-quality" else "已有"
        label, detail=results.get(k,("待执行","等待顺序验收"))
        if served:
            target=EXISTING[k]+"/index.html" if k in EXISTING else "menu-labs/"+k+"/index.html"
        else:
            target="../"+EXISTING[k]+"/index.html" if k in EXISTING else "dist/menu-labs/"+k+"/index.html"
        if m["page"].startswith("bigdata.html"):
            target = ("prototype/" if served else "dist/prototype/") + m["page"]
        text.append(f'|{i}|{order}|{m["group"]}|[{m["name"]}]({target})|{detail}|{label}|')
    text.extend(["", "## 复现与交接", "", "在工作区运行 `python metro-portal/build.py --serve --port 65472`。打开门户的子菜单验证目录，可访问每项实验、跟练和源码。新增菜单以后重新构建即可发现待办。", "", "按菜单单独复验可在其下载包中运行 `node verify.mjs`；负荷预测使用 Python 训练工具包。29 个新增子系统的完整源码包可用 python start.py 独立启动，内含演示、教程、复核页面、模拟数据和验证脚本。", ""])
    path.write_text("\n".join(text),encoding="utf-8")
