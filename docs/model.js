const menu = [
  ['Chicken Dum Biryani',249,'Ayesha'],
  ['Paneer Pulao',199,'Meera'],
  ['Rajma Chawal',159,'Ravi'],
  ['Pav Bhaji',129,'Ravi'],
  ['Crispy Samosas',69,'Meera'],
  ['Vada Pav',79,'Ravi'],
  ['Butter Chicken',259,'Ayesha'],
  ['Dal Makhani',179,'Meera'],
  ['Palak Paneer',209,'Ravi'],
  ['Gulab Jamun',89,'Ayesha'],
  ['Jalebi',79,'Ravi'],
  ['Mango Kulfi',99,'Meera']
].map(([name,price,chef],id)=>({id,name,price:price*100,chef,veg:id!==0 && id!==6,category:['Rice bowls','Street bites','Curries','Desserts'][Math.floor(id/3)]}))

function total(bag) {
  const subtotal = menu.reduce((sum,item)=>sum+item.price*(bag[item.id]||0),0)
  return subtotal ? subtotal+3000 : 0
}

function stage(time,now=Date.now()) {
  return Math.min(3,Math.max(0,Math.floor((now-time)/30000)))
}

if (typeof module !== 'undefined') module.exports = menu
globalThis.FoodieLocal = {total,stage}
