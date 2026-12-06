/* Brake Design Studio - calculation engine
 * Based on: Barakat, M., "ASURT Formula Student Brake Design", SAE 2014-01-2487,
 * the ASURT 2014 Simulink model, and Limpert, "Brake Design and Safety" (2nd ed.).
 * All internal units SI (m, kg, N, Pa, s). UI units converted in toSI().
 */
(function (root) {
  'use strict';
  const g = 9.81;
  const PI = Math.PI;

  // ---------------------------------------------------------------- presets
  // UI units: mm, bar, kg, N, %, m (lines), GPa, etc.
  const BASE = {
    meta: { name: 'Untitled car', notes: '' },
    vehicle: {
      mass: 280, wdF: 47, hcg: 280, wheelbase: 1550, trackF: 1220, trackR: 1180,
      tyreR: 228, muPeak: 1.6, sPeak: 0.10, muLock: 1.35,
      CdA: 1.30, ClA: 3.50, aeroBalF: 45, rho: 1.225, crr: 0.015,
      unsprungF: 28, unsprungR: 30, hUnsprung: 228, rcF: 40, rcR: 60,
      rollKF: 650, rollKR: 550,
      Jhub: 0.12, Jring: 0.20, Kt: 19438, Ct: 4
    },
    pedal: {
      ratio: 4.5, bias: 56, mcF: 15.9, mcR: 17.8, mcStroke: 28.6, freePlay: 1.5,
      pedalTravelMax: 110, driverForce: 500, layout: 'FR',
      biasBarLen: 63.5, threadPitch: 1.0,
      propValve: false, propKnee: 25, propRatio: 0.57,
      lrBiasF: 1.0, lrBiasR: 1.0, ratedPressure: 140
    },
    brakesF: {
      type: 'fixed', pistons: 2, pistonD: 25.4, padMu: 0.45, rotorOD: 220, padH: 30,
      rotorMass: 0.75, rotorC: 460, clearance: 0.25, Kc: 0.03
    },
    brakesR: {
      type: 'fixed', pistons: 1, pistonD: 25.4, padMu: 0.45, rotorOD: 190, padH: 28,
      rotorMass: 0.55, rotorC: 460, clearance: 0.30, Kc: 0.025
    },
    hydraulics: {
      lineLenF: 1.6, lineLenR: 2.4, lineID: 3.2, lineOD: 4.75, lineE: 200,
      hosesF: 2, hoseLenF: 0.45, hosesR: 2, hoseLenR: 0.40, hoseExp: 0.5,
      Kmc: 0.015, fluidK: 1.7, airPct: 0.5, Tamb: 20, Top: 60, padCs: 18.6
    },
    sim: {
      v0: 80, profile: 'step', Fmax: 500, tRise: 0.15, tau: 0.02, tEnd: 6,
      tyreModel: 'slip', ay: 0, failed: [], torsional: true,
      lugre: { s0: 180, s1: 0.5, s2: 0.002, vs: 6, L: 0.15 },
      custom: '0,0\n0.1,300\n0.3,450\n2,500'
    },
    corner: { ay: 1.2, radius: 15, speed: 50, Fpedal: 300 },
    thermal: { laps: 22, lapTime: 75, stopsPerLap: 5, vHi: 85, vLo: 40, hConv: 60, areaF: 0.065, areaR: 0.050, Tstart: 30, padMax: 600 }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(dst, src) {
    for (const k in src) {
      if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k])) { dst[k] = dst[k] || {}; merge(dst[k], src[k]); }
      else dst[k] = src[k];
    }
    return dst;
  }

  const PRESETS = {
    'fs-ev': { label: 'Formula Student EV, 10 in wheels', data: clone(BASE) },
    'fs-cv': {
      label: 'Formula Student CV, 13 in wheels', data: merge(clone(BASE), {
        meta: { name: 'FS CV' },
        vehicle: { mass: 265, wdF: 46, hcg: 300, wheelbase: 1560, tyreR: 258, muPeak: 1.55, muLock: 1.30, CdA: 1.2, ClA: 3.0, Jhub: 0.16, Jring: 0.28 },
        pedal: { ratio: 4.8, bias: 58, mcF: 15.9, mcR: 17.8 },
        brakesF: { rotorOD: 240 }, brakesR: { rotorOD: 210 }
      })
    },
    'asurt14': {
      label: 'ASURT 14 reference car', data: merge(clone(BASE), {
        meta: { name: 'ASURT 14', notes: 'ASU Racing Team 2014 car. Hose geometry, frontal area and line bore corrected.' },
        vehicle: { mass: 320, wdF: 40, hcg: 180, wheelbase: 1525, trackF: 1200, trackR: 1100, tyreR: 260, muPeak: 0.9, sPeak: 0.15, muLock: 0.7, CdA: 0.374, ClA: 0, aeroBalF: 50, unsprungF: 14.3, unsprungR: 20.4, hUnsprung: 272.6, rcF: 94.4, rcR: 112.6, rollKF: 280.87, rollKR: 222.79, Jhub: 0.093, Jring: 1.0, Kt: 19438, Ct: 4 },
        pedal: { ratio: 5, bias: 64, mcF: 23.8, mcR: 19.05, mcStroke: 32, freePlay: 2, pedalTravelMax: 90, driverForce: 445, layout: '4C' },
        brakesF: { type: 'fixed', pistons: 2, pistonD: 28, padMu: 0.47, rotorOD: 220, padH: 44, clearance: 0.26, Kc: 0.13 },
        brakesR: { type: 'floating', pistons: 2, pistonD: 25, padMu: 0.47, rotorOD: 220, padH: 44, clearance: 0.38, Kc: 0.12 },
        hydraulics: { lineLenF: 2.0, lineLenR: 2.5, lineID: 3.38, lineOD: 4.75, lineE: 206, hosesF: 2, hoseLenF: 0.4, hosesR: 2, hoseLenR: 0.3, Kmc: 0.019, fluidK: 2.3, airPct: 3, Tamb: 21, Top: 27 },
        sim: { v0: 63, Fmax: 445 }
      })
    }
  };

  // ---------------------------------------------------------------- units
  function toSI(p) {
    const v = p.vehicle, pd = p.pedal, h = p.hydraulics;
    const m = v.mass;
    const L = v.wheelbase / 1000;
    const caliper = (b) => {
      const Aside = b.pistons * PI * Math.pow(b.pistonD / 1000, 2) / 4; // m², per pad side
      const reff = (b.rotorOD / 2 - b.padH / 2) / 1000;
      return {
        type: b.type, Aside, reff, mu: b.padMu, clearance: b.clearance / 1000,
        rotorMass: b.rotorMass, rotorC: b.rotorC,
        Kc: b.Kc * 1e-6 / 1e6 // cm³/MPa -> m³/Pa
      };
    };
    return {
      m, W: m * g, L, psiF: v.wdF / 100, h: v.hcg / 1000, tF: v.trackF / 1000, tR: v.trackR / 1000,
      R: v.tyreR / 1000, muPeak: v.muPeak, sPeak: v.sPeak, muLock: v.muLock,
      CdA: v.CdA, ClA: v.ClA, aeroF: v.aeroBalF / 100, rho: v.rho, crr: v.crr,
      muF: v.unsprungF, muR: v.unsprungR, hu: v.hUnsprung / 1000, rcF: v.rcF / 1000, rcR: v.rcR / 1000,
      KphiF: v.rollKF * 180 / PI, KphiR: v.rollKR * 180 / PI,
      Jhub: v.Jhub, Jring: v.Jring, Kt: v.Kt, Ct: v.Ct,
      LP: pd.ratio, phi: pd.bias / 100,
      AmcF: PI * Math.pow(pd.mcF / 1000, 2) / 4, AmcR: PI * Math.pow(pd.mcR / 1000, 2) / 4,
      mcStroke: pd.mcStroke / 1000, Lo: pd.freePlay / 1000, travelMax: pd.pedalTravelMax / 1000,
      Fdriver: pd.driverForce, layout: pd.layout,
      prop: pd.propValve, propKnee: pd.propKnee * 1e5, propRatio: pd.propRatio,
      lrF: pd.lrBiasF, lrR: pd.lrBiasR, Prated: pd.ratedPressure * 1e5,
      cF: caliper(p.brakesF), cR: caliper(p.brakesR),
      hyd: {
        lineLenF: h.lineLenF, lineLenR: h.lineLenR, lineID: h.lineID / 1000, lineOD: h.lineOD / 1000, lineE: h.lineE * 1e9,
        hosesF: h.hosesF, hoseLenF: h.hoseLenF, hosesR: h.hosesR, hoseLenR: h.hoseLenR,
        hoseExp: h.hoseExp * 1e-6 / 1e7, // cm³/(m·100bar) -> m³/(m·Pa)
        Kmc: h.Kmc * 1e-6 / 1e6, // cm³/MPa -> m³/Pa
        fluidK: h.fluidK * 1e9, air: h.airPct / 100, Tamb: h.Tamb + 273.15, Top: h.Top + 273.15,
        Cs: h.padCs * 1e-6 / 1e6 // µm/MPa -> m/Pa
      }
    };
  }

  // ---------------------------------------------------------------- hydraulics (static)
  // Line pressures for a given pedal force (Eq. 1-2 of the paper + bias bar + valve)
  function pressures(S, Fp) {
    const Fpush = Fp * S.LP;
    const PF = S.phi * Fpush / S.AmcF;
    let PRin = (1 - S.phi) * Fpush / S.AmcR;
    let PR = PRin;
    if (S.prop && PRin > S.propKnee) PR = S.propKnee + (PRin - S.propKnee) * S.propRatio;
    return { Fpush, PF, PR, PRin };
  }
  // torque per wheel (Eq. 3-5): two friction faces
  function torque(c, P) { return 2 * c.mu * P * c.Aside * c.reff; }

  function aero(S, v) {
    const q = 0.5 * S.rho * v * v;
    return { drag: q * S.CdA, down: q * S.ClA, downF: q * S.ClA * S.aeroF, downR: q * S.ClA * (1 - S.aeroF) };
  }

  // axle normal loads for a decel ax (m/s²) at speed v
  function axleLoads(S, ax, v) {
    const a = aero(S, v || 0);
    const dW = S.m * ax * S.h / S.L;
    return { NF: S.W * S.psiF + dW + a.downF, NR: S.W * (1 - S.psiF) - dW + a.downR };
  }

  // brake gains (N of tyre force per N pedal) - linear part
  function gains(S) {
    const kF = 2 * torque(S.cF, S.phi * S.LP / S.AmcF) / S.R;
    const kR = 2 * torque(S.cR, (1 - S.phi) * S.LP / S.AmcR) / S.R;
    return { kF, kR, D: kF / (kF + kR) };
  }

  function axleForces(S, Fp) {
    const P = pressures(S, Fp);
    const FF = 2 * torque(S.cF, P.PF) / S.R;
    const FR = 2 * torque(S.cR, P.PR) / S.R;
    return { FF, FR, P };
  }

  // Quasi-static braking sweep with lock-up (iterative; Fig. 2 of the paper)
  function staticSweep(S, v, opts) {
    opts = opts || {};
    const mu = opts.mu != null ? opts.mu : S.muPeak;
    const muL = opts.muLock != null ? opts.muLock : S.muLock;
    const Fmax = opts.Fmax || 1000, n = opts.n || 201;
    const A = aero(S, v || 0);
    const res = []; let lockF = null, lockR = null;
    for (let i = 0; i < n; i++) {
      const Fp = Fmax * i / (n - 1);
      const f = axleForces(S, Fp);
      let ax = (f.FF + f.FR + A.drag) / S.m, fL = false, rL = false, FFa = f.FF, FRa = f.FR;
      for (let it = 0; it < 60; it++) {
        const N = axleLoads(S, ax, v);
        fL = f.FF > mu * N.NF; rL = f.FR > mu * N.NR;
        FFa = fL ? muL * N.NF : f.FF; FRa = rL ? muL * N.NR : f.FR;
        const axn = (FFa + FRa + A.drag + S.crr * S.W) / S.m;
        if (Math.abs(axn - ax) < 1e-6) { ax = axn; break; }
        ax = 0.5 * ax + 0.5 * axn;
      }
      if (fL && lockF == null) lockF = Fp;
      if (rL && lockR == null) lockR = Fp;
      res.push({ Fp, PF: f.P.PF, PR: f.P.PR, FF: FFa, FR: FRa, ax, fL, rL });
    }
    return { pts: res, lockF, lockR };
  }

  // analytic pedal force for lock of each axle at friction mu (no aero drag term in decel, conservative)
  function lockForces(S, mu, v) {
    v = v || 0;
    const A = aero(S, v);
    const solve = (axle) => {
      // bisection on Fp
      let lo = 0, hi = 5000;
      const over = (Fp) => {
        const f = axleForces(S, Fp);
        const ax = (f.FF + f.FR + A.drag + S.crr * S.W) / S.m;
        const N = axleLoads(S, ax, v);
        return axle === 'F' ? f.FF - mu * N.NF : f.FR - mu * N.NR;
      };
      if (over(hi) < 0) return Infinity;
      for (let i = 0; i < 80; i++) { const mid = 0.5 * (lo + hi); if (over(mid) > 0) hi = mid; else lo = mid; }
      return hi;
    };
    return { F: solve('F'), R: solve('R') };
  }

  // ideal front braking-force fraction at decel z (g) and speed v
  function idealFront(S, z, v) {
    const N = axleLoads(S, z * g, v || 0);
    return N.NF / (N.NF + N.NR);
  }

  // installed front fraction (accounts for valve at a given pedal force)
  function installedFront(S, Fp) {
    const f = axleForces(S, Fp || 300);
    return f.FF / (f.FF + f.FR);
  }

  // bias needed so that front locks first with a margin (fraction of ideal) at mu
  function recommendBias(S, mu, margin, v) {
    const target = idealFront(S, mu, v) + margin;
    let lo = 0.2, hi = 0.85;
    const D = (phi) => { const T = Object.assign({}, S, { phi }); return installedFront(T, 300); };
    if (D(lo) > target || D(hi) < target) return null;
    for (let i = 0; i < 60; i++) { const mid = 0.5 * (lo + hi); if (D(mid) < target) lo = mid; else hi = mid; }
    return 0.5 * (lo + hi);
  }

  // braking efficiency: decel at first lock / mu
  function efficiency(S, mu, v) {
    const lf = lockForces(S, mu, v);
    const Fp = Math.min(lf.F, lf.R);
    if (!isFinite(Fp)) return { eta: null, Fp, ax: null, first: null };
    const f = axleForces(S, Fp);
    const ax = (f.FF + f.FR) / S.m;
    return { eta: ax / (mu * g), Fp, ax, first: lf.F <= lf.R ? 'front' : 'rear' };
  }

  // ---------------------------------------------------------------- brake balance diagram
  function balanceDiagram(S, mu, v) {
    v = v || 0;
    const A = aero(S, v);
    const W = S.W + A.down;
    const psiF = (S.W * S.psiF + A.downF) / W;
    const chi = S.h / S.L * (S.W / W); // inertial transfer uses mass, loads include downforce
    const ideal = [], lockF = [], lockR = [], inst = [];
    const zmax = Math.max(mu, 1.0) * 1.15 * (W / S.W);
    for (let i = 0; i <= 80; i++) {
      const z = zmax * i / 80; // decel normalised by total load W
      ideal.push({ x: z * (1 - psiF - z * chi), y: z * (psiF + z * chi) });
    }
    // front lock line: y = mu (psiF + chi (x+y))  -> y (1 - mu chi) = mu psiF + mu chi x
    for (let i = 0; i <= 40; i++) {
      const x = 0.9 * zmax * i / 40;
      lockF.push({ x, y: (mu * psiF + mu * chi * x) / (1 - mu * chi) });
      // rear lock: x = mu (1 - psiF - chi (x+y))  -> y = ((mu(1-psiF) - x(1+mu chi)) / (mu chi))
      const xr = x;
      if (mu * chi > 1e-9) lockR.push({ x: xr, y: (mu * (1 - psiF) - xr * (1 + mu * chi)) / (mu * chi) });
    }
    for (let i = 0; i <= 60; i++) {
      const Fp = 1500 * i / 60; const f = axleForces(S, Fp);
      inst.push({ x: f.FR / W, y: f.FF / W });
    }
    return { ideal, lockF, lockR: lockR.filter(p => p.y >= 0), inst, W, psiF, chi, zmax };
  }

  // ---------------------------------------------------------------- volumetric (Eq. 9-16)
  function circuitVolume(S, axle, P) {
    const H = S.hyd;
    const c = axle === 'F' ? S.cF : S.cR;
    const lineLen = axle === 'F' ? H.lineLenF : H.lineLenR;
    const nh = axle === 'F' ? H.hosesF : H.hosesR, hl = axle === 'F' ? H.hoseLenF : H.hoseLenR;
    const Amc = axle === 'F' ? S.AmcF : S.AmcR;
    const t = (H.lineOD - H.lineID) / 2, Dm = (H.lineOD + H.lineID) / 2;
    const out = {};
    out.mc = H.Kmc * P;                                   // Eq. 9
    out.line = 0.785 * Math.pow(Dm, 3) * lineLen * P / (t * H.lineE); // Eq. 10 (mean dia)
    out.hose = nh * hl * H.hoseExp * P;
    out.caliper = 2 * c.Kc * P;                           // Eq. 14 (2 calipers per circuit)
    out.pad = 2 * 2 * H.Cs * c.Aside * P;                 // Eq. 15: 2 calipers x 2 pads
    out.gap = 2 * c.Aside * c.clearance;                  // running clearance take-up
    // active volume (Eq. 11): lines + hoses + caliper bodies
    const Va = PI * Math.pow(H.lineID, 2) / 4 * lineLen + nh * hl * PI * Math.pow(0.0032, 2) / 4 + 2 * (c.type === 'fixed' ? 2 : 1) * c.Aside * 0.012 + out.gap; // 2 calipers, fluid behind 12 mm of piston on each side
    out.fluid = P * Va / H.fluidK;                        // Eq. 12
    const Vg = H.air * Va, Po = 101325;
    out.air = Vg * (H.Top / H.Tamb) * (1 - Po / (P + Po)); // Eq. 13 (Limpert form)
    out.total = out.mc + out.line + out.hose + out.caliper + out.pad + out.gap + out.fluid + out.air;
    out.Va = Va;
    out.mcTravel = out.total / Amc + S.Lo;               // Eq. 16 (pushrod)
    return out;
  }
  function volumetricSweep(S, Fmax) {
    Fmax = Fmax || 1000;
    const pts = [];
    for (let i = 0; i <= 100; i++) {
      const Fp = Fmax * i / 100; const P = pressures(S, Fp);
      const vf = circuitVolume(S, 'F', P.PF), vr = circuitVolume(S, 'R', P.PR);
      let pivot;
      if (S.layout === 'FR' || S.layout === '4C') pivot = S.phi * vf.mcTravel + (1 - S.phi) * vr.mcTravel;
      pts.push({ Fp, PF: P.PF, PR: P.PR, vf, vr, pedal: pivot * S.LP });
    }
    return pts;
  }
  // pedal travel when one circuit has failed (that MC bottoms out on its full stroke)
  function failedTravel(S, failedAxle, Fp) {
    const P = pressures(S, Fp);
    const vf = circuitVolume(S, 'F', P.PF), vr = circuitVolume(S, 'R', P.PR);
    const xF = failedAxle === 'F' ? S.mcStroke : vf.mcTravel;
    const xR = failedAxle === 'R' ? S.mcStroke : vr.mcTravel;
    return (S.phi * xF + (1 - S.phi) * xR) * S.LP;
  }

  // ---------------------------------------------------------------- tyre models
  // Burckhardt-type slip curve fitted to (muPeak at sPeak, muLock at s=1)
  function fitSlipCurve(muPk, sPk, muLk) {
    // mu(s) = c1 (1 - e^{-c2 s}) - c3 s ; peak: c1 c2 e^{-c2 sPk} = c3
    let best = null;
    const f = (c2) => {
      const e = Math.exp(-c2 * sPk), e1 = Math.exp(-c2);
      // two eqns linear in c1,c3: c1(1-e) - c3 sPk = muPk ; c1(1-e1) - c3 = muLk ; c3 = c1 c2 e
      const c1 = muPk / ((1 - e) - c2 * e * sPk);
      const c3 = c1 * c2 * e;
      return { c1, c2, c3, err: c1 * (1 - e1) - c3 - muLk };
    };
    let lo = 1, hi = 200;
    let flo = f(lo).err, fhi = f(hi).err;
    if (flo * fhi > 0) { // fallback: grid search
      for (let c2 = 1; c2 < 200; c2 += 0.5) { const r = f(c2); if (!best || Math.abs(r.err) < Math.abs(best.err)) best = r; }
      return best;
    }
    for (let i = 0; i < 80; i++) { const mid = 0.5 * (lo + hi); const fm = f(mid).err; if (fm * flo > 0) { lo = mid; flo = fm; } else hi = mid; }
    return f(0.5 * (lo + hi));
  }
  function slipMu(fit, s) {
    const a = Math.abs(s);
    const m = fit.c1 * (1 - Math.exp(-fit.c2 * Math.min(a, 1))) - fit.c3 * Math.min(a, 1);
    return Math.sign(s) * Math.max(m, 0);
  }
  // LuGre averaged lumped model (Canudas-de-Wit; Eq. 21-24 of paper) steady state
  function lugreG(lg, muS, muC, vr) { return muC + (muS - muC) * Math.exp(-Math.abs(vr / lg.vs)); }
  function lugreSteady(lg, muS, muC, s, V) {
    const vr = s * V, kappa = 7 / (6 * lg.L), w = (1 - s) * V;
    const gv = lugreG(lg, muS, muC, vr);
    const z = vr / (lg.s0 * Math.abs(vr) / gv + kappa * Math.abs(w) + 1e-9);
    return lg.s0 * z + lg.s2 * vr;
  }

  // ---------------------------------------------------------------- dynamic stop simulation
  function pedalProfile(sim) {
    if (sim.profile === 'custom') {
      const pts = String(sim.custom).split(/\n+/).map(l => l.split(/[,;\s]+/).map(Number)).filter(a => a.length >= 2 && isFinite(a[0]) && isFinite(a[1])).sort((a, b) => a[0] - b[0]);
      return (t) => {
        if (!pts.length) return 0;
        if (t <= pts[0][0]) return pts[0][1];
        for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [t0, f0] = pts[i - 1], [t1, f1] = pts[i]; return f0 + (f1 - f0) * (t - t0) / (t1 - t0 || 1); }
        return pts[pts.length - 1][1];
      };
    }
    const t0 = 0.05, F = sim.Fmax, tr = Math.max(sim.tRise, 1e-3);
    if (sim.profile === 'ramp') return (t) => t < t0 ? 0 : F * Math.min(1, (t - t0) / tr);
    if (sim.profile === 'modulated') return (t) => t < t0 ? 0 : (t - t0 < tr ? F * (t - t0) / tr : (t - t0 < tr + 0.25 ? F : 0.8 * F));
    // step with short rise
    return (t) => t < t0 ? 0 : F * Math.min(1, (t - t0) / Math.min(tr, 0.05));
  }

  function simulate(p) {
    const S = toSI(p), sim = p.sim;
    const fit = fitSlipCurve(S.muPeak, S.sPeak, S.muLock);
    const lg = sim.lugre;
    const prof = pedalProfile(sim);
    const failed = new Set(sim.failed || []);
    const tors = !!sim.torsional;
    const dt = 1e-4, tEnd = sim.tEnd, nOut = 600;
    const outEvery = Math.max(1, Math.round(tEnd / dt / nOut));
    const wheels = ['FL', 'FR', 'RL', 'RR'];
    const ay = (sim.ay || 0) * g; // positive: left turn -> right wheels outer
    let V = sim.v0 / 3.6, x = 0, t = 0;
    const w0 = V / S.R;
    // state per wheel: [wHub, wRing, twist(hub-ring), z]
    let st = wheels.map(() => [w0, w0, 0, 0]);
    const locked = [false, false, false, false];
    let PF = 0, PR = 0, axF = 0; // filtered decel for load transfer
    const rows = []; let firstLock = null, stopT = null, stopX = null;
    const muF = S.muF, muR = S.muR, ms = S.m - muF - muR;
    // a: CG to front axle, b: CG to rear axle (front static load = W b / L)
    const a = S.L * (1 - S.psiF), b = S.L * S.psiF;
    const hR = S.h - (S.rcF + (S.rcR - S.rcF) * (a / S.L)); // CG height above the roll axis

    function loads(ax, v) {
      const N = axleLoads(S, ax, v);
      // lateral transfer (paper Eq. 25-30 recast with consistent units)
      const den = S.KphiF + S.KphiR - ms * g * hR;
      const phiRoll = ms * ay * hR / den;
      const dF = (S.KphiF * phiRoll + ms * ay * (b / S.L) * S.rcF + muF * ay * S.hu) / S.tF;
      const dR = (S.KphiR * phiRoll + ms * ay * (a / S.L) * S.rcR + muR * ay * S.hu) / S.tR;
      return [N.NF / 2 - dF, N.NF / 2 + dF, N.NR / 2 - dR, N.NR / 2 + dR].map(z => Math.max(z, 10));
    }
    function lateral(Fz) {
      if (!ay) return [0, 0, 0, 0];
      const FyF = S.m * ay * (b / S.L), FyR = S.m * ay * (a / S.L);
      const sF = Fz[0] + Fz[1], sR = Fz[2] + Fz[3];
      return [FyF * Fz[0] / sF, FyF * Fz[1] / sF, FyR * Fz[2] / sR, FyR * Fz[3] / sR];
    }
    function tyreFx(i, wRing, z, Fz, Fy, Vv) {
      const Vw = Math.max(Vv, 0.5);
      const vr = wRing * S.R - Vv; // negative when braking
      let mu, dz = 0;
      if (sim.tyreModel === 'lugre') {
        const gv = lugreG(lg, S.muPeak, S.muLock, vr);
        const kappa = 7 / (6 * lg.L);
        dz = vr - lg.s0 * Math.abs(vr) / gv * z - kappa * Math.abs(wRing * S.R) * z;
        mu = lg.s0 * z + lg.s1 * dz + lg.s2 * vr;
        mu = -mu; // braking positive
      } else {
        const s = (Vv - wRing * S.R) / Vw;
        mu = slipMu(fit, Math.max(-1, Math.min(1, s)));
      }
      // friction ellipse with lateral demand
      const muMax = Math.abs(mu) > 0 ? 1 : 0;
      let Fx = mu * Fz;
      if (Fy) { const cap = Math.sqrt(Math.max(0, Math.pow(S.muPeak * Fz, 2) - Fy * Fy)); if (Math.abs(Fx) > cap) Fx = Math.sign(Fx) * cap; }
      return { Fx, dz, muMax };
    }

    function deriv(stt, Vv, Pf, Pr, Fz, Fy) {
      const d = [], Fx = [];
      for (let i = 0; i < 4; i++) {
        const [wh, wr, tw, z] = stt[i];
        const front = i < 2, c = front ? S.cF : S.cR;
        let P = (front ? Pf : Pr) * (i % 2 === 0 ? 1 : (front ? S.lrF : S.lrR));
        if (failed.has(wheels[i]) || (failed.has(front ? 'F' : 'R'))) P = 0;
        const Tb = torque(c, P);
        const ty = tyreFx(i, wr, z, Fz[i], Fy[i], Vv);
        Fx.push(ty.Fx);
        if (tors) {
          const Tspring = S.Kt * tw + S.Ct * (wh - wr); // hub -> ring
          let dwh;
          if (locked[i]) dwh = 0; else dwh = (-Tb * Math.sign(wh || 1) - Tspring) / S.Jhub;
          const dwr = (Tspring + ty.Fx * S.R) / S.Jring;
          d.push([dwh, dwr, wh - wr, ty.dz]);
        } else {
          const J = S.Jhub + S.Jring;
          const dw = locked[i] ? 0 : (-Tb * Math.sign(wh || 1) + ty.Fx * S.R) / J;
          d.push([dw, dw, 0, ty.dz]);
        }
      }
      const A = aero(S, Vv);
      const Fsum = Fx.reduce((a, b) => a + b, 0);
      const dV = Vv > 0.05 ? -(Fsum + A.drag + S.crr * S.W) / S.m : 0;
      return { d, dV, Fx };
    }

    const nSteps = Math.round(tEnd / dt);
    for (let k = 0; k <= nSteps; k++) {
      const Fped = prof(t);
      const P = pressures(S, Fped);
      PF += (P.PF - PF) * dt / Math.max(sim.tau, dt); PR += (P.PR - PR) * dt / Math.max(sim.tau, dt);
      const Fz = loads(axF, V), Fy = lateral(Fz);
      // lock bookkeeping
      for (let i = 0; i < 4; i++) {
        const front = i < 2, c = front ? S.cF : S.cR;
        let Pw = (front ? PF : PR) * (i % 2 === 0 ? 1 : (front ? S.lrF : S.lrR));
        if (failed.has(wheels[i]) || failed.has(front ? 'F' : 'R')) Pw = 0;
        const Tb = torque(c, Pw);
        const wh = st[i][0];
        if (!locked[i] && wh <= 0) { locked[i] = true; st[i][0] = 0; if (!tors) st[i][1] = 0; }
        if (locked[i]) {
          const hold = tors ? Math.abs(S.Kt * st[i][2] + S.Ct * (0 - st[i][1])) : Math.abs(tyreFx(i, st[i][1], st[i][3], Fz[i], Fy[i], V).Fx * S.R);
          if (hold > Tb * 1.0001 && Tb < 1e9) { locked[i] = false; st[i][0] = 1e-3; }
        }
      }
      // RK4
      const add = (a, b, h) => a.map((w, i) => w.map((q, j) => q + h * b[i][j]));
      const k1 = deriv(st, V, PF, PR, Fz, Fy);
      const k2 = deriv(add(st, k1.d, dt / 2), V + dt / 2 * k1.dV, PF, PR, Fz, Fy);
      const k3 = deriv(add(st, k2.d, dt / 2), V + dt / 2 * k2.dV, PF, PR, Fz, Fy);
      const k4 = deriv(add(st, k3.d, dt), V + dt * k3.dV, PF, PR, Fz, Fy);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) st[i][j] += dt / 6 * (k1.d[i][j] + 2 * k2.d[i][j] + 2 * k3.d[i][j] + k4.d[i][j]);
      for (let i = 0; i < 4; i++) { if (locked[i]) st[i][0] = 0; if (st[i][1] < 0 && V < 0.5) st[i][1] = 0; }
      const dV = (k1.dV + 2 * k2.dV + 2 * k3.dV + k4.dV) / 6;
      const Vn = Math.max(0, V + dt * dV);
      x += dt * (V + Vn) / 2;
      const axInst = -dV;
      axF += (axInst - axF) * dt / 0.03;
      V = Vn;
      // record
      const slip = st.map(s => V > 0.5 ? (V - s[1] * S.R) / V : 0);
      if (firstLock == null) { const li = slip.findIndex(s => s > 0.95); if (li >= 0) firstLock = { t, wheel: wheels[li], v: V }; }
      if (k % outEvery === 0) {
        rows.push({
          t, Fped, PF, PR, V, x, ax: axInst / g,
          w: st.map(s => s[1] * S.R * 3.6), slip, Fz: Fz.slice(), Fx: k1.Fx.slice(), locked: locked.slice()
        });
      }
      if (V <= 0.05 && stopT == null) { stopT = t; stopX = x; }
      if (stopT != null && t > stopT + 0.2) break;
      t += dt;
    }
    // MFDD (ECE R13): between 0.8 v0 and 0.1 v0
    const v0 = sim.v0 / 3.6; let vb = null, sb = null, ve = null, se = null;
    for (const r of rows) {
      if (vb == null && r.V <= 0.8 * v0) { vb = r.V; sb = r.x; }
      if (ve == null && r.V <= 0.1 * v0) { ve = r.V; se = r.x; }
    }
    const mfdd = (vb != null && ve != null && se > sb) ? (vb * vb - ve * ve) / (2 * (se - sb)) / g : null;
    const peakDecel = rows.reduce((m, r) => Math.max(m, r.ax), 0);
    const maxSlip = rows.reduce((m, r) => Math.max(m, ...r.slip), 0);
    return { rows, stopT, stopX: stopX != null ? stopX : x, mfdd, peakDecel, firstLock, maxSlip, fit, completed: stopT != null };
  }

  // ---------------------------------------------------------------- cornering + braking (paper §Skid Pad)
  function cornerAnalysis(p, ayG, Fp, v) {
    const S = toSI(p);
    const ay = ayG * g;
    const muF = S.muF, muR = S.muR, ms = S.m - muF - muR;
    // a: CG to front axle, b: CG to rear axle (front static load = W b / L)
    const a = S.L * (1 - S.psiF), b = S.L * S.psiF;
    const hR = S.h - (S.rcF + (S.rcR - S.rcF) * (a / S.L)); // CG height above the roll axis
    const f = axleForces(S, Fp);
    let ax = (f.FF + f.FR) / S.m;
    const den = S.KphiF + S.KphiR - ms * g * hR;
    const phiRoll = ms * ay * hR / den;
    const dF = (S.KphiF * phiRoll + ms * ay * (b / S.L) * S.rcF + muF * ay * S.hu) / S.tF;
    const dR = (S.KphiR * phiRoll + ms * ay * (a / S.L) * S.rcR + muR * ay * S.hu) / S.tR;
    const N = axleLoads(S, ax, v || 0);
    // inner = left in a right-hand... convention: index 0 = front inner, 1 front outer, 2 rear inner, 3 rear outer
    const Fz = [N.NF / 2 - dF, N.NF / 2 + dF, N.NR / 2 - dR, N.NR / 2 + dR];
    const FyF = S.m * ay * (b / S.L), FyR = S.m * ay * (a / S.L);
    const Fy = [FyF * Fz[0] / N.NF, FyF * Fz[1] / N.NF, FyR * Fz[2] / N.NR, FyR * Fz[3] / N.NR];
    const P = f.P;
    const Fx = [
      torque(S.cF, P.PF) / S.R, torque(S.cF, P.PF * S.lrF) / S.R,
      torque(S.cR, P.PR) / S.R, torque(S.cR, P.PR * S.lrR) / S.R
    ];
    // required adhesion (paper Eq. 31 corrected): mu_req = sqrt(Fx²+Fy²)/Fz
    const muReq = Fz.map((z, i) => z > 0 ? Math.hypot(Fx[i], Fy[i]) / z : Infinity);
    const util = muReq.map(m => m / S.muPeak);
    const lateralTransferDistF = dF / (dF + dR || 1);
    return { Fz, Fy, Fx, muReq, util, phiRoll: phiRoll * 180 / PI, dF, dR, lltdF: lateralTransferDistF, ax: ax / g };
  }
  // pedal force at which each wheel reaches the friction circle in a turn
  function cornerLockForces(p, ayG, v) {
    const out = [];
    for (let w = 0; w < 4; w++) {
      let lo = 0, hi = 3000;
      const over = (Fp) => cornerAnalysis(p, ayG, Fp, v).util[w] - 1;
      if (over(0) >= 0) { out.push(0); continue; }
      if (over(hi) < 0) { out.push(Infinity); continue; }
      for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (over(mid) > 0) hi = mid; else lo = mid; }
      out.push(hi);
    }
    return out;
  }

  // ---------------------------------------------------------------- thermal
  function thermal(p) {
    const S = toSI(p), th = p.thermal;
    const D = installedFront(S, 300);
    const E = 0.5 * S.m * (Math.pow(th.vHi / 3.6, 2) - Math.pow(th.vLo / 3.6, 2)); // per stop
    const Ef = E * D / 2, Er = E * (1 - D) / 2; // per rotor (all heat to rotor, conservative)
    const dTf = Ef / (S.cF.rotorMass * S.cF.rotorC), dTr = Er / (S.cR.rotorMass * S.cR.rotorC);
    const tauF = S.cF.rotorMass * S.cF.rotorC / (th.hConv * th.areaF);
    const tauR = S.cR.rotorMass * S.cR.rotorC / (th.hConv * th.areaR);
    const Ta = p.hydraulics.Tamb;
    const series = []; let TF = th.Tstart, TR = th.Tstart;
    const n = th.laps * th.stopsPerLap; const dtStop = th.lapTime / th.stopsPerLap;
    series.push({ t: 0, TF, TR });
    for (let i = 0; i < n; i++) {
      TF += dTf; TR += dTr; series.push({ t: i * dtStop + 0.01, TF, TR });
      TF = Ta + (TF - Ta) * Math.exp(-dtStop / tauF); TR = Ta + (TR - Ta) * Math.exp(-dtStop / tauR);
      series.push({ t: (i + 1) * dtStop, TF, TR });
    }
    // steady-state peak (geometric series)
    const ssPeak = (dT, tau) => Ta + dT / (1 - Math.exp(-dtStop / tau));
    return { E, Ef, Er, dTf, dTr, tauF, tauR, series, ssF: ssPeak(dTf, tauF), ssR: ssPeak(dTr, tauR), D };
  }

  // ---------------------------------------------------------------- single-shot summary for KPIs & checks
  function analyse(p) {
    const S = toSI(p);
    const gn = gains(S);
    const lf = lockForces(S, S.muPeak, 0);
    const eff = efficiency(S, S.muPeak, 0);
    const idealStatic = idealFront(S, S.muPeak, 0);
    const idealFast = idealFront(S, S.muPeak, p.sim.v0 / 3.6);
    const D = installedFront(S, 300);
    const recBias = recommendBias(S, S.muPeak, 0.02, 0);
    const Fall = Math.max(lf.F, lf.R);
    const Pall = pressures(S, isFinite(Fall) ? Fall : 0);
    const P2000 = pressures(S, 2000);
    const vol = volumetricSweep(S, isFinite(Fall) ? Fall : 1000);
    const travelLock = vol[vol.length - 1].pedal;
    const travelFailF = failedTravel(S, 'F', isFinite(Fall) ? Fall : 500);
    const travelFailR = failedTravel(S, 'R', isFinite(Fall) ? Fall : 500);
    const Pdrv = pressures(S, S.Fdriver);
    const turns = (S.phi - 0.5) * p.pedal.biasBarLen / p.pedal.threadPitch;
    const checks = [];
    const add = (id, ok, title, detail, rule, level, page) => checks.push({ id, ok, title, detail, rule, page, level: ok ? 'pass' : (level || 'fail') });
    const n0 = (x) => isFinite(x) ? x.toFixed(0) : 'not reached';
    add('lock4', isFinite(Fall) && Fall <= S.Fdriver,
      'All four wheels lock within the design pedal force',
      `All-wheel lock needs ${n0(Fall)} N at the pedal. Design driver force is ${S.Fdriver} N at µ ${S.muPeak}.`,
      'FS Rules 2026, T6 and IN11 Brake Test', 'fail', 'balance');
    add('frontfirst', lf.F <= lf.R, 'Front axle locks before the rear axle',
      `Front locks at ${n0(lf.F)} N, rear at ${n0(lf.R)} N.`,
      'Directional stability', 'fail', 'balance');
    const margin = D - idealStatic;
    add('balance', margin >= 0 && margin <= 0.06, 'Installed balance within 6 points of ideal',
      `Installed front share ${(D * 100).toFixed(1)} %, ideal ${(idealStatic * 100).toFixed(1)} % at µ ${S.muPeak}. Margin ${(margin * 100).toFixed(1)} points.`,
      'Braking efficiency', 'warn', 'balance');
    add('travel70', travelLock <= 0.7 * S.travelMax, 'Lock-up within 70 % of pedal travel',
      `Pedal travel at all-wheel lock is ${(travelLock * 1000).toFixed(1)} mm of ${(S.travelMax * 1000).toFixed(0)} mm (${(travelLock / S.travelMax * 100).toFixed(0)} %).`,
      'Pedal travel', 'fail', 'volume');
    const pMax = Math.max(P2000.PF, P2000.PR);
    add('p2000', pMax <= S.Prated, 'Line pressure at 2000 N pedal force within rating',
      `At 2000 N the highest line pressure is ${(pMax / 1e5).toFixed(0)} bar. Component rating is ${(S.Prated / 1e5).toFixed(0)} bar.`,
      'FS Rules 2026, T6: pedal and system must withstand 2000 N', 'warn', 'pressure');
    const pLock = Math.max(Pall.PF, Pall.PR) / 1e5;
    add('pwindow', pLock >= 20 && pLock <= 100, 'Lock pressure between 20 and 100 bar',
      `Highest line pressure at all-wheel lock is ${pLock.toFixed(0)} bar.`,
      'Modulation and sensor range', 'warn', 'pressure');
    add('circuits', true, 'Two independent hydraulic circuits',
      S.layout === '4C' ? 'Four independent circuits, one per caliper.' : 'Front and rear split, one master cylinder per axle.',
      'FS Rules 2026, T6', 'pass', 'pedal');
    add('bots', Math.max(travelFailF, travelFailR) > travelLock * 1.2, 'Circuit failure gives detectable over-travel',
      `Pedal travel with the front circuit failed is ${(travelFailF * 1000).toFixed(0)} mm, rear failed ${(travelFailR * 1000).toFixed(0)} mm, normal ${(travelLock * 1000).toFixed(0)} mm.`,
      'FS Rules 2026, T6: brake over-travel switch', 'warn', 'volume');
    const lv = vol[vol.length - 1];
    add('stroke', Math.max(lv.vf.mcTravel, lv.vr.mcTravel) < S.mcStroke * 0.8, 'Master-cylinder stroke reserve above 20 %',
      `Pushrod travel at lock is ${(lv.vf.mcTravel * 1000).toFixed(1)} mm front and ${(lv.vr.mcTravel * 1000).toFixed(1)} mm rear of ${(S.mcStroke * 1000).toFixed(1)} mm stroke.`,
      'Master-cylinder capacity', 'warn', 'volume');
    return { S, gn, lf, eff, idealStatic, idealFast, D, recBias, Fall, Pall, P2000, Pdrv, travelLock, travelFailF, travelFailR, turns, checks, vol };
  }

  const API = { PRESETS, BASE, clone, merge, toSI, pressures, torque, axleForces, axleLoads, gains, staticSweep, lockForces, idealFront, installedFront, recommendBias, efficiency, balanceDiagram, circuitVolume, volumetricSweep, failedTravel, fitSlipCurve, slipMu, lugreSteady, simulate, cornerAnalysis, cornerLockForces, thermal, analyse, g };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BDS = API;
})(this);
