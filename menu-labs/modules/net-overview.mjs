export const spec = {
  "question": "如何把各线路的用电量汇成线网日报？",
  "basis": "同一业务日、同一结算边界逐线路汇总。客流强度用总电量除以总乘次。",
  "action": "补齐线路日报，检查线路重复与单位，再生成汇总。",
  "base": {
    "应报线路数": 3,
    "日报": [
      {
        "线路": "1号线",
        "电量kWh": 24000,
        "人次": 60000
      },
      {
        "线路": "3号线",
        "电量kWh": 15000,
        "人次": 30000
      },
      {
        "线路": "11号线",
        "电量kWh": 21000,
        "人次": 30000
      }
    ]
  },
  "cases": [
    {
      "name": "三线汇总",
      "patch": {},
      "status": "通过",
      "facts": {
        "总电量kWh": 60000,
        "每人次kWh": 0.5
      }
    },
    {
      "name": "少一条线路",
      "patch": {
        "应报线路数": 4
      },
      "status": "待处理",
      "facts": {
        "缺报": 1
      }
    },
    {
      "name": "重复日报",
      "patch": {
        "日报": [
          {
            "线路": "1号线",
            "电量kWh": 20,
            "人次": 40
          },
          {
            "线路": "1号线",
            "电量kWh": 30,
            "人次": 60
          }
        ]
      },
      "status": "资料不足",
      "facts": {}
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const rows=input.日报,energy=total(rows.map(r=>r.电量kWh)),trips=total(rows.map(r=>r.人次))
  check(trips>0&&new Set(rows.map(r=>r.线路)).size===rows.length,'检查重复线路或零客流')
  const missing=input.应报线路数-rows.length
  check(Number.isInteger(missing)&&missing>=0,'应报线路范围不一致')
  return {status:missing?'待处理':'通过',facts:{总电量kWh:energy,每人次kWh:round(energy/trips,3),缺报:missing}}
}
