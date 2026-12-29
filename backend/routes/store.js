const router = require('express').Router()
const mongoose = require('mongoose')
const Joi = require('joi')
const { protect, authorize } = require('../middleware/auth')
const { Cart } = require('../models/Cart')
const { Order } = require('../models/Order')
const { Meal } = require('../models/Meal')
const { Chef } = require('../models/Chef')
const { User } = require('../models/User')
const { catalog, areas } = require('../storeMenu')
const { quote, promos } = require('../utils/quote')

function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { statusCode: status })
}
function atomic(fn) {
  return handle(fn, true)
}
function handle(fn, transactional = false) {
  return async (req, res, next) => {
    try {
      let data
      if (transactional)
        await mongoose.connection.transaction(async (session) => {
          data = await fn(req, session)
        })
      else data = await fn(req)
      res.json({ success: true, data })
    } catch (error) {
      if (error.statusCode || error.name === 'ValidationError' || error.code === 11000) {
        const message = error.code === 11000 ? 'Entry already exists. Refresh and try again.' : error.message
        return res.status(error.statusCode || 400).json({ error: { message } })
      }
      next(error)
    }
  }
}
function fields(schema, body) {
  const { error, value } = Joi.object(schema).required().validate(body)
  check(!error, error?.message)
  return value
}
const areaField = Joi.string()
  .valid(...Object.keys(areas))
  .required()
const id = Joi.string().hex().length(24).required()
router.get(
  '/menu',
  handle((req) => catalog(fields({ area: areaField }, req.query).area)),
)
router.use(protect)
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

// The entire bag is priced together so the same quote drives preview and checkout.
async function basket(req, session) {
  const customerId = req.user.id
  let cart = await Cart.findOne({ customerId }).session(session)
  if (cart?.isExpired) {
    await cart.deleteOne({ session })
    cart = null
  }
  if (!cart) cart = new Cart({ customerId })
  const { area, deliveryType, promo, items, mergeId, revision } = fields(
    {
      area: areaField,
      deliveryType: Joi.string().valid('pickup', 'delivery').required(),
      promo: Joi.string()
        .uppercase()
        .trim()
        .valid('', ...Object.keys(promos))
        .default(''),
      items: Joi.object()
        .pattern(/^[a-f0-9]{24}$/, Joi.number().integer().min(1).max(100))
        .max(100),
      mergeId: Joi.string().guid(),
      revision: Joi.number().integer().min(0),
    },
    req.body,
  )
  const available = new Map((await catalog(area, session)).map((d) => [d.id, d]))
  const counts = new Map(cart.items.map((i) => [String(i.mealId), i.quantity]))
  if (mergeId) check(items, 'Guest items required.')
  if (items && !mergeId) {
    check(revision === (cart.__v || 0), 'Bag changed. Refresh to see the latest items.', 409)
    counts.clear()
  }
  if (items && (!mergeId || !cart.mergeIds.includes(mergeId))) {
    for (const [key, n] of Object.entries(items)) counts.set(key, (counts.get(key) || 0) + n)
    if (mergeId) {
      check(cart.mergeIds.length < 100, 'Guest merge limit reached. Clear the guest bag first.', 409)
      cart.mergeIds.push(mergeId)
    }
  }
  const skipped = []
  const lines = []
  for (const [key, n] of counts) {
    const dish = available.get(key)
    if (!dish || n > dish.stock || n > 100) {
      skipped.push(dish?.name || key)
      if (!dish) continue
    }
    lines.push({
      mealId: key,
      chefId: dish.chefId,
      price: dish.price / 100,
      quantity: Math.min(n, dish.stock, 100),
    })
  }
  const totals = quote(lines, deliveryType, promo)
  cart.items = lines
  cart.promoCode = promo || undefined
  cart.deliveryType = deliveryType
  cart.discount = totals.discount / 100
  return { cart, totals, skipped, area }
}

router.post(
  '/bag',
  atomic(async (req, session) => {
    const { cart, totals, skipped, area } = await basket(req, session)
    cart.expiresAt = new Date(Date.now() + 86400000)
    cart.sessionId = area
    cart.increment()
    await cart.save({ session })
    return {
      items: Object.fromEntries(cart.items.map((i) => [i.mealId, i.quantity])),
      revision: cart.__v,
      fee: totals.fee,
      total: totals.total,
      discount: totals.discount,
      skipped,
    }
  }),
)

router.post(
  '/checkout',
  atomic(async (req, session) => {
    check(process.env.DEMO_MODE === 'true', 'This checkout accepts portfolio orders only.', 503)
    const { revision, total, street, notes } = fields(
      {
        revision: Joi.number().integer().required(),
        total: Joi.number().integer().positive().required(),
        street: Joi.string().trim().max(100).required(),
        notes: Joi.string().max(500).allow(''),
      },
      req.body,
    )
    const customerId = req.user.id
    const saved = await Cart.findOne({ customerId }).session(session)
    check(
      saved && saved.__v === revision && saved.items.length && !saved.isExpired,
      'Bag changed or already ordered. Refresh your bag.',
      409,
    )
    const area = saved.sessionId
    check(Object.hasOwn(areas, area), 'Review the delivery area.', 409)
    const deliveryType = saved.deliveryType
    const result = await basket(
      { user: req.user, body: { area, deliveryType, promo: saved.promoCode } },
      session,
    )
    check(
      result.cart.items.length === saved.items.length &&
        result.cart.items.every(
          (line, i) => line.chefId.equals(saved.items[i].chefId) && line.price === saved.items[i].price,
        ) &&
        !result.skipped.length &&
        result.totals.total === total,
      'Availability or price changed. Review the bag again.',
      409,
    )
    const receipts = []
    for (const part of result.totals.parts) {
      for (const item of part.items) {
        const stock = 'availability.remainingQuantity'
        const update = await Meal.updateOne(
          { _id: item.mealId, isActive: true, [stock]: { $gte: item.quantity } },
          { $inc: { [stock]: -item.quantity } },
          { session },
        )
        check(update.modifiedCount, 'Sold out. Refresh your bag.', 409)
      }
      const order = new Order({
        demo: true,
        customerId,
        items: part.items,
        totalAmount: part.subtotal / 100,
        discount: part.discount / 100,
        deliveryFee: part.fee / 100,
        finalAmount: part.total / 100,
        deliveryType,
        customerNotes: notes,
        deliveryAddress: {
          street,
          city: area,
          state: 'Karnataka',
          zipCode: { Indiranagar: '560038', Koramangala: '560034', Whitefield: '560066' }[area],
          coordinates: areas[area],
        },
      })
      order.history.push({ status: order.status, actor: customerId, role: req.user.role })
      await order.save({ session })
      receipts.push(order.id)
    }
    saved.items = []
    saved.discount = 0
    saved.promoCode = undefined
    saved.increment()
    await saved.save({ session })
    return { receipts, revision: saved.__v }
  }),
)

// Restrict operations to demo receipts and exclude customer addresses and account details.
router.get(
  '/admin/orders',
  authorize('admin'),
  handle(async (req) => {
    const { page } = fields({ page: Joi.number().integer().min(1).max(10000).default(1) }, req.query)
    const filter = { demo: true }
    const limit = 20
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .select('items deliveryType status finalAmount createdAt history.status history.at history.role')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('items.mealId', 'name')
        .populate('items.chefId', 'businessName')
        .lean(),
      Order.countDocuments(filter),
    ])
    return { orders, page, pages: Math.ceil(total / limit), total }
  }),
)

router.get(
  '/orders',
  handle((req) =>
    Order.find({ customerId: req.user.id, demo: true })
      .select('-history.actor')
      .sort({ createdAt: -1 })
      .populate('items.mealId', 'name')
      .populate('items.chefId', 'businessName')
      .lean(),
  ),
)

async function kitchen(userId) {
  const chef = await Chef.findOne({ userId, status: 'approved' })
  check(chef, 'Chef approval required.', 403)
  return chef
}

router.put(
  '/orders/:id',
  atomic(async (req, session) => {
    const { status, minutes } = fields(
      {
        status: Joi.string().required(),
        minutes: Joi.number().integer().min(1).max(480),
      },
      req.body,
    )
    check(!id.validate(req.params.id).error, 'Invalid order ID.')
    const order = await Order.findOne({ _id: req.params.id, demo: true }).session(session)
    check(order, 'Order unavailable.', 404)
    const customer = req.user.role !== 'admin' && order.customerId.equals(req.user.id)
    if (customer) check(status === 'cancelled' && order.canBeCancelled, 'Cancellation unavailable.', 403)
    else if (req.user.role !== 'admin') {
      const chef = await kitchen(req.user.id)
      check(
        order.items.every((item) => item.chefId.equals(chef.id)),
        'Order unavailable.',
        403,
      )
    }
    check(
      order.deliveryType !== 'pickup' || status !== 'out_for_delivery',
      'Pickup orders stay at the kitchen.',
    )
    check(!['cancelled', 'delivered'].includes(order.status), 'Order already closed.', 409)
    try {
      order.validateStatusTransition(status)
    } catch {
      check(false, 'Invalid order transition.', 409)
    }
    if (status === 'cancelled' && order.status !== 'cancelled') {
      for (const item of order.items) {
        await Meal.updateOne(
          { _id: item.mealId },
          { $inc: { 'availability.remainingQuantity': item.quantity } },
          { session },
        )
      }
    }
    if (status !== order.status) {
      order.history.push({ status, actor: req.user.id, role: req.user.role })
      order.status = status
    }
    if (minutes && !customer) order.estimatedDeliveryTime = new Date(Date.now() + minutes * 60000)
    await order.save({ session, validateModifiedOnly: true })
    return { status }
  }),
)

router.post(
  '/apply',
  authorize('customer'),
  handle(async (req) => {
    const info = fields(
      {
        businessName: Joi.string().trim().min(2).max(100).required(),
        description: Joi.string().min(10).max(500).required(),
        kitchenLicense: Joi.string().trim().max(80).required(),
        area: areaField,
      },
      req.body,
    )
    check(process.env.DEMO_MODE === 'true', 'Only demo applications are supported.', 503)
    const chef = await Chef.create({
      userId: req.user.id,
      businessName: info.businessName,
      description: info.description,
      kitchenLicense: info.kitchenLicense,
      serviceArea: { coordinates: areas[info.area] },
      specialties: ['indian'],
    })
    return { status: chef.status }
  }),
)

router.get(
  '/kitchen',
  authorize('chef'),
  handle(async (req) => {
    const chef = await kitchen(req.user.id)
    return {
      businessName: chef.businessName,
      description: chef.description,
      active: chef.availability.isActive,
      meals: await Meal.find({ chefId: chef.id }).lean(),
      orders: await Order.find({ 'items.chefId': chef.id, demo: true })
        .select('-customerId -deliveryAddress.coordinates')
        .sort({ createdAt: -1 })
        .populate('items.mealId', 'name')
        .lean(),
    }
  }),
)
router.put(
  '/kitchen',
  authorize('chef'),
  handle(async (req) => {
    const chef = await kitchen(req.user.id)
    const data = fields(
      {
        businessName: Joi.string().max(100).required(),
        description: Joi.string().max(500).required(),
        active: Joi.boolean().required(),
      },
      req.body,
    )
    chef.businessName = data.businessName
    chef.description = data.description
    chef.availability.isActive = data.active
    await chef.save()
    return { status: chef.status }
  }),
)
router.post(
  '/meal',
  authorize('chef'),
  handle(async (req) => {
    const chef = await kitchen(req.user.id)
    const { mealId, name, description, price, photo, category, veg, active, quantity } = fields(
      {
        mealId: id.optional().allow(''),
        name: Joi.string().required(),
        description: Joi.string().required(),
        price: Joi.number().precision(2).min(0.01).required(),
        photo: Joi.number().integer().min(0).max(11).required(),
        category: Joi.string().valid('Rice bowls', 'Street bites', 'Curries', 'Desserts').required(),
        veg: Joi.boolean().required(),
        active: Joi.boolean().required(),
        quantity: Joi.number().integer().min(0).max(1000).required(),
      },
      req.body,
    )
    const meal = mealId
      ? await Meal.findOne({ _id: mealId, chefId: chef.id })
      : new Meal({ chefId: chef.id, preparationTime: 25, servingSize: 1, cuisine: 'indian' })
    check(meal, 'Unknown dish.', 404)
    Object.assign(meal, {
      name,
      description,
      price,
      photo,
      category,
      isActive: active,
      dietaryTags: veg ? ['vegetarian'] : [],
      availability: {
        date: new Date(),
        startTime: '00:00',
        endTime: '23:59',
        quantity: Math.max(1, quantity),
        remainingQuantity: quantity,
      },
    })
    await meal.save()
    return { id: meal.id }
  }),
)

router.get(
  '/applications',
  authorize('admin'),
  handle(() =>
    Chef.find({ status: 'pending' })
      .select('businessName description kitchenLicense userId')
      .populate('userId', 'name email')
      .lean(),
  ),
)
router.put(
  '/applications/:id',
  authorize('admin'),
  atomic(async (req, session) => {
    const { status } = fields({ status: Joi.string().valid('approved', 'rejected').required() }, req.body)
    check(!id.validate(req.params.id).error, 'Invalid application ID.')
    const chef = await Chef.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      { $set: { status, 'availability.isActive': status === 'approved' } },
      { new: true, session },
    )
    check(chef, 'Application already processed.', 409)
    if (status === 'approved') {
      const updated = await User.updateOne(
        { _id: chef.userId, role: 'customer', isActive: true },
        { $set: { role: 'chef' } },
        { session },
      )
      check(updated.modifiedCount, 'Applicant no longer eligible.', 409)
    }
    return { status }
  }),
)
module.exports = router
