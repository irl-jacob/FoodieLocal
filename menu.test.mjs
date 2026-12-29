import assert from 'node:assert/strict'
import './docs/model.js'
const {total,stage}=globalThis.FoodieLocal
assert.equal(total({}),0)
assert.equal(total({0:2,5:1}),60700)
assert.deepEqual([0,29999,30000,60000,90000,120000].map(ms=>stage(100,100+ms)),[0,0,1,2,3,3])
