# 地铁负荷预测教学 Demo

你会亲自走一遍四步：造历史数据 → 训练 → 用较晚的历史做回测 → 在某个历史时刻起报并生成建议。全程使用虚拟线路 `DEMO-01`，数据、阈值、可调负荷均为教学假设。

## 先看懂这一张图

在 `outputs/full/` 打开 `evaluation.html` 看回测成绩，再打开其中一个带时间戳目录里的 `forecast.html`。两份报告都可在本地浏览器直接打开。预测图有四条线和一条色带：

- **历史同期基线**是“上周同一时段用多少，这次就先猜多少”。
- **LightGBM** 是训练过的模型，综合历史负荷、天气、客流和计划后得出的点预测。
- **回放实测**是后来发生的合成实测值，用于和预测对照。调整天气做假设情景后，这条线会隐藏。
- **预警阈值**是演示用的运行限额，可以通过命令改。
- **预测区间**显示大致的可能范围。用验证集残差的第 5 和第 95 百分位构造，实际覆盖率在较晚的测试期单独测量。

## 1. 在 PowerShell 准备环境

先解压训练代码包，打开 PowerShell，进入包含 `demo.py` 的目录。用 Python 3.12 创建环境。已安装 `uv` 时运行：

```powershell
uv venv --python 3.12 .venv
$demoPython = '.\.venv\Scripts\python.exe'
uv pip install --link-mode copy --python $demoPython -r requirements.txt
```

如果没有 `uv`，用 Python 自带的工具：

```powershell
py -3.12 -m venv .venv
$demoPython = '.\.venv\Scripts\python.exe'
& $demoPython -m pip install -r requirements.txt
```

每次新开终端，在当前解压目录重新设置 `$demoPython` 即可。想先确认整条训练链路运转正常，运行 `& $demoPython verify.py`。它会执行下面的四个步骤，并验证数据、模型、回测、预测曲线和削峰建议。生成的 `data/`、`models/`、`outputs/` 都在本目录下。

## 2. 造数据：先知道训练材料长什么样

```powershell
& $demoPython demo.py generate
```

打开 `data/metro_history.csv`，有 240 天、23,040 条记录。每行是一段 15 分钟，`interval_end` 是这一段的结束时间，时区按北京时间处理。找一个工作日，比较早高峰、晚高峰和夜间，留意班次、客流、负荷是怎么一起变化的。

| 列名 | 含义 | 这一步怎么看 |
|---|---|---|
| `load_kw` / `energy_kwh_15m` | 15 分钟平均功率 / 15 分钟电量 | 4,000 kW 持续 15 分钟，对应 1,000 kWh。模型这次预测 kW |
| `temperature_forecast_c` / `temperature_actual_c` | 事前发布的气温预报 / 事后气温实测 | 预测未来负荷时，只能用前一列 |
| `humidity_forecast_pct` / `humidity_actual_pct` | 湿度预报 / 湿度实测 | 同理 |
| `passengers_forecast_15m` / `passengers_actual_15m` | 预计客流 / 实际客流 | 演示直接模拟了预计客流，正式系统需要上游提供 |
| `train_runs_planned_15m` / `train_runs_actual_15m` | 计划开行班次 / 实际班次 | 将来要运行多少列车，起报时只知道计划 |
| `inputs_published_at` | 当天预报和计划的发布时间 | 代码会检查它早于或等于起报时间 |
| `day_type` / `event_planned` / `maintenance_planned` | 日型、已知活动、已知检修 | 比较普通工作日和有活动的周末 |
| `quality` | `ok` 或 `missing` | 缺测行保留，负荷和电量留空，训练不把它当成零 |

生成器用班次和客流模拟牵引用电，用温湿度和客流模拟环控，再加上其他负荷和噪声。`--seed` 可以换一批同规则的数据。换种子后需要重训，已有模型会检查数据文件是否一致。

## 3. 训练：让模型做旧题

```powershell
& $demoPython demo.py train
```

先用前 70% 的日期训练，中间 15% 用于看训练误差并估计预测区间，最后 15% 留给回测。按日期切分，跨分界的预测窗口不会拿到后一段的标签。

一条训练题长这样：假设在 16:30 起报，要预测 17:30 结束的 15 分钟区间。题目里有 16:30 之前的负荷、17:30 的预报和计划，答案是后来测到的负荷。一次起报可以出 96 道不同提前量的题，模型内部用“离目标还有多少分钟”区分它们。同一目标可能对应不同起报时间，所以终端显示的训练题数会比历史 CSV 行数多。

终端里 `[40]`、`[80]` 等是训练轮次。`validation's l1` 表示验证期间平均偏离多少 kW。模型保存到 `models/full/lightgbm.txt`，分段日期、输入列和区间参数在同目录的 `training.json`。

## 4. 回测：让模型做没见过的题

```powershell
& $demoPython demo.py evaluate
Invoke-Item .\outputs\full\evaluation.html
```

先看 **提前 60 分钟** 的两行。`MAPE` 越低，平均百分比误差越小。然后看漏报和误报，判断是否还有足够的操作时间。图上的预测区间如果看起来很宽，可以用回测表的“区间实际覆盖”一起判断。回测的漏报、误报按**点预测**统计；逐点 CSV 同时提供“区间上沿越限”的风险标记。

**动手练习一：天气和客流这些额外输入有用吗？**

```powershell
& $demoPython demo.py train --inputs load-only
& $demoPython demo.py evaluate --inputs load-only
Invoke-Item .\outputs\load-only\evaluation.html
```

`load-only` 保留历史负荷、时钟和日历，去掉天气、客流预测、班次及活动检修计划。两组用同一份数据、同一测试日期。对比两组的 LightGBM 行，关注哪种提前量改善较多。如果几项指标给出的结论不同，优先看与业务动作匹配的提前量和峰值。

## 5. 起报并给建议：把模型结果变成行动

```powershell
& $demoPython demo.py forecast
```

终端会打印起报时间、建议和报告路径。为便于教学，默认从测试期的 15:30 回放样本中优先挑一个能展示建议的场景。它与完整测试成绩分开。可用 `--at` 选择自己的起报时间，时间必须落在测试期的 15 分钟网格上，且后面留有完整一天用于回放。

在报告里找三种状态：只有区间上沿越限时会提示关注。点预测越限时，规则检查是否还有 30 分钟准备时间，是否有足够的模拟可移负荷和可接收的时段，也会为两边各保留至少 50 kW 的余量。可行才出方案，方案由线路人员确认。每条建议只针对标明的一个 15 分钟时段。例子中的移动只改变用电时段，因此节省电量记为 0。

**动手练习二：在同一时刻对照不同情况。** 默认种子选到的是 2026-10-26 15:30。换种子后，把下面的时间改成默认报告里的起报时间。每条命令会输出独立报告：

```powershell
$issueTime = '2026-10-26 15:30'
& $demoPython demo.py forecast --at $issueTime
& $demoPython demo.py forecast --at $issueTime --temperature-delta 4
& $demoPython demo.py forecast --at $issueTime --passengers-pct 15
& $demoPython demo.py forecast --at $issueTime --flex-kw 0
```

第二、三条分别修改未来气温和客流输入。不改历史数据，也不需要重训。观察曲线和建议是否变化，它展示的是**模型对假设的反应**。第四条保持预测相同，把可移负荷设为零，观察建议如何变成预警或关注。还可以改 `--limit-kw` 单独观察业务阈值如何影响建议。

可以用 `& $demoPython demo.py all` 一次重跑默认的四个步骤。快速定位代码：`simulate.py` 对照“怎么造历史”，`model.py` 对照“题目怎么做、模型怎么训”，`demo.py` 的 `make_advice` 对照“规则怎么出建议”。

这套实验能验证流程、前端字段和建议逻辑。由于生成规则本身设定了温度、客流、班次与负荷之间的关系，合成数据上的精度和建议效果不能当作客户线路表现。
