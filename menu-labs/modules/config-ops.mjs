export const spec = {
  "question": "采集周期变更能否留下可追溯的前后值？",
  "basis": "检查申请与现行版本一致、范围有效和审核完成，再计算新版本并形成审计记录。",
  "action": "冲突时重新读取当前版本；补充变更理由与审核后重试。",
  "base": {
    "现行版本": 3,
    "申请基于版本": 3,
    "原周期秒": 60,
    "申请周期秒": 30,
    "已批准": true,
    "理由": "提高采集频度"
  },
  "cases": [
    {
      "name": "有依据且审核通过",
      "patch": {},
      "status": "通过",
      "facts": {
        "生效版本": 4,
        "生效周期秒": 30
      }
    },
    {
      "name": "待审核",
      "patch": {
        "已批准": false
      },
      "status": "待处理",
      "facts": {
        "生效版本": 3,
        "生效周期秒": 60
      }
    },
    {
      "name": "过期申请",
      "patch": {
        "申请基于版本": 2
      },
      "status": "待处理",
      "facts": {
        "结果": "版本冲突"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(input.申请周期秒>=5&&input.申请周期秒<=3600,'教学采集周期范围为 5–3600 秒')
  const outcome=input.申请基于版本!==input.现行版本?'版本冲突':!input.已批准?'待审核':'已生效'
  const applied=outcome==='已生效'
  return {status:applied?'通过':'待处理',facts:{结果:outcome,生效版本:input.现行版本+Number(applied),生效周期秒:applied?input.申请周期秒:input.原周期秒,审计:input.原周期秒+' 秒 → 申请 '+input.申请周期秒+' 秒 · '+input.理由+' · '+outcome}}
}
