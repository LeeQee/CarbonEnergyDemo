export const spec = {
  "question": "同一测点连续越限该发几条预警？",
  "basis": "按时间扫描开放事件，越限开启、回到恢复阈值关闭；中间区间沿用上次状态。",
  "action": "核对开启、恢复阈值与采样顺序，区分重复通知和新的事件。",
  "base": {
    "开启kW": 500,
    "恢复kW": 470,
    "分钟负荷kW": [
      450,
      510,
      505,
      495,
      465
    ]
  },
  "cases": [
    {
      "name": "同一事件恢复",
      "patch": {},
      "status": "通过",
      "facts": {
        "事件数": 1,
        "已恢复": 1
      }
    },
    {
      "name": "持续越限不重复派单",
      "patch": {
        "分钟负荷kW": [
          480,
          520,
          530,
          510
        ]
      },
      "status": "待处理",
      "facts": {
        "事件数": 1,
        "已恢复": 0
      }
    },
    {
      "name": "恢复后再次越限",
      "patch": {
        "分钟负荷kW": [
          510,
          460,
          520
        ]
      },
      "status": "待处理",
      "facts": {
        "事件数": 2,
        "已恢复": 1
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.开启kW>input.恢复kW,'开启阈值必须高于恢复阈值')
  let open=false,count=0,closed=0
  for(const v of input.分钟负荷kW){
   if(!open&&v>=input.开启kW){open=true;count++}
   else if(open&&v<=input.恢复kW){open=false;closed++}
  }
  return {status:open?'待处理':'通过',facts:{事件数:count,已恢复:closed,当前状态:open?'告警中':'正常'}}
}
