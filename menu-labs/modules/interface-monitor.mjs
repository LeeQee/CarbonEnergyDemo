export const spec = {
  "question": "接口流量增大时，怎样算出真实的超时率？",
  "basis": "对同一服务的时间窗按请求数加权；总请求除以总秒数得 QPS，累计响应时长除以总请求得均值。",
  "action": "查看超时和错误数量、上报窗口，并检查数据湖路由。",
  "base": {
    "经NOCC": true,
    "告警超时率百分比": 2,
    "窗口": [
      {
        "秒": 60,
        "请求": 600,
        "超时": 3,
        "错误": 6,
        "累计响应毫秒": 48000
      },
      {
        "秒": 60,
        "请求": 1200,
        "超时": 6,
        "错误": 6,
        "累计响应毫秒": 120000
      }
    ]
  },
  "cases": [
    {
      "name": "正常加权",
      "patch": {},
      "status": "通过",
      "facts": {
        "QPS": 15,
        "超时率百分比": 0.5,
        "平均响应毫秒": 93.33
      }
    },
    {
      "name": "超时集中",
      "patch": {
        "窗口": [
          {
            "秒": 60,
            "请求": 600,
            "超时": 30,
            "错误": 6,
            "累计响应毫秒": 120000
          }
        ]
      },
      "status": "待处理",
      "facts": {
        "超时率百分比": 5
      }
    },
    {
      "name": "未走数据湖",
      "patch": {
        "经NOCC": false
      },
      "status": "待处理",
      "facts": {
        "路由": "待核查"
      }
    }
  ]
}

export function calculate(input, {total, average, round, check}) {
  const rows=input.窗口,n=total(rows.map(r=>r.请求)),seconds=total(rows.map(r=>r.秒))
  check(n>0&&rows.every(r=>r.秒>0&&r.超时<=r.请求&&r.错误<=r.请求),'核查窗口、请求数与错误计数')
  const rate=100*total(rows.map(r=>r.超时))/n
  return {status:input.经NOCC&&rate<=input.告警超时率百分比?'通过':'待处理',facts:{QPS:round(n/seconds),超时率百分比:round(rate),错误率百分比:round(100*total(rows.map(r=>r.错误))/n),平均响应毫秒:round(total(rows.map(r=>r.累计响应毫秒))/n),路由:input.经NOCC?'经 NOCC':'待核查'}}
}
