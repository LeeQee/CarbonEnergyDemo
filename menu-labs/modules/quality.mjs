export const spec = {
  "question": "重复上报能否掩盖缺采？",
  "basis": "对同一天从零开始编号的预期时段去重，剔除坏点与越界时段，以有效槽数除以应采数。",
  "action": "定位缺口并补采，确认补传同一时段不会增加完整率。",
  "base": {
    "应采时段": 4,
    "有效率目标百分比": 99.5,
    "读数": [
      {
        "槽": 0,
        "有效": true
      },
      {
        "槽": 1,
        "有效": true
      },
      {
        "槽": 2,
        "有效": true
      },
      {
        "槽": 3,
        "有效": true
      }
    ]
  },
  "cases": [
    {
      "name": "四个时间槽",
      "patch": {},
      "status": "通过",
      "facts": {
        "完整率百分比": 100
      }
    },
    {
      "name": "重复、坏点与缺口",
      "patch": {
        "读数": [
          {
            "槽": 0,
            "有效": true
          },
          {
            "槽": 0,
            "有效": true
          },
          {
            "槽": 1,
            "有效": false
          },
          {
            "槽": 3,
            "有效": true
          }
        ]
      },
      "status": "待处理",
      "facts": {
        "完整率百分比": 50,
        "缺口": "1、2"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const {应采时段,有效率目标百分比,读数}=input
  check(Number.isInteger(应采时段)&&应采时段>0&&应采时段<=10000&&有效率目标百分比<=100,'检查应采时段与目标范围')
  const slots=new Set(读数.filter(p=>p.有效 && Number.isInteger(p.槽) && p.槽<应采时段).map(p=>p.槽))
  const missing=Array.from({length:应采时段},(_,i)=>i).filter(i=>!slots.has(i))
  const rate=100*slots.size/应采时段
  return {status:rate>=有效率目标百分比?'通过':'待处理',facts:{完整率百分比:round(rate),缺口:missing.join('、')||'无'}}
}
