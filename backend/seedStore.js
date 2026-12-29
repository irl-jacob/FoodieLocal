if (require.main === module) require('dotenv').config()
const mongoose = require('mongoose')
const { randomBytes } = require('crypto')
const { User } = require('./models/User')
const { Chef } = require('./models/Chef')
const { Meal } = require('./models/Meal')
const { areas } = require('./storeMenu')
const dishes = require('../docs/model')

async function seed() {
  if (process.env.DEMO_MODE !== 'true' || !/^foodielocal(_test)?$/.test(mongoose.connection.name)) {
    throw new Error('Seed requires DEMO_MODE=true and a dedicated foodielocal database')
  }
  const owners = [...new Set(dishes.map((d) => d.chef))]
  const ids = process.env.SEED_CHEF_IDS ? process.env.SEED_CHEF_IDS.split(',') : undefined
  if (
    ids &&
    (new Set(ids).size !== owners.length ||
      ids.length !== owners.length ||
      ids.some((id) => !mongoose.isObjectIdOrHexString(id)))
  ) {
    throw new Error('Supply three distinct chef IDs')
  }
  for (const [i, name] of owners.entries()) {
    const email = name.toLowerCase() + '@foodielocal.example.com'
    const assigned = ids?.[i]
    let chef
    if (assigned) {
      chef = await Chef.findOne({ _id: assigned, status: 'approved' })
      if (!chef) throw new Error('Seed owner must be an approved chef')
    } else {
      const coordinates = Object.values(areas)[i]
      let user = await User.findOne({ email })
      if (!user)
        user = await User.create({
          email,
          name,
          phone: '900000000' + i,
          role: 'chef',
          isEmailVerified: true,
          password: randomBytes(32).toString('hex'),
          location: { coordinates },
          address: { street: 'Demo kitchen', city: 'Bengaluru', state: 'Karnataka', zipCode: '560038' },
        })
      if (user.role !== 'chef') throw new Error('Reserved seed account conflict')
      chef = await Chef.findOne({ userId: user.id })
      if (!chef)
        chef = await Chef.create({
          userId: user.id,
          businessName: name,
          description: 'Home kitchen in Bengaluru',
          specialties: ['indian'],
          kitchenLicense: 'DEMO-' + name,
          status: 'approved',
          serviceArea: { coordinates },
          serviceRadius: 25,
          availability: { isActive: true },
        })
    }
    for (const dish of dishes.filter((d) => d.chef === name)) {
      const existing = await Meal.findOne({ seedKey: dish.id })
      if (existing) {
        if (!existing.chefId.equals(chef.id))
          throw new Error('Seed kitchen changed. Manual reassignment required.')
        continue
      }
      await Meal.create({
        chefId: chef.id,
        seedKey: dish.id,
        photo: dish.id,
        category: dish.category,
        name: dish.name,
        rating: { average: [4.8, 4.1, 3.9][dish.id % 3], count: 10 },
        description: dish.name + ' from ' + name + '’s kitchen.',
        price: dish.price / 100,
        preparationTime: 25,
        servingSize: 1,
        cuisine: 'indian',
        dietaryTags: dish.veg ? ['vegetarian'] : [],
        availability: { date: new Date(), startTime: '00:00', endTime: '23:59', quantity: 100 },
      })
    }
  }
}
if (require.main === module) {
  const name = process.env.MONGODB_URI?.split('?')[0].split('/').pop()
  if (name !== 'foodielocal' || process.env.DEMO_MODE !== 'true')
    throw new Error('Dedicated foodielocal database required')
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(seed)
    .catch((err) => {
      console.error('Seed failed:', err.name)
      process.exitCode = 1
    })
    .finally(() => mongoose.disconnect())
}
module.exports = seed
