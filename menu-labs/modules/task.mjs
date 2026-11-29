export const spec = {
  "question": "失败的采集任务还能不能重试？",
  "basis": "按任务编号核对成功回执；成功立即停止。未成功时比较已尝试次数与上限。",
  "action": "记录本次回执，只对未成功且未达上限的任务补采。",
  "base": {
    "任务号": "COL-01",
    "成功回执": false,
    "已尝试": 1,
    "最多尝试": 3
  },
  "cases": [
    {
      "name": "可重试",
      "patch": {},
      "status": "待处理",
      "facts": {
        "下一步": "补采"
      }
    },
    {
      "name": "达到重试上限",
      "patch": {
        "已尝试": 3
      },
      "status": "待处理",
      "facts": {
        "下一步": "转人工"
      }
    },
    {
      "name": "已收到成功回执",
      "patch": {
        "成功回执": true
      },
      "status": "通过",
      "facts": {
        "下一步": "停止调度"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const {任务号,成功回执,已尝试,最多尝试}=input
  check(Number.isInteger(已尝试)&&Number.isInteger(最多尝试)&&最多尝试>0,'尝试次数需为整数')
  const next=成功回执?'停止调度':已尝试>=最多尝试?'转人工':'补采'
  return {status:成功回执?'通过':'待处理',facts:{任务号,下一步:next,剩余次数:成功回执?0:Math.max(0,最多尝试-已尝试)}}
}
