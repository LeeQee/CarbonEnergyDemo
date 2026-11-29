"""构造时间序列样本、训练和保存 LightGBM，按时间留出验证与测试。"""

import hashlib
import json

import lightgbm as lgb
import numpy as np
import pandas as pd

from simulate import HISTORY, ROOT, SLOTS, STEP

TIMING = ["lead_min", "time_sin", "time_cos", "day_of_week", "holiday"]
LOAD = ["latest_kw", "mean_last_hour_kw", "yesterday_same_time_kw", "week_ago_same_time_kw"]
EXTERNAL = ["temperature_forecast_c", "humidity_forecast_pct", "passengers_forecast_15m",
            "train_runs_planned_15m", "event_planned", "maintenance_planned"]
HORIZONS = [(15, 60), (75, 240), (255, 1440)]


def data_signature() -> str:
    return hashlib.sha256(HISTORY.read_bytes()).hexdigest()


def read_history() -> pd.DataFrame:
    if not HISTORY.exists():
        raise ValueError("找不到历史 CSV。请先运行 generate。")
    history = pd.read_csv(HISTORY, parse_dates=["interval_end", "inputs_published_at"], index_col="interval_end")
    if len(history) < 28 * SLOTS or not history.index.equals(pd.date_range(history.index[0], periods=len(history), freq=STEP)):
        raise ValueError("历史 CSV 需要按时间排序的连续 15 分钟记录，缺测需保留空行。")
    return history


def split_points(history):
    days = len(history) // SLOTS
    return int(days * 0.7) * SLOTS, int(days * 0.85) * SLOTS


def samples(history, origins, *, temperature_delta=0.0, passengers_pct=0.0):
    """一行对应一个下发时间和一个预测目标，未来实测只写入 actual_kw（答案）。"""
    issued = np.repeat(origins, SLOTS)
    steps = np.tile(np.arange(1, SLOTS + 1), len(origins))
    target = issued + steps
    if not len(target) or target.max() >= len(history) or issued.min() < 7 * SLOTS:
        raise ValueError("预测时间需有至少 7 天历史记录，并且之后须有完整 24 小时数据供回放。")
    target_time = history.index[target]
    issued_time = history.index[issued]
    known = history.iloc[target]
    if np.any(known.inputs_published_at.to_numpy() > issued_time.to_numpy()):
        raise ValueError("发现发布时间晚于预测时点的天气或计划数据，停止以避免数据泄漏。")
    load = history.load_kw.to_numpy()
    hour_angle = 2 * np.pi * (target_time.hour + target_time.minute / 60) / 24
    result = pd.DataFrame({
        "issued_at": issued_time,
        "target_at": target_time,
        "lead_min": steps * 15,
        "time_sin": np.sin(hour_angle),
        "time_cos": np.cos(hour_angle),
        "day_of_week": target_time.dayofweek,
        "holiday": known.day_type.eq("holiday").to_numpy().astype(int),
        "latest_kw": load[issued],
        "mean_last_hour_kw": history.load_kw.rolling(4, min_periods=1).mean().to_numpy()[issued],
        "yesterday_same_time_kw": load[target - SLOTS],
        "week_ago_same_time_kw": load[target - 7 * SLOTS],
        "actual_kw": load[target],
    })
    result[EXTERNAL] = known[EXTERNAL].to_numpy()
    result["temperature_forecast_c"] += temperature_delta
    result["passengers_forecast_15m"] *= 1 + passengers_pct / 100
    # 同一条基线用于所有模式，测试时用最新负荷兜住少量历史缺测。
    result["baseline_kw"] = (result.week_ago_same_time_kw.fillna(result.yesterday_same_time_kw)
                             .fillna(result.mean_last_hour_kw))
    return result


def samples_in(history, start, end, *, stride=4):
    # 每小时回放一次起报，每次覆盖全部 96 个提前量；不让标签跨过数据集边界。
    origins = np.arange(max(start, 7 * SLOTS), end - SLOTS, stride)
    return samples(history, origins)


def model_path(mode):
    return ROOT / "models" / mode


def train(history, mode):
    train_end, test_start = split_points(history)
    training = samples_in(history, 0, train_end).dropna(subset=["actual_kw"])
    validation = samples_in(history, train_end, test_start).dropna(subset=["actual_kw"])
    features = TIMING + LOAD + (EXTERNAL if mode == "full" else [])
    fit = lgb.Dataset(training[features], label=training.actual_kw)
    check = lgb.Dataset(validation[features], label=validation.actual_kw, reference=fit)
    print(f"训练题目 {len(training):,} 条 | 验证题目 {len(validation):,} 条 | 输入 {len(features)} 项。", flush=True)
    booster = lgb.train({
        "objective": "regression_l1", "metric": "mae", "learning_rate": 0.08, "num_leaves": 31,
        "min_data_in_leaf": 120, "deterministic": True, "force_col_wise": True, "num_threads": 4,
        "verbosity": -1, "seed": 20261128,
    }, fit, num_boost_round=160, valid_sets=[check], valid_names=["validation"],
        callbacks=[lgb.log_evaluation(period=40)])
    residual = validation.actual_kw - booster.predict(validation[features], num_threads=4)
    bands = []
    for lo, hi in HORIZONS:
        errors = residual[validation.lead_min.between(lo, hi)]
        lower, upper = np.quantile(errors, [0.05, 0.95])
        bands.append([lo, hi, min(float(lower), 0), max(float(upper), 0)])
    path = model_path(mode)
    path.mkdir(parents=True, exist_ok=True)
    # 由 Python 处理 Windows Unicode 路径，避免把带中文的路径交给原生库。
    (path / "lightgbm.txt").write_text(booster.model_to_string(), encoding="utf-8")
    metadata = {"mode": mode, "features": features, "bands": bands, "history_sha256": data_signature(),
                "train_samples": len(training), "validation_samples": len(validation),
                "train_start": str(history.index[0]), "validation_start": str(history.index[train_end]),
                "test_start": str(history.index[test_start]), "test_end": str(history.index[-1])}
    (path / "training.json").write_text(json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"模型已保存至 {path}。测试区间从 {metadata['test_start']} 开始，尚未用于训练。")


def load_model(mode):
    path = model_path(mode)
    if not (path / "training.json").exists():
        raise ValueError(f"找不到 {mode} 模型，请先运行 train --inputs {mode}。")
    info = json.loads((path / "training.json").read_text(encoding="utf-8"))
    if info["history_sha256"] != data_signature():
        raise ValueError("历史 CSV 已变化，请对新数据重新训练模型。")
    return lgb.Booster(model_str=(path / "lightgbm.txt").read_text(encoding="utf-8")), info


def predict(rows, booster, info):
    rows = rows.copy()
    rows["predicted_kw"] = booster.predict(rows[info["features"]], num_threads=4).clip(min=0)
    for lo, hi, lower, upper in info["bands"]:
        mask = rows.lead_min.between(lo, hi)
        point = rows.loc[mask, "predicted_kw"]
        rows.loc[mask, "low_kw"] = (point + lower).clip(lower=0)
        rows.loc[mask, "high_kw"] = point + upper
    return rows
