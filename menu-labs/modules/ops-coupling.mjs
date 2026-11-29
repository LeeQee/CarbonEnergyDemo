export const spec = {
  "question": "能耗变化更接近客流激增、设备告警还是运行策略偏差？",
  "basis": "同一线路同类时段比较乘次、牵引与动力能耗、车公里。先核设备反馈，再看客流变化及运行时段。",
  "action": "核查行车调整、设备告警与策略记录，保留待查项。",
  "base": {
    "同期人次": 10000,
    "本期人次": 12000,
    "车公里": 1000,
    "牵引kWh": 4200,
    "动力kWh": 1800,
    "同期动力kWh": 1800,
    "设备告警": false,
    "非计划运行": false
  },
  "cases": [
    {
      "name": "客流激增",
      "patch": {},
      "status": "通过",
      "facts": {
        "首要线索": "客流激增",
        "每乘次kWh": 0.5
      }
    },
    {
      "name": "设备告警伴动力上升",
      "patch": {
        "设备告警": true,
        "动力kWh": 2400
      },
      "status": "待处理",
      "facts": {
        "首要线索": "设备异常"
      }
    },
    {
      "name": "非计划运行",
      "patch": {
        "本期人次": 10000,
        "动力kWh": 2300,
        "非计划运行": true
      },
      "status": "待处理",
      "facts": {
        "首要线索": "策略执行偏差"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const {同期人次,本期人次,车公里,牵引kWh,动力kWh,同期动力kWh}=input
  check(Math.min(同期人次,本期人次,车公里,同期动力kWh)>0,'人次、车公里与同期动力电量需为正')
  const energy=牵引kWh+动力kWh,high=动力kWh>1.15*同期动力kWh
  const clue=high&&input.设备告警?'设备异常':high&&input.非计划运行?'策略执行偏差':high?'动力用电待查':本期人次>=1.2*同期人次?'客流激增':'常规运营'
  return {status:high?'待处理':'通过',facts:{首要线索:clue,每乘次kWh:round(energy/本期人次,3),每车公里kWh:round(energy/车公里,3),每乘次牵引kWh:round(牵引kWh/本期人次,3),每乘次动力kWh:round(动力kWh/本期人次,3)}}
}
