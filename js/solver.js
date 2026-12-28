// Circuit model and solver. No page elements are used here, so it also runs in Node (see tests/).

/* ================= connectivity ================= */
const PADS = BOARD.pads, TRK = BOARD.tracks, VIAS = BOARD.vias, NI = BOARD.nitems;
const itemNet = new Array(NI), itemKind = new Array(NI), itemObj = new Array(NI);
PADS.forEach(p => { itemNet[p.i] = p.net; itemKind[p.i] = "pad"; itemObj[p.i] = p; });
TRK.forEach(t => { itemNet[t.i] = t.net; itemKind[t.i] = "trk"; itemObj[t.i] = t; });
VIAS.forEach(v => { itemNet[v.i] = v.net; itemKind[v.i] = "via"; itemObj[v.i] = v; });
const padOf = {}; PADS.forEach(p => { const k = p.ref + "." + p.num; if (!(k in padOf)) padOf[k] = p.i; });
const ADJ = Array.from({ length: NI }, () => []);
BOARD.edges.forEach(([a, b]) => { ADJ[a].push(b); ADJ[b].push(a); });
const JUMPERS = TRK.filter(t => t.l === "F").sort((a, b) => (+a.jw.slice(2)) - (+b.jw.slice(2)));
const NETS = [...new Set(PADS.map(p => p.net).filter(n => n))].sort();

function islands(removed) {
  const par = Array.from({ length: NI }, (_, i) => i);
  const f = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  BOARD.edges.forEach(([a, b]) => { if (removed.has(a) || removed.has(b)) return; par[f(a)] = f(b); });
  // the GND pour joins all GND copper, except pads a missing GND jumper cuts off (pre-computed from the real pour shapes)
  let cut = []; for (const j of JUMPERS) if (removed.has(j.i) && GNDISL[j.jw]) cut = GNDISL[j.jw].map(k => padOf[k]);
  const cutRoots = new Set(cut.map(f));
  let g0 = padOf["J9.3"], c0 = cut.length ? cut[0] : -1;
  for (let i = 0; i < NI; i++) if (itemNet[i] === "GND") { if (cutRoots.has(f(i))) par[f(i)] = f(c0); else par[f(i)] = f(g0); }
  const root = new Int32Array(NI); for (let i = 0; i < NI; i++) root[i] = f(i);
  return { root, gnd: f(g0) };
}

/* ================= state ================= */
const S0 = { pwr: true, vbat: 3.9, ph: 7.0, ntu: 5, tds: 300, tdson: false, auto: true, spi: true, uart: false, buzz: false,
  pressed: {}, jw: "", fR2: false, fSwap: false, fD1: false, f9v: false, fShort: false, fR8: false };
let S = JSON.parse(JSON.stringify(S0));
let probe = { red: null, black: null, nextBlack: false, on: false }, view = "volt", side = "top", flowOn = true, selItem = null;

/* sensor physics -> board output voltages (same formulas as the firmware, inverted) */
const vPh = ph => Math.max(0, ph / 3.5);
function vTurb(n) { n = Math.min(3000, Math.max(0, n)); const d = 5742.3 ** 2 - 4 * 1120.4 * (4352.9 + n); return Math.min(4.5, (5742.3 + Math.sqrt(Math.max(0, d))) / (2 * 1120.4)); }
const tdsPoly = cv => (133.42 * cv ** 3 - 255.86 * cv * cv + 857.39 * cv) * 0.5;
function vTds(ppm) { let lo = 0, hi = 3; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; tdsPoly(m) < ppm ? lo = m : hi = m; } return Math.min(2.3, lo); }

/* ================= netlist build ================= */
function build(st, timeFn) {
  const removed = new Set(); if (st.jw) { const j = JUMPERS.find(x => x.jw === st.jw); if (j) removed.add(j.i); }
  const isl = islands(removed);
  const nodeOfRoot = new Map(); let n = 0;
  const node = (ref, num) => {
    if (ref.startsWith("_")) { const k = "int:" + ref; if (!nodeOfRoot.has(k)) nodeOfRoot.set(k, n++); return nodeOfRoot.get(k); }
    const it = padOf[ref + "." + num]; if (it === undefined) throw new Error("no pad " + ref + "." + num);
    const r = isl.root[it]; if (r === isl.gnd) return -1;
    if (!nodeOfRoot.has(r)) nodeOfRoot.set(r, n++); return nodeOfRoot.get(r);
  };
  const els = [];
  for (const e of CIR) {
    const d = { ...e, nd: e.p.map(p => node(p[0], p[1])), pad: e.p.map(p => p[0].startsWith("_") ? -1 : padOf[p[0] + "." + p[1]]) };
    if (e.n === "R2" && st.fR2) continue;
    if (st.fSwap && e.n === "R1") d.v = 20e3;
    if (st.fSwap && e.n === "R2") d.v = 10e3;
    if (e.n === "R8" && st.fR8) d.v = 15e3;
    if (e.n === "D1" && st.fD1) continue;
    if (e.t === "D") { d.nk = n++; }                         // internal node for series resistance
    if (e.t === "V") { if (!st.pwr) continue; d.v = e.key === "boost" ? (st.f9v ? 9.0 : 5.1) : st.vbat; }
    if (e.t === "GPIO") {
      const k = e.key; d.v = k === "TDS_VCC" ? (st.tdson ? 3.3 : 0) : k === "BUZZ" ? (st.buzz ? 3.3 : 0) : (k === "MOSI" || k === "SCK") ? (st.spi ? 1.65 : 0) : 3.3;
    }
    if (e.t === "E") {
      if (e.key === "vph") d.g = vPh(st.ph) / 5.1; else if (e.key === "vturb") d.g = vTurb(st.ntu) / 5.1; else if (e.key === "vtds") d.g = vTds(st.tds) / 3.3;
      else if (e.key === "uart" && !st.uart) continue;
    }
    if (e.t === "LOAD" && e.key === "uart" && !st.uart) continue;
    if (e.t === "S") d.v = st.pressed[e.key] ? 0.05 : 1e9;
    els.push(d);
  }
  if (st.fShort) { const a = node("U1", "10"); els.push({ t: "R", n: "SHORT", v: 0.2, nd: [a, -1], pad: [padOf["U1.10"], -1] }); }
  if (timeFn) els.forEach(timeFn);
  return { els, n, isl, nodeOfRoot };
}

/* ================= solver (MNA + Newton, backward Euler) ================= */
const VT = 0.025852;
function pnjlim(vn, vo, vt, vcrit) {           // SPICE-style junction voltage limiting
  if (vo === undefined) vo = 0;
  if (vn > vcrit && Math.abs(vn - vo) > 2 * vt) {
    if (vo > 0) { const arg = 1 + (vn - vo) / vt; vn = arg > 0 ? vo + vt * Math.log(arg) : vcrit; }
    else vn = vt * Math.log(vn / vt);
  }
  return vn;
}
function solve(sys, tr, xPrev, guess) {
  const { els, n } = sys, N = n;
  let x = guess ? Float64Array.from(guess) : new Float64Array(N);
  const G = new Float64Array(N * N), I = new Float64Array(N);
  const V = k => k < 0 ? 0 : x[k];
  const aG = (a, b, g) => { if (a >= 0) G[a * N + a] += g; if (b >= 0) G[b * N + b] += g; if (a >= 0 && b >= 0) { G[a * N + b] -= g; G[b * N + a] -= g; } };
  const aI = (a, i) => { if (a >= 0) I[a] += i; };
  const aM = (r, c, g) => { if (r >= 0 && c >= 0) G[r * N + c] += g; };
  for (let it = 0; it < 120; it++) {
    G.fill(0); I.fill(0);
    for (let k = 0; k < N; k++) G[k * N + k] += 1e-12;
    for (const e of els) {
      const [a, b, c, d] = e.nd;
      switch (e.t) {
        case "R": case "S": aG(a, b, 1 / e.v); break;
        case "C": if (tr) { const g = e.v / tr.dt, vp = (a < 0 ? 0 : xPrev[a]) - (b < 0 ? 0 : xPrev[b]); aG(a, b, g); aI(a, g * vp); aI(b, -g * vp); } break;
        case "L": if (tr) { const g = tr.dt / e.v; aG(a, b, g); aI(a, -e.ip); aI(b, e.ip); } else aG(a, b, 1e4); break;
        case "V": aG(a, b, 1 / e.r); aI(a, e.v / e.r); aI(b, -e.v / e.r); break;
        case "GPIO": {
          const sup = e.sn, vs = V(sup) - V(b);
          aG(a, b, 1 / e.r);
          if (e.v > 0 && vs < e.v) { const gm = 1 / e.r; if (vs > 0) { aM(a, sup, -gm); aM(a, b, gm); aM(b, sup, gm); aM(b, b, -gm); } }
          else { aI(a, e.v / e.r); aI(b, -e.v / e.r); }
          break;
        }
        case "LDO": {
          const [i_, o, g_] = e.nd, vin = V(i_) - V(g_), vo = vin - e.drop;
          aG(o, g_, 1 / e.r);
          if (vo >= e.vmax) { aI(o, e.vmax / e.r); aI(g_, -e.vmax / e.r); }
          else if (vo > 0) { const gm = 1 / e.r; aM(o, i_, -gm); aM(o, g_, gm); aM(g_, i_, gm); aM(g_, g_, -gm); aI(o, -e.drop / e.r); aI(g_, e.drop / e.r); }
          break;
        }
        case "E": { const gm = e.g / e.r; aG(a, b, 1 / e.r); aM(a, c, -gm); aM(a, d, gm); aM(b, c, gm); aM(b, d, -gm); break; }
        case "LOAD": {
          const v = V(a) - V(b);
          if (v >= e.vn) { aI(a, -e.i); aI(b, e.i); } else if (v > 0) aG(a, b, e.i / e.vn); else aG(a, b, 1e-9);
          break;
        }
        case "D": {
          const k = e.nk, nvt = e.N * VT; let vd = V(a) - V(k);
          const vcrit = nvt * Math.log(nvt / (Math.SQRT2 * e.Is));
          vd = pnjlim(vd, e.vd, nvt, vcrit); e.vd = vd;
          const ex = Math.exp(vd / nvt), id = e.Is * (ex - 1), gd = e.Is / nvt * ex + 1e-12;
          aG(a, k, gd); aI(a, -(id - gd * vd)); aI(k, id - gd * vd);
          aG(k, b, 1 / e.rs); break;
        }
        case "Z": {     // C-E avalanche: current a->b when V(a,b) > bv
          const nvt = VT, vcz = nvt * Math.log(nvt / (Math.SQRT2 * e.Is));
          let v = pnjlim(V(a) - V(b) - e.bv, e.vz, nvt, vcz); e.vz = v;
          const ex = Math.exp(v / nvt), id = e.Is * ex, gd = e.Is / nvt * ex + 1e-15;
          aG(a, b, gd); aI(a, -(id - gd * (v + e.bv))); aI(b, id - gd * (v + e.bv)); break;
        }
        case "Q": {
          const [C, B, Em] = e.nd;
          let vbe = V(B) - V(Em), vbc = V(B) - V(C);
          const vcrit = VT * Math.log(VT / (Math.SQRT2 * e.Is));
          const lim = (vn, vo) => pnjlim(vn, vo, VT, vcrit);
          vbe = lim(vbe, e.vbe); vbc = lim(vbc, e.vbc); e.vbe = vbe; e.vbc = vbc;
          const ef = Math.exp(vbe / VT), er = Math.exp(vbc / VT);
          const If = e.Is * (ef - 1), Ir = e.Is * (er - 1), gf = e.Is / VT * ef, gr = e.Is / VT * er;
          const Ic = If - Ir - Ir / e.Br, Ib = If / e.Bf + Ir / e.Br;
          const dIc_be = gf, dIc_bc = -(gr + gr / e.Br), dIb_be = gf / e.Bf, dIb_bc = gr / e.Br;
          const J = { C: { B: dIc_be + dIc_bc, E: -dIc_be, C: -dIc_bc }, B: { B: dIb_be + dIb_bc, E: -dIb_be, C: -dIb_bc } };
          J.E = { B: -(J.C.B + J.B.B), E: -(J.C.E + J.B.E), C: -(J.C.C + J.B.C) };
          const cur = { C: Ic, B: Ib, E: -(Ic + Ib) }, nd = { C, B, E: Em }, v0 = { C: V(C), B: V(B), E: V(Em) };
          // linearize with the limited junction voltages
          v0.B = V(B); const vb0 = v0.B; v0.E = vb0 - vbe; v0.C = vb0 - vbc;
          for (const t of ["C", "B", "E"]) {
            let lin = cur[t];
            for (const s of ["C", "B", "E"]) { aM(nd[t], nd[s], J[t][s]); lin -= J[t][s] * v0[s]; }
            aI(nd[t], -lin);
          }
          break;
        }
      }
    }
    // solve G x = I (partial pivot)
    const A = G, bvec = I, xn = new Float64Array(N);
    const piv = Int32Array.from({ length: N }, (_, i) => i);
    for (let k = 0; k < N; k++) {
      let m = k, mv = Math.abs(A[k * N + k]);
      for (let r = k + 1; r < N; r++) { const v = Math.abs(A[r * N + k]); if (v > mv) { mv = v; m = r; } }
      if (m !== k) { for (let c = 0; c < N; c++) { const t = A[k * N + c]; A[k * N + c] = A[m * N + c]; A[m * N + c] = t; } const t = bvec[k]; bvec[k] = bvec[m]; bvec[m] = t; }
      const p = A[k * N + k] || 1e-30;
      for (let r = k + 1; r < N; r++) { const f = A[r * N + k] / p; if (!f) continue; for (let c = k; c < N; c++) A[r * N + c] -= f * A[k * N + c]; bvec[r] -= f * bvec[k]; }
    }
    for (let k = N - 1; k >= 0; k--) { let s = bvec[k]; for (let c = k + 1; c < N; c++) s -= A[k * N + c] * xn[c]; xn[k] = s / (A[k * N + k] || 1e-30); }
    let dmax = 0; for (let k = 0; k < N; k++) dmax = Math.max(dmax, Math.abs(xn[k] - x[k]));
    x = xn;
    if (dmax < 1e-7 && it > 0) return x;
  }
  return x;
}
function attachSup(sys) {   // resolve GPIO supply node (U1 pin 1)
  const it = padOf["U1.1"], r = sys.isl.root[it];
  const sn = r === sys.isl.gnd ? -1 : sys.nodeOfRoot.get(r);
  sys.els.forEach(e => { if (e.t === "GPIO") e.sn = sn; if (e.t === "L") e.ip = 0; });
}
function dcSolve(st) {
  const sys = build(st); attachSup(sys);
  let x = solve(sys, null, null, null);
  return { sys, x };
}

/* element terminal currents (into the element from each node) */
function elCurrents(e, Vn, tr) {
  const V = k => k < 0 ? 0 : Vn[k], [a, b, c, d] = e.nd;
  switch (e.t) {
    case "R": case "S": { const i = (V(a) - V(b)) / e.v; return [i, -i]; }
    case "V": { const i = (V(a) - V(b) - e.v) / e.r; return [i, -i]; }
    case "GPIO": { const vs = Math.max(0, Math.min(e.v, V(e.sn) - V(b))); const i = (V(a) - V(b) - vs) / e.r; return [i, -i]; }
    case "LDO": { const vo = Math.max(0, Math.min(e.vmax, V(a) - V(c) - e.drop)); const i = (V(b) - V(c) - vo) / e.r; return [0, i, -i]; }
    case "E": { const i = (V(a) - V(b) - e.g * (V(c) - V(d))) / e.r; return [i, -i, 0, 0]; }
    case "LOAD": { const v = V(a) - V(b), i = v >= e.vn ? e.i : v > 0 ? e.i * v / e.vn : 0; return [i, -i]; }
    case "D": { const i = (V(e.nk) - V(b)) / e.rs; return [i, -i]; }
    case "Q": { const vbe = V(b) - V(c), vbc = V(b) - V(a); const If = e.Is * (Math.exp(Math.min(vbe, 0.95) / VT) - 1), Ir = e.Is * (Math.exp(Math.min(vbc, 0.95) / VT) - 1);
      const Ic = If - Ir - Ir / e.Br, Ib = If / e.Bf + Ir / e.Br; return [Ic, Ib, -(Ic + Ib)]; }
    case "C": return [0, 0];
    case "Z": { const i = e.Is * Math.exp(Math.min(1.2, V(a) - V(b) - e.bv) / VT); return [i, -i]; }
    case "L": { const i = e.ip || 0; return [i, -i]; }
  }
  return e.nd.map(() => 0);
}

/* ================= transient ================= */
function transient(st, T, dt, events, rec, peakFrom) {
  const dtf = typeof dt === "function" ? dt : () => dt;
  const base = JSON.parse(JSON.stringify(st));
  const sys = build(base); attachSup(sys);
  const N = sys.n; let x = new Float64Array(N);
  const out = { t: [] }; rec.forEach(r => out[r] = []);
  const nodeOfNet = net => { const p = PADS.find(q => q.net === net); if (!p) return -1; const r = sys.isl.root[p.i]; return r === sys.isl.gnd ? -1 : sys.nodeOfRoot.get(r); };
  const recN = rec.map(nodeOfNet);
  out.peak = {}; rec.forEach(r => out.peak[r] = -1e9);
  let lastRec = -1;
  for (let t = 0, k = 0; t <= T + 1e-12; k++) {
    const dt = dtf(t); t += dt;
    events(t, sys.els);
    const xn = solve(sys, { dt }, x, x);
    sys.els.forEach(e => { if (e.t === "L") { const V = q => q < 0 ? 0 : xn[q]; e.ip = e.ip + dt / e.v * (V(e.nd[0]) - V(e.nd[1])); } });
    x = xn;
    if (peakFrom !== undefined && t >= peakFrom) recN.forEach((nn, j) => { const v = nn < 0 ? 0 : x[nn]; if (v > out.peak[rec[j]]) out.peak[rec[j]] = v; });
    if (t - lastRec >= T / 700 || dt < T / 2000 && t - lastRec >= dt * 25) { lastRec = t; out.t.push(t * 1e3); recN.forEach((nn, j) => out[rec[j]].push(nn < 0 ? 0 : x[nn])); }
  }
  return out;
}
const SPNAME = { "+5V": "P5V", "+3V3": "P3V3" };
function puEvents(sc) {   // identical stimulus to the SPICE deck
  return (t, els) => {
    for (const e of els) {
      if (e.n === "BOOST") e.v = t < 0.5e-3 ? 0 : t < 1.5e-3 ? 5.1 * (t - 0.5e-3) / 1e-3 : 5.1;
      if (e.n === "BATT") e.v = t < 0.5e-3 ? 0 : t < 0.51e-3 ? 3.9 * (t - 0.5e-3) / 1e-5 : 3.9;
      if (e.t === "GPIO") { if (e.key === "TDS_VCC") e.v = t >= 5e-3 ? 3.3 : 0; else if (e.key === "BUZZ") e.v = (t >= 8e-3 && t < 11e-3) ? 3.3 : 0; else if (e.key === "MOSI" || e.key === "SCK") e.v = 0; else e.v = 3.3; }
      if (e.t === "E") { if (e.key === "vph") e.g = 2.0 / 5.1; if (e.key === "vturb") e.g = 4.1 / 5.1; if (e.key === "vtds") e.g = 0.6 / 3.3; }
    }
  };
}
const PU_STATE = { ...S0, pwr: true, vbat: 3.9, tdson: false, spi: false, uart: true, buzz: false, pressed: {} };
