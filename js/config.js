/* =========================================================================
   CONFIG — constants, catalogs, zones and save system
   ========================================================================= */
const CFG = {
    BOUND_X: 52,
    MAX_Y: 62,
    BASE_SPEED: 78,
    SPEED_GROWTH: 0.032,   // extra speed per meter
    MAX_SPEED: 265,
    TURBO_ADD: 115,
    TURBO_DUR: 3.5,
    TURBO_CD: 22,
    GRAVITY: 46,
    LIFT: 92,
    SPAWN_AHEAD: 780,
    CHUNK_LEN: 160,
    CHUNKS: 7,
    METERS_PER_UNIT: 0.25,
    MAX_EXTRA_LIVES: 2,
    INVULN_TIME: 2.6
};

// difficulty 0 → 1.35 depending on meters
const difficulty = (m) => Math.min(1.35, m / 5500);

const PLANES = {
    classic:     { id: 'classic',     name: 'Classic',      price: 0,     model: 'prop',     color: 0xe63946, accent: 0xf1faee, agility: 1.00, lift: 1.00, accel: 1.00, desc: 'Reliable propeller plane. Perfect to start.' },
    mosquito:    { id: 'mosquito',    name: 'Mosquito',     price: 150,   model: 'biplane',  color: 0xffc300, accent: 0x1d3557, agility: 1.15, lift: 1.18, accel: 0.95, desc: 'Light biplane that climbs super fast.' },
    hornet:      { id: 'hornet',      name: 'Hornet',       price: 400,   model: 'racer',    color: 0xff7a00, accent: 0x111111, agility: 1.28, lift: 1.05, accel: 1.15, desc: 'Air racer with a huge engine and tiny wings.' },
    seabird:     { id: 'seabird',     name: 'Seabird',      price: 700,   model: 'seaplane', color: 0x2a9d8f, accent: 0xf4f1de, agility: 1.18, lift: 1.25, accel: 1.10, desc: 'Seaplane with floats. Stable and smooth.' },
    interceptor: { id: 'interceptor', name: 'Interceptor',  price: 1000,  model: 'jet',      color: 0x1d6fe0, accent: 0xe8eef7, agility: 1.30, lift: 1.12, accel: 1.25, desc: 'Swept-wing fighter jet.' },
    goldwing:    { id: 'goldwing',    name: 'Golden Hawk',  price: 1600,  model: 'delta',    color: 0xf2b705, accent: 0x2b2b2b, agility: 1.38, lift: 1.20, accel: 1.32, desc: 'Gold delta wing with canards.' },
    titan:       { id: 'titan',       name: 'Titan',        price: 2400,  model: 'twin',     color: 0x7d8b99, accent: 0xff7b00, agility: 1.20, lift: 1.38, accel: 1.55, desc: 'Heavy twin-engine with brutal acceleration.' },
    raptor:      { id: 'raptor',      name: 'Raptor',       price: 3400,  model: 'raptor',   color: 0x55606e, accent: 0x9ad1ff, agility: 1.55, lift: 1.30, accel: 1.50, desc: 'Twin-tail stealth fighter with thrust nozzles.' },
    stealth:     { id: 'stealth',     name: 'Phantom X-9',  price: 4500,  model: 'wing',     color: 0x1b1d2b, accent: 0xb14cff, agility: 1.62, lift: 1.30, accel: 1.55, desc: 'Experimental flying wing.' },
    vulcan:      { id: 'vulcan',      name: 'Vulcan',       price: 6000,  model: 'bomber',   color: 0x2e3440, accent: 0xff4d2e, agility: 1.45, lift: 1.45, accel: 1.75, desc: 'Giant delta bomber with four engines.' },
    fenix:       { id: 'fenix',       name: 'Phoenix',      price: 8000,  model: 'phoenix',  color: 0xa4161a, accent: 0xff8c1a, agility: 1.78, lift: 1.42, accel: 1.75, desc: 'Forward-swept wings and a fire engine.' },
    aurora:      { id: 'aurora',      name: 'Aurora',       price: 10000, model: 'jet',      color: 0xf4f7fb, accent: 0x2ef2ff, agility: 1.95, lift: 1.50, accel: 1.90, desc: 'Prototype with an energy core.', glow: true },
    nebula:      { id: 'nebula',      name: 'Nebula',       price: 14000, model: 'nebula',   color: 0x1a1033, accent: 0xff4fd8, agility: 2.10, lift: 1.60, accel: 2.05, desc: 'Alien tech. Ring engine and plasma wings.' }
};

// colors: gradient from tip to tail · sparkle: particle color · anim: gradient scroll speed · core: white hot center
const TRAILS = {
    white:    { id: 'white',    name: 'Cloud',      price: 0,    colors: [0xffffff, 0xdbe9ff], desc: 'Classic contrail.', core: false },
    fire:     { id: 'fire',     name: 'Fire',       price: 250,  colors: [0xfff3b0, 0xff7b00, 0xd00000], desc: 'Burning trail.', sparkle: 0xff9a3c },
    sun:      { id: 'sun',      name: 'Sunbeam',    price: 400,  colors: [0xffffff, 0xffe14d, 0xffb300], desc: 'Bright yellow glow.' },
    emerald:  { id: 'emerald',  name: 'Emerald',    price: 600,  colors: [0xc9ffe5, 0x10d98a, 0x057a55], desc: 'Green energy.' },
    ocean:    { id: 'ocean',    name: 'Ocean',      price: 750,  colors: [0xe0fbff, 0x1fb6d9, 0x0a4f8f], desc: 'Deep sea waves.', anim: 0.6 },
    ice:      { id: 'ice',      name: 'Frost',      price: 900,  colors: [0xffffff, 0x8ef0ff, 0x2a8cff], desc: 'Frozen crystals.', sparkle: 0xbff6ff },
    toxic:    { id: 'toxic',    name: 'Toxic',      price: 1100, colors: [0xf4ffb0, 0x9dff00, 0x2f7a00], desc: 'Radioactive slime.', sparkle: 0xb8ff3c },
    plasma:   { id: 'plasma',   name: 'Plasma',     price: 1300, colors: [0xffd6ff, 0xc23cff, 0x5a00c8], desc: 'Electric violet.', sparkle: 0xe08bff },
    sakura:   { id: 'sakura',   name: 'Sakura',     price: 1600, colors: [0xffffff, 0xffb7d5, 0xff5fa2], desc: 'Cherry blossom petals.', sparkle: 0xffc4dd },
    neon:     { id: 'neon',     name: 'Neon',       price: 2000, colors: [0x2ef2ff, 0x7a5cff, 0xff2bd6], desc: 'Cyberpunk lights.', anim: 1.2 },
    lava:     { id: 'lava',     name: 'Magma',      price: 2400, colors: [0xffe07a, 0xff4a00, 0x5a0a00], desc: 'Molten rock with embers.', sparkle: 0xff6a00 },
    gold:     { id: 'gold',     name: 'Gold',       price: 2800, colors: [0xfffbe0, 0xffd34d, 0xb8860b], desc: 'Shiny gold dust.', sparkle: 0xffe680 },
    electric: { id: 'electric', name: 'Thunder',    price: 3300, colors: [0xffffff, 0x7ad7ff, 0xfff27a, 0x2b6bff], desc: 'Flickering lightning.', sparkle: 0xbfe9ff, flicker: true },
    shadow:   { id: 'shadow',   name: 'Shadow',     price: 3800, colors: [0x4a2a6a, 0x1a0f2a, 0x000000], desc: 'Dark smoke from the void.', core: false, sparkle: 0x8a4dff },
    candy:    { id: 'candy',    name: 'Candy',      price: 4300, colors: [0xff7ad9, 0xffffff, 0x6ad7ff, 0xffffff, 0xff7ad9], desc: 'Sweet striped trail.', anim: 1.6 },
    galaxy:   { id: 'galaxy',   name: 'Galaxy',     price: 5000, colors: [0xffffff, 0x7b5cff, 0x1a1a6e, 0xff4fd8], desc: 'Nebula full of stars.', sparkle: 0xffffff },
    aurora:   { id: 'aurora',   name: 'Aurora',     price: 6000, colors: [0x7dffb2, 0x2ef2ff, 0x9a5cff, 0x7dffb2], desc: 'Northern lights that move.', anim: 0.8, sparkle: 0xb2ffe0 },
    rainbow:  { id: 'rainbow',  name: 'Rainbow',    price: 7500, colors: 'rainbow', desc: 'Never stops changing color.', sparkle: 'rainbow' }
};

/* Zones by distance. style = terrain shape. dens = scenery density. */
const BIOMES = [
    { name: 'VALLEY', style: 'hills', skyTop: 0x2f7fdc, skyBottom: 0xbfe6ff, fog: 0xbfe6ff, sun: 0xfff4d6, sunInt: 1.15, hemiSky: 0xd8efff, hemiGround: 0x4b7a3a,
      ground: [0x5aa23c, 0x7cb342, 0x8d7b5a, 0xf0f4f8], groundEm: 0x000000, water: 0x2e8fd8, waterEm: 0x000000, tree: 0x2f7d32, trunk: 0x6b4226, rock: 0x8a8f99, cloud: 0xffffff,
      dens: { tree: 1.0, rock: 0.3, cactus: 0, building: 0, palm: 0 }, ambient: null, stars: 0 },
    { name: 'DESERT', style: 'dunes', skyTop: 0x3d8fd6, skyBottom: 0xffe2b3, fog: 0xf7d9a8, sun: 0xffe0b0, sunInt: 1.3, hemiSky: 0xfff0d8, hemiGround: 0xc28a48,
      ground: [0xe8c27a, 0xd9a55a, 0xb8743a, 0xf3d9a4], groundEm: 0x000000, water: 0x3fc1c9, waterEm: 0x000000, tree: 0x4c8c3c, trunk: 0x7a5230, rock: 0xb5733f, cloud: 0xfff6ea,
      dens: { tree: 0, rock: 0.5, cactus: 1.0, building: 0, palm: 0.25 }, ambient: 'sand', stars: 0 },
    { name: 'CANYON', style: 'mesa', skyTop: 0x4a86c8, skyBottom: 0xffd2a8, fog: 0xf2c49a, sun: 0xffd2a0, sunInt: 1.25, hemiSky: 0xffe2c8, hemiGround: 0x9a4a2a,
      ground: [0xc2693a, 0xb35a2e, 0x8f3f22, 0xe8b27a], groundEm: 0x000000, water: 0x3a9fb0, waterEm: 0x000000, tree: 0x5a7a3a, trunk: 0x5a3a22, rock: 0xa04a28, cloud: 0xffeedd,
      dens: { tree: 0.1, rock: 0.9, cactus: 0.5, building: 0, palm: 0 }, ambient: 'sand', stars: 0 },
    { name: 'JUNGLE', style: 'jungle', skyTop: 0x3c8f9e, skyBottom: 0xd6f5d0, fog: 0xbfe3c0, sun: 0xfff2c4, sunInt: 1.05, hemiSky: 0xe0ffe0, hemiGround: 0x2a5a1a,
      ground: [0x2f8a2a, 0x22701f, 0x4a6a3a, 0x7a9a6a], groundEm: 0x000000, water: 0x2fae8a, waterEm: 0x000000, tree: 0x1f6a1f, trunk: 0x4a2f1a, rock: 0x5a6a5a, cloud: 0xf4fff4,
      dens: { tree: 1.0, rock: 0.2, cactus: 0, building: 0, palm: 1.0 }, ambient: 'fireflies', stars: 0 },
    { name: 'GLACIER', style: 'spiky', skyTop: 0x6e9bd1, skyBottom: 0xe6f2ff, fog: 0xdde9f7, sun: 0xf2f8ff, sunInt: 1.05, hemiSky: 0xf2f8ff, hemiGround: 0x9fb6cc,
      ground: [0xe6eef6, 0xc7d8e8, 0x8aa3ba, 0xffffff], groundEm: 0x000000, water: 0x9fd8ff, waterEm: 0x0b2233, tree: 0x1f5e46, trunk: 0x4a3524, rock: 0x8fa3b8, cloud: 0xffffff,
      dens: { tree: 0.6, rock: 0.6, cactus: 0, building: 0, palm: 0 }, ambient: 'snow', stars: 0 },
    { name: 'ISLANDS', style: 'islands', skyTop: 0x1f8fe0, skyBottom: 0xc8f2ff, fog: 0xc0ecff, sun: 0xfffbe8, sunInt: 1.25, hemiSky: 0xe0f8ff, hemiGround: 0x3a8a7a,
      ground: [0xf2e2a8, 0x5abf4a, 0x6a8a5a, 0xdce8d0], groundEm: 0x000000, water: 0x17b5d9, waterEm: 0x002a3a, tree: 0x2f8d3a, trunk: 0x7a5230, rock: 0x8a8070, cloud: 0xffffff,
      dens: { tree: 0.3, rock: 0.3, cactus: 0, building: 0, palm: 1.0 }, ambient: null, stars: 0 },
    { name: 'VOLCANO', style: 'volcano', skyTop: 0x3a1430, skyBottom: 0xff7a3d, fog: 0xc75a3a, sun: 0xffb07a, sunInt: 1.0, hemiSky: 0xffb38a, hemiGround: 0x2a1410,
      ground: [0x3b2a26, 0x2a1d1a, 0x5a3a2e, 0x1a1210], groundEm: 0x200400, water: 0xff5a00, waterEm: 0xff3a00, tree: 0x3a2a22, trunk: 0x22160f, rock: 0x3a2c28, cloud: 0x7a6a6a,
      dens: { tree: 0.25, rock: 1.0, cactus: 0, building: 0, palm: 0 }, ambient: 'embers', stars: 0 },
    { name: 'CITY', style: 'flat', skyTop: 0x2a3a6a, skyBottom: 0xff9a6a, fog: 0xc88a7a, sun: 0xffc2a0, sunInt: 0.95, hemiSky: 0xffd0b8, hemiGround: 0x3a3a48,
      ground: [0x5a6070, 0x4a505e, 0x6a6a78, 0x9a9aaa], groundEm: 0x000000, water: 0x2a3a5a, waterEm: 0x000000, tree: 0x2f6a3a, trunk: 0x3a2a1a, rock: 0x6a6a78, cloud: 0xffd8c8,
      dens: { tree: 0.15, rock: 0, cactus: 0, building: 1.0, palm: 0 }, ambient: null, stars: 0, city: true },
    { name: 'NIGHT', style: 'hills', skyTop: 0x050a1f, skyBottom: 0x1e2a5a, fog: 0x18224a, sun: 0x9fb4ff, sunInt: 0.55, hemiSky: 0x5a6aa8, hemiGround: 0x0c1022,
      ground: [0x1d3a3a, 0x173030, 0x2a2f45, 0x8fa0c8], groundEm: 0x000000, water: 0x0f2a6a, waterEm: 0x06143a, tree: 0x0f2e2a, trunk: 0x1a120c, rock: 0x3a405a, cloud: 0x3a4570,
      dens: { tree: 0.9, rock: 0.3, cactus: 0, building: 0.2, palm: 0 }, ambient: 'fireflies', stars: 1 },
    { name: 'NEON', style: 'spiky', skyTop: 0x0a0018, skyBottom: 0x3a0a5a, fog: 0x2a0a40, sun: 0xff4fd8, sunInt: 0.6, hemiSky: 0x8a4dff, hemiGround: 0x10001a,
      ground: [0x120a24, 0x1a0a30, 0x2a0a40, 0x3a1060], groundEm: 0xff2bd6, water: 0x2ef2ff, waterEm: 0x0a8aa0, tree: 0x2ef2ff, trunk: 0x2a0a40, rock: 0x2a1a4a, cloud: 0x4a2a7a,
      dens: { tree: 0, rock: 0.4, cactus: 0, building: 0.6, palm: 0 }, ambient: 'neon', stars: 1, grid: true }
];
const BIOME_LEN = 1200; // meters per zone

/* =========================================================================
   SAVE SYSTEM — localStorage + IndexedDB + cookie, newest wins.
   Plus a save code to move progress between sites/devices.
   ========================================================================= */
const Store = (() => {
    const KEY = 'pr6_save';
    const defaults = () => ({ coins: 0, best: 0, planes: ['classic'], trails: ['white'], plane: 'classic', trail: 'white', quality: 'high', muted: false, runs: 0, t: 0 });
    const listeners = [];

    const ls = (() => { try { const k = '__pr_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } })();
    const readCookie = () => { try { const m = document.cookie.match(new RegExp('(?:^|; )' + KEY + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } };
    const writeCookie = (s) => { try { if (s.length < 3800) document.cookie = KEY + '=' + encodeURIComponent(s) + ';max-age=31536000;path=/;SameSite=Lax'; } catch (e) {} };
    const cookieOk = (() => { try { document.cookie = '__prc=1;path=/'; return document.cookie.indexOf('__prc=1') >= 0; } catch (e) { return false; } })();
    const parse = (s) => { try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };

    function legacy() {
        if (!ls) return null;
        const g = (k) => ls.getItem(k);
        const j = (k) => parse(g(k));
        const coins = g('pr5_coins') ?? g('pr_coins_v4');
        if (coins === null) return null;
        return { coins: parseInt(coins, 10) || 0, best: parseInt(g('pr5_best') ?? g('pr_best_v4') ?? '0', 10) || 0,
            planes: j('pr5_planes') || j('pr_upl_v4') || ['classic'], trails: j('pr5_trails') || j('pr_utr_v4') || ['white'],
            plane: g('pr5_plane') || g('pr_spl_v4') || 'classic', trail: g('pr5_trail') || g('pr_str_v4') || 'white', t: 1 };
    }

    function sanitize(o) {
        const s = Object.assign(defaults(), o || {});
        s.coins = Math.max(0, Math.floor(+s.coins || 0)); s.best = Math.max(0, Math.floor(+s.best || 0));
        s.planes = (Array.isArray(s.planes) ? s.planes : []).filter((id) => PLANES[id]);
        s.trails = (Array.isArray(s.trails) ? s.trails : []).filter((id) => TRAILS[id]);
        if (!s.planes.includes('classic')) s.planes.unshift('classic');
        if (!s.trails.includes('white')) s.trails.unshift('white');
        if (!s.planes.includes(s.plane)) s.plane = 'classic';
        if (!s.trails.includes(s.trail)) s.trail = 'white';
        if (s.quality !== 'low') s.quality = 'high';
        return s;
    }

    // pick the newest copy
    const cands = [parse(ls && ls.getItem(KEY)), parse(readCookie()), legacy()].filter(Boolean);
    cands.sort((a, b) => (b.t || 0) - (a.t || 0));
    const save = sanitize(cands[0]);

    /* IndexedDB (async, also survives when localStorage is cleared) */
    let db = null;
    try {
        const req = indexedDB.open('planeRider', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onsuccess = () => {
            db = req.result;
            try {
                const g = db.transaction('kv', 'readonly').objectStore('kv').get(KEY);
                g.onsuccess = () => {
                    const o = g.result ? parse(g.result) : null;
                    if (o && (o.t || 0) > (save.t || 0)) { Object.assign(save, sanitize(o)); writeAll(JSON.stringify(save)); listeners.forEach((f) => f()); }
                    else if (save.t) idbPut(JSON.stringify(save));
                };
            } catch (e) {}
        };
    } catch (e) {}
    function idbPut(str) { try { if (db) db.transaction('kv', 'readwrite').objectStore('kv').put(str, KEY); } catch (e) {} }
    function writeAll(str) { try { if (ls) ls.setItem(KEY, str); } catch (e) {} writeCookie(str); idbPut(str); }

    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

    function persist() { save.t = Date.now(); writeAll(JSON.stringify(save)); }

    /* save code: PR6-<base64>-<checksum> */
    const sum = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h.toString(36); };
    function exportCode() {
        const o = { c: save.coins, b: save.best, p: save.planes, r: save.trails, sp: save.plane, sr: save.trail, n: save.runs };
        const b = btoa(unescape(encodeURIComponent(JSON.stringify(o))));
        return 'PR6-' + b + '-' + sum(b);
    }
    function importCode(code) {
        const m = String(code).trim().match(/^PR6-([A-Za-z0-9+/=]+)-([a-z0-9]+)$/);
        if (!m || sum(m[1]) !== m[2]) return false;
        const o = parse(decodeURIComponent(escape(atob(m[1]))));
        if (!o) return false;
        Object.assign(save, sanitize({ coins: o.c, best: o.b, planes: o.p, trails: o.r, plane: o.sp, trail: o.sr, runs: o.n, quality: save.quality, muted: save.muted }));
        persist(); listeners.forEach((f) => f());
        return true;
    }

    const status = ls ? 'ok' : (cookieOk ? 'cookie' : 'temp');
    return { save, persist, exportCode, importCode, status, onChange: (f) => listeners.push(f) };
})();

/* ---------- utils ---------- */
const U = {
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    damp: (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
    smooth: (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); },
    rand: (a, b) => a + Math.random() * (b - a),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    hex: (n) => '#' + n.toString(16).padStart(6, '0'),
    fmt: (n) => Math.floor(n).toLocaleString('en-US')
};
