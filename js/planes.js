/* =========================================================================
   PLANES — modelos 3D procedurales de los aviones
   Todos miran hacia -Z. Devuelven { group, props, flames, tips, exhausts }
   ========================================================================= */
const PlaneFactory = (() => {
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x15263d, metalness: 0.7, roughness: 0.08, emissive: 0x081420 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d232c, metalness: 0.5, roughness: 0.5 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 0.9, roughness: 0.25 });

    function paint(color, metal = 0.35, rough = 0.42) {
        return new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
    }

    // perfil [radio, adelante] -> fuselaje a lo largo de -Z
    function lathe(profile, mat, seg = 20) {
        const pts = profile.map(([r, f]) => new THREE.Vector2(r, f));
        const g = new THREE.LatheGeometry(pts, seg);
        g.rotateX(-Math.PI / 2);
        return new THREE.Mesh(g, mat);
    }

    // planta del ala [x, atrás] -> placa horizontal
    function plate(points, thick, mat) {
        const s = new THREE.Shape();
        points.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
        s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: thick * 0.35, bevelSegments: 1 });
        g.rotateX(Math.PI / 2);
        g.translate(0, thick / 2, 0);
        g.computeVertexNormals();
        return new THREE.Mesh(g, mat);
    }

    // aleta vertical [atrás, arriba]
    function fin(points, thick, mat) {
        const s = new THREE.Shape();
        points.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
        s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
        g.rotateY(-Math.PI / 2);
        g.translate(thick / 2, 0, 0);
        g.computeVertexNormals();
        return new THREE.Mesh(g, mat);
    }

    function flame(radius, len, color) {
        const grp = new THREE.Group();
        const mk = (r, l, c, o) => {
            const g = new THREE.ConeGeometry(r, l, 14, 1, true);
            g.translate(0, l / 2, 0); g.rotateX(Math.PI / 2);
            return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        };
        grp.add(mk(radius, len, color, 0.75));
        grp.add(mk(radius * 0.5, len * 0.6, 0xffffff, 0.9));
        grp.userData.baseLen = 1;
        return grp;
    }

    function propeller(radius, mat) {
        const p = new THREE.Group();
        for (let i = 0; i < 3; i++) {
            const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, radius, 0.06), mat);
            b.position.y = radius / 2; b.rotation.y = 0.35;
            const holder = new THREE.Group(); holder.rotation.z = (i / 3) * Math.PI * 2; holder.add(b);
            p.add(holder);
        }
        const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
        p.add(disc);
        return p;
    }

    function spinner(r, len, mat) {
        const g = new THREE.ConeGeometry(r, len, 16); g.rotateX(-Math.PI / 2);
        return new THREE.Mesh(g, mat);
    }

    function navLights(g, x, y, z) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
        const r = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0x2aff6a }));
        l.position.set(-x, y, z); r.position.set(x, y, z); g.add(l, r);
    }

    function stripe(g, r, z, mat, w = 0.3) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20, 1, true), mat);
        s.rotation.x = Math.PI / 2; s.position.z = z; g.add(s);
    }

    /* ----------------------------- MODELOS ----------------------------- */
    const builders = {
        prop(spec) {
            const g = new THREE.Group(), body = paint(spec.color), acc = paint(spec.accent, 0.2, 0.5);
            g.add(lathe([[0.02, -3.3], [0.32, -3.0], [0.62, -1.8], [0.86, 0], [0.9, 1.7], [0.78, 2.7], [0.55, 3.05], [0.02, 3.1]], body));
            stripe(g, 0.88, 0.2, acc, 0.35); stripe(g, 0.66, 2.0 * -1 + 3.2, acc, 0.2);
            const sp = spinner(0.42, 0.9, acc); sp.position.z = -3.5; g.add(sp);
            const pr = propeller(1.45, darkMat); pr.position.z = -3.2; g.add(pr);
            const w = plate([[-4.5, -0.35], [-0.6, -0.95], [0.6, -0.95], [4.5, -0.35], [4.5, 0.45], [0.6, 0.85], [-0.6, 0.85], [-4.5, 0.45]], 0.16, body);
            w.position.y = -0.3; g.add(w);
            const wtL = plate([[-4.5, -0.35], [-3.6, -0.4], [-3.6, 0.5], [-4.5, 0.45]], 0.17, acc); wtL.position.y = -0.3; g.add(wtL);
            const wtR = plate([[3.6, -0.4], [4.5, -0.35], [4.5, 0.45], [3.6, 0.5]], 0.17, acc); wtR.position.y = -0.3; g.add(wtR);
            const t = plate([[-1.7, 2.45], [0, 2.15], [1.7, 2.45], [1.7, 3.0], [0, 3.15], [-1.7, 3.0]], 0.12, body); t.position.y = 0.15; g.add(t);
            const f = fin([[1.9, 0.3], [3.15, 0.3], [3.1, 1.85], [2.7, 1.85]], 0.14, acc); g.add(f);
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), glassMat); c.scale.set(0.95, 0.85, 2.0); c.position.set(0, 0.62, -0.55); g.add(c);
            [-1.1, 1.1].forEach((x) => {
                const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), darkMat); strut.position.set(x, -0.75, -0.6); g.add(strut);
                const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 14), darkMat); wh.rotation.z = Math.PI / 2; wh.position.set(x, -1.15, -0.6); g.add(wh);
            });
            navLights(g, 4.5, -0.22, 0.05);
            return { group: g, props: [pr], flames: [], tips: [new THREE.Vector3(-4.5, -0.22, 0.4), new THREE.Vector3(4.5, -0.22, 0.4)], exhausts: [] };
        },

        biplane(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.15, 0.55), acc = paint(spec.accent, 0.2, 0.5);
            g.add(lathe([[0.02, -2.9], [0.3, -2.6], [0.62, -1.2], [0.75, 0.4], [0.7, 1.9], [0.55, 2.5], [0.02, 2.55]], body));
            const sp = spinner(0.36, 0.7, acc); sp.position.z = -2.85; g.add(sp);
            const pr = propeller(1.3, darkMat); pr.position.z = -2.6; g.add(pr);
            const up = plate([[-4.1, -1.2], [4.1, -1.2], [4.1, -0.05], [-4.1, -0.05]], 0.14, body); up.position.y = 1.15; g.add(up);
            const lo = plate([[-3.7, -0.9], [3.7, -0.9], [3.7, 0.15], [-3.7, 0.15]], 0.14, body); lo.position.y = -0.45; g.add(lo);
            [-2.6, 2.6].forEach((x) => [-0.9, -0.15].forEach((z) => {
                const s = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), acc); s.position.set(x, 0.38, z); g.add(s);
            }));
            const t = plate([[-1.5, 2.0], [1.5, 2.0], [1.5, 2.6], [-1.5, 2.6]], 0.1, acc); t.position.y = 0.1; g.add(t);
            g.add(fin([[1.7, 0.2], [2.65, 0.2], [2.6, 1.5], [2.2, 1.5]], 0.12, acc));
            const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshStandardMaterial({ color: 0x6b4226 })); pilot.position.set(0, 0.75, 0.2); g.add(pilot);
            const ws = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 0.05), glassMat); ws.position.set(0, 0.85, -0.3); ws.rotation.x = -0.4; g.add(ws);
            [-0.9, 0.9].forEach((x) => {
                const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 14), darkMat); wh.rotation.z = Math.PI / 2; wh.position.set(x, -1.0, -0.9); g.add(wh);
            });
            navLights(g, 4.1, 1.25, -0.6);
            return { group: g, props: [pr], flames: [], tips: [new THREE.Vector3(-4.1, 1.22, -0.2), new THREE.Vector3(4.1, 1.22, -0.2)], exhausts: [] };
        },

        jet(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.45, 0.35), acc = paint(spec.accent, 0.3, 0.4);
            g.add(lathe([[0.45, -3.4], [0.68, -3.0], [0.78, -1.5], [0.76, 0.5], [0.62, 2.0], [0.38, 3.3], [0.1, 4.2], [0.0, 4.35]], body));
            const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.6, 16, 1, true), darkMat); nz.rotation.x = Math.PI / 2; nz.position.z = 3.55; g.add(nz);
            const w = plate([[-0.7, -1.5], [0.7, -1.5], [4.3, 1.55], [4.3, 2.2], [0.7, 2.5], [-0.7, 2.5], [-4.3, 2.2], [-4.3, 1.55]], 0.14, body); w.position.y = -0.2; g.add(w);
            const t = plate([[-0.4, 2.4], [0.4, 2.4], [2.1, 3.6], [2.1, 3.95], [-2.1, 3.95], [-2.1, 3.6]], 0.1, body); t.position.y = -0.05; g.add(t);
            [-0.55, 0.55].forEach((x) => {
                const f = fin([[1.8, 0.3], [3.4, 0.3], [3.5, 1.9], [3.0, 1.9]], 0.1, acc);
                f.position.x = x; f.rotation.z = x > 0 ? -0.28 : 0.28; g.add(f);
                const intake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 2.2), darkMat); intake.position.set(x * 1.6, -0.15, -0.6); g.add(intake);
            });
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), glassMat); c.scale.set(0.95, 0.85, 2.6); c.position.set(0, 0.6, -1.4); g.add(c);
            if (spec.glow) {
                const gm = new THREE.MeshBasicMaterial({ color: spec.accent });
                [-1, 1].forEach((s) => {
                    const st = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.12), gm);
                    st.position.set(s * 2.45, -0.04, 0.55); st.rotation.y = s * -0.71; g.add(st);
                });
                const core = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 4.5), gm); core.position.set(0, 0.78, 0.6); g.add(core);
            } else {
                const st = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 3.5), acc); st.position.set(0, 0.79, 0.9); g.add(st);
            }
            navLights(g, 4.3, -0.1, 1.9);
            const fl = flame(0.42, 2.2, spec.glow ? spec.accent : 0xff8a1f); fl.position.z = 3.8; g.add(fl);
            return { group: g, props: [], flames: [fl], tips: [new THREE.Vector3(-4.3, -0.1, 2.1), new THREE.Vector3(4.3, -0.1, 2.1)], exhausts: [new THREE.Vector3(0, 0, 4.0)] };
        },

        delta(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.88, 0.22), acc = paint(spec.accent, 0.5, 0.35);
            g.add(lathe([[0.45, -3.3], [0.7, -2.8], [0.75, -0.8], [0.62, 1.6], [0.35, 3.2], [0.08, 4.4], [0, 4.5]], body));
            const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.6, 16, 1, true), darkMat); nz.rotation.x = Math.PI / 2; nz.position.z = 3.45; g.add(nz);
            const w = plate([[-0.5, -1.9], [0.5, -1.9], [3.9, 2.4], [3.7, 2.85], [-3.7, 2.85], [-3.9, 2.4]], 0.16, body); w.position.y = -0.2; g.add(w);
            const cn = plate([[-0.3, -2.6], [0.3, -2.6], [1.8, -1.9], [1.8, -1.6], [-1.8, -1.6], [-1.8, -1.9]], 0.08, acc); cn.position.y = 0.15; g.add(cn);
            g.add(fin([[0.8, 0.4], [3.3, 0.4], [3.4, 2.4], [2.6, 2.4]], 0.12, acc));
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), glassMat); c.scale.set(0.95, 0.85, 2.4); c.position.set(0, 0.58, -1.6); g.add(c);
            [-1, 1].forEach((s) => { const e = new THREE.Mesh(new THREE.BoxGeometry(4.93, 0.05, 0.1), acc); e.position.set(s * 2.2, 0.02, 0.25); e.rotation.y = s * -0.902; g.add(e); });
            navLights(g, 3.9, -0.1, 2.5);
            const fl = flame(0.42, 2.4, 0xffb020); fl.position.z = 3.7; g.add(fl);
            return { group: g, props: [], flames: [fl], tips: [new THREE.Vector3(-3.8, -0.1, 2.6), new THREE.Vector3(3.8, -0.1, 2.6)], exhausts: [new THREE.Vector3(0, 0, 3.9)] };
        },

        twin(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.5, 0.4), acc = paint(spec.accent, 0.2, 0.5);
            g.add(lathe([[0.05, -3.8], [0.5, -3.5], [0.95, -2.2], [1.05, 0], [1.0, 2.0], [0.7, 3.4], [0.35, 4.0], [0.05, 4.1]], body));
            const w = plate([[-5.8, -0.5], [5.8, -0.5], [5.8, 0.7], [-5.8, 0.7]], 0.2, body); w.position.y = 0.75; g.add(w);
            const props = [];
            [-2.5, 2.5].forEach((x) => {
                const n = lathe([[0.05, -2.0], [0.45, -1.8], [0.55, -0.6], [0.5, 0.8], [0.2, 1.6], [0.05, 1.7]], body, 14); n.position.set(x, 0.45, 0); g.add(n);
                const sp = spinner(0.3, 0.6, acc); sp.position.set(x, 0.45, -2.0); g.add(sp);
                const pr = propeller(1.35, darkMat); pr.position.set(x, 0.45, -1.85); g.add(pr); props.push(pr);
                const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.2), acc); st.position.set(x, 1.0, 0.2); g.add(st);
            });
            const t = plate([[-2.4, 3.0], [2.4, 3.0], [2.4, 3.7], [-2.4, 3.7]], 0.14, body); t.position.y = 0.35; g.add(t);
            [-2.35, 2.35].forEach((x) => { const f = fin([[2.9, -0.4], [3.75, -0.4], [3.8, 1.5], [3.2, 1.5]], 0.14, acc); f.position.x = x; g.add(f); });
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), glassMat); c.scale.set(1.3, 0.7, 1.4); c.position.set(0, 0.7, -2.6); g.add(c);
            stripe(g, 1.06, -0.8, acc, 0.4);
            navLights(g, 5.8, 0.85, 0.1);
            return { group: g, props, flames: [], tips: [new THREE.Vector3(-5.8, 0.85, 0.6), new THREE.Vector3(5.8, 0.85, 0.6)], exhausts: [] };
        },

        wing(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.3, 0.6);
            const glow = new THREE.MeshBasicMaterial({ color: spec.accent });
            const w = plate([[0, -2.7], [5.1, 1.3], [4.5, 2.2], [2.7, 1.3], [1.4, 2.3], [0, 1.5], [-1.4, 2.3], [-2.7, 1.3], [-4.5, 2.2], [-5.1, 1.3]], 0.3, body);
            g.add(w);
            const hump = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), body); hump.scale.set(1.3, 0.45, 2.4); hump.position.set(0, 0.15, -0.1); g.add(hump);
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), glassMat); c.scale.set(1.2, 0.6, 1.8); c.position.set(0, 0.48, -0.9); g.add(c);
            [-1, 1].forEach((s) => {
                const e = new THREE.Mesh(new THREE.BoxGeometry(6.48, 0.06, 0.08), glow); e.position.set(s * 2.55, 0.2, -0.7); e.rotation.y = s * -0.665; g.add(e);
            });
            const flames = [];
            [-0.8, 0.8].forEach((x) => {
                const n = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.25, 0.2), darkMat); n.position.set(x, 0.18, 1.5); g.add(n);
                const fl = flame(0.24, 1.6, spec.accent); fl.position.set(x, 0.18, 1.6); g.add(fl); flames.push(fl);
            });
            return { group: g, props: [], flames, tips: [new THREE.Vector3(-4.9, 0.1, 1.7), new THREE.Vector3(4.9, 0.1, 1.7)], exhausts: [new THREE.Vector3(-0.8, 0.18, 1.8), new THREE.Vector3(0.8, 0.18, 1.8)] };
        },

        phoenix(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.5, 0.3), dark = paint(0x2a0a0a, 0.4, 0.5);
            const glow = new THREE.MeshBasicMaterial({ color: spec.accent });
            g.add(lathe([[0.45, -3.6], [0.72, -3.0], [0.8, -1.0], [0.7, 1.2], [0.42, 3.0], [0.12, 4.4], [0, 4.6]], body));
            const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.7, 16, 1, true), dark); nz.rotation.x = Math.PI / 2; nz.position.z = 3.85; g.add(nz);
            const w = plate([[-0.7, 0.6], [0.7, 0.6], [4.4, -1.1], [4.7, -0.5], [0.7, 2.4], [-0.7, 2.4], [-4.7, -0.5], [-4.4, -1.1]], 0.14, body); w.position.y = -0.2; g.add(w);
            [-1, 1].forEach((s) => {
                const e = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.07, 0.12), glow); e.position.set(s * 2.55, -0.02, -0.3); e.rotation.y = s * 0.42; g.add(e);
                const f = fin([[1.6, 0.3], [3.6, 0.3], [3.9, 2.0], [3.2, 2.0]], 0.1, dark); f.position.x = s * 0.6; f.rotation.z = -s * 0.35; g.add(f);
            });
            const cn = plate([[-0.3, -2.8], [0.3, -2.8], [1.7, -2.0], [1.6, -1.7], [-1.6, -1.7], [-1.7, -2.0]], 0.08, dark); cn.position.y = 0.1; g.add(cn);
            const t = plate([[-0.4, 2.6], [0.4, 2.6], [2.0, 3.7], [2.0, 4.0], [-2.0, 4.0], [-2.0, 3.7]], 0.1, body); g.add(t);
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), glassMat); c.scale.set(0.95, 0.85, 2.6); c.position.set(0, 0.6, -1.6); g.add(c);
            const fl = flame(0.5, 3.2, spec.accent); fl.position.z = 4.15; g.add(fl);
            return { group: g, props: [], flames: [fl], tips: [new THREE.Vector3(-4.6, -0.1, -0.7), new THREE.Vector3(4.6, -0.1, -0.7)], exhausts: [new THREE.Vector3(0, 0, 4.3)] };
        }
        ,
        racer(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.4, 0.35), acc = paint(spec.accent, 0.3, 0.45);
            g.add(lathe([[0.02, -3.0], [0.3, -2.7], [0.82, -1.9], [0.92, -0.6], [0.8, 1.0], [0.45, 2.6], [0.15, 3.1], [0.02, 3.15]], body));
            const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.85, 1.4, 18, 1, true), acc); cowl.rotation.x = Math.PI / 2; cowl.position.z = -2.4; g.add(cowl);
            const sp = spinner(0.4, 1.0, chromeMat); sp.position.z = -3.4; g.add(sp);
            const pr = propeller(1.55, darkMat); pr.position.z = -3.1; g.add(pr);
            const w = plate([[-3.3, -0.6], [3.3, -0.6], [3.0, 0.4], [-3.0, 0.4]], 0.14, body); w.position.y = -0.45; g.add(w);
            [-1, 1].forEach((s) => { const t = plate([[s * 3.3, -0.6], [s * 2.6, -0.6], [s * 2.6, 0.4], [s * 3.0, 0.4]].map(([x, z]) => [x, z]), 0.15, acc); t.position.y = -0.45; g.add(t); });
            const t = plate([[-1.4, 2.4], [1.4, 2.4], [1.2, 2.95], [-1.2, 2.95]], 0.1, body); t.position.y = 0.1; g.add(t);
            g.add(fin([[1.7, 0.25], [3.05, 0.25], [3.0, 1.6], [2.5, 1.6]], 0.12, acc));
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), glassMat); c.scale.set(0.9, 0.8, 2.2); c.position.set(0, 0.68, 0.2); g.add(c);
            const num = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0xffffff })); num.position.set(0.9, 0, 0.3); num.rotation.y = Math.PI / 2; g.add(num);
            const num2 = num.clone(); num2.position.x = -0.9; num2.rotation.y = -Math.PI / 2; g.add(num2);
            navLights(g, 3.3, -0.35, -0.1);
            return { group: g, props: [pr], flames: [], tips: [new THREE.Vector3(-3.3, -0.35, 0.2), new THREE.Vector3(3.3, -0.35, 0.2)], exhausts: [] };
        },

        seaplane(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.25, 0.5), acc = paint(spec.accent, 0.2, 0.5);
            g.add(lathe([[0.02, -3.2], [0.35, -3.0], [0.7, -1.8], [0.85, 0], [0.8, 1.6], [0.5, 2.9], [0.02, 3.05]], body));
            const sp = spinner(0.38, 0.8, acc); sp.position.z = -3.4; g.add(sp);
            const pr = propeller(1.4, darkMat); pr.position.z = -3.1; g.add(pr);
            const w = plate([[-4.8, -0.9], [4.8, -0.9], [4.8, 0.3], [-4.8, 0.3]], 0.15, body); w.position.y = 0.85; g.add(w);
            [-1, 1].forEach((s) => { const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.08), acc); st.position.set(s * 1.6, 0.35, -0.3); st.rotation.z = s * 0.5; g.add(st); });
            [-1.3, 1.3].forEach((x) => {
                const f = lathe([[0.02, -2.0], [0.3, -1.6], [0.38, 0], [0.3, 1.4], [0.02, 1.8]], acc, 12); f.position.set(x, -1.5, -0.4); g.add(f);
                [-1.0, 0.6].forEach((z) => { const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), darkMat); s2.position.set(x, -0.95, z); g.add(s2); });
            });
            const t = plate([[-1.8, 2.3], [1.8, 2.3], [1.8, 2.9], [-1.8, 2.9]], 0.12, body); t.position.y = 0.2; g.add(t);
            g.add(fin([[1.8, 0.3], [3.0, 0.3], [3.0, 1.8], [2.5, 1.8]], 0.14, acc));
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), glassMat); c.scale.set(1.0, 0.8, 1.6); c.position.set(0, 0.55, -1.1); g.add(c);
            stripe(g, 0.84, -0.4, acc, 0.3);
            navLights(g, 4.8, 0.95, -0.3);
            return { group: g, props: [pr], flames: [], tips: [new THREE.Vector3(-4.8, 0.95, 0.1), new THREE.Vector3(4.8, 0.95, 0.1)], exhausts: [] };
        },

        raptor(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.55, 0.38), dark = paint(0x2a3038, 0.5, 0.5);
            g.add(lathe([[0.5, -3.6], [0.85, -3.0], [0.95, -1.2], [0.9, 0.8], [0.6, 2.6], [0.25, 4.0], [0.0, 4.5]], body, 6));
            const w = plate([[-0.9, -1.8], [0.9, -1.8], [4.6, 1.0], [4.4, 1.9], [1.2, 2.4], [-1.2, 2.4], [-4.4, 1.9], [-4.6, 1.0]], 0.16, body); w.position.y = -0.15; g.add(w);
            const t = plate([[-0.8, 2.6], [0.8, 2.6], [2.4, 3.5], [2.3, 4.0], [-2.3, 4.0], [-2.4, 3.5]], 0.1, body); g.add(t);
            const flames = [];
            [-0.75, 0.75].forEach((x) => {
                const f = fin([[1.5, 0.3], [3.4, 0.3], [3.6, 2.1], [2.9, 2.1]], 0.1, body); f.position.x = x; f.rotation.z = x > 0 ? -0.45 : 0.45; g.add(f);
                const nz = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.6, 0.8), dark); nz.position.set(x * 0.85, 0, 3.6); g.add(nz);
                const fl = flame(0.32, 2.0, 0xffa03a); fl.position.set(x * 0.85, 0, 4.0); g.add(fl); flames.push(fl);
                const intake = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 1.8), dark); intake.position.set(x * 1.6, -0.1, -0.9); intake.rotation.z = x > 0 ? 0.2 : -0.2; g.add(intake);
            });
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.9, roughness: 0.1 })); c.scale.set(0.95, 0.8, 2.6); c.position.set(0, 0.62, -1.6); g.add(c);
            const edge = new THREE.MeshBasicMaterial({ color: spec.accent });
            [-1, 1].forEach((s) => { const e = new THREE.Mesh(new THREE.BoxGeometry(4.64, 0.05, 0.08), edge); e.position.set(s * 2.75, 0.03, -0.4); e.rotation.y = s * -0.648; g.add(e); });
            navLights(g, 4.5, -0.05, 1.5);
            return { group: g, props: [], flames, tips: [new THREE.Vector3(-4.5, -0.05, 1.6), new THREE.Vector3(4.5, -0.05, 1.6)], exhausts: [new THREE.Vector3(-0.64, 0, 4.2), new THREE.Vector3(0.64, 0, 4.2)] };
        },

        bomber(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.45, 0.45), dark = paint(0x15181d, 0.5, 0.5);
            const glow = new THREE.MeshBasicMaterial({ color: spec.accent });
            g.add(lathe([[0.3, -4.2], [0.75, -3.6], [0.9, -1.0], [0.8, 2.0], [0.4, 4.0], [0.1, 5.4], [0, 5.6]], body));
            const w = plate([[-0.6, -2.4], [0.6, -2.4], [5.8, 3.0], [5.6, 3.6], [-5.6, 3.6], [-5.8, 3.0]], 0.3, body); w.position.y = -0.25; g.add(w);
            g.add(fin([[1.0, 0.3], [4.0, 0.3], [4.2, 2.8], [3.2, 2.8]], 0.14, body));
            const flames = [], ex = [];
            [-2.0, -1.0, 1.0, 2.0].forEach((x) => {
                const n = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.4, 12), dark); n.rotation.x = Math.PI / 2; n.position.set(x, -0.45, 2.3); g.add(n);
                const fl = flame(0.28, 1.6, spec.accent); fl.position.set(x, -0.45, 3.5); g.add(fl); flames.push(fl); ex.push(new THREE.Vector3(x, -0.45, 3.7));
            });
            [-1, 1].forEach((s) => { const e = new THREE.Mesh(new THREE.BoxGeometry(7.50, 0.06, 0.1), glow); e.position.set(s * 3.2, 0.08, 0.3); e.rotation.y = s * -0.804; g.add(e); });
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), glassMat); c.scale.set(1.2, 0.7, 2.0); c.position.set(0, 0.6, -2.8); g.add(c);
            navLights(g, 5.7, -0.1, 3.2);
            return { group: g, props: [], flames, tips: [new THREE.Vector3(-5.6, -0.1, 3.3), new THREE.Vector3(5.6, -0.1, 3.3)], exhausts: ex };
        },

        nebula(spec) {
            const g = new THREE.Group(), body = paint(spec.color, 0.8, 0.2);
            const glow = new THREE.MeshBasicMaterial({ color: spec.accent }), glow2 = new THREE.MeshBasicMaterial({ color: 0x2ef2ff });
            g.add(lathe([[0.3, -2.6], [0.85, -2.0], [1.0, -0.4], [0.85, 1.4], [0.4, 3.2], [0.05, 4.4], [0, 4.5]], body, 8));
            const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.2, 10, 32), glow); ring.position.z = 2.8; g.add(ring);
            const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.5, 8, 32), new THREE.MeshBasicMaterial({ color: spec.accent, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })); ring2.position.z = 2.8; g.add(ring2);
            [-1, 1].forEach((s) => {
                const w = plate([[s * 0.6, -0.4], [s * 4.6, 1.8], [s * 4.8, 2.4], [s * 0.6, 1.6]].sort(() => 0), 0.12, body); w.position.y = -0.1; g.add(w);
                const blade = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.05, 0.14), glow); blade.position.set(s * 2.6, 0.0, 0.7); blade.rotation.y = s * -0.5; g.add(blade);
                const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), glow2); tip.position.set(s * 4.8, 0, 2.1); g.add(tip);
                const fin2 = fin([[0.8, 0.2], [2.6, 0.2], [2.9, 1.6], [2.2, 1.6]], 0.08, body); fin2.position.x = s * 0.5; fin2.rotation.z = -s * 0.6; g.add(fin2);
            });
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshStandardMaterial({ color: 0xff4fd8, metalness: 0.6, roughness: 0.05, emissive: 0x5a0a4a })); c.scale.set(0.9, 0.7, 2.2); c.position.set(0, 0.6, -0.8); g.add(c);
            const fl = flame(0.9, 2.4, spec.accent); fl.position.z = 2.9; g.add(fl);
            g.userData.spin = ring;
            return { group: g, props: [], flames: [fl], tips: [new THREE.Vector3(-4.8, 0, 2.1), new THREE.Vector3(4.8, 0, 2.1)], exhausts: [new THREE.Vector3(0, 0, 3.2)] };
        }

    };

    function build(spec, shadows = true) {
        const res = (builders[spec.model] || builders.prop)(spec);
        res.group.traverse((o) => { if (o.isMesh && !(o.material && o.material.blending === THREE.AdditiveBlending)) { o.castShadow = shadows; } });
        return res;
    }

    return { build };
})();
