export const spec = {
  "question": "同一份能耗报表能否重现变更前的计算口径？",
  "basis": "按报表指定版本取映射公式。V1 用全站电量，V2 扣除外租后除以乘次，分别留存结果。",
  "action": "对照报表锁定的版本重算；未知口径先补登记。",
  "base": {
    "总电量kWh": 10000,
    "外租kWh": 1500,
    "乘次": 20000,
    "指定版本": "V2"
  },
  "cases": [
    {
      "name": "现行版",
      "patch": {},
      "status": "通过",
      "facts": {
        "每乘次kWh": 0.425
      }
    },
    {
      "name": "重放历史版",
      "patch": {
        "指定版本": "V1"
      },
      "status": "通过",
      "facts": {
        "每乘次kWh": 0.5
      }
    },
    {
      "name": "版本不存在",
      "patch": {
        "指定版本": "V9"
      },
      "status": "资料不足",
      "facts": {}
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.乘次>0&&input.外租kWh<=input.总电量kWh,'核查客流分母和外租电量')
  check(['V1','V2'].includes(input.指定版本),'未知指标口径')
  const v1=input.总电量kWh/input.乘次,v2=(input.总电量kWh-input.外租kWh)/input.乘次
  return {status:'通过',facts:{报表版本:input.指定版本,每乘次kWh:round(input.指定版本==='V1'?v1:v2,4),历史V1:round(v1,4),现行V2:round(v2,4)}}
}
