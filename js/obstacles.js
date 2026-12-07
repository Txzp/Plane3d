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
    function pillar(D, x, tall) {
        const r = U.rand(4, 6.5);
        const gy = World.heightAt(x, D) - 2;
        const top = tall ? CFG.MAX_Y + 15 : U.rand(18, CFG.MAX_Y - 18);
        const h = top - gy;
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: biomeRockColor(D), flatShading: true, roughness: 0.95 });
        const geo = new THREE.CylinderGeometry(r * 0.75, r * 1.15, h, 7, 4);
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) { const k = 1 + (Math.random() - 0.5) * 0.25; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat); m.position.y = gy + h / 2; g.add(m);
        if (!tall) {
            const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.95, 0), mat); cap.position.y = top; cap.scale.y = 0.55; g.add(cap);
        }
        shadowAll(g);
        return add({ kind: 'pillar', hazard: true, obj: g, D, x, y: 0, depth: r + 2,
            sdf(q) { return sdCylY(q, x, this.obj.position.z, r * 0.95, -50, top + (tall ? 0 : r * 0.4)); } });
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
        const dir = Math.random() < 0.5 ? 1 : -1; // 1 = viene desde la izquierda
        const vx = 95 * dir;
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

    /* ---------- GENERADOR DE PATRONES ---------- */
    function laneX() { return U.rand(-CFG.BOUND_X + 8, CFG.BOUND_X - 8); }
    function laneY() { return U.rand(12, CFG.MAX_Y - 14); }

    function spawnPattern(D, T, diff, ctx) {
        const r = Math.random();
        const w = [
            ['coins', 0.20 - diff * 0.06], ['rings', 0.10], ['pillars', 0.16], ['rocks', 0.14 + diff * 0.04], ['laser', 0.08 + diff * 0.06],
            ['turbine', 0.10], ['balloons', 0.09], ['mines', 0.04 + diff * 0.07], ['arch', 0.07]
        ];
        let tot = w.reduce((s, x) => s + x[1], 0), acc = 0, pick = 'coins';
        for (const [k, v] of w) { acc += v / tot; if (r < acc) { pick = k; break; } }
        if (pick === lastHazardKind && pick !== 'coins') pick = 'coins';
        lastHazardKind = pick;

        switch (pick) {
            case 'coins': {
                const f = U.pick([coinLine, coinArc, coinWave, coinHelix]);
                f(D, U.rand(-CFG.BOUND_X + 14, CFG.BOUND_X - 14), laneY());
                if (diff > 0.2 && Math.random() < 0.5) floatRock(D + 35, laneX(), laneY());
                break;
            }
            case 'rings': {
                const n = 3 + Math.floor(Math.random() * 3);
                let x = U.rand(-30, 30), y = laneY();
                for (let i = 0; i < n; i++) { ring(D + i * 26, x, y); x = U.clamp(x + U.rand(-10, 10), -38, 38); y = U.clamp(y + U.rand(-6, 6), 14, CFG.MAX_Y - 14); }
                break;
            }
            case 'pillars': {
                const n = 2 + Math.floor(diff * 3 + Math.random() * 2);
                for (let i = 0; i < n; i++) pillar(D + i * U.rand(14, 22), laneX(), Math.random() < 0.35 + diff * 0.2);
                break;
            }
            case 'rocks': {
                const n = 2 + Math.floor(diff * 4 + Math.random() * 2);
                for (let i = 0; i < n; i++) floatRock(D + i * U.rand(10, 18), laneX(), laneY());
                break;
            }
            case 'laser': {
                const e = laserGate(D, Math.random() < 0.3 + diff * 0.4);
                if (e.beams.length === 2) coinLine(D - 30, U.rand(-20, 20), e.y0, 4, 7);
                break;
            }
            case 'turbine': {
                const n = 1 + Math.floor(Math.random() * (1 + diff * 2));
                for (let i = 0; i < n; i++) turbine(D + i * 30, U.rand(-CFG.BOUND_X + 12, CFG.BOUND_X - 12));
                break;
            }
            case 'balloons': {
                const n = 2 + Math.floor(Math.random() * (2 + diff * 2));
                for (let i = 0; i < n; i++) balloon(D + i * U.rand(12, 20), laneX(), U.rand(16, CFG.MAX_Y - 14));
                break;
            }
            case 'mines': {
                const e = mineBarrier(D);
                coinLine(D - 28, e.safe.x, e.safe.y, 3, 8);
                break;
            }
            case 'arch': {
                const e = arch(D, U.rand(-26, 26));
                coinLine(D - 20, e.safe.x, e.safe.y, 5, 8);
                break;
            }
        }
    }

    /* ---------- API ---------- */
    let crossTimer = 0;
    function init(sc) { scene = sc; }
    function reset(T) {
        list.forEach((e) => scene.remove(e.obj)); list.length = 0;
        nextD = T + 260; crossTimer = 0; lastHazardKind = '';
    }

    // ctx = { T, forward, speed, px, py, dt, time, meters }
    function update(ctx, spawning = true) {
        const diff = U.clamp(ctx.meters / 7000, 0, 1);
        if (spawning) {
            while (nextD < ctx.T + CFG.SPAWN_AHEAD) {
                spawnPattern(nextD, ctx.T, diff, ctx);
                nextD += U.lerp(95, 55, diff) + U.rand(0, 30);
            }
            crossTimer += ctx.dt;
            if (ctx.meters > 400 && crossTimer > U.lerp(14, 7, diff)) {
                crossTimer = 0;
                crossingPlane(ctx.T + 360, ctx.T, ctx.speed, ctx.py);
            }
        }
        for (let i = list.length - 1; i >= 0; i--) {
            const e = list[i];
            const z = ctx.T - e.D;
            if (e.update) e.update(ctx.dt, ctx.time);
            if (e.kind === 'laser') e.beams.forEach((b, k) => (b.position.y = e.beamY(k, ctx.time)));
            let y = e.y;
            if (e.kind === 'coin') { e.spin += ctx.dt * 3; e.obj.rotation.y = e.spin; y = e.baseY + Math.sin(ctx.time * 3 + e.D) * 0.4; }
            if (e.kind === 'ring') { e.obj.rotation.z += ctx.dt * 0.6; }
            if (e.kind === 'rock') { y = e.baseY + Math.sin(ctx.time * 0.9 + e.bob) * 1.5; e.obj.rotation.y += e.rot * ctx.dt; e.obj.rotation.x += e.rot * 0.5 * ctx.dt; }
            if (e.kind === 'balloon') { y = e.baseY + Math.sin(ctx.time * 0.5 + e.bob) * e.amp; }
            e.obj.position.set(e.fixedX ? (e.kind === 'arch' ? e.x : 0) : e.x, (e.kind === 'pillar' || e.kind === 'turbine' || e.kind === 'arch' || e.kind === 'laser' || e.kind === 'mines') ? 0 : y, z);
            if (e.kind === 'cross') e.obj.position.y = e.y;
            if (z > 60 || e.dead) { scene.remove(e.obj); list.splice(i, 1); }
        }
    }

    return { init, reset, update, list, sdfCheckRadius: 1 };
})();
