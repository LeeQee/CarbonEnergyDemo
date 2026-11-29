export const spec = {
  "question": "总损耗发生在上级馈线还是末端分区？",
  "basis": "上级损耗=进口−中间表，末段损耗=中间表−出口；两段合计应与边界差相等。",
  "action": "定位差额最大的段，负差额优先核查边界、反送和同步。",
  "base": {
    "进口kWh": 1000,
    "中间表kWh": 989,
    "出口kWh": 980,
    "提醒损耗率百分比": 3
  },
  "cases": [
    {
      "name": "两段平衡",
      "patch": {},
      "status": "通过",
      "facts": {
        "总损耗kWh": 20,
        "损耗率百分比": 2
      }
    },
    {
      "name": "末段损耗上升",
      "patch": {
        "出口kWh": 940
      },
      "status": "待处理",
      "facts": {
        "最大损耗段": "末段",
        "总损耗kWh": 60
      }
    },
    {
      "name": "区间负损",
      "patch": {
        "出口kWh": 995
      },
      "status": "资料不足",
      "facts": {}
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const upper=input.进口kWh-input.中间表kWh,lower=input.中间表kWh-input.出口kWh
  check(input.进口kWh>0&&upper>=0&&lower>=0,'核查逆向电量、拓扑与时间对齐')
  const rate=100*(upper+lower)/input.进口kWh
  return {status:rate>input.提醒损耗率百分比?'待处理':'通过',facts:{上段损耗kWh:upper,末段损耗kWh:lower,总损耗kWh:upper+lower,损耗率百分比:round(rate),最大损耗段:upper===lower?'并列':upper>lower?'上段':'末段'}}
}
