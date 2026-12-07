/* =========================================================================
   CONFIG — constantes, catálogos y guardado
   ========================================================================= */
const CFG = {
    BOUND_X: 52,          // límite lateral
    MAX_Y: 62,            // techo de tormenta
    BASE_SPEED: 72,
    SPEED_GROWTH: 0.012,  // velocidad extra por metro
    MAX_SPEED: 175,
    TURBO_ADD: 110,
    TURBO_DUR: 3.5,
    TURBO_CD: 22,
    GRAVITY: 46,
    LIFT: 92,
    SPAWN_AHEAD: 760,     // a qué distancia aparecen los obstáculos
    CHUNK_LEN: 160,
    CHUNKS: 7,
    METERS_PER_UNIT: 0.25
};

// stats 0..1 para barras; agility / lift / accel multiplican la física
const PLANES = {
    classic:     { id: 'classic',     name: 'Clásico',        price: 0,    model: 'prop',    color: 0xe63946, accent: 0xf1faee, agility: 1.00, lift: 1.00, accel: 1.00, desc: 'Hélice confiable. Perfecto para empezar.' },
    mosquito:    { id: 'mosquito',    name: 'Mosquito',       price: 120,  model: 'biplane', color: 0xffc300, accent: 0x1d3557, agility: 1.18, lift: 1.15, accel: 0.95, desc: 'Biplano liviano. Sube rapidísimo.' },
    interceptor: { id: 'interceptor', name: 'Interceptor',    price: 300,  model: 'jet',     color: 0x1d6fe0, accent: 0xe8eef7, agility: 1.25, lift: 1.10, accel: 1.20, desc: 'Caza a reacción con alas en flecha.' },
    goldwing:    { id: 'goldwing',    name: 'Halcón Dorado',  price: 650,  model: 'delta',   color: 0xf2b705, accent: 0x2b2b2b, agility: 1.35, lift: 1.20, accel: 1.30, desc: 'Delta con canards, acabado de oro.' },
    titan:       { id: 'titan',       name: 'Titán',          price: 1100, model: 'twin',    color: 0x7d8b99, accent: 0xff7b00, agility: 1.15, lift: 1.35, accel: 1.55, desc: 'Bimotor pesado con aceleración brutal.' },
    stealth:     { id: 'stealth',     name: 'Furtivo X-9',    price: 1800, model: 'wing',    color: 0x1b1d2b, accent: 0xb14cff, agility: 1.55, lift: 1.25, accel: 1.50, desc: 'Ala volante experimental.' },
    fenix:       { id: 'fenix',       name: 'Fénix',          price: 3200, model: 'phoenix', color: 0xa4161a, accent: 0xff8c1a, agility: 1.75, lift: 1.40, accel: 1.70, desc: 'Alas invertidas y motor de fuego.' },
    aurora:      { id: 'aurora',      name: 'Aurora',         price: 5500, model: 'jet',     color: 0xf4f7fb, accent: 0x2ef2ff, agility: 1.95, lift: 1.50, accel: 1.90, desc: 'Prototipo con núcleo de energía.', glow: true }
};

// colors: lista de colores del gradiente (de la punta al final). sparkle: partículas extra
const TRAILS = {
    white:   { id: 'white',   name: 'Nube',            price: 0,    colors: [0xffffff, 0xdbe9ff], desc: 'Condensación clásica.' },
    fire:    { id: 'fire',    name: 'Fuego',           price: 200,  colors: [0xfff3b0, 0xff7b00, 0xd00000], desc: 'Rastro ardiente.', sparkle: 0xff9a3c },
    sun:     { id: 'sun',     name: 'Rayo Solar',      price: 350,  colors: [0xffffff, 0xffe14d, 0xffb300], desc: 'Brillo amarillo intenso.' },
    emerald: { id: 'emerald', name: 'Esmeralda',       price: 500,  colors: [0xc9ffe5, 0x10d98a, 0x057a55], desc: 'Energía verde.' },
    ice:     { id: 'ice',     name: 'Hielo',           price: 700,  colors: [0xffffff, 0x8ef0ff, 0x2a8cff], desc: 'Cristales congelados.', sparkle: 0xbff6ff },
    plasma:  { id: 'plasma',  name: 'Plasma',          price: 900,  colors: [0xffd6ff, 0xc23cff, 0x5a00c8], desc: 'Violeta eléctrico.', sparkle: 0xe08bff },
    gold:    { id: 'gold',    name: 'Oro',             price: 1400, colors: [0xfffbe0, 0xffd34d, 0xb8860b], desc: 'Polvo dorado brillante.', sparkle: 0xffe680 },
    galaxy:  { id: 'galaxy',  name: 'Galaxia',         price: 2400, colors: [0xffffff, 0x7b5cff, 0x1a1a6e, 0xff4fd8], desc: 'Nebulosa con estrellas.', sparkle: 0xffffff },
    rainbow: { id: 'rainbow', name: 'Arcoíris',        price: 3000, colors: 'rainbow', desc: 'Cambia de color sin parar.', sparkle: 'rainbow' }
};

// Zonas del mapa por distancia (metros). Se repiten en ciclo.
const BIOMES = [
    { name: 'VALLE',     skyTop: 0x2f7fdc, skyBottom: 0xbfe6ff, fog: 0xbfe6ff, sun: 0xfff4d6, sunInt: 1.15, hemiSky: 0xd8efff, hemiGround: 0x4b7a3a,
      ground: [0x5aa23c, 0x7cb342, 0x8d7b5a, 0xf0f4f8], water: 0x2e8fd8, waterEm: 0x000000, tree: 0x2f7d32, trunk: 0x6b4226, treeDensity: 1.0, rock: 0x8a8f99, cloud: 0xffffff },
    { name: 'DESIERTO',  skyTop: 0x3d8fd6, skyBottom: 0xffe2b3, fog: 0xf7d9a8, sun: 0xffe0b0, sunInt: 1.3, hemiSky: 0xfff0d8, hemiGround: 0xc28a48,
      ground: [0xe0b46a, 0xd39b50, 0xb8743a, 0xf3d9a4], water: 0x3fc1c9, waterEm: 0x000000, tree: 0x4c8c3c, trunk: 0x7a5230, treeDensity: 0.15, rock: 0xb5733f, cloud: 0xfff6ea },
    { name: 'GLACIAR',   skyTop: 0x6e9bd1, skyBottom: 0xe6f2ff, fog: 0xdde9f7, sun: 0xf2f8ff, sunInt: 1.05, hemiSky: 0xf2f8ff, hemiGround: 0x9fb6cc,
      ground: [0xd9e6f2, 0xb7cde0, 0x8aa3ba, 0xffffff], water: 0x9fd8ff, waterEm: 0x0b2233, tree: 0x1f5e46, trunk: 0x4a3524, treeDensity: 0.7, rock: 0x8fa3b8, cloud: 0xffffff },
    { name: 'VOLCÁN',    skyTop: 0x3a1430, skyBottom: 0xff7a3d, fog: 0xc75a3a, sun: 0xffb07a, sunInt: 1.0, hemiSky: 0xffb38a, hemiGround: 0x2a1410,
      ground: [0x3b2a26, 0x2a1d1a, 0x5a3a2e, 0x1a1210], water: 0xff5a00, waterEm: 0xff3a00, tree: 0x3a2a22, trunk: 0x22160f, treeDensity: 0.25, rock: 0x3a2c28, cloud: 0x7a6a6a },
    { name: 'NOCHE',     skyTop: 0x050a1f, skyBottom: 0x1e2a5a, fog: 0x18224a, sun: 0x9fb4ff, sunInt: 0.55, hemiSky: 0x5a6aa8, hemiGround: 0x0c1022,
      ground: [0x1d3a3a, 0x173030, 0x2a2f45, 0x8fa0c8], water: 0x0f2a6a, waterEm: 0x06143a, tree: 0x0f2e2a, trunk: 0x1a120c, treeDensity: 0.9, rock: 0x3a405a, cloud: 0x3a4570 }
];
const BIOME_LEN = 1600; // metros por zona

/* ---------- guardado (con migración de la versión anterior) ---------- */
const Store = (() => {
    const mem = {};
    const get = (k) => { try { const v = localStorage.getItem(k); return v !== null ? v : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } };
    const set = (k, v) => { mem[k] = String(v); try { localStorage.setItem(k, String(v)); } catch (e) {} };
    const json = (k, def) => { try { const v = get(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };

    const save = {
        coins: parseInt(get('pr5_coins') ?? get('pr_coins_v4') ?? '0', 10) || 0,
        best: parseInt(get('pr5_best') ?? get('pr_best_v4') ?? '0', 10) || 0,
        planes: json('pr5_planes', null) || json('pr_upl_v4', ['classic']),
        trails: json('pr5_trails', null) || json('pr_utr_v4', ['white']),
        plane: get('pr5_plane') || get('pr_spl_v4') || 'classic',
        trail: get('pr5_trail') || get('pr_str_v4') || 'white',
        quality: get('pr5_quality') || 'high',
        muted: get('pr5_muted') === '1'
    };
    if (!PLANES[save.plane]) save.plane = 'classic';
    if (!TRAILS[save.trail]) save.trail = 'white';
    save.planes = save.planes.filter((id) => PLANES[id]);
    save.trails = save.trails.filter((id) => TRAILS[id]);
    if (!save.planes.includes('classic')) save.planes.push('classic');
    if (!save.trails.includes('white')) save.trails.push('white');

    function persist() {
        set('pr5_coins', save.coins); set('pr5_best', save.best);
        set('pr5_planes', JSON.stringify(save.planes)); set('pr5_trails', JSON.stringify(save.trails));
        set('pr5_plane', save.plane); set('pr5_trail', save.trail);
        set('pr5_quality', save.quality); set('pr5_muted', save.muted ? '1' : '0');
    }
    return { save, persist };
})();

/* ---------- utilidades ---------- */
const U = {
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    damp: (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
    smooth: (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); },
    rand: (a, b) => a + Math.random() * (b - a),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    hex: (n) => '#' + n.toString(16).padStart(6, '0')
};
