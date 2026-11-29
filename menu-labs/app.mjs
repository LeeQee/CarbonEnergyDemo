const $ = id => document.getElementById(id)
const el = (tag, text) => {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function catalog(entries) {
  $('catalog').hidden = false
  function render() {
    const query = $('search').value.trim()
    const groups = Map.groupBy(entries.filter(m => (m.name + m.group).includes(query)), m => m.group)
    $('groups').replaceChildren()
    for (const [group, items] of groups) {
      const section = el('section', '')
      const list = el('ul', '')
      list.className = 'menu-list'
      for (const item of items) {
        const row = el('li', '')
        const link = el('a', item.name)
        link.href = item.url
        row.append(link, el('small', item.status))
        list.append(row)
      }
      section.append(el('h2', group), list)
      $('groups').append(section)
    }
    if (!groups.size) $('groups').append(el('p', '没有匹配的子菜单。'))
  }
  $('search').oninput = render
  render()
}
try {
  const response = await fetch('catalog.json')
  if (!response.ok) throw Error('无法读取菜单清单')
  const entries = await response.json()
  const key = new URLSearchParams(location.search).get('menu')
  const item = entries.find(m => m.key === key)
  if (item?.lab) location.replace(item.url)
  else {
    $('summary').textContent = entries.length + ' 个子菜单 · ' + entries.filter(item => item.status.startsWith('已')).length + ' 项已验证'
    catalog(entries)
  }
} catch (error) {
  $('summary').textContent = '页面加载失败，请检查本地门户服务。'
  console.error(error)
}
