const promos = { WELCOME10: 1000, SAVE5: 500 }

function quote(items, type, promo) {
  const groups = new Map()
  for (const line of items) {
    const key = String(line.chefId)
    if (!groups.has(key)) groups.set(key, { items: [], subtotal: 0, fee: type === 'pickup' ? 0 : 3000 })
    const group = groups.get(key)
    group.items.push(line)
    group.subtotal += Math.round(line.price * 100) * line.quantity
  }
  const parts = [...groups.values()]
  const subtotal = parts.reduce((sum, g) => sum + g.subtotal, 0)
  const fee = parts.reduce((sum, g) => sum + g.fee, 0)
  // Keep each receipt positive even for a one-paisa pickup.
  const discount = Math.min(Object.hasOwn(promos, promo) ? promos[promo] : 0, subtotal - parts.length)
  let left = discount
  let base = subtotal - parts.length
  for (const part of parts) {
    part.discount = base ? Math.round((left * (part.subtotal - 1)) / base) : 0
    left -= part.discount
    base -= part.subtotal - 1
    part.total = part.subtotal + part.fee - part.discount
  }
  return { parts, subtotal, fee, discount, total: subtotal + fee - discount }
}
module.exports = { quote, promos }
