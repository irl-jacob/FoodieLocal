// Run explicitly from the backend directory. Existing accounts are never elevated.
require('dotenv').config()
const mongoose = require('mongoose')
const { User } = require('./models/User')
const { areas } = require('./storeMenu')
const { validatePasswordStrength } = require('./utils/auth')

async function provision() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, MONGODB_URI: uri } = process.env
  if (
    !email ||
    !password ||
    Buffer.byteLength(password) > 72 ||
    password.length < 16 ||
    !validatePasswordStrength(password).isValid
  )
    throw Error(
      'Provide ADMIN_EMAIL and a unique ADMIN_PASSWORD (16+ characters, upper/lowercase, digit and symbol).',
    )
  if (!uri || uri.split('?')[0].split('/').pop() !== 'foodielocal' || process.env.STOREFRONT_ONLY !== 'true')
    throw Error('Use the dedicated foodielocal database with STOREFRONT_ONLY=true.')
  await mongoose.connect(uri)
  await User.init()
  if (await User.exists({ email: email.trim().toLowerCase() }))
    throw Error('Choose a new dedicated email. Existing accounts cannot be promoted.')
  await User.create({
    name: 'Store admin',
    email,
    password,
    role: 'admin',
    phone: '9000000010',
    location: { coordinates: Object.values(areas)[0] },
    address: { street: 'Portfolio kitchen', city: 'Bengaluru', state: 'Karnataka', zipCode: '560038' },
  })
  console.log('Admin created. Sign in at #admin and remove the two provisioning variables.')
}
if (require.main === module)
  provision()
    .catch((error) => {
      console.error(
        error.name === 'Error' && /^(Provide |Use the |Choose a )/.test(error.message)
          ? error.message
          : 'Admin creation failed: ' + error.name,
      )
      process.exitCode = 1
    })
    .finally(() => mongoose.disconnect())
