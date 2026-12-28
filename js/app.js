// Board drawing, controls, meter, scope and checks. Uses js/board-data.js and js/solver.js.
{
/* ================= SVG board ================= */
const svg = document.getElementById("bsvg"), NS = "http://www.w3.org/2000/svg";
const mk = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); (parent || svg).appendChild(e); return e; };
const gBoard = mk("g", {}), gZone = mk("g", {}), gTrk = mk("g", {}), gFlowB = mk("g", {}), gParts = mk("g", {}), gPads = mk("g", {}), gJmp = mk("g", {}), gFlowF = mk("g", {}), gProbe = mk("g", {});
mk("rect", { x: 0, y: 0, width: 68, height: 140, rx: 4, fill: "#cdb886" }, gBoard);
const zoneEl = mk("path", { d: BOARD.zone, "fill-rule": "evenodd", fill: "#3a2d1c" }, gZone);
const trkEls = {}, padEls = {}, viaEls = {}, flowEls = {};
TRK.filter(t => t.l === "B").forEach(t => { trkEls[t.i] = mk("line", { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, "stroke-width": t.w, "stroke-linecap": "round" }, gTrk); trkEls[t.i].dataset.i = t.i; });
PADS.forEach(p => {
  const at = { fill: "#c87a3a", stroke: "#0006", "stroke-width": .12, class: "pad" };
  let e;
  if (p.sh === "r") e = mk("rect", { ...at, x: p.x - p.sx / 2, y: p.y - p.sy / 2, width: p.sx, height: p.sy, rx: .15 }, gPads);
  else if (p.sh === "o") e = mk("rect", { ...at, x: p.x - p.sx / 2, y: p.y - p.sy / 2, width: p.sx, height: p.sy, rx: Math.min(p.sx, p.sy) / 2 }, gPads);
  else e = mk("circle", { ...at, cx: p.x, cy: p.y, r: p.sx / 2 }, gPads);
  e.dataset.i = p.i; padEls[p.i] = e;
  mk("circle", { cx: p.x, cy: p.y, r: p.dr / 2, fill: "#071417", "pointer-events": "none" }, gPads);
});
VIAS.forEach(v => { viaEls[v.i] = mk("circle", { cx: v.x, cy: v.y, r: v.d / 2, fill: "#c87a3a", class: "pad" }, gPads); viaEls[v.i].dataset.i = v.i; mk("circle", { cx: v.x, cy: v.y, r: .4, fill: "#071417", "pointer-events": "none" }, gPads); });
const jmpEls = {};
JUMPERS.forEach(t => {
  mk("line", { x1: t.x1 + .2, y1: t.y1 + .3, x2: t.x2 + .2, y2: t.y2 + .3, stroke: "#0006", "stroke-width": .8, "stroke-linecap": "round" }, gJmp);
  mk("line", { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, stroke: "#d8322c", "stroke-width": 1.0, "stroke-linecap": "round" }, gJmp);
  jmpEls[t.i] = mk("line", { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, stroke: "#d8322c", "stroke-width": .6, "stroke-linecap": "round", class: "pad" }, gJmp);
  jmpEls[t.i].dataset.i = t.i;
});
const pRed = mk("circle", { r: 1.4, fill: "none", stroke: "#ff3b30", "stroke-width": .6, visibility: "hidden" }, gProbe);
const pBlk = mk("circle", { r: 1.4, fill: "none", stroke: "#111", "stroke-width": .6, visibility: "hidden" }, gProbe);
const selRing = mk("circle", { r: 1.8, fill: "none", stroke: "#fff", "stroke-width": .35, "stroke-dasharray": ".6 .4", visibility: "hidden" }, gProbe);
mk("defs",{}).innerHTML='<filter id="glow" x="-2" y="-2" width="5" height="5"><feGaussianBlur stdDeviation=".6"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
let tftOn = true;
/* ================= real components + off-board modules ================= */
const gComp = mk("g", {}), gTft = mk("g", {}), gWire = mk("g", {}), gMod = mk("g", {});
svg.appendChild(gProbe);   // keep probe rings on top
const BC = ["#111", "#7a4a1d", "#d42b2b", "#f07c12", "#f3d22b", "#2a9d3a", "#2563eb", "#8b3fc7", "#8a8a8a", "#eeeeee"];
function bands(v) { const e = Math.floor(Math.log10(v)) - 1, d1 = Math.floor(v / 10 ** (e + 1)), d2 = Math.round(v / 10 ** e) % 10; return [BC[d1], BC[d2], BC[e], "#c9a227"]; }
const PV = { R1: 1e4, R3: 1e4, R7: 1e4, R2: 2e4, R4: 2e4, R8: 2e4, R5: 1e3, R11: 1e3, R6: 4700, R9: 1e5, R10: 1e5 };
const padsOf = ref => PADS.filter(p => p.ref === ref);
const PART = {}; BOARD.parts.forEach(p => PART[p.ref] = p);
const dyn = {};     // dynamic elements
const PARTINFO = {
  U1: "ESP32 DevKit 38-pin", J1: "1.8\" TFT screen header", J2: "TFT microSD header", J3: "pH board header", J4: "Turbidity board header",
  J5: "TDS board header", J6: "DS18B20 header", J7: "UART TDS header (optional)", J9: "Power-pack header", Q1: "S8050 NPN (buzzer driver)",
  D1: "1N4148 flyback diode", BZ1: "5 V active buzzer", C9: "470 µF bulk capacitor", SW1: "MODE button", SW2: "OK button", SW3: "BACK button",
};
function leads(a, b, g) { mk("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "#b9c2c6", "stroke-width": .45, "stroke-linecap": "round" }, g); }
function axial(ref, g, bodyCol, bandCols, len, dia) {
  const [a, b] = padsOf(ref); leads(a, b, g);
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const gg = mk("g", { transform: `translate(${cx} ${cy}) rotate(${ang})` }, g);
  mk("rect", { x: -len / 2, y: -dia / 2, width: len, height: dia, rx: dia / 2, fill: bodyCol, stroke: "#0005", "stroke-width": .12 }, gg);
  mk("rect", { x: -len / 2 + .5, y: -dia / 2 + .25, width: len - 1, height: dia * .22, rx: .2, fill: "#ffffff", "fill-opacity": .25 }, gg);
  return bandCols.map((c, k) => mk("rect", { x: -len / 2 + .9 + k * (k === 3 ? 1.35 : 1.05), y: -dia / 2, width: .55, height: dia, fill: c }, gg));
}
function partGroup(ref) { const g = mk("g", { "data-ref": ref, class: "part" }, gComp); return g; }
BOARD.parts.forEach(p => {
  const r = p.ref;
  if (r.startsWith("H")) { mk("circle", { cx: p.cx, cy: p.cy, r: 1.6, fill: "#071417" }, gParts); mk("circle", { cx: p.cx, cy: p.cy, r: 2.9, fill: "none", stroke: "#b08a4a", "stroke-width": .5 }, gParts); return; }
  if (r.startsWith("J") && r !== "J1" && r !== "J2") {     // male headers: black plastic under the pins
    const ps = padsOf(r); const x0 = Math.min(...ps.map(q => q.x)) - 1.27, x1 = Math.max(...ps.map(q => q.x)) + 1.27;
    mk("rect", { x: x0, y: ps[0].y - 1.27, width: x1 - x0, height: 2.54, fill: "#151515", rx: .2 }, gParts);
    const g = partGroup(r); mk("rect", { x: x0, y: ps[0].y - 1.27, width: x1 - x0, height: 2.54, fill: "transparent" }, g);
    mk("text", { x: (x0 + x1) / 2, y: ps[0].y + (r === "J9" || r === "J7" ? 3.6 : -2), "font-size": 1.6, fill: "#2a1d0c", "text-anchor": "middle", "font-family": "Chakra Petch", "font-weight": 700 }, gParts).textContent = r;
    return;
  }
  if (r === "J1" || r === "J2") {
    const ps = padsOf(r); const x0 = Math.min(...ps.map(q => q.x)) - 1.27, x1 = Math.max(...ps.map(q => q.x)) + 1.27;
    mk("rect", { x: x0, y: ps[0].y - 1.27, width: x1 - x0, height: 2.54, fill: "#111", rx: .2 }, gParts); return;
  }
  const g = partGroup(r);
  if (r.startsWith("R")) { const bc = axial(r, g, r === "R9" || r === "R10" ? "#7fb0d8" : "#e0caa0", bands(PV[r]), 6.3, 2.4); if (r === "R8") dyn.R8 = bc; return; }
  if (/^C(1|2|3|4|5|10|11)$/.test(r)) {
    const [a, b] = padsOf(r); leads(a, b, g); const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, h = a.y === b.y;
    mk("ellipse", { cx, cy, rx: h ? 2.3 : 1.3, ry: h ? 1.3 : 2.3, fill: "#d9822b", stroke: "#7a3f0e", "stroke-width": .15 }, g);
    mk("text", { x: cx, y: cy + .55, "font-size": 1.4, fill: "#4a250a", "text-anchor": "middle", "font-family": "JetBrains Mono" }, g).textContent = "104"; return;
  }
  if (r === "C9") {
    const [a, b] = padsOf(r); const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    mk("circle", { cx, cy, r: 4, fill: "#1e3f8f", stroke: "#0c1f4a", "stroke-width": .25 }, g);
    mk("path", { d: `M ${cx + 2.4} ${cy - 3.2} A 4 4 0 0 1 ${cx + 2.4} ${cy + 3.2}`, fill: "none", stroke: "#cfd8f0", "stroke-width": 1.1 }, g);
    mk("circle", { cx, cy, r: 3, fill: "none", stroke: "#9fb2d9", "stroke-width": .2 }, g);
    mk("path", { d: `M ${cx - 1.6} ${cy} h 3.2 M ${cx} ${cy - 1.6} v 3.2`, stroke: "#9fb2d9", "stroke-width": .25 }, g); return;
  }
  if (r === "D1") { const bc = axial(r, g, "#d9572e", ["#111"], 4, 1.8); bc[0].setAttribute("x", -2 + .4); bc[0].setAttribute("width", .7); bc[0].parentNode.firstChild.setAttribute("fill-opacity", .85); return; }
  if (r === "Q1") {
    const ps = padsOf(r), cx = ps[1].x, cy = ps[1].y;
    ps.forEach(q => mk("line", { x1: q.x, y1: q.y, x2: cx + (q.x - cx) * .6, y2: cy - 1.2, stroke: "#b9c2c6", "stroke-width": .4 }, g));
    mk("path", { d: `M ${cx - 2.4} ${cy - 1.2} h 4.8 a 2.4 2.4 0 0 1 -4.8 0 Z`, transform: `rotate(180 ${cx} ${cy - 1.2})`, fill: "#1a1a1a", stroke: "#000", "stroke-width": .15 }, g);
    mk("text", { x: cx, y: cy - 2.2, "font-size": 1.15, fill: "#ccc", "text-anchor": "middle", "font-family": "JetBrains Mono" }, g).textContent = "S8050"; return;
  }
  if (r === "BZ1") {
    const [a, b] = padsOf(r); const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    dyn.bzWave = mk("g", { visibility: "hidden" }, g);
    [7.2, 8.6, 10].forEach((rr, k) => { const c = mk("circle", { cx, cy, r: rr, fill: "none", stroke: "#3fd8c8", "stroke-width": .35, class: "wave" }, dyn.bzWave); c.style.animationDelay = (k * .18) + "s"; });
    mk("circle", { cx, cy, r: 6, fill: "#141414", stroke: "#000", "stroke-width": .2 }, g);
    mk("circle", { cx, cy, r: 5.2, fill: "none", stroke: "#2c2c2c", "stroke-width": .3 }, g);
    mk("circle", { cx, cy, r: 1, fill: "#050505" }, g);
    mk("text", { x: a.x + 1.6, y: a.y - 2.2, "font-size": 2, fill: "#ddd", "font-family": "JetBrains Mono" }, g).textContent = "+";
    return;
  }
  if (r.startsWith("SW")) {
    const ps = padsOf(r), x0 = Math.min(...ps.map(q => q.x)), x1 = Math.max(...ps.map(q => q.x)), y0 = Math.min(...ps.map(q => q.y)), y1 = Math.max(...ps.map(q => q.y));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; g.dataset.sw = r; g.setAttribute("class", "part sw");
    ps.forEach(q => mk("line", { x1: q.x, y1: q.y, x2: q.x < cx ? cx - 5 : cx + 5, y2: q.y, stroke: "#b9c2c6", "stroke-width": .6 }, g));
    mk("rect", { x: cx - 5.6, y: cy - 6, width: 11.2, height: 12, rx: .6, fill: "#2b2f33", stroke: "#0008", "stroke-width": .2 }, g);
    [[-4.4, -4.8], [4.4, -4.8], [-4.4, 4.8], [4.4, 4.8]].forEach(([dx, dy]) => mk("circle", { cx: cx + dx, cy: cy + dy, r: .5, fill: "#6d757c" }, g));
    mk("circle", { cx, cy, r: 4.5, fill: "#11181b" }, g);
    mk("circle", { cx, cy, r: 3.9, fill: "#2b5157", stroke: "#9fe", "stroke-width": .25, id: "cap_" + r }, g);
    mk("text", { x: cx, y: cy + .6, "font-size": 1.6, fill: "#cfe", "text-anchor": "middle", "font-family": "Chakra Petch", "font-weight": 700, "pointer-events": "none" }, g).textContent = { SW1: "MODE", SW2: "OK", SW3: "BACK" }[r];
    return;
  }
  if (r === "U1") {
    const ps = padsOf(r), xa = Math.min(...ps.map(q => q.x)), xb = Math.max(...ps.map(q => q.x));
    // female header strips under the pins
    [76, 101.4].forEach(y => mk("rect", { x: xa - 1.3, y: y - 1.3, width: xb - xa + 2.6, height: 2.6, fill: "#101010", rx: .3 }, gParts));
    const y0 = 77.4, y1 = 97.6, x0 = xa - 5.5, x1 = xb + 4.2;
    mk("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 1, fill: "#17191c", stroke: "#000", "stroke-width": .2 }, g);
    for (let k = 0; k < 19; k++) { mk("circle", { cx: xa + k * 2.54, cy: y0 + .9, r: .45, fill: "#c9a24a" }, g); mk("circle", { cx: xa + k * 2.54, cy: y1 - .9, r: .45, fill: "#c9a24a" }, g); }
    // micro-USB at the left, CP2102, AMS1117, buttons, LED
    mk("rect", { x: x0 - 1.6, y: 84.3, width: 6, height: 6.4, rx: .5, fill: "#c9ced3", stroke: "#666", "stroke-width": .15 }, g);
    mk("rect", { x: x0 - 1.2, y: 85.7, width: 1.2, height: 3.6, fill: "#333" }, g);
    mk("rect", { x: x0 + 7, y: 85, width: 4.6, height: 4.6, fill: "#222", stroke: "#444", "stroke-width": .15 }, g);
    mk("text", { x: x0 + 9.3, y: 92, "font-size": 1, fill: "#aaa", "text-anchor": "middle", "font-family": "JetBrains Mono" }, g).textContent = "CP2102";
    mk("rect", { x: x0 + 14, y: 80, width: 5.2, height: 3, fill: "#2a2a2a", stroke: "#555", "stroke-width": .12 }, g);
    mk("text", { x: x0 + 16.6, y: 85, "font-size": .9, fill: "#aaa", "text-anchor": "middle", "font-family": "JetBrains Mono" }, g).textContent = "AMS1117";
    [[x0 + 3, 80.2, "EN"], [x0 + 3, 94.8, "BOOT"]].forEach(([x, y, t]) => { mk("rect", { x: x - 1.5, y: y - 1.2, width: 3, height: 2.4, rx: .3, fill: "#b8b8b8" }, g); mk("circle", { cx: x, cy: y, r: .7, fill: "#333" }, g); mk("text", { x: x + 2.2, y: y + .45, "font-size": 1, fill: "#bbb", "font-family": "JetBrains Mono" }, g).textContent = t; });
    dyn.led = mk("circle", { cx: x0 + 21.5, cy: 95.3, r: .7, fill: "#3a0a0a" }, g);
    mk("text", { x: x0 + 22.6, y: 95.7, "font-size": 1, fill: "#bbb", "font-family": "JetBrains Mono" }, g).textContent = "PWR";
    // WROOM module: metal can + antenna
    const mx = xb - 18.5;
    mk("rect", { x: mx - 1, y: y0 + 2, width: x1 - mx + .4, height: y1 - y0 - 4, rx: .4, fill: "#0e0e0e" }, g);
    mk("rect", { x: mx, y: y0 + 3.2, width: 13.5, height: y1 - y0 - 6.4, rx: .4, fill: "#b7bec4", stroke: "#7c858c", "stroke-width": .2 }, g);
    mk("text", { x: mx + 6.75, y: 87, "font-size": 1.5, fill: "#3b4247", "text-anchor": "middle", "font-family": "Chakra Petch", "font-weight": 700 }, g).textContent = "ESP32-WROOM";
    mk("text", { x: mx + 6.75, y: 89.2, "font-size": 1.1, fill: "#4d555b", "text-anchor": "middle", "font-family": "JetBrains Mono" }, g).textContent = "Wi-Fi + BT";
    mk("path", { d: `M ${x1 - 3.2} ${y0 + 4} v 3 h 1.4 v -2 h 1 v 3.4 h -1 v 2 h 1 v 3 h -1.4 v 2 h 1.4 v 2.6`, fill: "none", stroke: "#c9a24a", "stroke-width": .35 }, g);
    mk("text", { x: x0 + 12, y: 95.6, "font-size": 1.6, fill: "#e8e8e8", "font-family": "Chakra Petch", "font-weight": 600 }, g).textContent = "ESP32 DevKit";
    return;
  }
});
// ---- TFT module, on its headers above the small parts ----
(() => {
  const g = mk("g", { "data-ref": "J1", class: "part" }, gTft);
  const j1 = padsOf("J1"), xa = Math.min(...j1.map(q => q.x)), xb = Math.max(...j1.map(q => q.x)), cx = (xa + xb) / 2;
  const x0 = cx - 17, x1 = cx + 17, y0 = 15.5, y1 = 66.1;
  mk("rect", { x: x0 + .5, y: y0 + .7, width: 34, height: y1 - y0, rx: 1, fill: "#000", "fill-opacity": .35 }, g);
  mk("rect", { x: x0, y: y0, width: 34, height: y1 - y0, rx: 1, fill: "#b3261e", stroke: "#5c0f0b", "stroke-width": .25 }, g);
  [[x0 + 2, y0 + 2], [x1 - 2, y0 + 2], [x0 + 2, y1 - 2], [x1 - 2, y1 - 2]].forEach(([x, y]) => { mk("circle", { cx: x, cy: y, r: 1.3, fill: "#cfa64a" }, g); mk("circle", { cx: x, cy: y, r: .8, fill: "#2a0806" }, g); });
  mk("rect", { x: x0 + 2.2, y: y0 + 5.2, width: 29.6, height: 38.5, rx: .6, fill: "#0a0a0a", stroke: "#333", "stroke-width": .2 }, g);
  dyn.scr = mk("g", {}, g);
  mk("text", { x: cx, y: y1 - 2.6, "font-size": 1.4, fill: "#ffd9d4", "text-anchor": "middle", "font-family": "JetBrains Mono" }, g).textContent = "1.8\" TFT SPI 128x160";
  dyn.scrBox = { x: x0 + 3.4, y: y0 + 6.4, w: 27.2, h: 36.1 };
})();
function drawScreen(on, rd) {
  const g = dyn.scr, b = dyn.scrBox; g.textContent = "";
  if (!on) return;
  if (S.fShort) { mk("rect", { x: b.x, y: b.y, width: b.w, height: b.h, fill: "#f4f4f4" }, g); mk("text", { x: b.x + b.w / 2, y: b.y + b.h / 2, "font-size": 1.6, fill: "#777", "text-anchor": "middle", "font-family": "JetBrains Mono" }, g).textContent = "no SPI data"; return; }
  mk("rect", { x: b.x, y: b.y, width: b.w, height: b.h, fill: "#061214" }, g);
  mk("rect", { x: b.x, y: b.y, width: b.w, height: 4.2, fill: "#0e3b3f" }, g);
  const T = (x, y, s, fill, txt, anchor = "start", w = 400) => { const t = mk("text", { x, y, "font-size": s, fill, "text-anchor": anchor, "font-family": "Chakra Petch", "font-weight": w }, g); t.textContent = txt; return t; };
  T(b.x + 1, b.y + 2.9, 1.75, "#3fd8c8", "Green Irrigation", "start", 700);
  T(b.x + b.w - 1, b.y + 2.9, 1.5, rd.bat < 3.4 ? "#ff6a52" : "#4be38a", rd.bat.toFixed(2) + "V", "end", 600);
  const tiles = [["pH", rd.ph, "", rd.phOk], ["Turbidity", rd.ntu, "NTU", rd.ntuOk], ["TDS", rd.tds, "ppm", rd.tdsOk], ["Water", rd.verdict, "", rd.vOk]];
  tiles.forEach(([lab, val, unit, ok], k) => {
    const tx = b.x + 1 + (k % 2) * 12.9, ty = b.y + 5.4 + Math.floor(k / 2) * 14.6;
    mk("rect", { x: tx, y: ty, width: 12.3, height: 13.8, rx: .8, fill: "#0b2226", stroke: ok ? "#2c6e62" : "#7a3428", "stroke-width": .25 }, g);
    T(tx + 1, ty + 2.6, 1.45, "#8fb0ad", lab);
    T(tx + 6.15, ty + 8.6, String(val).length > 4 ? 2.8 : 3.6, ok ? "#e4f4f2" : "#ff8a75", val, "middle", 700);
    T(tx + 6.15, ty + 11.8, 1.4, "#8fb0ad", unit, "middle");
  });
}
// ---- off-board modules and their wires ----
const MODX = 81, MODS = [
  { ref: "J3", name: "pH meter board", y: -12, h: 22, col: "#1f4fa8", key: "ph" },
  { ref: "J4", name: "Turbidity board", y: 14, h: 18, col: "#20262b", key: "ntu" },
  { ref: "J5", name: "TDS board V1.0", y: 36, h: 18, col: "#1c4c9c", key: "tds" },
  { ref: "J6", name: "DS18B20 probe", y: 58, h: 12, col: "#0f0f0f", key: "ds" },
];
const wireEls = [];   // {el, ref, num}
const WIRECOL = { "+5V": "#e23b3b", TDS_VCC: "#e23b3b", GND: "#1b1b1b", VSW: "#f08a24" };
function wire(pts, ref, num) {
  const d = "M " + pts.map(p => p.join(" ")).join(" L ");
  mk("path", { d, fill: "none", stroke: "#000", "stroke-opacity": .45, "stroke-width": 1.05, "stroke-linejoin": "round", "stroke-linecap": "round" }, gWire);
  const el = mk("path", { d, fill: "none", "stroke-width": .7, "stroke-linejoin": "round", "stroke-linecap": "round", class: "wire" }, gWire);
  el.dataset.i = padOf[ref + "." + num]; wireEls.push({ el, ref, num }); return el;
}
MODS.forEach((m, j) => {
  const ps = padsOf(m.ref).sort((a, b) => a.x - b.x);
  ps.forEach((p, w) => {
    const k = j * 3 + w, ly = -14.5 + k * 1.05, tx = 72 + (11 - k) * .62, py = m.y + 4 + w * 2.54;
    wire([[p.x, p.y], [p.x, ly], [tx, ly], [tx, py], [MODX, py]], m.ref, p.num);
  });
  const g = mk("g", { "data-ref": m.ref, class: "part mod" }, gMod), W = m.ref === "J6" ? 30 : 36;
  if (m.ref === "J6") {
    mk("rect", { x: MODX, y: m.y + 2, width: 4, height: 8, rx: .6, fill: "#222" }, g);
    mk("path", { d: `M ${MODX + 4} ${m.y + 6} C ${MODX + 18} ${m.y + 6}, ${MODX + 22} ${m.y + 1}, ${MODX + 40} ${m.y + 4}`, fill: "none", stroke: "#111", "stroke-width": 1.6, "stroke-linecap": "round" }, g);
    mk("rect", { x: MODX + 40, y: m.y + 2.4, width: 14, height: 3.4, rx: 1.6, fill: "#c3cad0", stroke: "#7d868d", "stroke-width": .2 }, g);
    mk("text", { x: MODX + 8, y: m.y + 11.4, "font-size": 1.9, fill: "#cfe", "font-family": "Chakra Petch", "font-weight": 600 }, g).textContent = "DS18B20 temperature probe";
    return;
  }
  mk("rect", { x: MODX, y: m.y, width: W, height: m.h, rx: 1, fill: m.col, stroke: "#0008", "stroke-width": .25 }, g);
  for (let w = 0; w < 3; w++) { mk("rect", { x: MODX + .6, y: m.y + 3 + w * 2.54, width: 2.2, height: 2, fill: "#111" }, g); mk("circle", { cx: MODX + 1.7, cy: m.y + 4 + w * 2.54, r: .45, fill: "#c9a24a" }, g); }
  mk("text", { x: MODX + 4.2, y: m.y + 3.2, "font-size": 1.9, fill: "#e8f2ff", "font-family": "Chakra Petch", "font-weight": 700 }, g).textContent = m.name;
  if (m.ref === "J3") {   // BNC + gain pot + probe
    mk("rect", { x: MODX + 14, y: m.y + 8, width: 4.4, height: 4.4, fill: "#1d4fb5", stroke: "#9cc0ff", "stroke-width": .2 }, g);
    mk("circle", { cx: MODX + 16.2, cy: m.y + 10.2, r: 1.3, fill: "#d9d9d9" }, g);
    mk("circle", { cx: MODX + 30, cy: m.y + 11, r: 4.6, fill: "#c2c8cd", stroke: "#7f888f", "stroke-width": .3 }, g);
    mk("circle", { cx: MODX + 30, cy: m.y + 11, r: 2.2, fill: "#262626" }, g);
    mk("path", { d: `M ${MODX + 34.6} ${m.y + 11} C ${MODX + 44} ${m.y + 11}, ${MODX + 44} ${m.y + 4}, ${MODX + 52} ${m.y + 4}`, fill: "none", stroke: "#111", "stroke-width": 1.2 }, g);
    mk("rect", { x: MODX + 52, y: m.y + 1.5, width: 16, height: 5, rx: 2.5, fill: "#2e5a8a", stroke: "#17324f", "stroke-width": .2 }, g);
    mk("text", { x: MODX + 60, y: m.y + 4.6, "font-size": 1.5, fill: "#d7ecff", "text-anchor": "middle", "font-family": "Chakra Petch", "font-weight": 600 }, g).textContent = "pH probe";
  }
  if (m.ref === "J4") {
    mk("rect", { x: MODX + 38, y: m.y + 1, width: 11, height: 16, rx: 2, fill: "#1b1b1b" }, g);
    mk("rect", { x: MODX + 40, y: m.y + 10, width: 7, height: 6, rx: 1, fill: "#e8eef2", "fill-opacity": .85 }, g);
    mk("line", { x1: MODX + 36, y1: m.y + 9, x2: MODX + 38, y2: m.y + 9, stroke: "#111", "stroke-width": 1 }, g);
  }
  if (m.ref === "J5") {
    dyn.tdsLed = mk("circle", { cx: MODX + 32.5, cy: m.y + 3, r: .9, fill: "#123" }, g);
    mk("path", { d: `M ${MODX + 36} ${m.y + 11} C ${MODX + 44} ${m.y + 11}, ${MODX + 44} ${m.y + 15}, ${MODX + 50} ${m.y + 15}`, fill: "none", stroke: "#111", "stroke-width": 1 }, g);
    mk("rect", { x: MODX + 50, y: m.y + 12.6, width: 14, height: 4.8, rx: 2, fill: "#1a1a1a" }, g);
    mk("line", { x1: MODX + 64, y1: m.y + 14, x2: MODX + 68, y2: m.y + 14, stroke: "#c8c8c8", "stroke-width": .5 }, g);
    mk("line", { x1: MODX + 64, y1: m.y + 16, x2: MODX + 68, y2: m.y + 16, stroke: "#c8c8c8", "stroke-width": .5 }, g);
  }
  dyn["val_" + m.ref] = mk("text", { x: MODX + 4.2, y: m.y + m.h - 2, "font-size": 1.75, fill: "#d8f6f2", "font-family": "JetBrains Mono" }, g);
});
// UART module on J7 (only when plugged)
dyn.uartG = mk("g", { "data-ref": "J7", class: "part mod" }, gMod);
dyn.uartW = mk("g", {}, gWire);
(() => {
  const ps = padsOf("J7").sort((a, b) => a.x - b.x), g = dyn.uartG;
  ps.forEach((p, w) => { const y = 112 - w * 1.2; const d = `M ${p.x} ${p.y} L ${p.x} ${y} L ${MODX} ${y - 6 + w * 2.54 + 6 - 6}`;
    const el = mk("path", { d: `M ${p.x} ${p.y} L ${p.x} ${y} L ${MODX} ${y}`, fill: "none", "stroke-width": .6, "stroke-linejoin": "round", class: "wire" }, dyn.uartW); el.dataset.i = padOf["J7." + p.num]; wireEls.push({ el, ref: "J7", num: p.num }); });
  mk("rect", { x: MODX, y: 106, width: 30, height: 8, rx: 1, fill: "#0f5d4a", stroke: "#0008", "stroke-width": .25 }, g);
  mk("text", { x: MODX + 2, y: 110.8, "font-size": 1.8, fill: "#dfffee", "font-family": "Chakra Petch", "font-weight": 700 }, g).textContent = "UART TDS module";
})();
// power pack on J9
(() => {
  const ps = padsOf("J9").sort((a, b) => a.x - b.x);
  ps.forEach((p, w) => { const ly = 143.6 - w * 1.1, tx = 73.5 + w * .9, py = 131 + w * 2.54;
    wire([[p.x, p.y], [p.x, ly], [tx, ly], [tx, py], [MODX, py]], "J9", p.num); });
  const g = mk("g", { "data-ref": "J9", class: "part mod" }, gMod);
  mk("rect", { x: MODX - .5, y: 118, width: 72, height: 27, rx: 2, fill: "#0d2226", stroke: "#1d3a40", "stroke-width": .3 }, g);
  mk("text", { x: MODX + 1.2, y: 121.4, "font-size": 1.9, fill: "#8fb0ad", "font-family": "Chakra Petch", "font-weight": 700 }, g).textContent = "Power pack (back cover)";
  // battery
  mk("rect", { x: MODX + 24, y: 123, width: 45, height: 20, rx: 1.4, fill: "#3b4a8c", stroke: "#1c2550", "stroke-width": .3 }, g);
  dyn.batFill = mk("rect", { x: MODX + 26, y: 136.5, width: 30, height: 4.5, rx: .6, fill: "#4be38a" }, g);
  mk("rect", { x: MODX + 26, y: 136.5, width: 41, height: 4.5, rx: .6, fill: "none", stroke: "#cfe", "stroke-width": .2 }, g);
  mk("text", { x: MODX + 26, y: 127.2, "font-size": 2, fill: "#e6ebff", "font-family": "Chakra Petch", "font-weight": 700 }, g).textContent = "Li-ion 1S 2000 mAh";
  dyn.batTxt = mk("text", { x: MODX + 26, y: 131.6, "font-size": 2, fill: "#e6ebff", "font-family": "JetBrains Mono" }, g);
  // TP4056 + MT3608 + switch
  mk("rect", { x: MODX + 4, y: 123, width: 18, height: 6.5, rx: .6, fill: "#1a5fb4" }, g);
  mk("text", { x: MODX + 5, y: 127, "font-size": 1.5, fill: "#fff", "font-family": "JetBrains Mono" }, g).textContent = "TP4056 USB-C";
  mk("rect", { x: MODX + 4, y: 130.5, width: 18, height: 6.5, rx: .6, fill: "#1c6b3a" }, g);
  dyn.boostTxt = mk("text", { x: MODX + 5, y: 134.5, "font-size": 1.5, fill: "#fff", "font-family": "JetBrains Mono" }, g);
  const sw = mk("g", { class: "pwrsw", "data-pwr": "1" }, g);
  mk("rect", { x: MODX + 4, y: 138.5, width: 18, height: 5, rx: .8, fill: "#2b2f33", stroke: "#6d757c", "stroke-width": .2 }, sw);
  dyn.lever = mk("rect", { x: MODX + 5, y: 139.3, width: 7.5, height: 3.4, rx: .6, fill: "#e4f4f2" }, sw);
  dyn.swTxt = mk("text", { x: MODX + 17.6, y: 142, "font-size": 1.5, fill: "#cfe", "text-anchor": "middle", "font-family": "Chakra Petch", "font-weight": 700 }, sw);
})();
const MODTITLE = { J3: "pH meter board", J4: "Turbidity board", J5: "TDS board V1.0", J6: "DS18B20 probe", J7: "UART TDS module", J9: "Power pack" };

/* readings the firmware would show */
function fwRead() {
  const pin = n => pinV("U1", n), clip = v => Math.min(v ?? 0, 3.1);
  const vph = pin("3"), vtu = pin("4"), vtd = pin("5"), vba = pin("6");
  const ph = Math.min(14, 3.5 * clip(vph) * 1.5);
  const tv = clip(vtu) * 1.5, ntu = tv >= 4.2 ? 0 : tv <= 2.5 ? 3000 : Math.max(0, -1120.4 * tv * tv + 5742.3 * tv - 4352.9);
  const tdsOver = (vtd ?? 0) > 2.25, tds = tdsPoly(clip(vtd));
  const bat = (vba ?? 0) * 2;
  const phOk = ph >= 6.5 && ph <= 8.5, ntuOk = ntu <= 5, tdsOk = !tdsOver && tds <= 500;
  return { ph: ph.toFixed(2), ntu: ntu.toFixed(0), tds: tdsOver ? "OVR" : tds.toFixed(0), bat, phOk, ntuOk, tdsOk,
    verdict: phOk && ntuOk && tdsOk ? "GOOD" : "CHECK", vOk: phOk && ntuOk && tdsOk };
}
let lastTds = null;
function paintComp() {
  const top = side === "top";
  [gComp, gWire, gMod].forEach(g => g.style.display = top ? "" : "none");
  gTft.style.display = top && tftOn ? "" : "none";
  svg.setAttribute("viewBox", top ? "-3 -17 158 164" : "-3 -6 74 150");
  const v3 = netV("+3V3") ?? 0, v5 = netV("+5V") ?? 0;
  dyn.led.setAttribute("fill", v3 > 2.5 ? "#ff3030" : "#3a0a0a"); dyn.led.setAttribute("filter", v3 > 2.5 ? "url(#glow)" : "");
  dyn.tdsLed.setAttribute("fill", (netV("TDS_VCC") ?? 0) > 2 ? "#4be38a" : "#123");
  dyn.bzWave.setAttribute("visibility", S.buzz && (pinV("BZ1", "2") ?? 5) < 1.5 ? "visible" : "hidden");
  const rv = S.fR8 ? 15e3 : 2e4; bands(rv).forEach((c, k) => dyn.R8[k].setAttribute("fill", c));
  dyn.uartG.style.display = S.uart ? "" : "none"; dyn.uartW.style.display = S.uart ? "" : "none";
  for (const w of wireEls) { const net = itemNet[padOf[w.ref + "." + w.num]]; w.el.setAttribute("stroke", view === "volt" ? vcol(pinV(w.ref, w.num)) : WIRECOL[net] || "#f4d35e"); }
  const rd = fwRead(); if (S.tdson) lastTds = rd.tds; else rd.tds = lastTds ?? rd.tds;
  drawScreen(S.pwr && v3 > 2.9, rd);
  const out = (ref, n) => fmtV(pinV(ref, n));
  dyn.val_J3.textContent = `pH ${S.ph.toFixed(2)} → ${out("J3", "3")}`;
  dyn.val_J4.textContent = `${S.ntu} NTU → ${out("J4", "3")}`;
  dyn.val_J5.textContent = S.tdson ? `${S.tds} ppm → ${out("J5", "3")}` : "off (GPIO14 low)";
  const pct = Math.max(0, Math.min(1, (S.vbat - 3.0) / 1.2));
  dyn.batFill.setAttribute("width", 41 * pct); dyn.batFill.setAttribute("fill", pct < .25 ? "#ff6a52" : pct < .5 ? "#f4d35e" : "#4be38a");
  dyn.batTxt.textContent = `${S.vbat.toFixed(2)} V · ${Math.round(pct * 100)}%`;
  dyn.boostTxt.textContent = `MT3608 → ${S.pwr ? (S.f9v ? "9.0" : "5.1") : "0.0"} V`;
  dyn.lever.setAttribute("x", S.pwr ? MODX + 13.5 : MODX + 5); dyn.swTxt.textContent = S.pwr ? "" : ""; dyn.swTxt.setAttribute("x", S.pwr ? MODX + 8.6 : MODX + 17.6); dyn.swTxt.textContent = S.pwr ? "ON" : "OFF";
}

/* part inspector */
let selPart = null;
function partRows(ref) {
  const rows = [];
  const title = MODTITLE[ref] && side === "top" && ref !== "J1" ? MODTITLE[ref] : PARTINFO[ref] || (ref.startsWith("R") ? `Resistor ${ref}` : ref.startsWith("C") ? `Capacitor ${ref}` : ref);
  const p = PART[ref]; let val = p ? p.val : "";
  if (ref === "R8" && S.fR8) val = "15k (fix applied)";
  if (val && !MODTITLE[ref] && val !== title && ref !== "U1") rows.push(["Value", val]);
  padsOf(ref).filter((q, k, a) => a.findIndex(z => z.num === q.num) === k).slice(0, ref === "U1" ? 0 : 8).forEach(q => rows.push([`Pin ${q.num}${q.pin && q.pin !== q.num ? " " + q.pin : ""} · ${q.net}`, fmtV(itemV(q.i))]));
  if (ref === "U1") { const r = fwRead(); rows.push(["5V in (VIN)", fmtV(netV("+5V"))], ["3V3 rail", fmtV(netV("+3V3"))], ["GPIO36 pH", fmtV(pinV("U1", "3"))], ["GPIO39 turbidity", fmtV(pinV("U1", "4"))], ["GPIO34 TDS", fmtV(pinV("U1", "5"))], ["GPIO35 battery", fmtV(pinV("U1", "6"))], ["Reads", `pH ${r.ph} · ${r.ntu} NTU · ${r.tds} ppm`]); }
  const two = SOL.sys.els.find(e => e.n === ref && (e.t === "R" || e.t === "C" || e.t === "D"));
  if (two && two._i) { const I = two._i[0] || 0, dv = (itemV(two.pad[0]) ?? 0) - (two.pad[1] >= 0 ? itemV(two.pad[1]) ?? 0 : 0); rows.push(["Current", fmtI(I)], ["Voltage across", Math.abs(dv).toFixed(3) + " V"]); if (two.t === "R") rows.push(["Power", (Math.abs(dv * I) * 1e3).toFixed(2) + " mW"]); }
  if (ref === "Q1") rows.push(["State", (pinV("Q1", "1") ?? 5) < 0.4 && S.buzz ? "ON (saturated)" : "off"]);
  if (ref === "BZ1") rows.push(["Sound", S.buzz ? "beeping" : "silent"]);
  if (ref.startsWith("SW")) rows.push(["State", S.pressed[ref] ? "pressed → pin LOW" : "released → pulled up"]);
  const ld = SOL.sys.els.find(e => e.p && e.p[0] && e.p[0][0] === ref && (e.t === "LOAD" || (e.t === "R" && e.n.endsWith("_board"))));
  if (ld && ld._i) rows.push(["Supply current", fmtI(Math.abs(ld._i[0] || 0))]);
  return { title, rows };
}
function showPart(ref) {
  selPart = ref; const { title, rows } = partRows(ref);
  $("selH").textContent = title;
  $("sel").innerHTML = rows.map(([a, b]) => `<span>${esc(a)}</span><span>${esc(b)}</span>`).join("");
}


function vcol(v) {
  if (v === null || isNaN(v)) return "#6b6b6b";
  const st = [[0, [43, 58, 140]], [1.65, [31, 163, 196]], [3.3, [67, 209, 122]], [4.2, [246, 197, 68]], [5.2, [255, 90, 60]], [9, [255, 40, 120]]];
  v = Math.max(0, v); for (let k = 1; k < st.length; k++) if (v <= st[k][0]) {
    const [a, ca] = st[k - 1], [b, cb] = st[k], f = (v - a) / (b - a); return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * f)).join(",")})`; }
  return "rgb(255,40,120)";
}
const netColor = {}; NETS.forEach((n, k) => netColor[n] = n === "GND" ? "#4a4a4a" : `hsl(${(k * 47) % 360} 70% 58%)`);

/* ================= live solve + paint ================= */
let SOL = null;
function itemV(i) {
  const { sys, x } = SOL; const r = sys.isl.root[i]; if (r === sys.isl.gnd) return 0;
  const nd = sys.nodeOfRoot.get(r); return nd === undefined ? null : x[nd];
}
function computeCurrents() {
  const { sys, x } = SOL, padI = new Float64Array(NI);
  for (const e of sys.els) { const cs = elCurrents(e, x); e.pad.forEach((it, k) => { if (it >= 0) padI[it] += cs[k] || 0; }); e._i = cs; }
  // tree sums per island (skip GND pour)
  const trkI = new Float64Array(NI), seen = new Uint8Array(NI), dir = new Int8Array(NI);
  const removed = new Set(); if (S.jw) { const j = JUMPERS.find(q => q.jw === S.jw); if (j) removed.add(j.i); }
  for (const p of PADS) {
    if (seen[p.i] || p.net === "GND" || !p.net) continue;
    const order = [], parent = new Int32Array(0); const par = new Map(); const stack = [p.i]; seen[p.i] = 1; par.set(p.i, -1);
    while (stack.length) { const u = stack.pop(); order.push(u); for (const v of ADJ[u]) { if (seen[v] || removed.has(v) || removed.has(u) || itemNet[v] !== p.net) continue; seen[v] = 1; par.set(v, u); stack.push(v); } }
    const sum = new Map(); order.forEach(u => sum.set(u, padI[u]));
    for (let k = order.length - 1; k > 0; k--) { const u = order[k], pu = par.get(u); sum.set(pu, sum.get(pu) + sum.get(u)); }
    for (const u of order) if (itemKind[u] === "trk") {
      const t = itemObj[u], pu = par.get(u); trkI[u] = sum.get(u);
      // which end touches the parent? current flows parent -> subtree when positive
      let px, py; const po = itemObj[pu];
      if (!po) { dir[u] = 1; continue; }
      if (itemKind[pu] === "trk") { const d1 = Math.min(Math.hypot(t.x1 - po.x1, t.y1 - po.y1), Math.hypot(t.x1 - po.x2, t.y1 - po.y2)), d2 = Math.min(Math.hypot(t.x2 - po.x1, t.y2 - po.y1), Math.hypot(t.x2 - po.x2, t.y2 - po.y2)); dir[u] = d1 <= d2 ? 1 : -1; }
      else { px = po.x; py = po.y; dir[u] = Math.hypot(t.x1 - px, t.y1 - py) <= Math.hypot(t.x2 - px, t.y2 - py) ? 1 : -1; }
    }
  }
  SOL.padI = padI; SOL.trkI = trkI; SOL.dir = dir;
}
function paint() {
  const col = i => view === "volt" ? vcol(itemV(i)) : view === "net" ? netColor[itemNet[i]] || "#777" : "#c87a3a";
  for (const i in trkEls) trkEls[i].setAttribute("stroke", col(+i));
  for (const i in padEls) padEls[i].setAttribute("fill", col(+i));
  for (const i in viaEls) viaEls[i].setAttribute("fill", col(+i));
  for (const i in jmpEls) { const t = itemObj[+i], miss = t.jw === S.jw; jmpEls[i].setAttribute("stroke", miss ? "#ffffff" : view === "copper" ? "#d8322c" : col(+i)); jmpEls[i].setAttribute("stroke-dasharray", miss ? ".5 .5" : "none"); jmpEls[i].setAttribute("opacity", miss ? .6 : 1); }
  const gv = view === "volt" ? vcol(0) : view === "net" ? netColor.GND : "#b86b30";
  zoneEl.setAttribute("fill", gv); zoneEl.setAttribute("fill-opacity", view === "copper" ? 1 : .55);
  svg.style.transform = side === "bot" ? "scaleX(-1)" : "none";
  gJmp.style.opacity = side === "bot" ? .25 : 1; paintComp();
  // current flow
  gFlowB.textContent = ""; gFlowF.textContent = "";
  if (flowOn && SOL.trkI) {
    for (const t of TRK) {
      const I = SOL.trkI[t.i]; if (!(Math.abs(I) > 4e-4)) continue;
      const fw = SOL.dir[t.i] * Math.sign(I) > 0;
      const l = mk("line", { x1: fw ? t.x1 : t.x2, y1: fw ? t.y1 : t.y2, x2: fw ? t.x2 : t.x1, y2: fw ? t.y2 : t.y1, "stroke-width": Math.min(t.w * .45, .4), class: "flow" }, t.l === "F" ? gFlowF : gFlowB);
      l.style.animationDuration = Math.max(.25, Math.min(3, 0.06 / Math.abs(I) ** .5)) + "s";
    }
  }
  const ring = (el, it) => { if (it === null) { el.setAttribute("visibility", "hidden"); return; } const o = itemObj[it]; const x = o.x ?? (o.x1 + o.x2) / 2, y = o.y ?? (o.y1 + o.y2) / 2; el.setAttribute("cx", x); el.setAttribute("cy", y); el.setAttribute("visibility", "visible"); };
  ring(pRed, probe.red); ring(pBlk, probe.black); ring(selRing, selItem);
  for (const sw of ["SW1", "SW2", "SW3"]) { const c = document.getElementById("cap_" + sw); if (c) c.setAttribute("fill", S.pressed[sw] ? "#3fd8c8" : "#2b5157"); }
}

/* ================= panels ================= */
const $ = id => document.getElementById(id);
const fmtV = v => v === null ? "floating" : (Math.abs(v) < 0.0005 ? "0.000" : v.toFixed(3)) + " V";
const fmtI = i => { const a = Math.abs(i); return a >= 1 ? i.toFixed(2) + " A" : a >= 1e-3 ? (i * 1e3).toFixed(1) + " mA" : a >= 1e-6 ? (i * 1e6).toFixed(1) + " µA" : "0"; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const netV = net => { const p = PADS.find(q => q.net === net); return p ? itemV(p.i) : null; };
const pinV = (ref, num) => itemV(padOf[ref + "." + num]);
function floatingPin(ref, num) {        // a pad whose island has no element other than itself
  const it = padOf[ref + "." + num], r = SOL.sys.isl.root[it];
  let n = 0; for (const e of SOL.sys.els) e.pad.forEach(pp => { if (pp >= 0 && SOL.sys.isl.root[pp] === r) n++; });
  return n <= 1;
}
function label(i) {
  const o = itemObj[i], k = itemKind[i];
  if (k === "pad") return `${o.ref}.${o.num}${o.pin && o.pin !== o.num ? " (" + o.pin + ")" : ""}`;
  if (k === "via") return "jumper hole"; return o.l === "F" ? "wire jumper " + o.jw : "bottom track";
}
function showSel() {
  if (selItem === null) return;
  const i = selItem, o = itemObj[i], v = itemV(i), net = itemNet[i];
  const peers = PADS.filter(p => p.net === net && SOL.sys.isl.root[p.i] === SOL.sys.isl.root[i]).map(p => p.ref + "." + p.num);
  $("selH").textContent = label(i);
  const rows = [["Net", net || "—"], ["Voltage", fmtV(v)]];
  if (itemKind[i] === "pad") rows.push(["Current into parts", fmtI(SOL.padI[i] || 0)]);
  if (itemKind[i] === "trk") rows.push(["Track current", fmtI(SOL.trkI[i] || 0)], ["Width", o.w + " mm"]);
  rows.push(["Connected pads", peers.length > 14 ? peers.slice(0, 14).join(", ") + " …" : peers.join(", ")]);
  $("sel").innerHTML = rows.map(([a, b]) => `<span>${esc(a)}</span><span>${esc(b)}</span>`).join("");
}
function showMeter() {
  const vr = probe.red === null ? null : itemV(probe.red), vb = probe.black === null ? 0 : itemV(probe.black);
  $("mHead").textContent = `Red: ${probe.red === null ? "none" : label(probe.red)} · Black: ${probe.black === null ? "GND" : label(probe.black)}`;
  $("mVal").textContent = probe.red === null ? "— V" : (vr === null || vb === null) ? "OL (floating)" : (vr - vb).toFixed(3) + " V";
  // firmware view
  const pin = n => pinV("U1", n), clip = v => v === null ? null : Math.min(v, 3.1);
  const vph = pin("3"), vtu = pin("4"), vtd = pin("5"), vba = pin("6");
  const raw = v => v === null ? "—" : Math.round(Math.min(v, 3.1) / 3.3 * 4095);
  const phR = vph === null ? "—" : Math.min(14, 3.5 * clip(vph) * 1.5).toFixed(2);
  const ntuR = vtu === null ? "—" : (() => { const v = clip(vtu) * 1.5; if (v >= 4.2) return "0"; if (v <= 2.5) return "3000"; return Math.max(0, -1120.4 * v * v + 5742.3 * v - 4352.9).toFixed(0); })();
  const tdsR = vtd === null ? "—" : vtd > 2.25 ? "OVR" : tdsPoly(clip(vtd)).toFixed(0);
  const batV = vba === null ? null : vba * 2;
  const rows = [["GPIO36 pH", `${fmtV(vph)} · raw ${raw(vph)} → pH ${phR}`], ["GPIO39 turbidity", `${fmtV(vtu)} → ${ntuR} NTU`],
    ["GPIO34 TDS", `${fmtV(vtd)} → ${S.tdson ? tdsR + " ppm" : "board off"}`], ["GPIO35 battery", batV === null ? "—" : `${fmtV(vba)} → ${batV.toFixed(2)} V`],
    ["Buttons 4/16/17", ["32", "31", "30"].map(n => (pin(n) ?? 0) < 1 ? "LOW" : "high").join(" / ")], ["3V3 rail", fmtV(netV("+3V3"))], ["5V rail", fmtV(netV("+5V"))]];
  $("fw").innerHTML = rows.map(([a, b]) => `<span>${esc(a)}</span><span>${esc(b)}</span>`).join("");
}
let lastFlyback = null;
function checks() {
  const L = [], add = (lv, t, s) => L.push({ lv, t, s });
  const v5 = netV("+5V"), v3 = netV("+3V3");
  if (!S.pwr) add("w", "Power switch off", "Only the battery-sense divider sees nothing; the board is dead, as expected.");
  else {
    add(v5 > 5.5 ? "f" : v5 < 4.6 ? "w" : "p", `5 V rail ${v5.toFixed(2)} V`, v5 > 5.5 ? "Too high: sensor boards and the TFT are rated 5 V. Re-set the MT3608." : v5 < 4.6 ? "Sensor boards need about 4.5 V or more." : "Within 4.6–5.5 V.");
    add(v3 === null || v3 < 3.0 ? "f" : "p", `3.3 V rail ${v3 === null ? "—" : v3.toFixed(2)} V`, "From the ESP32's own regulator.");
  }
  const adc = [["3", "pH (GPIO36)"], ["4", "Turbidity (GPIO39)"], ["5", "TDS (GPIO34)"], ["6", "Battery (GPIO35)"]];
  for (const [n, nm] of adc) {
    const v = pinV("U1", n);
    if (floatingPin("U1", n) || v === null) add("f", `${nm} input floating`, "Nothing drives this pin: check jumpers and the divider.");
    else if (v > 3.6) add("f", `${nm} at ${v.toFixed(2)} V`, "Above the ESP32's 3.6 V absolute maximum: the pin can be damaged.");
    else if (v > 3.1) add("w", `${nm} at ${v.toFixed(2)} V`, "Above the ADC's ~3.1 V range: the reading clips.");
  }
  const ins = [["22", "UART RX (GPIO22)"], ["27", "MISO (GPIO19)"], ["15", "DS18B20 (GPIO13)"]];
  for (const [n, nm] of ins) { const v = pinV("U1", n); if (v !== null && v > 3.6) add("f", `${nm} at ${v.toFixed(2)} V`, "Over 3.6 V absolute maximum."); else if (v !== null && v > (v3 || 3.3) + 0.02) add("w", `${nm} at ${v.toFixed(2)} V`, "Slightly above the 3.3 V supply. With a 5 V UART module, change R8 to 15k (Faults tab shows the fix)."); }
  if (S.pwr) {   // does what the firmware computes match what's in the water?
    const vph = pinV("U1", "3"), vba = pinV("U1", "6"), vtd = pinV("U1", "5");
    if (vph !== null) { const r = Math.min(14, 3.5 * Math.min(vph, 3.1) * 1.5); if (Math.abs(r - S.ph) > 0.3) add("f", `pH reads ${r.toFixed(2)}, probe is at ${S.ph.toFixed(2)}`, "The divider ratio is wrong or a part is missing: calibration can't fix an error this size."); }
    if (vba !== null && Math.abs(vba * 2 - S.vbat) > 0.08) add("w", `Battery reads ${(vba * 2).toFixed(2)} V, cell is ${S.vbat.toFixed(2)} V`, "Check R9/R10 and their jumpers.");
    if (S.tdson && vtd !== null && vtd < 2.25 && S.tds > 50) { const r = tdsPoly(Math.min(vtd, 3.1)); if (Math.abs(r - S.tds) / S.tds > 0.1) add("w", `TDS reads ${r.toFixed(0)} ppm vs ${S.tds} ppm`, "More than 10 % off before calibration (the 1k/ADC path loses a little; calibrate with 707 ppm solution)."); }
  }
  if (S.buzz && S.pwr) { const vce = netV("BUZ_N"); add(vce < 0.3 ? "p" : "f", `Buzzer transistor Vce ${vce.toFixed(2)} V`, vce < 0.3 ? "Q1 is saturated: full 5 V across the buzzer." : "Q1 isn't switching fully on."); }
  if (lastFlyback !== null) add(lastFlyback > 7 ? "f" : "p", `Buzzer turn-off spike ${lastFlyback.toFixed(1)} V`, lastFlyback > 7 ? "No clamp: this spike stresses Q1. Fit D1." : "D1 clamps it to about 5 V + 0.7 V.");
  let pmax = 0, pn = "";
  for (const e of SOL.sys.els) if (e.t === "R" && e._i) { const p = e._i[0] ** 2 * e.v; if (p > pmax) { pmax = p; pn = e.n; } }
  add(pmax > 0.125 ? "w" : "p", `Hottest resistor ${pn}: ${(pmax * 1e3).toFixed(2)} mW`, "1/4 W parts, keep under half rating.");
  let imax = 0, it = null; for (const t of TRK) { const I = Math.abs(SOL.trkI[t.i] || 0) / t.w; if (I > imax) { imax = I; it = t; } }
  if (it) add(imax > 1 ? "w" : "p", `Busiest track ${it.net}: ${fmtI(Math.abs(SOL.trkI[it.i]))} on ${it.w} mm`, "Milled 35 µm copper carries about 1 A per mm of width comfortably.");
  if (S.jw) {
    const net = itemObj[JUMPERS.find(j => j.jw === S.jw).i].net, groups = new Map();
    PADS.filter(p => p.net === net).forEach(p => { const r = SOL.sys.isl.root[p.i]; if (!groups.has(r)) groups.set(r, new Set()); groups.get(r).add(p.ref + "." + p.num); });
    let main = net === "GND" ? SOL.sys.isl.gnd : [...groups.entries()].sort((a, b) => b[1].size - a[1].size)[0][0];
    const off = [...groups.entries()].filter(([r]) => r !== main).flatMap(([, s]) => [...s]);
    add("f", `Jumper ${S.jw} missing: ${off.length} ${net} pad${off.length === 1 ? "" : "s"} cut off`, (off.length > 8 ? off.slice(0, 8).join(", ") + " …" : off.join(", ")) + (net === "GND" ? " lose ground: the parts on them stop working." : " are no longer connected."));
  }
  if (S.fShort) add("f", "MOSI shorted to GND", `GPIO26 is driving into a short: ${fmtI(Math.abs(SOL.sys.els.find(e => e.n === "SHORT")?._i?.[0] || 0))}. The screen stays blank.`);
  if (S.tdson && S.pwr) add("w", "TDS board powered", "pH reading is disturbed while this is on, so the firmware reads pH only while it's off.");
  const order = { f: 0, w: 1, p: 2 }; L.sort((a, b) => order[a.lv] - order[b.lv]);
  $("checks").innerHTML = L.map(c => `<li><i class="dot ${c.lv}"></i><span>${esc(c.t)}<small>${esc(c.s)}</small></span></li>`).join("");
  const nf = L.filter(c => c.lv === "f").length, nw = L.filter(c => c.lv === "w").length;
  return { nf, nw };
}
function stat(c) {
  $("stat").innerHTML = [`<span><b>${PADS.length}</b> pads</span>`, `<span><b>${TRK.filter(t => t.l === "B").length}</b> track segments</span>`, `<span><b>${JUMPERS.length}</b> wire jumpers</span>`,
    `<span><b>${SOL.sys.n}</b> circuit nodes</span>`, `<span><b>${CIR.length}</b> modelled parts</span>`,
    `<span style="color:${c.nf ? "var(--coral)" : c.nw ? "var(--sun)" : "var(--ok)"}"><b>${c.nf}</b> fails · <b>${c.nw}</b> warnings</span>`].join("");
}
function update() {
  SOL = dcSolve(S); computeCurrents(); paint(); if (selPart) showPart(selPart); else showSel(); showMeter(); const c = checks(); stat(c);
}

/* ================= scope ================= */
const scope = $("scope");
const SCN = {
  pu: { T: 15e-3, dt: 5e-6, ch: ["+5V", "VBAT_ADC"], info: "Same stimulus as the SPICE deck: boost ramps up at 0.5 ms, TDS board on at 5 ms, buzzer 8–11 ms. The white dashed ngspice line sits under the solid one wherever they agree." },
  buzz: { T: 12e-3, dt: 4e-6, ch: ["BUZ_N", "Q_B"], info: "GPIO23 high 2–8 ms. BUZ_N drops to Vce(sat); at turn-off the coil kicks it up until D1 clamps (5 ns steps around the edge)." },
  btn: { T: 12e-3, dt: 10e-6, ch: ["BTN_OK", "+3V3"], info: "OK pressed at 2 ms with 1.5 ms of contact bounce, released at 8 ms. Only the 45k internal pull-up: the firmware's 35 ms debounce hides the bounce." },
  tds: { T: 3e-3, dt: 2e-6, ch: ["TDS_VCC", "TDS_ADC"], info: "GPIO14 switches the TDS board on at 0.5 ms; C4 and the 1k/100 nF filter settle in well under a millisecond, long before the 600 ms the firmware waits." },
  bat: { T: 40e-3, dt: 2e-5, ch: ["VBAT_ADC", "VSW"], info: "Power switch on at 2 ms: the 100k/100k divider with C5 settles with a 5 ms time constant (21 µA drain while on, none while off)." },
};
function runScope() {
  const k = $("sc").value, sc = SCN[k], c1 = $("ch1").value, c2 = $("ch2").value;
  $("scInfo").textContent = "Running…";
  setTimeout(() => {
    const t0 = performance.now();
    const st = k === "pu" ? { ...PU_STATE, fR2: S.fR2, fSwap: S.fSwap, fD1: S.fD1, f9v: S.f9v, fShort: S.fShort, fR8: S.fR8, jw: S.jw } : JSON.parse(JSON.stringify(S));
    let ev;
    if (k === "pu") ev = puEvents();
    else if (k === "buzz") { st.pwr = true; ev = (t, els) => els.forEach(e => { if (e.t === "GPIO" && e.key === "BUZZ") e.v = t >= 2e-3 && t < 8e-3 ? 3.3 : 0; }); }
    else if (k === "btn") { st.pwr = true; ev = (t, els) => { const ms = t * 1e3; let pr = false;
      if (ms >= 2 && ms < 3.5) pr = Math.floor((ms - 2) / 0.17) % 2 === 0; else if (ms >= 3.5 && ms < 8) pr = true; else if (ms >= 8 && ms < 8.6) pr = Math.floor((ms - 8) / 0.15) % 2 === 1;
      els.forEach(e => { if (e.t === "S" && e.key === "SW2") e.v = pr ? 0.05 : 1e9; }); }; }
    else if (k === "tds") { st.pwr = true; ev = (t, els) => els.forEach(e => { if (e.t === "GPIO" && e.key === "TDS_VCC") e.v = t >= 0.5e-3 ? 3.3 : 0; }); }
    else { ev = (t, els) => els.forEach(e => { if (e.t === "V") e.v = t >= 2e-3 ? (e.key === "boost" ? (S.f9v ? 9 : 5.1) : S.vbat) : 0; }); st.pwr = true; }
    const rec = [...new Set([c1, c2, "BUZ_N"])];
    const dtf = k === "buzz" ? (t => t >= 7.999e-3 && t < 8.03e-3 ? 5e-9 : sc.dt) : sc.dt;
    const tr = transient(st, sc.T, dtf, ev, rec, k === "buzz" ? 8e-3 : undefined);
    if (k === "buzz") { lastFlyback = tr.peak.BUZ_N; update(); }
    drawScope(tr, c1, c2, k === "pu");
    $("scInfo").textContent = sc.info + (k === "buzz" ? ` Peak at turn-off: ${tr.peak.BUZ_N.toFixed(1)} V.` : "") + ` (solved in ${(performance.now() - t0).toFixed(0)} ms)`;
  }, 20);
}
function drawScope(tr, c1, c2, withSpice) {
  const dpr = devicePixelRatio || 1, W = scope.clientWidth, H = scope.clientHeight;
  scope.width = W * dpr; scope.height = H * dpr; const g = scope.getContext("2d"); g.scale(dpr, dpr);
  g.fillStyle = "#020708"; g.fillRect(0, 0, W, H);
  const T = tr.t[tr.t.length - 1]; let vmax = 0.5;
  [c1, c2].forEach(c => tr[c].forEach(v => vmax = Math.max(vmax, v)));
  if (withSpice) [c1, c2].forEach(c => { const s = SP[SPNAME[c] || c]; if (s) s.forEach(v => vmax = Math.max(vmax, v)); });
  vmax = Math.ceil(vmax * 1.1 * 2) / 2;
  const L = 38, R = 10, Tp = 10, Bt = 24, X = t => L + (W - L - R) * t / T, Y = v => H - Bt - (H - Bt - Tp) * v / vmax;
  g.strokeStyle = "#1d3a40"; g.lineWidth = 1; g.font = "11px JetBrains Mono, monospace"; g.fillStyle = "#8fb0ad";
  for (let k = 0; k <= 5; k++) { const v = vmax * k / 5, y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.fillText(v.toFixed(1), 4, y + 4); }
  for (let k = 0; k <= 6; k++) { const t = T * k / 6, x = X(t); g.beginPath(); g.moveTo(x, Tp); g.lineTo(x, H - Bt); g.stroke(); g.fillText(t.toFixed(t < 10 ? 1 : 0) + "ms", x - 14, H - 7); }
  const line = (ts, vs, col, dash) => { g.strokeStyle = col; g.lineWidth = dash ? 1.4 : 2; g.setLineDash(dash ? [5, 4] : []); g.beginPath(); vs.forEach((v, k) => { const x = X(ts[k]), y = Y(v); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]); };
  const cols = ["#3fd8c8", "#f4d35e"];
  [c1, c2].forEach((c, j) => { if (withSpice && SP[SPNAME[c] || c]) line(SP.t, SP[SPNAME[c] || c], "#ffffff", true); line(tr.t, tr[c], cols[j], false); });
  g.fillStyle = cols[0]; g.fillText("CH1 " + c1, L + 6, Tp + 12); g.fillStyle = cols[1]; g.fillText("CH2 " + c2, L + 6, Tp + 26);
  if (withSpice) { g.fillStyle = "#fff"; g.fillText("--- ngspice", L + 6, Tp + 40); }
}

/* ================= wiring the UI ================= */
const ctl = ["pwr", "tdson", "auto", "spi", "uart", "fR2", "fSwap", "fD1", "f9v", "fShort", "fR8"];
function labels() { $("vbatL").textContent = S.vbat.toFixed(2) + " V"; $("phL").textContent = S.ph.toFixed(2); $("ntuL").textContent = S.ntu + " NTU"; $("tdsL").textContent = S.tds + " ppm"; }
function syncUI() { ctl.forEach(k => $(k).checked = !!S[k]); ["vbat", "ph", "ntu", "tds"].forEach(k => $(k).value = S[k]); $("jw").value = S.jw; labels(); }
ctl.forEach(k => $(k).addEventListener("change", e => { S[k] = e.target.checked; if (k === "fD1") lastFlyback = null; update(); }));
["vbat", "ph", "ntu", "tds"].forEach(k => $(k).addEventListener("input", e => { S[k] = +e.target.value; labels(); update(); }));
$("jw").innerHTML = '<option value="">none (all 29 fitted)</option>' + JUMPERS.map(j => `<option value="${j.jw}">${j.jw} — ${esc(j.net)} (${Math.hypot(j.x2 - j.x1, j.y2 - j.y1).toFixed(1)} mm)</option>`).join("");
$("jw").addEventListener("change", e => { S.jw = e.target.value; update(); });
const bz = $("buzzBtn"); const bOn = () => { S.buzz = true; bz.classList.add("hot"); update(); }, bOff = () => { if (!S.buzz) return; S.buzz = false; bz.classList.remove("hot"); update(); };
bz.addEventListener("pointerdown", bOn); ["pointerup", "pointerleave", "pointercancel"].forEach(ev => bz.addEventListener(ev, bOff));
bz.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); bOn(); } }); bz.addEventListener("keyup", bOff);
$("resetBtn").addEventListener("click", () => { S = JSON.parse(JSON.stringify(S0)); probe.red = probe.black = null; selItem = null; lastFlyback = null; syncUI(); update(); });
document.querySelectorAll("#tabs button").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll("#tabs button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".pane").forEach(p => p.classList.toggle("on", p.id === "p-" + b.dataset.t));
  if (b.dataset.t === "scope" && !scope.dataset.ran) { scope.dataset.ran = 1; runScope(); }
}));
document.querySelectorAll("#viewSeg button").forEach(b => b.addEventListener("click", () => { view = b.dataset.v; document.querySelectorAll("#viewSeg button").forEach(x => x.classList.toggle("on", x === b)); paint(); }));
document.querySelectorAll("#sideSeg button").forEach(b => b.addEventListener("click", () => { side = b.dataset.s; document.querySelectorAll("#sideSeg button").forEach(x => x.classList.toggle("on", x === b)); paint(); }));
$("tftBtn").addEventListener("click", e => { tftOn = !tftOn; e.currentTarget.classList.toggle("on", tftOn); e.currentTarget.setAttribute("aria-pressed", tftOn); paint(); });
$("flowBtn").addEventListener("click", e => { flowOn = !flowOn; e.currentTarget.classList.toggle("on", flowOn); e.currentTarget.setAttribute("aria-pressed", flowOn); paint(); });
$("probeBtn").addEventListener("click", e => { probe.on = !probe.on; e.currentTarget.classList.toggle("on", probe.on); e.currentTarget.setAttribute("aria-pressed", probe.on); if (probe.on) document.querySelector('#tabs button[data-t="meter"]').click(); });
$("blackBtn").addEventListener("click", () => { probe.nextBlack = true; probe.on = true; $("probeBtn").classList.add("on"); });
$("gndBtn").addEventListener("click", () => { probe.black = null; showMeter(); paint(); });
const NETSEL = NETS.filter(n => n !== "GND");
["ch1", "ch2"].forEach(id => $(id).innerHTML = NETSEL.map(n => `<option>${esc(n)}</option>`).join(""));
$("sc").addEventListener("change", () => { const c = SCN[$("sc").value].ch; $("ch1").value = c[0]; $("ch2").value = c[1]; runScope(); });
$("runBtn").addEventListener("click", runScope);
["ch1", "ch2"].forEach(id => $(id).addEventListener("change", runScope));
$("ch1").value = "+5V"; $("ch2").value = "VBAT_ADC";

// board interaction
const tip = $("tip"), box = document.querySelector(".boardbox");
function itemAt(ev) { const t = ev.target.closest("[data-i]"); return t ? +t.dataset.i : null; }
svg.addEventListener("pointermove", ev => {
  const r = box.getBoundingClientRect();
  let i = itemAt(ev); if (!SOL) return;
  if (i === null) { const g = ev.target.closest("[data-ref]"); if (!g) { tip.style.display = "none"; return; }
    const pr = partRows(g.dataset.ref); tip.textContent = pr.title + "\n" + pr.rows.slice(0, 5).map(([a, b]) => a + ": " + b).join("\n");
    tip.style.whiteSpace = "pre"; tip.style.display = "block"; tip.style.left = Math.min(r.width - 260, ev.clientX - r.left + 14) + "px"; tip.style.top = (ev.clientY - r.top + 14) + "px"; return; }
  tip.textContent = `${label(i)}\n${itemNet[i] || "—"}  ${fmtV(itemV(i))}` + (itemKind[i] === "trk" ? `\n${fmtI(SOL.trkI[i] || 0)}` : itemKind[i] === "pad" && Math.abs(SOL.padI[i]) > 1e-6 ? `\n${fmtI(SOL.padI[i])} into part` : "");
  tip.style.whiteSpace = "pre"; tip.style.display = "block";
  tip.style.left = Math.min(r.width - 200, ev.clientX - r.left + 14) + "px"; tip.style.top = (ev.clientY - r.top + 14) + "px";
});
svg.addEventListener("pointerleave", () => tip.style.display = "none");
svg.addEventListener("click", ev => {
  if (ev.target.closest("[data-pwr]")) { S.pwr = !S.pwr; $("pwr").checked = S.pwr; update(); return; }
  const i = itemAt(ev);
  if (i === null) { const g = ev.target.closest("[data-ref]"); if (g) { showPart(g.dataset.ref); selItem = null; paint(); } return; }
  selPart = null;
  if (probe.on) { if (probe.nextBlack || ev.shiftKey) { probe.black = i; probe.nextBlack = false; } else probe.red = i; showMeter(); }
  selItem = i; showSel(); paint();
});
svg.addEventListener("pointerdown", ev => { const g = ev.target.closest("[data-sw]"); if (!g) return; S.pressed[g.dataset.sw] = true; update(); const up = () => { S.pressed[g.dataset.sw] = false; update(); removeEventListener("pointerup", up); }; addEventListener("pointerup", up); });

// auto measure cycle: TDS board on 600 ms of every 1500 ms
let cyc = 0;
setInterval(() => { if (!S.auto) return; cyc = (cyc + 1) % 15; const on = cyc >= 9; if (on !== S.tdson) { S.tdson = on; $("tdson").checked = on; update(); } }, 100);

/* ================= start ================= */
syncUI(); update();
}
