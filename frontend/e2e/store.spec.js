import { test, expect } from '@playwright/test'

test('customer checkout → admin queue → kitchen and customer history', async ({ browser }) => {
  async function signIn(role, width) {
    const tab = await browser.newPage({ viewport: { width, height: 850 } })
    await tab.goto(role === 'admin' ? '/#admin' : '/#account')
    await tab.locator('[data-action=preview][data-id=' + role + ']').click()
    return tab
  }
  const customer = await signIn('customer', 360)
  await expect(customer.locator('[data-action=logout]')).toBeVisible()
  await customer.locator('#close').click()
  await customer.locator('#grid article:first-child .qty button').click()
  await expect(customer.locator('#count')).toHaveText('1')
  await customer.locator('header a[href="#bag"]').click()
  await customer.locator('dialog a[href="#checkout"]').click()
  await customer.locator('[data-form=checkout] button').click()
  await expect(customer.locator('dialog section').first()).toContainText('pending')
  const admin = await signIn('admin', 1440)
  const card = admin.locator('#desk section').first()
  await expect(card).toContainText('Pending')
  const search = admin.locator('#desk input[type=search]')
  await search.fill('no-such-kitchen')
  await expect(card).toBeHidden()
  await search.clear()
  for (const status of ['Confirmed', 'Preparing', 'Ready', 'Out for delivery', 'Delivered']) {
    await admin
      .getByRole('button', { name: 'Mark ' + status.toLowerCase(), exact: true })
      .first()
      .click()
    await expect(card.locator('strong')).toHaveText(status)
  }
  await customer.reload()
  await expect(customer.locator('dialog section').first()).toContainText('delivered')
  await customer.goto('/#admin')
  await expect(customer.locator('dialog')).toContainText('Administrator access required')
  await expect(customer.locator('#desk')).toHaveCount(0)
  await admin.reload()
  await expect(card.locator('strong')).toHaveText('Delivered')
  const chef = await signIn('chef', 768)
  await expect(chef.locator('dialog')).toContainText('delivered')
  for (const tab of [customer, admin, chef]) await tab.close()
})

test('guests can register, order, cancel and reorder without an email round trip', async ({ page }) => {
  await page.goto('/')
  await page.locator('#grid article:first-child .qty button').click()
  await page.locator('header a[href="#bag"]').click()
  await page.locator('dialog a[href="#account"]').click()
  await page.locator('dialog a[href="#register"]').click()
  const profile = {
    name: 'Review Demo',
    email: 'review@example.com',
    password: 'Portfolio1!',
    street: 'Demo street',
    phone: '9000000030',
    zipCode: '560038',
  }
  for (const [name, value] of Object.entries(profile)) await page.fill('[name="' + name + '"]', value)
  await page.locator('[data-form=register] button').click()
  await page.locator('a[href="#checkout"]').click()
  await page.locator('[data-form=checkout] button').click()
  await page.locator('[data-action=cancel]').first().click()
  await expect(page.locator('dialog section').first()).toContainText('cancelled')
  await page.locator('[data-action=reorder]').first().click()
  await expect(page.locator('dialog a[href="#checkout"]')).toBeVisible()
})
