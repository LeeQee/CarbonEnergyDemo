export const spec = {
  "question": "一个瞬时尖峰是否需要生成持续超限事件？",
  "basis": "等间距功率序列按时间顺序扫描，超过容量才累计，恢复即清零。",
  "action": "核对事件持续窗口与峰值，将持续超限转给值班人员复核。",
  "base": {
    "容量kW": 500,
    "采样分钟": 5,
    "告警分钟": 15,
    "功率kW": [
      460,
      520,
      470,
      495
    ]
  },
  "cases": [
    {
      "name": "单点尖峰",
      "patch": {},
      "status": "通过",
      "facts": {
        "最长超限分钟": 5
      }
    },
    {
      "name": "持续超容量",
      "patch": {
        "功率kW": [
          480,
          510,
          530,
          520,
          490
        ]
      },
      "status": "待处理",
      "facts": {
        "最长超限分钟": 15,
        "峰值kW": 530
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.采样分钟>0&&input.告警分钟>0&&input.容量kW>0,'窗口和容量必须大于零')
  let streak=0,longest=0
  for(const p of input.功率kW){streak=p>input.容量kW?streak+input.采样分钟:0;longest=Math.max(streak,longest)}
  return {status:longest>=input.告警分钟?'待处理':'通过',facts:{最长超限分钟:longest,峰值kW:Math.max(...input.功率kW)}}
}
