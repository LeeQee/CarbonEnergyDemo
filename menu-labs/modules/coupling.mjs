export const spec = {
  "question": "同一站客流变大时，原有冷源出力是否仍适配？",
  "basis": "用历史同站样本分离待机、客流与室外温升贡献，再用独立场景核对实际冷量和舒适区。教学样本每次仅改变一个因素。",
  "action": "核对瞬时在站人数与同时段外气，再结合温度、通风反馈复核运行建议。",
  "base": {
    "历史基准冷量kW": 100,
    "增客试验人数": 500,
    "增客试验冷量kW": 150,
    "升温试验度数": 5,
    "升温试验冷量kW": 160,
    "当前增客人数": 300,
    "当前温升度数": 3,
    "实测冷量kW": 165,
    "站温摄氏度": 25,
    "风量合格": true
  },
  "cases": [
    {
      "name": "客流气象匹配",
      "patch": {},
      "status": "通过",
      "facts": {
        "期望冷量kW": 166,
        "客流贡献kW": 30
      }
    },
    {
      "name": "客流突增且温度偏高",
      "patch": {
        "当前增客人数": 1200,
        "站温摄氏度": 29
      },
      "status": "待处理",
      "facts": {
        "期望冷量kW": 256,
        "建议": "复核供冷不足"
      }
    },
    {
      "name": "富余冷量且过冷",
      "patch": {
        "实测冷量kW": 240,
        "站温摄氏度": 21
      },
      "status": "待处理",
      "facts": {
        "建议": "评估减少供冷"
      }
    },
    {
      "name": "通风反馈不足",
      "patch": {
        "风量合格": false
      },
      "status": "待处理",
      "facts": {
        "建议": "先复核通风约束"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.增客试验人数>0&&input.升温试验度数>0,'训练对照须有温度及客流变化')
  const base=input.历史基准冷量kW
  const passenger=(input.增客试验冷量kW-base)/input.增客试验人数*input.当前增客人数
  const climate=(input.升温试验冷量kW-base)/input.升温试验度数*input.当前温升度数
  check(passenger>=0&&climate>=0,'训练对照工况不匹配')
  const expected=base+passenger+climate,excess=input.实测冷量kW-expected
  const advice=!input.风量合格?'先复核通风约束':excess < -20 && input.站温摄氏度>27?'复核供冷不足':excess>20&&input.站温摄氏度<23?'评估减少供冷':'保持观察'
  return {status:advice==='保持观察'?'通过':'待处理',facts:{期望冷量kW:round(expected),客流贡献kW:round(passenger),外气贡献kW:round(climate),建议:advice}}
}
