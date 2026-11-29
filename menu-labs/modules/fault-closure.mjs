export const spec = {
  "question": "维修完成后，复测不合格的工单能否结案？",
  "basis": "按派单、接单、维修、复测的顺序流转，复测失败回到维修。验收通过后才接收归档。",
  "action": "查看阻塞动作，补上维修、复测与验收记录。",
  "base": {
    "工单": "WO-18",
    "事件": [
      "派单",
      "接单",
      "维修",
      "复测合格",
      "归档"
    ]
  },
  "cases": [
    {
      "name": "正常结案",
      "patch": {},
      "status": "通过",
      "facts": {
        "最终状态": "已归档"
      }
    },
    {
      "name": "复测失败直接归档",
      "patch": {
        "事件": [
          "派单",
          "接单",
          "维修",
          "复测失败",
          "归档"
        ]
      },
      "status": "待处理",
      "facts": {
        "最终状态": "待维修",
        "阻塞动作": "归档"
      }
    },
    {
      "name": "返修复测合格",
      "patch": {
        "事件": [
          "派单",
          "接单",
          "维修",
          "复测失败",
          "维修",
          "复测合格",
          "归档"
        ]
      },
      "status": "通过",
      "facts": {
        "返修次数": 1
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const transitions={待派单:{派单:'待接单'},待接单:{接单:'待维修'},待维修:{维修:'待复测'},待复测:{复测合格:'待归档',复测失败:'待维修'},待归档:{归档:'已归档'},已归档:{}}
  let stage='待派单',blocked='无',rework=0
  for(const event of input.事件){
   const next=Object.hasOwn(transitions[stage],event)?transitions[stage][event]:null
   if(!next){blocked=event;break}
   stage=next;if(event==='复测失败')rework++
  }
  return {status:stage==='已归档'&&blocked==='无'?'通过':'待处理',facts:{工单:input.工单,最终状态:stage,返修次数:rework,阻塞动作:blocked}}
}
