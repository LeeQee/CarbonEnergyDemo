export const spec = {
  "question": "已下发的节能策略是否真正执行并达到目标？",
  "basis": "用执行回执判断是否实施，在可比工况按计划基线减执行电量，核对目标和计划截止日。",
  "action": "查看延期原因和执行回执，补录新窗口实测电量复核达成率。",
  "base": {
    "策略": "环控分时运行",
    "计划日": 10,
    "当前日": 12,
    "已回执": true,
    "基线kWh": 1000,
    "实测kWh": 890,
    "目标节能kWh": 100
  },
  "cases": [
    {
      "name": "有回执且达标",
      "patch": {},
      "status": "通过",
      "facts": {
        "确认节能kWh": 110,
        "执行状态": "已完成"
      }
    },
    {
      "name": "已延期无回执",
      "patch": {
        "已回执": false
      },
      "status": "待处理",
      "facts": {
        "确认节能kWh": 0,
        "执行状态": "已延期"
      }
    },
    {
      "name": "已执行未达标",
      "patch": {
        "实测kWh": 950
      },
      "status": "待处理",
      "facts": {
        "达成率百分比": 50
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.目标节能kWh>0,'需正的计划节能目标')
  const saved=input.已回执?input.基线kWh-input.实测kWh:0
  const state=!input.已回执?(input.当前日>input.计划日?'已延期':'待启动'):saved>=input.目标节能kWh?'已完成':'未达目标'
  return {status:state==='已完成'?'通过':'待处理',facts:{执行状态:state,确认节能kWh:saved,达成率百分比:round(100*saved/input.目标节能kWh)}}
}
