export const spec = {
  "question": "电量最大的线路是否就最费电？",
  "basis": "用相同版本的电量和客运周转量求单位能耗，由低到高排名，并列最优一同列出。",
  "action": "先统一口径、比较周期和客运周转量，再按强度解释排名。",
  "base": {
    "线路": [
      {
        "名": "1号线",
        "kWh": 6000,
        "人公里": 20000,
        "版本": "V2"
      },
      {
        "名": "3号线",
        "kWh": 4000,
        "人公里": 10000,
        "版本": "V2"
      },
      {
        "名": "11号线",
        "kWh": 5000,
        "人公里": 12500,
        "版本": "V2"
      }
    ]
  },
  "cases": [
    {
      "name": "三线同口径",
      "patch": {},
      "status": "通过",
      "facts": {
        "最优线路": "1号线",
        "最优每人公里kWh": 0.3
      }
    },
    {
      "name": "版本不同禁止排名",
      "patch": {
        "线路": [
          {
            "名": "1号线",
            "kWh": 6000,
            "人公里": 20000,
            "版本": "V1"
          },
          {
            "名": "3号线",
            "kWh": 4000,
            "人公里": 10000,
            "版本": "V2"
          }
        ]
      },
      "status": "资料不足",
      "facts": {}
    },
    {
      "name": "并列最优",
      "patch": {
        "线路": [
          {
            "名": "甲",
            "kWh": 60,
            "人公里": 200,
            "版本": "V1"
          },
          {
            "名": "乙",
            "kWh": 30,
            "人公里": 100,
            "版本": "V1"
          }
        ]
      },
      "status": "通过",
      "facts": {
        "最优线路": "甲、乙"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const rows=input.线路
  check(rows.length>=2&&rows.every(r=>r.人公里>0)&&new Set(rows.map(r=>r.版本)).size===1,'至少两条线路，分母有效且口径版本一致')
  const values=rows.map(r=>r.kWh/r.人公里),best=Math.min(...values)
  return {status:'通过',facts:{最优线路:rows.filter((r,i)=>Math.abs(values[i]-best)<1e-9).map(r=>r.名).join('、'),最优每人公里kWh:round(best,4),逐线强度:rows.map((r,i)=>r.名+' '+round(values[i],4)).join(' / ')}}
}
