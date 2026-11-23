export const plainText = (value) => value.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim()
const labeled = /^\*\*(.+?):?\*\*:?\s*(.*)$/

// ponytail: parser mínimo para el markdown del modelo; sin librería. Cubre encabezados, viñetas con **etiqueta:** y párrafos.
export function parseConclusion(text) {
  const sections = []
  let cur = null
  const open = (title, body = '', fromHeading = false) => sections.push((cur = { title, text: body, items: [], fromHeading }))

  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const heading = line.match(/^#{1,6}\s+(.*)/)
    if (heading) { open(plainText(heading[1]), '', true); continue }
    const bullet = line.match(/^[*-]\s+(.*)/)
    if (!bullet) {
      if (!cur) open('')
      cur.text = `${cur.text} ${plainText(line)}`.trim()
      continue
    }
    const tag = bullet[1].match(labeled)
    const indented = /^\s/.test(raw)
    const emptyWrapper = cur && cur.fromHeading && !cur.text && !cur.items.length && /^conclusi/i.test(cur.title)
    const startsSection = tag && !indented && (!cur || !cur.fromHeading || emptyWrapper)
    if (startsSection) {
      if (emptyWrapper) sections.pop()
      open(plainText(tag[1]), plainText(tag[2]))
    } else {
      if (!cur) open('')
      cur.items.push(tag ? { label: plainText(tag[1]), text: plainText(tag[2]) } : { label: '', text: plainText(bullet[1]) })
    }
  }

  const kept = sections.filter((section) => section.text || section.items.length).map(({ fromHeading, ...section }) => section)
  const at = kept.findIndex((section) => /^(resumen|conclusi)/i.test(section.title) && section.text)
  const index = at >= 0 ? at : kept.findIndex((section) => !section.title && section.text)
  const summary = index >= 0 ? kept.splice(index, 1)[0].text : ''
  return { summary, sections: kept }
}
