"""生成一条虚拟地铁线路的历史记录。所有数值和事件都是合成的。"""

from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
HISTORY = ROOT / "data" / "metro_history.csv"
SLOTS = 96
DAYS = 240
STEP = pd.Timedelta(minutes=15)


def generate(seed: int) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    start = pd.Timestamp("2026-04-01")
    times = pd.date_range(start, periods=DAYS * SLOTS, freq="15min", name="interval_end")
    dates = times.normalize()
    day = np.repeat(np.arange(DAYS), SLOTS)
    hour = times.hour.to_numpy() + times.minute.to_numpy() / 60
    weekend = dates.dayofweek.to_numpy() >= 5
    holiday = dates.isin(pd.date_range("2026-10-01", periods=6)) | dates.isin(
        pd.date_range("2026-05-01", periods=4)
    )
    day_type = np.select([holiday, weekend], ["holiday", "weekend"], default="weekday")
    festival = dates.isin(pd.to_datetime(["2026-06-20", "2026-09-12", "2026-11-14", "2026-11-21"]))
    maintenance = np.isin(day % 29, [9, 10]) & (hour >= 22)  # 提前公布的夜间检修
    service = (hour >= 6) & (hour < 23.75)
    am = np.exp(-0.5 * ((hour - 8.1) / 1.05) ** 2)
    pm = np.exp(-0.5 * ((hour - 17.85) / 1.35) ** 2)
    event_peak = festival * np.exp(-0.5 * ((hour - 19.5) / 1.55) ** 2)
    leisure = np.exp(-0.5 * ((hour - 14.5) / 2.8) ** 2)

    # 同一潜在天气分别生成「事先预报」和「事后观测」，二者有独立误差。
    weather = rng.normal(0, 2.4, DAYS)
    for i in range(1, DAYS):
        weather[i] = 0.7 * weather[i - 1] + 0.7 * weather[i]
    heatwave = np.isin(np.arange(DAYS), list(range(112, 119)) + list(range(158, 163)))
    rain_day = rng.random(DAYS) < 0.26
    weather_base = 25 + 6 * np.cos(2 * np.pi * (day - 112) / 365)
    weather_base += weather[day] + 4 * heatwave[day] - 2 * rain_day[day]
    weather_base += 3.4 * np.cos(2 * np.pi * (hour - 15) / 24)
    temperature_forecast = weather_base + rng.normal(0, 1.1, DAYS)[day]
    temperature_actual = weather_base + rng.normal(0, 0.6, DAYS)[day] + rng.normal(0, 0.35, len(times))
    humidity_base = 78 - 1.6 * (weather_base - 25) + 8 * rain_day[day]
    humidity_forecast = np.clip(humidity_base + rng.normal(0, 4, DAYS)[day], 35, 99)
    humidity_actual = np.clip(humidity_base + rng.normal(0, 3, len(times)), 35, 99)

    # 客流预测、计划开行提前可知；实绩带有日波动、临时变化和测量噪声。
    weekday = day_type == "weekday"
    expected_demand = (3500 + np.where(weekday, 14500 * am + 15800 * pm, 7400 * leisure + 6100 * pm)
                       + 3200 * holiday * leisure + 10500 * event_peak) * service
    planned_trains = np.where(service, 7 + np.round(np.where(weekday, 10 * am + 10 * pm, 5 * leisure + 5 * pm)
                                                     + 3 * event_peak - 4 * maintenance), 0).astype(int)
    actual_trains = np.clip(planned_trains + np.where(service, rng.choice([-1, 0, 1], len(times), p=[0.07, 0.86, 0.07]), 0), 0, None)
    demand_forecast = np.maximum(0, expected_demand * (1 + rng.normal(0, 0.055, DAYS)[day])).astype(int)
    actual_demand = np.maximum(0, expected_demand * (1 + rng.normal(0, 0.09, DAYS)[day])
                               + service * rng.normal(0, 500, len(times))).astype(int)
    traction = np.where(service, 225 + 136 * actual_trains + 0.078 * actual_demand, 125)
    cooling = np.where(service, 460 + 79 * np.maximum(temperature_actual - 22, 0)
                       + 4.5 * np.maximum(humidity_actual - 72, 0) + 0.018 * actual_demand, 265)
    other = 1040 + 190 * service + rng.normal(0, 90, DAYS)[day] + rng.normal(0, 105, len(times))
    load = np.round(traction + cooling + other, 1)
    missing = rng.random(len(times)) < 0.012
    load[missing] = np.nan
    return pd.DataFrame({
        "line_id": "DEMO-01",
        "inputs_published_at": dates - pd.Timedelta(days=1),
        "day_type": day_type,
        "event_planned": festival.astype(int),
        "maintenance_planned": maintenance.astype(int),
        "temperature_forecast_c": np.round(temperature_forecast, 1),
        "temperature_actual_c": np.round(temperature_actual, 1),
        "humidity_forecast_pct": np.round(humidity_forecast, 1),
        "humidity_actual_pct": np.round(humidity_actual, 1),
        "passengers_forecast_15m": demand_forecast,
        "passengers_actual_15m": actual_demand,
        "train_runs_planned_15m": planned_trains,
        "train_runs_actual_15m": actual_trains,
        "load_kw": load,
        "energy_kwh_15m": np.round(load * 0.25, 3),
        "quality": np.where(missing, "missing", "ok"),
    }, index=times)


def write_history(seed: int) -> None:
    history = generate(seed)
    HISTORY.parent.mkdir(exist_ok=True)
    history.to_csv(HISTORY, encoding="utf-8-sig")
    print(f"生成 {len(history):,} 行 / {DAYS} 天 / 1 条虚拟线路，缺测 {(history.quality == 'missing').sum()} 行。")
    print(HISTORY)
