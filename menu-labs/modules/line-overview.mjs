export const spec = {
  "question": "某线路工作日的能耗变化来自哪个站？",
  "basis": "逐站对照同类运营日，计算实际与同期电量之差，并找出最大正向贡献。",
  "action": "核对同类日与站点覆盖，再排查贡献最高的站。",
  "base": {
    "提醒涨幅百分比": 10,
    "车站": [
      {
        "站": "甲站",
        "同期kWh": 1000,
        "实际kWh": 1030
      },
      {
        "站": "乙站",
        "同期kWh": 2000,
        "实际kWh": 1970
      }
    ]
  },
  "cases": [
    {
      "name": "两站相抵",
      "patch": {},
      "status": "通过",
      "facts": {
        "线网内本线变化kWh": 0
      }
    },
    {
      "name": "乙站用电突增",
      "patch": {
        "车站": [
          {
            "站": "甲站",
            "同期kWh": 1000,
            "实际kWh": 1030
          },
          {
            "站": "乙站",
            "同期kWh": 2000,
            "实际kWh": 2500
          }
        ]
      },
      "status": "待处理",
      "facts": {
        "最大增长站": "乙站",
        "涨幅百分比": 17.67
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const rows=input.车站,ref=total(rows.map(r=>r.同期kWh))
  check(ref>0&&new Set(rows.map(r=>r.站)).size===rows.length,'需同一线路各站唯一记录且有同期基数')
  const changes=rows.map(r=>r.实际kWh-r.同期kWh),delta=total(changes),pct=delta/ref*100
  return {status:pct>input.提醒涨幅百分比?'待处理':'通过',facts:{线网内本线变化kWh:delta,涨幅百分比:round(pct),最大增长站:Math.max(...changes)>0?rows[changes.indexOf(Math.max(...changes))].站:'无'}}
}
