const { MongoMemoryReplSet } = require('mongodb-memory-server')
const mongoose = require('mongoose')
const request = require('supertest')
const { randomUUID } = require('crypto')
Object.assign(process.env, {
  DEMO_MODE: 'true',
  STOREFRONT_ONLY: 'true',
  JWT_SECRET: randomUUID(),
  RESEND_API_KEY: '',
  EMAIL_HOST: '',
  EMAIL_USER: '',
  NODE_ENV: 'test',
})
jest.mock('../../utils/email', () => ({ sendLink: jest.fn().mockResolvedValue(true) }))
const { sendLink } = require('../../utils/email')
const app = require('../../server')
const seed = require('../../seedStore')
const { User } = require('../../models/User')
const { Cart } = require('../../models/Cart')
const { Order } = require('../../models/Order')
const { generateToken } = require('../../utils/auth')
let db
const base = '/api/v1'
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(db.getUri('foodielocal_test'))
  await seed()
  await seed()
}, 90000)
afterAll(async () => {
  await mongoose.disconnect()
  if (db) await db.stop()
})
test('guest merge, server pricing, split demo checkout and ownership', async () => {
  const area = 'Indiranagar'
  const meals = (
    await request(app)
      .get(base + '/store/menu')
      .query({ area })
      .expect(200)
  ).body.data
  expect(meals).toHaveLength(12)
  const profile = {
    name: 'Demo User',
    phone: '9000000001',
    email: 'test@example.com',
    password: 'Example1!',
    address: { street: 'Demo street', city: 'Bengaluru', state: 'Karnataka', zipCode: '560038' },
    location: { coordinates: [77.64, 12.97] },
  }
  await request(app)
    .post(base + '/auth/register')
    .send({ ...profile, role: 'admin' })
    .expect(400)
  const auth = await request(app)
    .post(base + '/auth/register')
    .send(profile)
    .expect(201)
  const customer = auth.body.data.token
  const api = (path, token = customer) =>
    request(app)
      .post(base + '/store/' + path)
      .set('Authorization', 'Bearer ' + token)
  const merge = {
    area,
    deliveryType: 'delivery',
    promo: 'WELCOME10',
    mergeId: randomUUID(),
    items: { [meals[0].id]: 1, [meals[1].id]: 1 },
  }
  const bag = async () => (await api('bag').send(merge).expect(200)).body.data
  await bag()
  const { total, revision } = await bag()
  expect(total).toBe(24900 + 19900 + 6000 - 1000)
  const order = { revision, total, street: 'Demo street' }
  await api('checkout')
    .send({ ...order, paymentIntentId: 'fake' })
    .expect(400)
  const results = await Promise.all([api('checkout').send(order), api('checkout').send(order)])
  expect(results.map((r) => r.status).sort()).toEqual([200, 409])
  const winner = results.find((r) => r.status === 200).body.data
  expect(winner.receipts).toHaveLength(2)
  expect(winner.revision).toBeGreaterThan(revision)
  const orders = await Order.find()
  expect(orders).toHaveLength(2)
  expect(orders.reduce((sum, o) => sum + Math.round(o.finalAmount * 100), 0)).toEqual(total)
  expect(orders.every((o) => o.paymentStatus === 'pending')).toBe(true)
  expect((await Cart.findOne()).items).toHaveLength(0)
  const other = await User.findOne({ role: 'chef', name: meals[1].chef })
  const update = (token) =>
    request(app)
      .put(base + '/store/orders/' + orders[0].id)
      .set('Authorization', 'Bearer ' + token)
  await update(generateToken({ id: other.id }))
    .send({ status: 'confirmed' })
    .expect(403)
  await update(customer).send({ status: 'cancelled' }).expect(200)
  await api('meal').send({}).expect(403)
}, 30000)

test('applications without email verification, admin review and chef-owned stock and order changes', async () => {
  const customer = await User.findOne({ role: 'customer' })
  expect(customer).toBeTruthy()
  const auth = (user) => 'Bearer ' + generateToken({ id: user.id })
  const post = (user, path) =>
    request(app)
      .post(base + '/store/' + path)
      .set('Authorization', auth(user))
  const application = {
    area: 'Indiranagar',
    businessName: 'Fresh Meals',
    description: 'Local food made daily',
    kitchenLicense: 'TEST-APPLICATION',
  }
  expect(customer.isEmailVerified).toBe(false)
  expect(sendLink).not.toHaveBeenCalled()
  await post(customer, 'apply').send(application).expect(200)
  const list = (user) =>
    request(app)
      .get(base + '/store/applications')
      .set('Authorization', auth(user))
  await list(customer).expect(403)
  const admin = await User.findOne({ role: 'chef', name: require('../../../docs/model')[2].chef })
  admin.role = 'admin'
  await admin.save()
  const pending = (await list(admin).expect(200)).body.data
  expect(pending).toHaveLength(1)
  await request(app)
    .put(base + '/store/applications/' + pending[0]._id)
    .set('Authorization', auth(admin))
    .send({ status: 'approved' })
    .expect(200)
  const dish = {
    name: 'Aloo Rice',
    description: 'Rice and potatoes',
    price: 120,
    photo: 1,
    category: 'Rice bowls',
    veg: true,
    active: true,
    quantity: 3,
  }
  const created = await post(customer, 'meal').send(dish).expect(200)
  const chef = await User.findOne({ name: require('../../../docs/model')[1].chef })
  await post(chef, 'meal')
    .send({ ...dish, mealId: created.body.data.id })
    .expect(404)
  const orders = (
    await request(app)
      .get(base + '/store/kitchen')
      .set('Authorization', auth(chef))
      .expect(200)
  ).body.data.orders
  const order = orders.find((o) => o.status === 'pending')
  const change = () =>
    request(app)
      .put(base + '/store/orders/' + order._id)
      .set('Authorization', auth(chef))
  await change().send({ status: 'delivered' }).expect(409)
  await change().send({ status: 'confirmed', minutes: 15 }).expect(200)
  const tracked = (
    await request(app)
      .get(base + '/store/orders')
      .set('Authorization', auth(customer))
      .expect(200)
  ).body.data
  expect(tracked.find((o) => o._id === order._id).status).toBe('confirmed')
})

test('password reset tokens work once, old password stops working and payment APIs stay off', async () => {
  const email = 'test@example.com'
  const password = 'UpdatedPassword1!'
  await request(app)
    .post(base + '/auth/forgot-password')
    .send({ email })
    .expect(200)
  const reset = sendLink.mock.calls.find((call) => call[0] === email && call[1] === 'reset')[2]
  const change = () =>
    request(app)
      .post(base + '/auth/reset-password/' + reset)
      .send({ password })
  await change().expect(200)
  await change().expect(400)
  await request(app)
    .post(base + '/auth/login')
    .send({ email, password: 'Example1!' })
    .expect(401)
  await request(app)
    .post(base + '/auth/login')
    .send({ email, password })
    .expect(200)
  await request(app)
    .post(base + '/payments/create-intent')
    .send({})
    .expect(404)
})

test('demo emails use the storefront subpath and support HTTPS delivery', async () => {
  const { sendLink: send } = jest.requireActual('../../utils/email')
  Object.assign(process.env, {
    FRONTEND_URL: 'https://example.com',
    STOREFRONT_URL: 'https://example.com/project/',
    RESEND_API_KEY: 'test',
    EMAIL_FROM: 'demo@example.com',
  })
  const fetchMock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: false })
  try {
    expect(await send('example@example.com', 'reset', 'token')).toBe(true)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).text).toContain(
      'https://example.com/project/#reset/token',
    )
    expect(await send('example@example.com', 'reset', 'token')).toBe(false)
  } finally {
    fetchMock.mockRestore()
    delete process.env.RESEND_API_KEY
  }
})

test('suspending a chef hides the kitchen, restoring it returns the menu', async () => {
  const admin = await User.findOne({ role: 'admin' })
  const chef = await User.findOne({ role: 'chef', name: require('../../../docs/model')[0].chef })
  const update = async (isActive) =>
    request(app)
      .put(base + '/users/' + chef.id + '/status')
      .set('Authorization', 'Bearer ' + generateToken({ id: admin.id }))
      .send({ isActive })
      .expect(200)
  const list = async () =>
    (
      await request(app)
        .get(base + '/store/menu')
        .query({ area: Object.keys(require('../../storeMenu').areas)[0] })
        .expect(200)
    ).body.data
  const count = (await list()).length
  await update(false)
  expect((await list()).length).toBeLessThan(count)
  await update(true)
  expect((await list()).length).toBe(count)
})

test('admin password login, role-restricted queue and customer-visible fulfilment', async () => {
  const admin = await User.findOne({ role: 'admin' })
  admin.password = 'Kitchen1!'
  await admin.save()
  const result = await request(app)
    .post(base + '/auth/login')
    .send({ email: admin.email, password: 'Kitchen1!' })
    .expect(200)
  const customer = await User.findOne({ email: 'test@example.com' })
  const queue = (token) =>
    request(app)
      .get(base + '/store/admin/orders')
      .set('Authorization', 'Bearer ' + token)
  await queue(generateToken({ id: customer.id })).expect(403)
  const jwt = result.body.data.token
  const orders = (await queue(jwt).expect(200)).body.data.orders
  const order = orders.find((o) => o.status === 'confirmed')
  expect(order).toBeDefined()
  expect(order.deliveryAddress).toBeUndefined()
  expect(order.history.some((h) => h.actor)).toBe(false)
  const step = (status) =>
    request(app)
      .put(base + '/store/orders/' + order._id)
      .set('Authorization', 'Bearer ' + jwt)
      .send({ status })
  await step('delivered').expect(409)
  for (const status of ['preparing', 'ready', 'out_for_delivery', 'delivered']) await step(status).expect(200)
  const receipt = (
    await request(app)
      .get(base + '/store/orders')
      .set('Authorization', 'Bearer ' + generateToken({ id: customer.id }))
      .expect(200)
  ).body.data.find((o) => o._id === order._id)
  expect(receipt.status).toBe('delivered')
  expect(receipt.history.map((h) => h.role)).toEqual(['customer', 'chef', 'admin', 'admin', 'admin', 'admin'])
  expect(receipt.history.some((h) => h.actor)).toBe(false)
  await step('cancelled').expect(409)
  await request(app)
    .get(base + '/preview')
    .expect(404)
})
