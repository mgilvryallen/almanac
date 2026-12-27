// The land for a place, worked out from the almanac's own painting: no drawing here, just numbers.

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

export function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
// smooth 2-D value noise, -1..1
export function noise2D(seed) {
    const r = rng(seed), N = 256, P = new Float32Array(N * N);
    for (let i = 0; i < P.length; i++) P[i] = r() * 2 - 1;
    const at = (i, j) => P[((j & 255) << 8) | (i & 255)];
    return (x, y) => {
        const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a = mix(at(i, j), at(i + 1, j), sx), b = mix(at(i, j + 1), at(i + 1, j + 1), sx);
        return mix(a, b, sy);
    };
}
export function fbm(n, x, y, oct = 4) {
    let s = 0, a = 1, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) { s += n(x * f + o * 17.3, y * f - o * 9.1) * a; norm += a; a *= 0.5; f *= 2.03; }
    return s / norm;
}
// ---------------------------------------------------------------------------
// The almanac's land for a place: run its scene, and note every brush stroke it would make
// ---------------------------------------------------------------------------

export const W2 = 1400, HS = 1000, U2 = 620; // the size the almanac's painting is worked out at

export function capture(ALM, G, place, now) {
    ALM.useZone(place.tz);
    const reg = ALM.regionFor(place), l4 = ALM.l4Here(place);
    const make = l4 && l4.recipe && !reg.match ? ALM.l4Scene(l4.code, l4.recipe) : ALM.SCENES[reg.scene] || ALM.SCENES.rolling || ALM.SCENES.rogue;
    const sc = make({ W: W2, HS, U: U2, now, place });
    const layers = [...sc.back, ...sc.front];
    const calls = [];
    let cur = -1;
    const names = Object.keys(G).filter(k => /^paint[A-Z]/.test(k) && k !== 'paintLayer' && typeof G[k] === 'function');
    const saved = {};
    for (const n of names) { saved[n] = G[n]; G[n] = (...args) => { calls.push({ fn: n, args, layer: cur }); }; }
    try {
        layers.forEach((L, i) => { cur = i; try { G.paintLayer(L, W2, HS, 0); } catch (e) { console.warn('layer', i, e); } });
    } finally { for (const n of names) G[n] = saved[n]; }
    return { layers, calls, reg, l4 };
}

// ---------------------------------------------------------------------------
// From strokes to land: each layer's ridgeline becomes a ridge across the island,
// far layers at the back and raised (the painting shrinks them with distance), near ones in front
// ---------------------------------------------------------------------------

const NX = 240;
export function model(cap, seed) {
    const { layers, calls } = cap;
    const n = layers.length;
    const zOf = i => n > 1 ? -0.8 + 1.42 * i / (n - 1) : 0;
    const Y0 = HS * 0.7;
    const land = [];
    layers.forEach((L, i) => {
        if (L.bare) return;
        const prof = new Float32Array(NX);
        const ok = [];
        for (let k = 0; k < NX; k++) {
            const y = L.y(W2 * k / (NX - 1));
            prof[k] = y >= 1e4 || !isFinite(y) ? NaN : (Y0 - y) / HS;
            if (!isNaN(prof[k])) ok.push(prof[k]);
        }
        if (ok.length < 4) return;
        const sorted = ok.slice().sort((a, b) => a - b);
        const base = sorted[Math.floor(sorted.length * 0.2)];
        const f = n > 1 ? i / (n - 1) : 1;
        const lift = 1 + 1.15 * Math.pow(1 - f, 1.2);
        let top = 0, flat = 0;
        for (let k = 0; k < NX; k++) if (!isNaN(prof[k])) { prof[k] = Math.max(0, prof[k] - base) * lift; top = Math.max(top, prof[k]); }
        for (let k = 0; k < NX; k++) if (prof[k] > top * 0.86) flat++;
        land.push({ i, z: zOf(i), prof, base, top, plateau: top > 0.03 && flat > NX * 0.1 });
    });
    const nearBase = land.length ? land[land.length - 1].base : 0;
    for (const l of land) l.ground = clamp((l.base - nearBase) * 0.4, 0, 0.07);

    // water: the sea, a lake or a river the painting lays in, at its layer's place
    const waters = [];
    for (const c of calls) if (c.fn === 'paintSea') {
        const [, , , from, , , opt = {}] = c.args;
        const to = opt.to != null ? opt.to : W2;
        const sea = opt.foam || (opt.to == null && from > 0) || layers[c.layer].sea;
        waters.push({ z: zOf(c.layer), from: from / W2 * 2 - 1, to: to / W2 * 2 - 1, sea: !!sea, river: (opt.strokes || 0) >= 40 });
    }

    const seaZ = waters.filter(w => w.sea).map(w => w.z);
    if (seaZ.length) for (const l of land) if (l.z > Math.min(...seaZ)) l.ground += 0.045;
    const N2 = noise2D(seed);
    const prof = (l, X) => {
        const u = (X + 1) / 2 * (NX - 1);
        if (u < 0 || u > NX - 1) return 0;
        const k = Math.floor(u), t = u - k;
        const a = l.prof[k], b = l.prof[Math.min(NX - 1, k + 1)];
        if (isNaN(a) && isNaN(b)) return NaN;
        if (isNaN(a)) return t > 0.5 ? b : NaN;
        if (isNaN(b)) return t < 0.5 ? a : NaN;
        return a + (b - a) * t;
    };
    const groundAt = Z => {
        if (!land.length) return 0;
        if (Z <= land[0].z) return land[0].ground;
        for (let k = 1; k < land.length; k++) if (Z <= land[k].z) return mix(land[k - 1].ground, land[k].ground, smooth(land[k - 1].z, land[k].z, Z));
        return land[land.length - 1].ground;
    };
    const lowest = land.length ? Math.min(...land.map(l => l.ground)) : 0;
    const level = lowest - 0.022;
    const m = { land, waters, level, river: null, riverZ: null };

    // how much a water body pulls the ground down at X, Z
    const sink = (X, Z) => {
        let s = 0;
        for (const w of waters) {
            const xm = smooth(w.from - 0.06, w.from + 0.06, X) * (1 - smooth(w.to - 0.06, w.to + 0.06, X));
            const zm = w.sea ? 1 - smooth(w.z + 0.1, w.z + 0.2, Z) : Math.exp(-Math.pow((Z - w.z - 0.05 * Math.sin(X * 4.2)) / (w.river ? 0.07 : 0.15), 4));
            s = Math.max(s, xm * zm);
        }
        if (m.river) {
            const zc = m.riverZ + 0.1 * Math.sin(X * 3.1 + 0.7) + 0.035 * Math.sin(X * 7.3);
            const head = smooth(m.river.start - 0.05, m.river.start + 0.1, X * m.river.dir);
            s = Math.max(s, Math.exp(-Math.pow((Z - zc) / 0.032, 2)) * head);
        }
        return s;
    };
    m.height = (X, Z) => {
        let base = groundAt(Z) + (fbm(N2, X * 1.6, Z * 1.6, 4) * 0.5 + 0.5) * 0.03 + Math.pow(Math.abs(fbm(N2, X * 3.4 + 9, Z * 3.4, 3)), 1.5) * 0.035 + fbm(N2, X * 9, Z * 9, 2) * 0.004;
        const s = sink(X, Z);
        if (s > 0) base = mix(base, level - 0.035, s);
        let h = base;
        for (const l of land) {
            const R = prof(l, X);
            if (!(R > 0)) continue;
            const w = 0.05 + 0.5 * R;
            const t = (Z - l.z) / w;
            const g = l.plateau ? Math.exp(-t * t * t * t) : Math.exp(-t * t);
            const roughen = 1 + fbm(N2, X * 6 + l.i, Z * 6, 3) * 0.12;
            h = Math.max(h, base + R * g * roughen);
        }
        return h;
    };
    m.sink = sink;
    return m;
}

// The river, when the land has none of its own but a gauge nearby has water going by
export function addRiver(m, river) {
    if (m.waters.length || !river) return false;
    const L = m.land;
    m.riverZ = L.length > 1 ? (L[L.length - 1].z + L[L.length - 2].z) / 2 : 0.25;
    m.river = { ...river, start: -0.7, dir: 1 };
    return true;
}

