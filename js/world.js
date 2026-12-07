/* =========================================================================
   WORLD — cielo, terreno infinito por chunks, río, árboles, nubes,
   techo de tormenta y zonas (biomas) que cambian con la distancia
   ========================================================================= */
const World = (() => {
    const WATER_Y = -0.6;
    let scene, sky, hemi, sun, water, storm, stormTex, terrainChunks = [], clouds = [], cloudMat;
    let shadowsOn = true;
    const tmpA = new THREE.Color(), tmpB = new THREE.Color();

    /* ---------- ruido ---------- */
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
    function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15; }

    // altura del terreno en coordenada lateral x y distancia absoluta D
    function heightAt(x, D) {
        const ax = Math.abs(x);
        const hills = (fbm(x * 0.03 + 5, D * 0.03) * 5 - 1.2) * U.smooth(12, 26, ax);
        const channel = -3.2 * (1 - U.smooth(9, 17, ax));
        const mtn = U.smooth(48, 150, ax) * (22 + fbm(x * 0.011 + 31, D * 0.011) * 95);
        const ridge = U.smooth(40, 70, ax) * Math.pow(fbm(x * 0.05, D * 0.05 + 9), 2) * 14;
        return hills + channel + mtn + ridge;
    }
    function groundHeight(x, D) { return Math.max(heightAt(x, D), WATER_Y); }

    /* ---------- biomas ---------- */
    const biomeCache = BIOMES.map((b) => {
        const o = {};
        for (const k in b) o[k] = (typeof b[k] === 'number' && k !== 'sunInt' && k !== 'treeDensity') ? new THREE.Color(b[k]) : (Array.isArray(b[k]) ? b[k].map((c) => new THREE.Color(c)) : b[k]);
        return o;
    });
    function biomeIndex(meters) { return Math.floor(Math.max(0, meters) / BIOME_LEN); }
    function biomeMix(meters) {
        const idx = biomeIndex(meters);
        const local = (Math.max(0, meters) % BIOME_LEN) / BIOME_LEN;
        return { a: biomeCache[idx % BIOMES.length], b: biomeCache[(idx + 1) % BIOMES.length], t: U.smooth(0.82, 1.0, local), idx };
    }
    const mixC = (m, key, out) => out.copy(m.a[key]).lerp(m.b[key], m.t);
    const mixN = (m, key) => U.lerp(m.a[key], m.b[key], m.t);

    /* ---------- cielo ---------- */
    function makeSky() {
        const mat = new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false,
            uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.3, 0.35, -1).normalize() }, sunCol: { value: new THREE.Color() }, stars: { value: 0 } },
            vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
            fragmentShader: `
                uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform float stars; varying vec3 vDir;
                float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
                void main(){
                    vec3 d = normalize(vDir);
                    float y = max(d.y, 0.0);
                    vec3 col = mix(bottom, top, pow(y, 0.55));
                    float s = max(dot(d, sunDir), 0.0);
                    col += sunCol * (pow(s, 900.0) * 1.6 + pow(s, 12.0) * 0.28);
                    if (stars > 0.0) { vec3 c = floor(d * 260.0); float st = step(0.9975, h(c)) * smoothstep(0.05, 0.3, d.y); col += vec3(st) * stars; }
                    gl_FragColor = vec4(col, 1.0);
                }`
        });
        const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat);
        m.renderOrder = -10; m.frustumCulled = false;
        return m;
    }

    /* ---------- terreno ---------- */
    const CH_W = 560, SEG_X = 56, SEG_Z = 16;
    function makeChunk() {
        let g = new THREE.PlaneGeometry(CH_W, CFG.CHUNK_LEN, SEG_X, SEG_Z);
        g.rotateX(-Math.PI / 2);
        g = g.toNonIndexed();
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
        const base = Float32Array.from(g.attributes.position.array);
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
        const mesh = new THREE.Mesh(g, mat);
        mesh.receiveShadow = true;

        // árboles
        const TREE_N = 70;
        const foliageGeo = new THREE.ConeGeometry(2.2, 6, 6); foliageGeo.translate(0, 5.5, 0);
        const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.6, 5); trunkGeo.translate(0, 1.3, 0);
        const fMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, flatShading: true, roughness: 0.9 });
        const tMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, flatShading: true, roughness: 0.9 });
        const foliage = new THREE.InstancedMesh(foliageGeo, fMat, TREE_N);
        const trunks = new THREE.InstancedMesh(trunkGeo, tMat, TREE_N);
        foliage.castShadow = trunks.castShadow = true;
        mesh.add(foliage, trunks);
        return { mesh, base, foliage, trunks, d0: 0, TREE_N };
    }

    const dummy = new THREE.Object3D();
    function buildChunk(ch, d0) {
        ch.d0 = d0;
        const pos = ch.mesh.geometry.attributes.position, col = ch.mesh.geometry.attributes.color;
        const L = CFG.CHUNK_LEN;
        for (let i = 0; i < pos.count; i++) {
            const x = ch.base[i * 3], lz = ch.base[i * 3 + 2];
            const D = d0 + L / 2 - lz;
            pos.array[i * 3 + 1] = heightAt(x, D);
        }
        // color por triángulo (low-poly)
        const c = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color();
        for (let i = 0; i < pos.count; i += 3) {
            const y = (pos.array[i * 3 + 1] + pos.array[i * 3 + 4] + pos.array[i * 3 + 7]) / 3;
            const lz = (ch.base[i * 3 + 2] + ch.base[i * 3 + 5] + ch.base[i * 3 + 8]) / 3;
            const xm = (ch.base[i * 3] + ch.base[i * 3 + 3] + ch.base[i * 3 + 6]) / 3;
            const D = d0 + L / 2 - lz;
            const m = biomeMix(D * CFG.METERS_PER_UNIT);
            const pickCol = (bio, out) => {
                const gcol = bio.ground;
                if (y < 0.4) out.copy(gcol[2]).lerp(gcol[0], 0.5);         // orilla
                else if (y < 9) out.copy(gcol[0]).lerp(gcol[1], U.smooth(2, 9, y));
                else if (y < 45) out.copy(gcol[1]).lerp(gcol[2], U.smooth(9, 30, y));
                else out.copy(gcol[2]).lerp(gcol[3], U.smooth(45, 70, y));
                return out;
            };
            pickCol(m.a, cA); pickCol(m.b, cB); c.copy(cA).lerp(cB, m.t);
            const j = (hash(Math.floor(xm * 3), Math.floor(D * 3)) - 0.5) * 0.08;
            c.offsetHSL(0, 0, j);
            for (let k = 0; k < 3; k++) { col.array[(i + k) * 3] = c.r; col.array[(i + k) * 3 + 1] = c.g; col.array[(i + k) * 3 + 2] = c.b; }
        }
        pos.needsUpdate = true; col.needsUpdate = true;
        ch.mesh.geometry.computeVertexNormals();
        ch.mesh.geometry.computeBoundingSphere();

        // árboles
        const m = biomeMix((d0 + L / 2) * CFG.METERS_PER_UNIT);
        const bio = m.t > 0.5 ? m.b : m.a;
        ch.foliage.material.color.copy(bio.tree); ch.trunks.material.color.copy(bio.trunk);
        const count = Math.floor(ch.TREE_N * bio.treeDensity);
        for (let i = 0; i < ch.TREE_N; i++) {
            if (i < count) {
                const side = Math.random() < 0.5 ? -1 : 1;
                const x = side * U.rand(18, 135);
                const lz = U.rand(-L / 2, L / 2);
                const y = heightAt(x, d0 + L / 2 - lz);
                const s = U.rand(0.7, 1.5);
                dummy.position.set(x, y - 0.2, lz); dummy.scale.set(s, s * U.rand(0.85, 1.3), s); dummy.rotation.set(0, Math.random() * 6, 0);
            } else { dummy.position.set(0, -999, 0); dummy.scale.set(0.001, 0.001, 0.001); }
            dummy.updateMatrix();
            ch.foliage.setMatrixAt(i, dummy.matrix); ch.trunks.setMatrixAt(i, dummy.matrix);
        }
        ch.foliage.instanceMatrix.needsUpdate = true; ch.trunks.instanceMatrix.needsUpdate = true;
    }

    /* ---------- nubes ---------- */
    function makeCloud() {
        const g = new THREE.Group();
        const n = 4 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) {
            const r = U.rand(3, 7);
            const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
            p.position.set(U.rand(-9, 9), U.rand(-1.5, 2.5), U.rand(-5, 5));
            p.scale.y = 0.7;
            g.add(p);
        }
        return { group: g, D: 0, x: 0, y: 0 };
    }
    function placeCloud(c, D) {
        c.D = D;
        const high = Math.random() < 0.45;
        c.y = high ? U.rand(CFG.MAX_Y + 10, CFG.MAX_Y + 60) : U.rand(14, CFG.MAX_Y - 12);
        c.x = high ? U.rand(-260, 260) : (Math.random() < 0.5 ? -1 : 1) * U.rand(65, 230);
        const s = U.rand(0.8, 2.0); c.group.scale.set(s, s, s);
    }

    /* ---------- tormenta (techo) ---------- */
    function makeStormTexture() {
        const cv = document.createElement('canvas'); cv.width = cv.height = 256;
        const ctx = cv.getContext('2d');
        const img = ctx.createImageData(256, 256);
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
            const n = fbm(x / 32, y / 32) * 0.7 + fbm(x / 9 + 50, y / 9) * 0.3;
            const i = (y * 256 + x) * 4;
            const v = Math.floor(40 + n * 90);
            img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v + 12; img.data[i + 3] = Math.floor(120 + n * 135);
        }
        ctx.putImageData(img, 0, 0);
        const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 8);
        return t;
    }

    /* ---------- init ---------- */
    function init(sc) {
        scene = sc;
        scene.fog = new THREE.Fog(0xbfe6ff, 160, 760);
        sky = makeSky(); scene.add(sky);

        hemi = new THREE.HemisphereLight(0xd8efff, 0x4b7a3a, 0.75); scene.add(hemi);
        sun = new THREE.DirectionalLight(0xfff4d6, 1.15);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        const sc2 = sun.shadow.camera; sc2.left = -70; sc2.right = 70; sc2.top = 70; sc2.bottom = -70; sc2.near = 1; sc2.far = 400;
        sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.4;
        scene.add(sun, sun.target);

        for (let i = 0; i < CFG.CHUNKS; i++) { const ch = makeChunk(); scene.add(ch.mesh); terrainChunks.push(ch); }

        water = new THREE.Mesh(new THREE.PlaneGeometry(60, 2400), new THREE.MeshStandardMaterial({ color: 0x2e8fd8, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.88 }));
        water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.receiveShadow = true;
        scene.add(water);

        cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, metalness: 0, transparent: true, opacity: 0.93 });
        for (let i = 0; i < 34; i++) { const c = makeCloud(); scene.add(c.group); clouds.push(c); }

        stormTex = makeStormTexture();
        storm = new THREE.Mesh(new THREE.PlaneGeometry(900, 1400), new THREE.MeshBasicMaterial({ map: stormTex, color: 0x5a5f78, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, fog: false }));
        storm.rotation.x = Math.PI / 2; storm.position.y = CFG.MAX_Y + 4;
        scene.add(storm);

        reset(0);
    }

    function reset(T) {
        terrainChunks.forEach((ch, i) => buildChunk(ch, T - CFG.CHUNK_LEN + i * CFG.CHUNK_LEN));
        clouds.forEach((c) => placeCloud(c, T + U.rand(-60, 900)));
    }

    function setShadows(on) {
        shadowsOn = on; sun.castShadow = on;
    }

    let flash = 0;
    function lightning() { flash = 1; }

    /* ---------- update por frame ---------- */
    function update(T, px, py, camera, dt, time) {
        const meters = T * CFG.METERS_PER_UNIT;
        const m = biomeMix(meters);

        // colores
        const u = sky.material.uniforms;
        mixC(m, 'skyTop', u.top.value); mixC(m, 'skyBottom', u.bottom.value); mixC(m, 'sun', u.sunCol.value);
        u.stars.value = (m.a.name === 'NOCHE' ? 1 - m.t : 0) + (m.b.name === 'NOCHE' ? m.t : 0);
        mixC(m, 'fog', scene.fog.color);
        mixC(m, 'hemiSky', hemi.color); mixC(m, 'hemiGround', hemi.groundColor);
        mixC(m, 'sun', sun.color); sun.intensity = mixN(m, 'sunInt') + flash * 2.5;
        mixC(m, 'water', water.material.color); mixC(m, 'waterEm', water.material.emissive);
        mixC(m, 'cloud', cloudMat.color);
        if (flash > 0) flash = Math.max(0, flash - dt * 5);
        storm.material.color.setRGB(0.5 + flash, 0.52 + flash, 0.62 + flash);
        storm.material.opacity = 0.3 + U.smooth(CFG.MAX_Y - 30, CFG.MAX_Y, py) * 0.55;

        sky.position.copy(camera.position);

        // sol y sombras siguen al avión
        sun.position.set(px + 60, py + 140, 50);
        sun.target.position.set(px, py - 10, -10);

        // terreno
        const L = CFG.CHUNK_LEN;
        for (const ch of terrainChunks) {
            if (ch.d0 + L < T - 80) buildChunk(ch, ch.d0 + CFG.CHUNKS * L);
            ch.mesh.position.z = T - (ch.d0 + L / 2);
        }
        water.position.z = -600;

        // nubes
        for (const c of clouds) {
            if (c.D < T - 60) placeCloud(c, T + U.rand(820, 1000));
            c.group.position.set(c.x, c.y, T - c.D);
        }

        // tormenta
        storm.position.x = px * 0.5;
        storm.position.z = -500;
        stormTex.offset.y = (T * 0.0055) % 1; // se desplaza con el avance
        stormTex.offset.x = (time * 0.004) % 1;

        return m;
    }

    return { init, reset, update, groundHeight, heightAt, biomeMix, biomeIndex, setShadows, lightning, WATER_Y, get sun() { return sun; } };
})();
