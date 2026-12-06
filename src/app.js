/* Brake Design Studio: desktop user interface */
(function () {
  'use strict';
  const B = window.BDS, P = window.SciPlot;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const get = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
  const set = (o, p, v) => { const k = p.split('.'); const l = k.pop(); k.reduce((a, x) => a[x], o)[l] = v; };
  const g0 = 9.81;
  const VERSION = '1.2.0', BUILD = '2026.11.04';
  const fx = (x, d) => (x == null || !isFinite(x)) ? '–' : Number(x).toFixed(d == null ? 0 : d);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ------------------------------------------------------------------ host bridge
  const host = window.bdsHost || {
    desktop: false,
    info: async () => ({ product: 'Brake Design Studio', version: VERSION, os: navigator.userAgent, supportEmail: '' }),
    quit: async () => { }, log: async () => { }, getLog: async () => '', zoom: async () => { }, openExternal: async (u) => window.open(u), showLogFolder: async () => { },
    licence: { status: async () => ({ valid: false, activated: false, reason: 'Licences can only be activated in the desktop application.', machineId: 'N/A' }), activate: async () => ({ valid: false, reason: 'Run the desktop application to activate a licence.' }), loadFile: async () => null, deactivate: async () => ({ valid: false }), setDeactivateOnClose: async () => { } },
    settings: { get: async () => { try { return JSON.parse(localStorage.getItem('bds.settings') || '{}'); } catch (e) { return {}; } }, set: async (v) => { try { localStorage.setItem('bds.settings', JSON.stringify(v)); } catch (e) { } } },
    recent: { list: async () => [], pin: async () => [], remove: async () => [] },
    file: { open: async () => null, save: async () => null, exportFile: async () => null, pdf: async () => { window.print(); return null; } },
    recovery: { write: async () => { }, read: async () => null, clear: async () => { } },
    onCloseRequest: () => { }, onOpenPath: () => { }
  };

  // ------------------------------------------------------------------ state
  const DEFAULT_SETTINGS = { msgsOpen: true, treeW: 252, autosaveMin: 5, confirmExit: true, openLast: false, template: 'fs-ev', mono: true, readout: true, lineWidth: 1.9, showTree: true, showMsgs: true, zoom: 1, author: '' };
  let settings = Object.assign({}, DEFAULT_SETTINGS);
  let LIC = { valid: false };
  let INFO = {};
  let proj = null;          // { state, path, dirty, name }
  let A = null, SIM = null, simKey = '';
  let baseline = null;
  let page = 'vehicle';
  let undoStack = [], redoStack = [], lastPath = '', lastTime = 0;
  const view = { mu: null, speed: 0, ay: null, Fp: null, sweep: { param: 'pedal.bias', from: 50, to: 70, steps: 11, out: ['lockF', 'lockR', 'eta', 'travel'], stop: false, result: null } };
  const has = (f) => LIC.valid && (LIC.license.features || []).includes(f);

  // ------------------------------------------------------------------ icons (16/32 line icons)
  const ic = {
    save: '<path d="M3 2.5h8.5L13.5 4.5v9H3z" fill="#e8eef7" stroke="#2f5d94"/><path d="M5 2.5v3.5h5V2.5M5 13.5V9h6.5v4.5" fill="none" stroke="#2f5d94"/>',
    saveas: '<path d="M2.5 2.5h8L12.5 4.5v4" fill="#e8eef7" stroke="#2f5d94"/><path d="M2.5 2.5v11h6" fill="none" stroke="#2f5d94"/><path d="M9.5 13.5l4-4 1.2 1.2-4 4H9.5z" fill="#f2c94c" stroke="#8a6a00"/>',
    open: '<path d="M1.5 4h5l1 1.5h7v8h-13z" fill="#f6d77a" stroke="#a37b12"/><path d="M1.5 13.5l2.4-5.5h11.6l-2.4 5.5z" fill="#fbe7a6" stroke="#a37b12"/>',
    close: '<path d="M3 2.5h7l3 3v8H3z" fill="#f1f1f1" stroke="#777"/><path d="M6 8l4 4M10 8l-4 4" stroke="#b33" stroke-width="1.4"/>',
    undo: '<path d="M5 4L2 7l3 3" fill="none" stroke="#2f5d94" stroke-width="1.5"/><path d="M2.5 7h7a4 4 0 0 1 0 8H7" fill="none" stroke="#2f5d94" stroke-width="1.5"/>',
    redo: '<path d="M11 4l3 3-3 3" fill="none" stroke="#2f5d94" stroke-width="1.5"/><path d="M13.5 7h-7a4 4 0 0 0 0 8H9" fill="none" stroke="#2f5d94" stroke-width="1.5"/>',
    run: '<path d="M4 2.5l9 5.5-9 5.5z" fill="#3c8d46" stroke="#22602a"/>',
    pdf: '<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#888"/><rect x="2" y="8" width="9" height="5" fill="#c0392b"/><text x="6.5" y="12" font-size="4.4" fill="#fff" text-anchor="middle" font-family="Arial" font-weight="700">PDF</text>',
    csv: '<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#888"/><rect x="2" y="8" width="9" height="5" fill="#2f7d4f"/><text x="6.5" y="12" font-size="4.4" fill="#fff" text-anchor="middle" font-family="Arial" font-weight="700">CSV</text>',
    base: '<rect x="2" y="3" width="12" height="10" fill="#fff" stroke="#666"/><path d="M4 10l3-3 2 2 3-4" fill="none" stroke="#1d5ea8" stroke-width="1.4"/><path d="M4 11.5h8" stroke="#999" stroke-dasharray="1.5 1.5"/>',
    compare: '<rect x="1.5" y="3" width="6" height="10" fill="#e8eef7" stroke="#2f5d94"/><rect x="8.5" y="3" width="6" height="10" fill="#fdf0e0" stroke="#b5641f"/>',
    sweep: '<path d="M2 13.5h12.5M2.5 13V2.5" stroke="#444" fill="none"/><path d="M3.5 11c2-6 4-7 5-4s3 1 5-4" fill="none" stroke="#1d5ea8" stroke-width="1.5"/>',
    tree: '<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#666"/><path d="M5.5 2.5v11" stroke="#666"/><path d="M2.8 5h1.6M2.8 7h1.6M2.8 9h1.6" stroke="#1d5ea8"/>',
    msgs: '<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#666"/><path d="M1.5 9.5h13" stroke="#666"/><path d="M3 11.5h7" stroke="#c0392b"/>',
    zin: '<circle cx="7" cy="7" r="4.5" fill="#fff" stroke="#555"/><path d="M10.3 10.3l3.7 3.7" stroke="#555" stroke-width="1.6"/><path d="M5 7h4M7 5v4" stroke="#1d5ea8" stroke-width="1.3"/>',
    zout: '<circle cx="7" cy="7" r="4.5" fill="#fff" stroke="#555"/><path d="M10.3 10.3l3.7 3.7" stroke="#555" stroke-width="1.6"/><path d="M5 7h4" stroke="#1d5ea8" stroke-width="1.3"/>',
    z100: '<rect x="2" y="3" width="12" height="10" fill="#fff" stroke="#555"/><text x="8" y="10.5" font-size="5.5" text-anchor="middle" font-family="Arial" fill="#1d5ea8">1:1</text>',
    mono: '<path d="M2 13.5h12.5M2.5 13V2.5" stroke="#444" fill="none"/><path d="M3.5 11l3-4 3 2 4-6" fill="none" stroke="#111" stroke-width="1.5"/><path d="M3.5 12l3-2 3 1 4-3" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="2 1.5"/>',
    colour: '<path d="M2 13.5h12.5M2.5 13V2.5" stroke="#444" fill="none"/><path d="M3.5 11l3-4 3 2 4-6" fill="none" stroke="#1f4e8c" stroke-width="1.5"/><path d="M3.5 12l3-2 3 1 4-3" fill="none" stroke="#b5491f" stroke-width="1.5"/>',
    cross: '<path d="M8 2v12M2 8h12" stroke="#888" stroke-dasharray="1.5 1.5"/><circle cx="8" cy="8" r="2.2" fill="#fff" stroke="#1d5ea8" stroke-width="1.3"/>',
    apply: '<circle cx="8" cy="8" r="6" fill="#e6f2e8" stroke="#2c7a3f"/><path d="M5 8.2l2 2 4-4.4" fill="none" stroke="#2c7a3f" stroke-width="1.6"/>',
    licence: '<circle cx="5.5" cy="9.5" r="3.2" fill="#f6d77a" stroke="#a37b12"/><path d="M8 7.5l6-6M11.5 4l1.8 1.8M10 5.5l1.5 1.5" stroke="#a37b12" stroke-width="1.4" fill="none"/>',
    bug: '<ellipse cx="8" cy="9" rx="3.6" ry="4.4" fill="#e9f0e2" stroke="#4a6b2b"/><path d="M8 4.6V13.4M4.4 9H2M14 9h-2.4M4.8 6L3 4.5M11.2 6L13 4.5M4.8 12L3 13.5M11.2 12L13 13.5" stroke="#4a6b2b"/>',
    options: '<circle cx="8" cy="8" r="2.4" fill="#fff" stroke="#4d6b8a" stroke-width="1.3"/><path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2M3.4 3.4l1.6 1.6M11 11l1.6 1.6M3.4 12.6L5 11M11 5l1.6-1.6" stroke="#4d6b8a" stroke-width="1.6"/>',
    help: '<circle cx="8" cy="8" r="6.3" fill="#e6eef8" stroke="#2f5d94"/><path d="M6 6.3a2 2 0 1 1 2.8 1.8c-.6.3-.8.7-.8 1.3v.4" fill="none" stroke="#2f5d94" stroke-width="1.4"/><circle cx="8" cy="11.6" r=".8" fill="#2f5d94"/>',
    about: '<circle cx="8" cy="8" r="6.3" fill="#e6eef8" stroke="#2f5d94"/><path d="M8 7v4.6" stroke="#2f5d94" stroke-width="1.6"/><circle cx="8" cy="4.8" r=".9" fill="#2f5d94"/>',
    exit: '<path d="M4 4l8 8M12 4l-8 8" stroke="#c0392b" stroke-width="2.2"/>',
    recent: '<circle cx="8" cy="8" r="6" fill="#fff" stroke="#666"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="#1d5ea8" stroke-width="1.4"/>',
    newp: '<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#777"/><circle cx="11" cy="11.5" r="3.4" fill="#3c8d46"/><path d="M11 9.6v3.8M9.1 11.5h3.8" stroke="#fff" stroke-width="1.3"/>',
    // tree
    folder: '<path d="M1.5 4h5l1 1.5h7v8h-13z" fill="#f6d77a" stroke="#a37b12"/>',
    car: '<path d="M2 10.5l1.5-3.5h9l1.5 3.5v2h-12z" fill="#dfe8f3" stroke="#3d5d80"/><circle cx="4.8" cy="12.5" r="1.4" fill="#3d5d80"/><circle cx="11.2" cy="12.5" r="1.4" fill="#3d5d80"/>',
    input: '<rect x="2" y="2.5" width="12" height="11" fill="#fff" stroke="#6b7c8f"/><path d="M4 5.5h4M4 8h4M4 10.5h4" stroke="#6b7c8f"/><path d="M9.5 5.5h2.5M9.5 8h2.5M9.5 10.5h2.5" stroke="#1d5ea8"/>',
    chart: '<rect x="2" y="2.5" width="12" height="11" fill="#fff" stroke="#6b7c8f"/><path d="M3.5 11.5l3-4 2.5 2 3.5-5" fill="none" stroke="#1d5ea8" stroke-width="1.3"/>',
    check: '<rect x="2" y="2.5" width="12" height="11" fill="#fff" stroke="#6b7c8f"/><path d="M4.5 8l2.2 2.2 4.6-4.8" fill="none" stroke="#2c7a3f" stroke-width="1.5"/>',
    lock: '<rect x="3.5" y="7" width="9" height="7" fill="#eee" stroke="#888"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="#888"/>'
  };
  const svg16 = (n, sz) => `<svg viewBox="0 0 16 16" width="${sz || 16}" height="${sz || 16}" aria-hidden="true">${ic[n] || ''}</svg>`;
  const fileIcon = '<svg class="ico" viewBox="0 0 26 30"><path d="M1.5 1.5h16l7 7v20h-23z" fill="#fff" stroke="#8b97a6"/><path d="M17.5 1.5v7h7" fill="#eef2f7" stroke="#8b97a6"/><circle cx="12.5" cy="18" r="6" fill="none" stroke="#1d5ea8" stroke-width="1.8"/><circle cx="12.5" cy="18" r="1.8" fill="#1d5ea8"/><path d="M16.6 12.6a6 6 0 0 1 2.4 3.6" stroke="#c0392b" stroke-width="2.4" fill="none"/></svg>';
  const logo = '<svg viewBox="0 0 18 18" class="logo" aria-hidden="true"><circle cx="9" cy="9" r="7.6" fill="#fff" stroke="#1d5ea8" stroke-width="1.6"/><circle cx="9" cy="9" r="2.4" fill="#1d5ea8"/><g fill="#1d5ea8"><circle cx="9" cy="4.4" r=".8"/><circle cx="13.6" cy="9" r=".8"/><circle cx="9" cy="13.6" r=".8"/><circle cx="4.4" cy="9" r=".8"/></g><path d="M12.6 2.6a7.6 7.6 0 0 1 3 3.9l-2.6.9a4.9 4.9 0 0 0-1.9-2.4z" fill="#c0392b"/></svg>';

  // ------------------------------------------------------------------ pages and fields
  const PAGES = [
    { id: 'project', label: 'Project properties', group: 'Project', icon: 'input', sub: 'Name, notes and file information.' },
    { id: 'vehicle', label: 'Vehicle', group: 'Inputs', icon: 'input', sub: 'Mass, geometry, grip and aerodynamics.' },
    { id: 'suspension', label: 'Suspension', group: 'Inputs', icon: 'input', sub: 'Unsprung mass, roll centres and roll stiffness for braking in a turn.' },
    { id: 'pedal', label: 'Pedal and master cylinders', group: 'Inputs', icon: 'input', sub: 'Pedal ratio, balance bar and master cylinder bores.' },
    { id: 'brakes', label: 'Calipers and rotors', group: 'Inputs', icon: 'input', sub: 'Caliper pistons, pad friction and rotor size.' },
    { id: 'lines', label: 'Lines and fluid', group: 'Inputs', icon: 'input', sub: 'Hard lines, hoses and brake fluid.' },
    { id: 'tyre', label: 'Tyre and wheel', group: 'Inputs', icon: 'input', sub: 'Slip curve, wheel inertia and sidewall stiffness for the stop simulation.' },
    { id: 'balance', label: 'Brake balance', group: 'Analyses', icon: 'chart', sub: 'Which axle locks first, and the balance bar setting that fixes it.' },
    { id: 'pressure', label: 'Pressure and deceleration', group: 'Analyses', icon: 'chart', sub: 'Line pressure and deceleration produced by the pedal force.' },
    { id: 'volume', label: 'Fluid volume and travel', group: 'Analyses', icon: 'chart', sub: 'Fluid the circuits absorb and the pedal travel it takes.' },
    { id: 'sim', label: 'Stop simulation', group: 'Analyses', icon: 'chart', sub: 'A complete stop over time, with wheel lock-up and stopping distance.' },
    { id: 'corner', label: 'Braking in a turn', group: 'Analyses', icon: 'chart', sub: 'Grip used at each tyre when braking in a steady turn.' },
    { id: 'thermal', label: 'Rotor temperature', group: 'Analyses', icon: 'chart', sub: 'Rotor temperature over an endurance run.' },
    { id: 'sweep', label: 'Sensitivity study', group: 'Studies', icon: 'chart', feature: 'sweep', sub: 'How one input changes the main results.' },
    { id: 'compare', label: 'Design comparison', group: 'Studies', icon: 'chart', feature: 'compare', sub: 'The current design against a stored baseline.' },
    { id: 'checks', label: 'Design checks', group: 'Results', icon: 'check', sub: 'All rule and design checks in one list.' }
  ];
  const F = (path, label, unit, desc, o) => Object.assign({ path, label, unit: unit || '', desc: desc || '' }, o || {});
  const MC = [12.7, 14.0, 15.9, 17.5, 17.8, 19.05, 20.6, 22.2, 23.8, 25.4];
  const GRIDS = {
    vehicle: [
      ['Mass and geometry', [
        F('vehicle.mass', 'Mass with driver, m', 'kg', 'Total vehicle mass including the driver.', { min: 100, max: 600, step: 1 }),
        F('vehicle.wdF', 'Static weight on front axle', '%', 'Front share of the static axle loads.', { min: 20, max: 70, step: 0.5 }),
        F('vehicle.hcg', 'Centre of gravity height, h', 'mm', 'Height of the centre of gravity above the ground. Sets the longitudinal load transfer m·a·h/L.', { min: 100, max: 600, step: 1 }),
        F('vehicle.wheelbase', 'Wheelbase, L', 'mm', '', { min: 1000, max: 2500, step: 1 }),
        F('vehicle.trackF', 'Front track, t<sub>f</sub>', 'mm', '', { min: 800, max: 1800, step: 1 }),
        F('vehicle.trackR', 'Rear track, t<sub>r</sub>', 'mm', '', { min: 800, max: 1800, step: 1 })]],
      ['Tyres and grip', [
        F('vehicle.tyreR', 'Loaded tyre radius, r<sub>w</sub>', 'mm', 'Dynamic rolling radius. Braking force F<sub>b</sub> = T<sub>b</sub>/r<sub>w</sub>.', { min: 150, max: 400, step: 1 }),
        F('vehicle.muPeak', 'Peak road adhesion, µ<sub>p</sub>', '', 'Peak tyre and road friction coefficient. Racing slicks on dry asphalt are typically 1.4 to 1.8.', { min: 0.2, max: 2.5, step: 0.01 }),
        F('vehicle.muLock', 'Locked-wheel adhesion, µ<sub>l</sub>', '', 'Sliding friction coefficient at 100 % slip.', { min: 0.1, max: 2.5, step: 0.01 }),
        F('vehicle.crr', 'Rolling resistance coefficient', '', '', { min: 0, max: 0.05, step: 0.001 })]],
      ['Aerodynamics', [
        F('vehicle.CdA', 'Drag area, C<sub>D</sub>A', 'm<sup>2</sup>', '', { min: 0, max: 4, step: 0.01 }),
        F('vehicle.ClA', 'Downforce area, C<sub>L</sub>A', 'm<sup>2</sup>', 'Use 0 for a car without wings.', { min: 0, max: 8, step: 0.01 }),
        F('vehicle.aeroBalF', 'Aerodynamic balance on front', '%', 'Front share of the downforce.', { min: 0, max: 100, step: 1 }),
        F('vehicle.rho', 'Air density, ρ', 'kg/m<sup>3</sup>', '', { min: 0.8, max: 1.4, step: 0.005 })]]
    ],
    suspension: [
      ['Unsprung mass', [
        F('vehicle.unsprungF', 'Front unsprung mass, m<sub>uf</sub>', 'kg', 'Both front corners together.', { min: 0, max: 100, step: 0.5 }),
        F('vehicle.unsprungR', 'Rear unsprung mass, m<sub>ur</sub>', 'kg', 'Both rear corners together.', { min: 0, max: 100, step: 0.5 }),
        F('vehicle.hUnsprung', 'Unsprung centre of gravity height', 'mm', '', { min: 50, max: 400, step: 1 })]],
      ['Roll centres', [
        F('vehicle.rcF', 'Front roll centre height, z<sub>rf</sub>', 'mm', '', { min: -100, max: 300, step: 1 }),
        F('vehicle.rcR', 'Rear roll centre height, z<sub>rr</sub>', 'mm', '', { min: -100, max: 300, step: 1 })]],
      ['Roll stiffness', [
        F('vehicle.rollKF', 'Front roll stiffness, K<sub>φf</sub>', 'N·m/°', 'Springs plus anti-roll bar, at the wheels.', { min: 10, max: 5000, step: 1 }),
        F('vehicle.rollKR', 'Rear roll stiffness, K<sub>φr</sub>', 'N·m/°', '', { min: 10, max: 5000, step: 1 })]]
    ],
    pedal: [
      ['Pedal box', [
        F('pedal.ratio', 'Pedal ratio, L<sub>p</sub>', ':1', 'Lever ratio from the pedal face to the balance bar.', { min: 1, max: 10, step: 0.1 }),
        F('pedal.driverForce', 'Design driver force', 'N', 'Pedal force at which the driver should be able to lock all four wheels.', { min: 100, max: 1500, step: 5 }),
        F('pedal.pedalTravelMax', 'Available pedal travel', 'mm', 'Travel at the pedal face from rest to the stop.', { min: 20, max: 250, step: 1 }),
        F('pedal.freePlay', 'Pushrod free play, L<sub>o</sub>', 'mm', 'Pushrod travel before the compensating port closes.', { min: 0, max: 10, step: 0.1 })]],
      ['Balance bar', [
        F('pedal.bias', 'Front share of pushrod force', '%', 'Balance bar setting. 50 % is centred.', { min: 20, max: 80, step: 0.5 }),
        F('pedal.biasBarLen', 'Clevis spacing', 'mm', 'Distance between the two master cylinder clevises.', { min: 20, max: 150, step: 0.5 }),
        F('pedal.threadPitch', 'Adjuster thread pitch', 'mm', 'Travel of the pivot per turn of the adjuster.', { min: 0.25, max: 3, step: 0.05 })]],
      ['Master cylinders', [
        F('pedal.mcF', 'Front bore diameter', 'mm', 'Common bores: 5/8 in (15.9), 0.70 in (17.8), 3/4 in (19.05), 7/8 in (22.2), 15/16 in (23.8).', { min: 10, max: 32, step: 0.05, list: 'mcsizes' }),
        F('pedal.mcR', 'Rear bore diameter', 'mm', '', { min: 10, max: 32, step: 0.05, list: 'mcsizes' }),
        F('pedal.mcStroke', 'Stroke', 'mm', '', { min: 10, max: 60, step: 0.1 }),
        F('pedal.layout', 'Circuit layout', '', 'Front and rear split, or one circuit per caliper.', { type: 'select', options: [['FR', 'Front and rear'], ['4C', 'One per caliper']] }),
        F('pedal.ratedPressure', 'Component pressure rating', 'bar', 'Lowest rated pressure of the master cylinders, lines and calipers.', { min: 20, max: 400, step: 5 })]],
      ['Valves', [
        F('pedal.propValve', 'Rear proportioning valve', '', '', { type: 'toggle' }),
        F('pedal.propKnee', 'Knee pressure', 'bar', 'Rear pressure above which the valve starts to reduce pressure.', { min: 0, max: 150, step: 1 }),
        F('pedal.propRatio', 'Slope above knee', '', '', { min: 0.1, max: 1, step: 0.01 }),
        F('pedal.lrBiasF', 'Front right to left pressure ratio', '', 'Per-caliper limiter valve. 1.00 means equal pressure.', { min: 0.5, max: 1.5, step: 0.01 }),
        F('pedal.lrBiasR', 'Rear right to left pressure ratio', '', '', { min: 0.5, max: 1.5, step: 0.01 })]]
    ],
    brakes: [
      ['Front caliper', cal('brakesF', 'f')], ['Front rotor', rot('brakesF', 'f')],
      ['Rear caliper', cal('brakesR', 'r')], ['Rear rotor', rot('brakesR', 'r')]
    ],
    lines: [
      ['Hard lines', [
        F('hydraulics.lineLenF', 'Length, front circuit', 'm', '', { min: 0, max: 10, step: 0.05 }),
        F('hydraulics.lineLenR', 'Length, rear circuit', 'm', '', { min: 0, max: 10, step: 0.05 }),
        F('hydraulics.lineID', 'Inner diameter', 'mm', '', { min: 1, max: 8, step: 0.01 }),
        F('hydraulics.lineOD', 'Outer diameter', 'mm', '3/16 in tube is 4.76 mm.', { min: 2, max: 10, step: 0.01 }),
        F('hydraulics.lineE', 'Elastic modulus, E', 'GPa', 'Steel 200 to 210 GPa. Copper-nickel about 120 GPa.', { min: 50, max: 250, step: 1 })]],
      ['Hoses', [
        F('hydraulics.hosesF', 'Hoses in front circuit', '', '', { min: 0, max: 8, step: 1 }),
        F('hydraulics.hoseLenF', 'Length of each front hose', 'm', '', { min: 0, max: 2, step: 0.01 }),
        F('hydraulics.hosesR', 'Hoses in rear circuit', '', '', { min: 0, max: 8, step: 1 }),
        F('hydraulics.hoseLenR', 'Length of each rear hose', 'm', '', { min: 0, max: 2, step: 0.01 }),
        F('hydraulics.hoseExp', 'Volumetric expansion', 'cm<sup>3</sup>/m', 'Volume absorbed per metre of hose at 100 bar. Braided PTFE 0.3 to 0.6, rubber up to 3.', { min: 0, max: 5, step: 0.05 })]],
      ['Compliance', [
        F('hydraulics.Kmc', 'Master cylinder loss, K<sub>mc</sub>', 'cm<sup>3</sup>/MPa', '', { min: 0, max: 0.2, step: 0.001 }),
        F('hydraulics.padCs', 'Pad compressibility, C<sub>s</sub>', 'µm/MPa', '', { min: 0, max: 100, step: 0.1 })]],
      ['Fluid', [
        F('hydraulics.fluidK', 'Bulk modulus, K', 'GPa', 'DOT 4 at 20 °C is about 1.5 to 2.3 GPa.', { min: 0.5, max: 3, step: 0.05 }),
        F('hydraulics.airPct', 'Trapped air in active volume', '%', 'Vacuum bleeding leaves up to about 3 %.', { min: 0, max: 10, step: 0.1 }),
        F('hydraulics.Tamb', 'Ambient temperature', '°C', '', { min: -20, max: 50, step: 1 }),
        F('hydraulics.Top', 'Fluid operating temperature', '°C', '', { min: -20, max: 250, step: 1 })]]
    ],
    tyre: [
      ['Slip curve', [
        F('vehicle.muPeak', 'Peak adhesion, µ<sub>p</sub>', '', '', { min: 0.2, max: 2.5, step: 0.01 }),
        F('vehicle.sPeak', 'Slip at peak adhesion, s<sub>p</sub>', '', 'Longitudinal slip ratio where adhesion peaks. 0.08 to 0.15 for racing slicks.', { min: 0.02, max: 0.5, step: 0.01 }),
        F('vehicle.muLock', 'Locked-wheel adhesion, µ<sub>l</sub>', '', '', { min: 0.1, max: 2.5, step: 0.01 })]],
      ['Wheel and sidewall', [
        F('vehicle.Jhub', 'Hub inertia, I<sub>w</sub>', 'kg·m<sup>2</sup>', 'Rim, rotor and hub of one wheel.', { min: 0.01, max: 2, step: 0.005 }),
        F('vehicle.Jring', 'Tread ring inertia, I<sub>r</sub>', 'kg·m<sup>2</sup>', 'Belt and tread of one tyre.', { min: 0.01, max: 2, step: 0.005 }),
        F('vehicle.Kt', 'Sidewall torsional stiffness, K<sub>t</sub>', 'N·m/rad', '', { min: 1000, max: 200000, step: 100 }),
        F('vehicle.Ct', 'Sidewall torsional damping, C<sub>t</sub>', 'N·m·s/rad', '', { min: 0, max: 200, step: 0.5 })]],
      ['LuGre tread model', [
        F('sim.lugre.s0', 'Bristle stiffness, σ<sub>0</sub>', '1/m', '', { min: 5, max: 2000, step: 5 }),
        F('sim.lugre.s1', 'Bristle damping, σ<sub>1</sub>', 's/m', '', { min: 0, max: 20, step: 0.1 }),
        F('sim.lugre.s2', 'Viscous coefficient, σ<sub>2</sub>', 's/m', '', { min: 0, max: 0.1, step: 0.001 }),
        F('sim.lugre.vs', 'Stribeck velocity, v<sub>s</sub>', 'm/s', '', { min: 0.1, max: 50, step: 0.5 }),
        F('sim.lugre.L', 'Contact patch length, L<sub>c</sub>', 'm', '', { min: 0.02, max: 0.5, step: 0.01 })]]
    ],
    sim: [
      ['Stop', [
        F('sim.v0', 'Initial speed, v<sub>0</sub>', 'km/h', '', { min: 5, max: 200, step: 1 }),
        F('sim.profile', 'Pedal input', '', '', { type: 'select', options: [['step', 'Step'], ['ramp', 'Ramp and hold'], ['modulated', 'Peak, then 80 %'], ['custom', 'Custom table']] }),
        F('sim.Fmax', 'Peak pedal force', 'N', '', { min: 10, max: 2000, step: 5 }),
        F('sim.tRise', 'Rise time', 's', '', { min: 0.01, max: 3, step: 0.01 }),
        F('sim.custom', 'Custom input, time (s) and force (N) per line', '', '', { type: 'textarea', show: () => proj && proj.state.sim.profile === 'custom' }),
        F('sim.tau', 'Hydraulic time constant, τ', 's', '', { min: 0, max: 0.5, step: 0.005 }),
        F('sim.tEnd', 'Maximum simulated time', 's', '', { min: 1, max: 30, step: 0.5 })]],
      ['Tyre and wheel model', [
        F('sim.tyreModel', 'Tyre force model', '', 'Slip curve: fitted adhesion against slip. LuGre: bristle friction with stick and slip.', { type: 'select', options: [['slip', 'Slip curve'], ['lugre', 'LuGre']] }),
        F('sim.torsional', 'Sidewall torsion', '', 'Hub and tread ring joined by the sidewall stiffness and damping.', { type: 'toggle' }),
        F('sim.ay', 'Lateral acceleration during stop', 'g', '', { min: 0, max: 2.5, step: 0.05 })]]
    ],
    thermal: [
      ['Duty cycle', [
        F('thermal.laps', 'Laps', '', '', { min: 1, max: 60, step: 1 }),
        F('thermal.lapTime', 'Lap time', 's', '', { min: 10, max: 300, step: 1 }),
        F('thermal.stopsPerLap', 'Braking zones per lap', '', '', { min: 1, max: 30, step: 1 }),
        F('thermal.vHi', 'Entry speed', 'km/h', '', { min: 10, max: 200, step: 1 }),
        F('thermal.vLo', 'Exit speed', 'km/h', '', { min: 0, max: 200, step: 1 })]],
      ['Cooling', [
        F('thermal.hConv', 'Convection coefficient, h', 'W/(m<sup>2</sup>·K)', '', { min: 5, max: 500, step: 5 }),
        F('thermal.areaF', 'Front rotor cooled area', 'm<sup>2</sup>', 'Both faces plus the edge.', { min: 0.005, max: 0.5, step: 0.005 }),
        F('thermal.areaR', 'Rear rotor cooled area', 'm<sup>2</sup>', '', { min: 0.005, max: 0.5, step: 0.005 }),
        F('thermal.Tstart', 'Starting temperature', '°C', '', { min: -10, max: 300, step: 1 }),
        F('thermal.padMax', 'Pad temperature limit', '°C', '', { min: 100, max: 1200, step: 10 })]]
    ]
  };
  // every field once, so analysis pages can show the inputs that drive them
  const ALL = {}, HOME = {}, CAT = {};
  ['vehicle', 'suspension', 'pedal', 'brakes', 'lines', 'tyre', 'sim', 'thermal'].forEach(pg => GRIDS[pg].forEach(([cat, fs]) => fs.forEach(f => { if (!ALL[f.path]) { ALL[f.path] = f; HOME[f.path] = pg; CAT[f.path] = cat; } })));
  const pick = (...ps) => ps.map(p => Array.isArray(p) ? Object.assign({}, ALL[p[0]], { label: p[1] }) : ALL[p]);
  GRIDS.project = [['Project', [
    F('meta.name', 'Project name', '', 'Shown in the title bar, the project tree and the report.', { type: 'text' }),
    F('meta.car', 'Car', '', 'For example the car name and year.', { type: 'text' }),
    F('meta.team', 'Team', '', '', { type: 'text' }),
    F('meta.notes', 'Notes', '', '', { type: 'textarea' })]]];
  GRIDS.balanceIn = [
    ['Analysis conditions', [F('view.mu', 'Road adhesion, µ', '', 'Adhesion for this analysis only. The project value is on the Vehicle page.', { min: 0.2, max: 2.5, step: 0.05 }), F('view.speed', 'Speed', 'km/h', 'Speed sets the downforce. Use 0 for a standing start.', { min: 0, max: 200, step: 5 })]],
    ['Brake system', pick('pedal.bias', ['pedal.mcF', 'Front master cylinder bore'], ['pedal.mcR', 'Rear master cylinder bore'], ['brakesF.padMu', 'Front pad friction, µ<sub>f</sub>'], ['brakesR.padMu', 'Rear pad friction, µ<sub>r</sub>'], 'pedal.propValve', ['pedal.propKnee', 'Valve knee pressure'], ['pedal.propRatio', 'Valve slope above knee'])]];
  GRIDS.pressureIn = [['Pedal box', pick('pedal.ratio', 'pedal.driverForce', 'pedal.bias')], ['Master cylinders', pick(['pedal.mcF', 'Front bore diameter'], ['pedal.mcR', 'Rear bore diameter'], 'pedal.ratedPressure')]];
  GRIDS.volumeIn = [['Pedal box', pick('pedal.ratio', 'pedal.pedalTravelMax', 'pedal.freePlay', ['pedal.mcStroke', 'Master cylinder stroke'])], ['Calipers', pick(['brakesF.clearance', 'Front running clearance'], ['brakesR.clearance', 'Rear running clearance'], ['brakesF.Kc', 'Front caliper deformation, K<sub>cf</sub>'], ['brakesR.Kc', 'Rear caliper deformation, K<sub>cr</sub>'])], ['Fluid', pick('hydraulics.airPct', ['hydraulics.fluidK', 'Fluid bulk modulus, K'], ['hydraulics.hoseExp', 'Hose volumetric expansion'])]];
  GRIDS.cornerIn = [
    ['Operating point', [F('view.ay', 'Lateral acceleration, a<sub>y</sub>', 'g', 'Steady lateral acceleration of the turn. This analysis only.', { min: 0, max: 2.5, step: 0.05 }), F('view.Fp', 'Pedal force', 'N', 'Brake pedal force applied in the turn. This analysis only.', { min: 0, max: 2000, step: 5 })]],
    ['Roll', pick('vehicle.rcF', 'vehicle.rcR', 'vehicle.rollKF', 'vehicle.rollKR')]];
  function cal(k, s) {
    return [
      F(k + '.type', 'Type', '', '', { type: 'select', options: [['fixed', 'Fixed, opposed pistons'], ['floating', 'Floating']] }),
      F(k + '.pistons', 'Pistons per pad side', '', 'For a floating caliper, the pistons on the piston side.', { min: 1, max: 6, step: 1 }),
      F(k + '.pistonD', 'Piston diameter', 'mm', '', { min: 10, max: 60, step: 0.1 }),
      F(k + '.padMu', `Pad friction coefficient, µ<sub>${s}</sub>`, '', '', { min: 0.1, max: 0.9, step: 0.01 }),
      F(k + '.clearance', 'Running clearance, total', 'mm', 'Sum of both pad gaps.', { min: 0, max: 2, step: 0.01 }),
      F(k + '.Kc', `Caliper deformation, K<sub>c${s}</sub>`, 'cm<sup>3</sup>/MPa', 'Fluid volume absorbed by body deflection and seals.', { min: 0, max: 0.5, step: 0.005 })];
  }
  function rot(k) {
    return [
      F(k + '.rotorOD', 'Outer diameter', 'mm', '', { min: 100, max: 400, step: 1 }),
      F(k + '.padH', 'Pad radial height', 'mm', 'Effective radius = outer radius minus half the pad height.', { min: 5, max: 80, step: 0.5 }),
      F(k + '.rotorMass', 'Mass', 'kg', '', { min: 0.05, max: 10, step: 0.01 }),
      F(k + '.rotorC', 'Specific heat capacity', 'J/(kg·K)', 'Steel about 460, cast iron about 500.', { min: 100, max: 2000, step: 10 })];
  }

  // ------------------------------------------------------------------ property grid
  function rowHTML(f) {
    if (f.show && !f.show()) return '';
    const v = f.path.startsWith('view.') ? view[f.path.slice(5)] : get(proj.state, f.path), id = 'p_' + f.path.replace(/\./g, '_');
    const lab = `<td class="lab" title="${esc(f.desc.replace(/<[^>]+>/g, ''))}">${f.label}</td>`;
    if (f.type === 'select') return `<tr class="row" data-desc="${esc(f.desc)}" data-lab="${esc(f.label)}">${lab}<td class="val" colspan="2"><select id="${id}" data-path="${f.path}">${f.options.map(o => `<option value="${o[0]}" ${o[0] === v ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></td></tr>`;
    if (f.type === 'toggle') return `<tr class="row" data-desc="${esc(f.desc)}" data-lab="${esc(f.label)}">${lab}<td class="val" colspan="2"><div class="chk"><input type="checkbox" id="${id}" data-path="${f.path}" ${v ? 'checked' : ''}></div></td></tr>`;
    if (f.type === 'text') return `<tr class="row" data-desc="${esc(f.desc)}" data-lab="${esc(f.label)}">${lab}<td class="val" colspan="2"><input type="text" id="${id}" data-path="${f.path}" value="${esc(v || '')}" style="text-align:left"></td></tr>`;
    if (f.type === 'textarea') return `<tr class="wide"><td colspan="3"><div style="padding:4px 8px 2px;color:var(--text2)">${f.label}</div><textarea id="${id}" data-path="${f.path}" spellcheck="false">${esc(v || '')}</textarea></td></tr>`;
    return `<tr class="row" data-desc="${esc(f.desc)}" data-lab="${esc(f.label)}">${lab}<td class="val"><input type="number" id="${id}" data-path="${f.path}" value="${v}" step="${f.step || 'any'}" ${f.min != null ? `data-min="${f.min}"` : ''} ${f.max != null ? `data-max="${f.max}"` : ''} ${f.list ? `list="${f.list}"` : ''}></td><td class="unit">${f.unit}</td></tr>`;
  }
  function gridHTML(key, extra) {
    const cats = GRIDS[key];
    return `<div class="pgrid" data-grid="${key}"><table><colgroup><col class="c1"><col><col class="c3"></colgroup><tbody>${cats.map(([c, fs], i) => `<tr class="cat" data-cat="${key}${i}"><td colspan="3">${c}</td></tr>${fs.map(rowHTML).join('').replace(/<tr class="(row|wide)"/g, `<tr data-in="${key}${i}" class="$1"`)}`).join('')}${extra || ''}</tbody></table><div class="desc"><b>&nbsp;</b>Select a property to see its description.</div></div>`;
  }
  function refreshGrids() { $$('.pgrid[data-grid]').forEach(g => { const k = g.dataset.grid; if (GRIDS[k]) g.outerHTML = gridHTML(k); }); }

  // ------------------------------------------------------------------ editing, undo
  function commit(path, v) {
    const before = JSON.stringify(proj.state);
    const now = Date.now();
    if (!(path === lastPath && now - lastTime < 1200)) { undoStack.push(before); if (undoStack.length > 200) undoStack.shift(); redoStack = []; }
    lastPath = path; lastTime = now;
    set(proj.state, path, v);
    markDirty(); refresh(false);
  }
  function undo() { if (!proj || !undoStack.length) return; redoStack.push(JSON.stringify(proj.state)); proj.state = JSON.parse(undoStack.pop()); lastPath = ''; markDirty(); refresh(true); }
  function redo() { if (!proj || !redoStack.length) return; undoStack.push(JSON.stringify(proj.state)); proj.state = JSON.parse(redoStack.pop()); lastPath = ''; markDirty(); refresh(true); }
  function markDirty() { if (proj) { proj.dirty = true; updateTitle(); } }

  document.addEventListener('change', onField, true);
  document.addEventListener('input', (e) => { if (e.target.matches('.pgrid input[type=number], .pgrid input[type=text], .pgrid textarea')) { clearTimeout(e.target._t); e.target._t = setTimeout(() => onField(e), 450); } }, true);
  function onField(e) {
    const el = e.target; const path = el.dataset && el.dataset.path; if (!path || !proj || !el.closest('.pgrid')) return;
    let v;
    if (el.type === 'checkbox') v = el.checked;
    else if (el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.type === 'text') v = el.value;
    else {
      v = parseFloat(el.value);
      const mn = el.dataset.min != null ? +el.dataset.min : -Infinity, mx = el.dataset.max != null ? +el.dataset.max : Infinity;
      if (!isFinite(v) || v < mn || v > mx) { el.classList.add('bad'); el.title = `Enter a value from ${mn} to ${mx}.`; status(`Value out of range. Enter a value from ${mn} to ${mx}.`); return; }
      el.classList.remove('bad'); el.title = '';
    }
    if (path.startsWith('view.')) { view[path.slice(5)] = v; renderPage(); return; }
    if (get(proj.state, path) === v) return;
    commit(path, v);
    if (path === 'meta.name') buildTree();
    if (path === 'sim.profile') refreshGrids();
  }
  document.addEventListener('focusin', (e) => { const tr = e.target.closest && e.target.closest('.pgrid tr.row'); if (tr) showDesc(tr); });
  document.addEventListener('mouseover', (e) => { const tr = e.target.closest && e.target.closest('.pgrid tr.row'); if (tr && !tr.closest('.pgrid').contains(document.activeElement)) showDesc(tr); });
  function showDesc(tr) { const d = tr.closest('.pgrid').querySelector('.desc'); d.innerHTML = `<b>${tr.dataset.lab}</b>${tr.dataset.desc || '&nbsp;'}`; }
  document.addEventListener('click', (e) => {
    const c = e.target.closest && e.target.closest('.pgrid tr.cat'); if (!c) return;
    c.classList.toggle('closed'); const k = c.dataset.cat; $$(`tr[data-in="${k}"]`, c.closest('table')).forEach(r => r.style.display = c.classList.contains('closed') ? 'none' : '');
  });

  // ------------------------------------------------------------------ shell
  function buildShell() {
    $('#qat').innerHTML = `${logo}<button class="qbtn" id="qSave" title="Save (Ctrl+S)">${svg16('save')}</button><button class="qbtn" id="qUndo" title="Undo (Ctrl+Z)">${svg16('undo')}</button><button class="qbtn" id="qRedo" title="Redo (Ctrl+Y)">${svg16('redo')}</button><span class="sep"></span><div class="title" id="wtitle"></div><span class="lic" id="qlic"></span>`;
    $('#tabs').innerHTML = `<button class="tab file" id="tFile">File</button><button class="tab on" data-tab="home">Home</button><button class="tab" data-tab="analysis">Analysis</button><button class="tab" data-tab="view">View</button>`;
    $('#qSave').onclick = () => save(false); $('#qUndo').onclick = undo; $('#qRedo').onclick = redo;
    $('#tFile').onclick = () => openBackstage();
    $$('#tabs [data-tab]').forEach(t => t.onclick = () => { $$('#tabs .tab').forEach(x => x.classList.remove('on')); t.classList.add('on'); renderRibbon(t.dataset.tab); });
    renderRibbon('home');
    $('#mcsizes').innerHTML = MC.map(v => `<option value="${v}">`).join('');
    // keyboard
    document.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
      if (c && k === 's') { e.preventDefault(); save(e.shiftKey); }
      else if (c && k === 'o') { e.preventDefault(); openFile(); }
      else if (c && k === 'n') { e.preventDefault(); openBackstage('new'); }
      else if (c && k === 'p') { e.preventDefault(); exportPDF(); }
      else if (c && k === 'z' && !isEditing(e)) { e.preventDefault(); undo(); }
      else if (c && (k === 'y' || (k === 'z' && e.shiftKey)) && !isEditing(e)) { e.preventDefault(); redo(); }
      else if (c && k === 'f') { e.preventDefault(); const f = $('#find'); if (f) { if (!settings.showTree) { settings.showTree = true; applyPanels(); } f.focus(); } }
      else if (k === 'f5') { e.preventDefault(); if (proj) go('sim', true); }
      else if (k === 'f1') { e.preventDefault(); openBackstage('help'); }
      else if (k === 'escape') { if ($('.dlg-bg.on')) closeDialog(null); else if ($('#bs').classList.contains('on') && proj && LIC.valid) closeBackstage(); }
    });
    const isEditing = (e) => /INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox' && e.target.type !== 'range';
    host.onCloseRequest(() => exitApp());
    host.onOpenPath((p) => openFile(p));
  }
  function rb(id, icon, label, opts) { opts = opts || {}; return `<button class="rbig ${opts.on ? 'on' : ''}" id="${id}" ${opts.dis ? 'disabled' : ''} title="${esc(opts.tip || label.replace(/<br>/g, ' '))}">${svg16(icon, 30)}<span>${label}</span></button>`; }
  function rs(id, icon, label, opts) { opts = opts || {}; return `<button class="rsmall ${opts.on ? 'on' : ''}" id="${id}" ${opts.dis ? 'disabled' : ''} title="${esc(opts.tip || label)}">${svg16(icon)}<span>${label}</span></button>`; }
  const grp = (label, inner) => `<div class="rgroup"><div class="items">${inner}</div><div class="glabel">${label}</div></div>`;
  let ribbonTab = 'home';
  function renderRibbon(tab) {
    ribbonTab = tab || ribbonTab; const off = !proj || !LIC.valid;
    let h = '';
    if (ribbonTab === 'home') {
      h = grp('Project', rb('rSave', 'save', 'Save', { dis: off }) + `<div class="rsmall-col">${rs('rSaveAs', 'saveas', 'Save As', { dis: off })}${rs('rUndo', 'undo', 'Undo', { dis: off || !undoStack.length })}${rs('rRedo', 'redo', 'Redo', { dis: off || !redoStack.length })}</div>`) +
        grp('Balance bar', `<div class="rsmall-col"><div class="rfield"><label for="rBias">Front share</label><input id="rBias" type="number" step="0.5" min="20" max="80" ${off ? 'disabled' : ''} value="${proj ? proj.state.pedal.bias : ''}"><span>%</span></div>${rs('rApply', 'apply', 'Apply recommended', { dis: off })}</div>`) +
        grp('Baseline', rb('rBase', 'base', 'Set<br>baseline', { dis: off || !has('compare'), tip: 'Store the current design as the comparison baseline' }) + rb('rCompare', 'compare', 'Compare', { dis: off || !has('compare') })) +
        grp('Run', rb('rSim', 'run', 'Stop<br>simulation', { dis: off, tip: 'Run the stop simulation (F5)' }) + rb('rSweep', 'sweep', 'Sensitivity<br>study', { dis: off || !has('sweep') })) +
        grp('Export', rb('rPdf', 'pdf', 'PDF<br>report', { dis: off || !has('report'), tip: 'Export a PDF design report (Ctrl+P)' }) + `<div class="rsmall-col">${rs('rCsv', 'csv', 'Results CSV', { dis: off })}${rs('rCsvSim', 'csv', 'Simulation CSV', { dis: off })}</div>`);
    } else if (ribbonTab === 'analysis') {
      const a = (id, lab, f) => rb('ra_' + id, f === 'chk' ? 'check' : 'chart', lab, { dis: off || (PAGES.find(p => p.id === id).feature && !has(PAGES.find(p => p.id === id).feature)), on: page === id });
      h = grp('Static', a('balance', 'Brake<br>balance') + a('pressure', 'Pressure and<br>deceleration') + a('volume', 'Fluid volume<br>and travel')) +
        grp('Dynamic', a('sim', 'Stop<br>simulation') + a('corner', 'Braking<br>in a turn') + a('thermal', 'Rotor<br>temperature')) +
        grp('Studies', a('sweep', 'Sensitivity<br>study') + a('compare', 'Design<br>comparison')) +
        grp('Results', a('checks', 'Design<br>checks', 'chk'));
    } else {
      h = grp('Panels', `<div class="rsmall-col">${rs('rTree', 'tree', (settings.showTree ? '✓ ' : '') + 'Project tree')}${rs('rMsgs', 'msgs', (settings.showMsgs ? '✓ ' : '') + 'Messages')}</div>`) +
        grp('Plot style', rb('rMono', 'mono', 'Publication', { on: settings.mono, tip: 'Black curves told apart by line style' }) + rb('rColour', 'colour', 'Colour', { on: !settings.mono }) + `<div class="rsmall-col">${rs('rReadout', 'cross', (settings.readout ? '✓ ' : '') + 'Cursor readout')}</div>`) +
        grp('Zoom', rb('rZin', 'zin', 'Zoom in') + rb('rZout', 'zout', 'Zoom out') + rb('rZ100', 'z100', '100 %'));
    }
    $('#ribbon').innerHTML = h;
    const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
    on('rSave', () => save(false)); on('rSaveAs', () => save(true)); on('rUndo', undo); on('rRedo', redo);
    on('rApply', applyRecommended); on('rBase', setBaseline); on('rCompare', () => go('compare'));
    on('rSim', () => go('sim', true)); on('rSweep', () => go('sweep')); on('rPdf', exportPDF); on('rCsv', exportResultsCSV); on('rCsvSim', exportSimCSV);
    PAGES.forEach(p => on('ra_' + p.id, () => go(p.id)));
    on('rTree', () => { settings.showTree = !settings.showTree; saveSettings(); applyPanels(); renderRibbon(); });
    on('rMsgs', () => { settings.showMsgs = !settings.showMsgs; saveSettings(); applyPanels(); renderRibbon(); });
    on('rMono', () => { settings.mono = true; saveSettings(); applyPlotSettings(); renderRibbon(); renderPage(); });
    on('rColour', () => { settings.mono = false; saveSettings(); applyPlotSettings(); renderRibbon(); renderPage(); });
    on('rReadout', () => { settings.readout = !settings.readout; saveSettings(); applyPlotSettings(); renderRibbon(); renderPage(); });
    on('rZin', () => zoom(0.1)); on('rZout', () => zoom(-0.1)); on('rZ100', () => zoom(0));
    const rBias = $('#rBias'); if (rBias) rBias.onchange = () => { const v = parseFloat(rBias.value); if (isFinite(v) && v >= 20 && v <= 80) { commit('pedal.bias', v); refreshGrids(); } else rBias.value = proj.state.pedal.bias; };
  }
  function zoom(d) { settings.zoom = d === 0 ? 1 : Math.round(Math.min(1.6, Math.max(0.7, settings.zoom + d)) * 10) / 10; host.zoom(settings.zoom); saveSettings(); status(`Zoom ${Math.round(settings.zoom * 100)} %`); setTimeout(renderPage, 80); }
  function applyPanels() {
    $('#body').classList.toggle('notree', !settings.showTree); $('#msgs').classList.toggle('hide', !settings.showMsgs); $('#msgs').classList.toggle('shut', !settings.msgsOpen);
    $('#msgToggle').textContent = settings.msgsOpen ? '▾' : '▴'; $('#msgToggle').title = settings.msgsOpen ? 'Collapse messages' : 'Expand messages';
    if (settings.treeW) $('#body').style.gridTemplateColumns = settings.showTree ? `${settings.treeW}px 5px 1fr` : '';
    setTimeout(renderPage, 30);
  }
  function bindPanels() {
    $('#msgHead').onclick = (e) => { if (e.target.closest('#msgClose')) return; settings.msgsOpen = !settings.msgsOpen; saveSettings(); applyPanels(); };
    $('#msgClose').onclick = () => { settings.showMsgs = false; saveSettings(); applyPanels(); renderRibbon(); };
    const sp = $('.splitter');
    sp.onmousedown = (e) => {
      e.preventDefault(); document.body.style.cursor = 'col-resize';
      const mv = (ev) => { settings.treeW = Math.max(170, Math.min(480, ev.clientX)); $('#body').style.gridTemplateColumns = `${settings.treeW}px 5px 1fr`; };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); document.body.style.cursor = ''; saveSettings(); renderPage(); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    };
    sp.ondblclick = () => { settings.treeW = 252; saveSettings(); applyPanels(); };
  }
  function applyPlotSettings() { P.opts.mono = settings.mono; P.opts.readout = settings.readout; P.opts.width = settings.lineWidth; }

  const collapsed = new Set();
  function buildTree() {
    if (!proj) { $('#tree').innerHTML = `<div class="phead"><span>Project</span></div><div class="note" style="padding:8px 12px">No project open.</div>`; return; }
    const groups = ['Inputs', 'Analyses', 'Studies', 'Results'];
    let h = `<div class="tsearch"><input type="search" id="find" placeholder="Find a parameter (Ctrl+F)" autocomplete="off" spellcheck="false"><div class="tfind" id="findList"></div></div>`;
    h += `<div class="tnode ${page === 'project' ? 'on' : ''}" data-page="project" style="--d:0" title="Project properties">${svg16('car')}<span><b>${esc(proj.state.meta.name)}</b>${proj.dirty ? ' *' : ''}</span></div>`;
    groups.forEach(gname => {
      const shut = collapsed.has(gname);
      h += `<div class="tnode folder" data-folder="${gname}" style="--d:1"><span class="tw">${shut ? '▸' : '▾'}</span>${svg16('folder')}<span>${gname}</span></div>`;
      if (shut) return;
      PAGES.filter(p => p.group === gname).forEach((p, i) => {
        const locked = p.feature && !has(p.feature);
        h += `<div class="tnode ${page === p.id ? 'on' : ''} ${locked ? 'locked' : ''}" data-page="${p.id}" style="--d:2" title="${locked ? 'Not included in your licence edition' : esc(p.sub || '')}"><span class="tw"></span>${svg16(locked ? 'lock' : p.icon)}${gname === 'Inputs' ? `<span class="stepn">${i + 1}</span>` : ''}<span>${p.label}</span><i class="st" id="st_${p.id}"></i></div>`;
      });
    });
    $('#tree').innerHTML = h;
    $$('#tree [data-page]').forEach(n => n.onclick = () => go(n.dataset.page));
    $$('#tree [data-folder]').forEach(n => n.onclick = () => { const g = n.dataset.folder; collapsed.has(g) ? collapsed.delete(g) : collapsed.add(g); buildTree(); });
    bindFind();
    treeStatus();
  }
  // parameter search
  const PLAIN = (h) => String(h).replace(/<sub>(.*?)<\/sub>/g, '$1').replace(/<sup>(.*?)<\/sup>/g, '$1').replace(/<[^>]+>/g, '');
  function bindFind() {
    const inp = $('#find'), list = $('#findList'); let sel = 0, hits = [];
    const show = () => {
      const q = inp.value.trim().toLowerCase(); if (!q) { list.style.display = 'none'; return; }
      hits = Object.keys(ALL).map(pth => ({ pth, f: ALL[pth], pg: HOME[pth] })).filter(o => (PLAIN(o.f.label) + ' ' + PLAIN(o.f.desc) + ' ' + CAT[o.pth]).toLowerCase().includes(q)).slice(0, 12);
      PAGES.filter(p => p.label.toLowerCase().includes(q)).forEach(p => hits.unshift({ page: p.id, label: p.label }));
      hits = hits.slice(0, 14); sel = 0;
      list.innerHTML = hits.length ? hits.map((o, i) => o.page ? `<div class="fi ${i === sel ? 'on' : ''}" data-i="${i}"><b>${o.label}</b><span>Page</span></div>` : `<div class="fi ${i === sel ? 'on' : ''}" data-i="${i}">${o.f.label}<span>${CAT[o.pth]}</span></div>`).join('') : '<div class="fi none">No matching parameter</div>';
      list.style.display = 'block';
      $$('.fi[data-i]', list).forEach(d => d.onmousedown = (e) => { e.preventDefault(); pickHit(hits[+d.dataset.i]); });
    };
    const pickHit = (o) => { if (!o) return; inp.value = ''; list.style.display = 'none'; if (o.page) go(o.page); else focusField(o.pg, o.pth); };
    inp.oninput = show;
    inp.onkeydown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(hits.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); $$('.fi', list).forEach((d, i) => d.classList.toggle('on', i === sel)); }
      else if (e.key === 'Enter') { e.preventDefault(); pickHit(hits[sel]); }
      else if (e.key === 'Escape') { inp.value = ''; list.style.display = 'none'; inp.blur(); }
    };
    inp.onblur = () => setTimeout(() => list.style.display = 'none', 150);
  }
  function focusField(pg, pth) {
    go(pg);
    setTimeout(() => {
      const el = document.getElementById('p_' + pth.replace(/\./g, '_')); if (!el) return;
      const tr = el.closest('tr'); const cat = tr && tr.dataset.in && document.querySelector(`tr.cat[data-cat="${tr.dataset.in}"]`);
      if (cat && cat.classList.contains('closed')) cat.click();
      el.scrollIntoView({ block: 'center' }); el.focus(); if (el.select) el.select();
      tr.classList.add('flash'); setTimeout(() => tr.classList.remove('flash'), 1600);
    }, 60);
  }
  function treeStatus() {
    if (!A) return;
    const lv = (pid) => { const cs = A.checks.filter(c => c.page === pid); return cs.some(c => c.level === 'fail') ? 'fail' : cs.some(c => c.level === 'warn') ? 'warn' : ''; };
    PAGES.forEach(p => { const e = $('#st_' + p.id); if (e) e.className = 'st ' + (p.id === 'checks' ? (A.checks.some(c => c.level === 'fail') ? 'fail' : A.checks.some(c => c.level === 'warn') ? 'warn' : '') : lv(p.id)); });
  }
  function updateTitle() {
    $('#wtitle').innerHTML = proj ? `<b>${esc(proj.state.meta.name)}${proj.dirty ? ' *' : ''}</b> &nbsp;${proj.path ? esc(proj.path) : 'Not saved'} &nbsp;-&nbsp; Brake Design Studio` : 'Brake Design Studio';
    document.title = proj ? `${proj.state.meta.name}${proj.dirty ? ' *' : ''} - Brake Design Studio` : 'Brake Design Studio';
    $('#qlic').textContent = LIC.valid ? `${edName(LIC.license.ed)} licence${LIC.daysLeft != null && LIC.daysLeft <= 30 ? `, ${LIC.daysLeft} days left` : ''}` : 'Not activated';
    $('#qlic').className = 'lic ' + (LIC.valid ? '' : 'bad');
    $('#qSave').disabled = !proj || !LIC.valid; $('#qUndo').disabled = !proj || !undoStack.length; $('#qRedo').disabled = !proj || !redoStack.length;
    const ph = $('.phead span:last-child'); if (ph) ph.textContent = proj && proj.dirty ? 'Modified' : '';
  }
  const edName = (e) => ({ student: 'Student', team: 'Team', professional: 'Professional' })[e] || 'Standard';

  // ------------------------------------------------------------------ compute & render
  function refresh(full) {
    if (!proj) return;
    A = B.analyse(proj.state);
    if (view.mu == null) view.mu = proj.state.vehicle.muPeak;
    if (full) { refreshGrids(); buildTree(); }
    updateTitle(); renderMessages(); renderStatus(); treeStatus();
    if (ribbonTab === 'home') { const rb2 = $('#rBias'); if (rb2 && document.activeElement !== rb2) rb2.value = proj.state.pedal.bias; ['rUndo', 'rRedo'].forEach(id => { const b = $('#' + id); if (b) b.disabled = id === 'rUndo' ? !undoStack.length : !redoStack.length; }); }
    renderPage();
  }
  function renderStatus() {
    if (!proj || !A) { $('#status').innerHTML = `<span class="s">${LIC.valid ? 'Ready' : 'Licence required'}</span><span class="grow"></span>`; return; }
    const n = { fail: 0, warn: 0 }; A.checks.forEach(c => { if (n[c.level] != null) n[c.level]++; });
    $('#status').innerHTML = `<span class="s" id="stMsg">Ready</span><button data-sgo="balance" title="Open Brake balance">Balance bar ${fx(proj.state.pedal.bias, 1)} %</button><button data-sgo="balance" title="Open Brake balance">Front share ${fx(A.D * 100, 1)} % (ideal ${fx(A.idealStatic * 100, 1)} %)</button><button data-sgo="pressure" title="Open Pressure and deceleration">Lock force ${fx(A.lf.F)} / ${fx(A.lf.R)} N</button><button data-sgo="volume" title="Open Fluid volume and travel">Travel at lock ${fx(A.travelLock * 1000, 1)} mm</button><span class="grow"></span><button id="stChecks" title="Show messages">${n.fail} errors, ${n.warn} warnings</button><span class="s">${Math.round(settings.zoom * 100)} %</span>`;
    $('#stChecks').onclick = () => { settings.showMsgs = true; settings.msgsOpen = true; saveSettings(); applyPanels(); renderRibbon(); };
    $$('#status [data-sgo]').forEach(b => b.onclick = () => go(b.dataset.sgo));
  }
  let stT = null;
  function status(msg) { const e = $('#stMsg'); if (e) { e.textContent = msg; clearTimeout(stT); stT = setTimeout(() => { const x = $('#stMsg'); if (x) x.textContent = 'Ready'; }, 4000); } }
  function renderMessages() {
    if (!proj || !A) { $('#msgList').innerHTML = ''; $('#msgCount').textContent = ''; return; }
    const order = { fail: 0, warn: 1, pass: 2 };
    const cs = A.checks.slice().sort((a, b) => order[a.level] - order[b.level]);
    const n = { fail: 0, warn: 0, pass: 0 }; cs.forEach(c => n[c.level]++);
    $('#msgCount').innerHTML = `<span><span class="mi fail">!</span>${n.fail} errors</span><span><span class="mi warn">!</span>${n.warn} warnings</span><span><span class="mi pass">✓</span>${n.pass} passed</span>`;
    $('#msgList').innerHTML = `<table>${cs.map(c => `<tr data-go="${c.page}" title="Open ${esc((PAGES.find(p => p.id === c.page) || {}).label || '')}"><td><span class="mi ${c.level}">${c.level === 'pass' ? '✓' : '!'}</span>${c.title}</td><td class="d">${c.detail}</td><td style="color:var(--text3)">${c.rule}</td></tr>`).join('')}</table>`;
    $$('#msgList tr').forEach(r => r.onclick = () => go(r.dataset.go));
  }

  function go(id, run) {
    if (!proj || !LIC.valid) return;
    const pg = PAGES.find(p => p.id === id); if (!pg) return;
    page = id;
    $$('#tree .tnode[data-page]').forEach(n => n.classList.toggle('on', n.dataset.page === id));
    if (ribbonTab === 'analysis') renderRibbon();
    buildDoc();
    if (run && id === 'sim') runSim(true);
  }

  // documents are rebuilt on navigation; outputs are refreshed on every change
  function buildDoc() {
    const pg = PAGES.find(p => p.id === page);
    const ws = $('#work');
    if (pg.feature && !has(pg.feature)) {
      ws.innerHTML = `<div class="doc on"><div class="dochead"><h1>${pg.label}</h1></div><div class="box" style="max-width:560px"><div class="bb"><p style="margin-top:0">${pg.label} is included in the Team and Professional editions. Your licence is ${edName(LIC.license.ed)}.</p><button class="btn" id="goLic">Open licence</button></div></div></div>`;
      $('#goLic').onclick = () => openBackstage('licence'); return;
    }
    const D = DOCS[page];
    if (D.pre) D.pre();
    const order = PAGES.map(p => p.id), k = order.indexOf(page), prev = PAGES[k - 1], next = PAGES[k + 1];
    const nav = `${prev ? `<button class="btn" id="navPrev" title="${esc(prev.label)}">‹ Back</button>` : ''}${next ? `<button class="btn" id="navNext" title="Go to ${esc(next.label)}">Next: ${next.label} ›</button>` : ''}`;
    ws.innerHTML = `<div class="doc on" id="doc_${page}"><div class="dochead"><div><h1>${pg.label}</h1><div class="sub">${pg.sub || ''}</div></div><div class="acts">${D.acts ? D.acts() + '<span class="vsep"></span>' : ''}${nav}</div></div>${D.layout()}</div>`;
    if (prev) $('#navPrev').onclick = () => go(prev.id); if (next) $('#navNext').onclick = () => go(next.id);
    if (D.bind) D.bind();
    ws.scrollTop = 0;
    renderPage();
  }
  function renderPage() {
    if (!proj || !LIC.valid || !A) return;
    const D = DOCS[page]; if (!D || !$('#doc_' + page)) return;
    figN = 0; D.render();
  }

  // figure helper
  let figN = 0;
  const FIGS = {};
  function fig(id, opts) {
    opts = opts || {};
    return `<div class="figure ${opts.wide ? 'wide' : ''}" id="fg_${id}"><div class="plot" id="pl_${id}"></div><div class="fbar"><div class="cap" id="cp_${id}"></div><div class="ftools"><button data-f="${id}" data-a="png" title="Copy the figure to the clipboard">Copy</button><button data-f="${id}" data-a="svg" title="Save as SVG vector image">SVG</button><button data-f="${id}" data-a="pngs" title="Save as PNG image">PNG</button><button data-f="${id}" data-a="csv" title="Save the plotted data as CSV">Data</button></div></div></div>`;
  }
  function caption(id, title, msg) { $('#cp_' + id).innerHTML = `<b class="fn"></b> ${title}${msg ? ' ' + msg : ''}`; renumber(); }
  function renumber() { $$('#work .figure .cap .fn').forEach((b, i) => { b.textContent = `Figure ${i + 1}.`; }); }
  function drawLine(id, spec, title, msg) {
    const el = $('#pl_' + id); if (!el) return;
    spec.aspect = el.closest('.figure').classList.contains('wide') ? 0.42 : 0.8;
    FIGS[id] = P.line(el, spec); caption(id, title, msg);
  }
  function drawBars(id, spec, title, msg) {
    const el = $('#pl_' + id); if (!el) return;
    FIGS[id] = P.bars(el, spec); caption(id, title, msg);
  }
  function drawFig(id, svgText, title, msg) {
    const el = $('#pl_' + id); if (!el) return;
    el.innerHTML = svgText; el.classList.add('drawing');
    FIGS[id] = { svg: () => svgText.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), csv: () => '' };
    const b = $(`#fg_${id} [data-a="csv"]`); if (b) b.style.display = 'none';
    caption(id, title, msg);
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('.ftools button'); if (!b) return;
    const f = FIGS[b.dataset.f]; if (!f) return;
    const name = `${safeName()}_${b.dataset.f}`;
    if (b.dataset.a === 'svg') { await exportFile(name + '.svg', f.svg(), 'SVG image'); }
    else if (b.dataset.a === 'csv') { await exportFile(name + '.csv', f.csv(), 'CSV'); }
    else {
      const png = await P.toPNG(f.svg(), 3);
      if (b.dataset.a === 'pngs') await exportFile(name + '.png', png, 'PNG image');
      else { try { if (host.clipboard) await host.clipboard.image(png); else { const blob = await (await fetch(png)).blob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); } status('Figure copied to the clipboard'); toast('Figure copied. Paste it into your report or slides.'); } catch (err) { toast('Could not copy the figure. Use PNG instead.'); } }
    }
  });
  const tbl = (caption, head, rows, opts) => `<table class="sci">${caption ? `<caption>${caption}</caption>` : ''}<thead><tr>${head.map((h, i) => `<th class="${i && (!opts || !opts.textCols || !opts.textCols.includes(i)) ? 'n' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r._cls || ''}">${r.map((c, i) => `<td class="${i && (!opts || !opts.textCols || !opts.textCols.includes(i)) ? 'n' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  let tabN = 0;
  const T = (title) => `<b>Table ${++tabN}.</b> ${title}`;

  // ------------------------------------------------------------------ documents
  const page2 = (inputs, res) => `<div class="cols"><div class="stack">${inputs}</div><div class="stack">${res}</div></div>`;
  const sweepLines = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
  const DOCS = {
    project: {
      layout: () => page2(gridHTML('project'), `<div id="pjT"></div><div id="pjS"></div>`),
      render() {
        tabN = 0;
        $('#pjT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Project file'), ['Property', 'Value'], [['File', proj.path ? esc(proj.path) : 'Not saved yet'], ['Unsaved changes', proj.dirty ? 'Yes' : 'No'], ['Licence', `${esc(LIC.license.id)}, ${edName(LIC.license.ed)}`]], { textCols: [1] })}</div></div>`;
        const steps = PAGES.filter(p => p.group === 'Inputs' || p.group === 'Analyses' || p.id === 'checks');
        $('#pjS').innerHTML = `<div class="box"><div class="bb">${tbl(T('Design steps'), ['Step', 'Page', 'Status'], steps.map((p, i) => { const cs = A.checks.filter(c => c.page === p.id); const lv = cs.some(c => c.level === 'fail') ? 'fail' : cs.some(c => c.level === 'warn') ? 'warn' : cs.length ? 'pass' : ''; return [String(i + 1), `<a href="#" data-go="${p.id}">${p.label}</a>`, lv ? `<span class="mi ${lv}">${lv === 'pass' ? '✓' : '!'}</span>${lv === 'pass' ? 'Checks pass' : lv === 'warn' ? 'Review warnings' : 'Fix errors'}` : '']; }), { textCols: [1, 2] })}</div></div>`;
        $$('#pjS [data-go]').forEach(a => a.onclick = (e) => { e.preventDefault(); go(a.dataset.go); });
      }
    },
    vehicle: {
      layout: () => page2(gridHTML('vehicle'), `<div id="vhT"></div><div class="figs">${fig('vhLoads')}${fig('vhIdeal')}</div>`),
      render() {
        const S = A.S; tabN = 0;
        const N0 = B.axleLoads(S, 0, 0), Nv = B.axleLoads(S, 0, proj.state.sim.v0 / 3.6);
        $('#vhT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Axle loads'), ['', 'Front', 'Rear', 'Unit'], [
          ['Static load', fx(N0.NF), fx(N0.NR), 'N'],
          [`Load at ${proj.state.sim.v0} km/h with downforce`, fx(Nv.NF), fx(Nv.NR), 'N'],
          ['Load transfer at 1 g braking', '+' + fx(S.m * g0 * S.h / S.L), '−' + fx(S.m * g0 * S.h / S.L), 'N'],
          ['Distance from centre of gravity to axle', fx(S.L * (1 - S.psiF) * 1000), fx(S.L * S.psiF * 1000), 'mm']], { textCols: [3] })}</div></div>`;
        const zmax = Math.max(1, S.muPeak * 1.1), z = sweepLines(40).map(t => t * zmax);
        const front = z.map(a => [a, B.axleLoads(S, a * g0, 0).NF / 1000]), rear = z.map(a => [a, B.axleLoads(S, a * g0, 0).NR / 1000]);
        const cross = interpCross(front, rear);
        drawLine('vhLoads', { x: { label: 'Deceleration', unit: 'g', min: 0 }, y: { label: 'Axle normal load', unit: 'kN', min: 0 }, series: [{ name: 'Front axle', data: front }, { name: 'Rear axle', data: rear, dash: 'dash' }], vlines: [{ x: S.muPeak, label: 'µ_p', dash: 'dot' }] },
          'Axle normal loads during straight-line braking.', cross ? `The front axle carries more load than the rear above ${fx(cross, 2)} g.` : '');
        const vs = sweepLines(26).map(t => t * 130);
        const ideal = vs.map(v => [v, B.idealFront(S, S.muPeak, v / 3.6) * 100]);
        drawLine('vhIdeal', { x: { label: 'Speed', unit: 'km/h', min: 0, max: 130 }, y: { label: 'Front share of braking force', unit: '%' }, series: [{ name: 'Ideal', data: ideal }, { name: 'Installed', data: vs.map(v => [v, A.D * 100]), dash: 'dash' }] },
          'Ideal and installed front share of braking force against speed.', S.ClA > 0 ? `Downforce lowers the ideal front share from ${fx(ideal[0][1], 1)} % at rest to ${fx(ideal[ideal.length - 1][1], 1)} % at 130 km/h.` : 'Without downforce the ideal share does not change with speed.');
      }
    },
    suspension: {
      layout: () => page2(gridHTML('suspension'), `<div id="suT"></div><div class="figs">${fig('suLoads', { wide: 1 })}</div>`),
      render() {
        const S = A.S; tabN = 0;
        const c1 = B.cornerAnalysis(proj.state, 1, 0, 0);
        $('#suT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Lateral load transfer at 1 g'), ['', 'Front', 'Rear', 'Unit'], [
          ['Load transfer', fx(c1.dF), fx(c1.dR), 'N'],
          ['Share of total transfer', fx(c1.lltdF * 100, 1), fx((1 - c1.lltdF) * 100, 1), '%'],
          ['Roll gradient', fx(c1.phiRoll, 2), '', '°/g']], { textCols: [3] })}</div></div>`;
        const ays = sweepLines(30).map(t => t * Math.max(0.5, S.muPeak));
        const names = ['Front inside', 'Front outside', 'Rear inside', 'Rear outside'], dashes = ['solid', 'dash', 'dot', 'dashdot'];
        const ser = names.map((n, i) => ({ name: n, dash: dashes[i], data: ays.map(a => [a, B.cornerAnalysis(proj.state, a, 0, 0).Fz[i]]) }));
        const lift = ser[2].data.find(p => p[1] <= 10.5);
        drawLine('suLoads', { x: { label: 'Lateral acceleration', unit: 'g', min: 0 }, y: { label: 'Wheel normal load', unit: 'N', min: 0 }, series: ser },
          'Wheel loads in a steady turn without braking.', lift ? `The rear inside wheel unloads completely at ${fx(lift[0], 2)} g.` : `The inside wheels keep load up to ${fx(ays[ays.length - 1], 2)} g.`);
      }
    },
    pedal: {
      layout: () => page2(gridHTML('pedal'), `<div id="pdT"></div><div class="figs">${fig('pdSchem', { wide: 1 })}${fig('pdPress')}${fig('pdBias')}</div>`),
      render() {
        const S = A.S; tabN = 0;
        const P0 = A.Pdrv, Pb = B.pressures(S, 100);
        $('#pdT').innerHTML = `<div class="box"><div class="bb">${tbl(T(`Forces and pressures at ${proj.state.pedal.driverForce} N pedal force`), ['', 'Front', 'Rear', 'Unit'], [
          ['Master cylinder force', fx(S.phi * P0.Fpush), fx((1 - S.phi) * P0.Fpush), 'N'],
          ['Line pressure', fx(P0.PF / 1e5, 1), fx(P0.PR / 1e5, 1), 'bar'],
          ['Pressure gain', fx(Pb.PF / 1e5, 2), fx(Pb.PR / 1e5, 2), 'bar per 100 N'],
          ['Master cylinder area', fx(S.AmcF * 1e4, 2), fx(S.AmcR * 1e4, 2), 'cm<sup>2</sup>']], { textCols: [3] })}
          <p class="note" style="margin:8px 0 0">Pushrod force ${fx(P0.Fpush)} N. Balance bar adjuster ${fx(Math.abs(A.turns), 1)} turns from centre toward the ${A.turns >= 0 ? 'front' : 'rear'} master cylinder.</p></div></div>`;
        const sw = B.staticSweep(S, 0, { Fmax: 2000, n: 81 });
        const pf = sw.pts.map(p => [p.Fp, p.PF / 1e5]), pr = sw.pts.map(p => [p.Fp, p.PR / 1e5]);
        const hit = pf.find(p => p[1] >= proj.state.pedal.ratedPressure);
        drawLine('pdPress', { x: { label: 'Pedal force', unit: 'N', min: 0, max: 2000 }, y: { label: 'Line pressure', unit: 'bar', min: 0 }, series: [{ name: 'Front', data: pf }, { name: 'Rear', data: pr, dash: 'dash' }], hlines: [{ y: proj.state.pedal.ratedPressure, label: 'Rating' }], vlines: [{ x: A.Fall, label: 'All wheels locked', dash: 'dot' }] },
          'Line pressure against pedal force up to the 2000 N rules load.', hit ? `The front circuit reaches the ${proj.state.pedal.ratedPressure} bar rating at ${fx(hit[0])} N.` : 'Both circuits stay within the component rating.');
        drawFig('pdSchem', pedalSVG(), `Pedal box at the ${proj.state.pedal.driverForce} N design force.`, `Pushrod force ${fx(P0.Fpush)} N, split ${fx(S.phi * 100, 1)} % to the front master cylinder.`);
        const phis = sweepLines(30).map(t => 0.3 + 0.5 * t);
        const inst = phis.map(ph => [ph * 100, B.installedFront(Object.assign({}, S, { phi: ph }), 300) * 100]);
        const idl = B.idealFront(S, S.muPeak, 0) * 100;
        drawLine('pdBias', { x: { label: 'Balance bar front share', unit: '%', min: 30, max: 80 }, y: { label: 'Front share of braking force', unit: '%' }, series: [{ name: 'Installed', data: inst, label: false }], hlines: [{ y: idl, label: `Ideal at µ ${fx(S.muPeak, 2)}` }], vlines: [{ x: proj.state.pedal.bias, label: 'Current', dash: 'dot' }] },
          'Front share of braking force against balance bar setting.', A.recBias ? `A setting of ${fx(A.recBias * 100, 1)} % puts the front 2 points above the ideal ${fx(idl, 1)} %.` : 'No setting in the adjustment range reaches the ideal share.');
      }
    },
    brakes: {
      layout: () => page2(gridHTML('brakes'), `<div id="brT"></div><div class="figs">${fig('rotF')}${fig('rotR')}${fig('brTorque')}${fig('brForce')}</div>`),
      render() {
        const S = A.S; tabN = 0; const P0 = A.Pdrv;
        drawFig('rotF', rotorSVG('F'), 'Front rotor and caliper.', `Effective radius ${fx(S.cF.reff * 1000, 1)} mm, the mean radius of the pad.`);
        drawFig('rotR', rotorSVG('R'), 'Rear rotor and caliper.', `Effective radius ${fx(S.cR.reff * 1000, 1)} mm.`);
        const cF = P0.PF * S.cF.Aside, cR = P0.PR * S.cR.Aside, TF = B.torque(S.cF, P0.PF), TR = B.torque(S.cR, P0.PR);
        $('#brT').innerHTML = `<div class="box"><div class="bb">${tbl(T(`Corner forces at ${proj.state.pedal.driverForce} N pedal force`), ['', 'Front', 'Rear', 'Unit'], [
          ['Piston area per side', fx(S.cF.Aside * 1e4, 2), fx(S.cR.Aside * 1e4, 2), 'cm<sup>2</sup>'],
          ['Effective radius, r<sub>eff</sub>', fx(S.cF.reff * 1000, 1), fx(S.cR.reff * 1000, 1), 'mm'],
          ['Line pressure', fx(P0.PF / 1e5, 1), fx(P0.PR / 1e5, 1), 'bar'],
          ['Clamp force per pad', fx(cF), fx(cR), 'N'],
          ['Brake torque per wheel, T<sub>b</sub>', fx(TF), fx(TR), 'N·m'],
          ['Tyre braking force per wheel, F<sub>b</sub>', fx(TF / S.R), fx(TR / S.R), 'N'],
          ['Torque gain', fx(B.torque(S.cF, 1e5), 2), fx(B.torque(S.cR, 1e5), 2), 'N·m/bar'],
          ['Share of braking force', fx(A.D * 100, 1), fx((1 - A.D) * 100, 1), '%']], { textCols: [3] })}</div></div>`;
        const ps = sweepLines(24).map(t => t * 120);
        drawLine('brTorque', { x: { label: 'Line pressure', unit: 'bar', min: 0, max: 120 }, y: { label: 'Brake torque per wheel', unit: 'N·m', min: 0 }, series: [{ name: 'Front', data: ps.map(p => [p, B.torque(S.cF, p * 1e5)]) }, { name: 'Rear', data: ps.map(p => [p, B.torque(S.cR, p * 1e5)]), dash: 'dash' }] },
          'Brake torque per wheel against line pressure.', `A front wheel produces ${fx(B.torque(S.cF, 1e5) / B.torque(S.cR, 1e5), 2)} times the torque of a rear wheel at equal pressure.`);
        const fp = sweepLines(40).map(t => t * 800), rows = fp.map(F => { const f = B.axleForces(S, F); const sw = B.staticSweep(S, 0, { Fmax: F || 1, n: 2 }).pts[1]; const N = B.axleLoads(S, sw.ax, 0); return [F, f.FF / 1000, f.FR / 1000, S.muPeak * N.NF / 1000, S.muPeak * N.NR / 1000]; });
        drawLine('brForce', { x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Axle braking force', unit: 'kN', min: 0 }, series: [{ name: 'Front', data: rows.map(r => [r[0], r[1]]) }, { name: 'Rear', data: rows.map(r => [r[0], r[2]]), dash: 'dash' }, { name: 'Front grip limit', data: rows.map(r => [r[0], r[3]]), dash: 'dot', grey: true, width: 1.3 }, { name: 'Rear grip limit', data: rows.map(r => [r[0], r[4]]), dash: 'dashdot', grey: true, width: 1.3 }] },
          'Axle braking force and grip limit against pedal force.', `Each axle locks where its braking force reaches its grip limit µ<sub>p</sub>N: the front at ${fx(A.lf.F)} N and the rear at ${fx(A.lf.R)} N.`);
      }
    },
    lines: {
      layout: () => page2(gridHTML('lines'), `<div id="lnT"></div><div class="figs">${fig('lnVol', { wide: 1 })}</div>`),
      render() {
        const S = A.S; tabN = 0;
        const v = A.vol[A.vol.length - 1];
        $('#lnT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Circuit fluid volumes'), ['', 'Front', 'Rear', 'Unit'], [
          ['Active fluid volume', fx(v.vf.Va * 1e6, 1), fx(v.vr.Va * 1e6, 1), 'cm<sup>3</sup>'],
          ['Volume absorbed at all-wheel lock', fx(v.vf.total * 1e6, 2), fx(v.vr.total * 1e6, 2), 'cm<sup>3</sup>'],
          ['Line pressure at all-wheel lock', fx(v.PF / 1e5, 1), fx(v.PR / 1e5, 1), 'bar']], { textCols: [3] })}</div></div>`;
        const ps = sweepLines(30).map(t => t * 100);
        const vf = ps.map(p => [p, B.circuitVolume(S, 'F', p * 1e5).total * 1e6]), vr = ps.map(p => [p, B.circuitVolume(S, 'R', p * 1e5).total * 1e6]);
        drawLine('lnVol', { x: { label: 'Line pressure', unit: 'bar', min: 0, max: 100 }, y: { label: 'Absorbed fluid volume', unit: 'cm^3', min: 0 }, series: [{ name: 'Front circuit', data: vf }, { name: 'Rear circuit', data: vr, dash: 'dash' }] },
          'Fluid volume absorbed by each circuit against line pressure.', 'The steep start is pad clearance and trapped air; the straight part is elastic compliance.');
      }
    },
    tyre: {
      layout: () => page2(gridHTML('tyre'), `<div id="tyT"></div><div class="figs">${fig('tyMu', { wide: 1 })}</div>`),
      render() {
        const S = A.S; tabN = 0; const lg = proj.state.sim.lugre;
        const fit = B.fitSlipCurve(S.muPeak, S.sPeak, S.muLock);
        const wn = Math.sqrt(S.Kt * (1 / S.Jhub + 1 / S.Jring)), Jeq = 1 / (1 / S.Jhub + 1 / S.Jring), zeta = S.Ct / (2 * Math.sqrt(S.Kt * Jeq));
        $('#tyT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Tyre model properties'), ['Property', 'Value', 'Unit'], [
          ['Sidewall torsional natural frequency', fx(wn / 2 / Math.PI, 1), 'Hz'],
          ['Sidewall damping ratio, ζ', fx(zeta, 3), ''],
          ['Initial slip stiffness, dµ/ds', fx(fit.c1 * fit.c2, 1), ''],
          ['Slip curve coefficients c<sub>1</sub>, c<sub>2</sub>, c<sub>3</sub>', `${fx(fit.c1, 3)}, ${fx(fit.c2, 2)}, ${fx(fit.c3, 3)}`, '']], { textCols: [2] })}
          <p class="note" style="margin:8px 0 0">Slip curve µ(s) = c<sub>1</sub>(1 − e<sup>−c<sub>2</sub>s</sup>) − c<sub>3</sub>s. LuGre: ż = v<sub>r</sub> − σ<sub>0</sub>|v<sub>r</sub>|z/g(v<sub>r</sub>) − κ|ωr|z, with g(v<sub>r</sub>) = µ<sub>l</sub> + (µ<sub>p</sub> − µ<sub>l</sub>)e<sup>−|v<sub>r</sub>/v<sub>s</sub>|</sup> and κ = 7/(6L<sub>c</sub>).</p></div></div>`;
        const ss = sweepLines(100);
        drawLine('tyMu', { x: { label: 'Longitudinal slip', unit: '%', min: 0, max: 100 }, y: { label: 'Adhesion coefficient, µ', min: 0 }, series: [
          { name: 'Slip curve', data: ss.map(s => [s * 100, B.slipMu(fit, s)]) },
          { name: 'LuGre, 30 km/h', dash: 'dash', data: ss.map(s => [s * 100, B.lugreSteady(lg, S.muPeak, S.muLock, s, 30 / 3.6)]) },
          { name: 'LuGre, 90 km/h', dash: 'dot', data: ss.map(s => [s * 100, B.lugreSteady(lg, S.muPeak, S.muLock, s, 90 / 3.6)]) }] },
          'Steady-state adhesion against longitudinal slip.', `The slip curve peaks at µ ${fx(S.muPeak, 2)} at ${fx(S.sPeak * 100)} % slip and falls to ${fx(S.muLock, 2)} when the wheel locks.`);
      }
    },
    balance: {
      layout: () => page2(gridHTML('balanceIn') + `<div class="box"><div class="bh">Recommended balance bar</div><div class="bb" id="blRec"></div></div>`, `<div id="blT"></div><div class="figs">${fig('blDiag')}${fig('blDecel')}${fig('blIdeal')}${fig('blEta')}</div>`),
      render() {
        const S = A.S, mu = view.mu, v = view.speed / 3.6; tabN = 0;
        const ideal = B.idealFront(S, mu, v), eff = B.efficiency(S, mu, v), lf = B.lockForces(S, mu, v), rec = B.recommendBias(S, mu, 0.02, v);
        $('#blRec').innerHTML = `<p style="margin:0 0 8px">Balance bar ${rec ? `<b>${fx(rec * 100, 1)} % front</b>` : '<b>out of range</b>'} puts the front 2 points above ideal at µ ${fx(mu, 2)}, so the front axle locks first.</p><button class="btn" id="blApply" ${rec ? '' : 'disabled'}>${svg16('apply', 14)}Apply ${rec ? fx(Math.round(rec * 200) / 2, 1) + ' %' : ''}</button>`;
        $('#blApply').onclick = () => { if (rec) { commit('pedal.bias', Math.round(rec * 200) / 2); refreshGrids(); toast(`Balance bar set to ${fx(proj.state.pedal.bias, 1)} % front.`); } };
        $('#blT').innerHTML = `<div class="box"><div class="bb">${tbl(T(`Brake balance at µ ${fx(mu, 2)} and ${view.speed} km/h`), ['Result', 'Value', 'Unit'], [
          ['Ideal front share', fx(ideal * 100, 1), '%'], ['Installed front share', fx(A.D * 100, 1), '%'],
          ['First axle to lock', eff.first || '–', ''], ['Pedal force at front lock', fx(lf.F), 'N'], ['Pedal force at rear lock', fx(lf.R), 'N'],
          ['Deceleration at first lock', fx(eff.ax / g0, 2), 'g'], ['Braking efficiency', fx(eff.eta * 100, 1), '%']], { textCols: [2] })}</div></div>`;
        const d = B.balanceDiagram(S, mu, v);
        const xmax = Math.max(0.6, d.zmax * 0.7), ymax = d.zmax;
        const iso = [0.5, 1.0, 1.5, 2.0].filter(z => z < ymax).map(z => ({ name: `${fx(z, 1)} g`, grey: true, width: 0.8, dash: 'dot', data: [[0, z], [z, 0]], label: false }));
        drawLine('blDiag', { aspect: 1, x: { label: 'Rear braking force / vehicle weight', min: 0, max: +xmax.toFixed(1) }, y: { label: 'Front braking force / vehicle weight', min: 0, max: +ymax.toFixed(1) }, labelsInside: false, series: [
          ...iso, { name: 'Ideal', data: monoX(d.ideal), width: 2.2 }, { name: 'Installed', data: d.inst.map(p => [p.x, p.y]), dash: 'dash' },
          { name: 'Front lock', data: d.lockF.map(p => [p.x, p.y]), dash: 'dot', grey: true, width: 1.3 }, { name: 'Rear lock', data: d.lockR.map(p => [p.x, p.y]), dash: 'dashdot', grey: true, width: 1.3 }], readout: true },
          'Brake force distribution diagram.', `Dotted diagonals are lines of constant deceleration. The installed line meets the front-lock line first, so the ${eff.first === 'front' ? 'front axle locks first and the car stays straight' : 'rear axle locks first and the car can spin'}.`);
        const sw = B.staticSweep(S, v, { Fmax: 800, mu, muLock: S.muLock * mu / S.muPeak });
        drawLine('blDecel', { x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Deceleration', unit: 'g', min: 0 }, series: [{ name: 'Deceleration', data: sw.pts.map(p => [p.Fp, p.ax / g0]), label: false }], vlines: [{ x: lf.F, label: 'Front locks', dash: 'dot' }, { x: lf.R, label: 'Rear locks', dash: 'dash', row: 1 }] },
          'Deceleration against pedal force.', `Deceleration rises until the front locks at ${fx(lf.F)} N, then drops to the locked-wheel level.`);
        const mus = sweepLines(30).map(t => 0.5 + 1.5 * t);
        const idm = mus.map(m => [m, B.idealFront(S, m, v) * 100]);
        const instv = A.D * 100, cr = interpCross(idm, idm.map(q => [q[0], instv]));
        drawLine('blIdeal', { x: { label: 'Road adhesion, µ', min: 0.5, max: 2 }, y: { label: 'Front share of braking force', unit: '%' }, series: [{ name: 'Ideal', data: idm }, { name: 'Installed', data: idm.map(q => [q[0], instv]), dash: 'dash' }] },
          'Ideal and installed front share of braking force against road adhesion.', cr ? `Both axles lock together at µ ${fx(cr, 2)}. On lower grip the rear locks first.` : (instv > idm[idm.length - 1][1] ? 'The front locks first on every surface from µ 0.5 to 2.0.' : 'The rear locks first on high-grip surfaces.'));
        const et = mus.map(m => [m, (B.efficiency(S, m, v).eta || 0) * 100]);
        const best = et.reduce((a, b) => b[1] > a[1] ? b : a);
        drawLine('blEta', { x: { label: 'Road adhesion, µ', min: 0.5, max: 2 }, y: { label: 'Braking efficiency', unit: '%', max: 100 }, series: [{ name: 'Efficiency', data: et, label: false }], points: [{ x: best[0], y: best[1], label: `${fx(best[1], 1)} % at µ ${fx(best[0], 2)}` }] },
          'Braking efficiency against road adhesion.', `Efficiency is deceleration at first lock divided by µ. It is highest near µ ${fx(best[0], 2)}, where the installed balance matches the ideal.`);
      }
    },
    pressure: {
      layout: () => page2(gridHTML('pressureIn'), `<div id="prT"></div><div class="figs">${fig('prPress')}${fig('prDecel')}</div>`),
      render() {
        const S = A.S; tabN = 0; const P0 = A.Pdrv;
        const fine = B.staticSweep(S, 0, { Fmax: 2000, n: 2001 }).pts, at = (F) => fine[Math.max(0, Math.min(2000, Math.round(F)))];
        const prow = (lab, F) => { const q = at(F), pr = B.pressures(S, F); return [lab, fx(F), fx(pr.PF / 1e5, 1), fx(pr.PR / 1e5, 1), fx(q.ax / g0, 2)]; };
        $('#prT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Line pressure and deceleration at key pedal forces'), ['Condition', 'Pedal force (N)', 'Front pressure (bar)', 'Rear pressure (bar)', 'Deceleration (g)'], [
          prow('Front axle locks', A.lf.F), prow('Rear axle locks', A.lf.R), prow('Design driver force', proj.state.pedal.driverForce), prow('Rules load', 2000)])}
          <p class="note" style="margin:8px 0 0">Deceleration after an axle locks uses the locked-wheel adhesion µ<sub>l</sub> = ${fx(S.muLock, 2)} on that axle.</p></div></div>`;
        const sw = B.staticSweep(S, 0, { Fmax: 800 });
        drawLine('prPress', { x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Line pressure', unit: 'bar', min: 0 }, series: [{ name: 'Front', data: sw.pts.map(p => [p.Fp, p.PF / 1e5]) }, { name: 'Rear', data: sw.pts.map(p => [p.Fp, p.PR / 1e5]), dash: 'dash' }], vlines: [{ x: A.Fall, label: 'All wheels locked', dash: 'dot' }] },
          'Line pressure against pedal force.', proj.state.pedal.propValve ? `The rear valve reduces the rear slope above ${proj.state.pedal.propKnee} bar.` : `The front to rear pressure ratio is constant at ${fx(A.Pdrv.PF / A.Pdrv.PR, 2)}.`);
        drawLine('prDecel', { x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Deceleration', unit: 'g', min: 0 }, series: [{ name: 'Deceleration', data: sw.pts.map(p => [p.Fp, p.ax / g0]), label: false }], vlines: [{ x: A.lf.F, label: 'Front locks', dash: 'dot' }, { x: A.lf.R, label: 'Rear locks', dash: 'dash', row: 1 }, { x: proj.state.pedal.driverForce, label: 'Design force', dash: 'solid', row: 2 }] },
          `Deceleration against pedal force at µ ${fx(S.muPeak, 2)}.`, `Maximum deceleration without lock-up is ${fx(A.eff.ax / g0, 2)} g.`);
      }
    },
    volume: {
      layout: () => page2(gridHTML('volumeIn'), `<div id="voT"></div><div class="figs">${fig('voTravel', { wide: 1 })}${fig('voBarF')}${fig('voBarR')}</div><div id="voT2"></div>`),
      render() {
        const S = A.S; tabN = 0;
        const v = A.vol[A.vol.length - 1];
        $('#voT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Pedal travel at all-wheel lock'), ['Result', 'Value', 'Unit'], [
          ['Pedal travel at lock', fx(A.travelLock * 1000, 1), 'mm'], ['Share of available travel', fx(A.travelLock / S.travelMax * 100), '%'],
          ['Pedal travel, front circuit failed', fx(A.travelFailF * 1000), 'mm'], ['Pedal travel, rear circuit failed', fx(A.travelFailR * 1000), 'mm'],
          ['Master cylinder stroke used, front', fx(v.vf.mcTravel / S.mcStroke * 100), '%'], ['Master cylinder stroke used, rear', fx(v.vr.mcTravel / S.mcStroke * 100), '%']], { textCols: [2] })}</div></div>`;
        const cats = [['gap', 'Pad clearance'], ['caliper', 'Caliper deformation'], ['pad', 'Pad compression'], ['air', 'Trapped air'], ['hose', 'Hose expansion'], ['fluid', 'Fluid compression'], ['mc', 'Master cylinder'], ['line', 'Hard line']];
        const f3 = (x) => x.toFixed(x < 0.01 ? 4 : 3);
        drawBars('voBarF', { items: cats.map(([k, l]) => ({ label: l, value: v.vf[k] * 1e6 })), fmt: f3 }, `Fluid volume absorbed in the front circuit at lock (cm<sup>3</sup>).`, `Total ${fx(v.vf.total * 1e6, 2)} cm<sup>3</sup> at ${fx(v.PF / 1e5, 1)} bar.`);
        drawBars('voBarR', { items: cats.map(([k, l]) => ({ label: l, value: v.vr[k] * 1e6 })), fmt: f3 }, `Fluid volume absorbed in the rear circuit at lock (cm<sup>3</sup>).`, `Total ${fx(v.vr.total * 1e6, 2)} cm<sup>3</sup> at ${fx(v.PR / 1e5, 1)} bar.`);
        const pts = B.volumetricSweep(S, 800);
        drawLine('voTravel', { x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Pedal travel', unit: 'mm', min: 0 }, series: [{ name: 'Pedal travel', data: pts.map(p => [p.Fp, p.pedal * 1000]), label: false }],
          hlines: [{ y: proj.state.pedal.pedalTravelMax, label: 'Available travel', dash: 'solid' }, { y: 0.7 * proj.state.pedal.pedalTravelMax, label: '70 % of travel' }, { y: A.travelFailF * 1000, label: 'Front circuit failed', dash: 'dot' }], vlines: [{ x: A.Fall, label: 'All wheels locked', dash: 'dot' }] },
          'Pedal travel against pedal force.', `All wheels lock at ${fx(A.travelLock / S.travelMax * 100)} % of the available travel.`);
        $('#voT2').innerHTML = `<div class="box"><div class="bb">${tbl(T('Fluid volume absorbed at all-wheel lock (cm<sup>3</sup>)'), ['Component', 'Front', 'Rear'], [...cats.map(([k, l]) => [l, f3(v.vf[k] * 1e6), f3(v.vr[k] * 1e6)]), Object.assign(['Total', fx(v.vf.total * 1e6, 3), fx(v.vr.total * 1e6, 3)], { _cls: 'total' })])}</div></div>`;
      }
    },
    sim: {
      acts: () => `<button class="btn def" id="simRun">${svg16('run', 14)}Run</button><button class="btn" id="simCsv">${svg16('csv', 14)}Export data</button>`,
      layout: () => page2(gridHTML('sim') + `<div class="box"><div class="bh">Failed circuits</div><div class="bb" id="simFail"></div></div>`, `<div id="smT"></div><div class="figs">${fig('smSpeed', { wide: 1 })}${fig('smSlip')}${fig('smDecel')}${fig('smPress')}${fig('smFz')}</div>`),
      bind() {
        $('#simRun').onclick = () => runSim(true); $('#simCsv').onclick = exportSimCSV;
        const opts = proj.state.pedal.layout === '4C' ? [['FL', 'Front left'], ['FR', 'Front right'], ['RL', 'Rear left'], ['RR', 'Rear right']] : [['F', 'Front circuit'], ['R', 'Rear circuit']];
        const f = new Set(proj.state.sim.failed || []);
        $('#simFail').innerHTML = opts.map(o => `<label style="display:inline-flex;gap:5px;margin-right:14px;align-items:center"><input type="checkbox" data-fail="${o[0]}" ${f.has(o[0]) ? 'checked' : ''}>${o[1]}</label>`).join('');
        $$('#simFail input').forEach(i => i.onchange = () => { const s = new Set(proj.state.sim.failed || []); i.checked ? s.add(i.dataset.fail) : s.delete(i.dataset.fail); commit('sim.failed', [...s]); });
      },
      render() {
        const key = JSON.stringify(proj.state);
        if (!SIM || simKey !== key) { $('#smT').innerHTML = '<div class="box"><div class="bb note">Simulating…</div></div>'; runSim(false); return; }
        renderSim();
      }
    },
    corner: {
      pre() { const S = A.S; if (view.ay == null) view.ay = Math.round(S.muPeak * 0.6 * 20) / 20; if (view.Fp == null) view.Fp = Math.round(Math.min(A.lf.F, 600) * 0.6 / 5) * 5; },
      layout: () => page2(gridHTML('cornerIn'), `<div id="coT"></div><div class="figs">${fig('coCar')}${fig('coLock')}</div>`),
      render() {
        const S = A.S; tabN = 0;
        const c = B.cornerAnalysis(proj.state, view.ay, view.Fp, 0), lk = B.cornerLockForces(proj.state, view.ay, 0);
        const names = ['Front inside', 'Front outside', 'Rear inside', 'Rear outside'];
        drawFig('coCar', carSVG(c), `Grip used at each tyre at ${fx(view.ay, 2)} g and ${fx(view.Fp)} N pedal force.`, `Circle size shows normal load. The line is the force used and the circle edge is the grip limit µ<sub>p</sub>F<sub>z</sub>.`);
        $('#coT').innerHTML = `<div class="box"><div class="bb">${tbl(T(`Tyre forces at ${fx(view.ay, 2)} g and ${fx(view.Fp)} N pedal force`), ['Wheel', 'F<sub>z</sub> (N)', 'F<sub>y</sub> (N)', 'F<sub>x</sub> (N)', 'µ needed', 'Locks at (N)'], names.map((n, i) => [n, fx(c.Fz[i]), fx(c.Fy[i]), fx(c.Fx[i]), `<span style="${c.util[i] > 1 ? 'color:var(--bad);font-weight:600' : ''}">${fx(c.muReq[i], 2)}</span>`, isFinite(lk[i]) ? fx(lk[i]) : '–']))}
          <p class="note" style="margin:8px 0 0">µ needed = (F<sub>x</sub><sup>2</sup> + F<sub>y</sub><sup>2</sup>)<sup>1/2</sup> / F<sub>z</sub>. Values above µ<sub>p</sub> = ${fx(S.muPeak, 2)} are past the grip limit. Roll angle ${fx(c.phiRoll, 2)}°.</p></div></div>`;
        const amax = Math.max(0.5, S.muPeak * 0.98), ays = sweepLines(30).map(t => t * amax);
        const cur = [0, 1, 2, 3].map(() => []);
        ays.forEach(a => B.cornerLockForces(proj.state, a, 0).forEach((f, i) => { if (isFinite(f)) cur[i].push([a, f]); }));
        const dashes = ['solid', 'dash', 'dot', 'dashdot'];
        const ok = lk[0] <= lk[2];
        drawLine('coLock', { x: { label: 'Lateral acceleration', unit: 'g', min: 0 }, y: { label: 'Pedal force to reach the grip limit', unit: 'N', min: 0 }, series: cur.map((d, i) => ({ name: names[i], data: d, dash: dashes[i] })), vlines: [{ x: view.ay, label: 'Operating point', dash: 'dot' }] },
          'Pedal force at which each tyre reaches its grip limit in a turn.', `The lowest curve locks first. At ${fx(view.ay, 2)} g the ${names[lk.indexOf(Math.min(...lk))].toLowerCase()} wheel locks first; the inside front ${ok ? 'locks before' : 'locks after'} the inside rear${ok ? ', which keeps the car stable' : ', which can spin the car'}.`);
      }
    },
    thermal: {
      layout: () => page2(gridHTML('thermal'), `<div id="thT"></div><div class="figs">${fig('thT1', { wide: 1 })}</div>`),
      render() {
        tabN = 0; const th = B.thermal(proj.state), pm = proj.state.thermal.padMax;
        $('#thT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Rotor heating per braking zone'), ['', 'Front', 'Rear', 'Unit'], [
          ['Energy per rotor', fx(th.Ef / 1000, 1), fx(th.Er / 1000, 1), 'kJ'], ['Temperature rise per stop', fx(th.dTf), fx(th.dTr), '°C'],
          ['Settled peak temperature', fx(th.ssF), fx(th.ssR), '°C'], ['Cooling time constant', fx(th.tauF), fx(th.tauR), 's']], { textCols: [3] })}</div></div>`;
        const F = th.series.map(p => [p.t / 60, p.TF]), R = th.series.map(p => [p.t / 60, p.TR]);
        drawLine('thT1', { aspect: 0.6, x: { label: 'Time', unit: 'min', min: 0 }, y: { label: 'Rotor temperature', unit: '°C', min: 0 }, series: [{ name: 'Front rotor', data: F, width: 1.2 }, { name: 'Rear rotor', data: R, dash: 'dash', width: 1.2 }], hlines: [{ y: pm, label: 'Pad limit' }], readout: true },
          'Rotor temperature over the endurance run.', `The front rotor settles at a peak of ${fx(th.ssF)} °C, ${th.ssF > pm ? 'above' : 'below'} the ${pm} °C pad limit. All braking energy is assumed to enter the rotors.`);
      }
    },
    sweep: {
      acts: () => `<button class="btn def" id="swRun">${svg16('run', 14)}Run study</button><button class="btn" id="swCsv">${svg16('csv', 14)}Export data</button>`,
      layout: () => `<div class="cols"><div class="stack"><div class="pgrid"><table><colgroup><col class="c1"><col><col class="c3"></colgroup><tbody><tr class="cat"><td colspan="3">Study parameter</td></tr>
        <tr class="row" data-lab="Parameter" data-desc="Input varied in the study. All other inputs stay at their project values."><td class="lab">Parameter</td><td class="val" colspan="2"><select id="swP">${SWEEP_PARAMS.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('')}</select></td></tr>
        <tr class="row" data-lab="From"><td class="lab">From</td><td class="val"><input type="number" id="swFrom" step="any"></td><td class="unit" id="swU1"></td></tr>
        <tr class="row" data-lab="To"><td class="lab">To</td><td class="val"><input type="number" id="swTo" step="any"></td><td class="unit" id="swU2"></td></tr>
        <tr class="row" data-lab="Steps" data-desc="Number of evaluated values, 3 to 41."><td class="lab">Steps</td><td class="val"><input type="number" id="swN" min="3" max="41" step="1"></td><td class="unit"></td></tr>
        <tr class="cat"><td colspan="3">Results</td></tr>
        ${SWEEP_OUT.map(o => `<tr class="row" data-lab="${esc(o[1])}"><td class="lab">${o[1]}</td><td class="val" colspan="2"><div class="chk"><input type="checkbox" data-out="${o[0]}"></div></td></tr>`).join('')}
        </tbody></table><div class="desc"><b>&nbsp;</b>Stopping distance runs a full simulation per step.</div></div></div><div class="stack"><div id="swT"></div><div class="figs" id="swFigs"></div></div></div>`,
      bind() {
        const sw = view.sweep;
        const sync = () => { const p = SWEEP_PARAMS.find(x => x[0] === sw.param); $('#swU1').innerHTML = $('#swU2').innerHTML = p[2]; };
        $('#swP').value = sw.param; $('#swFrom').value = sw.from; $('#swTo').value = sw.to; $('#swN').value = sw.steps; sync();
        $$('[data-out]').forEach(c => { c.checked = sw.out.includes(c.dataset.out); c.onchange = () => { sw.out = $$('[data-out]').filter(x => x.checked).map(x => x.dataset.out); }; });
        $('#swP').onchange = (e) => { sw.param = e.target.value; const cur = get(proj.state, sw.param); const p = SWEEP_PARAMS.find(x => x[0] === sw.param); sw.from = +(cur * (1 - p[3])).toPrecision(3); sw.to = +(cur * (1 + p[3])).toPrecision(3); $('#swFrom').value = sw.from; $('#swTo').value = sw.to; sync(); };
        $('#swFrom').onchange = (e) => sw.from = +e.target.value; $('#swTo').onchange = (e) => sw.to = +e.target.value; $('#swN').onchange = (e) => sw.steps = Math.max(3, Math.min(41, Math.round(+e.target.value)));
        $('#swRun').onclick = runSweep; $('#swCsv').onclick = exportSweepCSV;
      },
      render() { renderSweep(); }
    },
    compare: {
      acts: () => `<button class="btn" id="cmSet">${svg16('base', 14)}Set baseline from current</button><button class="btn" id="cmLoad">${svg16('open', 14)}Load baseline file</button><button class="btn" id="cmClear" ${baseline ? '' : 'disabled'}>Clear</button>`,
      layout: () => `<div class="stack" style="max-width:1180px"><div id="cmInfo"></div><div id="cmT"></div><div id="cmT2"></div><div class="figs">${fig('cmDecel')}${fig('cmBal')}</div></div>`,
      bind() {
        $('#cmSet').onclick = setBaseline;
        $('#cmClear').onclick = () => { baseline = null; buildDoc(); status('Baseline cleared'); };
        $('#cmLoad').onclick = async () => { const r = await (host.file.read || host.file.open)(); if (!r) return; try { const j = JSON.parse(r.text); baseline = { state: B.merge(B.clone(B.BASE), j.project || j), name: (j.project || j).meta.name, time: new Date().toISOString(), src: r.path }; buildDoc(); } catch (e) { message('Open baseline', 'The file is not a Brake Design Studio project.', 'warn'); } };
      },
      render() { renderCompare(); }
    },
    checks: {
      acts: () => `<button class="btn" id="ckPdf" ${has('report') ? '' : 'disabled'}>${svg16('pdf', 14)}Export PDF report</button>`,
      layout: () => `<div class="stack"><div class="box" style="max-width:1100px"><div class="bb" id="ckT"></div></div><p class="note" style="max-width:90ch">Rules references are to the Formula Student Rules 2026. Confirm the wording against the current rulebook before scrutineering.</p></div>`,
      bind() { $('#ckPdf').onclick = exportPDF; },
      render() {
        tabN = 0; const order = { fail: 0, warn: 1, pass: 2 };
        const cs = A.checks.slice().sort((a, b) => order[a.level] - order[b.level]);
        $('#ckT').innerHTML = tbl(T('Design checks'), ['Status', 'Check', 'Result', 'Basis'], cs.map(c => [`<span class="mi ${c.level}">${c.level === 'pass' ? '✓' : '!'}</span>${c.level === 'pass' ? 'Pass' : c.level === 'warn' ? 'Warning' : 'Error'}`, `<a href="#" data-go="${c.page}" style="color:inherit">${c.title}</a>`, c.detail, c.rule]), { textCols: [1, 2, 3] });
        $$('#ckT [data-go]').forEach(a => a.onclick = (e) => { e.preventDefault(); go(a.dataset.go); });
      }
    }
  };
  function monoX(pts) { const o = []; for (const p of pts) { if (o.length && p.x < o[o.length - 1][0]) break; o.push([p.x, p.y]); } return o; }
  function interpCross(a, b) { for (let i = 1; i < a.length; i++) { const d0 = a[i - 1][1] - b[i - 1][1], d1 = a[i][1] - b[i][1]; if (d0 * d1 <= 0 && d0 !== d1) return a[i - 1][0] + (a[i][0] - a[i - 1][0]) * d0 / (d0 - d1); } return null; }
  // ------------------------------------------------------------------ drawings (technical style)
  function pedalSVG() {
    const S = A.S, Fd = proj.state.pedal.driverForce, Pp = B.pressures(S, Fd);
    const Ff = S.phi * Pp.Fpush, Fr = (1 - S.phi) * Pp.Fpush;
    const W = 760, H = 230, t = (x, y, s, o) => `<text x="${x}" y="${y}" font-size="${(o && o.sz) || 11.5}" text-anchor="${(o && o.a) || 'start'}" fill="#222" ${o && o.b ? 'font-weight="600"' : ''}>${s}</text>`;
    const bx0 = 360, bx1 = 450, piv = bx0 + (bx1 - bx0) * (1 - S.phi);
    let s = `<svg viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>`;
    s += `<path d="M120 205 L175 35" stroke="#222" stroke-width="4" stroke-linecap="round"/><circle cx="120" cy="205" r="6" fill="#fff" stroke="#222" stroke-width="1.5"/><path d="M110 213h20" stroke="#222" stroke-width="1.5"/>${[0, 1, 2, 3].map(i => `<path d="M${112 + i * 5} 213l-4 6" stroke="#222"/>`).join('')}`;
    s += `<rect x="160" y="22" width="34" height="11" transform="rotate(-72 177 28)" fill="#bbb" stroke="#222"/>`;
    s += `<path d="M215 30 l-24 2" stroke="#222" marker-end="url(#ar)"/>` + t(220, 34, `Pedal force ${fx(Fd)} N`, { b: 1 }) + t(48, 120, `L<tspan baseline-shift="sub" font-size="9">p</tspan> = ${fx(S.LP, 2)}`, { sz: 12.5 });
    const prY = 205 - 170 / S.LP, prX = 120 + 55 * (205 - prY) / 170;
    const pivY = 60 + 110 * (piv - bx0) / (bx1 - bx0);
    s += `<line x1="${prX}" y1="${prY}" x2="${piv}" y2="${pivY}" stroke="#222" stroke-width="2"/>` + t((prX + piv) / 2 - 30, (prY + pivY) / 2 + 20, `${fx(Pp.Fpush)} N`);
    s += `<line x1="${bx0}" y1="60" x2="${bx1}" y2="170" stroke="#222" stroke-width="5" stroke-linecap="round"/><circle cx="${piv}" cy="${pivY}" r="5" fill="#fff" stroke="#222" stroke-width="1.5"/>`;
    const mc = (y, lab, bore, F, Pr) => `<rect x="540" y="${y - 15}" width="120" height="30" fill="#eee" stroke="#222"/><rect x="540" y="${y - 15}" width="24" height="30" fill="#bbb" stroke="#222"/>` + t(572, y + 4, `${lab}, Ø${fx(bore, 2)}`) + t(670, y - 2, `${fx(Pr / 1e5, 1)} bar`, { b: 1, sz: 12.5 }) + t(670, y + 13, `${fx(F)} N`);
    s += `<line x1="${bx0}" y1="60" x2="540" y2="60" stroke="#222" stroke-width="1.5"/><line x1="${bx1}" y1="170" x2="540" y2="170" stroke="#222" stroke-width="1.5"/>`;
    s += mc(60, 'Front', proj.state.pedal.mcF, Ff, Pp.PF) + mc(170, 'Rear', proj.state.pedal.mcR, Fr, Pp.PR);
    s += t(405, 218, `Balance bar ${fx(S.phi * 100, 1)} % front`, { a: 'middle' });
    s += `<defs><marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6z" fill="#222"/></marker></defs></svg>`;
    return s;
  }
  function rotorSVG(ax) {
    const b = ax === 'F' ? proj.state.brakesF : proj.state.brakesR, c = ax === 'F' ? A.S.cF : A.S.cR;
    const W = 340, H = 272, cx = 120, cy = 136, R = 96, sc = R / (b.rotorOD / 2), ri = R - b.padH * sc, re = c.reff * 1000 * sc;
    let s = `<svg viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="#fff"/>`;
    s += `<text x="10" y="16" font-size="12" font-weight="600" fill="#222">${ax === 'F' ? 'Front' : 'Rear'} rotor</text>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#222" stroke-width="1.3"/><circle cx="${cx}" cy="${cy}" r="${ri}" fill="none" stroke="#222"/><circle cx="${cx}" cy="${cy}" r="${Math.max(10, ri * 0.45)}" fill="none" stroke="#222"/>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${re}" fill="none" stroke="#555" stroke-dasharray="6 3 1.5 3"/>`;
    const a0 = -68 * Math.PI / 180, a1 = -22 * Math.PI / 180, p = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    s += `<path d="M${p(R, a0)} A${R},${R} 0 0 1 ${p(R, a1)} L${p(ri, a1)} A${ri},${ri} 0 0 0 ${p(ri, a0)} Z" fill="#bdbdbd" stroke="#222"/>`;
    // dimension lines
    s += `<line x1="${cx - R}" y1="${cy + R + 14}" x2="${cx + R}" y2="${cy + R + 14}" stroke="#222" marker-start="url(#d0)" marker-end="url(#d1)"/><line x1="${cx - R}" y1="${cy + 4}" x2="${cx - R}" y2="${cy + R + 18}" stroke="#999" stroke-width=".7"/><line x1="${cx + R}" y1="${cy + 4}" x2="${cx + R}" y2="${cy + R + 18}" stroke="#999" stroke-width=".7"/>`;
    s += `<text x="${cx}" y="${cy + R + 10}" text-anchor="middle" fill="#222">Ø${b.rotorOD}</text>`;
    const ae = 0.62; s += `<line x1="${cx}" y1="${cy}" x2="${(cx + re * Math.cos(ae)).toFixed(1)}" y2="${(cy + re * Math.sin(ae)).toFixed(1)}" stroke="#222" marker-end="url(#d1)"/><text x="${(cx - 8).toFixed(1)}" y="${(cy + 20).toFixed(1)}" fill="#222" text-anchor="end">r<tspan baseline-shift="sub" font-size="8.5">eff</tspan> = ${fx(c.reff * 1000, 1)}</text>`;
    const tx = 236, row = (y, k, v) => `<text x="${tx}" y="${y}" fill="#555">${k}</text><text x="${tx}" y="${y + 15}" fill="#111" font-size="13" font-weight="600">${v}</text>`;
    s += row(48, 'Caliper', `${b.type === 'fixed' ? 'Fixed' : 'Floating'}, ${b.pistons * (b.type === 'fixed' ? 2 : 1)} piston`) + row(88, 'Piston', `Ø${b.pistonD} mm`) + row(128, 'Area per side', `${fx(c.Aside * 1e4, 2)} cm²`) + row(168, 'Pad µ', fx(b.padMu, 2));
    s += `<defs><marker id="d1" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0L7 3L0 6" fill="none" stroke="#222"/></marker><marker id="d0" markerWidth="8" markerHeight="8" refX="0" refY="3" orient="auto"><path d="M7 0L0 3L7 6" fill="none" stroke="#222"/></marker></defs></svg>`;
    return s;
  }
  function carSVG(c) {
    const W = 380, H = 304, pos = [[96, 92], [284, 92], [96, 218], [284, 218]];
    let s = `<svg viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="#fff"/>`;
    s += `<path d="M162 58 h56 l8 34 v126 l-8 34 h-56 l-8 -34 v-126z" fill="none" stroke="#222"/><line x1="96" y1="92" x2="284" y2="92" stroke="#222"/><line x1="96" y1="218" x2="284" y2="218" stroke="#222"/>`;
    s += `<path d="M190 44 v-26 M184 26 l6 -8 6 8" stroke="#222" fill="none"/><text x="200" y="30" fill="#555">Direction of travel</text>`;
    const maxFz = Math.max(...c.Fz, 1);
    pos.forEach(([x, y], i) => {
      const mu = A.S.muPeak, R = 18 + 34 * Math.sqrt(Math.max(c.Fz[i], 0) / maxFz), u = c.util[i], col = u > 1 ? '#c23b32' : '#111';
      const vx = -(c.Fy[i] / (mu * Math.max(c.Fz[i], 1))) * R, vy = (c.Fx[i] / (mu * Math.max(c.Fz[i], 1))) * R;
      s += `<circle cx="${x}" cy="${y}" r="${R.toFixed(1)}" fill="#fff" stroke="#222" stroke-width="1"/>`;
      s += `<line x1="${x}" y1="${y}" x2="${(x + vx).toFixed(1)}" y2="${(y + vy).toFixed(1)}" stroke="${col}" stroke-width="2"/><circle cx="${(x + vx).toFixed(1)}" cy="${(y + vy).toFixed(1)}" r="3.2" fill="${col}"/>`;
      const lx = i % 2 ? x + R + 6 : x - R - 6;
      s += `<text x="${lx.toFixed(1)}" y="${y + 4}" text-anchor="${i % 2 ? 'start' : 'end'}" fill="${col}" font-weight="600">${fx(u * 100)} %</text>`;
    });
    s += `<text x="16" y="${H - 10}" fill="#555">Inside of turn</text><text x="${W - 16}" y="${H - 10}" fill="#555" text-anchor="end">Outside of turn</text></svg>`;
    return s;
  }
  // ------------------------------------------------------------------ simulation
  let simBusy = false;
  function runSim(force) {
    if (simBusy) return; const key = JSON.stringify(proj.state);
    if (!force && SIM && simKey === key) { renderSim(); return; }
    simBusy = true; status('Running stop simulation…');
    setTimeout(() => { try { SIM = B.simulate(proj.state); simKey = key; status(`Simulation finished. Stopping distance ${fx(SIM.stopX, 1)} m.`); } finally { simBusy = false; } if (page === 'sim') renderSim(); }, 20);
  }
  function renderSim() {
    if (page !== 'sim' || !SIM || !$('#smT')) return;
    tabN = 0; figN = 0;
    const r = SIM.rows, names = ['Front left', 'Front right', 'Rear left', 'Rear right'], dashes = ['solid', 'dash', 'dot', 'dashdot'];
    $('#smT').innerHTML = `<div class="box"><div class="bb">${tbl(T(`Stop from ${proj.state.sim.v0} km/h with ${proj.state.sim.Fmax} N peak pedal force`), ['Result', 'Value', 'Unit'], [
      ['Stopping distance', fx(SIM.stopX, 1), 'm'], ['Stopping time', SIM.stopT ? fx(SIM.stopT, 2) : 'Not stopped', 's'], ['Mean fully developed deceleration', fx(SIM.mfdd, 2), 'g'],
      ['Peak deceleration', fx(SIM.peakDecel, 2), 'g'], ['First wheel above 95 % slip', SIM.firstLock ? `${names[['FL', 'FR', 'RL', 'RR'].indexOf(SIM.firstLock.wheel)]}, ${fx(SIM.firstLock.t, 2)} s` : 'None', '']], { textCols: [2] })}</div></div>`;
    const tmax = +r[r.length - 1].t.toFixed(2);
    const X = { label: 'Time', unit: 's', min: 0, max: tmax };
    drawLine('smSpeed', { x: X, y: { label: 'Speed', unit: 'km/h', min: 0 }, series: [{ name: 'Vehicle', data: r.map(q => [q.t, q.V * 3.6]), width: 2.6 }, ...[0, 2].map(i => ({ name: names[i], data: r.map(q => [q.t, q.w[i]]), dash: dashes[i + 1], width: 1.4 }))] },
      'Vehicle speed and wheel circumferential speed.', SIM.firstLock ? `The ${names[['FL', 'FR', 'RL', 'RR'].indexOf(SIM.firstLock.wheel)].toLowerCase()} wheel locks at ${fx(SIM.firstLock.v * 3.6)} km/h. Right wheels are omitted when they match the left.` : 'No wheel locks.');
    drawLine('smSlip', { x: X, y: { label: 'Brake slip', unit: '%', min: 0, max: 100 }, series: [0, 2].map(i => ({ name: names[i], data: r.map(q => [q.t, Math.max(0, q.slip[i] * 100)]), dash: dashes[i], width: 1.4 })), hlines: [{ y: proj.state.vehicle.sPeak * 100, label: 'Slip at peak µ' }] },
      'Brake slip of the left wheels.', 'Slip near 100 % means a locked wheel; the oscillation is sidewall stick and slip.');
    drawLine('smDecel', { x: X, y: { label: 'Deceleration', unit: 'g', min: 0 }, series: [{ name: 'Deceleration', data: r.map(q => [q.t, q.ax]), label: false }] }, 'Vehicle deceleration.', `Mean fully developed deceleration is ${fx(SIM.mfdd, 2)} g.`);
    drawLine('smPress', { x: X, y: { label: 'Line pressure', unit: 'bar', min: 0 }, series: [{ name: 'Front', data: r.map(q => [q.t, q.PF / 1e5]) }, { name: 'Rear', data: r.map(q => [q.t, q.PR / 1e5]), dash: 'dash' }] }, 'Line pressure.', `Hydraulic time constant ${proj.state.sim.tau} s.`);
    drawLine('smFz', { x: X, y: { label: 'Wheel normal load', unit: 'N', min: 0 }, series: [0, 2].map(i => ({ name: names[i], data: r.map(q => [q.t, q.Fz[i]]), dash: dashes[i] })) }, 'Wheel normal load of the left wheels.', 'Load moves to the front as the car decelerates.');
  }

  // ------------------------------------------------------------------ sensitivity study
  const SWEEP_PARAMS = [
    ['pedal.bias', 'Balance bar front share', '%', 0.15], ['pedal.ratio', 'Pedal ratio', ':1', 0.2], ['pedal.mcF', 'Front master cylinder bore', 'mm', 0.2], ['pedal.mcR', 'Rear master cylinder bore', 'mm', 0.2],
    ['brakesF.pistonD', 'Front piston diameter', 'mm', 0.2], ['brakesR.pistonD', 'Rear piston diameter', 'mm', 0.2], ['brakesF.padMu', 'Front pad friction', '', 0.2], ['brakesR.padMu', 'Rear pad friction', '', 0.2],
    ['brakesF.rotorOD', 'Front rotor diameter', 'mm', 0.15], ['brakesR.rotorOD', 'Rear rotor diameter', 'mm', 0.15], ['vehicle.mass', 'Mass with driver', 'kg', 0.15], ['vehicle.hcg', 'Centre of gravity height', 'mm', 0.25],
    ['vehicle.wdF', 'Static weight on front axle', '%', 0.1], ['vehicle.muPeak', 'Peak road adhesion', '', 0.3], ['hydraulics.airPct', 'Trapped air', '%', 1], ['vehicle.tyreR', 'Tyre radius', 'mm', 0.1]];
  const SWEEP_OUT = [
    ['lockF', 'Pedal force at front lock', 'N', a => a.lf.F], ['lockR', 'Pedal force at rear lock', 'N', a => a.lf.R], ['lockAll', 'Pedal force at all-wheel lock', 'N', a => a.Fall],
    ['share', 'Installed front share', '%', a => a.D * 100], ['eta', 'Braking efficiency', '%', a => a.eff.eta * 100], ['travel', 'Pedal travel at lock', 'mm', a => a.travelLock * 1000],
    ['pF', 'Front line pressure at lock', 'bar', a => a.Pall.PF / 1e5], ['stop', 'Stopping distance', 'm', null], ['mfdd', 'Mean fully developed deceleration', 'g', null]];
  function runSweep() {
    const sw = view.sweep;
    if (!sw.out.length) { message('Sensitivity study', 'Select at least one result.', 'warn'); return; }
    if (!(sw.to > sw.from)) { message('Sensitivity study', '"To" must be greater than "From".', 'warn'); return; }
    const vals = Array.from({ length: sw.steps }, (_, i) => sw.from + (sw.to - sw.from) * i / (sw.steps - 1));
    const needSim = sw.out.includes('stop') || sw.out.includes('mfdd');
    const res = []; let i = 0;
    const step = () => {
      if (i >= vals.length) { sw.result = { vals, res, param: sw.param, out: sw.out.slice() }; status('Sensitivity study finished'); renderSweep(); return; }
      const st = B.clone(proj.state); set(st, sw.param, vals[i]);
      const a = B.analyse(st); const row = {};
      SWEEP_OUT.forEach(o => { if (o[3]) row[o[0]] = o[3](a); });
      if (needSim) { const sm = B.simulate(st); row.stop = sm.stopX; row.mfdd = sm.mfdd; }
      res.push(row); i++; status(`Sensitivity study ${i} of ${vals.length}`); setTimeout(step, 0);
    };
    step();
  }
  function renderSweep() {
    const r = view.sweep.result; tabN = 0; figN = 0;
    if (!r) { $('#swT').innerHTML = '<div class="box"><div class="bb note">Choose a parameter and results, then run the study.</div></div>'; $('#swFigs').innerHTML = ''; return; }
    const p = SWEEP_PARAMS.find(x => x[0] === r.param), outs = SWEEP_OUT.filter(o => r.out.includes(o[0]));
    $('#swFigs').innerHTML = outs.map(o => fig('sw_' + o[0])).join('');
    const cur = get(proj.state, r.param);
    outs.forEach(o => {
      const d = r.vals.map((v, i) => [v, r.res[i][o[0]]]).filter(q => isFinite(q[1]));
      const ys = d.map(q => q[1]); const span = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
      drawLine('sw_' + o[0], { x: { label: p[1], unit: p[2] }, y: { label: o[1], unit: o[2], zero: false }, series: [{ name: o[1], data: d, label: false }], vlines: [{ x: cur, label: 'Project value', dash: 'dot' }] },
        `${o[1]} against ${p[1].toLowerCase()}.`, `Range ${fx(Math.min(...ys), 1)} to ${fx(Math.max(...ys), 1)} ${o[2]} over the study, a change of ${fx(span, 1)} ${o[2]}.`);
    });
    $('#swT').innerHTML = `<div class="box"><div class="bb" style="overflow-x:auto">${tbl(T(`Sensitivity to ${p[1].toLowerCase()}`), [`${p[1]}${p[2] ? ' (' + p[2] + ')' : ''}`, ...outs.map(o => `${o[1]}${o[2] ? ' (' + o[2] + ')' : ''}`)], r.vals.map((v, i) => [fx(v, 2), ...outs.map(o => fx(r.res[i][o[0]], 1))]))}</div></div>`;
  }

  // ------------------------------------------------------------------ comparison
  function setBaseline() {
    if (!proj || !has('compare')) return;
    baseline = { state: B.clone(proj.state), name: proj.state.meta.name, time: new Date().toISOString(), src: 'Current design' };
    status('Baseline set from the current design'); toast('Baseline set. Change the design and open Design comparison to see the difference.');
    if (page === 'compare') buildDoc();
  }
  let cmpCache = { key: '', a: null, b: null };
  function renderCompare() {
    tabN = 0; figN = 0;
    if (!baseline) { $('#cmInfo').innerHTML = '<div class="box" style="max-width:640px"><div class="bb">No baseline is set. Use <b>Set baseline from current</b> to store the design as it is now, then change inputs to compare.</div></div>'; $('#cmT').innerHTML = $('#cmT2').innerHTML = ''; return; }
    const key = JSON.stringify([baseline.state, proj.state]);
    if (cmpCache.key !== key) { cmpCache = { key, a: B.analyse(baseline.state), b: A, sa: B.simulate(baseline.state), sb: B.simulate(proj.state) }; }
    const a = cmpCache.a, b = cmpCache.b, sa = cmpCache.sa, sb = cmpCache.sb;
    $('#cmInfo').innerHTML = `<p class="note" style="margin:0">Baseline: <b>${esc(baseline.name)}</b>, ${esc(baseline.src)}, ${new Date(baseline.time).toLocaleString()}.</p>`;
    const rows = [
      ['Installed front share', a.D * 100, b.D * 100, '%', 1], ['Ideal front share', a.idealStatic * 100, b.idealStatic * 100, '%', 1], ['Pedal force at front lock', a.lf.F, b.lf.F, 'N', 0],
      ['Pedal force at rear lock', a.lf.R, b.lf.R, 'N', 0], ['Braking efficiency', a.eff.eta * 100, b.eff.eta * 100, '%', 1], ['Pedal travel at lock', a.travelLock * 1000, b.travelLock * 1000, 'mm', 1],
      ['Front pressure at lock', a.Pall.PF / 1e5, b.Pall.PF / 1e5, 'bar', 1], ['Stopping distance', sa.stopX, sb.stopX, 'm', 2], ['Mean fully developed deceleration', sa.mfdd, sb.mfdd, 'g', 3]];
    $('#cmT').innerHTML = `<div class="box"><div class="bb">${tbl(T('Results, baseline and current'), ['Result', 'Baseline', 'Current', 'Change', 'Unit'], rows.map(r => { const d = r[2] - r[1]; return [r[0], fx(r[1], r[4]), fx(r[2], r[4]), Math.abs(d) < Math.pow(10, -r[4]) / 2 ? '0' : (d > 0 ? '+' : '−') + fx(Math.abs(d), r[4]), r[3]]; }), { textCols: [4] })}</div></div>`;
    const diffs = []; const walk = (x, y, pre) => { for (const k in y) { if (k === 'meta') continue; if (y[k] && typeof y[k] === 'object' && !Array.isArray(y[k])) walk(x[k] || {}, y[k], pre + k + '.'); else if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) diffs.push([pre + k, x[k], y[k]]); } };
    walk(baseline.state, proj.state, '');
    const labelOf = (p) => { for (const k in GRIDS) for (const [, fs] of GRIDS[k]) { const f = fs.find(f => f.path === p); if (f) return f.label + (f.unit ? ` (${f.unit})` : ''); } return p; };
    $('#cmT2').innerHTML = `<div class="box"><div class="bb">${tbl(T('Changed inputs'), ['Input', 'Baseline', 'Current'], diffs.length ? diffs.map(d => [labelOf(d[0]), esc(d[1]), esc(d[2])]) : [['No inputs differ from the baseline', '', '']], { textCols: [1, 2] })}</div></div>`;
    const swa = B.staticSweep(B.toSI(baseline.state), 0, { Fmax: 800 }), swb = B.staticSweep(A.S, 0, { Fmax: 800 });
    drawLine('cmDecel', { x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Deceleration', unit: 'g', min: 0 }, series: [{ name: 'Baseline', data: swa.pts.map(p => [p.Fp, p.ax / g0]), dash: 'dash' }, { name: 'Current', data: swb.pts.map(p => [p.Fp, p.ax / g0]) }] },
      'Deceleration against pedal force, baseline and current.', `Front lock moves from ${fx(a.lf.F)} N to ${fx(b.lf.F)} N.`);
    const da = B.balanceDiagram(B.toSI(baseline.state), A.S.muPeak, 0), db = B.balanceDiagram(A.S, A.S.muPeak, 0);
    drawLine('cmBal', { aspect: 1, x: { label: 'Rear braking force / vehicle weight', min: 0, max: +(Math.max(0.6, db.zmax * 0.7)).toFixed(1) }, y: { label: 'Front braking force / vehicle weight', min: 0, max: +db.zmax.toFixed(1) }, series: [{ name: 'Ideal', data: monoX(db.ideal), grey: true }, { name: 'Baseline', data: da.inst.map(p => [p.x, p.y]), dash: 'dash' }, { name: 'Current', data: db.inst.map(p => [p.x, p.y]) }] },
      'Installed brake force distribution, baseline and current.', `Front share changes from ${fx(a.D * 100, 1)} % to ${fx(b.D * 100, 1)} %.`);
  }

  // ------------------------------------------------------------------ project lifecycle
  function newProject(tpl) {
    const st = tpl === 'blank' ? B.clone(B.BASE) : B.clone(B.PRESETS[tpl].data);
    st.meta.name = { blank: 'New project', 'fs-ev': 'FS EV car', 'fs-cv': 'FS CV car', asurt14: 'ASURT 14' }[tpl];
    loadProject({ state: st, path: null, dirty: false });
    status('New project created');
  }
  function loadProject(p) {
    proj = p; undoStack = []; redoStack = []; SIM = null; simKey = ''; view.mu = null; view.ay = null; view.Fp = null; view.sweep.result = null; cmpCache.key = '';
    buildTree(); renderRibbon(); closeBackstage(); refresh(true);
    go(PAGES.find(x => x.id === page) ? page : 'balance');
  }
  async function confirmDiscard() {
    if (!proj || !proj.dirty) return true;
    const r = await dialog('Brake Design Studio', `Save changes to ${esc(proj.state.meta.name)}?`, 'warn', [['save', 'Save', true], ['discard', "Don't save"], ['cancel', 'Cancel']]);
    if (r === 'save') return await save(false);
    return r === 'discard';
  }
  async function openFile(path) {
    if (!LIC.valid) { openBackstage('licence'); return; }
    if (!(await confirmDiscard())) return;
    const r = await host.file.open(path || null); if (!r) return;
    if (r.error) { message('Open project', `The file could not be opened. ${esc(r.error)}`, 'warn'); return; }
    try {
      const j = JSON.parse(r.text); const p = j.project || j;
      if (!p.vehicle || !p.pedal) throw new Error('not a project');
      const st = B.merge(B.clone(B.BASE), p);
      loadProject({ state: st, path: r.path, dirty: false });
      settings.lastPath = r.path; saveSettings(); host.recovery.clear();
      status(`Opened ${r.path}`);
    } catch (e) { message('Open project', 'This file is not a Brake Design Studio project.', 'warn'); }
  }
  function serial() { return JSON.stringify({ app: 'Brake Design Studio', format: 1, version: VERSION, saved: new Date().toISOString(), author: settings.author || '', project: proj.state }, null, 2); }
  async function save(as) {
    if (!proj || !LIC.valid) return false;
    const r = await host.file.save(as ? null : proj.path, serial(), proj.state.meta.name);
    if (!r) return false;
    if (r.error) { message('Save project', `The project could not be saved. ${esc(r.error)}`, 'warn'); return false; }
    proj.path = r.path; proj.dirty = false; settings.lastPath = r.path; saveSettings(); host.recovery.clear();
    const nm = r.path.split(/[\\/]/).pop().replace(/\.bds$/i, ''); if (proj.state.meta.name === 'New project' || as) proj.state.meta.name = nm;
    updateTitle(); buildTree(); status(`Saved ${r.path}`);
    if ($('#bs').classList.contains('on')) closeBackstage();
    return true;
  }
  async function closeProject() {
    if (!(await confirmDiscard())) return;
    proj = null; A = null; SIM = null; host.recovery.clear();
    $('#work').innerHTML = emptyWS(); buildTree(); renderRibbon(); renderMessages(); renderStatus(); updateTitle();
    openBackstage('recent');
  }
  async function exitApp() {
    if (settings.confirmExit && proj && proj.dirty) { if (!(await confirmDiscard())) return; }
    await host.quit();
  }
  const emptyWS = () => `<div class="empty-ws"><div>${fileIcon.replace('class="ico"', 'width="64" height="72"')}<p>No project is open.<br>Create a project or open one from the File menu.</p><button class="btn" id="emptyNew">New project</button> <button class="btn" id="emptyOpen">Open…</button></div></div>`;
  document.addEventListener('click', (e) => { if (e.target.id === 'emptyNew') openBackstage('new'); if (e.target.id === 'emptyOpen') openFile(); });
  function applyRecommended() {
    if (!proj || !A) return;
    if (A.recBias == null) { message('Apply recommended balance', 'No balance bar setting reaches the target. Change the master cylinder bores or calipers.', 'warn'); return; }
    commit('pedal.bias', Math.round(A.recBias * 200) / 2); refreshGrids(); toast(`Balance bar set to ${fx(proj.state.pedal.bias, 1)} % front.`);
  }
  // autosave for recovery
  setInterval(() => { if (proj && proj.dirty && settings.autosaveMin > 0) host.recovery.write(serial()); }, 60000);
  let lastAuto = Date.now();
  setInterval(() => { if (proj && proj.dirty && settings.autosaveMin > 0 && Date.now() - lastAuto > settings.autosaveMin * 60000) { lastAuto = Date.now(); host.recovery.write(serial()); host.log('recovery snapshot'); } }, 15000);

  // ------------------------------------------------------------------ export
  const safeName = () => ((proj && proj.state.meta.name) || 'project').replace(/[^\w\-]+/g, '_');
  async function exportFile(name, data, kind) {
    if (!host.desktop) { toast('Exporting requires the desktop application.'); return; }
    const r = await host.file.exportFile(name, data, kind); if (r && r.path) { status(`Exported ${r.path}`); toast(`Exported ${r.path.split(/[\\/]/).pop()}.`); }
  }
  function exportResultsCSV() {
    if (!proj) return;
    const sw = B.staticSweep(A.S, 0, { Fmax: 1000 }), vol = B.volumetricSweep(A.S, 1000);
    const h = 'Pedal force (N),Front pressure (bar),Rear pressure (bar),Front braking force (N),Rear braking force (N),Deceleration (g),Front locked,Rear locked,Pedal travel (mm),Front fluid volume (cm3),Rear fluid volume (cm3)';
    const rows = sw.pts.map((p, i) => { const v = vol[Math.round(i / (sw.pts.length - 1) * 100)]; return [p.Fp, p.PF / 1e5, p.PR / 1e5, p.FF, p.FR, p.ax / g0, +p.fL, +p.rL, v.pedal * 1000, v.vf.total * 1e6, v.vr.total * 1e6].map(x => +x.toFixed(4)).join(','); });
    exportFile(`${safeName()}_results.csv`, h + '\n' + rows.join('\n'), 'CSV');
  }
  function exportSimCSV() {
    if (!SIM) { message('Export simulation', 'Run the stop simulation first.', 'info'); return; }
    const h = 'Time (s),Pedal force (N),Front pressure (bar),Rear pressure (bar),Speed (km/h),Distance (m),Deceleration (g),FL speed (km/h),FR speed (km/h),RL speed (km/h),RR speed (km/h),FL slip,FR slip,RL slip,RR slip,FL Fz (N),FR Fz (N),RL Fz (N),RR Fz (N),FL Fx (N),FR Fx (N),RL Fx (N),RR Fx (N)';
    exportFile(`${safeName()}_stop.csv`, h + '\n' + SIM.rows.map(r => [r.t, r.Fped, r.PF / 1e5, r.PR / 1e5, r.V * 3.6, r.x, r.ax, ...r.w, ...r.slip, ...r.Fz, ...r.Fx].map(v => +v.toFixed(5)).join(',')).join('\n'), 'CSV');
  }
  function exportSweepCSV() {
    const r = view.sweep.result; if (!r) { message('Export study', 'Run the study first.', 'info'); return; }
    const p = SWEEP_PARAMS.find(x => x[0] === r.param), outs = SWEEP_OUT.filter(o => r.out.includes(o[0]));
    exportFile(`${safeName()}_study.csv`, [`${p[1]} (${p[2]})`, ...outs.map(o => `${o[1]} (${o[2]})`)].join(',') + '\n' + r.vals.map((v, i) => [v, ...outs.map(o => r.res[i][o[0]])].map(x => +(+x).toPrecision(6)).join(',')).join('\n'), 'CSV');
  }

  // ------------------------------------------------------------------ report
  async function exportPDF() {
    if (!proj || !has('report')) { if (proj) message('PDF report', 'PDF reports are included in the Team and Professional editions.', 'info'); return; }
    status('Preparing report…');
    if (!SIM || simKey !== JSON.stringify(proj.state)) { SIM = B.simulate(proj.state); simKey = JSON.stringify(proj.state); }
    const keepMono = P.opts.mono, keepRo = P.opts.readout; P.opts.mono = true; P.opts.readout = false;
    const holder = document.createElement('div'); holder.style.cssText = 'position:fixed;left:-3000px;top:0;width:700px'; document.body.appendChild(holder);
    const mk = (fn) => { const d = document.createElement('div'); d.style.width = '700px'; holder.appendChild(d); return fn(d); };
    const S = A.S, st = proj.state, out = [];
    let fn = 0; const figR = (svgText, cap) => `<div class="fig">${svgText}<div class="cap"><b>Figure ${++fn}.</b> ${cap}</div></div>`;
    const d = B.balanceDiagram(S, S.muPeak, 0);
    out.push(figR(mk(el => P.line(el, { aspect: 0.78, x: { label: 'Rear braking force / vehicle weight', min: 0, max: +(Math.max(0.6, d.zmax * 0.7)).toFixed(1) }, y: { label: 'Front braking force / vehicle weight', min: 0, max: +d.zmax.toFixed(1) }, series: [{ name: 'Ideal', data: monoX(d.ideal) }, { name: 'Installed', data: d.inst.map(p => [p.x, p.y]), dash: 'dash' }, { name: 'Front lock', data: d.lockF.map(p => [p.x, p.y]), dash: 'dot', grey: true }, { name: 'Rear lock', data: d.lockR.map(p => [p.x, p.y]), dash: 'dashdot', grey: true }] }).svg()), `Brake force distribution at µ ${S.muPeak}. The ${A.eff.first} axle locks first.`));
    const sw = B.staticSweep(S, 0, { Fmax: 800 });
    out.push(figR(mk(el => P.line(el, { aspect: 0.62, x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Deceleration', unit: 'g', min: 0 }, series: [{ name: 'Deceleration', data: sw.pts.map(p => [p.Fp, p.ax / g0]), label: false }], vlines: [{ x: A.lf.F, label: 'Front locks', dash: 'dot' }, { x: A.lf.R, label: 'Rear locks', dash: 'dash', row: 1 }] }).svg()), `Deceleration against pedal force. Maximum without lock-up ${fx(A.eff.ax / g0, 2)} g.`));
    out.push(figR(mk(el => P.line(el, { aspect: 0.62, x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Line pressure', unit: 'bar', min: 0 }, series: [{ name: 'Front', data: sw.pts.map(p => [p.Fp, p.PF / 1e5]) }, { name: 'Rear', data: sw.pts.map(p => [p.Fp, p.PR / 1e5]), dash: 'dash' }] }).svg()), 'Line pressure against pedal force.'));
    const vp = B.volumetricSweep(S, 800);
    out.push(figR(mk(el => P.line(el, { aspect: 0.62, x: { label: 'Pedal force', unit: 'N', min: 0, max: 800 }, y: { label: 'Pedal travel', unit: 'mm', min: 0 }, series: [{ name: 'Pedal travel', data: vp.map(p => [p.Fp, p.pedal * 1000]), label: false }], hlines: [{ y: st.pedal.pedalTravelMax, label: 'Available travel', dash: 'solid' }, { y: 0.7 * st.pedal.pedalTravelMax, label: '70 % of travel' }] }).svg()), `Pedal travel against pedal force. Lock at ${fx(A.travelLock / S.travelMax * 100)} % of travel.`));
    const r = SIM.rows;
    out.push(figR(mk(el => P.line(el, { aspect: 0.62, x: { label: 'Time', unit: 's', min: 0 }, y: { label: 'Speed', unit: 'km/h', min: 0 }, series: [{ name: 'Vehicle', data: r.map(q => [q.t, q.V * 3.6]), width: 2.4 }, { name: 'Front left', data: r.map(q => [q.t, q.w[0]]), dash: 'dash', width: 1.3 }, { name: 'Rear left', data: r.map(q => [q.t, q.w[2]]), dash: 'dot', width: 1.3 }] }).svg()), `Stop from ${st.sim.v0} km/h. Stopping distance ${fx(SIM.stopX, 1)} m, mean fully developed deceleration ${fx(SIM.mfdd, 2)} g.`));
    const th = B.thermal(st);
    out.push(figR(mk(el => P.line(el, { aspect: 0.5, x: { label: 'Time', unit: 'min', min: 0 }, y: { label: 'Rotor temperature', unit: '°C', min: 0 }, series: [{ name: 'Front rotor', data: th.series.map(p => [p.t / 60, p.TF]), width: 1 }, { name: 'Rear rotor', data: th.series.map(p => [p.t / 60, p.TR]), dash: 'dash', width: 1 }] }).svg()), `Rotor temperature over the endurance run. Settled peak ${fx(th.ssF)} °C front and ${fx(th.ssR)} °C rear.`));
    holder.remove(); P.opts.mono = keepMono; P.opts.readout = keepRo;
    tabN = 0;
    const kv = (rows) => `<table class="sci"><thead><tr><th>Quantity</th><th class="n">Value</th><th>Unit</th></tr></thead><tbody>${rows.map(r2 => `<tr><td>${r2[0]}</td><td class="n">${r2[1]}</td><td>${r2[2] || ''}</td></tr>`).join('')}</tbody></table>`;
    const order = { fail: 0, warn: 1, pass: 2 };
    const L = LIC.license || {};
    $('#report').innerHTML = `${L.ed === 'student' ? '<div class="wm">Student edition</div>' : ''}
      <div class="rp" style="padding:0 16mm"><div class="cover"><div><div style="font-size:10pt;color:#555">Brake system design report</div><h1>${esc(st.meta.name)}</h1><p style="max-width:140mm;color:#333">${esc(st.meta.notes || '')}</p></div>
        <table class="meta"><tr><td>Prepared by</td><td>${esc(settings.author || L.name || '')}</td></tr><tr><td>Organisation</td><td>${esc(L.org || '')}</td></tr><tr><td>Date</td><td>${new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</td></tr><tr><td>Project file</td><td>${esc(proj.path || 'Not saved')}</td></tr><tr><td>Software</td><td>Brake Design Studio ${VERSION}, ${edName(L.ed)} edition, licence ${esc(L.id || '')}</td></tr></table></div></div>
      <div class="rp" style="padding:0 16mm"><h2>1 Summary</h2>
        ${kv([['Installed front share of braking force', fx(A.D * 100, 1), '%'], [`Ideal front share at µ ${S.muPeak}`, fx(A.idealStatic * 100, 1), '%'], ['Recommended balance bar setting', A.recBias ? fx(A.recBias * 100, 1) : '–', '%'], ['Braking efficiency', fx(A.eff.eta * 100, 1), '%'], ['Pedal force at front and rear lock', `${fx(A.lf.F)} / ${fx(A.lf.R)}`, 'N'], ['Line pressure at all-wheel lock, front and rear', `${fx(A.Pall.PF / 1e5, 1)} / ${fx(A.Pall.PR / 1e5, 1)}`, 'bar'], ['Pedal travel at all-wheel lock', fx(A.travelLock * 1000, 1), 'mm'], [`Stopping distance from ${st.sim.v0} km/h`, fx(SIM.stopX, 1), 'm'], ['Mean fully developed deceleration', fx(SIM.mfdd, 2), 'g']])}
        <h2 style="margin-top:8mm">2 Design checks</h2>
        <table class="sci"><thead><tr><th>Status</th><th>Check</th><th>Result</th></tr></thead><tbody>${A.checks.slice().sort((a, b) => order[a.level] - order[b.level]).map(c => `<tr><td>${c.level === 'pass' ? 'Pass' : c.level === 'warn' ? 'Warning' : 'Error'}</td><td>${c.title}<br><span style="color:#666;font-size:8.5pt">${c.rule}</span></td><td>${c.detail}</td></tr>`).join('')}</tbody></table></div>
      <div class="rp" style="padding:0 16mm"><h2>3 Inputs</h2><div class="g2">
        ${kv([['Mass with driver', st.vehicle.mass, 'kg'], ['Static weight on front axle', st.vehicle.wdF, '%'], ['Centre of gravity height', st.vehicle.hcg, 'mm'], ['Wheelbase', st.vehicle.wheelbase, 'mm'], ['Loaded tyre radius', st.vehicle.tyreR, 'mm'], ['Peak and locked adhesion', `${st.vehicle.muPeak} / ${st.vehicle.muLock}`, ''], ['Drag and downforce area', `${st.vehicle.CdA} / ${st.vehicle.ClA}`, 'm<sup>2</sup>'], ['Pedal ratio', st.pedal.ratio, ''], ['Balance bar front share', st.pedal.bias, '%'], ['Master cylinder bores, front and rear', `${st.pedal.mcF} / ${st.pedal.mcR}`, 'mm']])}
        ${kv([['Front caliper', `${st.brakesF.type}, ${st.brakesF.pistons} × Ø${st.brakesF.pistonD} mm per side`, ''], ['Rear caliper', `${st.brakesR.type}, ${st.brakesR.pistons} × Ø${st.brakesR.pistonD} mm per side`, ''], ['Rotor diameters, front and rear', `${st.brakesF.rotorOD} / ${st.brakesR.rotorOD}`, 'mm'], ['Effective radii, front and rear', `${fx(S.cF.reff * 1000, 1)} / ${fx(S.cR.reff * 1000, 1)}`, 'mm'], ['Pad friction, front and rear', `${st.brakesF.padMu} / ${st.brakesR.padMu}`, ''], ['Rear proportioning valve', st.pedal.propValve ? `knee ${st.pedal.propKnee} bar, slope ${st.pedal.propRatio}` : 'None', ''], ['Circuit layout', st.pedal.layout === '4C' ? 'One per caliper' : 'Front and rear', ''], ['Design driver force', st.pedal.driverForce, 'N'], ['Trapped air', st.hydraulics.airPct, '%'], ['Tyre model', st.sim.tyreModel === 'lugre' ? 'LuGre' : 'Slip curve', '']])}
      </div></div>
      <div class="rp" style="padding:0 16mm"><h2>4 Results</h2>${out.slice(0, 2).join('')}</div>
      <div class="rp" style="padding:0 16mm">${out.slice(2, 4).join('')}</div>
      <div class="rp" style="padding:0 16mm">${out.slice(4).join('')}<p style="font-size:8.5pt;color:#555;margin-top:6mm">Method: lumped-parameter brake model after Barakat (SAE 2014-01-2487), volumetric losses after Limpert, Brake Design and Safety (SAE, 1999), tread friction after Åström and Canudas-de-Wit (IEEE Control Systems, 2008).</p></div>`;
    if (host.desktop) { const res = await host.file.pdf(`${safeName()}_brake_report.pdf`); if (res && res.path) { status(`Report saved to ${res.path}`); toast('Report exported.'); } }
    else window.print();
  }

  // ------------------------------------------------------------------ backstage
  const BS_ITEMS = [
    ['save', 'Save', 'save'], ['saveas', 'Save As', 'saveas'], ['open', 'Open', 'open'], ['close', 'Close', 'close'], ['-'],
    ['recent', 'Recent', null], ['new', 'New', null], ['licence', 'Licence', null], ['bug', 'Bug Reporting', null], ['-'],
    ['options', 'Options', 'options'], ['help', 'Help', 'help'], ['about', 'About', 'about'], ['exit', 'Exit', 'exit']];
  let bsPage = 'recent';
  function openBackstage(pg) {
    $('#bs').classList.add('on'); bsPage = pg || (LIC.valid ? 'recent' : 'licence'); renderBackstage();
  }
  function closeBackstage() { if (!LIC.valid) return; $('#bs').classList.remove('on'); }
  function renderBackstage() {
    const off = !LIC.valid;
    $('#bsNav').innerHTML = (proj && LIC.valid ? `<button class="back" id="bsBack">◀&nbsp; Back to project</button>` : '') + BS_ITEMS.map(it => {
      if (it[0] === '-') return '<div style="height:8px"></div>';
      const dis = (['save', 'saveas', 'close'].includes(it[0]) && (!proj || off)) || (['open', 'recent', 'new'].includes(it[0]) && off);
      return `<button data-bs="${it[0]}" class="${it[2] ? '' : 'plainitem'} ${bsPage === it[0] ? 'on' : ''}" ${dis ? 'disabled' : ''}>${it[2] ? svg16(it[2]) : ''}${it[1]}</button>`;
    }).join('');
    $$('#bsNav [data-bs]').forEach(b => b.onclick = () => {
      const k = b.dataset.bs;
      if (k === 'save') return save(false); if (k === 'saveas') return save(true); if (k === 'open') return openFile(); if (k === 'close') return closeProject(); if (k === 'exit') return exitApp();
      bsPage = k; renderBackstage();
    });
    const bk = $('#bsBack'); if (bk) bk.onclick = closeBackstage;
    const body = $('#bsBody');
    ({ recent: bsRecent, new: bsNew, licence: bsLicence, bug: bsBug, options: bsOptions, help: bsHelp, about: bsAbout })[bsPage](body);
  }
  async function bsRecent(el) {
    const list = await host.recent.list(); const rec = await host.recovery.read();
    el.innerHTML = `<div class="bs-page on"><h2>Recent Projects</h2>${rec ? `<div class="ritem" id="recov" style="border-color:#e3c57a;background:#fffaf0">${fileIcon}<div><div class="nm">Recover unsaved project</div><div class="pth">Autosaved ${new Date(rec.time).toLocaleString()}</div></div><span></span></div>` : ''}
      <div class="recent">${list.length ? list.map(r => `<div class="ritem" data-path="${esc(r.path)}" title="${esc(r.path)}">${fileIcon}<div><div class="nm">${esc(r.name)}</div><div class="pth">${esc(shortPath(r.path))}</div></div><button class="pin ${r.pinned ? 'on' : ''}" data-pin="${esc(r.path)}" title="${r.pinned ? 'Unpin from list' : 'Pin to list'}">${r.pinned ? '<svg viewBox="0 0 16 16" width="14"><path d="M5 2h6l-1 5 2 2H9l-1 5-1-5H4l2-2z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 16 16" width="14"><path d="M2 6h6l3-2v8l-3-2H2z" fill="none" stroke="currentColor"/><path d="M11 8h3" stroke="currentColor"/></svg>'}</button></div>`).join('') : '<p>No recent projects. Projects you open or save appear here.</p>'}</div></div>`;
    $$('.ritem[data-path]', el).forEach(r => r.onclick = (e) => { if (e.target.closest('.pin')) return; openFile(r.dataset.path); });
    $$('[data-pin]', el).forEach(b => b.onclick = async () => { await host.recent.pin(b.dataset.pin, !b.classList.contains('on')); bsRecent(el); });
    const rv = $('#recov', el); if (rv) rv.onclick = async () => { if (!(await confirmDiscard())) return; try { const j = JSON.parse(rec.text); loadProject({ state: B.merge(B.clone(B.BASE), j.project), path: null, dirty: true }); host.recovery.clear(); status('Recovered unsaved project'); } catch (e) { message('Recovery', 'The recovery file is damaged.', 'warn'); } };
  }
  const shortPath = (p) => { const parts = p.split(/[\\/]/); return parts.length > 4 ? `${parts[0]}${p.includes('\\') ? '\\' : '/'}…${p.includes('\\') ? '\\' : '/'}${parts.slice(-3).join(p.includes('\\') ? '\\' : '/')}` : p; };
  function bsNew(el) {
    const tiles = [['blank', 'Blank project'], ['fs-ev', 'Formula Student EV'], ['fs-cv', 'Formula Student CV'], ['asurt14', 'ASURT 14 reference']];
    el.innerHTML = `<div class="bs-page on"><h2>New Project</h2><div class="tiles">${tiles.map(t => `<div class="tile" data-tpl="${t[0]}" tabindex="0">${fileIcon.replace('class="ico"', 'width="40" height="46"')}<span>${t[1]}</span></div>`).join('')}</div>
      <h3>Templates</h3><table class="kv"><tr><td>Blank project</td><td>Default values for a 280 kg car on 10 in wheels.</td></tr><tr><td>Formula Student EV</td><td>280 kg, 10 in wheels, downforce package.</td></tr><tr><td>Formula Student CV</td><td>265 kg, 13 in wheels.</td></tr><tr><td>ASURT 14 reference</td><td>The Ain Shams University 2014 car with four hydraulic circuits.</td></tr></table></div>`;
    $$('.tile', el).forEach(t => { const go2 = async () => { if (await confirmDiscard()) newProject(t.dataset.tpl); }; t.onclick = go2; t.onkeydown = (e) => { if (e.key === 'Enter') go2(); }; });
  }
  async function bsLicence(el) {
    LIC = await host.licence.status();
    const L = LIC.license || {};
    const ok = LIC.valid;
    el.innerHTML = `<div class="bs-page on"><div class="lic-state ${ok ? 'ok' : 'bad'}">${ok ? `Product Activated [${edName(L.ed)}]` : 'Product Not Activated'}</div>
      <table class="kv"><tr><td><b>Brake Design Studio</b></td><td></td></tr><tr><td>Version</td><td>${VERSION} (build ${BUILD})</td></tr>
      ${ok || L.id ? `<tr><td>Licence ID</td><td>${esc(L.id || '')}</td></tr><tr><td>Licensed to</td><td>${esc(L.name || '')}${L.org ? ', ' + esc(L.org) : ''}</td></tr><tr><td>Edition</td><td>${edName(L.ed)}</td></tr><tr><td>Expires</td><td>${L.exp ? esc(L.exp) + (LIC.daysLeft != null ? ` (${LIC.daysLeft} days)` : '') : 'Perpetual'}</td></tr><tr><td>Locked to</td><td>${!L.mid || L.mid === '*' ? 'Any computer' : esc(L.mid)}</td></tr>` : ''}
      <tr><td>Machine ID</td><td><span class="mid" id="mid">${esc(LIC.machineId || '')}</span> &nbsp;<button class="btn" id="cpMid">Copy</button></td></tr></table>
      <h3>Licence key</h3><textarea class="lic-key" id="licKey" spellcheck="false" placeholder="Paste your licence key here, or load a licence file.">${''}</textarea>
      <div style="display:flex;gap:6px;margin-top:8px;align-items:center"><button class="btn def" id="licAct">Activate</button><button class="btn" id="licFile">Load licence file…</button><button class="btn" id="licDeact" ${LIC.activated ? '' : 'disabled'}>Deactivate</button>
      <label style="margin-left:14px;display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="licClose" ${LIC.deactivateOnClose ? 'checked' : ''} ${LIC.activated ? '' : 'disabled'}>Deactivate on closing?</label></div>
      <h3>Information</h3><p id="licInfo">${ok ? (LIC.daysLeft != null && LIC.daysLeft <= 30 ? `Your licence expires in ${LIC.daysLeft} days. Contact your licence administrator to renew.` : 'Your licence is valid.') : esc(LIC.reason || '')}</p>
      ${!ok ? `<p>To get a licence, send your machine ID to your licence administrator. You will receive a licence key or a .bdslic file.</p>` : ''}</div>`;
    $('#cpMid').onclick = () => { copyText(LIC.machineId || '').then(() => toast('Machine ID copied.')); };
    $('#licAct').onclick = async () => {
      const k = $('#licKey').value.trim(); if (!k) { $('#licInfo').textContent = 'Paste a licence key first.'; return; }
      const r = await host.licence.activate(k);
      if (r.valid) { LIC = r; afterLicence(); toast(`Activated: ${edName(r.license.ed)} edition.`); bsLicence(el); renderBackstage(); }
      else $('#licInfo').innerHTML = `<span style="color:var(--bad)">${esc(r.reason)}</span>`;
    };
    $('#licFile').onclick = async () => { const k = await host.licence.loadFile(); if (k) { $('#licKey').value = k; $('#licAct').click(); } };
    $('#licDeact').onclick = async () => {
      const r = await dialog('Deactivate licence', 'Remove the licence from this computer? You will need the licence key to activate again.', 'warn', [['yes', 'Deactivate', true], ['no', 'Cancel']]);
      if (r !== 'yes') return;
      if (!(await confirmDiscard())) return;
      LIC = await host.licence.deactivate(); proj = null; afterLicence(); renderBackstage();
    };
    $('#licClose').onchange = (e) => host.licence.setDeactivateOnClose(e.target.checked);
  }
  function afterLicence() {
    updateTitle(); renderRibbon(); buildTree(); renderStatus();
    if (!LIC.valid) { proj = null; $('#work').innerHTML = emptyWS(); renderMessages(); }
    else if (!proj) $('#work').innerHTML = emptyWS();
  }
  async function bsBug(el) {
    const inf = INFO;
    el.innerHTML = `<div class="bs-page on"><h2>Bug Reporting</h2><p>Describe the problem. The report includes the diagnostic information below so the issue can be reproduced.</p>
      <div class="formrow"><label for="bgSum">Summary</label><input type="text" id="bgSum" maxlength="140"></div>
      <div class="formrow"><label for="bgCat">Area</label><select id="bgCat"><option>Calculation result</option><option>Plot or report</option><option>User interface</option><option>Files and saving</option><option>Licence</option><option>Crash or freeze</option><option>Other</option></select></div>
      <div class="formrow"><label for="bgSev">Severity</label><select id="bgSev"><option>Minor</option><option selected>Normal</option><option>Major</option><option>Blocks my work</option></select></div>
      <div class="formrow" style="align-items:start"><label for="bgSteps">Steps to reproduce</label><textarea id="bgSteps" placeholder="1. Open …&#10;2. Change …&#10;3. The result shows …"></textarea></div>
      <div class="formrow" style="align-items:start"><label for="bgExp">Expected result</label><textarea id="bgExp" style="height:54px"></textarea></div>
      <div class="formrow"><label for="bgMail">Your e-mail</label><input type="email" id="bgMail" placeholder="Optional, for follow-up"></div>
      <div class="formrow"><label></label><div><label style="display:inline-flex;gap:6px;align-items:center;margin-right:16px"><input type="checkbox" id="bgProj" ${proj ? 'checked' : 'disabled'}>Include the open project</label><label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="bgLog" checked>Include the application log</label></div></div>
      <div class="formrow"><label></label><div style="display:flex;gap:6px"><button class="btn def" id="bgSave">Save report…</button><button class="btn" id="bgCopy">Copy to clipboard</button><button class="btn" id="bgFolder">Open log folder</button></div></div>
      <h3>Diagnostic information</h3><table class="kv"><tr><td>Product</td><td>Brake Design Studio ${VERSION} (build ${BUILD})</td></tr><tr><td>Runtime</td><td>Electron ${esc(inf.electron || '')}, Chromium ${esc(inf.chrome || '')}</td></tr><tr><td>Operating system</td><td>${esc(inf.os || '')}</td></tr><tr><td>Processor</td><td>${esc(inf.cpu || '')}, ${esc(inf.memGB || '')} GB memory</td></tr><tr><td>Licence</td><td>${LIC.valid ? esc(`${LIC.license.id}, ${edName(LIC.license.ed)}`) : 'Not activated'}</td></tr><tr><td>Machine ID</td><td>${esc(LIC.machineId || '')}</td></tr></table>
      ${inf.supportEmail ? `<p>Send the saved report to <b>${esc(inf.supportEmail)}</b>.</p>` : '<p>Send the saved report to your tool administrator.</p>'}</div>`;
    const build = async () => {
      const lines = [`Brake Design Studio bug report`, `Created: ${new Date().toISOString()}`, `Summary: ${$('#bgSum').value}`, `Area: ${$('#bgCat').value}`, `Severity: ${$('#bgSev').value}`, `Contact: ${$('#bgMail').value}`, '', 'Steps to reproduce:', $('#bgSteps').value, '', 'Expected result:', $('#bgExp').value, '', '--- Diagnostics', `Version: ${VERSION} build ${BUILD}`, `Electron: ${inf.electron} Chromium: ${inf.chrome}`, `OS: ${inf.os}`, `CPU: ${inf.cpu} Memory: ${inf.memGB} GB`, `Licence: ${LIC.valid ? LIC.license.id + ' ' + LIC.license.ed : 'not activated'}`, `Machine: ${LIC.machineId}`, `Page: ${page}`];
      if ($('#bgLog').checked) lines.push('', '--- Log', await host.getLog());
      if ($('#bgProj').checked && proj) lines.push('', '--- Project', serial());
      return lines.join('\n');
    };
    $('#bgSave').onclick = async () => { if (!$('#bgSum').value.trim()) { $('#bgSum').focus(); toast('Enter a summary first.'); return; } await exportFile(`BDS_bug_report_${new Date().toISOString().slice(0, 10)}.txt`, await build(), 'Text'); };
    $('#bgCopy').onclick = async () => { await copyText(await build()); toast('Report copied to the clipboard.'); };
    $('#bgFolder').onclick = () => host.showLogFolder();
  }
  function bsOptions(el) {
    const s = settings;
    el.innerHTML = `<div class="bs-page on"><h2>Options</h2>
      <h3>General</h3>
      <div class="formrow"><label for="opAuthor">Author name on reports</label><input type="text" id="opAuthor" value="${esc(s.author)}"></div>
      <div class="formrow"><label for="opAuto">Recovery snapshot interval</label><div><input type="number" id="opAuto" min="0" max="60" step="1" value="${s.autosaveMin}" style="width:70px"> minutes (0 turns it off)</div></div>
      <div class="formrow"><label></label><label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="opOpen" ${s.openLast ? 'checked' : ''}>Open the last project at start-up</label></div>
      <div class="formrow"><label></label><label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="opExit" ${s.confirmExit ? 'checked' : ''}>Ask to save changes on exit</label></div>
      <h3>Plots</h3>
      <div class="formrow"><label for="opStyle">Curve style</label><select id="opStyle"><option value="mono" ${s.mono ? 'selected' : ''}>Publication, black with line styles</option><option value="colour" ${s.mono ? '' : 'selected'}>Colour</option></select></div>
      <div class="formrow"><label for="opLw">Curve line width</label><div><input type="number" id="opLw" min="1" max="3" step="0.1" value="${s.lineWidth}" style="width:70px"> px</div></div>
      <div class="formrow"><label></label><label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="opRo" ${s.readout ? 'checked' : ''}>Show cursor readout on plots</label></div>
      <h3>Display</h3>
      <div class="formrow"><label for="opZoom">Zoom</label><select id="opZoom">${[0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4].map(z => `<option value="${z}" ${Math.abs(s.zoom - z) < 0.01 ? 'selected' : ''}>${Math.round(z * 100)} %</option>`).join('')}</select></div>
      <div style="margin-top:16px;display:flex;gap:6px"><button class="btn" id="opReset">Restore defaults</button></div></div>`;
    const upd = () => {
      s.author = $('#opAuthor').value; s.autosaveMin = Math.max(0, Math.min(60, +$('#opAuto').value || 0)); s.openLast = $('#opOpen').checked; s.confirmExit = $('#opExit').checked;
      s.mono = $('#opStyle').value === 'mono'; s.lineWidth = Math.max(1, Math.min(3, +$('#opLw').value || 1.9)); s.readout = $('#opRo').checked; s.zoom = +$('#opZoom').value;
      saveSettings(); applyPlotSettings(); host.zoom(s.zoom); status('Options saved');
    };
    $$('input,select', el).forEach(i => i.onchange = upd);
    $('#opReset').onclick = () => { settings = Object.assign({}, DEFAULT_SETTINGS); saveSettings(); applyPlotSettings(); host.zoom(1); bsOptions(el); };
  }
  function bsHelp(el) {
    const sec = [
      ['start', 'Getting started', `<p>Open <b>File &gt; New</b> and pick a template, or open a saved project. Inputs are grouped under <b>Inputs</b> in the project tree. Every analysis updates as soon as you change a value.</p><p>Hover over a property to see its description at the bottom of the property grid. Values outside the allowed range are marked red and not applied.</p>`],
      ['flow', 'Recommended workflow', `<ol><li>Enter mass, centre of gravity height and wheelbase on <b>Vehicle</b>.</li><li>Choose pedal ratio and master cylinder bores on <b>Pedal box and master cylinders</b>.</li><li>Enter caliper and rotor sizes on <b>Calipers and rotors</b>.</li><li>Open <b>Brake balance</b> and apply the recommended balance bar setting.</li><li>Check pedal travel on <b>Fluid volume and pedal travel</b>.</li><li>Run the <b>Stop simulation</b> and review <b>Design checks</b>.</li><li>Export the PDF report.</li></ol>`],
      ['model', 'Calculation method', `<p>Line pressure p = φF<sub>p</sub>L<sub>p</sub>/A<sub>mc</sub> for the front circuit, with φ the balance bar front share and the rear circuit using 1 − φ. Brake torque per wheel T<sub>b</sub> = 2µ<sub>pad</sub>pA<sub>cal</sub>r<sub>eff</sub>, and tyre force F<sub>b</sub> = T<sub>b</sub>/r<sub>w</sub>.</p><p>Axle loads include longitudinal transfer mah/L and downforce. An axle locks when its braking force exceeds µ times its normal load. The ideal front share is (ψ<sub>f</sub>W + µWh/L + D<sub>f</sub>)/(W + D).</p><p>Fluid volume adds master cylinder loss, hard line and hose expansion, caliper deformation, pad compression, pad clearance, fluid compression and trapped air. Pedal travel is L<sub>p</sub>(ΣV/A<sub>mc</sub> + L<sub>o</sub>), weighted by the balance bar.</p><p>The stop simulation integrates four wheels with a fourth-order Runge–Kutta method at 0.1 ms steps. Each wheel can be a rigid body or a hub and tread ring joined by the sidewall stiffness K<sub>t</sub> and damping C<sub>t</sub>.</p>`],
      ['plots', 'Reading the plots', `<p>Curves are labelled directly at their ends and told apart by line style. Move the cursor over a plot to read values. Use the buttons that appear in the corner of each figure to copy it, save it as SVG or PNG, or export its data.</p><p>Switch to colour curves under <b>View &gt; Plot style</b>.</p>`],
      ['studies', 'Studies', `<p><b>Sensitivity study</b> varies one input over a range and plots the chosen results. <b>Design comparison</b> compares the current design with a stored baseline. Set the baseline under <b>Home &gt; Set baseline</b>.</p>`],
      ['files', 'Files and recovery', `<p>Projects are saved as .bds files. A recovery snapshot of unsaved work is written at the interval set in <b>Options</b>. If the program closes unexpectedly, the snapshot is offered under <b>File &gt; Recent</b>.</p>`],
      ['lic', 'Licensing', `<p>Each licence key is signed and contains the licensee, edition and expiry date. It can be locked to one computer by its machine ID. Activate under <b>File &gt; Licence</b>. Student licences add a watermark to reports. Team and Professional licences add the sensitivity study and design comparison.</p>`],
      ['keys', 'Keyboard shortcuts', `<table class="kv"><tr><td>Ctrl+N</td><td>New project</td></tr><tr><td>Ctrl+O</td><td>Open</td></tr><tr><td>Ctrl+S</td><td>Save</td></tr><tr><td>Ctrl+Shift+S</td><td>Save As</td></tr><tr><td>Ctrl+Z, Ctrl+Y</td><td>Undo, Redo</td></tr><tr><td>Ctrl+P</td><td>PDF report</td></tr><tr><td>F5</td><td>Run stop simulation</td></tr><tr><td>F1</td><td>Help</td></tr></table>`],
      ['refs', 'References', `<p>Barakat, M. S. ASURT Formula Student brake design. SAE Int. J. Passeng. Cars Mech. Syst. 2014;7(4):1274–86. doi:10.4271/2014-01-2487.</p><p>Limpert, R. Brake design and safety. 2nd ed. Warrendale: SAE; 1999.</p><p>Åström, K. J., Canudas-de-Wit, C. Revisiting the LuGre friction model. IEEE Control Syst. 2008;28(6):101–14.</p><p>Formula Student Germany. Formula Student Rules 2026, section T6 Brake System.</p>`]];
    el.innerHTML = `<div class="bs-page on help"><h2>Help</h2><div style="display:grid;grid-template-columns:200px 1fr;gap:24px"><div class="help-toc">${sec.map(s => `<a data-h="${s[0]}">${s[1]}</a>`).join('')}</div><div>${sec.map(s => `<h4 id="h_${s[0]}">${s[1]}</h4>${s[2]}`).join('')}</div></div></div>`;
    $$('[data-h]', el).forEach(a => a.onclick = () => { const t = $('#h_' + a.dataset.h); t.scrollIntoView({ block: 'start' }); });
  }
  function bsAbout(el) {
    const L = LIC.license || {};
    el.innerHTML = `<div class="bs-page on"><h2>About</h2><div style="display:flex;gap:18px;align-items:flex-start"><svg viewBox="0 0 18 18" width="64" height="64">${logo.replace(/<svg[^>]*>|<\/svg>/g, '')}</svg><div>
      <div style="font-size:18px;font-weight:600">Brake Design Studio</div><div style="color:var(--text2)">Brake system design and analysis for Formula Student cars</div>
      <table class="kv" style="margin-top:12px"><tr><td>Version</td><td>${VERSION}</td></tr><tr><td>Build</td><td>${BUILD}</td></tr><tr><td>Runtime</td><td>Electron ${esc(INFO.electron || '')}</td></tr><tr><td>Licensed to</td><td>${LIC.valid ? esc(`${L.name}${L.org ? ', ' + L.org : ''}`) : 'Not activated'}</td></tr><tr><td>Edition</td><td>${LIC.valid ? edName(L.ed) : '–'}</td></tr></table>
      <h3>Third-party software</h3><p>Electron and Chromium, MIT and BSD licences. The ASU Racing Team brake model, BSD 3-clause licence, Copyright 2015 Mohamed Samy.</p></div></div></div>`;
  }

  // ------------------------------------------------------------------ dialogs and toasts
  let dlgResolve = null;
  function dialog(title, text, kind, buttons) {
    const icon = kind === 'warn' ? '<svg viewBox="0 0 32 32"><path d="M16 3L30 28H2z" fill="#f2c94c" stroke="#a37b12"/><path d="M16 12v8" stroke="#222" stroke-width="2.4"/><circle cx="16" cy="24" r="1.5" fill="#222"/></svg>' : '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#e6eef8" stroke="#2f5d94"/><path d="M16 14v9" stroke="#2f5d94" stroke-width="2.6"/><circle cx="16" cy="9.5" r="1.7" fill="#2f5d94"/></svg>';
    $('#dlg').innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><div class="dt">${esc(title)}</div><div class="db">${icon}<div>${text}</div></div><div class="df">${buttons.map(b => `<button class="btn ${b[2] ? 'def' : ''}" data-r="${b[0]}">${b[1]}</button>`).join('')}</div></div>`;
    $('#dlg').classList.add('on');
    $$('#dlg [data-r]').forEach(b => b.onclick = () => closeDialog(b.dataset.r));
    setTimeout(() => { const d = $('#dlg .btn.def') || $('#dlg .btn'); if (d) d.focus(); }, 20);
    return new Promise(res => { dlgResolve = res; });
  }
  function closeDialog(r) { $('#dlg').classList.remove('on'); const f = dlgResolve; dlgResolve = null; if (f) f(r || 'cancel'); }
  const message = (t, m, k) => dialog(t, m, k || 'info', [['ok', 'OK', true]]);
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3200); }
  const saveSettings = () => host.settings.set(settings);
  const copyText = (t) => host.clipboard ? host.clipboard.text(t) : navigator.clipboard.writeText(t);

  // ------------------------------------------------------------------ boot
  async function boot() {
    buildShell(); bindPanels();
    try { settings = Object.assign({}, DEFAULT_SETTINGS, await host.settings.get()); } catch (e) { }
    applyPlotSettings(); applyPanels(); if (settings.zoom !== 1) host.zoom(settings.zoom);
    INFO = await host.info();
    LIC = await host.licence.status();
    $('#work').innerHTML = emptyWS();
    updateTitle(); buildTree(); renderRibbon(); renderStatus();
    setTimeout(() => $('#splash').classList.add('gone'), 650);
    setTimeout(() => $('#splash').remove(), 1000);
    if (!LIC.valid) { openBackstage('licence'); return; }
    if (INFO.argvFile) { await openFile(INFO.argvFile); return; }
    if (settings.openLast && settings.lastPath) { await openFile(settings.lastPath); if (proj) return; }
    openBackstage('recent');
  }
  window.addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(renderPage, 150); });
  window.BDS_UI = { get proj() { return proj; }, go, newProject, openBackstage, get LIC() { return LIC; }, exportPDF, setBaseline, view, runSweep };
  boot();
})();
