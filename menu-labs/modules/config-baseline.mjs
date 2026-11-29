export const spec = {
  "question": "运行条件改变后，可以沿用哪个基准版本？",
  "basis": "按屏蔽门条件、行车密度范围和发布状态筛选唯一版本。新工况无覆盖时申请重算并保留旧基准。",
  "action": "核对新工况的独立样本，再审核新模型的适用区间。",
  "base": {
    "屏蔽门": true,
    "每小时列数": 18,
    "模型": [
      {
        "版": "V1",
        "屏蔽门": false,
        "最少列数": 8,
        "最多列数": 16,
        "发布": true,
        "基准kWh": 900
      },
      {
        "版": "V2",
        "屏蔽门": true,
        "最少列数": 12,
        "最多列数": 20,
        "发布": true,
        "基准kWh": 1000
      },
      {
        "版": "V3",
        "屏蔽门": true,
        "最少列数": 21,
        "最多列数": 28,
        "发布": false,
        "基准kWh": 1100
      }
    ]
  },
  "cases": [
    {
      "name": "匹配现行",
      "patch": {},
      "status": "通过",
      "facts": {
        "使用版本": "V2",
        "基准kWh": 1000
      }
    },
    {
      "name": "新工况尚未获批",
      "patch": {
        "每小时列数": 24
      },
      "status": "待处理",
      "facts": {
        "使用版本": "待重算或审批"
      }
    },
    {
      "name": "历史条件",
      "patch": {
        "屏蔽门": false,
        "每小时列数": 12
      },
      "status": "通过",
      "facts": {
        "使用版本": "V1"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.模型.every(v=>v.最少列数<=v.最多列数),'适用区间颠倒')
  const match=input.模型.filter(v=>v.发布&&v.屏蔽门===input.屏蔽门&&v.最少列数<=input.每小时列数&&v.最多列数>=input.每小时列数)
  check(match.length<=1,'多个已发布模型覆盖同一工况')
  return {status:match.length?'通过':'待处理',facts:{使用版本:match[0]?.版||'待重算或审批',基准kWh:match[0]?.基准kWh??'无',已登记版本数:input.模型.length}}
}
