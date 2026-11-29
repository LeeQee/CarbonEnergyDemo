"""教学入口：generate → train → evaluate → forecast。"""

import argparse
import json
from math import ceil, isfinite

import numpy as np
import pandas as pd

from model import load_model, predict, read_history, samples, samples_in, split_points, train
from report import curve, html_report
from simulate import ROOT, SLOTS, STEP, write_history

DEFAULT_LIMIT = 5750.0
DEFAULT_FLEX = 650.0
ACTION_NOTICE_MIN = 30
FORECAST_COLUMNS = ["issued_at", "target_at", "lead_min", "baseline_kw", "predicted_kw", "low_kw", "high_kw", "actual_kw"]


def output_dir(mode):
    folder = ROOT / "outputs" / mode
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def evaluate(history, mode, limit):
    booster, info = load_model(mode)
    _, start = split_points(history)
    test = samples_in(history, start, len(history), stride=1)
    test = test.dropna(subset=["actual_kw", "baseline_kw"])
    test = predict(test, booster, info)
    scored = []
    for lead in (15, 30, 60, 180, 1440):
        group = test[test.lead_min == lead]
        actual = group.actual_kw
        coverage = 100 * actual.between(group.low_kw, group.high_kw).mean()
        for method, col in [("上周同期", "baseline_kw"), ("LightGBM", "predicted_kw")]:
            values = group[col]
            error = (values - actual).abs()
            actual_alarm = actual > limit
            alarm = values > limit
            scored.append({"提前分钟": lead, "方法": method, "样本": len(group),
                           "MAE kW": round(error.mean(), 1), "MAPE %": round((error / actual).mean() * 100, 2),
                           "真实越限": int(actual_alarm.sum()), "漏报": int((~alarm & actual_alarm).sum()),
                           "误报": int((alarm & ~actual_alarm).sum()),
                           "区间实际覆盖 %": round(coverage, 1) if method == "LightGBM" else None})
    scores = pd.DataFrame(scored)
    directory = output_dir(mode)
    scores.to_csv(directory / "metrics.csv", index=False, encoding="utf-8-sig")
    short = test[test.lead_min.isin([15, 30, 60])][FORECAST_COLUMNS].copy()
    short["limit_kw"] = limit
    short["model_alert"] = short.predicted_kw > limit
    short["model_risk_alert"] = short.high_kw > limit
    short["actual_alert"] = short.actual_kw > limit
    short.round(2).to_csv(directory / "backtest_short.csv", index=False, encoding="utf-8-sig")
    html_report(directory / "evaluation.html", "回测成绩单",
                f"模型：{mode}。测试区间：{info['test_start']} 至 {info['test_end']}（北京时区）。预警阈值：{limit:g} kW。",
                table=scores, notes=["MAE 是平均差多少 kW，MAPE 是平均差百分之几，越低越好。",
                     "漏报和误报按点预测与阈值判断，一行代表一个目标时点和提前量。预测区间用验证集误差校准，实际覆盖率在独立测试集计算。",
                     "这里模拟了负荷与天气、班次和客流的关系。分数只验证流程与这批合成数据，不能用于生产验收。"],
                downloads=[("下载指标 CSV", "metrics.csv"), ("查看短期逐点回放 CSV", "backtest_short.csv")])
    print(scores.to_string(index=False, na_rep="—"))
    print(f"回测报告：{directory / 'evaluation.html'}")


def make_advice(rows, limit, flexible):
    # 已配置可延后的非关键负荷，允许窗口 10:00–21:00；最多查未来 4 小时。
    upcoming = rows[rows.lead_min <= 240]
    urgent = upcoming[upcoming.predicted_kw > limit]
    possible = upcoming[upcoming.high_kw > limit]
    if possible.empty:
        return {"status": "无超限风险", "message": "未来 4 小时的预测区间上沿未超过阈值。"}

    source = (urgent if not urgent.empty else possible).iloc[0]
    base = {"source_start": str(source.target_at - STEP), "source_end": str(source.target_at),
            "forecast_kw": round(float(source.predicted_kw), 1), "upper_kw": round(float(source.high_kw), 1),
            "threshold_kw": limit, "notice_min": int(source.lead_min - 15)}
    risk_message = (f"{source.target_at - STEP:%m-%d %H:%M}–{source.target_at:%H:%M}，预测 {source.predicted_kw:.0f} kW，"
                    f"区间上沿 {source.high_kw:.0f} kW，阈值 {limit:g} kW。")
    if urgent.empty:
        return dict(base, status="关注", message=risk_message + "目前只有区间上沿越限，建议关注下一次预报并核查现场负荷。")
    if base["notice_min"] < ACTION_NOTICE_MIN:
        return dict(base, status="预警待核查", message=risk_message +
                    "离越限时段开始不足 30 分钟，低于演示配置的准备时间，请线路人员立即核查。")

    margin = 50
    move_kw = ceil((source.high_kw - limit + margin) / 10) * 10
    allowed_start = source.target_at - STEP
    allowed = upcoming[upcoming.target_at > source.target_at].copy()
    allowed_hours = (allowed.target_at - STEP).dt.hour.between(10, 20)
    allowed = allowed[allowed_hours & (allowed.high_kw + move_kw <= limit - margin)]
    if move_kw > flexible or not 10 <= allowed_start.hour < 21 or allowed.empty:
        return dict(base, status="预警待核查", message=risk_message +
                    "按 50 kW 余量校验后，当前可调容量或可转入时段不足。请线路人员核查，暂无可执行措施。")
    target = allowed.iloc[0]
    source_after = round(float(source.predicted_kw - move_kw), 1)
    target_after = round(float(target.predicted_kw + move_kw), 1)
    return dict(base, status="移峰建议待人工确认", action="推迟已批准可延后的非关键测试负荷",
                move_kw=move_kw, shifted_kwh=move_kw * 0.25, estimated_saved_kwh=0,
                source_after_kw=source_after, source_upper_after_kw=round(float(source.high_kw - move_kw), 1),
                receiving_start=str(target.target_at - STEP), receiving_end=str(target.target_at),
                receiving_after_kw=target_after, receiving_upper_after_kw=round(float(target.high_kw + move_kw), 1),
                message=risk_message + f"建议将 {move_kw:g} kW 延后到 {target.target_at - STEP:%m-%d %H:%M}–{target.target_at:%H:%M}。"
                f"预计原时段降至 {source_after:g} kW，转入时段升至 {target_after:g} kW。两处区间上沿均留出至少 50 kW 余量。"
                f"移峰电量 {move_kw * 0.25:g} kWh，假设总用电量不变。由线路人员确认，Demo 仅生成建议。")


def forecast(history, args):
    booster, info = load_model(args.inputs)
    _, test_start = split_points(history)
    scenario_settings = {"temperature_delta": args.temperature_delta, "passengers_pct": args.passengers_pct}
    scenario = any(scenario_settings.values())
    if scenario and args.inputs == "load-only":
        raise ValueError("load-only 没有天气和客流输入，请使用 full 模型做情景推演。")
    if args.at:
        issue = pd.Timestamp(args.at)
        if issue.tz is not None:
            issue = issue.tz_convert("Asia/Shanghai").tz_localize(None)
        i = history.index.get_indexer([issue])[0]
        if i < test_start:
            raise ValueError("请选测试区间里的整 15 分钟时间，且之后至少有 24 小时数据。")
        rows = predict(samples(history, [i], **scenario_settings), booster, info)
        advice = make_advice(rows, args.limit_kw, args.flex_kw)
    else:
        # 教学默认挑选一个命中规则的晚高峰回放样本。不用于回测评分。
        origins = np.arange(test_start + 15 * 4 + 2, len(history) - SLOTS, SLOTS)
        candidates = predict(samples(history, origins, **scenario_settings), booster, info)
        options = [(group, make_advice(group, args.limit_kw, args.flex_kw)) for _, group in candidates.groupby("issued_at")]
        rank = {"移峰建议待人工确认": 0, "预警待核查": 1, "关注": 2, "无超限风险": 3}
        rows, advice = min(options, key=lambda option: rank[option[1]["status"]])
        issue = rows.issued_at.iloc[0]
    suffix = f"{issue:%Y%m%d-%H%M}_temp{args.temperature_delta:+g}_limit{args.limit_kw:g}_flex{args.flex_kw:g}"
    if args.passengers_pct:
        suffix += f"_passengers{args.passengers_pct:+g}"
    directory = output_dir(args.inputs) / suffix
    directory.mkdir(exist_ok=True)
    data_columns = FORECAST_COLUMNS if not scenario else FORECAST_COLUMNS[:-1]
    rows[data_columns + ["temperature_forecast_c", "passengers_forecast_15m", "train_runs_planned_15m"]].round(2).to_csv(
        directory / "forecast.csv", index=False, encoding="utf-8-sig")
    (directory / "advice.json").write_text(json.dumps(advice, ensure_ascii=False, indent=2), encoding="utf-8")
    curve(rows, args.limit_kw, directory, scenario=scenario)
    intro = (f"{issue:%Y-%m-%d %H:%M} 起报（北京时间），每 15 分钟一个预测点，共 96 个。"
             f" 模型输入：{args.inputs}，气温预报调整：{args.temperature_delta:+g} °C，预计客流调整：{args.passengers_pct:+g}%。")
    html_report(directory / "forecast.html", "未来 24 小时负荷预测", intro, chart=True,
                notes=[advice["status"] + "。" + advice["message"],
                       "实测曲线用于历史回放，模型起报时只能读到起报时刻及之前的负荷。"
                       if not scenario else "这是改变预报输入后的假设情景，原始实测不作为这一情景的答案。",
                       "无指定时间时，Demo 优先选能展示移峰规则的样本。回测成绩使用完整测试区间。"],
                downloads=[("预测数据 CSV", "forecast.csv"), ("建议数据 JSON", "advice.json"),
                           ("回测成绩单", "../evaluation.html")] if (directory.parent / "evaluation.html").exists()
                          else [("预测数据 CSV", "forecast.csv"), ("建议数据 JSON", "advice.json")])
    print(intro)
    print(advice["status"] + "。" + advice["message"])
    print(f"预测报告：{directory / 'forecast.html'}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("step", choices=["generate", "train", "evaluate", "forecast", "all"])
    parser.add_argument("--seed", type=int, default=20261128, help="控制合成数据的随机数种子")
    parser.add_argument("--inputs", choices=["full", "load-only"], default="full", help="全量输入或仅负荷与日历")
    parser.add_argument("--at", help="预测起报时间，例如 2026-10-26 15:30，默认按教学场景自动挑选")
    parser.add_argument("--temperature-delta", type=float, default=0, help="假设未来气温预报变化的摄氏度数")
    parser.add_argument("--passengers-pct", type=float, default=0, help="假设预计客流变化百分比，例如 15 表示增加 15%%")
    parser.add_argument("--limit-kw", type=float, default=DEFAULT_LIMIT, help="演示阈值，单位 kW")
    parser.add_argument("--flex-kw", type=float, default=DEFAULT_FLEX, help="本次可移的负荷上限，单位 kW")
    args = parser.parse_args()
    if not all(isfinite(value) for value in (args.temperature_delta, args.passengers_pct, args.limit_kw, args.flex_kw)):
        parser.error("所有参数均需是有限数值。")
    if args.limit_kw <= 0 or args.flex_kw < 0 or args.passengers_pct < -100:
        parser.error("阈值必须为正数，可移负荷不能为负数，客流降幅不能超过 100%。")
    if args.seed < 0:
        parser.error("种子不能为负数。")
    try:
        if args.step in ("generate", "all"):
            write_history(args.seed)
        if args.step == "generate":
            return
        history = read_history()
        if args.step in ("train", "all"):
            train(history, args.inputs)
        if args.step in ("evaluate", "all"):
            evaluate(history, args.inputs, args.limit_kw)
        if args.step in ("forecast", "all"):
            forecast(history, args)
    except ValueError as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
