// Almanac island: the almanac's own far, middle and near land for a place, lifted out of its
// ink painting and stacked into a floating chunk of earth, with today's weather living on it.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { extractCore } from './core.js';
import { gather } from './live.js';
import { clamp, smooth, mix, TAU, rng, noise2D, fbm, capture as captureWith, model, addRiver, W2 } from './land.js';

const $ = id => document.getElementById(id);
const root = document.documentElement.dataset;
const SMALL = Math.min(innerWidth, innerHeight) < 700 || (navigator.hardwareConcurrency || 8) <= 4;
function getNow() {
    const t = new URLSearchParams(location.search).get('t');
    const d = t ? new Date(t) : new Date();
    return isNaN(d) ? new Date() : d;
}
const loadScript = src => new Promise((ok, no) => {
    const el = document.createElement('script');
    el.src = src; el.onload = ok; el.onerror = no;
    document.head.appendChild(el);
});

// ---------------------------------------------------------------------------
// Three.js: the stage
// ---------------------------------------------------------------------------

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, SMALL ? 1.75 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60);
camera.position.set(0.7, 1.25, 3.6);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, -0.12, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 1.5;
controls.maxDistance = 5.5;
controls.maxPolarAngle = Math.PI * 0.74;
controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.autoRotateSpeed = 0.35;
let idleT = null;
controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idleT); });
controls.addEventListener('end', () => {
    clearTimeout(idleT);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) idleT = setTimeout(() => { controls.autoRotate = true; }, 9000);
});

const hemi = new THREE.HemisphereLight(0xf3ecdc, 0x5a4636, 0.6);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xffffff, 2);
key.castShadow = true;
key.shadow.mapSize.set(SMALL ? 1024 : 2048, SMALL ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 12 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
scene.add(key, key.target);
scene.fog = new THREE.Fog(0xeee7d8, 5, 13);

const uniforms = { uTime: { value: 0 }, uWind: { value: 0.2 }, uDir: { value: new THREE.Vector2(1, 0) } };
function sway(mat) {
    mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = 'uniform float uTime; uniform float uWind; uniform vec2 uDir;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            float hh = max(position.y, 0.0);
            vec2 ip = vec2(0.0);
            #ifdef USE_INSTANCING
            ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
            #endif
            float ph = uTime * (1.1 + uWind * 2.6) + ip.x * 9.0 + ip.y * 7.0;
            float sw = (sin(ph) * 0.55 + sin(ph * 2.37 + 1.3) * 0.25 + 0.55) * uWind * 0.16 * hh * hh;
            transformed.xz += uDir * sw;`);
    };
    return mat;
}

// ---------------------------------------------------------------------------
// The island itself
// ---------------------------------------------------------------------------

const PAL = {
    low: new THREE.Color('#bdb487'), mid: new THREE.Color('#a39e78'), high: new THREE.Color('#9a8f7b'),
    rock: new THREE.Color('#847a6c'), sand: new THREE.Color('#d6cba9'), snow: new THREE.Color('#fffcf5'),
    soil: new THREE.Color('#4d3c2e'), field: new THREE.Color('#7d7a55'),
    strata: ['#a3845f', '#c4a97c', '#7d6450', '#d4c094', '#6a5644', '#b48f66', '#ddcca4', '#5c4a3b'].map(c => new THREE.Color(c))
};

let island = null; // { group, m, snowAt, recolor, ... }

function build(place, now, river) {
    const cap = captureWith(ALM, window, place, now);
    let seed = 7;
    for (const ch of (cap.reg.id || '') + (cap.l4 ? cap.l4.code : '')) seed = (seed * 31 + ch.charCodeAt(0)) % 99991;
    const m = model(cap, seed);
    addRiver(m, river);
    const r = rng(seed + 3);
    const group = new THREE.Group();

    // the island's outline: a rough circle, the same every visit
    const waves = [...Array(6)].map((_, k) => [k + 2, (r() - 0.5) * 0.13 / (k + 1) ** 0.6, r() * TAU]);
    const rim = th => 1 + waves.reduce((s, [k, a, p]) => s + a * Math.sin(k * th + p), 0);

    const NR = SMALL ? 56 : 84, NS = SMALL ? 150 : 230;
    const pos = [], idx = [];
    const ringIdx = (j, i) => 1 + (j - 1) * NS + (i % NS);
    const H = [];
    const put = (X, Z, edge) => {
        let h = m.height(X, Z);
        h -= smooth(0.82, 1, edge) * Math.max(0, h - m.level) * 0.18;
        pos.push(X, h, Z); H.push(h);
    };
    put(0, 0, 0);
    for (let j = 1; j <= NR; j++) {
        const e = Math.pow(j / NR, 0.85);
        for (let i = 0; i < NS; i++) { const th = i / NS * TAU, R = rim(th) * e; put(R * Math.cos(th), R * Math.sin(th), e); }
    }
    for (let i = 0; i < NS; i++) idx.push(0, ringIdx(1, i + 1), ringIdx(1, i));
    for (let j = 1; j < NR; j++) for (let i = 0; i < NS; i++) {
        const a = ringIdx(j, i), b = ringIdx(j, i + 1), c = ringIdx(j + 1, i), d = ringIdx(j + 1, i + 1);
        idx.push(a, b, d, a, d, c);
    }
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    topGeo.setIndex(idx);
    topGeo.computeVertexNormals();
    const hMax = Math.max(...H), hMin = m.level;
    const N2 = noise2D(seed + 11);

    // fields, rows and vines the painting puts on a layer, as darker stripes on its band
    const fieldBands = cap.calls.filter(c => /^paint(Rows|Strips|Vines|Furrows|Paddies|Orchard|Prairie)$/.test(c.fn)).map(c => {
        const L = m.land.find(l => l.i === c.layer);
        return L ? { z: L.z, kind: c.fn } : null;
    }).filter(Boolean);

    const bandZ = cap.calls.filter(c => /^paint(Bands|Strata|ClayBands)$/.test(c.fn)).map(c => (m.land.find(l => l.i === c.layer) || {}).z).filter(z => z != null);
    const colors = new Float32Array(pos.length);
    const nrm = topGeo.attributes.normal;
    const col = new THREE.Color();
    function recolor(snowH) {
        for (let v = 0; v < H.length; v++) {
            const X = pos[v * 3], h = H[v], Z = pos[v * 3 + 2];
            const t = clamp((h - hMin) / Math.max(0.05, hMax - hMin), 0, 1);
            const slope = 1 - nrm.getY(v);
            col.copy(PAL.low).lerp(PAL.mid, smooth(0.08, 0.35, t)).lerp(PAL.high, smooth(0.35, 0.75, t));
            col.lerp(PAL.rock, smooth(0.18, 0.5, slope));
            for (const f of fieldBands) {
                const band = Math.exp(-Math.pow((Z - f.z) / 0.16, 2));
                const stripe = 0.5 + 0.5 * Math.sin((X * 0.7 + Z * 0.3) * (f.kind === 'paintVines' ? 90 : 60));
                col.lerp(PAL.field, band * stripe * 0.45 * (1 - slope));
            }
            for (const bz of bandZ) {
                const near = Math.exp(-Math.pow((Z - bz) / 0.3, 2)) * smooth(0.04, 0.2, slope + (h - hMin) * 0.5);
                const band = PAL.strata[((Math.floor(h * 60 + fbm(N2, X * 4, Z * 4, 2) * 1.5) % 8) + 8) % 8];
                col.lerp(band, near * 0.75);
            }
            if (m.waters.length || m.river) col.lerp(PAL.sand, (1 - smooth(m.level + 0.002, m.level + 0.016, h)) * 0.85);
            if (snowH != null) {
                const line = snowH + fbm(N2, X * 7, Z * 7, 3) * 0.02;
                col.lerp(PAL.snow, smooth(line - 0.006, line + 0.012, h) * (1 - smooth(0.35, 0.7, slope) * 0.6));
            }
            const wash = 1 + fbm(N2, X * 3.3, Z * 3.3, 4) * 0.12;
            colors[v * 3] = col.r * wash; colors[v * 3 + 1] = col.g * wash; colors[v * 3 + 2] = col.b * wash;
        }
        topGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        topGeo.attributes.color.needsUpdate = true;
    }
    recolor(null);
    const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    top.castShadow = top.receiveShadow = true;
    group.add(top);

    // underneath: the rock the land stands on, in bands, tapering to a point
    const ND = SMALL ? 26 : 38;
    const upos = [], ucol = [], uidx = [];
    const rimTop = i => H[1 + (NR - 1) * NS + i];
    const depthAt = th => 0.9 + 0.22 * Math.sin(th * 3 + seed) + 0.1 * Math.sin(th * 7 + seed * 2);
    const N3 = noise2D(seed + 23);
    for (let d = 0; d <= ND; d++) {
        const t = d / ND;
        for (let i = 0; i < NS; i++) {
            const th = i / NS * TAU, R0 = rim(th);
            const D = depthAt(th);
            const y = d === 0 ? rimTop(i) : rimTop(i) * (1 - smooth(0, 0.15, t)) + m.level * smooth(0, 0.15, t) - 0.012 - D * Math.pow(t, 1.15);
            let s = d === 0 ? 1 : (1.015 - 0.015 * t) * (0.1 + 0.9 * Math.pow(1 - t, 0.62 + 0.25 * Math.sin(th * 2 + seed)));
            s *= 1 + fbm(N3, Math.cos(th) * 2.2 + 5, Math.sin(th) * 2.2 + t * 5, 3) * 0.18 * Math.min(1, t * 5);
            const X = R0 * s * Math.cos(th), Z = R0 * s * Math.sin(th);
            upos.push(X, y, Z);
            // strata: banded by height, the bands warped a little
            const yy = y * 11 + fbm(N3, Math.cos(th) * 1.8 + y * 2, Math.sin(th) * 1.8, 3) * 1.4;
            const band = PAL.strata[((Math.floor(yy) % 8) + 8) % 8];
            col.copy(band).multiplyScalar(1.08 - 0.42 * t);
            if (d <= 1) col.copy(PAL.soil);
            ucol.push(col.r, col.g, col.b);
        }
    }
    const tipI = upos.length / 3;
    let lowY = 0;
    for (let k = 1; k < upos.length; k += 3) lowY = Math.min(lowY, upos[k]);
    upos.push(0, lowY - 0.12, 0); ucol.push(0.2, 0.16, 0.13);
    for (let d = 0; d < ND; d++) for (let i = 0; i < NS; i++) {
        const a = d * NS + i, b = d * NS + (i + 1) % NS, c = (d + 1) * NS + i, e = (d + 1) * NS + (i + 1) % NS;
        uidx.push(a, c, e, a, e, b);
    }
    for (let i = 0; i < NS; i++) uidx.push(ND * NS + i, tipI, ND * NS + (i + 1) % NS);
    const ugeo = new THREE.BufferGeometry();
    ugeo.setAttribute('position', new THREE.Float32BufferAttribute(upos, 3));
    ugeo.setAttribute('color', new THREE.Float32BufferAttribute(ucol, 3));
    ugeo.setIndex(uidx);
    ugeo.computeVertexNormals();
    const under = new THREE.Mesh(ugeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    under.castShadow = under.receiveShadow = true;
    group.add(under);

    // water, wherever the land dips under its level, and falling off the rim where it reaches the edge
    const wet = { mesh: null, falls: null, level: m.level };
    function addWater() {
        if (!m.waters.length && !m.river) return;
        // a fine grid over the island, kept only where the land dips under the water
        const NW = SMALL ? 120 : 200, wpos = [], widx = [], wetAt = [], depth = [];
        for (let j = 0; j <= NW; j++) for (let i = 0; i <= NW; i++) {
            const X = i / NW * 2.2 - 1.1, Z = j / NW * 2.2 - 1.1, th = Math.atan2(Z, X);
            const R = Math.hypot(X, Z), lim = rim(th) * 0.998;
            const k = R > lim ? lim / R : 1;
            wpos.push(X * k, 0, Z * k);
            const hh = m.height(X * k, Z * k);
            depth.push(m.level - hh);
            wetAt.push(R < lim + 0.02 && hh < m.level + 0.004);
        }
        for (let j = 0; j < NW; j++) for (let i = 0; i < NW; i++) {
            const a = j * (NW + 1) + i, b = a + 1, c = a + NW + 1, d = c + 1;
            if (wetAt[a] || wetAt[b] || wetAt[c] || wetAt[d]) widx.push(a, c, d, a, d, b);
        }
        if (!widx.length) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
        g.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
        g.setIndex(widx); g.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({ color: 0x9fb6b2, roughness: 0.16, metalness: 0.05, transparent: true, opacity: 0.92 });
        // foam where the water is shallow, and a slow shimmer
        mat.onBeforeCompile = sh => {
            sh.uniforms.uTime = uniforms.uTime;
            sh.vertexShader = 'attribute float depth; varying float vDepth; varying vec2 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDepth = depth; vW = position.xz;');
            sh.fragmentShader = 'uniform float uTime; varying float vDepth; varying vec2 vW;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
                #include <color_fragment>
                float rip = sin(vW.x * 70.0 + uTime * 1.3 + sin(vW.y * 23.0)) * sin(vW.y * 57.0 - uTime * 0.9);
                diffuseColor.rgb *= 0.96 + 0.06 * rip;
                float shore = 1.0 - smoothstep(0.0, 0.012, vDepth);
                float lace = 0.5 + 0.5 * sin(vDepth * 900.0 - uTime * 1.6 + vW.x * 30.0);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.95, 0.91), shore * (0.55 + 0.45 * lace));
                diffuseColor.a = mix(diffuseColor.a, 1.0, shore * 0.5);`);
        };
        wet.mesh = new THREE.Mesh(g, mat);
        wet.mesh.position.y = m.level;
        wet.mesh.receiveShadow = true;
        group.add(wet.mesh);
        wet.falls = makeFalls(i => rimTop(i), rim, NS, m.level);
        if (wet.falls) group.add(wet.falls);
    }
    wet.set = lv => {
        wet.level = lv;
        if (wet.mesh) wet.mesh.position.y = lv;
        if (wet.falls) wet.falls.position.y = lv - m.level;
    };

    const scatter = plants(cap, m, r, hMax, rim, group);
    const rocks = floaters(r, seed, m.level);
    group.add(rocks);

    return {
        group, m, cap, hMin, hMax, recolor, rocks, wet, addWater, scatter,
        snowH: (line, s) => {
            if (line == null || !s || !isFinite(s.min) || s.max - s.min < 30) return line != null && s && line <= s.min ? hMin - 1 : null;
            return hMin + (line - s.min) / (s.max - s.min) * (hMax - hMin);
        }
    };
}

// Waterfalls: a curtain of falling water wherever the water stands above the rim
let fallTex = null, fadeTex = null;
function makeFalls(rimTop, rim, NS, level) {
    const runs = [];
    let cur = null;
    for (let i = 0; i <= NS; i++) {
        const wetHere = i < NS && rimTop(i) < level - 0.002;
        if (wetHere && !cur) cur = [i];
        if (!wetHere && cur) { cur.push(i); runs.push(cur); cur = null; }
    }
    if (!runs.length) return null;
    if (!fallTex) {
        const c = document.createElement('canvas'); c.width = 64; c.height = 256;
        const g = c.getContext('2d'), r = rng(5);
        g.fillStyle = '#dfe5df'; g.fillRect(0, 0, 64, 256);
        for (let k = 0; k < 90; k++) {
            g.fillStyle = `rgba(${r() < 0.5 ? '255,255,252' : '150,165,160'},${0.15 + r() * 0.4})`;
            g.fillRect(r() * 64, r() * 256, 1 + r() * 2, 20 + r() * 80);
        }
        fallTex = new THREE.CanvasTexture(c);
        fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
        const f = document.createElement('canvas'); f.width = 4; f.height = 64;
        const fg = f.getContext('2d'), gr = fg.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#aaa'); gr.addColorStop(1, '#000');
        fg.fillStyle = gr; fg.fillRect(0, 0, 4, 64);
        fadeTex = new THREE.CanvasTexture(f);
    }
    const p = [], uv = [], ix = [];
    const ROWS = [[0, 1.0], [0.08, 1.025], [0.25, 1.05], [0.5, 1.065], [0.75, 1.07]];
    for (const [a, b] of runs) {
        const first = p.length / 3;
        const span = b - a;
        for (let i = a; i <= b; i++) {
            const th = i / NS * TAU, R = rim(th);
            for (const [dy, s] of ROWS) { p.push(R * s * Math.cos(th), level - dy, R * s * Math.sin(th)); uv.push((i - a) / 6, dy / 0.75); }
        }
        for (let k = 0; k < span; k++) for (let q = 0; q < ROWS.length - 1; q++) {
            const A = first + k * ROWS.length + q, B = A + ROWS.length;
            ix.push(A, B, B + 1, A, B + 1, A + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    const map = fallTex.clone(); map.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ map, alphaMap: fadeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.userData.map = map;
    return mesh;
}

// ---------------------------------------------------------------------------
// Trees and shrubs, from the strokes the painting would make
// ---------------------------------------------------------------------------

const KIND_OF = {
    paintFirs: 'fir', paintSpruce: 'fir', paintLodgepole: 'fir', paintKrummholz: 'krummholz', paintLarch: 'fir',
    paintLongleaf: 'pine', paintRedwoods: 'redwood', paintJuniper: 'juniper', paintPinyon: 'juniper',
    paintBare: 'bare', paintMesquite: 'round', paintLiveOaks: 'liveoak', paintCypress: 'cypress', paintBirches: 'aspen',
    paintMossTree: 'round', paintWindCypress: 'liveoak', paintPalms: 'palm', paintMangroves: 'round',
    paintSaguaros: 'column', paintJoshua: 'column', paintYucca: 'column', paintOcotillo: 'column',
    paintSage: 'shrub', paintCreosote: 'shrub', paintMarsh: 'reed', paintOrchard: 'orchard', paintKudzu: 'shrub',
    paintPalmetto: 'shrub', paintFerns: 'shrub', paintSnags: 'bare'
};
const DENSITY = { fir: 260, krummholz: 120, pine: 90, redwood: 90, juniper: 110, bare: 110, round: 120, liveoak: 40, cypress: 60,
    aspen: 110, palm: 20, column: 30, shrub: 340, reed: 260, orchard: 120, dots: 150 };
const TINT = { fir: '#33402f', krummholz: '#3b4634', pine: '#3d4a36', redwood: '#3a3a2a', juniper: '#4b5440', bare: '#5b4d40',
    round: '#56603c', liveoak: '#4a5236', cypress: '#3c4632', aspen: '#8b8a52', palm: '#5d6a3e', column: '#66724a',
    shrub: '#8b9075', reed: '#7b7a52', orchard: '#5f6a3e', dots: '#5a6040', house: '#d8cdb5', city: '#9a9184' };

function treeGeometry(kind) {
    const parts = [];
    const add = (geo, color, y = 0, sx = 1, sy = 1, sz = 1) => {
        geo = geo.index ? geo.toNonIndexed() : geo;
        geo.scale(sx, sy, sz); geo.translate(0, y, 0);
        const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
        geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
        geo.deleteAttribute('uv');
        parts.push(geo);
    };
    const trunk = (h, r = 0.05) => add(new THREE.CylinderGeometry(r * 0.7, r, h, 5), '#3a2d22', h / 2);
    const leaf = '#ffffff';
    switch (kind) {
        case 'fir': case 'krummholz':
            trunk(0.18);
            add(new THREE.ConeGeometry(0.3, 0.55, 7), leaf, 0.4);
            add(new THREE.ConeGeometry(0.24, 0.45, 7), leaf, 0.62);
            add(new THREE.ConeGeometry(0.16, 0.36, 7), leaf, 0.85);
            break;
        case 'redwood':
            trunk(0.5, 0.07);
            add(new THREE.ConeGeometry(0.22, 1.1, 7), leaf, 0.95);
            break;
        case 'juniper':
            trunk(0.12);
            add(new THREE.IcosahedronGeometry(0.28, 0), leaf, 0.42, 1, 1.4, 1);
            break;
        case 'pine':
            trunk(0.7, 0.045);
            add(new THREE.IcosahedronGeometry(0.22, 0), leaf, 0.8, 1.3, 0.7, 1.1);
            add(new THREE.IcosahedronGeometry(0.16, 0), leaf, 0.7, 1, 0.7, 1);
            break;
        case 'bare':
            trunk(0.5, 0.04);
            add(new THREE.ConeGeometry(0.28, 0.55, 5, 1, true), '#6b5d4f', 0.7, 1, -1, 1);
            break;
        case 'cypress':
            trunk(0.12);
            add(new THREE.IcosahedronGeometry(0.2, 1), leaf, 0.6, 1, 2.6, 1);
            break;
        case 'aspen':
            trunk(0.35, 0.035);
            add(new THREE.IcosahedronGeometry(0.2, 1), leaf, 0.62, 1, 1.7, 1);
            break;
        case 'palm':
            trunk(0.9, 0.035);
            add(new THREE.ConeGeometry(0.42, 0.16, 7, 1, true), leaf, 0.92, 1, -1, 1);
            break;
        case 'column':
            add(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 7), leaf, 0.35);
            add(new THREE.CylinderGeometry(0.045, 0.05, 0.28, 6), leaf, 0.42, 1, 1, 1).constructor;
            parts[parts.length - 1].translate(0.13, 0.05, 0);
            break;
        case 'shrub': case 'reed':
            add(new THREE.IcosahedronGeometry(0.5, 0), leaf, 0.18, 1, 0.55, 1);
            break;
        case 'liveoak':
            trunk(0.22, 0.07);
            add(new THREE.IcosahedronGeometry(0.36, 1), leaf, 0.42, 1.5, 0.62, 1.3);
            break;
        case 'house':
            add(new THREE.BoxGeometry(0.5, 0.36, 0.38), leaf, 0.18);
            add(new THREE.ConeGeometry(0.42, 0.26, 4), '#5c4a3c', 0.49, 1, 1, 0.8);
            parts[parts.length - 1].rotateY(Math.PI / 4);
            break;
        case 'city':
            add(new THREE.BoxGeometry(0.3, 1, 0.3), leaf, 0.5);
            break;
        default: // round, orchard, dots
            trunk(0.2);
            add(new THREE.IcosahedronGeometry(0.3, 1), leaf, 0.44, 1.15, 0.85, 1.1);
    }
    return mergeGeometries(parts);
}

function plants(cap, m, r, hMax, rim, group) {
    const want = {}; // kind -> list of [X, Z, scale]
    const cap3 = SMALL ? 0.55 : 1;
    const zFor = layer => { const L = m.land.find(l => l.i === layer); if (L) return L.z; const n = cap.layers.length; return n > 1 ? -0.8 + 1.42 * layer / (n - 1) : 0; };
    const inside = (X, Z) => { const th = Math.atan2(Z, X); return Math.hypot(X, Z) < rim(th) * 0.94; };
    const treeline = m.level + 0.62 * (hMax - m.level);
    const push = (kind, X, Z, s) => {
        if (!inside(X, Z)) return;
        const h = m.height(X, Z);
        const wetOk = kind === 'reed' || kind === 'round';
        if (h < m.level + (wetOk ? 0.0 : 0.005)) return;
        if (h > treeline && kind !== 'krummholz' && kind !== 'shrub') return;
        (want[kind] = want[kind] || []).push([X, h, Z, s]);
    };
    const band = (kind, layer, from, to, dens, spread = 0.34) => {
        const z0 = zFor(layer);
        const a = clamp(from / W2 * 2 - 1, -1, 1), b = clamp(to / W2 * 2 - 1, -1, 1);
        const count = Math.round(dens * Math.max(0, b - a) / 2 * cap3);
        for (let k = 0; k < count; k++) {
            const X = mix(a, b, r());
            const Z = z0 + (r() - 0.5) * spread + (r() - 0.5) * spread * 0.5;
            push(kind, X, Z, 0.75 + r() * 0.55);
        }
    };
    const near = (kind, layer, xs, per) => {
        const z0 = zFor(layer);
        for (const x of xs) for (let k = 0; k < per; k++) push(kind, x / W2 * 2 - 1 + (r() - 0.5) * 0.12, z0 + (r() - 0.5) * 0.25, 0.8 + r() * 0.5);
    };
    for (const c of cap.calls) {
        const a = c.args;
        if (c.fn === 'paintRange') { if (a[6]) band('dots', c.layer, 0, W2, DENSITY.dots); continue; }
        if (c.fn === 'paintGrove') {
            const kind = a[7] === 'pine' ? 'pine' : a[7] === 'aspen' ? 'aspen' : 'round';
            band(kind, c.layer, a[5], a[6], DENSITY[kind]); continue;
        }
        if (c.fn === 'paintFog') { fogBand(group, zFor(c.layer), m, r); continue; }
        if (c.fn === 'paintSteam' || c.fn === 'paintGeyser') { steam(group, a[0] / W2 * 2 - 1, zFor(c.layer) + (r() - 0.5) * 0.2, m, r); continue; }
        if (c.fn === 'paintSkyline') { city(want, m, (a[1] / W2) * 2 - 1, (a[2] / W2) * 2 - 1, zFor(c.layer), r); continue; }
        if (/^paint(Farm|BankBarn|TobaccoBarn|Hogan|Elevator|Lighthouse)$/.test(c.fn)) { push('house', a[0] / W2 * 2 - 1, zFor(c.layer) + (r() - 0.5) * 0.1, 1); continue; }
        const kind = KIND_OF[c.fn];
        if (!kind) continue;
        if (c.fn === 'paintFirs') band(kind, c.layer, a[6] ?? 0, a[7] ?? W2, DENSITY[kind]);
        else if (c.fn === 'paintSage') band(kind, c.layer, 0, W2, DENSITY.shrub, 0.4);
        else if (c.fn === 'paintMarsh') band(kind, c.layer, 0, W2, DENSITY.reed, 0.3);
        else if (c.fn === 'paintCreosote') band(kind, c.layer, a[4], a[5], DENSITY.shrub);
        else if (c.fn === 'paintOrchard') orchard(want, m, a[4], a[5], zFor(c.layer), r, push);
        else if (c.fn === 'paintSaguaros') band(kind, c.layer, a[5], a[6], (a[7] || 4) * 8);
        else if (Array.isArray(a[5])) near(kind, c.layer, a[5], 3);
        else if (Array.isArray(a[6])) near(kind, c.layer, a[6], 3);
        else if (typeof a[5] === 'number' && typeof a[6] === 'number') band(kind, c.layer, a[5], a[6], DENSITY[kind]);
    }
    const out = [];
    for (const [kind, list] of Object.entries(want)) {
        const geo = treeGeometry(kind);
        const swaying = !['house', 'city', 'column'].includes(kind);
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
        if (swaying) sway(mat);
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        const base = kind === 'city' ? 1 : kind === 'house' ? 0.06 : kind === 'shrub' || kind === 'reed' ? 0.03 : kind === 'redwood' ? 0.075 : 0.055;
        const tint = new THREE.Color(TINT[kind] || '#56603c'), c = new THREE.Color(), q = new THREE.Quaternion(), M = new THREE.Matrix4();
        list.forEach(([X, h, Z, s], i) => {
            const S = kind === 'city' ? 1 : base * s;
            const yaw = swaying ? 0 : r() * TAU;
            q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
            const sc = kind === 'city' ? new THREE.Vector3(s, s * (2 + r() * 4), s) : new THREE.Vector3(S, S * (0.85 + r() * 0.35), S);
            M.compose(new THREE.Vector3(X, h - 0.004, Z), q, sc);
            mesh.setMatrixAt(i, M);
            c.copy(tint).offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.08, (r() - 0.5) * 0.08);
            mesh.setColorAt(i, c);
        });
        mesh.castShadow = true; mesh.receiveShadow = kind !== 'shrub';
        group.add(mesh); out.push(mesh);
    }
    return out;
}
function orchard(want, m, from, to, z0, r, push) {
    const a = from / W2 * 2 - 1, b = to / W2 * 2 - 1;
    for (let row = 0; row < 4; row++) for (let X = a; X < b; X += 0.045) push('orchard', X + (r() - 0.5) * 0.006, z0 - 0.06 + row * 0.05, 0.7);
}
function city(want, m, a, b, z0, r) {
    const list = want.city = want.city || [];
    for (let k = 0; k < 26; k++) {
        const X = mix(a, b, r()), Z = z0 + (r() - 0.5) * 0.16;
        list.push([X, m.height(X, Z), Z, 0.018 + r() * 0.012]);
    }
}

// soft paper-white puffs, shared by fog banks and clouds
let puffTex = null;
function puff() {
    if (puffTex) return puffTex;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), r = rng(9);
    for (let k = 0; k < 16; k++) {
        const x = 64 + (r() - 0.5) * 50, y = 64 + (r() - 0.5) * 30, R = 22 + r() * 22;
        const gr = g.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, 'rgba(250,247,240,0.55)'); gr.addColorStop(0.6, 'rgba(240,235,225,0.25)'); gr.addColorStop(1, 'rgba(238,231,216,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    }
    // the shaded underside, as an ink wash
    const sh = g.createLinearGradient(0, 64, 0, 110);
    sh.addColorStop(0, 'rgba(36,32,27,0)'); sh.addColorStop(1, 'rgba(36,32,27,0.12)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, 128, 128);
    puffTex = new THREE.CanvasTexture(c);
    puffTex.colorSpace = THREE.SRGBColorSpace;
    return puffTex;
}
function fogBand(group, z0, m, r) {
    for (let k = 0; k < 14; k++) {
        const X = (r() - 0.5) * 1.8, Z = z0 + (r() - 0.5) * 0.2;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff(), transparent: true, depthWrite: false, opacity: 0.5 }));
        s.position.set(X, m.height(X, Z) + 0.03 + r() * 0.03, Z);
        s.scale.set(0.5 + r() * 0.4, 0.16 + r() * 0.08, 1);
        group.add(s);
    }
}

// steam rising off hot ground, a column of puffs that drift up and fade
function steam(group, X, Z, m, r) {
    const g = new THREE.Group();
    g.position.set(X, m.height(X, Z), Z);
    for (let k = 0; k < 7; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff(), transparent: true, depthWrite: false, opacity: 0.6 }));
        s.userData.k = k / 7 + r() * 0.1;
        g.add(s);
    }
    g.userData.steam = true;
    group.add(g);
}

// a few small islands of rock drifting nearby
function floaters(r, seed, level) {
    const g = new THREE.Group();
    const N3 = noise2D(seed + 41);
    const n = SMALL ? 4 : 6;
    for (let k = 0; k < n; k++) {
        const geo = new THREE.IcosahedronGeometry(1, 2);
        const p = geo.attributes.position, cols = [];
        for (let i = 0; i < p.count; i++) {
            let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            const f = 1 + fbm(N3, x * 2 + k * 5, z * 2 + y, 3) * 0.35;
            y = y > 0 ? y * 0.25 : y * (1.4 + 0.4 * r());
            p.setXYZ(i, x * f, y * f, z * f);
            const c = y > 0.05 ? PAL.low : PAL.strata[(((Math.floor(-y * 6) + k) % 8) + 8) % 8];
            cols.push(c.r, c.g, c.b);
        }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
        const s = 0.04 + r() * 0.07;
        mesh.scale.setScalar(s);
        mesh.castShadow = true;
        mesh.userData = { R: 1.35 + r() * 0.75, a: r() * TAU, y: level - 0.15 - r() * 0.45 + (r() < 0.3 ? 0.35 : 0), sp: (0.02 + r() * 0.04) * (r() < 0.5 ? 1 : -1), bob: r() * TAU };
        g.add(mesh);
    }
    return g;
}

// ---------------------------------------------------------------------------
// Sky: the sun, moon and stars where they are now, and the light they give
// ---------------------------------------------------------------------------

function sky(place, now) {
    const d = ALM.toDays(now), lw = Math.PI / 180 * -place.lon, phi = Math.PI / 180 * place.lat;
    const altAz = c => {
        const H = ALM.siderealTime(d, lw) - c.ra;
        const alt = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
        const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi)); // from south, westward
        return { alt, az };
    };
    // the painting faces south: west is to the right (+x), south is away (-z)
    const dir = ({ alt, az }) => new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
    const sun = altAz(ALM.sunCoords(d)), moon = altAz(ALM.moonCoords(d));
    const ill = ALM.moonIllumination(now);
    const sunDeg = sun.alt * 180 / Math.PI;
    const night = 1 - smooth(-12, 5, sunDeg);
    const dusk = Math.max(0, 1 - Math.abs(sunDeg) / 9);
    return { sun, moon, sunDir: dir(sun), moonDir: dir(moon), ill, night, dusk, sunDeg };
}

const sealTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), r = rng(3);
    g.fillStyle = '#a8352a';
    g.beginPath();
    for (let k = 0; k <= 64; k++) { const a = k / 64 * TAU, R = 54 + (r() - 0.5) * 4; g.lineTo(64 + R * Math.cos(a), 64 + R * Math.sin(a)); }
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 160; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.35})`; g.fillRect(r() * 128, r() * 128, 1 + r() * 3, 1 + r() * 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sealTex, fog: false, transparent: true }));
sunSprite.scale.setScalar(0.55);
scene.add(sunSprite);

function moonTexture(phase) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), R = 50, f = (1 - Math.cos(phase * TAU)) / 2, waxing = phase < 0.5;
    g.translate(64, 64);
    g.fillStyle = 'rgba(70,66,60,0.55)'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    g.fillStyle = '#f4eedf';
    g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, !waxing); g.fill();
    g.fillStyle = f > 0.5 ? '#f4eedf' : 'rgba(70,66,60,1)';
    g.beginPath(); g.ellipse(0, 0, R * Math.abs(1 - 2 * f), R, 0, 0, TAU); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, transparent: true }));
moonSprite.scale.setScalar(0.42);
moonSprite.visible = sunSprite.visible = false;
scene.add(moonSprite);

const stars = (() => {
    const r = rng(77), p = [];
    for (let k = 0; k < 700; k++) {
        const a = r() * TAU, y = r() * 0.95 + 0.05, R = Math.sqrt(1 - y * y);
        p.push(R * Math.cos(a) * 14, y * 14 - 1, R * Math.sin(a) * 14);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf2ecdf, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
})();
scene.add(stars);

const PAPER_C = [238, 231, 216], INK_C = [36, 32, 27];
const inkOn = a => PAPER_C.map((p, i) => Math.round(p + (INK_C[i] - p) * a));
let skyNow = null, overcast = 0;
const puffColor = new THREE.Color(1, 1, 1);
function light(s) {
    skyNow = s;
    const top = inkOn(0.05 + s.night * 0.72), mid = inkOn(0.02 + s.night * 0.5), low = inkOn(s.night * 0.36);
    const warm = s.dusk > 0 ? `, rgba(196,120,70,${0.18 * s.dusk}) 62%` : '';
    $('sky').style.background = `linear-gradient(to bottom, rgb(${top}) 0%, rgb(${mid}) 45%${warm}, rgb(${low}) 75%, rgb(${inkOn(s.night * 0.3)}) 100%)`;
    document.body.classList.toggle('night', s.night > 0.55);
    scene.fog.color.setRGB(...low.map(v => v / 255), THREE.SRGBColorSpace);

    const sunUp = s.sunDeg > -4;
    const moonUp = s.moon.alt > 0;
    const d = sunUp ? s.sunDir : moonUp ? s.moonDir : new THREE.Vector3(0.3, 1, 0.2).normalize();
    key.position.copy(d).multiplyScalar(5);
    key.target.position.set(0, 0, 0);
    if (sunUp) {
        const lowSun = 1 - smooth(2, 25, s.sunDeg);
        key.color.setRGB(1, 0.95 - 0.2 * lowSun, 0.88 - 0.38 * lowSun);
        key.intensity = 2.6 * smooth(-4, 8, s.sunDeg) * (1 - 0.6 * overcast);
    } else {
        key.color.set(0xb4c0d6);
        key.intensity = moonUp ? 0.45 * (0.3 + s.ill.fraction) : 0.12;
    }
    hemi.intensity = mix(0.85 + 0.25 * overcast, 0.34, s.night);
    hemi.color.setRGB(...inkOn(s.night * 0.6).map(v => v / 255), THREE.SRGBColorSpace);

    sunSprite.visible = s.sunDeg > -3;
    sunSprite.position.copy(s.sunDir).multiplyScalar(7.5);
    moonSprite.visible = moonUp;
    moonSprite.position.copy(s.moonDir).multiplyScalar(7.5);
    if (moonSprite.material.map) moonSprite.material.map.dispose();
    moonSprite.material.map = moonTexture(s.ill.phase);
    moonSprite.material.needsUpdate = true;
    stars.material.opacity = smooth(0.55, 0.95, s.night) * 0.9 * (1 - overcast * 0.8);
    puffColor.setRGB(...inkOn(0.04 + s.night * 0.42).map(v => v / 255), THREE.SRGBColorSpace);
    if (island) island.group.traverse(o => { if (o.isSprite) o.material.color.copy(puffColor); });
}

// ---------------------------------------------------------------------------
// Weather: clouds that drift with today's wind, rain or snow if it's falling, birds seen this week
// ---------------------------------------------------------------------------

const weatherGroup = new THREE.Group();
scene.add(weatherGroup);
let clouds = [], precip = null, flocks = [];
const wind = new THREE.Vector2(0.004, 0);

function setWeather(w) {
    for (const c of clouds) weatherGroup.remove(c);
    clouds = [];
    if (precip) { weatherGroup.remove(precip.obj); precip = null; }
    const mph = w ? w.wind : 3;
    const from = w ? w.dir : 270;
    // wind blows from `from` (degrees from north); north is +z here, east is -x
    const to = (from + 180) * Math.PI / 180;
    const dx = -Math.sin(to), dz = Math.cos(to);
    uniforms.uDir.value.set(dx, dz);
    uniforms.uWind.value = clamp(0.08 + mph / 28, 0.08, 1.2);
    wind.set(dx, dz).multiplyScalar(0.006 + mph * 0.0016);
    const cover = w ? w.cloud : 25;
    const r = rng(Math.round(cover * 7 + mph));
    const n = Math.round(2 + cover / 100 * (SMALL ? 10 : 15));
    for (let k = 0; k < n; k++) {
        const g = new THREE.Group();
        const parts = 5 + Math.floor(r() * 7);
        for (let q = 0; q < parts; q++) {
            const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff(), transparent: true, depthWrite: false, opacity: 0.85 }));
            s.position.set((r() - 0.5) * 0.5, (r() - 0.5) * 0.08, (r() - 0.5) * 0.25);
            const sz = 0.25 + r() * 0.3;
            s.scale.set(sz * 1.5, sz, 1);
            g.add(s);
        }
        const low = r() < 0.3, a = r() * TAU, R = 1.5 + r() * 1.7;
        g.position.set(R * Math.cos(a), low ? -0.75 - r() * 0.5 : 0.6 + r() * 0.7, R * Math.sin(a));
        g.userData.base = g.position.y;
        weatherGroup.add(g); clouds.push(g);
    }
    if (w && w.precip > 0.05) {
        const snow = w.snowfall > 0 || [71, 73, 75, 77, 85, 86].includes(w.code);
        const N = Math.round(clamp(w.precip * 900, 300, SMALL ? 900 : 1600));
        const p = new Float32Array(N * 3);
        for (let i = 0; i < N; i++) { const a = r() * TAU, R = Math.sqrt(r()) * 1.3; p[i * 3] = R * Math.cos(a); p[i * 3 + 1] = r() * 2 - 0.7; p[i * 3 + 2] = R * Math.sin(a); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        const obj = new THREE.Points(g, new THREE.PointsMaterial({ color: snow ? 0xfbf8f1 : 0x8b8f8c, size: snow ? 0.014 : 0.006, transparent: true, opacity: snow ? 0.9 : 0.55, depthWrite: false }));
        weatherGroup.add(obj);
        precip = { obj, snow, speed: snow ? 0.18 : 1.6 };
    }
}

function birdMesh() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a251f, side: THREE.DoubleSide });
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, 0, 0, 0.35, 1, 0.05, 0.1], 3));
    const L = new THREE.Mesh(wingGeo, mat), R = new THREE.Mesh(wingGeo, mat);
    R.scale.x = -1;
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 4), mat);
    body.rotation.x = Math.PI / 2;
    g.add(L, R, body);
    g.userData = { L, R };
    return g;
}
function setBirds(list) {
    for (const f of flocks) weatherGroup.remove(f.group);
    flocks = [];
    if (!list || !list.length) return;
    const r = rng(list.length * 13 + list[0].count);
    list.slice(0, SMALL ? 7 : 10).forEach((b, i) => {
        const group = new THREE.Group();
        const n = clamp(Math.round(Math.sqrt(b.count)) + 1, 2, 6);
        const birds = [];
        for (let k = 0; k < n; k++) {
            const m = birdMesh();
            m.scale.setScalar(0.016 + r() * 0.006);
            m.userData.off = new THREE.Vector3((r() - 0.5) * 0.16, (r() - 0.5) * 0.06, (r() - 0.5) * 0.16);
            m.userData.flap = r() * TAU;
            group.add(m); birds.push(m);
        }
        const hit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
        hit.userData.bird = b;
        group.add(hit);
        weatherGroup.add(group);
        flocks.push({ group, birds, hit, b, R: 1.2 + r() * 0.8, y: 0.15 + r() * 0.7, sp: (0.1 + r() * 0.12) * (r() < 0.5 ? 1 : -1), a: r() * TAU, tilt: (r() - 0.5) * 0.5 });
    });
}

// ---------------------------------------------------------------------------
// Words: where this is, and today's readings
// ---------------------------------------------------------------------------

const fmt = n => Math.round(n).toLocaleString('en-US');
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const timeWords = d => d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function placeWords(p, cap) {
    const land = ALM.landFor(p);
    let region = cap.reg;
    if (cap.l4 && !region.match) region = { name: cap.l4.say };
    const valley = ALM.isValley(p);
    const town = valley ? null : (p.label || p.name || '').replace(/, United States$/, '') || p.lat.toFixed(2) + ', ' + p.lon.toFixed(2);
    const native = land ? land.here || land.short : null;
    const name = region.name || 'this land';
    $('title').textContent = (town || name).replace(/^the /, 'The ').split(',')[0];
    $('where').textContent = [town && town.includes(',') ? town.split(',').slice(1).join(',').trim() : null, town ? name : null, native].filter(Boolean).join(' · ');
}

function readings(live, how) {
    const lines = [];
    if (!live) { $('readings').innerHTML = ''; return; }
    const s = live.snow, w = live.weather;
    if (s && s.line != null) lines.push(s.line <= s.min ? 'Snow on the ground all around' : `Snow on the ground down to <b>${fmt(s.line * 3.281)} ft</b>`);
    else if (s) lines.push('No snow on the ground nearby');
    if (w) {
        const c = COMPASS[Math.round(((w.dir % 360) + 360) % 360 / 45) % 8];
        lines.push(`Wind <b>${fmt(w.wind)} mph</b> from the ${c}${w.gust > w.wind + 8 ? `, gusting ${fmt(w.gust)}` : ''} · ${fmt(w.temp)}°F · ${fmt(w.cloud)}% cloud${w.precip > 0 ? (w.snowfall > 0 ? ' · snowing' : ' · raining') : ''}`);
    }
    if (live.river) lines.push(`${esc(live.river.name)}: <b>${fmt(live.river.cfs)} cubic feet a second</b>`);
    if (live.tide) lines.push(`Tide <b>${live.tide.ft.toFixed(1)} ft</b> and ${live.tide.rising ? 'rising' : 'falling'} at ${esc(live.tide.station)} (low ${live.tide.lo.toFixed(1)}, high ${live.tide.hi.toFixed(1)} today)`);
    if (live.birds && live.birds.length) lines.push('Birds seen this week: ' + live.birds.slice(0, 5).map(b => esc(b.name)).join(', ') + (live.birds.length > 5 ? ', and more. Tap a flock to see who it is.' : '. Tap a flock to see who it is.'));
    lines.push(`<span class="src">${how}</span>`);
    $('readings').innerHTML = lines.map(l => `<div>${l}</div>`).join('');
}

// ---------------------------------------------------------------------------
// Putting it together
// ---------------------------------------------------------------------------

let ALM = null, snapshot = null, current = null;
const live = { data: null };

const SOURCES = 'Open-Meteo, iNaturalist, USGS and NOAA';
// today's readings, a part at a time as each source answers
async function getLive(p, coast, onPart) {
    const k = p.lat.toFixed(2) + ',' + p.lon.toFixed(2);
    const all = (data, how) => { for (const [part, v] of Object.entries(data)) if (part !== 'at') onPart(part, v); return how; };
    if (snapshot) return snapshot[k] ? all(snapshot[k], 'Readings captured ' + timeWords(new Date(snapshot[k].at)) + ' for this preview, from ' + SOURCES) : null;
    const cacheKey = 'island-live-' + k;
    try {
        const c = JSON.parse(localStorage.getItem(cacheKey));
        if (c && Date.now() - Date.parse(c.at) < 20 * 60000) return all(c, 'Live from ' + SOURCES + ' · read ' + timeWords(new Date(c.at)));
    } catch (e) {}
    const data = await gather(p, url => fetch(url).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status))), new Date(), onPart, { coast });
    try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch (e) {}
    return 'Live from ' + SOURCES + ' · read ' + timeWords(new Date(data.at));
}

function dispose(obj) {
    obj.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) [].concat(o.material).forEach(m => m.dispose());
    });
}

async function show(place) {
    const now = getNow();
    if (island) { scene.remove(island.group); dispose(island.group); }
    island = build(place, now);
    scene.add(island.group);
    island.addWater();
    placeWords(place, island.cap);
    const sk = sky(place, now);
    overcast = 0;
    light(sk);
    setWeather(null); setBirds(null); readings(null);
    current = place;
    $('loading').classList.add('gone');

    const got = {};
    const sea = () => island.m.waters.some(w => w.sea);
    const apply = () => {
        if (got.snow) island.recolor(island.snowH(got.snow.line, got.snow));
        if (got.tide && sea()) {
            const t = (got.tide.ft - got.tide.lo) / Math.max(0.5, got.tide.hi - got.tide.lo);
            island.wet.set(island.m.level + (t - 0.5) * 0.02);
        }
    };
    const onPart = (k, v) => {
        if (current !== place) return;
        got[k] = v;
        if (k === 'river' && v && !island.m.waters.length) {
            // a river with a gauge nearby: build the land again with the river cut through it
            scene.remove(island.group); dispose(island.group);
            island = build(place, now, v);
            scene.add(island.group);
            island.addWater();
        }
        if (k === 'weather') { overcast = v ? smooth(40, 100, v.cloud) : 0; light(sk); setWeather(v); }
        if (k === 'birds') setBirds(v);
        apply();
        readings(got, 'Reading today\u2019s weather, snow, river and birds…');
    };
    let how = null;
    try { how = await getLive(place, sea(), onPart); } catch (e) { how = null; }
    if (current !== place) return;
    readings(got, how || (snapshot ? 'Live readings show on the page on your own site; this preview has them for a few places only.' : "Couldn't reach today's readings just now."));
}

// ---------------------------------------------------------------------------
// The frame loop
// ---------------------------------------------------------------------------

const clock = new THREE.Clock();
const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
let tipFor = null, tipUntil = 0;
function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 48 : 34;
    camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

function frame() {
    const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
    uniforms.uTime.value = t;
    controls.update();
    if (island) {
        for (const rk of island.rocks.children) {
            const u = rk.userData; u.a += u.sp * dt;
            rk.position.set(u.R * Math.cos(u.a), u.y + Math.sin(t * 0.4 + u.bob) * 0.02, u.R * Math.sin(u.a));
            rk.rotation.y += u.sp * dt * 0.6;
        }
        if (island.wet.falls) island.wet.falls.userData.map.offset.y += dt * 0.9;
        for (const g of island.group.children) if (g.userData.steam) for (const sp of g.children) {
            const u = (sp.userData.k + t * 0.08) % 1;
            sp.position.set(wind.x * u * 25, u * 0.28, wind.y * u * 25);
            const sz = 0.05 + u * 0.16;
            sp.scale.set(sz, sz, 1);
            sp.material.opacity = 0.65 * Math.sin(u * Math.PI);
        }
    }
    for (const c of clouds) {
        c.position.x += wind.x * dt * 6; c.position.z += wind.y * dt * 6;
        if (Math.hypot(c.position.x, c.position.z) > 3.4) { c.position.x *= -0.95; c.position.z *= -0.95; }
        c.position.y = c.userData.base + Math.sin(t * 0.1 + c.id) * 0.02;
        // thin out any cloud the camera comes close to, so it never fills the view
        const near = smooth(0.6, 1.4, c.position.distanceTo(camera.position));
        const over = Math.hypot(c.position.x, c.position.z) < 1.1 ? 0.5 : 1;
        for (const sp of c.children) { sp.material.opacity = 0.85 * near * over; sp.material.color.copy(puffColor); }
    }
    if (precip) {
        const p = precip.obj.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
            let y = p.getY(i) - precip.speed * dt;
            let x = p.getX(i) + wind.x * dt * (precip.snow ? 10 : 3) + (precip.snow ? Math.sin(t + i) * 0.002 : 0);
            let z = p.getZ(i) + wind.y * dt * (precip.snow ? 10 : 3);
            if (y < -0.9 || Math.hypot(x, z) > 1.5) { y = 1.3; const a = Math.random() * TAU, R = Math.sqrt(Math.random()) * 1.3; x = R * Math.cos(a); z = R * Math.sin(a); }
            p.setXYZ(i, x, y, z);
        }
        p.needsUpdate = true;
    }
    for (const f of flocks) {
        f.a += f.sp * dt;
        const x = f.R * Math.cos(f.a), z = f.R * Math.sin(f.a), y = f.y + Math.sin(f.a * 2 + f.tilt * 9) * 0.06;
        f.group.position.set(x, y, z);
        f.group.rotation.y = -f.a + (f.sp > 0 ? Math.PI : 0);
        f.group.rotation.z = f.tilt * 0.3;
        for (const b of f.birds) {
            b.position.copy(b.userData.off);
            b.position.y += Math.sin(t * 1.3 + b.userData.flap) * 0.01;
            const flap = Math.sin(t * 11 + b.userData.flap) * 0.6;
            b.userData.L.rotation.z = flap; b.userData.R.rotation.z = -flap;
        }
    }
    if (tipFor) {
        const v = tipFor.group.position.clone().project(camera);
        const tip = $('tip');
        tip.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px';
        tip.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 'px';
        if (performance.now() > tipUntil) { tip.classList.remove('on'); tipFor = null; }
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
}

// a tap on a flock says which bird it is
let down = null;
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.t > 500) return;
    pt.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(pt, camera);
    const hit = ray.intersectObjects(flocks.map(f => f.hit), false)[0];
    if (!hit) return;
    const f = flocks.find(x => x.hit === hit.object);
    const b = f.b;
    $('tip').textContent = b.name + (b.count > 1 ? ` · seen ${b.count} times this week` : ' · seen this week');
    $('tip').classList.add('on');
    tipFor = f; tipUntil = performance.now() + 4500;
});

// ---------------------------------------------------------------------------
// The place picker: the almanac's own places, shared with the almanac on the same site
// ---------------------------------------------------------------------------

function setPlace(p) {
    try { localStorage.setItem('almanac-place', JSON.stringify(p)); } catch (e) {}
    $('sheet').classList.remove('open');
    show(p);
}
$('pick').addEventListener('click', () => { $('sheet').classList.add('open'); });
$('close').addEventListener('click', () => { $('sheet').classList.remove('open'); });
let found = [];
$('findForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('findBox').value.trim();
    const ul = $('found');
    if (text.length < 2) return;
    ul.innerHTML = '<li class="note">Looking…</li>';
    try {
        const bits = text.split(',').map(x => x.trim());
        const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&format=json&name=' + encodeURIComponent(bits[0]))).json();
        found = (j.results || []).filter(r => !bits[1] || [r.admin1, r.country, r.country_code].some(x => x && x.toLowerCase().startsWith(bits[1].toLowerCase())))
            .map(r => ({ lat: r.latitude, lon: r.longitude, name: r.name, label: [r.name, r.admin1 !== r.name ? r.admin1 : null, r.country].filter(Boolean).join(', '), tz: r.timezone }));
        ul.innerHTML = found.length ? found.map((p, k) => `<li><button type="button" data-k="${k}">${esc(p.label)}</button></li>`).join('') : '<li class="note">No town by that name.</li>';
    } catch (err) {
        ul.innerHTML = `<li class="note">${snapshot ? 'Searching works on the page on your own site. Pick one of the landscapes below here.' : "Couldn't search just now."}</li>`;
    }
});
$('found').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b) setPlace(found[+b.dataset.k]); });
$('tries').addEventListener('click', e => {
    const b = e.target.closest('button[data-try]');
    const r = b && ALM.REGIONS.find(x => x.id === b.dataset.try);
    if (r) setPlace(r.try);
});

async function boot() {
    resize();
    requestAnimationFrame(frame);
    const coreP = root.core ? loadScript(root.core) : fetch(root.almanac).then(r => r.text()).then(html => {
        const url = URL.createObjectURL(new Blob([extractCore(html)], { type: 'text/javascript' }));
        return loadScript(url);
    });
    const l4P = loadScript(root.l4).catch(() => null);
    const snapP = root.snapshot ? fetch(root.snapshot).then(r => r.json()).catch(() => null) : Promise.resolve(null);
    await coreP;
    ALM = window.ALM;
    await l4P;
    if (window.L4DATA) ALM.setL4(window.L4DATA);
    snapshot = await snapP;
    try {
        const paper = ALM.makePaper(512, 512, 1);
        $('grain').style.backgroundImage = `url(${paper.toDataURL('image/jpeg', 0.8)})`;
    } catch (e) {}
    $('tries').innerHTML = ALM.REGIONS.filter(r => r.try && r.name).map(r => `<li><button type="button" data-try="${esc(r.id)}">${esc(r.name.replace(/^the /, ''))}</button></li>`).join('');
    await show(ALM.getPlace());
    window.__island = () => island;
}
boot().catch(e => { $('loading').textContent = "The land didn't load: " + e.message; console.error(e); });
