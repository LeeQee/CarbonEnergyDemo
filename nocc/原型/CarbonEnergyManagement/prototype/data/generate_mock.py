# -*- coding: utf-8 -*-
"""表计管理原型模拟数据生成器（确定性，seed 固定）
用法: python generate_mock.py
输出: 同目录 mock.js（window.MOCK = {...}）
"""
import json
import random
import datetime as dt

SEED = 20261127
rng = random.Random(SEED)
TODAY = dt.date(2026, 11, 27)
DAYS = 30
START = TODAY - dt.timedelta(days=DAYS)  # 2026-10-28 .. 2026-11-26


def d(off):
    return START + dt.timedelta(days=off)


def iso(date, t="00:00:00"):
    return f"{date}T{t}+08:00"


# ---------------- 字典 ----------------
LINES = [
    {"line_id": "01", "line_name": "1号线", "color": "#059669"},
    {"line_id": "03", "line_name": "3号线", "color": "#0EA5E9"},
    {"line_id": "11", "line_name": "11号线", "color": "#F59E0B"},
]
SYSTEMS = [
    {"system_code": "TR", "system_name": "牵引供电"},
    {"system_code": "HV", "system_name": "车站环控与隧道通风"},
    {"system_code": "PL", "system_name": "动力照明"},
    {"system_code": "WE", "system_name": "给排水与电扶梯"},
    {"system_code": "DP", "system_name": "车辆段及辅助设施"},
    {"system_code": "PQ", "system_name": "供电系统电能质量"},
    {"system_code": "LS", "system_name": "供电系统损耗"},
]
STATION_DEF = {
    "01": [("LH", "罗湖站"), ("GM", "国贸站"), ("LJ", "老街站"), ("DJY", "大剧院站")],
    "03": [("BJ", "布吉站"), ("TB", "田贝站"), ("CZ", "翠竹站"), ("SB", "晒布站")],
    "11": [("FT", "福田站"), ("CGM", "车公庙站"), ("NS", "南山站"), ("QHW", "前海湾站")],
}
STATION_TYPE = {"01": ["地下", "地下", "地下", "地下"], "03": ["高架", "地下", "地下", "高架"], "11": ["地下", "地下", "地下", "地下"]}
DEPOT_DEF = {"01": ("ZZL", "竹子林车辆段"), "03": ("HG", "横岗车辆段"), "11": ("SG", "松岗车辆段")}
SUB_DEF = {
    "01": [("01MS", "罗湖主变电所"), ("01QA", "国贸牵引变电所"), ("01QB", "老街牵引变电所")],
    "03": [("03MS", "布吉主变电所"), ("03QA", "田贝牵引变电所"), ("03QB", "翠竹牵引变电所")],
    "11": [("11MS", "福田主变电所"), ("11QA", "车公庙牵引变电所"), ("11QB", "南山牵引变电所")],
}
ELECTRIC_BRANDS = [("威胜", "DTSD341"), ("科陆", "DTZ719"), ("许继", "DTZ566"), ("林洋", "DTZ71"),
                   ("三星", "DTZ188"), ("施耐德", "PM5350"), ("西门子", "PAC3200"), ("安科瑞", "ACR10R")]
WATER_BRANDS = [("汇中", "SCL-61"), ("三川", "LXSG-15")]
HEAT_BRANDS = [("恩乐曼", "SonoSafe 10"), ("丹佛斯", "SHARKY 775")]
VERIFY_ORGS = ["深圳市计量质量检测研究院", "广东省计量科学研究院", "广州计量检测技术研究院"]
CT_RATIOS = ["400/5", "300/5", "500/5", "200/5", "600/5", "800/5"]
TARIFFS = ["尖", "峰", "平", "谷"]

# 车站表计定义: (系统, 设备名, 类型, 日值范围)
STATION_METERS = [
    ("HV", "冷水机组1#", "智能电表", (1500, 3500)),
    ("HV", "冷水机组2#", "智能电表", (1500, 3500)),
    ("HV", "冷冻冷却水泵组", "智能电表", (300, 800)),
    ("HV", "冷却塔风机", "智能电表", (200, 500)),
    ("HV", "组合空调箱", "智能电表", (400, 900)),
    ("HV", "冷热量表", "冷热量表", (20, 80)),
    ("PL", "照明回路", "智能电表", (300, 700)),
    ("PL", "电扶梯电梯组", "智能电表", (400, 900)),
    ("WE", "给排水泵组", "智能电表", (150, 400)),
    ("WE", "给水表", "水表", (40, 120)),
    ("TR", "整流机组", "智能电表", (8000, 18000)),
    ("TR", "牵引馈线", "智能电表", (20000, 40000)),
    ("PQ", "谐波与功率因数监测", "智能电表", None),  # 功率因数 0.90-0.99
]
DEPOT_METERS = [
    ("DP", "检修库动力", "智能电表", (400, 900)),
    ("DP", "停车列检库", "智能电表", (300, 800)),
    ("DP", "办公照明", "智能电表", (150, 350)),
    ("DP", "污水处理", "水表", (20, 60)),
    ("DP", "洗车机", "智能电表", (80, 200)),
    ("DP", "充电桩", "智能电表", (200, 600)),
]
MAINSUB_METERS = [
    ("LS", "主所进线1#", "智能电表", (80000, 150000)),
    ("LS", "主所进线2#", "智能电表", (80000, 150000)),
    ("LS", "主变压器组", "智能电表", (40000, 80000)),
    ("PQ", "主所电能质量监测", "智能电表", None),
]
TRACTIONSUB_METERS = [
    ("TR", "整流机组1#", "智能电表", (30000, 60000)),
    ("TR", "整流机组2#", "智能电表", (30000, 60000)),
    ("TR", "直流馈线", "智能电表", (20000, 40000)),
]
DATA_SOURCE_DEF = [
    ("PF", "客流", "客流数据", "OPC UA", 300),
    ("OP", "行车", "行车数据", "OPC UA", 60),
    ("WX", "气象", "气象数据", "API", 600),
    ("RE", "可再生能源", "光伏发电数据", "Modbus-RTU", 900),
    ("ENV", "环境参数", "车站温湿度数据", "BACnet", 300),
]

PROTOCOL_BY_SYS = {"TR": "IEC 61850", "PQ": "OPC UA", "HV": "BACnet", "LS": "IEC 61850"}
DIURNAL = [0.35, 0.3, 0.3, 0.3, 0.4, 0.7, 1.0, 1.2, 1.1, 1.0, 0.95, 0.9,
           0.9, 0.95, 1.0, 0.9, 0.85, 0.9, 1.1, 1.15, 1.1, 0.95, 0.75, 0.5]


def ratio_value(ratio, scale):
    return ratio[0] + rng.random() * (ratio[1] - ratio[0])


def daily_value(kind, ratio):
    if kind == "功率因数":
        return round(rng.uniform(0.90, 0.99), 3)
    v = ratio_value(ratio, 1.0) * rng.uniform(0.85, 1.15)
    return round(v, 1)


# ---------------- 构建基础数据 ----------------
locations, circuits, meters = [], [], []
data_sources = []

for line in LINES:
    lid = line["line_id"]
    # 车站
    for idx, (code, name) in enumerate(STATION_DEF[lid]):
        stype = STATION_TYPE[lid][idx]
        loc = {
            "location_id": f"{lid}{code}", "line_id": lid, "location_name": name,
            "location_type": "车站", "station_type": stype + "站",
            "depth": round(rng.uniform(12, 26), 1) if stype == "地下" else 0,
            "platform_door": "全高" if stype == "地下" else "半高",
        }
        locations.append(loc)
        sys_seq = {"TR": 0, "HV": 0, "PL": 0, "WE": 0, "PQ": 0}
        for (sys_code, dev, mtype, ratio) in STATION_METERS:
            sys_seq[sys_code] += 1
            cid = f"{loc['location_id']}-{sys_code}-{sys_seq[sys_code]:02d}"
            circuits.append({"circuit_id": cid, "location_id": loc["location_id"],
                             "system_code": sys_code, "circuit_name": f"{dev}回路",
                             "voltage_level": "DC1500V" if sys_code == "TR" else "AC400V"})
            seq = len([m for m in meters if m["line_id"] == lid and m["location_id"] == loc["location_id"]]) + 1
            brand, model = rng.choice(ELECTRIC_BRANDS) if mtype == "智能电表" else (
                rng.choice(HEAT_BRANDS) if mtype == "冷热量表" else rng.choice(WATER_BRANDS))
            ct = rng.choice(CT_RATIOS)
            ct_num, ct_den = (int(x) for x in ct.split("/"))
            mult = ct_num // ct_den
            protocol = PROTOCOL_BY_SYS.get(sys_code, rng.choice(["Modbus-RTU", "DL/T645"]))
            meter = {
                "meter_id": f"{loc['location_id']}-{sys_code}-{seq:03d}",
                "meter_name": f"{name}{dev}",
                "meter_type": mtype, "brand": brand, "model": model,
                "asset_no": f"SZMC-{lid}-{rng.randint(100000, 999999)}",
                "status": "运行", "install_date": iso(d(rng.randint(-2500, -700)), "09:00:00")[:10],
                "commission_date": iso(d(rng.randint(-2400, -600)), "10:00:00")[:10],
                "line_id": lid, "location_id": loc["location_id"], "system_code": sys_code,
                "circuit_id": cid, "device_name": dev,
                "install_desc": f"{'环控' if sys_code == 'HV' else '低压' if sys_code == 'PL' else '设备'}电控室 "
                                f"{rng.choice(['A', 'B', 'C', 'D'])}柜 {rng.randint(1, 6)}回路",
                "protocol": protocol, "meter_addr": str(rng.randint(1, 247)),
                "baud": rng.choice([9600, 19200]), "data_bits": 8, "parity": rng.choice(["无", "偶"]),
                "port_type": "RS485", "vol_range": "0-500V", "cur_range": "0-5A",
                "ct_ratio": ct, "pt_ratio": "直连", "multiplier": mult,
                "pulse_const": rng.choice([1600, 3200, 6400]),
                "tariff": TARIFFS, "collect_interval": 1 if sys_code == "TR" else 10,
                "freeze_interval": rng.choice(["15分钟", "15分钟", "1小时"]),
                "upload_policy": rng.choice(["实时推送", "周期上送", "变化上送"]),
                "collect_profile": f"模板-{sys_code}-{'高速' if sys_code == 'TR' else '标准'}",
                "online_status": "在线", "last_heartbeat": iso(d(29), f"{rng.randint(0, 23):02d}:{rng.randint(0, 59):02d}:00"),
                "offline_duration": 0, "power_status": "正常", "fault_grade": "",
                "quality_status": "正常", "active_quality_types": [],
                "integrity_rate": round(rng.uniform(99.5, 100.0), 2), "timely_rate": round(rng.uniform(99.0, 99.9), 2),
            }
            meters.append(meter)
    # 车辆段
    dcode, dname = DEPOT_DEF[lid]
    loc = {"location_id": f"{lid}{dcode}", "line_id": lid, "location_name": dname,
           "location_type": "车辆段", "station_type": "", "depth": 0, "platform_door": ""}
    locations.append(loc)
    for i, (sys_code, dev, mtype, ratio) in enumerate(DEPOT_METERS, 1):
        cid = f"{loc['location_id']}-{sys_code}-{i:02d}"
        circuits.append({"circuit_id": cid, "location_id": loc["location_id"], "system_code": sys_code,
                         "circuit_name": f"{dev}回路", "voltage_level": "AC400V"})
        brand, model = rng.choice(WATER_BRANDS) if mtype == "水表" else rng.choice(ELECTRIC_BRANDS)
        seq = i
        meters.append({
            "meter_id": f"{loc['location_id']}-{sys_code}-{seq:03d}", "meter_name": f"{dname}{dev}",
            "meter_type": mtype, "brand": brand, "model": model,
            "asset_no": f"SZMC-{lid}-{rng.randint(100000, 999999)}", "status": "运行",
            "install_date": iso(d(rng.randint(-2500, -700)), "09:00:00")[:10],
            "commission_date": iso(d(rng.randint(-2400, -600)), "10:00:00")[:10],
            "line_id": lid, "location_id": loc["location_id"], "system_code": sys_code,
            "circuit_id": cid, "device_name": dev, "install_desc": f"{dname}动力配电柜 {rng.randint(1, 6)}回路",
            "protocol": "Modbus-RTU", "meter_addr": str(rng.randint(1, 247)),
            "baud": 9600, "data_bits": 8, "parity": "无", "port_type": "RS485",
            "vol_range": "0-500V", "cur_range": "0-5A", "ct_ratio": rng.choice(CT_RATIOS),
            "pt_ratio": "直连", "multiplier": 80, "pulse_const": 3200, "tariff": TARIFFS,
            "collect_interval": 10, "freeze_interval": "15分钟", "upload_policy": "周期上送",
            "collect_profile": "模板-DP-标准", "online_status": "在线",
            "last_heartbeat": iso(d(29), f"{rng.randint(0, 23):02d}:{rng.randint(0, 59):02d}:00"),
            "offline_duration": 0, "power_status": "正常", "fault_grade": "",
            "quality_status": "正常", "active_quality_types": [],
            "integrity_rate": round(rng.uniform(99.5, 100.0), 2), "timely_rate": round(rng.uniform(99.0, 99.9), 2),
        })
    # 主变电所 + 牵引变电所
    for subcode, subname in SUB_DEF[lid]:
        stype = "主变电所" if "主变电所" in subname else "牵引变电所"
        loc = {"location_id": subcode, "line_id": lid, "location_name": subname,
               "location_type": stype, "station_type": "", "depth": 0, "platform_door": ""}
        locations.append(loc)
        defs = MAINSUB_METERS if stype == "主变电所" else TRACTIONSUB_METERS
        for i, (sys_code, dev, mtype, ratio) in enumerate(defs, 1):
            cid = f"{subcode}-{sys_code}-{i:02d}"
            circuits.append({"circuit_id": cid, "location_id": subcode, "system_code": sys_code,
                             "circuit_name": f"{dev}回路", "voltage_level": "AC110kV" if stype == "主变电所" else "DC1500V"})
            brand, model = rng.choice(ELECTRIC_BRANDS)
            meters.append({
                "meter_id": f"{subcode}-{sys_code}-{i:03d}", "meter_name": f"{subname}{dev}",
                "meter_type": mtype, "brand": brand, "model": model,
                "asset_no": f"SZMC-{lid}-{rng.randint(100000, 999999)}", "status": "运行",
                "install_date": iso(d(rng.randint(-2500, -700)), "09:00:00")[:10],
                "commission_date": iso(d(rng.randint(-2400, -600)), "10:00:00")[:10],
                "line_id": lid, "location_id": subcode, "system_code": sys_code,
                "circuit_id": cid, "device_name": dev, "install_desc": f"{subname}高压室 {rng.randint(1, 4)}间隔",
                "protocol": PROTOCOL_BY_SYS.get(sys_code, "Modbus-RTU"), "meter_addr": str(rng.randint(1, 247)),
                "baud": 19200, "data_bits": 8, "parity": "偶", "port_type": "以太网",
                "vol_range": "0-500V", "cur_range": "0-5A", "ct_ratio": rng.choice(["600/5", "800/5"]),
                "pt_ratio": "110000/100" if stype == "主变电所" else "直连",
                "multiplier": 1320 if stype == "主变电所" else 120,
                "pulse_const": 6400, "tariff": TARIFFS, "collect_interval": 1,
                "freeze_interval": "15分钟", "upload_policy": "实时推送",
                "collect_profile": f"模板-{sys_code}-高速", "online_status": "在线",
                "last_heartbeat": iso(d(29), f"{rng.randint(0, 23):02d}:{rng.randint(0, 59):02d}:00"),
                "offline_duration": 0, "power_status": "正常", "fault_grade": "",
                "quality_status": "正常", "active_quality_types": [],
                "integrity_rate": round(rng.uniform(99.5, 100.0), 2), "timely_rate": round(rng.uniform(99.0, 99.9), 2),
            })
    # 关联数据源
    for i, (typecode, typename, dsname, proto, interval) in enumerate(DATA_SOURCE_DEF, 1):
        data_sources.append({
            "ds_id": f"DS-{lid}-{typecode}{i:02d}", "ds_name": f"{line['line_name']}{dsname}",
            "ds_type": typename, "line_id": lid, "protocol": proto,
            "collect_interval": interval, "status": "运行",
        })

# 编号去重排序
meters.sort(key=lambda m: m["meter_id"])
circuits.sort(key=lambda c: c["circuit_id"])
locations.sort(key=lambda l: l["location_id"])

# ---------------- 场景注入 ----------------
# 1) 离线表计（10 块，含主所/牵所）
offline_idx = [5, 17, 31, 47, 59, 71, 83, 101, 121, 149]
offline_meters = []
for i, oi in enumerate(offline_idx):
    if oi >= len(meters):
        continue
    m = meters[oi]
    m["online_status"] = "离线"
    m["offline_duration"] = rng.choice([45, 130, 320, 760, 1480, 2650, 4800])
    m["last_heartbeat"] = iso(d(29 - m["offline_duration"] // 1440), "08:15:00")
    m["integrity_rate"] = round(rng.uniform(90.0, 98.5), 2)
    m["timely_rate"] = round(rng.uniform(85.0, 96.0), 2)
    offline_meters.append(m)

# 2) 数据质量异常表计
spike_m1 = meters[23]   # 突变
spike_m2 = meters[77]
neg_m = meters[40]      # 负值
full_m = next(m for m in meters if m["system_code"] == "TR" and m["device_name"] == "牵引馈线" and m["line_id"] == "01")

def set_quality(m, types):
    m["quality_status"] = "可疑"
    m["active_quality_types"] = sorted(set(m["active_quality_types"] + list(types)))
    m["integrity_rate"] = round(min(m["integrity_rate"], rng.uniform(96.0, 98.8)), 2)

set_quality(spike_m1, ["突变"])
set_quality(spike_m2, ["突变"])
set_quality(neg_m, ["负值"])
set_quality(full_m, ["满码"])
for m in offline_meters:
    set_quality(m, ["空值"])

# 3) 工况异常
cond_meters = {
    "电压异常": meters[11], "电流过载": meters[53], "功率因数越限": meters[88],
    "相序错误": meters[7], "功率因数越限2": meters[112], "电流过载2": meters[140],
}
for m in list(cond_meters.values())[:2] + [cond_meters["相序错误"]]:
    m["power_status"] = "欠压" if m["power_status"] == "正常" else m["power_status"]
# 2 块电量不足（燃气表改电表语境，用普通电表）
meters[63]["power_status"] = "欠压"
meters[129]["power_status"] = "失电"

# 4) 表计状态：少量停用/故障/报废
for i in (9, 45, 97):
    meters[i]["status"] = "停用"
for i in (19, 133):
    meters[i]["status"] = "故障"
    meters[i]["online_status"] = "离线"
    meters[i]["offline_duration"] = rng.choice([300, 900])
    set_quality(meters[i], ["空值"])
meters[151]["status"] = "报废"

# 5) 检定信息 + 到期场景
verify_due = {"30": 5, "60": 4, "90": 3, "overdue": 2}
due_pool = rng.sample(range(len(meters)), sum(verify_due.values()) + 4)
due_iter = iter(due_pool)
due_map = []
for bucket, cnt in verify_due.items():
    for _ in range(cnt):
        due_map.append((meters[next(due_iter)], bucket))
# 其余正常周期
for m in meters:
    cycle = rng.choice([4, 6, 6, 6])
    last = d(rng.randint(-2000, -800))
    nxt = last + dt.timedelta(days=cycle * 365)
    m["last_verify_date"] = str(last)
    m["verify_org"] = rng.choice(VERIFY_ORGS)
    m["cert_no"] = f"JJ{last.year}-{rng.randint(10000, 99999)}"
    m["verify_result"] = "合格"
    m["next_verify_date"] = str(nxt)
    m["verify_cycle"] = cycle
for m, bucket in due_map:
    if bucket == "overdue":
        nxt = d(-rng.randint(5, 60))
        last = nxt - dt.timedelta(days=m["verify_cycle"] * 365)
    else:
        nxt = d(rng.randint(5, int(bucket)))
        last = nxt - dt.timedelta(days=m["verify_cycle"] * 365)
    m["last_verify_date"] = str(last)
    m["next_verify_date"] = str(nxt)

# ---------------- 读数序列 ----------------
readings_daily = {}
for m in meters:
    sys_code, mtype = m["system_code"], m["meter_type"]
    base_ratio = None
    for (sc, dev, tp, ratio) in STATION_METERS + DEPOT_METERS + MAINSUB_METERS + TRACTIONSUB_METERS:
        if dev == m["device_name"] and tp == m["meter_type"]:
            base_ratio = ratio
            break
    vals = []
    for off in range(DAYS):
        date = d(off)
        val = None
        # 空值：离线窗口内缺失
        if m["online_status"] == "离线" and off >= DAYS - 1 - m["offline_duration"] // 1440:
            vals.append(None)
            continue
        if m["meter_id"] == neg_m["meter_id"] and 4 <= off <= 6:
            val = round(-ratio_value(base_ratio or (100, 300), 1.0), 1)
        elif m["meter_id"] == full_m["meter_id"] and off >= 23:
            val = 999999.9
        elif m["meter_id"] == spike_m1["meter_id"] and off == 21:
            val = round(daily_value("功率因数" if base_ratio is None else "", base_ratio) * 8, 1) if base_ratio is None else round(ratio_value(base_ratio, 1.0) * 8, 1)
        elif m["meter_id"] == spike_m2["meter_id"] and off == 12:
            val = round(ratio_value(base_ratio, 1.0) * 8, 1)
        else:
            if base_ratio is None:
                val = daily_value("功率因数", None)
            else:
                val = daily_value("", base_ratio)
        vals.append(val)
    readings_daily[m["meter_id"]] = vals

# 15min 明细（24 块，2 天 192 点）
detail_pool = [spike_m1, spike_m2, neg_m, full_m, offline_meters[0], offline_meters[3]] + \
              [m for m in meters if m["system_code"] == "PQ"][:3] + \
              [m for m in meters if m["system_code"] == "TR" and m["collect_interval"] == 1][:6] + \
              [m for m in meters if m["device_name"] in ("主所进线1#", "主变压器组")][:4] + \
              [meters[i] for i in (2, 33, 66, 110, 143)]
detail_ids = sorted(set(m["meter_id"] for m in detail_pool))[:24]
readings_detail = {}
for mid in detail_ids:
    m = next(x for x in meters if x["meter_id"] == mid)
    base = 0
    for (sc, dev, tp, ratio) in STATION_METERS + DEPOT_METERS + MAINSUB_METERS + TRACTIONSUB_METERS:
        if dev == m["device_name"] and tp == m["meter_type"]:
            base = (ratio[0] + ratio[1]) / 2 if ratio else 0.95
            break
    if base == 0:
        base = 0.95
    series = []
    for day_off in (28, 29):
        day_vals = readings_daily[mid][day_off]
        day_base = base if day_vals else 0
        for h in range(24):
            for q in range(4):
                ts = iso(d(day_off), f"{h:02d}:{q * 15:02d}:00")
                if m["online_status"] == "离线" and day_off == 29 and h < 10:
                    series.append([ts, None])
                    continue
                v = day_base * DIURNAL[h] / 96 * rng.uniform(0.9, 1.1)
                if m["meter_id"] == spike_m1["meter_id"] and day_off == 28 and h == 10 and q == 2:
                    v *= 8
                if m["meter_id"] == neg_m["meter_id"] and day_off == 28:
                    v = -abs(v)
                if m["meter_id"] == full_m["meter_id"] and (day_off == 29 and h >= 8):
                    v = 999999.9
                series.append([ts, round(v, 1)])
    readings_detail[mid] = series

# ---------------- 事件 ----------------
quality_events = []
qe_id = 0
def add_qe(m, etype, start_off, end_off, desc, status):
    global qe_id
    qe_id += 1
    quality_events.append({
        "event_id": f"E-Q-{qe_id:05d}", "meter_id": m["meter_id"], "event_type": etype,
        "start_time": iso(d(start_off), f"{rng.randint(0, 23):02d}:{rng.randint(0, 59):02d}:00"),
        "end_time": iso(d(end_off), "23:59:59") if end_off is not None else None,
        "mark_status": status, "auto_flag": True,
        "handle_by": rng.choice(["王工", "李工", "张工"]) if status != "待确认" else "",
        "handle_time": iso(d(min(end_off if end_off is not None else 29, 29)), "10:00:00") if status != "待确认" else "",
        "description": desc,
    })

add_qe(spike_m1, "突变", 21, 21, f"读数由 {readings_daily[spike_m1['meter_id']][20]:.0f} kWh 突增至 {readings_daily[spike_m1['meter_id']][21]:.0f} kWh，疑似倍率错配或外部干扰", "待确认")
add_qe(spike_m2, "突变", 12, 12, "日读数较前一日突增 8 倍，超出合理波动范围", "待确认")
add_qe(neg_m, "负值", 4, 6, "读数连续 3 天为负值，疑似 CT 极性接反或接线错误", "已确认")
add_qe(full_m, "满码", 23, 26, "读数连续达到表计最大量程 999999.9，疑似满码溢出", "待确认")
for i, m in enumerate(offline_meters[:8]):
    start_off = DAYS - 1 - m["offline_duration"] // 1440
    add_qe(m, "空值", start_off, 26, f"通信中断导致数据缺失，离线时长 {m['offline_duration']} 分钟", "已排除" if i % 3 == 0 else ("已确认" if i % 2 == 0 else "待确认"))
for i in (9, 19):
    m = meters[i]
    add_qe(m, "空值", 24, 26, "表计故障停机，无数据上传", "待确认")
# 额外散布事件
extra_defs = [(33, "突变", 8, 8, "读数短时跳变后恢复，疑似采集干扰"), (57, "满码", 18, 18, "单日读数达到量程上限"),
              (70, "负值", 15, 15, "单日读数为负，已复核接线"), (95, "突变", 25, 25, "读数突增 5 倍，正在排查")]
for idx, etype, s, e, desc in extra_defs:
    add_qe(meters[idx], etype, s, e, desc, rng.choice(["待确认", "已确认", "已排除"]))

status_events = []
se_id = 0
def add_se(m, etype, level, start_off, end_off, active=True):
    global se_id
    se_id += 1
    status_events.append({
        "event_id": f"E-S-{se_id:05d}", "meter_id": m["meter_id"], "event_type": etype,
        "level": level, "start_time": iso(d(start_off), f"{rng.randint(0, 23):02d}:15:00"),
        "end_time": iso(d(end_off), "09:00:00") if end_off is not None else None,
        "status": "活动中" if active else "已恢复",
    })

for m in offline_meters:
    lv = "重要" if m["system_code"] in ("TR", "LS") else "一般"
    add_se(m, "离线", lv, DAYS - 1 - m["offline_duration"] // 1440, None, True)
for name, m in cond_meters.items():
    add_se(m, name.replace("2", ""), "重要", 24, 27, True)
add_se(meters[63], "电量不足", "一般", 22, 23, False)
add_se(meters[129], "电量不足", "紧急", 25, None, True)

# ---------------- 档案 / 检定履历 / 轮换 ----------------
archives = []
aid = 0
for m in meters:
    def add_arc(ftype, fname, date_off, period=""):
        global aid
        aid += 1
        archives.append({"archive_id": f"A-{aid:05d}", "meter_id": m["meter_id"], "file_type": ftype,
                         "file_name": fname, "upload_date": str(d(date_off)), "cert_period": period})
    add_arc("使用说明书", f"{m['brand']}{m['model']}使用说明书.pdf", -2000)
    add_arc("出厂合格证", f"{m['brand']}{m['model']}出厂合格证.pdf", -2000)
    last_yr = int(m["last_verify_date"][:4])
    add_arc("检定校准证书", f"{last_yr}年度检定证书.pdf", -30, f"{last_yr - m['verify_cycle']}-{last_yr}")
    if rng.random() < 0.85:
        add_arc("检定校准证书", f"{last_yr - m['verify_cycle']}年度检定证书.pdf", -60, f"{last_yr - 2 * m['verify_cycle']}-{last_yr - m['verify_cycle']}")
    if rng.random() < 0.2:
        add_arc("维修记录", f"维修工单-{rng.randint(1000, 9999)}.pdf", rng.randint(-800, -30))
    if rng.random() < 0.08:
        add_arc("变更记录", f"参数变更记录-{rng.randint(1000, 9999)}.pdf", rng.randint(-300, -10))

verifications = []
vid = 0
for m in meters:
    last = dt.date.fromisoformat(m["last_verify_date"])
    for k in range(rng.choice([1, 2, 2])):
        vid += 1
        vdate = last - dt.timedelta(days=k * m["verify_cycle"] * 365)
        verifications.append({
            "verify_id": f"V-{vid:05d}", "meter_id": m["meter_id"], "verify_date": str(vdate),
            "org": rng.choice(VERIFY_ORGS), "cert_no": f"JJ{vdate.year}-{rng.randint(10000, 99999)}",
            "result": rng.choice(["合格", "合格", "合格", "复检中"]), "valid_until": str(vdate + dt.timedelta(days=m["verify_cycle"] * 365)),
            "remark": "",
        })

replacements = []
rid = 0
for idx in (9, 19, 45, 97, 151):
    m = meters[idx]
    rid += 1
    old_seq = 900 + rid
    replacements.append({
        "replace_id": f"R-{rid:05d}", "old_meter_id": m["meter_id"][:-3] + f"{old_seq:03d}",
        "old_brand": rng.choice(ELECTRIC_BRANDS)[0], "old_model": rng.choice(ELECTRIC_BRANDS)[1],
        "old_install_date": iso(d(rng.randint(-2800, -1500)), "09:00:00")[:10],
        "new_meter_id": m["meter_id"], "new_brand": m["brand"], "new_model": m["model"],
        "replace_date": m["install_date"], "reason": "故障更换" if m["status"] == "故障" else ("到期轮换" if m["status"] == "停用" else "报废更换"),
        "operator": rng.choice(["王工", "李工"]), "remark": "",
    })

# ---------------- 采集任务 ----------------
tasks = []
tid = 0
def add_task(tt, name, scope, period, result, status, stats=None, snapshot=None):
    global tid
    tid += 1
    tasks.append({
        "task_id": f"T-{tt[:1] if tt != '定时自动' else 'A'}-{tid:04d}", "task_type": tt, "task_name": name,
        "scope": scope, "period": period, "last_run": iso(d(29), f"{rng.randint(0, 23):02d}:{rng.randint(0, 59):02d}:00"),
        "last_result": result, "next_run": iso(d(29), "23:59:59"), "task_status": status,
        "stats": stats or {}, "config_snapshot": snapshot,
    })

for line in LINES:
    add_task("定时自动", f"{line['line_name']}全线路 15min 周期抄表", f"{line['line_name']}全线路", "15min", "成功", "执行中",
             {"success": 66, "fail": 0, "timeout": 0})
    add_task("定时自动", f"{line['line_name']}日冻结数据采集", f"{line['line_name']}全线路", "1日", "成功", "执行中",
             {"success": 66, "fail": 0, "timeout": 0})
add_task("手动即时", "即时抄表：01LH-HV-001 等 3 块表计", "01LH-HV-001 / 01LH-HV-002 / 01LH-HV-003", "单次", "成功", "待执行",
         {"success": 3, "fail": 0, "timeout": 0})
add_task("批量召测", "批量召测：11号线前海湾站", "11号线 前海湾站（13 块表计）", "单次", "部分失败", "待执行",
         {"success": 11, "fail": 1, "timeout": 1})
add_task("远程配置", "远程配置：修改冻结周期（01LH-HV-001）", "01LH-HV-001", "单次", "成功", "待执行",
         snapshot={
             "meter_id": "01LH-HV-001",
             "before": {"freeze_interval": "15分钟", "upload_policy": "周期上送"},
             "after": {"freeze_interval": "1小时", "upload_policy": "周期上送"},
             "approved_by": "李工", "approved_at": iso(d(28), "14:30:00"), "remark": "按计量结算要求调整冻结周期",
         })

# ---------------- 数据质量 KPI ----------------
quality_kpi = []
for line in LINES:
    for off in range(DAYS):
        dip = line["line_id"] == "03" and off in (9, 10, 11)
        integrity = round(rng.uniform(98.3, 98.9), 2) if dip else round(rng.uniform(99.5, 99.9), 2)
        quality_kpi.append({
            "date": str(d(off)), "line_id": line["line_id"],
            "integrity": integrity, "timely": round(rng.uniform(99.0, 99.7), 2),
            "pending": qe_id // 3,  # 占位，前端以 events 实算
        })

mock = {
    "meta": {"generated_at": str(TODAY), "seed": SEED, "meter_count": len(meters),
             "data_source_count": len(data_sources), "detail_meter_count": len(readings_detail)},
    "lines": LINES, "systems": SYSTEMS, "locations": locations, "circuits": circuits,
    "meters": meters, "dataSources": data_sources,
    "readingsDaily": readings_daily, "readingsDetail": readings_detail,
    "qualityEvents": quality_events, "statusEvents": status_events,
    "verifications": verifications, "replacements": replacements,
    "archives": archives, "tasks": tasks, "qualityKpi": quality_kpi,
}

with open("mock.js", "w", encoding="utf-8") as f:
    f.write("window.MOCK = ")
    json.dump(mock, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

print(f"meters={len(meters)} dataSources={len(data_sources)} circuits={len(circuits)} locations={len(locations)}")
print(f"qualityEvents={len(quality_events)} statusEvents={len(status_events)} verifications={len(verifications)}")
print(f"archives={len(archives)} replacements={len(replacements)} tasks={len(tasks)}")
print(f"readingsDaily={len(readings_daily)} readingsDetail={len(readings_detail)}")
