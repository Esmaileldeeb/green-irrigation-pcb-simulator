// Compares the browser solver with the stored ngspice power-up run.
// Run with: node --test tests/ngspice.test.js   (Node 18 or newer, no packages)
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = f => fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8");
const sim = vm.runInNewContext(
  read("board-data.js") + read("solver.js") + "\n;({ SP, SPNAME, PU_STATE, S0, PADS, TRK, JUMPERS, CIR, transient, puEvents, dcSolve })", {});

const NETS = ["+5V", "+3V3", "VSW", "PH_OUT", "PH_ADC", "TURB_ADC", "TDS_VCC", "TDS_ADC", "VBAT_ADC", "UART_RX", "BUZ_N", "DS_DQ"];
const LIMIT_MV = 10;

test("final voltages of the power-up run match ngspice", () => {
  const run = sim.transient({ ...sim.PU_STATE }, 15e-3, 5e-6, sim.puEvents(), NETS);
  for (const net of NETS) {
    const ref = sim.SP[sim.SPNAME[net] || net].at(-1), got = run[net].at(-1), mv = Math.abs(ref - got) * 1000;
    console.log(`${net.padEnd(9)} ngspice ${ref.toFixed(4)} V   browser ${got.toFixed(4)} V   difference ${mv.toFixed(2)} mV`);
    assert.ok(mv < LIMIT_MV, `${net} differs by ${mv.toFixed(2)} mV`);
  }
});

test("the default board solves to finite voltages", () => {
  const { x } = sim.dcSolve(sim.S0);
  assert.ok(x.length > 0 && Array.from(x).every(Number.isFinite));
});
