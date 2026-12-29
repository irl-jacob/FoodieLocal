if (window.storeConfig.demo) {
  const guide=document.querySelector('#guide')
  guide.hidden=false
  guide.textContent='Offline preview · Orders and delivery times are simulated on this device. Start the connected site for accounts and the admin dashboard.'
'use strict'

const $ = selector => document.querySelector(selector)
const dialog = $('dialog')
const area = $('#area')
const key = 'foodielocal:demo:v1'
const money = value => '₹'+value/100
const statuses = ['Confirmed','Preparing','Out for delivery','Delivered']
let bag = {}, orders = [], category = 'All'
function warn() {
  $('#notice').textContent = 'Storage unavailable. Refreshing will reset this demo.'
}
function valid(items) {
  return items && typeof items==='object' && Object.entries(items).every(([id,n])=>
    /^\d+$/.test(id) && Number.isSafeInteger(n) && n>0 && n<1000000)
}
try {
  const state = JSON.parse(localStorage.getItem(key))
  if(state && valid(state.bag) && Array.isArray(state.orders) &&
    state.orders.every(o=>valid(o.items) && Number.isSafeInteger(o.time) && [...area.options].some(opt=>opt.value===o.area))) {
    bag = state.bag
    orders = state.orders
  }
} catch { warn() }

function controls(id) {
  const name = menu[id].name
  if(!bag[id]) return `<button class="add" data-plus="${id}" aria-label="Add ${name}">${id===0?'Add to bag':'Add'} ＋</button>`
  return `<div class="step"><button data-minus="${id}" aria-label="Remove one ${name}">−</button>${bag[id]}<button data-plus="${id}" aria-label="Add one ${name}">+</button></div>`
}
const categories = ['All',...new Set(menu.map(item=>item.category))]
$('#categories').innerHTML = categories.map(c=>`<button>${c}</button>`).join('')
function filter() {
  const query = $('#search').value.trim().toLowerCase()
  for(const button of $('#categories').children) button.setAttribute('aria-pressed',button.textContent===category)
  for(const item of menu) {
    $('#dish'+item.id).hidden = (category!=='All' && item.category!==category) ||
      ($('#veg').checked && !item.veg) || ![item.name,item.chef].some(s=>s.toLowerCase().includes(query))
  }
  $('#empty').hidden = !!$('#grid article:not([hidden])')
}
$('#grid').innerHTML = menu.map(({id,name,chef,veg,price})=>`
  <article id="dish${id}"><img src="${id}.webp" alt="" loading="lazy">
  <section><h3>${name}</h3><small>Chef ${chef} · ${veg?'Veg':'Non-veg'}</small>
  <div class="row"><b>${money(price)}</b><div class="qty"></div></div></section></article>`).join('')+
  '<div id="empty">No matching dishes. <button id="reset">Reset filters</button></div>'
$('#search').oninput = $('#veg').onchange = filter
$('#categories').onclick = e=>{
  if(e.target.matches('button')) {
    category = e.target.textContent
    filter()
  }
}
$('#reset').onclick = ()=>{
  category='All'
  $('#search').value=''
  $('#veg').checked=false
  filter()
  $('#search').focus()
}

function receipt(items,editable=false) {
  return menu.filter(d=>items[d.id]).map(d=>`<div class="row">${items[d.id]} × ${d.name}
    ${editable?controls(d.id):''} <b>${money(d.price*items[d.id])}</b></div>`).join('')+
    '<div class="row">Delivery <b>₹30</b></div><div class="row">Total <b>'+money(total(items))+'</b></div>'
}
function track() {
  document.querySelectorAll('[data-time]').forEach(node=>{
    const time=Number(node.dataset.time)
    const index=stage(time)
    const eta=new Date(time+90000).toLocaleTimeString()
    node.querySelector('progress').value=index
    node.querySelector('p').textContent=statuses[index]+(index<3?' · ETA '+eta:'')
  })
}
function route() {
  const page=location.hash.slice(1)
  const titles={bag:'Your bag',checkout:'Checkout',orders:'Your orders'}
  if(!Object.hasOwn(titles,page)) return dialog.close()
  $('#title').textContent=titles[page]
  const body=$('#body')
  if(page==='orders') {
    body.innerHTML=orders.map(({items,area,time},i)=>`
      <section data-time="${time}"><b>Demo #${time} · ${area}</b>
      <p role="status"></p><progress aria-label="Delivery progress" max="3"></progress>
      ${receipt(items)}<button data-reorder="${i}">Reorder</button></section>`).join('') || 'No orders yet.'
    track()
  } else if(!total(bag)) {
    body.innerHTML='Your bag is empty. <button disabled>Checkout</button>'
  } else if(page==='bag') {
    body.innerHTML=receipt(bag,true)+'<a class="action" href="#checkout">Checkout →</a>'
  } else {
    body.innerHTML=receipt(bag)+`<label>Sample address<select id="address">${area.innerHTML}</select></label>
    <label>Demo payment<select><option>Cash on delivery</option><option>UPI simulation</option></select></label>
    <p>Demo order · No charge</p><button class="action" id="place">Place demo order</button>`
    $('#address').value=area.value
  }
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
}
function render() {
  const count=Object.values(bag).reduce((a,b)=>a+b,0)
  $('#count').textContent=count
  $('#bar').textContent=`View bag (${count}) · ${money(total(bag))} incl. delivery`
  $('#bar').classList.toggle('active',count>0)
  $('#special').innerHTML=controls(0)
  menu.forEach(d=>$('#dish'+d.id+' .qty').innerHTML=controls(d.id))
  route()
}
function save() {
  try { localStorage.setItem(key,JSON.stringify({bag,orders})) } catch { warn() }
  render()
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button) return
  const {plus,minus,reorder}=button.dataset
  if(plus!==undefined || minus!==undefined) {
    const container=button.closest('.qty,#special,dialog')
    const id=plus??minus
    bag[id]=(bag[id]||0)+(plus!==undefined?1:-1)
    if(!bag[id]) delete bag[id]
    save()
    const next=container.querySelector(`[data-plus="${id}"]`)
    const target=container.querySelector(`[data-minus="${id}"]`)
    ;(minus!==undefined && target || next || $('#close')).focus({preventScroll:true})
    if(next && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      next.parentElement.animate([{scale:1.08},{scale:1}],{duration:180})
  } else if(button.id==='place' && total(bag)) {
    button.disabled=true
    orders.unshift({time:Date.now(),area:$('#address').value,items:bag})
    bag={}
    location.replace('#orders')
    save()
  } else if(reorder!==undefined) {
    const skipped=[]
    for(const [id,n] of Object.entries(orders[reorder].items)) {
      if(menu[id]) bag[id]=(bag[id]||0)+n
      else skipped.push(id)
    }
    location.hash='bag'
    save()
    if(skipped.length) $('#body').prepend('Skipped unavailable dishes: '+skipped.join(', '))
  }
})
$('#close').onclick=()=>dialog.close()
dialog.onclose=()=>{
  if(['#orders','#checkout','#bag'].includes(location.hash)) history.replaceState(null,'',location.pathname)
}
window.onhashchange=route
setInterval(track,1000)
filter()
render()

}
