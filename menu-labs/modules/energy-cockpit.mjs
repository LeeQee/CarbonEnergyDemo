export const spec = {
  "question": "大屏上的总负荷是不是同一时刻的快照？",
  "basis": "对照每条线路上报时间与快照时钟，只合计新鲜样本，同时披露过期线路。",
  "action": "核对时钟和断流来源，恢复更新后复测总负荷。",
  "base": {
    "当前秒": 100,
    "刷新期限秒": 5,
    "线路快照": [
      {
        "线路": "1号线",
        "秒": 98,
        "kW": 2000
      },
      {
        "线路": "3号线",
        "秒": 99,
        "kW": 1500
      }
    ]
  },
  "cases": [
    {
      "name": "同步快照",
      "patch": {},
      "status": "通过",
      "facts": {
        "可用负荷kW": 3500
      }
    },
    {
      "name": "一条线路停更",
      "patch": {
        "当前秒": 104
      },
      "status": "待处理",
      "facts": {
        "可用负荷kW": 1500,
        "过期线路": "1号线"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const rows=input.线路快照
  check(rows.every(r=>r.秒<=input.当前秒)&&new Set(rows.map(r=>r.线路)).size===rows.length,'快照时间或线路重复')
  const fresh=rows.filter(r=>input.当前秒-r.秒<=input.刷新期限秒)
  return {status:fresh.length===rows.length?'通过':'待处理',facts:{可用负荷kW:total(fresh.map(r=>r.kW)),过期线路:rows.filter(r=>!fresh.includes(r)).map(r=>r.线路).join('、')||'无',最大延迟秒:Math.max(...rows.map(r=>input.当前秒-r.秒))}}
}
