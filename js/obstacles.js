/* =========================================================================
   OBSTACLES — obstáculos, monedas, anillos y aviones cruzados
   Cada entidad tiene una distancia absoluta D y una función sdf(p)
   (distancia a la superficie, <0 = dentro) para colisiones precisas.
   ========================================================================= */
const Obstacles = (() => {
    let scene;
    const list = [];
    let nextD = 0, lastHazardKind = '';
    const V = THREE.Vector3;
    const tv = new V(), ta = new V(), tb = new V();

    /* ---------- SDF ---------- */
    const sdSphere = (p, c, r) => p.distanceTo(c) - r;
    function sdCylY(p, cx, cz, r, y0, y1) {
        const dx = Math.hypot(p.x - cx, p.z - cz) - r;
        const dy = Math.max(y0 - p.y, p.y - y1);
        const ox = Math.max(dx, 0), oy = Math.max(dy, 0);
        return Math.min(Math.max(dx, dy), 0) + Math.hypot(ox, oy);
    }
    function sdCapsule(p, a, b, r) {
        ta.subVectors(p, a); tb.subVectors(b, a);
        const h = U.clamp(ta.dot(tb) / tb.dot(tb), 0, 1);
        return ta.sub(tb.multiplyScalar(h)).length() - r;
    }
    function sdBox(p, c, hx, hy, hz) {
        const qx = Math.abs(p.x - c.x) - hx, qy = Math.abs(p.y - c.y) - hy, qz = Math.abs(p.z - c.z) - hz;
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
    }

    /* ---------- materiales compartidos ---------- */
    const M = {
        coin: new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.35, roughness: 0.3, emissive: 0xb07000, emissiveIntensity: 0.55 }),
        ring: new THREE.MeshStandardMaterial({ color: 0xffd34d, metalness: 0.35, roughness: 0.25, emissive: 0xffa000, emissiveIntensity: 0.55 }),
        laser: new THREE.MeshBasicMaterial({ color: 0xff2040 }),
        laserGlow: new THREE.MeshBasicMaterial({ color: 0xff3050, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
        pylon: new THREE.MeshStandardMaterial({ color: 0x2b3240, metalness: 0.6, roughness: 0.4 }),
        pylonLight: new THREE.MeshBasicMaterial({ color: 0xff3050 }),
        white: new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.5, metalness: 0.2 }),
        mine: new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.7, roughness: 0.35 }),
        mineLight: new THREE.MeshBasicMaterial({ color: 0xff2020 }),
        basket: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 }),
        rope: new THREE.LineBasicMaterial({ color: 0x3a2a1a })
    };
    const coinGeo = new THREE.CylinderGeometry(1.6, 1.6, 0.35, 20); coinGeo.rotateX(Math.PI / 2);
    const coinInner = new THREE.CylinderGeometry(1.05, 1.05, 0.45, 20); coinInner.rotateX(Math.PI / 2);
    const coinInnerMat = new THREE.MeshStandardMaterial({ color: 0xfff0a8, metalness: 0.3, roughness: 0.3, emissive: 0xc08a00, emissiveIntensity: 0.6 });

    function biomeRockColor(D) {
        const m = World.biomeMix(D * CFG.METERS_PER_UNIT);
        return (m.t > 0.5 ? m.b : m.a).rock;
    }
    function shadowAll(o) { o.traverse((c) => { if (c.isMesh && c.material.blending !== THREE.AdditiveBlending) { c.castShadow = true; c.receiveShadow = true; } }); }

    /* ---------- registro ---------- */
    function add(e) {
        e.obj.position.z = 9999;
        scene.add(e.obj);
        e.minDist = Infinity; e.credited = false;
        list.push(e);
        return e;
    }

    /* ---------- MONEDAS ---------- */
    function coin(D, x, y) {
        const g = new THREE.Group();
        const a = new THREE.Mesh(coinGeo, M.coin), b = new THREE.Mesh(coinInner, coinInnerMat);
        g.add(a, b); a.castShadow = true;
        return add({ kind: 'coin', obj: g, D, x, y, baseY: y, spin: U.rand(0, 6) });
    }
    function coinLine(D, x, y, n = 6, step = 9) { for (let i = 0; i < n; i++) coin(D + i * step, x, y); }
    function coinArc(D, x, y, n = 7, step = 8, amp = 7) { for (let i = 0; i < n; i++) coin(D + i * step, x, y + Math.sin((i / (n - 1)) * Math.PI) * amp); }
    function coinWave(D, x, y, n = 8, step = 8, amp = 12) { for (let i = 0; i < n; i++) coin(D + i * step, x + Math.sin(i * 0.8) * amp, y); }
    function coinHelix(D, x, y, n = 10, step = 6, r = 5) { for (let i = 0; i < n; i++) coin(D + i * step, x + Math.cos(i * 0.7) * r, y + Math.sin(i * 0.7) * r); }

    /* ---------- ANILLO (bonus, no mata) ---------- */
    function ring(D, x, y) {
        const g = new THREE.Group();
        const t = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.55, 12, 40), M.ring);
        const glow = new THREE.Mesh(new THREE.TorusGeometry(6.2, 1.3, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
        g.add(t, glow); t.castShadow = true;
        return add({ kind: 'ring', obj: g, D, x, y, r: 6.2, passed: false });
    }

    /* ---------- PILAR DE ROCA ---------- */
    function biomeAt(D) { const m = World.biomeMix(D * CFG.METERS_PER_UNIT); return m.t > 0.5 ? m.b : m.a; }
    function pillar(D, x, tall) {
        const bio = biomeAt(D);
        const gy = World.heightAt(x, D) - 2;
        const top = tall ? CFG.MAX_Y + 15 : U.rand(18, CFG.MAX_Y - 18);
        const h = top - gy;
        const g = new THREE.Group();
        // city → skyscraper
        if (bio.city || (bio.grid && Math.random() < 0.6)) {
            const w = U.rand(8, 13), d = U.rand(8, 13);
            const tex = World.windowTex();
            const mat = new THREE.MeshStandardMaterial({ color: bio.grid ? 0x1a1030 : U.pick([0x8a90a0, 0x6a7a8a, 0xa0a4b0, 0x5a6070]), map: tex, emissiveMap: tex, emissive: bio.grid ? 0xff4fd8 : 0xffd27a, emissiveIntensity: 0.7, roughness: 0.5, metalness: 0.3 });
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = gy + h / 2; g.add(m);
            const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 3, d * 0.6), mat); roof.position.y = top + 1.5; g.add(roof);
            const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6), M.pylon); ant.position.y = top + 6; g.add(ant);
            const bl = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), M.pylonLight); bl.position.y = top + 9; g.add(bl);
            shadowAll(g);
            const c = new V();
            return add({ kind: 'pillar', hazard: true, obj: g, D, x, y: 0, depth: Math.max(w, d) / 2 + 2,
                sdf(q) { c.set(x, gy + h / 2 + 1.5, this.obj.position.z); return sdBox(q, c, w / 2, h / 2 + 1.5, d / 2); } });
        }
        const crystal = bio.style === 'spiky';
        const cactus = bio.style === 'dunes';
        const r = crystal ? U.rand(4.5, 7) : U.rand(4, 6.5);
        let mat;
        if (crystal) mat = new THREE.MeshStandardMaterial({ color: bio.grid ? 0x7a5cff : 0x9fe4ff, emissive: bio.grid ? 0x5a1aff : 0x1a6a9a, emissiveIntensity: 0.6, flatShading: true, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.92 });
        else if (cactus) mat = new THREE.MeshStandardMaterial({ color: 0x4a9a3a, flatShading: true, roughness: 0.8 });
        else mat = new THREE.MeshStandardMaterial({ color: bio.rock, flatShading: true, roughness: 0.95 });
        const geo = crystal ? new THREE.CylinderGeometry(r * 0.15, r * 1.2, h, 6, 3) : new THREE.CylinderGeometry(r * (cactus ? 0.9 : 0.75), r * (cactus ? 0.95 : 1.15), h, cactus ? 10 : 7, 4);
        const p = geo.attributes.position;
        if (!cactus) for (let i = 0; i < p.count; i++) { const k = 1 + (Math.random() - 0.5) * 0.25; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat); m.position.y = gy + h / 2; g.add(m);
        if (cactus && !tall) {
            [-1, 1].forEach((sd) => {
                const ay = gy + h * U.rand(0.4, 0.7);
                const arm = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, r * 2.2, 8), mat); arm.rotation.z = Math.PI / 2; arm.position.set(sd * r * 1.3, ay, 0); g.add(arm);
                const up = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.45, r * 2.4, 8), mat); up.position.set(sd * r * 2.3, ay + r * 1.1, 0); g.add(up);
            });
        }
        if (!tall && !crystal) {
            const cap = new THREE.Mesh(cactus ? new THREE.SphereGeometry(r * 0.9, 10, 8) : new THREE.DodecahedronGeometry(r * 0.95, 0), mat); cap.position.y = top; cap.scale.y = cactus ? 0.6 : 0.55; g.add(cap);
        }
        shadowAll(g);
        const armY = [];
        g.children.forEach((c) => { if (c.geometry && c.geometry.parameters && c.rotation.z) armY.push(c.position.y); });
        const A = new V(), B = new V();
        return add({ kind: 'pillar', hazard: true, obj: g, D, x, y: 0, depth: cactus ? r * 3 + 2 : r + 2,
            sdf(q) {
                const z = this.obj.position.z;
                if (crystal) { const rr = r * 1.2 * (1 - U.clamp((q.y - gy) / h, 0, 1)) + r * 0.15; return sdCylY(q, x, z, rr * 0.9, -50, top); }
                let d = sdCylY(q, x, z, r * 0.95, -50, top + (tall ? 0 : r * 0.4));
                for (const ay of armY) { A.set(x - r * 2.3, ay, z); B.set(x + r * 2.3, ay, z); d = Math.min(d, sdCapsule(q, A, B, r * 0.45)); }
                if (cactus && armY.length) [-1, 1].forEach((sd, i) => { A.set(x + sd * r * 2.3, armY[i], z); B.set(x + sd * r * 2.3, armY[i] + r * 2.3, z); d = Math.min(d, sdCapsule(q, A, B, r * 0.45)); });
                return d;
            } });
    }

    /* ---------- ARCO (pasar por debajo) ---------- */
    function arch(D, cx) {
        const half = U.rand(13, 17), top = U.rand(26, 38), r = 4;
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: biomeRockColor(D), flatShading: true, roughness: 0.95 });
        const parts = [];
        [-1, 1].forEach((s) => {
            const x = cx + s * half, gy = World.heightAt(x, D) - 2, h = top - gy + 2;
            const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 1.2, h, 7), mat); m.position.set(s * half, gy + h / 2, 0); g.add(m);
            parts.push({ x, top: top + 2 });
        });
        const slabH = 6;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + r * 2.5, slabH, r * 2.2, 6, 2, 2), mat);
        const sp = slab.geometry.attributes.position;
        for (let i = 0; i < sp.count; i++) sp.setY(i, sp.getY(i) + (Math.random() - 0.5) * 1.2);
        slab.geometry.computeVertexNormals();
        slab.position.y = top + slabH / 2; g.add(slab);
        shadowAll(g);
        g.position.x = cx;
        const sc = new V(cx, top + slabH / 2, 0);
        return add({ kind: 'arch', hazard: true, obj: g, D, x: cx, y: 0, depth: r + 2, fixedX: true,
            sdf(q) { const z = this.obj.position.z; sc.z = z; return Math.min(sdCylY(q, parts[0].x, z, r, -50, top + 2), sdCylY(q, parts[1].x, z, r, -50, top + 2), sdBox(q, sc, half + r * 1.25, slabH / 2 + 0.4, r * 1.1)); },
            safe: { x: cx, y: top * 0.5 } });
    }

    /* ---------- ROCA FLOTANTE ---------- */
    function floatRock(D, x, y) {
        const r = U.rand(3.5, 6.5);
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: biomeRockColor(D), flatShading: true, roughness: 0.9 });
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
        const p = m.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const k = 1 + (Math.random() - 0.5) * 0.3; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); }
        m.geometry.computeVertexNormals();
        g.add(m);
        for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.22, 0), mat); s.position.set(U.rand(-r, r) * 1.4, U.rand(-r, r), U.rand(-r, r) * 1.4); g.add(s); }
        shadowAll(g);
        const c = new V();
        return add({ kind: 'rock', hazard: true, obj: g, D, x, y, baseY: y, depth: r + 3, bob: U.rand(0, 6), rot: U.rand(-0.6, 0.6),
            sdf(q) { c.set(this.x, this.obj.position.y, this.obj.position.z); return sdSphere(q, c, r * 0.92); } });
    }

    /* ---------- PUERTA LÁSER (1 rayo o 2 con hueco) ---------- */
    function laserGate(D, double) {
        const g = new THREE.Group();
        const W = CFG.BOUND_X + 6;
        [-1, 1].forEach((s) => {
            const gy = World.heightAt(s * W, D);
            const h = CFG.MAX_Y + 6 - gy;
            const p = new THREE.Mesh(new THREE.BoxGeometry(2.4, h, 2.4), M.pylon); p.position.set(s * W, gy + h / 2, 0); g.add(p);
            for (let k = 0; k < 6; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 2.6), M.pylonLight); l.position.set(s * W, gy + 6 + k * 10, 0); g.add(l); }
        });
        const beams = [];
        const mkBeam = () => {
            const b = new THREE.Group();
            const core = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, W * 2, 10), M.laser); core.rotation.z = Math.PI / 2;
            const glow = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, W * 2, 12, 1, true), M.laserGlow); glow.rotation.z = Math.PI / 2;
            b.add(core, glow); g.add(b); return b;
        };
        let y0, gap = 0;
        if (double) { gap = U.rand(13, 17); y0 = U.rand(16 + gap / 2, CFG.MAX_Y - 10 - gap / 2); beams.push(mkBeam(), mkBeam()); }
        else { y0 = U.rand(16, CFG.MAX_Y - 16); beams.push(mkBeam()); }
        shadowAll(g);
        const A = new V(), B = new V();
        const e = add({ kind: 'laser', hazard: true, obj: g, D, x: 0, y: 0, depth: 3, fixedX: true, y0, gap, amp: double ? U.rand(3, 7) : U.rand(6, 12), freq: U.rand(0.6, 1.1), ph: U.rand(0, 6), beams,
            beamY(i, t) { const c = this.y0 + Math.sin(t * this.freq + this.ph) * this.amp; return this.beams.length === 2 ? c + (i === 0 ? -this.gap / 2 : this.gap / 2) : c; },
            sdf(q) {
                let d = Infinity;
                for (let i = 0; i < this.beams.length; i++) {
                    const y = this.beams[i].position.y;
                    A.set(-W, y, this.obj.position.z); B.set(W, y, this.obj.position.z);
                    d = Math.min(d, sdCapsule(q, A, B, 0.6));
                }
                return d;
            } });
        e.safe = { x: 0, y: y0 };
        return e;
    }

    /* ---------- AEROGENERADOR ---------- */
    function turbine(D, x) {
        const H = U.rand(24, 42), L = U.rand(13, 18);
        const gy = World.heightAt(x, D) - 1;
        const g = new THREE.Group();
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, H - gy, 10), M.white); tower.position.y = gy + (H - gy) / 2; g.add(tower);
        const nac = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 4.5), M.white); nac.position.set(0, H, 0.5); g.add(nac);
        const rotor = new THREE.Group(); rotor.position.set(0, H, -2.0); g.add(rotor);
        const hub = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10), M.white); hub.scale.z = 1.4; rotor.add(hub);
        const redTip = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.5 });
        for (let i = 0; i < 3; i++) {
            const arm = new THREE.Group(); arm.rotation.z = (i / 3) * Math.PI * 2;
            const bl = new THREE.Mesh(new THREE.BoxGeometry(1.4, L, 0.3), M.white); bl.position.y = L / 2 + 0.8; bl.rotation.y = 0.25;
            const tip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2, 0.32), redTip); tip.position.y = L - 0.2; arm.add(bl, tip);
            rotor.add(arm);
        }
        shadowAll(g);
        const hubW = new V(), tip = new V();
        return add({ kind: 'turbine', hazard: true, obj: g, D, x, y: 0, depth: 4, rotor, L, H, spd: U.rand(0.7, 1.4) * (Math.random() < 0.5 ? -1 : 1),
            update(dt) { this.rotor.rotation.z += this.spd * dt; },
            sdf(q) {
                const z = this.obj.position.z;
                let d = sdCylY(q, this.x, z, 1.4, -50, this.H);
                hubW.set(this.x, this.H, z - 2.0);
                d = Math.min(d, sdSphere(q, hubW, 1.6));
                for (let i = 0; i < 3; i++) {
                    const a = this.rotor.rotation.z + (i / 3) * Math.PI * 2;
                    tip.set(this.x - Math.sin(a) * (this.L + 0.8), this.H + Math.cos(a) * (this.L + 0.8), z - 2.0);
                    d = Math.min(d, sdCapsule(q, hubW, tip, 0.8));
                }
                return d;
            } });
    }

    /* ---------- GLOBO AEROSTÁTICO ---------- */
    const balloonColors = [[0xe63946, 0xffd166], [0x118ab2, 0xf1faee], [0x06d6a0, 0x073b4c], [0xff7b00, 0x8338ec], [0xff006e, 0xffbe0b]];
    function balloon(D, x, y) {
        const g = new THREE.Group();
        const [c1, c2] = U.pick(balloonColors);
        const R = U.rand(5, 6.5);
        const pts = [];
        for (let i = 0; i <= 16; i++) { const t = i / 16; const a = -Math.PI / 2 + t * Math.PI; pts.push(new THREE.Vector2(Math.max(0.01, Math.cos(a) * R * (t < 0.35 ? 0.55 + t * 1.3 : 1)), Math.sin(a) * R * 1.15)); }
        const geo = new THREE.LatheGeometry(pts, 16);
        const colors = new Float32Array(geo.attributes.position.count * 3);
        const ca = new THREE.Color(c1), cb = new THREE.Color(c2);
        for (let i = 0; i < geo.attributes.position.count; i++) {
            const ang = Math.atan2(geo.attributes.position.getZ(i), geo.attributes.position.getX(i));
            const c = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) % 2 ? ca : cb;
            colors.set([c.r, c.g, c.b], i * 3);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const env = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true }));
        g.add(env);
        const basket = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.8), M.basket); basket.position.y = -R * 1.15 - 3.2; g.add(basket);
        const rg = new THREE.BufferGeometry().setFromPoints([
            new V(-0.8, -R * 1.15 - 2.5, -0.8), new V(-R * 0.4, -R * 0.95, -R * 0.4), new V(0.8, -R * 1.15 - 2.5, -0.8), new V(R * 0.4, -R * 0.95, -R * 0.4),
            new V(-0.8, -R * 1.15 - 2.5, 0.8), new V(-R * 0.4, -R * 0.95, R * 0.4), new V(0.8, -R * 1.15 - 2.5, 0.8), new V(R * 0.4, -R * 0.95, R * 0.4)]);
        g.add(new THREE.LineSegments(rg, M.rope));
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffa040 })); fl.position.y = -R * 1.15 - 1.8; g.add(fl);
        shadowAll(g);
        const c = new V(), cb2 = new V();
        return add({ kind: 'balloon', hazard: true, obj: g, D, x, y, baseY: y, depth: R + 3, bob: U.rand(0, 6), amp: U.rand(2, 6),
            sdf(q) {
                const oy = this.obj.position.y, z = this.obj.position.z;
                c.set(this.x, oy, z); cb2.set(this.x, oy - R * 1.15 - 3.2, z);
                return Math.min(sdSphere(q, c, R * 1.02), sdBox(q, cb2, 1.0, 0.8, 1.0), sdBox(q, tv.set(this.x, oy - R * 1.1, z), 0.3, 1.6, 0.3) + 0.3);
            } });
    }

    /* ---------- BARRERA DE MINAS (con hueco) ---------- */
    const spikeGeo = new THREE.ConeGeometry(0.35, 1.1, 6);
    function mineBarrier(D) {
        const g = new THREE.Group();
        const y = U.rand(14, CFG.MAX_Y - 14);
        const span = CFG.BOUND_X + 4, step = 8.5;
        const xs = [];
        for (let x = -span; x <= span + 0.1; x += step) xs.push(x);
        const gapIdx = 1 + Math.floor(Math.random() * (xs.length - 3));
        const mines = [];
        xs.forEach((x, i) => {
            if (i === gapIdx || i === gapIdx + 1) return;
            const m = new THREE.Group();
            m.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), M.mine));
            const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0]];
            dirs.forEach((d) => { const s = new THREE.Mesh(spikeGeo, M.mine); const dv = new V(...d).normalize(); s.position.copy(dv).multiplyScalar(1.9); s.quaternion.setFromUnitVectors(new V(0, 1, 0), dv); m.add(s); });
            const light = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), M.mineLight); light.position.y = 1.75; m.add(light);
            m.position.set(x, y, 0); g.add(m);
            mines.push({ m, x, ph: Math.random() * 6 });
        });
        // cadenas entre minas
        shadowAll(g);
        const c = new V();
        const gapX = (xs[gapIdx] + xs[gapIdx + 1]) / 2;
        return add({ kind: 'mines', hazard: true, obj: g, D, x: 0, y: 0, depth: 4, fixedX: true, mines, baseY: y,
            update(dt, t) { this.mines.forEach((k) => { k.m.position.y = this.baseY + Math.sin(t * 2 + k.ph) * 0.8; k.m.rotation.y += dt; }); M.mineLight.color.setHex(Math.sin(t * 10) > 0 ? 0xff2020 : 0x550000); },
            sdf(q) { let d = Infinity; const z = this.obj.position.z; for (const k of this.mines) { c.set(k.x, k.m.position.y, z); d = Math.min(d, sdSphere(q, c, 2.3)); } return d; },
            safe: { x: gapX, y } });
    }

    /* ---------- AVIÓN CRUZADO ---------- */
    const crossColors = [{ model: 'prop', color: 0xffffff, accent: 0xe63946 }, { model: 'prop', color: 0x2a9d8f, accent: 0xe9c46a }, { model: 'twin', color: 0xe9ecef, accent: 0x1d3557 }];
    function crossingPlane(D, T, speed, py) {
        const dir = Math.random() < 0.5 ? 1 : -1; // 1 = comes from the left
        const vx = 95 * (1 + curDiff * 0.45) * dir;
        const tHit = (D - T) / Math.max(speed, 50);
        const startX = -vx * tHit + U.rand(-6, 6);
        const spec = U.pick(crossColors);
        const pl = PlaneFactory.build(spec, true);
        const g = new THREE.Group(); g.add(pl.group);
        pl.group.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        pl.group.scale.setScalar(1.3);
        const y = U.clamp(py + U.rand(-4, 4), 10, CFG.MAX_Y - 10);
        const a = new V(), b = new V(), wa = new V(), wb = new V();
        return add({ kind: 'cross', hazard: true, obj: g, D, x: startX, y, depth: 7, vx, dir, props: pl.props, warned: false,
            update(dt) { this.x += this.vx * dt; this.props.forEach((p) => (p.rotation.z += dt * 40)); },
            sdf(q) {
                const z = this.obj.position.z, s = 1.3;
                a.set(this.x - 4 * s, this.y, z); b.set(this.x + 4 * s, this.y, z);
                wa.set(this.x, this.y, z - 5.6 * s); wb.set(this.x, this.y, z + 5.6 * s);
                return Math.min(sdCapsule(q, a, b, 1.1 * s), sdCapsule(q, wa, wb, 0.45 * s));
            } });
    }

    /* ---------- HEART (extra life — rare, in risky spots) ---------- */
    const heartShape = (() => {
        const sh = new THREE.Shape(); const k = 0.13;
        sh.moveTo(0, -12 * k); sh.bezierCurveTo(-2 * k, -9 * k, -14 * k, -4 * k, -13 * k, 4 * k);
        sh.bezierCurveTo(-12 * k, 11 * k, -3 * k, 12 * k, 0, 6 * k);
        sh.bezierCurveTo(3 * k, 12 * k, 12 * k, 11 * k, 13 * k, 4 * k);
        sh.bezierCurveTo(14 * k, -4 * k, 2 * k, -9 * k, 0, -12 * k);
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.3, bevelSegments: 3 });
        g.center(); return g;
    })();
    function heart(D, x, y) {
        const g = new THREE.Group();
        const h = new THREE.Mesh(heartShape, new THREE.MeshStandardMaterial({ color: 0xff2a55, emissive: 0xc0002a, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.3 }));
        const halo = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3a6a, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
        g.add(h, halo);
        return add({ kind: 'heart', obj: g, D, x, y, baseY: y });
    }

    /* ---------- BRIDGE (full width, go over or under) ---------- */
    function bridge(D) {
        const g = new THREE.Group();
        const y = U.rand(20, CFG.MAX_Y - 22), W = CFG.BOUND_X + 30, th = 3.2;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 2, th, 8), new THREE.MeshStandardMaterial({ color: 0x6a6f7a, roughness: 0.7, metalness: 0.3 }));
        deck.position.y = y; g.add(deck);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.6, 0.4), new THREE.MeshStandardMaterial({ color: 0xd94a3a })); rail.position.set(0, y + th / 2 + 0.6, 3.8); g.add(rail);
        const rail2 = rail.clone(); rail2.position.z = -3.8; g.add(rail2);
        [-1, 1].forEach((sd) => {
            const tx = sd * (CFG.BOUND_X + 8), gy = World.heightAt(tx, D);
            const tower = new THREE.Mesh(new THREE.BoxGeometry(4, CFG.MAX_Y + 20 - gy, 4), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }));
            tower.position.set(tx, gy + (CFG.MAX_Y + 20 - gy) / 2, 0); g.add(tower);
            const cg = new THREE.BufferGeometry().setFromPoints([new V(tx, CFG.MAX_Y + 18, 0), new V(0, y + 4, 0), new V(tx, CFG.MAX_Y + 10, 0), new V(tx * 0.5, y + 2, 0)]);
            g.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0x333333 })));
        });
        shadowAll(g);
        const c = new V();
        return add({ kind: 'bridge', hazard: true, obj: g, D, x: 0, y: 0, depth: 6, fixedX: true, deckY: y,
            sdf(q) { c.set(0, y, this.obj.position.z); return sdBox(q, c, W, th / 2 + 0.8, 4); } });
    }

    /* ---------- ROTOR GATE (giant spinning blades) ---------- */
    function rotorGate(D, diff) {
        const g = new THREE.Group();
        const cx = U.rand(-14, 14), cy = U.rand(26, CFG.MAX_Y - 24), R = U.rand(20, 26);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2, 16), M.pylon); hub.rotation.x = Math.PI / 2; hub.position.set(cx, cy, 0); g.add(hub);
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 10), M.pylonLight); light.position.set(cx, cy, -1.2); g.add(light);
        const rotor = new THREE.Group(); rotor.position.set(cx, cy, 0); g.add(rotor);
        const nb = diff > 0.7 ? 3 : 2;
        const bm = new THREE.MeshStandardMaterial({ color: 0xffb703, roughness: 0.5, metalness: 0.4, emissive: 0x331a00 });
        for (let i = 0; i < nb; i++) {
            const arm = new THREE.Group(); arm.rotation.z = (i / nb) * Math.PI * 2;
            const b = new THREE.Mesh(new THREE.BoxGeometry(R, 1.8, 1.2), bm); b.position.x = R / 2; arm.add(b);
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(R * 0.2, 1.85, 1.25), new THREE.MeshStandardMaterial({ color: 0x111111 })); stripe.position.x = R * 0.85; arm.add(stripe);
            rotor.add(arm);
        }
        const gy = World.heightAt(cx, D);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.4, cy - gy, 8), M.pylon); pole.position.set(cx, gy + (cy - gy) / 2, 2); g.add(pole);
        shadowAll(g);
        const hubW = new V(), tip = new V();
        return add({ kind: 'rotor', hazard: true, obj: g, D, x: 0, y: 0, depth: 3, fixedX: true, rotor, nb, spd: (0.6 + diff * 0.7) * (Math.random() < 0.5 ? -1 : 1),
            update(dt) { this.rotor.rotation.z += this.spd * dt; },
            sdf(q) {
                const z = this.obj.position.z; hubW.set(cx, cy, z);
                let d = sdSphere(q, hubW, 2.4);
                d = Math.min(d, sdCylY(q, cx, z + 2, 1.4, -50, cy));
                for (let i = 0; i < this.nb; i++) {
                    const a = this.rotor.rotation.z + (i / this.nb) * Math.PI * 2;
                    tip.set(cx + Math.cos(a) * R, cy + Math.sin(a) * R, z);
                    d = Math.min(d, sdCapsule(q, hubW, tip, 1.0));
                }
                return d;
            } });
    }

    /* ---------- DRONES (swarm that sweeps sideways) ---------- */
    function drones(D, diff) {
        const n = 3 + Math.floor(diff * 4 + Math.random() * 2);
        const g = new THREE.Group(), list2 = [];
        const body = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.6, roughness: 0.35 });
        for (let i = 0; i < n; i++) {
            const d = new THREE.Group();
            d.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 2.0), body));
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), M.mineLight); eye.position.set(0, 0, -1.05); d.add(eye);
            const props = [];
            [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].forEach(([px, pz]) => {
                const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 1.2), body); arm.position.set(px * 0.6, 0, pz * 0.6); arm.lookAt(0, 0, 0); d.add(arm);
                const pr = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.05, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })); pr.position.set(px, 0.35, pz); d.add(pr);
            });
            g.add(d);
            list2.push({ m: d, ph: Math.random() * 6.28, y: U.rand(14, CFG.MAX_Y - 12), amp: U.rand(18, 40), sp: U.rand(0.8, 1.4) * (1 + diff * 0.6), dz: i * U.rand(5, 9), x: 0 });
        }
        shadowAll(g);
        const c = new V();
        return add({ kind: 'drones', hazard: true, obj: g, D, x: 0, y: 0, depth: n * 9 + 4, fixedX: true, ds: list2,
            update(dt, t) { this.ds.forEach((k) => { k.x = Math.sin(t * k.sp + k.ph) * k.amp; k.m.position.set(k.x, k.y + Math.sin(t * 3 + k.ph) * 1.2, -k.dz); k.m.rotation.y = Math.cos(t * k.sp + k.ph) * 0.4; }); },
            sdf(q) { let d = Infinity; const z = this.obj.position.z; for (const k of this.ds) { c.set(k.x, k.m.position.y, z - k.dz); d = Math.min(d, sdSphere(q, c, 1.9)); } return d; } });
    }

    /* ---------- METEORS (volcano: falling flaming rocks) ---------- */
    function meteor(D, x) {
        const g = new THREE.Group();
        const r = U.rand(2.5, 4);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), new THREE.MeshStandardMaterial({ color: 0x3a2018, emissive: 0xff3a00, emissiveIntensity: 0.7, flatShading: true }));
        g.add(rock);
        const gy = World.groundHeight(x, D);
        const mark = new THREE.Mesh(new THREE.RingGeometry(r * 1.2, r * 1.8, 24), new THREE.MeshBasicMaterial({ color: 0xff3a00, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
        mark.rotation.x = -Math.PI / 2; mark.position.set(x, gy + 0.3, 0);
        const c = new V();
        const e = add({ kind: 'meteor', hazard: true, obj: g, D, x, y: CFG.MAX_Y + 40, depth: r + 3, gy, falling: false, vy: 0, vx: U.rand(-8, 8), mark, done: false,
            update(dt) {
                if (!this.falling && this.obj.position.z > -320) { this.falling = true; this.vy = -U.rand(55, 75); }
                if (this.falling && !this.done) {
                    this.y += this.vy * dt; this.x += this.vx * dt;
                    this.obj.rotation.x += dt * 3; this.obj.rotation.y += dt * 2;
                    if (Math.random() < 0.8) Particles.emit(this.x, this.y + r, this.obj.position.z, U.rand(-2, 2), U.rand(4, 9), 0, U.pick([0xff6a00, 0xffa040, 0x553322]), U.rand(1.0, 2.0), 0.6, { drag: 1.5, grow: 1.2 });
                    if (this.y <= this.gy + r * 0.5) { this.done = true; this.y = this.gy + r * 0.5; Particles.burst(this.x, this.y, this.obj.position.z, 40, [0xff6a00, 0xffd080, 0x553322], 20, 1.8, 0.9, { drag: 2, grow: 1.5 }); }
                }
                this.mark.position.z = this.obj.position.z; this.mark.material.opacity = this.done ? 0 : 0.4 + Math.sin(Date.now() * 0.02) * 0.3;
            },
            sdf(q) { c.set(this.x, this.y, this.obj.position.z); return sdSphere(q, c, r * 0.95); } });
        scene.add(mark);
        e.extra = mark;
        return e;
    }

    /* ---------- PATTERN GENERATOR ---------- */
    const laneX = () => U.rand(-CFG.BOUND_X + 8, CFG.BOUND_X - 8);
    const laneY = () => U.rand(12, CFG.MAX_Y - 14);
    let lastKind = '', nextHeartM = 0, curDiff = 0;
    const heartState = { allowed: () => true };

    function pickWeighted(w) {
        const tot = w.reduce((s, x) => s + Math.max(0, x[1]), 0); let r = Math.random() * tot;
        for (const [k, v] of w) { r -= Math.max(0, v); if (r <= 0) return k; }
        return w[0][0];
    }

    function spawnPattern(D, T, diff, meters) {
        const bio = biomeAt(D);
        const w = [
            ['coins', 0.22 - diff * 0.1], ['rings', 0.10], ['pillars', 0.15], ['rocks', 0.12 + diff * 0.04], ['laser', 0.05 + diff * 0.06],
            ['turbine', 0.07], ['balloons', 0.07], ['mines', 0.03 + diff * 0.06], ['arch', 0.06], ['bridge', 0.04 + diff * 0.03],
            ['rotor', diff > 0.25 ? 0.04 + diff * 0.05 : 0], ['drones', diff > 0.15 ? 0.04 + diff * 0.06 : 0],
            ['meteors', bio.style === 'volcano' ? 0.18 : 0], ['towers', bio.city || bio.grid ? 0.2 : 0]
        ];
        let pick = pickWeighted(w);
        if (pick === lastKind && pick !== 'coins') pick = 'coins';
        lastKind = pick;
        const k = 1 + diff; // multiplier for counts

        switch (pick) {
            case 'coins': {
                U.pick([coinLine, coinArc, coinWave, coinHelix])(D, U.rand(-CFG.BOUND_X + 14, CFG.BOUND_X - 14), laneY());
                if (diff > 0.15) for (let i = 0; i < Math.floor(diff * 3); i++) floatRock(D + 20 + i * 18, laneX(), laneY());
                break;
            }
            case 'rings': {
                const n = 3 + Math.floor(Math.random() * 3);
                let x = U.rand(-30, 30), y = laneY();
                for (let i = 0; i < n; i++) { ring(D + i * 26, x, y); x = U.clamp(x + U.rand(-10, 10) * k, -38, 38); y = U.clamp(y + U.rand(-6, 6) * k, 14, CFG.MAX_Y - 14); }
                if (diff > 0.4) floatRock(D + n * 13, laneX(), laneY());
                break;
            }
            case 'pillars': { const n = 2 + Math.floor(diff * 4 + Math.random() * 2); for (let i = 0; i < n; i++) pillar(D + i * U.rand(13, 20), laneX(), Math.random() < 0.35 + diff * 0.2); break; }
            case 'towers': { const n = 3 + Math.floor(diff * 4 + Math.random() * 2); for (let i = 0; i < n; i++) pillar(D + i * U.rand(14, 22), laneX(), Math.random() < 0.5); break; }
            case 'rocks': { const n = 2 + Math.floor(diff * 5 + Math.random() * 2); for (let i = 0; i < n; i++) floatRock(D + i * U.rand(9, 16), laneX(), laneY()); break; }
            case 'laser': {
                const e = laserGate(D, Math.random() < 0.3 + diff * 0.45);
                e.freq *= 1 + diff * 0.7; e.amp *= 1 + diff * 0.4;
                if (e.beams.length === 2) coinLine(D - 30, U.rand(-20, 20), e.y0, 4, 7);
                break;
            }
            case 'turbine': { const n = 1 + Math.floor(Math.random() * (1 + diff * 3)); for (let i = 0; i < n; i++) { const t = turbine(D + i * 28, U.rand(-CFG.BOUND_X + 12, CFG.BOUND_X - 12)); t.spd *= 1 + diff * 0.8; } break; }
            case 'balloons': { const n = 2 + Math.floor(Math.random() * (2 + diff * 3)); for (let i = 0; i < n; i++) balloon(D + i * U.rand(11, 18), laneX(), U.rand(16, CFG.MAX_Y - 14)); break; }
            case 'mines': {
                const e = mineBarrier(D); coinLine(D - 28, e.safe.x, e.safe.y, 3, 8);
                if (diff > 0.6) mineBarrier(D + 45);
                break;
            }
            case 'arch': { const e = arch(D, U.rand(-26, 26)); coinLine(D - 20, e.safe.x, e.safe.y, 5, 8); break; }
            case 'bridge': { const e = bridge(D); coinLine(D - 30, U.rand(-25, 25), Math.random() < 0.5 ? e.deckY - 9 : e.deckY + 9, 4, 7); break; }
            case 'rotor': rotorGate(D, diff); break;
            case 'drones': drones(D, diff); break;
            case 'meteors': { const n = 2 + Math.floor(diff * 3); for (let i = 0; i < n; i++) meteor(D + i * U.rand(18, 30), laneX()); break; }
        }

        // rare hearts, always placed somewhere risky
        if (meters > nextHeartM && heartState.allowed() && pick !== 'coins' && Math.random() < 0.5) {
            nextHeartM = meters + U.rand(1600, 2800);
            const low = Math.random() < 0.5;
            const hx = U.rand(-CFG.BOUND_X + 6, CFG.BOUND_X - 6), hD = D + U.rand(25, 45);
            const hy = low ? World.groundHeight(hx, hD) + 3.2 : CFG.MAX_Y - 4.5;
            heart(hD, hx, hy);
            if (diff > 0.3) floatRock(hD + 18, hx + U.rand(-8, 8), hy + (low ? 8 : -8));
        }
    }

    /* ---------- API ---------- */
    let crossTimer = 0;
    function init(sc) { scene = sc; }
    function removeEnt(e) { scene.remove(e.obj); if (e.extra) scene.remove(e.extra); }
    function reset(T) {
        list.forEach(removeEnt); list.length = 0;
        nextD = T + 260; crossTimer = 0; lastKind = ''; nextHeartM = 1100 + Math.random() * 600;
    }

    // ctx = { T, forward, speed, px, py, dt, time, meters }
    function update(ctx, spawning = true) {
        const diff = difficulty(ctx.meters); curDiff = diff;
        if (spawning) {
            while (nextD < ctx.T + CFG.SPAWN_AHEAD) {
                spawnPattern(nextD, ctx.T, diff, ctx.meters + (nextD - ctx.T) * CFG.METERS_PER_UNIT);
                // at high difficulty, sometimes stack a second pattern close behind
                if (diff > 0.55 && Math.random() < (diff - 0.5) * 0.6) spawnPattern(nextD + 30, ctx.T, diff, ctx.meters);
                nextD += U.lerp(95, 42, Math.min(1, diff)) + U.rand(0, 30) * (1.2 - Math.min(1, diff) * 0.6);
            }
            crossTimer += ctx.dt;
            if (ctx.meters > 350 && crossTimer > U.lerp(14, 5, Math.min(1, diff))) {
                crossTimer = 0;
                const e = crossingPlane(ctx.T + 360, ctx.T, ctx.speed, ctx.py);
                if (diff > 0.8 && Math.random() < 0.5) crossingPlane(ctx.T + 420, ctx.T, ctx.speed, U.clamp(ctx.py + U.rand(-10, 10), 12, CFG.MAX_Y - 10));
            }
        }
        for (let i = list.length - 1; i >= 0; i--) {
            const e = list[i];
            const z = ctx.T - e.D;
            if (e.update) e.update(ctx.dt, ctx.time);
            if (e.kind === 'laser') e.beams.forEach((b, k) => (b.position.y = e.beamY(k, ctx.time)));
            let y = e.y;
            if (e.kind === 'coin') { e.spin += ctx.dt * 3; e.obj.rotation.y = e.spin; y = e.baseY + Math.sin(ctx.time * 3 + e.D) * 0.4; }
            if (e.kind === 'heart') { e.obj.rotation.y += ctx.dt * 2.2; y = e.baseY + Math.sin(ctx.time * 2.5) * 0.6; const s = 1 + Math.sin(ctx.time * 6) * 0.08; e.obj.children[0].scale.setScalar(s); }
            if (e.kind === 'ring') e.obj.rotation.z += ctx.dt * 0.6;
            if (e.kind === 'rock') { y = e.baseY + Math.sin(ctx.time * 0.9 + e.bob) * 1.5; e.obj.rotation.y += e.rot * ctx.dt; e.obj.rotation.x += e.rot * 0.5 * ctx.dt; }
            if (e.kind === 'balloon') y = e.baseY + Math.sin(ctx.time * 0.5 + e.bob) * e.amp;
            const grounded = ['pillar', 'turbine', 'arch', 'laser', 'mines', 'bridge', 'rotor', 'drones'].includes(e.kind);
            e.obj.position.set(e.fixedX ? (e.kind === 'arch' ? e.x : 0) : e.x, grounded ? 0 : y, z);
            if (z > 60 || e.dead) { removeEnt(e); list.splice(i, 1); }
        }
    }

    return { init, reset, update, list, heartState };
})();
