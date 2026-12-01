# 深圳地铁能源管理门户

门户首页按 8 个业务模块挂载原型业务入口及独立验证子系统，并保留原型平台与搜索目录。新增的 29 个子系统各有独立入口、成品演示、跟练教程、功能验证和可离线启动的源码包。

| 入口 | 页面 |
|---|---|
| 原型平台 | `prototype/net-overview.html` |
| 负荷预测与建议业务原型（监测、处置、规则与计划、模型） | `prototype/bigdata.html` |
| 负荷预测验证 | `forecast-demo/index.html` |
| 用能异常诊断验证 | `diagnosis-demo/index.html` |
| 节能评估与成效 | `savings-demo/index.html` |
| 设备健康预测 | `health-demo/index.html` |
| 供电损耗与电能质量关联 | `power-quality-demo/index.html` |
| 子菜单验证目录 | `menu-labs/index.html` |
| 执行顺序与逐项验收记录 | [任务计划.md](任务计划.md) |
| 跟练示例与各子系统的验收范围 | [子系统验收说明](子系统验收说明.md) |

## 启动

从 Git 检出工作区后，在仓库根目录运行 `git submodule update --init --recursive`，取得门户构建所需的原型页面和预览图。

在 `metro-portal` 目录运行 `python build.py --serve --port 65472`，打开终端打印的本地地址。构建使用 Python 标准库和 Node.js 22 或更高版本，校验实验时无需安装 JS 依赖。按 Ctrl+C 结束预览。

分享给内网同事时，运行 `python build.py --serve --host 192.168.78.17 --port 65472`，将 `192.168.78.17` 换成运行电脑的内网 IP，并分享终端打印的地址。防火墙需要允许同事的来源网段访问该 TCP 端口。

脚本把原型和验证项目合并到 `dist/`，逐项运行 Node.js 校验并生成源码包。负荷预测训练可单独按其训练工具包说明复验。更新模块后，重新执行 `python build.py` 即可更新当前预览。

整个 `dist/` 可放入普通静态服务器。入口使用相对路径，因此可部署在主域名下或放在其他站点的子目录。门户和预测报告不需要后端服务。原型的图表和三维场景沿用原项目的 CDN 依赖。真正的模型训练按预测模块说明在本机运行。

## 独立闭环复验

产品评审可从“数据质量看板”的四时段案例开始，亲自检查一次失败复测和一次通过复测。场景步骤、归档证据和验收边界见[子系统验收说明](子系统验收说明.md)。构建时会更新任务计划，整包复验完成后才会更新独立闭环验收记录。

门户运行在 65472 端口时，在工作区根目录执行：

```powershell
uv run --python 3.12 --with playwright python menu-labs/verify_packages.py
```

验收机需要 Node.js 22+、uv 和 Edge。也可将 BROWSER_EXE 指向本机 Chromium 可执行文件。首次运行由 uv 准备 Python 依赖。脚本逐个下载本地门户提供的源码包，解压到空目录。负荷预测包重新造数、训练、回测并检查建议和报告。其他 33 项先执行 Node.js 检查，再启动各自的服务，用新的浏览器会话操作、刷新并校验实际下载的结果。出现失败时进程返回非零。结果保存在本目录的 [独立闭环验收.json](独立闭环验收.json)，含运行时间和通过包的 SHA-256。

单项复验时，在解压后的项目根目录执行 `node verify.mjs`，再执行 `uv run --python 3.12 --with playwright python verify_flow.py`。负荷预测包使用 `uv run --python 3.12 --with-requirements requirements.txt python verify.py`。

## 添加验证入口

新增子菜单的规则文件放入 `../menu-labs/modules/`，文件名对应原型菜单标识。在 `../menu-labs/lessons.json` 写入该业务的手算或流程推演示例。构建会生成独立页面、挂载首页、打包源码并更新任务计划。解压单项源码包后运行 `python start.py` 浏览整套页面，运行 `node verify.mjs` 复验场景。
