/* Verify the peer pages' shared calculation and the counterexamples used by the portal. */
const assert = require("node:assert/strict");
global.window = {};
require("../nocc/原型/CarbonEnergyManagement/prototype/assets/forecast-state.js");
const f = window.PeakForecast;
const state = f.initial();
const normal = state.runs[0];
assert.deepEqual(normal.forecast,[4550,4790,5200,4700]);
assert.deepEqual(normal.move.after,[4550,4790,4950,4950]);
assert.equal(normal.move.start,3);
function batch(changes) {
  state.config = {...f.defaults,...changes};
  f.next(state);
  return state.runs[0];
}
assert.equal(batch({allowed:false}).status,"仅预警");
assert.equal(batch({planned:false}).status,"未越限");
assert.equal(batch({limit:4800,planned:false}).status,"仅预警");
assert.equal(batch({duration:2}).move,null);
assert.equal(batch({end:3}).move,null);
assert.equal(batch({limit:6000}).status,"未越限");
assert.equal(normal.config.limit,5000);
assert.equal(f.executionEffect({...normal,executed:true,executionTime:"17:45"},2),-250);
assert.equal(f.executionEffect({...normal,executed:true,executionTime:"17:45"},3),250);
assert.equal(f.executionEffect({...normal,executed:true,executionTime:"17:50"},3),250*(10/15));

assert.ok(f.score("v2.4").mae < f.score("v2.3").mae);
assert.equal(f.score("v2.4").missed,0);
console.log("预测分时数据、限值、计划、移峰窗口、批次快照与版本回测通过");

