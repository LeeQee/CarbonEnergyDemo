export const spec = {
  "question": "哪只表断联，哪只表还在上报但读数滞后？",
  "basis": "用当前分钟减最后通信时间及最后有效读数时间。先判断离线，再判断数据滞后。",
  "action": "对照网关心跳和读数时间，恢复采集后再录入新的时间戳。",
  "base": {
    "当前分钟": 120,
    "最后心跳分钟": 119,
    "最后读数分钟": 116,
    "超时分钟": 10
  },
  "cases": [
    {
      "name": "正常上报",
      "patch": {},
      "status": "通过",
      "facts": {
        "状态": "在线"
      }
    },
    {
      "name": "通信断开",
      "patch": {
        "最后心跳分钟": 101
      },
      "status": "待处理",
      "facts": {
        "状态": "离线"
      }
    },
    {
      "name": "心跳存在但读数过期",
      "patch": {
        "最后读数分钟": 99
      },
      "status": "待处理",
      "facts": {
        "状态": "数据滞后"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const {当前分钟,最后心跳分钟,最后读数分钟,超时分钟}=input
  check(当前分钟>=Math.max(最后心跳分钟,最后读数分钟)&&超时分钟>0,'需要同一时钟与正超时窗口')
  const age=当前分钟-最后心跳分钟, lag=当前分钟-最后读数分钟
  const state=age>超时分钟?'离线':lag>超时分钟?'数据滞后':'在线'
  return {status:state==='在线'?'通过':'待处理',facts:{状态:state,心跳间隔分钟:age,读数延迟分钟:lag}}
}
