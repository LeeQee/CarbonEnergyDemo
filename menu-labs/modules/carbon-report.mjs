export const spec = {
  "question": "月度排放和经确认的减排能否追溯到台账？",
  "basis": "按行以 kWh × kg/kWh ÷ 1000 核算吨数；只汇入已确认的减排量，单独呈现排放与减排。",
  "action": "抽取一行复算，核查重复凭据和待审核减排，导出核算证据。",
  "base": {
    "台账": [
      {
        "凭据": "E1",
        "购电kWh": 10000,
        "节电kWh": 800,
        "因子": 0.55,
        "确认": true
      },
      {
        "凭据": "E2",
        "购电kWh": 8000,
        "节电kWh": 400,
        "因子": 0.5,
        "确认": true
      }
    ]
  },
  "cases": [
    {
      "name": "两笔已确认",
      "patch": {},
      "status": "通过",
      "facts": {
        "排放吨": 9.5,
        "确认减排吨": 0.64
      }
    },
    {
      "name": "减排待确认",
      "patch": {
        "台账": [
          {
            "凭据": "E1",
            "购电kWh": 10000,
            "节电kWh": 800,
            "因子": 0.55,
            "确认": false
          }
        ]
      },
      "status": "待处理",
      "facts": {
        "排放吨": 5.5,
        "确认减排吨": 0
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const rows=input.台账
  check(new Set(rows.map(r=>r.凭据)).size===rows.length,'重复台账凭据')
  const calc=(r,k)=>r[k]*r.因子/1000
  return {status:rows.every(r=>r.确认)?'通过':'待处理',facts:{排放吨:round(total(rows.map(r=>calc(r,'购电kWh'))),4),确认减排吨:round(total(rows.filter(r=>r.确认).map(r=>calc(r,'节电kWh'))),4),待审核笔数:rows.filter(r=>!r.确认).length}}
}
