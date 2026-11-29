import { cases, run } from './common/rules.mjs'

const $ = id => document.getElementById(id)
const el = (tag, text) => {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function download(name, data) {
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}))
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
}
export function lab(item, model) {
  $('basis').textContent=model.spec.basis
  $('action').textContent=model.spec.action
  const scenarios = cases(model)
  const storageKey = 'metro-menu-lab-v1:' + item.key
  let evidence
  try { evidence = JSON.parse(localStorage.getItem(storageKey)) } catch {}
  evidence ||= { attempts: [], archived: false }
  const current = () => JSON.parse($('input').value)
  function state() {
    const latest = evidence.attempts.at(-1)
    let matches = false
    try { matches = !!latest && JSON.stringify(current()) === JSON.stringify(latest.input) } catch {}
    $('retest').disabled = !evidence.before || evidence.archived
    $('archive').disabled = !matches || latest?.output.status !== '通过' || evidence.archived
    $('export').disabled = !evidence.before
    $('log').replaceChildren(...(evidence.before ? [
      el('li', '复核前 · ' + evidence.before.output.status + ' · ' + evidence.note),
      ...evidence.attempts.map((r, i) => el('li', '复测 ' + (i + 1) + ' · ' + r.output.status)),
      ...(evidence.archived ? [el('li', '已归档')] : [])
    ] : [el('li', '尚无复核记录')]))
  }
  function save(message) {
    localStorage.setItem(storageKey, JSON.stringify(evidence))
    $('message').textContent = message
    state()
  }
  function calculate() {
    $('message').textContent = ''
    try {
      const input = current()
      const output = run(model, input)
      const facts = el('dl', '')
      for (const [key, value] of Object.entries(output.facts)) facts.append(el('dt', key), el('dd', String(value)))
      $('result').replaceChildren(el('h3', output.status), facts)
      return { input, output }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      $('result').replaceChildren(el('p', 'JSON 格式有误，请核对引号、逗号与括号。'))
      return null
    }
  }
  function selectFixture() {
    $('input').value = JSON.stringify(scenarios[Number($('fixture').value)].input, null, 2)
    calculate()
    state()
  }
  for (const [i, sample] of scenarios.entries()) {
    const option = el('option', sample.name)
    option.value = i
    $('fixture').append(option)
    const row = el('tr', '')
    row.append(el('td', sample.name), el('td', sample.status), el('td', sample.passed ? '吻合' : '失败'))
    $('tests').append(row)
  }
  $('fixture').onchange = selectFixture
  $('input').oninput = state
  $('compute').onclick = calculate
  $('review').onclick = () => {
    const note = $('note').value.trim()
    if (!note) { $('message').textContent = '请填写核查依据。'; return }
    const before = calculate()
    if (!before) return
    evidence = { before, note, attempts: [], archived: false }
    save('已记录复核。可修改输入或选择修复后的模拟场景再复测。')
  }
  $('retest').onclick = () => {
    const attempt = calculate()
    if (!attempt) return
    evidence.attempts.push(attempt)
    save(attempt.output.status === '通过' ? '复测通过，可以归档。' : '复测仍有问题，请核查输入后再次验证。')
  }
  $('archive').onclick = () => {
    state()
    if ($('archive').disabled) return
    evidence.archived = true
    save('已归档，复核前后的数据可供导出。')
  }
  $('export').onclick = () => download(item.key + '-复核记录.json', { name:item.name, ...evidence })
  $('note').value = evidence.note || ''
  const requested=Number(new URLSearchParams(location.search).get('case'))
  $('fixture').selectedIndex=scenarios[requested]?requested:0
  selectFixture()
  state()
}
