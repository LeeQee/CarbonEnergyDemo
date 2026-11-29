export const spec = {
  "question": "月报应取哪个已发布且已生效的排放因子？",
  "basis": "同一区域只选已发布且生效日不晚于核算日的最新版本。MWh × tCO₂/MWh 得吨。",
  "action": "检验跨期、草稿和区域匹配，保存所用版本与结果。",
  "base": {
    "区域": "南区",
    "核算日": 40,
    "电量MWh": 100,
    "版本": [
      {
        "名": "V1",
        "区域": "南区",
        "起始日": 1,
        "因子": 0.581,
        "发布": true
      },
      {
        "名": "V2",
        "区域": "南区",
        "起始日": 31,
        "因子": 0.5703,
        "发布": true
      },
      {
        "名": "V3",
        "区域": "南区",
        "起始日": 36,
        "因子": 0.5,
        "发布": false
      }
    ]
  },
  "cases": [
    {
      "name": "排除草稿",
      "patch": {},
      "status": "通过",
      "facts": {
        "版本": "V2",
        "排放吨": 57.03
      }
    },
    {
      "name": "历史日期",
      "patch": {
        "核算日": 20
      },
      "status": "通过",
      "facts": {
        "版本": "V1",
        "排放吨": 58.1
      }
    },
    {
      "name": "区域未配置",
      "patch": {
        "区域": "北区"
      },
      "status": "资料不足",
      "facts": {}
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const versions=input.版本.filter(v=>v.发布&&v.区域===input.区域&&v.起始日<=input.核算日).sort((a,b)=>b.起始日-a.起始日)
  check(versions.length && (versions.length===1||versions[0].起始日!==versions[1].起始日),'无匹配因子或同日起效版本冲突')
  const v=versions[0]
  return {status:'通过',facts:{版本:v.名,适用因子:v.因子,排放吨:round(input.电量MWh*v.因子,4)}}
}
