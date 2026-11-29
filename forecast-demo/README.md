# 负荷预测与削峰建议模块

入口是 `index.html`。解压后可以直接打开，报告、教程和下载链接都使用模块内相对路径。浏览成品无需启动 Python 或安装依赖。最小模型验证在下载后的本地 Python 3.12 环境中运行。

| 内容 | 模块内路径 |
|---|---|
| 模块首页 | `index.html` |
| 24 小时预测与削峰建议 | `reports/forecast/forecast.html` |
| 回测成绩单 | `reports/evaluation.html` |
| 网页跟练教程 | `tutorial.html` |
| 训练验证入口 | `validation.html` |
| 可单独下载的训练项目 | `downloads/forecast-training-kit.zip` |
| 训练源代码 | `training/` |
| 合成历史数据 | `downloads/metro-history.csv` |

## 接入门户

把整个 `forecast-demo/` 目录放到门户的静态资源目录，门户卡片链接写成 `./forecast-demo/index.html`。例如，如果门户部署在 `https://example.com/portal/`，入口就会是 `/portal/forecast-demo/index.html`。目录需要整体移动，以便曲线、CSV、代码 ZIP 等相对引用随模块一同工作。

模块的名称、简介和入口也记录在 `module.json`，可作为将来门户配置卡片时的参考。门户的系统原型入口和后续模块可各自使用独立目录。

## 本地训练验证

从「最小训练验证」下载代码 ZIP，在新目录解压。按其中 `README.md` 创建虚拟环境，再执行 `verify.py`，自动走完造数、训练、回测、生成预测及建议，并验证输出文件和关键计算。也可以按网页教程每步单独运行。代码 ZIP 不含本机虚拟环境和已训练权重，模型会在运行时生成。

所有样例来自虚拟线路，训练成绩不代表实际线路表现。浏览器报告是预先生成的静态结果，实际训练由 Python 在本机运行。

## 下载包的独立闭环复验

打开解压后的 `forecast-training-kit` 目录，运行 `uv run --python 3.12 --with-requirements requirements.txt python verify.py`。脚本从模拟历史重新训练，按独立日期回测，核对 96 个预测点和区间，再分别检验可移峰与零可调负荷的结论。最终证据包括输出目录里的预测 CSV、建议 JSON、曲线和 HTML 报告。首次准备训练依赖需要联网。
