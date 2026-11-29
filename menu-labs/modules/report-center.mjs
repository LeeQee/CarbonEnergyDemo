export const spec = {
  "question": "月报能否在缺少审核或确认时归档？",
  "basis": "按生成、审核、确认、归档的顺序重放事件。越级动作保留失败位置，可追溯最终版本。",
  "action": "补上缺失审批后重放，下载结果作为本地报告凭据。",
  "base": {
    "报告期": "2026-10",
    "版本": 1,
    "操作": [
      "生成",
      "审核",
      "确认",
      "归档"
    ]
  },
  "cases": [
    {
      "name": "完整归档",
      "patch": {},
      "status": "通过",
      "facts": {
        "最终状态": "归档"
      }
    },
    {
      "name": "跳过审核",
      "patch": {
        "操作": [
          "生成",
          "确认",
          "归档"
        ]
      },
      "status": "待处理",
      "facts": {
        "阻塞动作": "确认"
      }
    },
    {
      "name": "待确认",
      "patch": {
        "操作": [
          "生成",
          "审核"
        ]
      },
      "status": "待处理",
      "facts": {
        "下一步": "确认"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const flow=['生成','审核','确认','归档']
  let stage=0,blocked=''
  for(const action of input.操作){if(action!==flow[stage]){blocked=action;break}stage++}
  return {status:!blocked&&stage===4?'通过':'待处理',facts:{报告期:input.报告期,版本:input.版本,最终状态:flow[stage-1]||'未生成',阻塞动作:blocked||'无',下一步:flow[stage]||'完成'}}
}
