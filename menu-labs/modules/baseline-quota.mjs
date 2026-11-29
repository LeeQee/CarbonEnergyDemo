export const spec = {
  "question": "定额怎样从历史同类日得到，超额后找谁核查？",
  "basis": "取同类型站、同一运营班次的历史日能耗中位数，乘预算系数作为定额；独立日实际与其对比。",
  "action": "复核同类日、预算审批和超额原因，确认后再下达。",
  "base": {
    "同类日kWh": [
      960,
      1000,
      1010,
      1020,
      1150
    ],
    "预算系数": 1.05,
    "独立日kWh": 1030,
    "外界工况变化": false,
    "设备告警": false,
    "审批通过": true
  },
  "cases": [
    {
      "name": "匹配基准",
      "patch": {},
      "status": "通过",
      "facts": {
        "中位基准kWh": 1010,
        "定额kWh": 1060.5
      }
    },
    {
      "name": "设备异常超额",
      "patch": {
        "独立日kWh": 1200,
        "设备告警": true
      },
      "status": "待处理",
      "facts": {
        "原因线索": "设备原因"
      }
    },
    {
      "name": "条件变化",
      "patch": {
        "独立日kWh": 1250,
        "外界工况变化": true
      },
      "status": "待处理",
      "facts": {
        "原因线索": "外部条件"
      }
    },
    {
      "name": "未审批",
      "patch": {
        "审批通过": false
      },
      "status": "待处理",
      "facts": {
        "原因线索": "待审批"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const h=[...input.同类日kWh].sort((a,b)=>a-b),mid=Math.floor(h.length/2)
  check(h.length>=3&&input.预算系数>0,'至少三个可比日且预算系数为正')
  const median=h.length%2?h[mid]:(h[mid-1]+h[mid])/2,quota=median*input.预算系数
  check(quota>0,'定额基准为零')
  const reason=!input.审批通过?'待审批':input.独立日kWh<=quota?'正常':input.外界工况变化?'外部条件':input.设备告警?'设备原因':'管理原因待核'
  return {status:reason==='正常'?'通过':'待处理',facts:{中位基准kWh:median,定额kWh:round(quota),偏差百分比:round(100*(input.独立日kWh-quota)/quota),原因线索:reason}}
}
