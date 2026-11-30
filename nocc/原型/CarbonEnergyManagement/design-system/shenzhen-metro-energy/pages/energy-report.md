# 页面规范：能源报告（模块 3 · P0/P1）

> 层级：线网级（`--energy-level-network` #064E3B）。覆盖 MASTER.md；未覆盖部分沿用 MASTER.md。
> 图表统一 ECharts（`E.chart`），指标提示复用 `E.tip`。

## 模块目标

按年/季/月/周/天自动生成分层分专业报告；异常报告自动分析原因并关联处置闭环；碳排放报告与碳减排台账（原始数据+折算过程）；节能效果验证报告作为验收/结算/碳减排认定依据。

## 页面清单（4 页，菜单「能源报告」分组）

| # | 页面 | 文件 | 核心 |
|---|------|------|------|
| 1 | 报告中心 | `report-center.html` | 分层目录 + 生成/审核/确认 + PDF 存档 |
| 2 | 能耗异常分析报告 | `anomaly-report.html` | 自动生成 + 原因分析 + 处置闭环 |
| 3 | 碳排放报告与台账 | `carbon-report.html` | 碳报表 + 碳减排台账 + 导出 |
| 4 | 节能效果验证报告 | `saving-verify.html` | 验收/结算/碳减排认定依据 |

## §1 报告中心（report-center.html）

```
① KPI：报告总数 / 待审核 / 本月生成 / 已归档
② 筛选：分类 | 周期 | 层级 | 状态
③ 报告列表：标题 / 分类 / 周期·层级 / 状态徽章 / 生成时间 / 生成方式 / 操作(生成/审核/导出PDF)
④ 报告规范性说明（card）：权威性/准确性/及时性/规范性/实用性 + 报送周期（月/季/年）
```

- 状态徽章：草稿 neutral / 校验中 warning / 已审核 normal / 已确认 normal / 已归档 offline。
- 「生成报告」→ 弹窗选 分类/周期/层级 → 新增报告（草稿）+ toast。
- 「审核/确认」→ 状态流转演示；「导出 PDF」→ toast（PDF 存档）。

## §2 能耗异常分析报告（anomaly-report.html）

```
① 报告头：报告名 / 期次 / 生成时间 / 审核状态
② KPI：本期异常 / 已闭环 / 闭环率 / 平均处置时长
③ 成因分布（ECharts 环形，5 类）
④ 异常清单：时间 / 线路·场站 / 内容 / 成因 / 置信度 / 处置状态(关联工单)
⑤ 问题闭环：异常 → 处置工单 → 复核（关联 workOrders）
```

- 异常数据复用 `energyAlarms` + `alarmDiagnosis`，处置状态由 `workOrders` 关联。

## §3 碳排放报告与台账（carbon-report.html）

```
① KPI：碳排放总量 / 碳强度(双口径, Tip) / 碳减排量 / 台账笔数
② 线网·线路碳排放（ECharts 堆叠，近 12 月）
③ 碳减排台账：来源 / 电量 / 因子 / 减排量 / 原始数据·折算过程 / 状态
④ 操作：导出原始数据 / 导出折算过程（弹窗演示）
```

## §4 节能效果验证报告（saving-verify.html）

```
① KPI：验证项目 / 通过 / 累计节能量 / 认定碳减排
② 验证报告列表：项目 / 基线 / 实际 / 节能量 / 归因节能量 / 结论 / 依据
③ 选中报告详情（面板）：验收 / 结算 / 碳减排认定 三用途 + 数据追溯
```

- 归因节能量关联 `savingAttribution`；验证结论「通过/不通过」。

## 数据结构引用（energy.js）

新表：`reports`（约 14）/ `reportTemplates`（6）/ `carbonLedger`（约 8）/ `savingVerify`（约 6）。
复用：`energyAlarms/alarmDiagnosis/workOrders`（异常闭环）、`carbonMonthly/operMetrics`（碳）、`savingMonthly/savingAttribution/strategies`（节能）。

## 验证要点

- 4 页控制台零报错、无 NaN；报告列表状态流转、异常清单成因齐全、台账原始数据/折算可导出、验证报告结论齐全。

## 引用

- `pages/energy-monitoring.md`（Tip/图表容器）、`pages/fault-management.md`（异常闭环口径）
- `开发交接说明.md`（EUI/ECharts/高频坑）