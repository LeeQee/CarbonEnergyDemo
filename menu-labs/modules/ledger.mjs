export const spec = {
  "question": "同一只电表能否唯一定位到线路、网关和通道？",
  "basis": "对在册表计分别校验编号和网关通道组合。重复映射会让同一读数被重复计入。",
  "action": "先比对资产编号，再核对现场网关通道，改正冲突行并重跑。",
  "base": {
    "表计": [
      {
        "编号": "M01",
        "线路": "1号线",
        "网关": "G1",
        "通道": 1
      },
      {
        "编号": "M02",
        "线路": "1号线",
        "网关": "G1",
        "通道": 2
      }
    ]
  },
  "cases": [
    {
      "name": "两台独立电表",
      "patch": {},
      "status": "通过",
      "facts": {
        "冲突行": 0
      }
    },
    {
      "name": "新表占用旧通道",
      "patch": {
        "表计": [
          {
            "编号": "M01",
            "线路": "1号线",
            "网关": "G1",
            "通道": 1
          },
          {
            "编号": "M02",
            "线路": "1号线",
            "网关": "G1",
            "通道": 1
          }
        ]
      },
      "status": "待处理",
      "facts": {
        "冲突行": 1
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const ids=new Set(), channels=new Set(), conflicts=[]
  for(const m of input.表计){
    const channel=[m.线路,m.网关,m.通道].join('/')
    if(ids.has(m.编号)||channels.has(channel)) conflicts.push(m.编号)
    ids.add(m.编号); channels.add(channel)
  }
  return {status:conflicts.length?'待处理':'通过',facts:{表计数:input.表计.length,冲突行:conflicts.length,待核编号:conflicts.join('、')||'无'}}
}
