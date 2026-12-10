/* =========================================================================
   WORLD — sky, infinite terrain chunks (shape changes per zone), water,
   scenery (trees, palms, cacti, rocks, buildings), clouds, far mountains,
   storm ceiling and ambient particles
   ========================================================================= */
const World = (() => {
    const WATER_Y = -0.6;
    let scene, sky, hemi, sun, water, waterNormal, storm, stormTex, farRing, farMat, cloudMat, gridTex, windowTex;
    const chunks = [], clouds = [];

    /* ---------- noise ---------- */
    function hash(x, y) {
        let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }
    function vnoise(x, y) {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15;
    const ridged = (x, y) => 1 - Math.abs(vnoise(x, y) * 2 - 1);

    /* ---------- biomes ---------- */
    const NUM = new Set(['sunInt']);
    const biomeCache = BIOMES.map((b) => {
        const o = {};
        for (const k in b) {
            const v = b[k];
            if (typeof v === 'number' && !NUM.has(k) && k !== 'stars') o[k] = new THREE.Color(v);
            else if (Array.isArray(v)) o[k] = v.map((c) => new THREE.Color(c));
            else o[k] = v;
        }
        return o;
    });
    const biomeIndex = (m) => Math.floor(Math.max(0, m) / BIOME_LEN);
    function biomeMix(m) {
        const idx = biomeIndex(m);
        const local = (Math.max(0, m) % BIOME_LEN) / BIOME_LEN;
        return { a: biomeCache[idx % BIOMES.length], b: biomeCache[(idx + 1) % BIOMES.length], t: U.smooth(0.85, 1.0, local), idx, local };
    }
    const mixC = (m, k, out) => out.copy(m.a[k]).lerp(m.b[k], m.t);
    const mixN = (m, k) => U.lerp(m.a[k], m.b[k], m.t);

    /* ---------- terrain shapes ---------- */
    function shape(style, x, D) {
        const ax = Math.abs(x);
        const river = -3.2 * (1 - U.smooth(9, 17, ax));
        const side = U.smooth(12, 26, ax);
        switch (style) {
            case 'dunes': {
                const d = (Math.sin(x * 0.07 + D * 0.025 + fbm(x * 0.02, D * 0.02) * 4) * 0.5 + 0.5) * 6;
                return river + d * side + U.smooth(55, 160, ax) * (14 + fbm(x * 0.012, D * 0.012) * 45);
            }
            case 'mesa': {
                let m = U.smooth(46, 120, ax) * (26 + fbm(x * 0.01 + 7, D * 0.01) * 90);
                const step = 13; const k = Math.floor(m / step); const f = m / step - k;
                m = (k + U.smooth(0.75, 1, f)) * step;                // terraces
                const butte = U.smooth(0.72, 0.8, fbm(x * 0.03 + 50, D * 0.03)) * 26 * U.smooth(30, 46, ax);
                return river + (fbm(x * 0.03, D * 0.03) * 3) * side + m + butte;
            }
            case 'jungle': {
                const hills = (fbm(x * 0.04 + 5, D * 0.04) * 9 - 2) * side;
                return river + hills + U.smooth(46, 140, ax) * (30 + fbm(x * 0.015, D * 0.015) * 70);
            }
            case 'spiky': {
                const p = Math.pow(ridged(x * 0.018 + 3, D * 0.018), 2.2);
                return river + (fbm(x * 0.03, D * 0.03) * 4 - 1) * side + U.smooth(44, 120, ax) * (18 + p * 120);
            }
            case 'islands': {
                const isl = (fbm(x * 0.025 + 11, D * 0.025) * 18 - 11) * U.smooth(10, 24, ax);
                return Math.min(river, 0) + isl + U.smooth(90, 220, ax) * fbm(x * 0.01, D * 0.01) * 60;
            }
            case 'volcano': {
                const r = U.smooth(46, 140, ax) * (30 + fbm(x * 0.012 + 3, D * 0.012) * 90);
                const crater = U.smooth(0.55, 0.75, vnoise(x * 0.006 + 9, D * 0.006)) * U.smooth(60, 120, ax) * 40;
                return river + (fbm(x * 0.03, D * 0.03) * 5 - 1) * side + r + crater;
            }
            case 'flat':
                return river + 0.4 * U.smooth(12, 20, ax) + U.smooth(110, 230, ax) * fbm(x * 0.01, D * 0.01) * 50;
            default: { // hills
                const hills = (fbm(x * 0.03 + 5, D * 0.03) * 5 - 1.2) * side;
                const mtn = U.smooth(48, 150, ax) * (22 + fbm(x * 0.011 + 31, D * 0.011) * 95);
                const ridge = U.smooth(40, 70, ax) * Math.pow(fbm(x * 0.05, D * 0.05 + 9), 2) * 14;
                return river + hills + mtn + ridge;
            }
        }
    }
    function heightAt(x, D) {
        const m = biomeMix(D * CFG.METERS_PER_UNIT);
        const ha = shape(m.a.style, x, D);
        return m.t > 0 ? U.lerp(ha, shape(m.b.style, x, D), m.t) : ha;
    }
    const groundHeight = (x, D) => Math.max(heightAt(x, D), WATER_Y);

    /* ---------- textures ---------- */
    function canvasTex(w, h, draw, rep) {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        draw(cv.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (rep) t.repeat.set(rep[0], rep[1]);
        return t;
    }

    /* ---------- sky ---------- */
    function makeSky() {
        const mat = new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false,
            uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.3, 0.32, -1).normalize() }, sunCol: { value: new THREE.Color() }, stars: { value: 0 } },
            vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
            fragmentShader: `
                uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform float stars; varying vec3 vDir;
                float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
                void main(){
                    vec3 d = normalize(vDir);
                    float y = max(d.y, 0.0);
                    vec3 col = mix(bottom, top, pow(y, 0.55));
                    float s = max(dot(d, sunDir), 0.0);
                    col += sunCol * (pow(s, 900.0) * 1.6 + pow(s, 12.0) * 0.3 + pow(s, 3.0) * 0.08);
                    if (stars > 0.0) { vec3 c = floor(d * 260.0); float st = step(0.9975, h(c)) * smoothstep(0.05, 0.3, d.y); col += vec3(st) * stars; }
                    gl_FragColor = vec4(col, 1.0);
                }`
        });
        const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat);
        m.renderOrder = -10; m.frustumCulled = false;
        return m;
    }

    /* ---------- far mountains (silhouette ring for depth) ---------- */
    function makeFarRing() {
        const N = 140, R = 900, pos = [];
        for (let i = 0; i < N; i++) {
            const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
            const h0 = 60 + fbm(i * 0.35, 3) * 190, h1 = 60 + fbm((i + 1) * 0.35, 3) * 190;
            const p = (a, h) => [Math.cos(a) * R, h, Math.sin(a) * R];
            const b0 = p(a0, -40), b1 = p(a1, -40), t0 = p(a0, h0), t1 = p(a1, h1);
            pos.push(...b0, ...t0, ...b1, ...b1, ...t0, ...t1);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        farMat = new THREE.MeshBasicMaterial({ color: 0x8899aa, fog: false, side: THREE.DoubleSide });
        const m = new THREE.Mesh(g, farMat); m.renderOrder = -9; m.frustumCulled = false;
        return m;
    }

    /* ---------- terrain chunks + scenery ---------- */
    const CH_W = 560, SEG_X = 56, SEG_Z = 16;
    const geos = {};
    function sharedGeos() {
        const tree = new THREE.ConeGeometry(2.2, 6, 6); tree.translate(0, 5.5, 0);
        const trunk = new THREE.CylinderGeometry(0.35, 0.5, 2.6, 5); trunk.translate(0, 1.3, 0);
        const rock = new THREE.DodecahedronGeometry(2.2, 0); rock.translate(0, 0.8, 0);
        // cactus: trunk + two arms merged manually
        const cParts = [];
        const c1 = new THREE.CylinderGeometry(0.6, 0.7, 7, 7); c1.translate(0, 3.5, 0); cParts.push(c1);
        const a1 = new THREE.CylinderGeometry(0.4, 0.4, 2.6, 6); a1.translate(1.2, 4.2, 0); cParts.push(a1);
        const a1h = new THREE.CylinderGeometry(0.4, 0.4, 1.2, 6); a1h.rotateZ(Math.PI / 2); a1h.translate(0.8, 3.0, 0); cParts.push(a1h);
        const a2 = new THREE.CylinderGeometry(0.4, 0.4, 2.0, 6); a2.translate(-1.1, 5.0, 0); cParts.push(a2);
        const a2h = new THREE.CylinderGeometry(0.4, 0.4, 1.0, 6); a2h.rotateZ(Math.PI / 2); a2h.translate(-0.7, 4.0, 0); cParts.push(a2h);
        const cactus = mergeGeos(cParts);
        // palm: curved trunk + leaves
        const pParts = [];
        for (let i = 0; i < 5; i++) { const s = new THREE.CylinderGeometry(0.32 - i * 0.03, 0.38 - i * 0.03, 1.8, 6); s.translate(i * 0.25, 0.9 + i * 1.7, 0); pParts.push(s); }
        const palmTrunk = mergeGeos(pParts);
        const lParts = [];
        for (let i = 0; i < 6; i++) {
            const l = new THREE.ConeGeometry(0.7, 4.5, 4); l.scale(1, 1, 0.25); l.rotateZ(-Math.PI / 2 + 0.5); l.translate(2.0, 8.6, 0); l.rotateY((i / 6) * Math.PI * 2);
            lParts.push(l);
        }
        const palmLeaves = mergeGeos(lParts); palmLeaves.translate(1.0, 0, 0);
        const building = new THREE.BoxGeometry(1, 1, 1); building.translate(0, 0.5, 0);
        Object.assign(geos, { tree, trunk, rock, cactus, palmTrunk, palmLeaves, building });
    }
    function mergeGeos(list) {
        let total = 0; const nonIdx = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; total += n.attributes.position.count; return n; });
        const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3); let o = 0;
        nonIdx.forEach((g) => { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; });
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        return out;
    }

    const PROPS = { tree: 60, rock: 26, cactus: 30, palm: 34, building: 26 };
    function makeChunk() {
        let g = new THREE.PlaneGeometry(CH_W, CFG.CHUNK_LEN, SEG_X, SEG_Z);
        g.rotateX(-Math.PI / 2);
        g = g.toNonIndexed();
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
        const base = Float32Array.from(g.attributes.position.array);
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0, emissiveMap: gridTex, emissive: 0x000000 });
        const mesh = new THREE.Mesh(g, mat);
        mesh.receiveShadow = true;

        const fs = (c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9 });
        const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.receiveShadow = true; mesh.add(m); return m; };
        const p = {
            tree: inst(geos.tree, fs(0x2f7d32), PROPS.tree), trunk: inst(geos.trunk, fs(0x6b4226), PROPS.tree),
            rock: inst(geos.rock, fs(0x888888), PROPS.rock), cactus: inst(geos.cactus, fs(0x4a8a3a), PROPS.cactus),
            palmTrunk: inst(geos.palmTrunk, fs(0x8a6a42), PROPS.palm), palmLeaves: inst(geos.palmLeaves, fs(0x2f9a3a), PROPS.palm),
            building: inst(geos.building, new THREE.MeshStandardMaterial({ color: 0x8a90a0, roughness: 0.6, metalness: 0.2, emissiveMap: windowTex, emissive: 0x000000, map: windowTex }), PROPS.building)
        };
        p.palmLeaves.material.side = THREE.DoubleSide;
        return { mesh, base, p, d0: 0 };
    }

    const dummy = new THREE.Object3D();
    const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color();
    function groundColor(bio, y, out) {
        const g = bio.ground;
        if (bio.style === 'islands' && y < 1.8) return out.copy(g[0]);               // sand
        if (y < 0.4) return out.copy(g[2]).lerp(g[0], 0.5);
        if (y < 9) return out.copy(g[0]).lerp(g[1], U.smooth(2, 9, y));
        if (y < 45) return out.copy(g[1]).lerp(g[2], U.smooth(9, 30, y));
        return out.copy(g[2]).lerp(g[3], U.smooth(45, 70, y));
    }

    function placeSet(ch, key, n, xMin, xMax, scaleR, yOff, fn) {
        const L = CFG.CHUNK_LEN, mesh = ch.p[key];
        let used = 0;
        for (let i = 0; i < mesh.count; i++) {
            if (i < n) {
                const side = Math.random() < 0.5 ? -1 : 1, x = side * U.rand(xMin, xMax), lz = U.rand(-L / 2, L / 2);
                const y = heightAt(x, ch.d0 + L / 2 - lz);
                if (y < WATER_Y + 0.3 && key !== 'rock') { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); }
                else {
                    const s = U.rand(scaleR[0], scaleR[1]);
                    dummy.position.set(x, y + yOff, lz); dummy.scale.set(s, s, s); dummy.rotation.set(0, Math.random() * 6.28, 0);
                    if (fn) fn(dummy, x, y);
                    used++;
                }
            } else { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); }
            dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        return used;
    }

    function buildChunk(ch, d0) {
        ch.d0 = d0;
        const pos = ch.mesh.geometry.attributes.position, col = ch.mesh.geometry.attributes.color;
        const L = CFG.CHUNK_LEN;
        for (let i = 0; i < pos.count; i++) {
            pos.array[i * 3 + 1] = heightAt(ch.base[i * 3], d0 + L / 2 - ch.base[i * 3 + 2]);
        }
        for (let i = 0; i < pos.count; i += 3) {
            const y = (pos.array[i * 3 + 1] + pos.array[i * 3 + 4] + pos.array[i * 3 + 7]) / 3;
            const lz = (ch.base[i * 3 + 2] + ch.base[i * 3 + 5] + ch.base[i * 3 + 8]) / 3;
            const xm = (ch.base[i * 3] + ch.base[i * 3 + 3] + ch.base[i * 3 + 6]) / 3;
            const D = d0 + L / 2 - lz;
            const m = biomeMix(D * CFG.METERS_PER_UNIT);
            groundColor(m.a, y, cA); groundColor(m.b, y, cB); cC.copy(cA).lerp(cB, m.t);
            cC.offsetHSL(0, 0, (hash(Math.floor(xm * 3), Math.floor(D * 3)) - 0.5) * 0.08);
            for (let k = 0; k < 3; k++) col.array.set([cC.r, cC.g, cC.b], (i + k) * 3);
        }
        pos.needsUpdate = true; col.needsUpdate = true;
        ch.mesh.geometry.computeVertexNormals();
        ch.mesh.geometry.computeBoundingSphere();

        // scenery for this chunk's zone
        const m = biomeMix((d0 + L / 2) * CFG.METERS_PER_UNIT);
        const bio = m.t > 0.5 ? m.b : m.a;
        ch.mesh.material.emissive.copy(bio.groundEm).multiplyScalar(bio.grid ? 0.9 : 0.25);
        ch.mesh.material.emissiveMap = bio.grid ? gridTex : null; ch.mesh.material.needsUpdate = true;
        const P = ch.p, d = bio.dens;
        P.tree.material.color.copy(bio.tree); P.trunk.material.color.copy(bio.trunk);
        P.tree.material.emissive.copy(bio.grid ? bio.tree : cA.setRGB(0, 0, 0)).multiplyScalar(bio.grid ? 0.6 : 0);
        P.rock.material.color.copy(bio.rock);
        P.palmLeaves.material.color.copy(bio.tree).offsetHSL(0.03, 0, 0.05);
        const nT = Math.floor(PROPS.tree * d.tree);
        // trees & trunks share positions
        const L2 = CFG.CHUNK_LEN;
        for (let i = 0; i < PROPS.tree; i++) {
            if (i < nT) {
                const side = Math.random() < 0.5 ? -1 : 1, x = side * U.rand(18, 135), lz = U.rand(-L2 / 2, L2 / 2), y = heightAt(x, d0 + L2 / 2 - lz);
                if (y < WATER_Y + 0.3) { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); }
                else { const s = U.rand(0.7, 1.6); dummy.position.set(x, y - 0.2, lz); dummy.scale.set(s, s * U.rand(0.85, 1.35), s); dummy.rotation.set(0, Math.random() * 6, 0); }
            } else { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); }
            dummy.updateMatrix(); P.tree.setMatrixAt(i, dummy.matrix); P.trunk.setMatrixAt(i, dummy.matrix);
        }
        P.tree.instanceMatrix.needsUpdate = P.trunk.instanceMatrix.needsUpdate = true;
        placeSet(ch, 'rock', Math.floor(PROPS.rock * d.rock), 14, 120, [0.6, 2.2], -0.3);
        placeSet(ch, 'cactus', Math.floor(PROPS.cactus * d.cactus), 16, 110, [0.7, 1.4], -0.2);
        const nP = Math.floor(PROPS.palm * d.palm);
        for (let i = 0; i < PROPS.palm; i++) {
            if (i < nP) {
                const side = Math.random() < 0.5 ? -1 : 1, x = side * U.rand(14, 120), lz = U.rand(-L2 / 2, L2 / 2), y = heightAt(x, d0 + L2 / 2 - lz);
                if (y < WATER_Y + 0.2) { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); }
                else { const s = U.rand(0.8, 1.4); dummy.position.set(x, y - 0.2, lz); dummy.scale.set(s, s, s); dummy.rotation.set(0, Math.random() * 6.28, 0); }
            } else { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); }
            dummy.updateMatrix(); P.palmTrunk.setMatrixAt(i, dummy.matrix); P.palmLeaves.setMatrixAt(i, dummy.matrix);
        }
        P.palmTrunk.instanceMatrix.needsUpdate = P.palmLeaves.instanceMatrix.needsUpdate = true;
        // buildings (outside the flight lane so they are scenery only)
        const night = bio.stars > 0 || bio.city;
        P.building.material.emissive.setHex(night ? (bio.grid ? 0xff4fd8 : 0xffd27a) : 0x000000);
        P.building.material.color.copy(bio.grid ? cA.setHex(0x1a1030) : cA.setHex(0x8a90a0));
        placeSet(ch, 'building', Math.floor(PROPS.building * d.building), 62, 160, [1, 1], -1, (o, x) => {
            const w = U.rand(10, 22), h = U.rand(25, 110) * U.smooth(55, 90, Math.abs(x)) + 10;
            o.scale.set(w, h, U.rand(10, 22)); o.rotation.y = 0;
        });
    }

    /* ---------- clouds ---------- */
    function makeCloud() {
        const g = new THREE.Group();
        const n = 4 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) {
            const r = U.rand(3, 7);
            const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
            p.position.set(U.rand(-9, 9), U.rand(-1.5, 2.5), U.rand(-5, 5)); p.scale.y = 0.7;
            g.add(p);
        }
        return { group: g, D: 0, x: 0, y: 0 };
    }
    function placeCloud(c, D) {
        c.D = D;
        const high = Math.random() < 0.45;
        c.y = high ? U.rand(CFG.MAX_Y + 10, CFG.MAX_Y + 60) : U.rand(14, CFG.MAX_Y - 12);
        c.x = high ? U.rand(-260, 260) : (Math.random() < 0.5 ? -1 : 1) * U.rand(65, 230);
        c.group.scale.setScalar(U.rand(0.8, 2.0));
    }

    /* ---------- init ---------- */
    function init(sc) {
        scene = sc;
        gridTex = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); }, [56, 16]);
        windowTex = canvasTex(64, 128, (c, w, h) => {
            c.fillStyle = '#222'; c.fillRect(0, 0, w, h);
            for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 10) { c.fillStyle = Math.random() < 0.55 ? '#ffe9a8' : '#3a3f4a'; c.fillRect(x, y, 6, 5); }
        });
        sharedGeos();

        scene.fog = new THREE.Fog(0xbfe6ff, 170, 780);
        sky = makeSky(); scene.add(sky);
        farRing = makeFarRing(); scene.add(farRing);

        hemi = new THREE.HemisphereLight(0xd8efff, 0x4b7a3a, 0.75); scene.add(hemi);
        sun = new THREE.DirectionalLight(0xfff4d6, 1.15);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        const s = sun.shadow.camera; s.left = -75; s.right = 75; s.top = 75; s.bottom = -75; s.near = 1; s.far = 420;
        sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.4;
        scene.add(sun, sun.target);

        for (let i = 0; i < CFG.CHUNKS; i++) { const ch = makeChunk(); scene.add(ch.mesh); chunks.push(ch); }

        waterNormal = canvasTex(128, 128, (c, w, h) => {
            const img = c.createImageData(w, h);
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const nx = fbm(x / 10, y / 10) - fbm((x + 1) / 10, y / 10), ny = fbm(x / 10, y / 10) - fbm(x / 10, (y + 1) / 10);
                const i = (y * w + x) * 4; img.data[i] = 128 + nx * 900; img.data[i + 1] = 128 + ny * 900; img.data[i + 2] = 255; img.data[i + 3] = 255;
            }
            c.putImageData(img, 0, 0);
        }, [60, 120]);
        water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 2400), new THREE.MeshStandardMaterial({ color: 0x2e8fd8, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.9, normalMap: waterNormal, normalScale: new THREE.Vector2(0.6, 0.6) }));
        water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.receiveShadow = true;
        scene.add(water);

        cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, metalness: 0, transparent: true, opacity: 0.93 });
        for (let i = 0; i < 34; i++) { const c = makeCloud(); scene.add(c.group); clouds.push(c); }

        stormTex = canvasTex(256, 256, (c, w, h) => {
            const img = c.createImageData(w, h);
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const n = fbm(x / 32, y / 32) * 0.7 + fbm(x / 9 + 50, y / 9) * 0.3, i = (y * w + x) * 4, v = Math.floor(40 + n * 90);
                img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v + 12; img.data[i + 3] = Math.floor(120 + n * 135);
            }
            c.putImageData(img, 0, 0);
        }, [6, 8]);
        storm = new THREE.Mesh(new THREE.PlaneGeometry(900, 1400), new THREE.MeshBasicMaterial({ map: stormTex, color: 0x5a5f78, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, fog: false }));
        storm.rotation.x = Math.PI / 2; storm.position.y = CFG.MAX_Y + 4;
        scene.add(storm);

        reset(0);
    }

    function reset(T) {
        chunks.forEach((ch, i) => buildChunk(ch, T - CFG.CHUNK_LEN + i * CFG.CHUNK_LEN));
        clouds.forEach((c) => placeCloud(c, T + U.rand(-60, 900)));
    }
    function setShadows(on) { sun.castShadow = on; }
    let flash = 0;
    const lightning = () => { flash = 1; };

    /* ---------- ambient particles per zone ---------- */
    let ambT = 0;
    function ambient(bio, px, py, dt, time) {
        if (!bio.ambient) return;
        ambT += dt;
        const rate = { snow: 0.012, sand: 0.02, embers: 0.02, fireflies: 0.05, neon: 0.03 }[bio.ambient];
        while (ambT > rate) {
            ambT -= rate;
            const x = px + U.rand(-70, 70), y = py + U.rand(-25, 35), z = U.rand(-260, -30);
            switch (bio.ambient) {
                case 'snow': Particles.emit(x, y + 20, z, U.rand(-2, 2), -U.rand(4, 9), 0, 0xffffff, U.rand(0.25, 0.5), 5, { drag: 0 }); break;
                case 'sand': Particles.emit(x, py + U.rand(-15, 5), z, U.rand(8, 16), 0, 0, 0xffd9a0, U.rand(0.2, 0.4), 3, { drag: 0 }); break;
                case 'embers': Particles.emit(x, Math.max(1, py - 25 + U.rand(0, 20)), z, U.rand(-2, 2), U.rand(4, 10), 0, U.pick([0xff6a00, 0xffa040, 0xff3000]), U.rand(0.3, 0.6), 3.5, { drag: 0.3 }); break;
                case 'fireflies': Particles.emit(x, Math.max(2, py + U.rand(-20, 5)), z, U.rand(-1, 1), U.rand(-0.5, 0.5), U.rand(-1, 1), 0xd8ff6a, U.rand(0.3, 0.5), 3, { drag: 0.2 }); break;
                case 'neon': Particles.emit(x, y, z, 0, U.rand(1, 3), 0, U.pick([0x2ef2ff, 0xff2bd6, 0x7a5cff]), U.rand(0.3, 0.6), 3, { drag: 0 }); break;
            }
        }
    }

    /* ---------- per-frame ---------- */
    let lastBio = null;
    function update(T, px, py, camera, dt, time, playing) {
        const meters = T * CFG.METERS_PER_UNIT;
        const m = biomeMix(meters);
        const u = sky.material.uniforms;
        mixC(m, 'skyTop', u.top.value); mixC(m, 'skyBottom', u.bottom.value); mixC(m, 'sun', u.sunCol.value);
        u.stars.value = U.lerp(m.a.stars, m.b.stars, m.t);
        mixC(m, 'fog', scene.fog.color);
        farMat.color.copy(scene.fog.color).lerp(u.top.value, 0.25).multiplyScalar(0.82);
        mixC(m, 'hemiSky', hemi.color); mixC(m, 'hemiGround', hemi.groundColor);
        mixC(m, 'sun', sun.color); sun.intensity = mixN(m, 'sunInt') + flash * 2.5;
        mixC(m, 'water', water.material.color); mixC(m, 'waterEm', water.material.emissive);
        mixC(m, 'cloud', cloudMat.color);
        if (flash > 0) flash = Math.max(0, flash - dt * 5);
        storm.material.color.setRGB(0.5 + flash, 0.52 + flash, 0.62 + flash);
        storm.material.opacity = 0.3 + U.smooth(CFG.MAX_Y - 30, CFG.MAX_Y, py) * 0.55;

        sky.position.copy(camera.position);
        farRing.position.set(camera.position.x, 0, camera.position.z);
        sun.position.set(px + 60, py + 140, 50); sun.target.position.set(px, py - 10, -10);

        const L = CFG.CHUNK_LEN;
        for (const ch of chunks) {
            if (ch.d0 + L < T - 80) buildChunk(ch, ch.d0 + CFG.CHUNKS * L);
            ch.mesh.position.z = T - (ch.d0 + L / 2);
        }
        water.position.z = -600;
        waterNormal.offset.set((time * 0.01) % 1, (T * 0.0012) % 1);

        for (const c of clouds) {
            if (c.D < T - 60) placeCloud(c, T + U.rand(820, 1000));
            c.group.position.set(c.x, c.y, T - c.D);
        }
        storm.position.x = px * 0.5; storm.position.z = -500;
        stormTex.offset.y = (T * 0.0055) % 1; stormTex.offset.x = (time * 0.004) % 1;

        ambient(m.t > 0.5 ? m.b : m.a, px, py, dt, time);
        return m;
    }

    return { init, reset, update, groundHeight, heightAt, biomeMix, biomeIndex, setShadows, lightning, WATER_Y, windowTex: () => windowTex };
})();
