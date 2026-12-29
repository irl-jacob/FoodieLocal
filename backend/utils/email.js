const nodemailer = require('nodemailer')

async function sendLink(to, action, token) {
  const { EMAIL_HOST, EMAIL_USER, EMAIL_PASS, EMAIL_PORT, FRONTEND_URL } = process.env
  const { RESEND_API_KEY, EMAIL_FROM, STOREFRONT_URL } = process.env
  if (!FRONTEND_URL) return false
  if (action !== 'reset') return false
  const subject = 'Reset your FoodieLocal password'
  const text =
    subject + '\n' + (STOREFRONT_URL || FRONTEND_URL).replace(/\/$/, '') + '/#' + action + '/' + token
  try {
    if (RESEND_API_KEY && EMAIL_FROM) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, text }),
        signal: AbortSignal.timeout(8000),
      })
      return response.ok
    }
    if (!EMAIL_HOST || !EMAIL_USER || !EMAIL_PASS) return false
    const port = Number(EMAIL_PORT || 587)
    const client = nodemailer.createTransport({
      host: EMAIL_HOST,
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user: EMAIL_USER, pass: EMAIL_PASS },
      connectionTimeout: 8000,
    })
    await client.sendMail({ from: EMAIL_USER, to, subject, text })
    return true
  } catch {
    console.error('FoodieLocal mail delivery failed')
    return false
  }
}
module.exports = { sendLink }
