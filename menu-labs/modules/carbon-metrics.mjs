export const spec = {
  "question": "相同购电量在不同客运周转量下，碳强度怎样变化？",
  "basis": "购电 kWh × 模拟因子 kgCO₂/kWh 得 kgCO₂，再除以人公里计算运营强度。",
  "action": "确认因子版本、计量期与周转量一致，再解释强度变化。",
  "base": {
    "购电kWh": 10000,
    "因子kg每kWh": 0.55,
    "客运人公里": 100000,
    "目标克每人公里": 60
  },
  "cases": [
    {
      "name": "正常客流",
      "patch": {},
      "status": "通过",
      "facts": {
        "排放吨": 5.5,
        "克每人公里": 55
      }
    },
    {
      "name": "同能耗低周转",
      "patch": {
        "客运人公里": 50000
      },
      "status": "待处理",
      "facts": {
        "克每人公里": 110
      }
    },
    {
      "name": "缺少周转量",
      "patch": {
        "客运人公里": 0
      },
      "status": "资料不足",
      "facts": {}
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.客运人公里>0,'缺少可用的客运周转量')
  const kg=input.购电kWh*input.因子kg每kWh,intensity=kg*1000/input.客运人公里
  return {status:intensity>input.目标克每人公里?'待处理':'通过',facts:{排放吨:round(kg/1000,3),克每人公里:round(intensity)}}
}
