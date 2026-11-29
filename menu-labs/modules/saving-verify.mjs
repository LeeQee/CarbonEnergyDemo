export const spec = {
  "question": "项目申报的节能量能否由独立计量复算？",
  "basis": "校正基线减实测得到净节能量，以独立复算量为分母核对申报误差；复核通过才可认定。",
  "action": "追溯项目基准版本、表计周期和外部影响，再核实认定依据。",
  "base": {
    "项目": "冷站变频改造",
    "校正基线kWh": 12000,
    "实测kWh": 10000,
    "申报节能kWh": 2050,
    "允许误差百分比": 10,
    "复核已签": true
  },
  "cases": [
    {
      "name": "可认定",
      "patch": {},
      "status": "通过",
      "facts": {
        "可认定kWh": 2000,
        "误差百分比": 2.5
      }
    },
    {
      "name": "申报偏高",
      "patch": {
        "申报节能kWh": 2500
      },
      "status": "待处理",
      "facts": {
        "可认定kWh": 0,
        "误差百分比": 25
      }
    },
    {
      "name": "未签核",
      "patch": {
        "复核已签": false
      },
      "status": "待处理",
      "facts": {
        "可认定kWh": 0
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const saved=input.校正基线kWh-input.实测kWh
  const error=saved>0?100*Math.abs(input.申报节能kWh-saved)/saved:null
  const accepted=input.复核已签&&saved>0&&error<=input.允许误差百分比
  return {status:accepted?'通过':'待处理',facts:{项目:input.项目,复算节能kWh:saved,误差百分比:error===null?'无正节能量':round(error),可认定kWh:accepted?saved:0}}
}
