// Disposable development database. Never load the deployment .env in this process.
const { randomBytes } = require('node:crypto')
const mongoose = require('mongoose')
const { MongoMemoryReplSet } = require('mongodb-memory-server')

async function preview() {
  if (process.env.NODE_ENV === 'production' || process.env.RENDER) throw new Error('Local preview only')
  const port = Number(process.env.PORT || 3000)
  const url = 'http://127.0.0.1:' + port
  Object.assign(process.env, {
    NODE_ENV: 'development',
    RATE_LIMIT_MAX_REQUESTS: '1000',
    STOREFRONT_ONLY: 'true',
    DEMO_MODE: 'true',
    JWT_SECRET: randomBytes(48).toString('hex'),
    FRONTEND_URL: url,
    STOREFRONT_URL: url,
    EMAIL_HOST: '',
    RESEND_API_KEY: '',
    SEED_CHEF_IDS: '',
  })
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  let server
  async function close() {
    if (server) server.close()
    await mongoose.disconnect()
    await db.stop()
  }
  try {
    await mongoose.connect(db.getUri('foodielocal_test'))
    await require('./seedStore')()
    // This route only exists on the disposable loopback server.
    const { User } = require('./models/User')
    const express = require('express')
    const local = express()
    const credentials = {}
    for (const [i, role] of ['customer', 'admin', 'chef'].entries()) {
      const email = role + '@preview.example.com'
      const password = randomBytes(18).toString('hex')
      if (role === 'chef') {
        const chef = await User.findOne({ role: 'chef', name: require('../docs/model')[0].chef })
        chef.email = email
        chef.password = password
        await chef.save()
      } else {
        await User.create({
          role,
          email,
          password,
          name: 'Sample ' + role,
          phone: '880000000' + i,
          address: { street: 'Demo house', city: 'Bengaluru', state: 'Karnataka', zipCode: '560038' },
          location: { coordinates: Object.values(require('./storeMenu').areas)[0] },
        })
      }
      credentials[role] = { email, password }
    }
    local.get('/api/v1/preview', (req, res) => {
      if (req.hostname !== '127.0.0.1' && req.hostname !== 'localhost') return res.sendStatus(403)
      res.set('Cache-Control', 'no-store').json({ success: true, data: credentials })
    })
    local.use(require('./server'))
    server = local.listen(port, '127.0.0.1')
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
    console.log('Temporary demo (orders reset on exit): ' + url)
    process.once('SIGINT', close)
    process.once('SIGTERM', close)
  } catch (err) {
    await close()
    throw err
  }
}
preview().catch((err) => {
  console.error('Preview failed:', err.name, err.code || '')
  process.exitCode = 1
})
