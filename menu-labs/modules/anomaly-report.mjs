export const spec = {
  "question": "已派单是否就能计入异常闭环率？",
  "basis": "逐案关联工单，只有同时具备工单号和复核通过标记才计为闭环；平均时长只计算已闭环事件。",
  "action": "找到待复核事件和对应工单，补录实际复核后重新生成统计。",
  "base": {
    "事件": [
      {
        "编号": "A01",
        "成因": "设备能效劣化",
        "工单": "W01",
        "已复核": true,
        "处置小时": 6
      },
      {
        "编号": "A02",
        "成因": "运行策略不当",
        "工单": "W02",
        "已复核": true,
        "处置小时": 10
      }
    ]
  },
  "cases": [
    {
      "name": "两案闭环",
      "patch": {},
      "status": "通过",
      "facts": {
        "闭环率百分比": 100,
        "平均处置小时": 8
      }
    },
    {
      "name": "派单未复核",
      "patch": {
        "事件": [
          {
            "编号": "A01",
            "成因": "设备能效劣化",
            "工单": "W01",
            "已复核": true,
            "处置小时": 6
          },
          {
            "编号": "A02",
            "成因": "运行策略不当",
            "工单": "W02",
            "已复核": false,
            "处置小时": 10
          }
        ]
      },
      "status": "待处理",
      "facts": {
        "闭环率百分比": 50,
        "待核事件": "A02"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const rows=input.事件
  check(new Set(rows.map(r=>r.编号)).size===rows.length,'存在重复事件编号')
  const closed=rows.filter(r=>r.已复核&&r.工单!=='未派单')
  return {status:closed.length===rows.length?'通过':'待处理',facts:{闭环率百分比:round(closed.length/rows.length*100),平均处置小时:closed.length?round(average(closed.map(r=>r.处置小时))):'无',待核事件:rows.filter(r=>!closed.includes(r)).map(r=>r.编号).join('、')||'无'}}
}
