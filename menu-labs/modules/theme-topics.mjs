export const spec = {
  "question": "主题数据满足发布字段约定吗？有订阅者时能否下线？",
  "basis": "发布前逐条比对字段、类型及单位；下线前核对有效订阅，记录阻塞原因。",
  "action": "补齐字段或迁移订阅，复核后重新执行发布或下线。",
  "base": {
    "子域": "供电损耗与电能质量",
    "动作": "发布",
    "订阅数": 2,
    "规范": [
      {
        "名": "线损率",
        "类型": "number",
        "单位": "%"
      },
      {
        "名": "功率因数",
        "类型": "number",
        "单位": "1"
      }
    ],
    "样本字段": [
      {
        "名": "线损率",
        "类型": "number",
        "单位": "%"
      },
      {
        "名": "功率因数",
        "类型": "number",
        "单位": "1"
      }
    ]
  },
  "cases": [
    {
      "name": "按规范发布",
      "patch": {},
      "status": "通过",
      "facts": {
        "结果": "允许发布"
      }
    },
    {
      "name": "单位错误",
      "patch": {
        "样本字段": [
          {
            "名": "线损率",
            "类型": "number",
            "单位": "kWh"
          }
        ]
      },
      "status": "待处理",
      "facts": {
        "不匹配字段": "线损率、功率因数"
      }
    },
    {
      "name": "仍有订阅",
      "patch": {
        "动作": "下线"
      },
      "status": "待处理",
      "facts": {
        "结果": "先迁移订阅"
      }
    },
    {
      "name": "完成迁移",
      "patch": {
        "动作": "下线",
        "订阅数": 0
      },
      "status": "通过",
      "facts": {
        "结果": "允许下线"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  check(['发布','下线'].includes(input.动作),'未知主题操作')
  const fields=new Map(input.样本字段.map(f=>[f.名,f]))
  check(fields.size===input.样本字段.length,'样本字段重名')
  const gaps=input.规范.filter(f=>{const got=fields.get(f.名);return !got||got.单位!==f.单位||got.类型!==f.类型}).map(f=>f.名)
  const result=input.动作==='下线'?(input.订阅数?'先迁移订阅':'允许下线'):(gaps.length?'修订字段':'允许发布')
  return {status:result.startsWith('允许')?'通过':'待处理',facts:{子域:input.子域,结果:result,有效订阅:input.订阅数,不匹配字段:gaps.join('、')||'无'}}
}
