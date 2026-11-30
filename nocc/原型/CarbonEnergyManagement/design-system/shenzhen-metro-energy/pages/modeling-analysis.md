# 页面规范：能源关联建模分析（模块 4 · P1~P3）

> 层级：线网级（`--energy-level-network` #064E3B）/ 线路级（`--energy-level-line` #059669）。
> 本模块为"大数据/AI 核心"；图表统一 ECharts，指标提示复用 `E.tip`。

## 模块目标

负荷预测（四级建模）、用能诊断（5 类成因）、节能评估（归因节能量）、设备健康、客流环控耦合、供电损耗与电能质量关联、运营指标耦合——数据驱动节能与运维决策。

## 页面清单（8 页，菜单「关联建模分析」分组）

| # | 页面 | 文件 | 层级 |
|---|------|------|------|
| 1 | 负荷预测与建议 | `bigdata.html` | 线网 |
| 2 | 用能异常诊断 | `diagnosis.html` | 线网 |
| 3 | 节能策略执行 | `strategy.html` | 线路 |
| 4 | 节能评估与成效 | `saving-effect.html` | 线网 |
| 5 | 设备健康预测 | `device-health.html` | 线网 |
| 6 | 客流环控耦合分析 | `coupling.html` | 线路 |
| 7 | 供电损耗与电能质量关联 | `power-quality.html` | 线网 |
| 8 | 用能与运营指标耦合 | `ops-coupling.html` | 线网 |

## §1 负荷预测与建议（bigdata.html）

```
① KPI：预测准确率 92%（Tip）/ 分级分系统 88% / 模型版本 / 漂移状态
② 周期切换：短期 24h(15min) | 中期 7 天 | 长期 12 月
③ 四级切换：线网 | 线路 | 车站 | 系统
④ 预测 vs 实际曲线（ECharts，含预测带）
⑤ 场景切换：常态 | 节假日大客流 | 极端气象 | 检修停运 | 新线开通
⑥ 模型漂移监测（12 周 mape 曲线）
⑦ 节能优化建议列表（复用 advices）
```

- 准确率/mape 带 Tip；超限（>容量）标注 + 「提前削峰」提示。

## §2 用能异常诊断（diagnosis.html）

```
① KPI：诊断案例 / 5 类成因分布 / 平均置信度 / 与 M6 已闭环数
② 成因分布（ECharts 环形）
③ 诊断案例列表：对象 / 基准 / 横向 / 纵向 / 成因 / 置信度 / 建议
④ 选中案例详情（横/纵/基准 三柱对比 + 成因判定 + 处置建议）
```

- 5 类成因与 M6 `alarmDiagnosis` 同口径；深链「转处置」到 M6 故障处置闭环。

## §3 节能策略执行（strategy.html · 线路级）

```
① KPI：策略数 / 执行率 / 已完成 / 待启动·已延期
② 策略表：策略 / 类别 / 目标节能量 / 进度条 / 状态徽章 / 原因列
③ 措施仿真：选中策略 预计节能量 vs 实际（ECharts）
```

- 未执行置顶 + 原因列（复用 `strategies`）。

## §4 节能评估与成效（saving-effect.html）

```
① KPI：累计节能量 / 节能率 / 净归因节能量 / 目标达成
② 12 月基线 vs 实际（ECharts 柱状）
③ 归因分解：总节能量 − 客流 − 气温 − 行车组织 = 净归因（ECharts 瀑布/条形，Tip）
④ 改造项目清单（节能量 / 验证状态）
```

- 归因节能量口径：剥离客流/气温/行车组织外部因素，相对误差 ≤10%。

## §5 设备健康预测（device-health.html）

```
① KPI：设备总数 / 预警数 / 平均健康度 / 跨线路样本
② 设备列表：类型(变压器/变频器/马保/软启) / 线路·场站 / 健康度 / 剩余寿命 / 风险等级
③ 选中设备健康度趋势（ECharts 12 月）+ 寿命预测
④ 预警与建议
```

## §6 客流环控耦合分析（coupling.html · 线路级）

```
① KPI：客流热量贡献 / 外气影响 / 可减开风机时段合计 / 过冷过热站点数
② 车站列表：客流热量 kW / 外气温 / 冷源负荷 / 活塞风效应 / 可减开风机时段 / 建议
③ 选中站点 冷源开机策略与风机组合（ECharts）
```

## §7 供电损耗与电能质量关联（power-quality.html）

```
① KPI：分区数 / 平均功率因数 / 谐波超标分区 / 治理薄弱环节数
② 分区表：主变/牵变/中压环网 / 线损率 / 功率因数 / THD / 补偿状态 / 薄弱环节
③ 功率因数·谐波 ↔ 线损率 关联散点（ECharts）
```

- 复用 M2 损耗分区口径；识别无功补偿投运异常与谐波治理薄弱环节。

## §8 用能与运营指标耦合（ops-coupling.html）

```
① KPI：单位客运量能耗 / 单位车公里能耗 / 每乘次牵引电耗 / 每乘次动力电耗
② 线路 × 时段（高峰/平峰）指标表（Tip）
③ 跨线路对比（ECharts 柱状）
④ 客流激增标记 + 成因区分（客流激增 vs 设备故障 vs 策略失当）
```

## 数据结构引用（energy.js）

新表：`forecast24h/forecastMedium/forecastLong/forecastScenario/forecastDrift`、`diagnosisCases`、`savingAttribution`、`devices/deviceHealthTrend`、`couplingAnalysis`、`powerQuality`、`opsCoupling`。
复用：`strategies/savingMonthly/savingKpi/advices/forecast/energyAlarms/alarmDiagnosis/lineLoss/tractionSubstations/stations/operMetrics`。

## 验证要点

- 8 页控制台零报错、无 NaN；图表 canvas 存在；切换（周期/四级/场景/站点）不报错。
- 诊断 5 类成因齐全；节能归因分解合计自洽；设备 12 台 4 类；供电损耗关联散点渲染。

## 引用

- `pages/energy-monitoring.md`、`pages/fault-management.md`（Tip/图表/5 类成因口径）
- `开发交接说明.md`（EUI/ECharts/高频坑）