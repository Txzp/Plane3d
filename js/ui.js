/* =========================================================================
   UI — HUD, popups, screens, hangar with 3D preview, settings & backup code
   ========================================================================= */
const UI = (() => {
    const $ = (id) => document.getElementById(id);
    const screens = ['menu', 'hangar', 'settings', 'pause', 'gameover'];
    const cache = {};
    const setText = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
    const show = (id) => $(id).classList.remove('hidden');
    const hide = (id) => $(id).classList.add('hidden');
    const only = (id) => screens.forEach((s) => (s === id ? show(s) : hide(s)));

    /* ---------- HUD ---------- */
    function hud(d) {
        setText('hud-dist', U.fmt(d.score));
        setText('hud-coins', String(d.coins));
        setText('hud-speed', String(Math.round(d.speed * 2.6)));
        setText('hud-lvl', String(d.level));
        const s01 = U.clamp((d.speed - 40) / 300, 0, 1);
        $('g-fill').style.strokeDashoffset = String(157 * (1 - s01));
        $('g-fill').style.stroke = d.turbo ? '#2ef2ff' : s01 > 0.7 ? '#ff8a1f' : '#38bdf8';
        const a = U.clamp(d.y / CFG.MAX_Y, 0, 1.05);
        $('alt-marker').style.bottom = (a * 100) + '%';
        $('alt-marker').style.color = a > 0.84 ? '#ff3d5a' : '#fff';
        const f = $('turbo-fill'), st = $('turbo-state');
        if (d.turbo) { f.style.width = (d.turboLeft / CFG.TURBO_DUR * 100) + '%'; f.style.background = 'linear-gradient(90deg,#2ef2ff,#7a5cff)'; setText('turbo-state', 'ACTIVE'); st.style.color = '#2ef2ff'; }
        else if (d.turboCd > 0) { f.style.width = ((1 - d.turboCd / CFG.TURBO_CD) * 100) + '%'; f.style.background = 'linear-gradient(90deg,#64748b,#94a3b8)'; setText('turbo-state', Math.ceil(d.turboCd) + 's'); st.style.color = '#9fb3d9'; }
        else { f.style.width = '100%'; f.style.background = 'linear-gradient(90deg,#22d3ee,#2ee59d)'; setText('turbo-state', 'READY'); st.style.color = '#2ee59d'; }
        $('vignette').style.opacity = String(d.danger);
        $('storm-warn').classList.toggle('hidden', !d.storm);
        // zone progress
        const local = (d.meters % BIOME_LEN) / BIOME_LEN;
        $('zone-fill').style.width = (local * 100) + '%';
        const nextName = BIOMES[(Math.floor(d.meters / BIOME_LEN) + 1) % BIOMES.length].name;
        setText('zone-next', `${nextName} IN ${Math.ceil(BIOME_LEN - (d.meters % BIOME_LEN))}m`);
    }

    function hearts(extra, popIdx = -1) {
        let h = '<i>♥</i>';
        for (let i = 0; i < CFG.MAX_EXTRA_LIVES; i++) h += `<i class="${i < extra ? '' : 'empty'}${i === popIdx ? ' pop' : ''}">♥</i>`;
        $('hearts').innerHTML = h;
    }

    function hit() { const v = $('hit-vignette'); v.style.transition = 'none'; v.style.opacity = '1'; requestAnimationFrame(() => { v.style.transition = 'opacity 1.2s'; v.style.opacity = '0'; }); }

    function popup(text, cls = 'gold') {
        const el = document.createElement('div');
        el.className = 'popup ' + cls; el.textContent = text;
        el.style.top = (Math.random() * 30 - 15) + 'px';
        $('popups').appendChild(el);
        setTimeout(() => el.remove(), 1150);
    }
    function combo(n) { const c = $('combo'); if (n <= 1) { c.classList.add('hidden'); return; } c.textContent = 'COMBO x' + n; c.classList.remove('hidden'); }
    function zone(name) {
        setText('hud-zone', name);
        const b = $('zone-banner'); $('zone-name').textContent = name;
        b.classList.add('hidden'); void b.offsetWidth; b.classList.remove('hidden');
        clearTimeout(b._t); b._t = setTimeout(() => b.classList.add('hidden'), 2600);
    }
    function warn(side) { $('warn-left').classList.toggle('hidden', side !== 'left'); $('warn-right').classList.toggle('hidden', side !== 'right'); }
    function flash(v) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = String(v); requestAnimationFrame(() => { f.style.transition = 'opacity .6s'; f.style.opacity = '0'; }); }

    function refreshMeta() {
        const s = Store.save;
        setText('menu-best', U.fmt(s.best)); setText('menu-coins', U.fmt(s.coins));
        setText('hangar-coins', U.fmt(s.coins)); setText('hud-best', U.fmt(s.best));
        $('menu-equipped').innerHTML = `<span>✈ <b>${PLANES[s.plane].name}</b></span><span>〰 <b>${TRAILS[s.trail].name}</b></span>`;
        $('save-warn').classList.toggle('hidden', Store.status === 'ok');
    }

    /* ---------- HANGAR ---------- */
    const H = { tab: 'planes', sel: null, renderer: null, scene: null, cam: null, holder: null, model: null, raf: 0, onEquip: null };
    const tierOf = (price) => price === 0 ? ['STARTER', ''] : price < 1500 ? ['RARE', 'rare'] : price < 5000 ? ['EPIC', 'epic'] : ['LEGENDARY', 'legendary'];

    function hangarInit(onEquip) {
        H.onEquip = onEquip;
        H.renderer = new THREE.WebGLRenderer({ canvas: $('preview-canvas'), antialias: true, alpha: true });
        H.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        H.scene = new THREE.Scene();
        H.cam = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
        H.cam.position.set(12, 5.5, 14.5); H.cam.lookAt(0, 0, 0);
        H.scene.add(new THREE.HemisphereLight(0xdcecff, 0x1a2a4a, 0.9));
        const d = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(5, 10, 6); H.scene.add(d);
        const r = new THREE.DirectionalLight(0x7ab8ff, 0.6); r.position.set(-6, 2, -8); H.scene.add(r);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(7, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12 }));
        disc.rotation.x = -Math.PI / 2; disc.position.y = -2.4; H.scene.add(disc);
        const ring = new THREE.Mesh(new THREE.RingGeometry(6.8, 7, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = -2.39; H.scene.add(ring);
        H.holder = new THREE.Group(); H.scene.add(H.holder);
        $('tab-planes').onclick = () => { Sfx.click(); H.tab = 'planes'; H.sel = Store.save.plane; renderHangar(); };
        $('tab-trails').onclick = () => { Sfx.click(); H.tab = 'trails'; H.sel = Store.save.trail; renderHangar(); };
        $('pv-action').onclick = act;
    }
    function setPreviewModel(planeId) {
        if (H.model) H.holder.remove(H.model.group);
        H.model = PlaneFactory.build(PLANES[planeId], false);
        H.holder.add(H.model.group);
    }
    function openHangar() {
        H.tab = 'planes'; H.sel = Store.save.plane; renderHangar();
        cancelAnimationFrame(H.raf);
        const loop = (t) => {
            H.raf = requestAnimationFrame(loop);
            const cv = $('preview-canvas'), w = cv.clientWidth, h = cv.clientHeight;
            if (cv.width !== Math.floor(w * H.renderer.getPixelRatio())) { H.renderer.setSize(w, h, false); H.cam.aspect = w / h; H.cam.updateProjectionMatrix(); }
            H.holder.rotation.y = t * 0.0005; H.holder.position.y = Math.sin(t * 0.002) * 0.25;
            if (H.model) {
                H.model.props.forEach((p) => (p.rotation.z += 0.5));
                H.model.flames.forEach((f) => f.scale.set(1, 1, 0.8 + Math.random() * 0.3));
                if (H.model.group.userData.spin) H.model.group.userData.spin.rotation.z += 0.05;
            }
            H.renderer.render(H.scene, H.cam);
        };
        H.raf = requestAnimationFrame(loop);
    }
    const closeHangar = () => cancelAnimationFrame(H.raf);

    function renderHangar() {
        const s = Store.save, isP = H.tab === 'planes';
        $('tab-planes').classList.toggle('active', isP); $('tab-trails').classList.toggle('active', !isP);
        const cat = isP ? PLANES : TRAILS, owned = isP ? s.planes : s.trails, eq = isP ? s.plane : s.trail;
        $('owned-count').textContent = `Owned ${owned.length} / ${Object.keys(cat).length}`;
        const grid = $('grid'); grid.innerHTML = '';
        Object.values(cat).forEach((it) => {
            const has = owned.includes(it.id);
            const el = document.createElement('div');
            el.className = 'item' + (H.sel === it.id ? ' sel' : '') + (has ? '' : ' locked') + (!has && s.coins >= it.price ? ' affordable' : '');
            const bg = isP ? `linear-gradient(135deg, ${U.hex(it.color)}, ${U.hex(it.accent)})` : TrailSystem.gradientCSS(it.id);
            el.innerHTML = `${eq === it.id ? '<span class="eq">EQUIPPED</span>' : has ? '' : '<span class="lock">🔒</span>'}
                <div class="sw${isP ? ' plane-sw' : ''}" style="background:${bg}">${isP ? '✈' : ''}</div>
                <h4>${it.name}</h4>
                ${has ? '<div class="price owned">Owned</div>' : `<div class="price"><i class="coin-ico"></i>${U.fmt(it.price)}</div>`}`;
            el.onclick = () => { Sfx.click(); H.sel = it.id; renderHangar(); };
            grid.appendChild(el);
        });
        const it = cat[H.sel] || cat[eq];
        H.sel = it.id;
        $('pv-name').textContent = it.name; $('pv-desc').textContent = it.desc;
        const [tn, tc] = tierOf(it.price); const tEl = $('pv-tier'); tEl.textContent = tn; tEl.className = 'tier ' + tc;
        $('pv-msg').classList.add('hidden');
        if (isP) {
            setPreviewModel(it.id);
            const bar = (label, v) => `<div class="stat-bar"><span>${label}</span><div class="bar"><i style="width:${U.clamp((v - 0.7) / 1.45, 0.05, 1) * 100}%"></i></div></div>`;
            $('pv-stats').innerHTML = bar('AGILITY', it.agility) + bar('CLIMB', it.lift) + bar('ACCEL', it.accel);
            $('pv-stats').classList.remove('hidden'); $('pv-trail').classList.add('hidden');
        } else {
            setPreviewModel(s.plane);
            $('pv-stats').classList.add('hidden');
            const tb = $('pv-trail'); tb.style.background = TrailSystem.gradientCSS(it.id); tb.classList.remove('hidden');
        }
        const has = owned.includes(it.id), btn = $('pv-action');
        btn.disabled = false;
        if (eq === it.id) { btn.textContent = 'EQUIPPED'; btn.disabled = true; btn.className = 'btn ghost'; }
        else if (has) { btn.textContent = 'EQUIP'; btn.className = 'btn primary'; }
        else { btn.innerHTML = `BUY · <i class="coin-ico"></i> ${U.fmt(it.price)}`; btn.className = 'btn amber'; }
        refreshMeta();
    }

    function act() {
        const s = Store.save, isP = H.tab === 'planes';
        const cat = isP ? PLANES : TRAILS, owned = isP ? s.planes : s.trails, it = cat[H.sel];
        if (!owned.includes(it.id)) {
            if (s.coins < it.price) { const m = $('pv-msg'); m.textContent = `You need ${U.fmt(it.price - s.coins)} more coins.`; m.classList.remove('hidden'); Sfx.warn(); return; }
            s.coins -= it.price; owned.push(it.id); Sfx.buy();
        } else Sfx.click();
        if (isP) s.plane = it.id; else s.trail = it.id;
        Store.persist();
        if (H.onEquip) H.onEquip();
        renderHangar();
    }

    /* ---------- settings ---------- */
    function settingsSync() {
        document.querySelectorAll('#seg-quality button').forEach((b) => b.classList.toggle('on', b.dataset.v === Store.save.quality));
        document.querySelectorAll('#seg-sound button').forEach((b) => b.classList.toggle('on', (b.dataset.v === 'off') === Sfx.isMuted()));
        $('btn-mute').textContent = Sfx.isMuted() ? '🔇' : '🔊';
        const st = $('save-status');
        st.textContent = { ok: 'SAVED ON THIS DEVICE', cookie: 'LIMITED (COOKIES)', temp: 'NOT SAVING — USE CODE' }[Store.status];
        st.classList.toggle('warn', Store.status !== 'ok');
    }
    function codeMsg(t, ok) { const m = $('code-msg'); m.textContent = t; m.className = 'msg' + (ok ? ' ok' : ''); }
    function settingsInit(onLoaded) {
        $('btn-copy-code').onclick = () => {
            const code = Store.exportCode(), ta = $('save-code');
            ta.value = code; ta.focus(); ta.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (e) {}
            try { navigator.clipboard && navigator.clipboard.writeText(code).then(() => codeMsg('Code copied! Save it somewhere safe.', true)).catch(() => {}); } catch (e) {}
            codeMsg(ok ? 'Code copied! Save it somewhere safe.' : 'Code ready — select it and copy it.', true);
        };
        $('btn-load-code').onclick = () => {
            const v = $('save-code').value;
            if (!v.trim()) return codeMsg('Paste a code first.', false);
            if (Store.importCode(v)) { codeMsg('Progress loaded!', true); Sfx.buy(); onLoaded(); }
            else { codeMsg('That code is not valid.', false); Sfx.warn(); }
        };
    }
    function pauseStats(d) {
        $('pause-stats').innerHTML = `<div>DISTANCE<b>${U.fmt(d.score)}m</b></div><div>COINS<b>${d.coins}</b></div><div>LEVEL<b>${d.level}</b></div>`;
    }

    return { $, show, hide, only, hud, hearts, hit, popup, combo, zone, warn, flash, refreshMeta, hangarInit, openHangar, closeHangar, settingsSync, settingsInit, pauseStats, setText };
})();
