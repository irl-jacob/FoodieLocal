const { User } = require('./models/User')
const { Chef } = require('./models/Chef')
const { Meal } = require('./models/Meal')

const areas = {
  Indiranagar: [77.6408, 12.9784],
  Koramangala: [77.6271, 12.9352],
  Whitefield: [77.7499, 12.9698],
}

async function catalog(area, session) {
  const coordinates = areas[area]
  const chefs = await Chef.find({ status: 'approved', 'availability.isActive': true })
    .select('businessName serviceArea serviceRadius userId')
    .session(session)
  const active = new Set(
    (
      await User.find({ _id: { $in: chefs.map((c) => c.userId) }, role: 'chef', isActive: true })
        .select('_id')
        .session(session)
        .lean()
    ).map((u) => String(u._id)),
  )
  const nearby = chefs.filter(
    (c) => active.has(String(c.userId)) && c.calculateDistance(...coordinates) <= c.serviceRadius,
  )
  const owners = new Map(nearby.map((c) => [String(c._id), c.businessName]))
  const meals = await Meal.find({
    chefId: { $in: nearby.map((c) => c._id) },
    photo: { $gte: 0, $lte: 11 },
    isActive: true,
    'availability.remainingQuantity': { $gt: 0 },
  })
    .sort({ photo: 1, _id: 1 })
    .session(session)
    .lean()
  return meals.map((m) => ({
    id: String(m._id),
    name: m.name,
    chef: owners.get(String(m.chefId)),
    chefId: String(m.chefId),
    photo: m.photo,
    category: m.category || m.cuisine,
    description: m.description,
    veg: m.dietaryTags.includes('vegetarian') || m.dietaryTags.includes('vegan'),
    price: Math.round(m.price * 100),
    rating: m.rating.average,
    stock: m.availability.remainingQuantity,
  }))
}
module.exports = { catalog, areas }
