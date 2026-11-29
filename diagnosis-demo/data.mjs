// All timestamps are station-local interval starts. No customer telemetry is used.
const DAY = 86400000;
const start = Date.UTC(2026, 6, 1);
export const cases = [
  ['chiller', '冷站功率抬升', '冷水机组 · 日间'],
  ['weather', '高温早高峰', '冷水机组 · 高温大客流'],
  ['strategy', '冷站多机运行', '冷水机组 · 群控'],
  ['manual', '夜间照明延时', '公共区照明 · 停运'],
  ['severe', '冷站持续高耗', '冷水机组 · 日间'],
  ['meter', '表计读数跳变', '冷水机组 · 计量'],
  ['permit', '施工延时照明', '公共区照明 · 施工'],
  ['missing', '冷量测点缺失', '冷水机组 · 数据缺失'],
  ['unknown', '照明偏高待查', '公共区照明 · 日志缺失'],
  ['spike', '短时功率尖峰', '冷水机组 · 单点扰动']
].map(([id, title, subtitle]) => ({id, title, subtitle}));

function observation(day, slot, asset, hot) {
  const date = new Date(start + day * DAY);
  const minute = (asset === 'L-01' ? 0 : 9 * 60) + slot * 15;
  const time = [Math.floor(minute / 60), minute % 60].map(x => String(x).padStart(2,'0')).join(':');
  const noise = ((day * 13 + slot * 7) % 9 - 4) * 0.5;
  const cooling = (hot ? 900 : 700) + (slot % 3) * 5;
  const lighting = asset === 'L-01';
  return {
    stamp: date.toISOString().slice(0,10) + 'T' + time, time, asset,
    dayType: [0,6].includes(date.getUTCDay()) ? '休息日' : '工作日',
    mode: lighting ? '夜间基础照明' : '制冷', temp: (hot ? 34 : 28) + noise * 0.3,
    passengers: (hot ? 1300 : 800) + noise * 12, cooling: lighting ? null : cooling,
    kw: (lighting ? 80 : cooling / 5) + noise, quality: '正常', maintenance: false,
    source: '自动', planned: lighting ? 0 : 1, commanded: lighting ? 0 : 1,
    running: lighting ? 0 : 1, permit: false
  };
}

export function makeHistory() {
  const rows = [];
  for (let day = 0; day < 84; day++) {
    for (const asset of ['C-01', 'L-01']) {
      for (let slot = 0; slot < 12; slot++) {
        const row = observation(day, slot, asset, day % 4 === 0);
        if (day % 19 === 0) row.maintenance = true;
        if (day % 17 === 0) row.quality = '通信故障';
        rows.push(row);
      }
    }
  }
  return rows;
}

export function makeReplay(id, retest = '', attempt = 1) {
  if (!cases.some(c => c.id === id)) throw Error('未知回放');
  const lighting = ['manual','permit','unknown'].includes(id);
  return Array.from({length: 12}, (_,slot) => {
    const active = retest ? true : slot >= 3;
    const row = observation(retest ? 84 + attempt : 84, slot, lighting ? 'L-01' : 'C-01', id === 'weather' && active);
    if (!active || retest === 'restored') return row;
    const multiplier = {chiller:1.23, severe:1.63, strategy:1.5, weather:1.02, meter:1.8,
      manual:1.31, permit:1.31, unknown:1.31, missing:1.25, spike:slot === 5 ? 1.5 : 1}[id];
    row.kw = Math.round(row.kw * multiplier * 10) / 10;
    if (id === 'meter') row.quality = '倍率校验失败';
    if (id === 'missing') row.cooling = null;
    if (id === 'strategy') row.commanded = row.running = 2;
    if (lighting) {
      row.source = id === 'unknown' ? null : '手动';
      row.commanded = row.running = 1;
      row.permit = id === 'unknown' ? null : id === 'permit';
    }
    return row;
  });
}
