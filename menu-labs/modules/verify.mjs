export const spec = {
  "question": "何时提醒检定，换表后如何衔接能耗？",
  "basis": "有效期按相对日计算，换表时分别求旧表末底减期初、新表当前减装表底数，再相加。",
  "action": "核对换表单和两只表底数，录入新检定期限重算。",
  "base": {
    "当前日": 120,
    "有效截止日": 180,
    "提醒天数": 30,
    "旧表期初": 1000,
    "旧表末底": 1220,
    "新表装表底": 5,
    "新表当前": 35
  },
  "cases": [
    {
      "name": "检定有效",
      "patch": {},
      "status": "通过",
      "facts": {
        "区间电量kWh": 250,
        "状态": "有效"
      }
    },
    {
      "name": "临近检定",
      "patch": {
        "有效截止日": 135
      },
      "status": "待处理",
      "facts": {
        "状态": "临期"
      }
    },
    {
      "name": "证书已过期",
      "patch": {
        "有效截止日": 115
      },
      "status": "待处理",
      "facts": {
        "状态": "过期"
      }
    },
    {
      "name": "换表底数倒置",
      "patch": {
        "旧表末底": 900
      },
      "status": "资料不足",
      "facts": {}
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const d=input.有效截止日-input.当前日
  check(input.旧表末底>=input.旧表期初&&input.新表当前>=input.新表装表底,'核对换表起止底数')
  const state=d<0?'过期':d<=input.提醒天数?'临期':'有效'
  return {status:state==='有效'?'通过':'待处理',facts:{状态:state,剩余天数:d,区间电量kWh:input.旧表末底-input.旧表期初+input.新表当前-input.新表装表底}}
}
