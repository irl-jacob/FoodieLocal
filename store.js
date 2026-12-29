'use strict'

if (!window.storeConfig.demo) {
  const $ = (selector) => document.querySelector(selector)
  const dialog = $('dialog')
  const body = $('#body')
  const area = $('#area')
  const page = () => location.hash.slice(1)
  const money = (n) => '₹' + (n / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })
  const escape = (value) =>
    String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const guestKey = 'foodielocal:guest:v1'
  const authKey = 'foodielocal:session:v1'
  let token = '',
    user,
    dishes = [],
    category = 'All',
    busy = false,
    requestNumber = 0
  let deliveryType = 'delivery',
    promo = '',
    bag = {},
    bill = {},
    mergeId,
    orderList = [],
    kitchen
  const current = () => dishes.filter((d) => bag[d.id])
  const dish = (id) => dishes.find((d) => d.id === id)
  const count = () => Object.values(bag).reduce((sum, n) => sum + n, 0)
  const subtotal = () => current().reduce((sum, d) => sum + bag[d.id] * d.price, 0)
  const notice = (message) => ($('#notice').textContent = message)
  const feedback = (message) => {
    if (dialog.open) $('#error').textContent = message
    else notice(message)
  }
  function guest() {
    mergeId = null
    try {
      const saved = JSON.parse(localStorage.getItem(guestKey))
      if (
        saved &&
        saved.items &&
        Object.entries(saved.items).every(
          ([k, n]) => /^[a-f0-9]{24}$/.test(k) && Number.isInteger(n) && n > 0 && n <= 100,
        )
      ) {
        bag = saved.items
        mergeId = saved.mergeId
      }
    } catch {
      notice('Storage unavailable. Keep this tab open to retain your bag.')
    }
  }
  function remember() {
    try {
      if (count()) localStorage.setItem(guestKey, JSON.stringify({ items: bag, mergeId }))
      else localStorage.removeItem(guestKey)
    } catch {
      notice('Guest bag could not be saved.')
    }
  }
  function logout() {
    token = ''
    adminPage = 1
    user = null
    bag = {}
    bill = {}
    kitchen = null
    receipts = []
    orderList = []
    promo = ''
    try {
      sessionStorage.removeItem(authKey)
    } catch {}
    guest()
    $('#account').textContent = 'Sign in'
    returnTo = ''
    draw()
  }
  async function api(path, data, method = data ? 'POST' : 'GET') {
    const headers = {}
    if (token && !path.startsWith('/auth/') && !path.startsWith('/store/menu?'))
      headers.Authorization = 'Bearer ' + token
    if (data) headers['Content-Type'] = 'application/json'
    const response = await fetch(window.storeConfig.api + path, {
      headers,
      method,
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(65000),
    })
    if (response.status === 401 && headers.Authorization) {
      logout()
      location.hash = 'account'
      throw Error('Session expired. Sign in again.')
    }
    const result = await response.json().catch(() => null)
    if (!response.ok || !result?.success) {
      const error = Error(result?.error?.message || 'Service unavailable. Please retry.')
      error.status = response.status
      throw error
    }
    return result.data ?? result
  }
  async function run(fn) {
    if (busy) return
    busy = true
    $('#error').textContent = ''
    notice('')
    document.body.setAttribute('aria-busy', 'true')
    try {
      await fn()
    } catch (error) {
      feedback(
        error.name === 'TypeError' || error.name === 'TimeoutError'
          ? 'Connection interrupted. Please retry.'
          : error.message,
      )
    } finally {
      busy = false
      document.body.removeAttribute('aria-busy')
    }
  }
  function controls(d) {
    const name = escape(d.name)
    const id = d.id
    if (!bag[id])
      return `<button class="add" data-plus="${id}" aria-label="Add ${name}">${d.photo === 0 ? 'Add to bag' : 'Add'} ＋</button>`
    return `<div class="step"><button data-minus="${id}" aria-label="Remove one ${name}">−</button>${bag[id]}<button data-plus="${id}" aria-label="Add one ${name}">+</button></div>`
  }
  function filter() {
    const query = $('#search').value.trim().toLowerCase()
    for (const button of $('#categories').children)
      button.setAttribute('aria-pressed', button.textContent === category)
    for (const d of dishes) {
      $('#dish' + d.id).hidden =
        (category !== 'All' && d.category !== category) ||
        ($('#veg').checked && !d.veg) ||
        ($('#price').value && d.price > Number($('#price').value) * 100) ||
        d.rating < Number($('#stars').value) ||
        ![d.name, d.chef].some((s) => s.toLowerCase().includes(query))
    }
    $('#empty').hidden = !!$('#grid article:not([hidden])')
  }
  function draw() {
    $('#count').textContent = count()
    $('#bar').textContent = 'View bag (' + count() + ') · ' + money(subtotal()) + ' subtotal'
    $('#bar').classList.toggle('active', !!count())
    const special = dishes.find((d) => d.photo === 0 && d.name === menu[0].name)
    $('.poster').hidden = !special
    if (special) {
      $('#special').innerHTML = controls(special)
      $('.food b').textContent = money(special.price)
      $('.copy p').textContent = 'Slow-cooked by Chef ' + special.chef
    }
    for (const d of dishes) $('#dish' + d.id + ' .qty').innerHTML = controls(d)
  }
  async function loadMenu() {
    const rows = await api('/store/menu?area=' + encodeURIComponent(area.value))
    if (!user) {
      const allowed = new Map(rows.map((d) => [d.id, d.stock]))
      const skipped = []
      for (const id of Object.keys(bag)) {
        const stock = allowed.get(id) || 0
        if (stock < bag[id]) {
          skipped.push(id)
          if (stock) bag[id] = stock
          else delete bag[id]
        }
      }
      if (skipped.length) {
        remember()
        feedback('Some dishes are unavailable in this area. Review your bag.')
      }
    }
    dishes = rows
    category = 'All'
    const categories = ['All', ...new Set(rows.map((d) => d.category))]
    $('#categories').innerHTML = categories.map((c) => '<button>' + escape(c) + '</button>').join('')
    $('#grid').innerHTML =
      rows
        .map(
          (d) => `
      <article id="dish${d.id}"><img src="${d.photo}.webp" alt="" loading="lazy">
      <section><h3><button class="details" data-detail="${d.id}">${escape(d.name)}</button></h3>
      <small>Chef ${escape(d.chef)} · ${d.veg ? 'Veg' : 'Non-veg'} · ${d.rating ? '★ ' + d.rating : 'New'}</small>
      <div class="row"><b>${money(d.price)}</b><div class="qty"></div></div></section></article>`,
        )
        .join('') +
      '<div id="empty">No matching dishes. <button data-action="reset">Reset filters</button></div>'
    filter()
    draw()
  }
  async function sync(items, merge = false) {
    if (!user) {
      bag = items || bag
      mergeId = mergeId || crypto.randomUUID()
      remember()
    } else {
      const data = { area: area.value, deliveryType, promo, items }
      if (merge) {
        mergeId ||= crypto.randomUUID()
        remember()
        data.mergeId = mergeId
      } else data.revision = bill.revision
      bill = await api('/store/bag', data)
      bag = bill.items
      if (merge) {
        mergeId = null
        try {
          localStorage.removeItem(guestKey)
        } catch {}
      }
      if (bill.skipped.length) feedback('Unavailable quantities adjusted. Check your bag.')
    }
    draw()
  }
  async function session() {
    user = (await api('/users/profile')).user
    $('#account').textContent = 'Account'
    await sync(count() ? bag : undefined, !!count())
  }
  const row = (label, value) => `<div class="row">${label}<b>${value}</b></div>`
  const field = (name, label, value = '', type = 'text', attrs = 'required') =>
    `<label>${label}<input name="${name}" type="${type}" value="${escape(value)}" ${attrs}></label>`
  const select = (name, label, options, value) =>
    `<label>${label}<select name="${name}">${options.map((o) => `<option ${o === value ? 'selected' : ''}>${escape(o)}</option>`).join('')}</select></label>`
  const form = (name, content, label) =>
    `<form data-form="${name}">${content}<button class="action">${label}</button></form>`
  const button = (action, label, id = '') =>
    `<button data-action="${action}" data-id="${id}">${label}</button>`
  const profile = () =>
    field('name', 'Full name', user?.name) +
    field('phone', 'Phone', user?.phone, 'tel') +
    field('street', 'Street and house number', user?.address?.street) +
    field(
      'zipCode',
      'PIN code',
      user?.address?.zipCode,
      'text',
      'required pattern="[0-9]{6}" inputmode="numeric"',
    )
  const password = () =>
    field(
      'password',
      'Password · 8+ characters, uppercase, lowercase, digit and symbol',
      '',
      'password',
      'required minlength="8" autocomplete="new-password"',
    )
  const email = () => field('email', 'Email', '', 'email', 'required autocomplete="email"')
  let previewAccounts
  let closeDesk
  let receipts = []
  function disposeDesk() {
    closeDesk?.()
    closeDesk = null
  }
  function account() {
    if (!user) {
      const admin = returnTo === 'admin'
      const choices = previewAccounts
        ? '<section><h3>Try a role</h3><p>Temporary local accounts · data resets on exit</p><div class="row">' +
          ['customer', 'admin', 'chef']
            .map((role) =>
              button('preview', role === 'admin' ? 'Admin' : role === 'chef' ? 'Chef' : 'Customer', role),
            )
            .join('') +
          '</div></section>'
        : ''
      const links = admin
        ? '<a href="#account">Customer sign in</a>'
        : '<a href="#register">Create an account</a> · <a href="#admin">Admin sign in</a>'
      return (
        choices +
        form(
          'login',
          email() + field('password', 'Password', '', 'password', 'required autocomplete="current-password"'),
          admin ? 'Sign in as admin' : 'Sign in',
        ) +
        links +
        ' · <a href="#forgot">Forgot password?</a>'
      )
    }
    const links = {
      chef: '<a href="#kitchen">Manage kitchen</a>',
      admin: '<a href="#admin">Open admin dashboard</a>',
      customer: '<a href="#apply">Apply as a chef</a>',
    }
    return `<p>${escape(user.email)} · ${escape(user.role)}</p>
      ${links[user.role]}${form('profile', profile(), 'Save profile')}${button('logout', 'Sign out')}`
  }
  function basket(checkout) {
    if (!count()) return '<p>Your bag is empty.</p><a href="#menu">Explore dishes</a>'
    const lines = current()
      .map((d) =>
        row(bag[d.id] + ' × ' + escape(d.name) + (checkout ? '' : controls(d)), money(bag[d.id] * d.price)),
      )
      .join('')
    if (!user)
      return (
        lines +
        row('Subtotal', money(subtotal())) +
        '<a class="action" href="#account">Sign in to checkout</a>'
      )
    const receipt =
      lines +
      row(deliveryType === 'delivery' ? 'Delivery · ₹30 per chef' : 'Kitchen pickup', money(bill.fee)) +
      row('Discount', money(bill.discount)) +
      row('Total', money(bill.total))
    if (checkout)
      return (
        receipt +
        form(
          'checkout',
          `<p>${escape(area.value)} · ${deliveryType} · Payment simulated · No charge</p>` +
            (deliveryType === 'delivery' ? field('street', 'Delivery address', user.address.street) : '') +
            field('notes', 'Kitchen notes', '', 'text', 'maxlength="500"'),
          'Place order · ' + money(bill.total),
        ) +
        '<a href="#bag">Edit bag</a>'
      )
    return (
      receipt +
      form(
        'quote',
        select('deliveryType', 'Fulfilment', ['delivery', 'pickup'], deliveryType) +
          field('promo', 'Promo code', promo, 'text', 'placeholder="WELCOME10" maxlength="20"'),
        'Update total',
      ) +
      '<p>Each kitchen receives a separate order.</p><a class="action" href="#checkout">Checkout →</a>'
    )
  }
  function orderCards(list, chef = false) {
    return (
      list
        .map((o, i) => {
          const steps = ['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered']
          if (o.deliveryType === 'pickup') steps.splice(4, 1)
          const index = steps.indexOf(o.status)
          const active = index >= 0 && index < steps.length - 1
          const eta = o.estimatedDeliveryTime
            ? new Date(o.estimatedDeliveryTime).toLocaleTimeString()
            : 'Awaiting kitchen estimate'
          const lines = o.items
            .map((item) =>
              row(
                item.quantity + ' × ' + escape(item.mealId?.name || 'Unavailable'),
                money(Math.round(item.price * 100) * item.quantity),
              ),
            )
            .join('')
          const action =
            chef && active
              ? form(
                  'status',
                  field('id', '', o._id, 'hidden') +
                    select('status', 'Next step', [steps[index + 1], o.status, 'cancelled']) +
                    field('minutes', 'Minutes to completion', '', 'number', 'min="1" max="480"'),
                  'Update order',
                )
              : !chef
                ? button('reorder', 'Reorder', i)
                : ''
          return `<section><b>#${o._id.slice(-6)} · ${escape(o.items[0].chefId?.businessName || o.deliveryType)}</b>
        <p>${escape(o.status.replaceAll('_', ' '))} ${active ? ' · ' + eta : ''}</p>
        ${o.history?.length ? '<details><summary>Order timeline</summary><ol>' + o.history.map((h) => '<li>' + escape(h.status.replaceAll('_', ' ')) + ' · ' + escape(h.role) + ' · ' + new Date(h.at).toLocaleTimeString() + '</li>').join('') + '</ol></details>' : ''}
        ${index >= 0 ? '<progress aria-label="Order progress" max="' + (steps.length - 1) + '" value="' + index + '"></progress>' : ''}
        ${chef ? '<p>' + escape(o.deliveryType === 'pickup' ? 'Pickup' : o.deliveryAddress.street + ', ' + o.deliveryAddress.city) + ' · ' + escape(o.customerNotes) + '</p>' : ''}
        ${lines}${row('Delivery', money(Math.round(o.deliveryFee * 100)))}${row('Discount', money(Math.round(o.discount * 100)))}
        ${row('Total', money(Math.round(o.finalAmount * 100)))}${action}
        ${!chef && index >= 0 && index < 2 ? button('cancel', 'Cancel', o._id) : ''}</section>`
        })
        .join('') || '<p>No orders yet.</p>'
    )
  }
  function dishForm(d = {}) {
    return form(
      'meal',
      field('mealId', '', d._id, 'hidden') +
        field('name', 'Dish', d.name) +
        field('description', 'Description', d.description) +
        field('price', 'Price in ₹', d.price, 'number', 'required min="0.01" step="0.01"') +
        select('category', 'Category', [...new Set(menu.map((m) => m.category))], d.category) +
        select(
          'photo',
          'Use photo from',
          menu.map((m) => m.name),
          menu[d.photo]?.name,
        ) +
        field(
          'quantity',
          'Available portions',
          d.availability?.remainingQuantity ?? 10,
          'number',
          'required min="0"',
        ) +
        select('veg', 'Vegetarian', ['true', 'false'], String(!!d.dietaryTags?.includes('vegetarian'))) +
        select('active', 'Listed', ['true', 'false'], String(d.isActive !== false)),
      'Save dish',
    )
  }
  async function view(page) {
    switch (page) {
      case 'account':
        return account()
      case 'register':
        return form('register', email() + password() + profile(), 'Create account')
      case 'forgot':
        return form('forgot', email(), 'Send reset link')
      case 'reset':
        return form('reset', password(), 'Change password')
      case 'apply':
        return form(
          'apply',
          field('businessName', 'Kitchen name') +
            field('description', 'About your kitchen · 10+ characters') +
            field('kitchenLicense', 'Food business licence reference') +
            '<p>Serving ' +
            escape(area.value) +
            '</p>',
          'Submit application',
        )
      case 'bag':
      case 'checkout':
        if (user) await sync()
        if (page === 'checkout' && bill.skipped?.length) return basket(false)
        return basket(page === 'checkout')
      case 'orders':
        orderList = await api('/store/orders')
        return orderCards(orderList)
      case 'kitchen':
        kitchen = await api('/store/kitchen')
        return (
          form(
            'kitchen',
            field('businessName', 'Kitchen', kitchen.businessName) +
              field('description', 'About', kitchen.description) +
              select('active', 'Open', ['true', 'false'], String(kitchen.active)),
            'Save kitchen',
          ) +
          '<details><summary>New dish</summary>' +
          dishForm() +
          '</details>' +
          kitchen.meals
            .map((d) => '<details><summary>' + escape(d.name) + '</summary>' + dishForm(d) + '</details>')
            .join('') +
          '<h3>Incoming orders</h3>' +
          orderCards(kitchen.orders, true)
        )
      case 'admin': {
        if (user.role !== 'admin')
          return '<p>Administrator access required.</p><a href="#account">Switch accounts</a>'
        const applications =
          (await api('/store/applications'))
            .map(
              (c) => `<section><h3>${escape(c.businessName)}</h3>
          <p>${escape(c.userId.name)} · ${escape(c.userId.email)}</p><p>${escape(c.description)}</p>
          <p>Licence reference: ${escape(c.kitchenLicense)}</p>${button('approved', 'Approve', c._id)} ${button('rejected', 'Reject', c._id)}</section>`,
            )
            .join('') || 'No applications waiting.'
        const { users, pagination } = await api('/users?page=' + adminPage)
        const previous = adminPage > 1 ? button('adminPage', 'Previous', adminPage - 1) : ''
        const next = adminPage < pagination.pages ? button('adminPage', 'Next', adminPage + 1) : ''
        return (
          '<div id="desk"></div><h3>Chef applications</h3>' +
          applications +
          '<h3>Accounts</h3>' +
          users
            .map((account) => {
              const action = account.isActive ? 'suspend' : 'restore'
              return `<section><b>${escape(account.name)} · ${escape(account.role)}</b>
            <p>${escape(account.email)}</p>
            ${account.role === 'admin' ? 'Administrator' : button(action, account.isActive ? 'Suspend' : 'Restore', account._id)}</section>`
            })
            .join('') +
          previous +
          next
        )
      }
    }
  }
  let adminPage = 1
  const titles = {
    account: 'Account',
    register: 'Join us',
    forgot: 'Recover account',
    reset: 'Reset password',
    apply: 'Chef application',
    kitchen: 'My kitchen',
    admin: 'Admin dashboard',
    bag: 'Your bag',
    checkout: 'Checkout',
    orders: 'Your orders',
  }
  let linkToken = '',
    returnTo = ''
  async function route() {
    const version = ++requestNumber
    let destination = page()
    if (/^(reset)\/[a-f0-9]{64}$/.test(destination)) {
      ;[destination, linkToken] = destination.split('/')
      history.replaceState(null, '', '#' + destination)
    }
    if (!Object.hasOwn(titles, destination)) return dialog.close()
    if (destination === 'account' && page() === 'account' && returnTo === 'admin') returnTo = ''
    if (!user && ['orders', 'checkout', 'apply', 'kitchen', 'admin'].includes(destination)) {
      returnTo = destination
      destination = 'account'
    }
    disposeDesk()
    $('#title').textContent = !user && returnTo === 'admin' ? 'Admin sign in' : titles[destination]
    $('#error').textContent = ''
    body.textContent = 'Loading…'
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    try {
      const content = await view(destination)
      if (version !== requestNumber) return
      body.innerHTML = content
      if (destination === 'admin' && user?.role === 'admin') {
        closeDesk = window.mountOrderDesk($('#desk'), api)
      }
      if (destination === 'orders' && receipts.length && orderList.some((o) => receipts.includes(o._id))) {
        feedback(
          'Order placed · ' +
            receipts.length +
            ' kitchen receipt' +
            (receipts.length === 1 ? '' : 's') +
            '. Payment simulated.',
        )
        receipts = []
      }
    } catch (err) {
      if (version !== requestNumber) return
      body.innerHTML = button('retry', 'Try again')
      feedback(err.message)
    }
  }
  function go(where) {
    if (page() === where) return route()
    location.hash = where
  }
  function address(data) {
    data.address = { street: data.street, zipCode: data.zipCode, city: 'Bengaluru', state: 'Karnataka' }
    delete data.street
    delete data.zipCode
  }
  async function submit(kind, data) {
    switch (kind) {
      case 'register':
      case 'login': {
        if (kind === 'register') {
          address(data)
          data.location = {
            coordinates: [
              [77.6408, 12.9784],
              [77.6271, 12.9352],
              [77.7499, 12.9698],
            ][area.selectedIndex],
          }
        }
        const result = await api('/auth/' + kind, data)
        if (returnTo === 'admin' && result.user.role !== 'admin')
          throw Error('This account does not have administrator access.')
        token = result.token
        try {
          sessionStorage.setItem(authKey, token)
        } catch {
          notice('Sign in again after refreshing.')
        }
        await session()
        go(returnTo || (count() ? 'bag' : 'account'))
        returnTo = ''
        if (kind === 'register') notice('Account created. You can order now.')
        break
      }
      case 'forgot':
        await api('/auth/forgot-password', data)
        body.textContent =
          'If registered, check your email for a reset link. If it does not arrive, contact the site owner.'
        break
      case 'reset':
        await api('/auth/reset-password/' + linkToken, data)
        linkToken = ''
        logout()
        go('account')
        break
      case 'profile':
        address(data)
        await api('/users/profile', data, 'PUT')
        user = (await api('/users/profile')).user
        feedback('Profile updated.')
        break
      case 'quote':
        await syncQuote(data)
        break
      case 'checkout':
        const placed = await api('/store/checkout', {
          ...data,
          street: data.street || 'Pickup',
          revision: bill.revision,
          total: bill.total,
        })
        receipts = placed.receipts
        bag = {}
        bill = { revision: placed.revision, items: bag, skipped: [] }
        promo = ''
        draw()
        location.replace('#orders')
        await loadMenu()
        break
      case 'apply':
        await api('/store/apply', { ...data, area: area.value })
        body.textContent = 'Application submitted for review.'
        break
      case 'meal':
        data.photo = menu.find((m) => m.name === data.photo).id
        await api('/store/meal', data)
        await loadMenu()
        await route()
        break
      case 'kitchen':
        await api('/store/kitchen', data, 'PUT')
        await loadMenu()
        await route()
        break
      case 'status':
        await api(
          '/store/orders/' + data.id,
          { status: data.status, minutes: data.minutes || undefined },
          'PUT',
        )
        await route()
        break
    }
  }
  async function syncQuote(data) {
    const previous = { deliveryType, promo }
    deliveryType = data.deliveryType
    promo = data.promo
    try {
      await sync()
    } catch (err) {
      deliveryType = previous.deliveryType
      promo = previous.promo
      throw err
    }
    body.innerHTML = basket(false)
  }
  // Requote changed fulfilment or promo before the customer reviews the total.
  body.oninput = (event) => {
    if (!event.target.closest('[data-form=quote]')) return
    const link = body.querySelector('a[href="#checkout"]')
    if (link) link.hidden = true
  }
  body.onsubmit = (e) => {
    e.preventDefault()
    const formNode = e.target
    const submitButton = formNode.querySelector('button')
    run(async () => {
      submitButton.disabled = true
      try {
        await submit(formNode.dataset.form, Object.fromEntries(new FormData(formNode)))
      } finally {
        submitButton.disabled = false
      }
    })
  }
  async function act(action, id) {
    switch (action) {
      case 'retry':
        return route()
      case 'reset':
        category = 'All'
        $('#veg').checked = false
        $('#price').value = $('#search').value = ''
        $('#stars').value = '0'
        filter()
        return $('#search').focus()
      case 'logout':
        logout()
        return dialog.close()
      case 'preview': {
        const credentials = previewAccounts[id]
        if (!credentials) throw Error('Preview unavailable.')
        returnTo = { customer: count() ? 'bag' : 'account', admin: 'admin', chef: 'kitchen' }[id]
        return submit('login', credentials)
      }
      case 'adminPage':
        adminPage = Number(id)
        return route()
      case 'suspend':
      case 'restore':
        if (action === 'suspend' && !confirm('Suspend this account and hide its dishes?')) return
        await api('/users/' + id + '/status', { isActive: action === 'restore' }, 'PUT')
        await loadMenu()
        return route()
      case 'approved':
      case 'rejected':
        await api('/store/applications/' + id, { status: action }, 'PUT')
        return route()
      case 'cancel':
        await api('/store/orders/' + id, { status: 'cancelled' }, 'PUT')
        await loadMenu()
        return route()
      case 'reorder': {
        const items = { ...bag }
        const missing = []
        for (const line of orderList[id].items) {
          const key = line.mealId?._id
          if (!dish(key)) missing.push(line.mealId?.name || 'Deleted item')
          else items[key] = (items[key] || 0) + line.quantity
        }
        await sync(items)
        history.replaceState(null, '', '#bag')
        await route()
        if (missing.length) feedback('Skipped unavailable dishes: ' + missing.join(', '))
        break
      }
    }
  }
  document.addEventListener('click', (e) => {
    const target = e.target.closest('button')
    if (!target || (target.type === 'submit' && target.form)) return
    const { plus, minus, action, id, detail } = target.dataset
    if (action) return run(() => act(action, id))
    if (detail) {
      const d = dish(detail)
      $('#title').textContent = d.name
      $('#error').textContent = ''
      body.innerHTML = `<p>${escape(d.description)}</p><p>Chef ${escape(d.chef)} · ${d.stock} left</p>${row(money(d.price), controls(detail))}`
      dialog.showModal()
      return
    }
    if (!plus && !minus) return
    const key = plus || minus
    const container = target.closest('.qty,#special,dialog')
    run(async () => {
      const items = { ...bag }
      const n = Math.max(0, (items[key] || 0) + (plus ? 1 : -1))
      if (n > Math.min(dish(key).stock, 100)) throw Error('No more portions available.')
      if (n) items[key] = n
      else delete items[key]
      await sync(items)
      if (dialog.open) {
        if (page() === 'bag') body.innerHTML = basket(false)
        else dialog.close()
      }
      const next = container.querySelector('[data-plus="' + key + '"]')
      const previous = container.querySelector('[data-minus="' + key + '"]')
      ;((minus && previous) || next || $('#close')).focus({ preventScroll: true })
      if (next && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        next.parentElement.animate([{ scale: 1.08 }, { scale: 1 }], { duration: 180 })
    })
  })
  $('#categories').onclick = (e) => {
    if (e.target.matches('button')) {
      category = e.target.textContent
      filter()
    }
  }
  for (const input of ['#veg', '#price', '#stars', '#search']) $(input).oninput = filter
  let loadedArea = area.value
  area.onchange = () =>
    run(async () => {
      try {
        await loadMenu()
        loadedArea = area.value
        if (user) await sync()
      } catch (error) {
        area.value = loadedArea
        throw error
      }
    })
  $('#close').onclick = () => dialog.close()
  dialog.onclose = () => {
    requestNumber++
    disposeDesk()
    returnTo = ''
    if (Object.hasOwn(titles, page())) history.replaceState(null, '', location.pathname + location.search)
  }
  window.onhashchange = route
  setInterval(() => {
    if (
      dialog.open &&
      page() === 'orders' &&
      user &&
      !busy &&
      !document.hidden &&
      orderList.some((o) => !['cancelled', 'delivered'].includes(o.status))
    ) {
      run(async () => {
        const list = await api('/store/orders')
        if (!dialog.open || page() !== 'orders') return
        orderList = list
        const expanded = Array.from(body.querySelectorAll('details'), (d) => d.open)
        const focus = document.activeElement?.dataset
        const markup = orderCards(list)
        if (body.innerHTML !== markup) {
          body.innerHTML = markup
          body.querySelectorAll('details').forEach((d, i) => {
            d.open = !!expanded[i]
          })
          if (focus?.action)
            body
              .querySelector(`[data-action="${focus.action}"][data-id="${focus.id}"]`)
              ?.focus({ preventScroll: true })
        }
      })
    }
  }, 15000)
  $('#account').hidden = false
  $('#account').textContent = 'Sign in'
  $('.refine').hidden = false
  $('.poster').hidden = true
  $('#grid').textContent = 'Loading kitchens…'
  guest()
  try {
    token = sessionStorage.getItem(authKey) || ''
  } catch {}
  run(async () => {
    try {
      if (['localhost', '127.0.0.1'].includes(location.hostname) && window.storeConfig.api === '/api/v1') {
        previewAccounts = await api('/preview').catch(() => null)
      }
      await loadMenu()
      if (token) await session()
      await route()
    } catch (error) {
      if (!dishes.length)
        $('#grid').innerHTML =
          'Menu unavailable. <a href="./">Retry</a> · <a href="?demo">Open offline preview</a>'
      throw error
    }
  })
}
