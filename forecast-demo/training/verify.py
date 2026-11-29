"""从空的练习目录跑一次固定样本的训练和验证。"""

import csv
import json
from math import isclose
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "outputs" / "full"
ISSUE = "2026-10-26 15:30"
CASE = "20261026-1530_temp+0_limit5750_flex"


def run(*arguments):
    subprocess.run([sys.executable, "-u", "demo.py", *arguments], cwd=ROOT, check=True)


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def require(condition, message):
    if not condition:
        raise SystemExit(f"验证失败：{message}")


def main():
    run("all", "--at", ISSUE)
    run("forecast", "--at", ISSUE, "--flex-kw", "0")

    history = csv_rows(ROOT / "data" / "metro_history.csv")
    missing = [row for row in history if row["quality"] == "missing"]
    require(len(history) == 240 * 96 and bool(missing), "历史样本数量或缺测样例不符合预期。")
    require(all(not row["load_kw"] and not row["energy_kwh_15m"] for row in missing), "缺测行应保留空值。")
    training = read_json(ROOT / "models" / "full" / "training.json")
    require(training["train_start"] < training["validation_start"] < training["test_start"] < training["test_end"], "训练、验证、测试日期应按时间分开。")
    scores = csv_rows(OUTPUT / "metrics.csv")
    require({row["方法"] for row in scores if row["提前分钟"] == "60"} == {"上周同期", "LightGBM"}, "回测应包含两种方法的 60 分钟成绩。")

    standard = OUTPUT / (CASE + "650")
    blocked = OUTPUT / (CASE + "0")
    prediction = csv_rows(standard / "forecast.csv")
    require([int(row["lead_min"]) for row in prediction] == list(range(15, 1441, 15)), "应完整输出 96 个 15 分钟预测点。")
    require(all(float(row["low_kw"]) <= float(row["predicted_kw"]) <= float(row["high_kw"]) for row in prediction), "预测值应处于预测区间内。")
    require(prediction == csv_rows(blocked / "forecast.csv"), "可调负荷变化不应改变预测曲线。")
    advice = read_json(standard / "advice.json")
    require(advice["status"] == "移峰建议待人工确认" and advice["notice_min"] >= 30, "默认样例应给出留有准备时间的移峰建议。")
    require(isclose(advice["shifted_kwh"], advice["move_kw"] / 4) and advice["estimated_saved_kwh"] == 0, "15 分钟移峰电量应按功率除以四计算，且节电量为零。")
    require(max(advice["source_upper_after_kw"], advice["receiving_upper_after_kw"]) <= advice["threshold_kw"] - 50, "移峰两端都需要保留 50 kW 余量。")
    require(read_json(blocked / "advice.json")["status"] == "预警待核查", "无可调负荷时应给出预警待核查。")
    require((standard / "forecast.html").is_file() and (standard / "curve.png").stat().st_size > 0, "应生成浏览器报告和曲线。")
    print("验证通过：数据、训练、回测、96 点预测、移峰建议和无可调负荷场景均已验证。")


if __name__ == "__main__":
    main()
