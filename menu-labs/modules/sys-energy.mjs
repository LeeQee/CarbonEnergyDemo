export const spec = {
  "question": "牵引、环控和照明分项能否与总表对上？",
  "basis": "同级互斥分项求和，差额保留符号，环控占比使用总表做分母。",
  "action": "检查未挂接支路或母子重复分摊，修订映射再核对。",
  "base": {
    "总表kWh": 10000,
    "牵引kWh": 6200,
    "环控kWh": 2800,
    "照明其他kWh": 1000,
    "容差百分比": 1
  },
  "cases": [
    {
      "name": "能量闭合",
      "patch": {},
      "status": "通过",
      "facts": {
        "未分配kWh": 0,
        "环控占比百分比": 28
      }
    },
    {
      "name": "分项少计",
      "patch": {
        "环控kWh": 2300
      },
      "status": "待处理",
      "facts": {
        "未分配kWh": 500
      }
    },
    {
      "name": "重复分摊",
      "patch": {
        "牵引kWh": 6500
      },
      "status": "待处理",
      "facts": {
        "未分配kWh": -300
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.总表kWh>0,'总表需有正电量')
  const diff=input.总表kWh-input.牵引kWh-input.环控kWh-input.照明其他kWh
  return {status:Math.abs(diff)/input.总表kWh*100>input.容差百分比?'待处理':'通过',facts:{未分配kWh:diff,环控占比百分比:round(input.环控kWh/input.总表kWh*100)}}
}
