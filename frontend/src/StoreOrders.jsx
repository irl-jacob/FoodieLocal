import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'

const labels = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  ready: 'Ready',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}
const next = {
  pending: 'confirmed',
  confirmed: 'preparing',
  preparing: 'ready',
  ready: 'out_for_delivery',
  out_for_delivery: 'delivered',
}
const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

function OrderQueue({ api }) {
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [search, setSearch] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    let disposed = false
    let timer
    async function load() {
      try {
        const result = await api('/store/admin/orders?page=' + page)
        if (!disposed) {
          setData(result)
          setError('')
        }
      } catch (err) {
        if (!disposed) setError(err.message)
      } finally {
        if (!disposed) timer = setTimeout(load, 15000)
      }
    }
    if (!pending) load()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [api, page, pending, refresh])

  async function change(order, status) {
    if (pending) return
    if (status === 'cancelled' && !confirm('Cancel this order and return the portions to stock?')) return
    setPending(order._id)
    setError('')
    try {
      await api('/store/orders/' + order._id, { status }, 'PUT')
      setAnnouncement('Order ' + order._id.slice(-6) + ' · ' + labels[status])
    } catch (err) {
      setError(err.message)
    } finally {
      setPending('')
    }
  }
  const orders = data?.orders || []
  const active = orders.filter((o) => next[o.status])
  const visible = (openOnly ? active : orders).filter((o) =>
    [o._id, ...o.items.flatMap((i) => [i.mealId?.name, i.chefId?.businessName])].some((value) =>
      value?.toLowerCase().includes(search.trim().toLowerCase().replace(/^#/, '')),
    ),
  )
  const finished = orders.filter((o) => o.status === 'delivered')
  const gross = finished.reduce((sum, o) => sum + Math.round(o.finalAmount * 100), 0)
  return (
    <div className="queue">
      <h3>Order desk</h3>
      <p>Demo fulfilment · No money collected</p>
      <div className="metrics">
        <span>
          <b>{active.length}</b>Active
        </span>
        <span>
          <b>{finished.length}</b>Delivered
        </span>
        <span>
          <b>{rupees.format(gross / 100)}</b>Delivered value
        </span>
      </div>
      <div className="row">
        <small>
          Page {page} · {data?.total ?? '…'} orders overall
        </small>
        <button type="button" disabled={!!pending} onClick={() => setRefresh((r) => r + 1)}>
          Refresh
        </button>
      </div>
      <label>
        Search this page
        <input
          type="search"
          placeholder="Order number, chef or dish"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <label>
        <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Active
        only
      </label>
      <div role="status">{announcement}</div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Loading orders…</p>}
      {data && !visible.length && (
        <p>{orders.length ? 'No matches on this page.' : 'Waiting for the first order.'}</p>
      )}
      {visible.map((o) => {
        const step = o.deliveryType === 'pickup' && o.status === 'ready' ? 'delivered' : next[o.status]
        return (
          <section key={o._id}>
            <div className="row">
              <b>#{o._id.slice(-6)}</b>
              <b>{rupees.format(o.finalAmount)}</b>
            </div>
            <h4>
              {o.items[0].chefId?.businessName} · {o.deliveryType}
            </h4>
            {o.items.map((item) => (
              <p key={item._id}>
                {item.quantity} × {item.mealId?.name || 'Unavailable dish'}
              </p>
            ))}
            <strong>{labels[o.status]}</strong>
            <details>
              <summary>Order timeline</summary>
              <ol>
                {o.history.map((h) => (
                  <li key={h.at + h.status}>
                    {labels[h.status]} · {h.role} · {new Date(h.at).toLocaleTimeString()}
                  </li>
                ))}
              </ol>
            </details>
            {step && (
              <div className="row">
                <button type="button" className="action" disabled={!!pending} onClick={() => change(o, step)}>
                  {pending === o._id ? 'Updating…' : 'Mark ' + labels[step].toLowerCase()}
                </button>
                <button type="button" disabled={!!pending} onClick={() => change(o, 'cancelled')}>
                  Cancel
                </button>
              </div>
            )}
          </section>
        )
      })}
      {data?.pages > 1 && (
        <div className="row">
          <button disabled={page === 1 || !!pending} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button disabled={page >= data.pages || !!pending} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  )
}

window.mountOrderDesk = (node, api) => {
  const root = createRoot(node)
  root.render(<OrderQueue api={api} />)
  return () => root.unmount()
}
