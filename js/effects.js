/* =========================================================================
   EFFECTS — partículas, estela tipo cinta (ribbon) y líneas de velocidad
   ========================================================================= */

/* ---------- PARTÍCULAS ---------- */
const Particles = (() => {
    const MAX = 1400;
    let geo, points, idx = 0;
    const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), size = new Float32Array(MAX), alpha = new Float32Array(MAX);
    const vel = new Float32Array(MAX * 3), life = new Float32Array(MAX), maxLife = new Float32Array(MAX), drag = new Float32Array(MAX), grav = new Float32Array(MAX), baseSize = new Float32Array(MAX), grow = new Float32Array(MAX);

    function init(scene) {
        geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
        geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
        const mat = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            uniforms: { scale: { value: window.innerHeight / 2 } },
            vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
                void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
            fragmentShader: `varying vec3 vC; varying float vA;
                void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC, a * vA); }`
        });
        points = new THREE.Points(geo, mat); points.frustumCulled = false;
        scene.add(points);
        window.addEventListener('resize', () => { mat.uniforms.scale.value = window.innerHeight / 2; });
    }

    const c = new THREE.Color();
    function emit(x, y, z, vx, vy, vz, color, s, l, opts = {}) {
        const i = idx; idx = (idx + 1) % MAX;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        c.set(color); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        baseSize[i] = s; size[i] = s; life[i] = l; maxLife[i] = l; alpha[i] = 1;
        drag[i] = opts.drag ?? 1.5; grav[i] = opts.grav ?? 0; grow[i] = opts.grow ?? 0;
    }

    function burst(x, y, z, n, colors, speed, s, l, opts) {
        for (let k = 0; k < n; k++) {
            const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = speed * (0.3 + Math.random() * 0.7);
            emit(x, y, z, Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp, U.pick(colors), s * (0.6 + Math.random() * 0.8), l * (0.6 + Math.random() * 0.6), opts);
        }
    }

    function update(dt, forward) {
        for (let i = 0; i < MAX; i++) {
            if (life[i] <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; } continue; }
            life[i] -= dt;
            const k = Math.exp(-drag[i] * dt);
            vel[i * 3] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k - grav[i] * dt; vel[i * 3 + 2] *= k;
            pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt + forward;
            const t = Math.max(0, life[i] / maxLife[i]);
            alpha[i] = t; size[i] = baseSize[i] * (1 + (1 - t) * grow[i]);
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.alpha.needsUpdate = true;
        geo.attributes.size.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    }

    function clear() { life.fill(0); alpha.fill(0); geo.attributes.alpha.needsUpdate = true; }

    return { init, emit, burst, update, clear };
})();

/* ---------- ESTELA (cinta cruzada con degradado y bordes suaves) ---------- */
class Ribbon {
    constructor(scene, maxPts = 64) {
        this.max = maxPts;
        this.pts = []; // {x,y,D,sx,sy}
        const vCount = maxPts * 4;
        this.pos = new Float32Array(vCount * 3);
        this.col = new Float32Array(vCount * 3);
        this.alp = new Float32Array(vCount);
        this.edge = new Float32Array(vCount);
        const idx = [];
        for (let i = 0; i < maxPts - 1; i++) {
            for (let r = 0; r < 2; r++) {
                const a = i * 4 + r * 2, b = a + 1, c = a + 4, d = a + 5;
                idx.push(a, b, c, b, d, c);
            }
        }
        for (let i = 0; i < maxPts; i++) { this.edge[i * 4] = 0; this.edge[i * 4 + 1] = 1; this.edge[i * 4 + 2] = 0; this.edge[i * 4 + 3] = 1; }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
        g.setAttribute('alpha', new THREE.BufferAttribute(this.alp, 1));
        g.setAttribute('edge', new THREE.BufferAttribute(this.edge, 1));
        g.setIndex(idx);
        this.mat = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, side: THREE.DoubleSide,
            uniforms: { glow: { value: 0 } },
            vertexShader: `attribute vec3 color; attribute float alpha; attribute float edge; varying vec3 vC; varying float vA; varying float vE;
                void main(){ vC = color; vA = alpha; vE = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
            fragmentShader: `uniform float glow; varying vec3 vC; varying float vA; varying float vE;
                void main(){ float e = 1.0 - pow(abs(vE * 2.0 - 1.0), 2.0); float core = smoothstep(0.55, 1.0, e);
                    vec3 c = glow < 0.0 ? vC : mix(vC, vec3(1.0), core * (0.35 + glow * 0.4)); gl_FragColor = vec4(c, vA * e); }`
        });
        this.mesh = new THREE.Mesh(g, this.mat);
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
        this.width = 0.9; this.alphaMul = 0.85;
    }
    reset() { this.pts.length = 0; this.alp.fill(0); this.mesh.geometry.attributes.alpha.needsUpdate = true; }
    push(x, y, D, roll) {
        const sx = Math.cos(roll), sy = Math.sin(roll);
        const head = this.pts[0];
        if (head && Math.abs(head.D - D) < 1.6 && this.pts.length > 1) { head.x = x; head.y = y; head.D = D; head.sx = sx; head.sy = sy; return; }
        this.pts.unshift({ x, y, D, sx, sy });
        if (this.pts.length > this.max) this.pts.pop();
    }
    update(T, colorFn, widthMul = 1) {
        const n = this.pts.length;
        for (let i = 0; i < this.max; i++) {
            const o = i * 4;
            if (i >= n) { this.alp[o] = this.alp[o + 1] = this.alp[o + 2] = this.alp[o + 3] = 0; continue; }
            const p = this.pts[i];
            const u = n > 1 ? i / (this.max - 1) : 0;
            const w = this.width * widthMul * (1 - u * 0.55) * 0.5;
            const z = T - p.D;
            // cinta A: a lo largo de las alas — cinta B: perpendicular
            const ax = p.sx * w, ay = p.sy * w, bx = -p.sy * w * 0.8, by = p.sx * w * 0.8;
            this.pos.set([p.x - ax, p.y - ay, z, p.x + ax, p.y + ay, z, p.x - bx, p.y - by, z, p.x + bx, p.y + by, z], o * 3);
            const c = colorFn(u);
            for (let k = 0; k < 4; k++) { this.col[(o + k) * 3] = c.r; this.col[(o + k) * 3 + 1] = c.g; this.col[(o + k) * 3 + 2] = c.b; }
            const a = Math.pow(1 - u, 1.6) * U.smooth(0, 0.035, u) * this.alphaMul;
            this.alp[o] = this.alp[o + 1] = this.alp[o + 2] = this.alp[o + 3] = a;
        }
        const g = this.mesh.geometry;
        g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    }
    setVisible(v) { this.mesh.visible = v; }
}

const TrailSystem = (() => {
    let left, right, core;
    const tmp = new THREE.Color(), stops = [];
    let conf = TRAILS.white;

    function init(scene) {
        left = new Ribbon(scene, 70); right = new Ribbon(scene, 70); core = new Ribbon(scene, 40);
        core.width = 1.6; core.alphaMul = 0.0;
    }
    function setTrail(id) {
        conf = TRAILS[id] || TRAILS.white;
        stops.length = 0;
        if (conf.colors !== 'rainbow') conf.colors.forEach((c) => stops.push(new THREE.Color(c)));
        const glow = conf.core === false ? -1 : 1;
        left.mat.uniforms.glow.value = right.mat.uniforms.glow.value = glow;
        const w = conf.id === 'shadow' ? 1.25 : 0.9;
        left.width = right.width = w;
    }
    function gradient(u, time) {
        if (conf.colors === 'rainbow') return tmp.setHSL((u * 0.9 + time * 0.35) % 1, 0.95, 0.58);
        let v = u;
        if (conf.anim) { v = (u + time * conf.anim * 0.25) % 1; }
        const n = stops.length - 1;
        let f = v * n, i = Math.min(n - 1, Math.floor(f));
        if (conf.anim) { f = v * n; i = Math.floor(f) % n; }
        tmp.copy(stops[i]).lerp(stops[Math.min(n, i + 1)], f - Math.floor(f));
        if (conf.flicker) { const k = Math.sin(time * 40 + u * 30) > 0.3 ? 1 : 0.55; tmp.multiplyScalar(k); }
        return tmp;
    }
    const turboCol = new THREE.Color();
    function update(T, tipsWorld, exhaustWorld, roll, turbo, time, visible) {
        left.setVisible(visible); right.setVisible(visible); core.setVisible(visible);
        if (!visible) return;
        if (tipsWorld) { left.push(tipsWorld[0].x, tipsWorld[0].y, T - tipsWorld[0].z, roll); right.push(tipsWorld[1].x, tipsWorld[1].y, T - tipsWorld[1].z, roll); }
        const wm = turbo ? 1.5 : 1;
        left.update(T, (u) => gradient(u, time), wm);
        right.update(T, (u) => gradient(u, time), wm);
        // núcleo del turbo
        core.alphaMul = U.damp(core.alphaMul, turbo ? 0.9 : 0, 6, 1 / 60);
        if (exhaustWorld) core.push(exhaustWorld.x, exhaustWorld.y, T - exhaustWorld.z, roll);
        core.update(T, (u) => turboCol.setHSL(0.52 - u * 0.1, 1, 0.6 + (1 - u) * 0.3), 1);
    }
    function sparkle(pos, time) {
        if (!conf.sparkle) return;
        const color = conf.sparkle === 'rainbow' ? new THREE.Color().setHSL((time * 0.5 + Math.random() * 0.3) % 1, 1, 0.6) : conf.sparkle;
        Particles.emit(pos.x + U.rand(-0.3, 0.3), pos.y + U.rand(-0.3, 0.3), pos.z + 0.5, U.rand(-1, 1), U.rand(-1, 1), U.rand(2, 6), color, U.rand(0.25, 0.55), U.rand(0.4, 0.9), { drag: 2 });
    }
    function reset() { left.reset(); right.reset(); core.reset(); }
    return { init, setTrail, update, sparkle, reset, gradientCSS: (id) => {
        const t = TRAILS[id];
        if (t.colors === 'rainbow') return 'linear-gradient(90deg,#ff004c,#ffb300,#3dff6e,#00d0ff,#7a3dff,#ff00c8)';
        return `linear-gradient(90deg,${t.colors.map(U.hex).join(',')})`;
    } };
})();

/* ---------- LÍNEAS DE VELOCIDAD ---------- */
const SpeedLines = (() => {
    const N = 90;
    let lines, pos, data = [];
    function init(camera) {
        pos = new Float32Array(N * 6);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
        lines.frustumCulled = false;
        camera.add(lines);
        for (let i = 0; i < N; i++) data.push(spawn({}, true));
    }
    function spawn(d, anyZ) {
        const a = Math.random() * Math.PI * 2, r = U.rand(5, 16);
        d.x = Math.cos(a) * r; d.y = Math.sin(a) * r * 0.7; d.z = anyZ ? U.rand(-120, -5) : U.rand(-130, -100); d.len = U.rand(3, 9);
        return d;
    }
    function update(dt, speed01, turbo) {
        const target = Math.max(0, speed01 - 0.35) * 0.35 + (turbo ? 0.4 : 0);
        lines.material.opacity = U.damp(lines.material.opacity, target, 5, dt);
        const v = 140 + speed01 * 160 + (turbo ? 200 : 0);
        for (let i = 0; i < N; i++) {
            const d = data[i]; d.z += v * dt;
            if (d.z > -2) spawn(d, false);
            const L = d.len * (1 + (turbo ? 1.5 : 0));
            pos.set([d.x, d.y, d.z, d.x, d.y, d.z - L], i * 6);
        }
        lines.geometry.attributes.position.needsUpdate = true;
    }
    return { init, update };
})();
