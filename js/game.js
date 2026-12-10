/* =========================================================================
   GAME — main loop, controls, physics, camera, collisions, lives
   ========================================================================= */
(() => {
    const $ = UI.$;

    /* ---------- renderer ---------- */
    const canvas = $('game-canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 2200);
    scene.add(camera);

    function applyQuality() {
        const hi = Store.save.quality === 'high';
        renderer.setPixelRatio(hi ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1) * 0.8);
        renderer.setSize(innerWidth, innerHeight);
        World.setShadows(hi);
    }

    World.init(scene);
    Particles.init(scene);
    TrailSystem.init(scene);
    SpeedLines.init(camera);
    Obstacles.init(scene);

    /* ---------- player ---------- */
    const player = new THREE.Group();
    scene.add(player);
    let model = null;
    function buildPlayer() {
        if (model) player.remove(model.group);
        model = PlaneFactory.build(PLANES[Store.save.plane], Store.save.quality === 'high');
        player.add(model.group);
        TrailSystem.setTrail(Store.save.trail);
    }

    /* ---------- state ---------- */
    const S = {
        mode: 'MENU', T: 0, score: 0, coins: 0, rings: 0, near: 0, speed: CFG.BASE_SPEED,
        x: 0, y: 24, vx: 0, vy: 0, roll: 0, pitch: 0, yaw: 0,
        turbo: false, turboLeft: 0, turboCd: 0, combo: 1, maxCombo: 1, comboTimer: 0,
        biome: -1, crashTimer: 0, crashReason: '', shake: 0, time: 0, stormT: 0, warnSide: null,
        extra: 0, heartsUsed: 0, invuln: 0, recordShown: false, committed: false
    };
    Obstacles.heartState.allowed = () => S.extra < CFG.MAX_EXTRA_LIVES;

    /* ---------- input ---------- */
    const input = { up: false, left: false, right: false, brake: false };
    const keyMap = { Space: 'up', KeyW: 'up', ArrowUp: 'up', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyS: 'brake', ArrowDown: 'brake' };
    const typing = () => document.activeElement && document.activeElement.tagName === 'TEXTAREA';
    addEventListener('keydown', (e) => {
        if (typing()) return;
        if (keyMap[e.code]) { input[keyMap[e.code]] = true; e.preventDefault(); }
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') activateTurbo();
        if (e.code === 'KeyP' || e.code === 'Escape') { if (S.mode === 'PLAYING' || S.mode === 'PAUSED') togglePause(); }
        if (e.code === 'Enter' && (S.mode === 'MENU' || S.mode === 'GAMEOVER') && $('hangar').classList.contains('hidden') && $('settings').classList.contains('hidden')) startGame();
    });
    addEventListener('keyup', (e) => { if (keyMap[e.code]) input[keyMap[e.code]] = false; });
    addEventListener('blur', () => { for (const k in input) input[k] = false; });

    document.querySelectorAll('#touch .t-btn').forEach((b) => {
        const k = b.dataset.key;
        const on = (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add('on'); if (k === 'turbo') activateTurbo(); else input[k] = true; };
        const off = (e) => { e.preventDefault(); b.classList.remove('on'); if (k !== 'turbo') input[k] = false; };
        b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    });
    const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    function activateTurbo() {
        if (S.mode !== 'PLAYING' || S.turbo || S.turboCd > 0) return;
        S.turbo = true; S.turboLeft = CFG.TURBO_DUR; S.turboCd = CFG.TURBO_CD;
        Sfx.turbo(); UI.flash(0.15); S.shake = 0.4;
    }

    /* ---------- flow ---------- */
    const meters = () => S.T * CFG.METERS_PER_UNIT;
    const level = () => 1 + Math.floor(difficulty(meters()) * 10);

    function startGame() {
        Sfx.init();
        Object.assign(S, { mode: 'PLAYING', T: 0, score: 0, coins: 0, rings: 0, near: 0, speed: CFG.BASE_SPEED, x: 0, y: 24, vx: 0, vy: 0, roll: 0, pitch: 0, yaw: 0,
            turbo: false, turboLeft: 0, turboCd: 0, combo: 1, maxCombo: 1, comboTimer: 0, biome: -1, shake: 0, warnSide: null,
            extra: 0, heartsUsed: 0, invuln: 0, recordShown: false, committed: false });
        for (const k in input) input[k] = false;
        player.visible = true;
        World.reset(0); Obstacles.reset(0); TrailSystem.reset(); Particles.clear();
        UI.only(null); UI.show('hud'); UI.combo(1); UI.warn(null); UI.hearts(0);
        if (isTouch) UI.show('touch');
        UI.refreshMeta();
        lastHud = 0;
    }

    function togglePause() {
        if (S.mode === 'PLAYING') { S.mode = 'PAUSED'; UI.pauseStats({ score: S.score, coins: S.coins, level: level() }); UI.show('pause'); Sfx.setEngine(false, 0, false); commitRun(true); }
        else if (S.mode === 'PAUSED') { S.mode = 'PLAYING'; UI.hide('pause'); last = performance.now(); }
    }

    // run rewards; "partial" saves a checkpoint so closing the tab doesn't lose coins
    let partialSaved = { coins: 0, bonus: 0 };
    function runReward() { return { coins: S.coins, bonus: Math.floor(S.score / 40) }; }
    function commitRun(partial) {
        if (S.committed) return;
        const r = runReward(), s = Store.save;
        s.coins += (r.coins - partialSaved.coins) + (r.bonus - partialSaved.bonus);
        partialSaved = r;
        if (Math.floor(S.score) > s.best) s.best = Math.floor(S.score);
        if (!partial) { S.committed = true; s.runs = (s.runs || 0) + 1; partialSaved = { coins: 0, bonus: 0 }; }
        Store.persist();
    }

    function toMenu() {
        if (S.mode === 'PAUSED') commitRun(false);
        S.mode = 'MENU'; UI.hide('hud'); UI.hide('touch'); UI.only('menu'); UI.refreshMeta();
        Obstacles.reset(S.T); TrailSystem.reset(); player.visible = true; Sfx.setEngine(false, 0, false);
    }

    // returns true if the player died
    function damage(reason) {
        if (S.mode !== 'PLAYING' || window.__PR_GOD) return false;
        if (S.invuln > 0) return false;
        if (S.extra > 0) {
            S.extra--; S.heartsUsed++; S.invuln = CFG.INVULN_TIME; S.shake = 0.9;
            UI.hearts(S.extra); UI.hit(); UI.popup('LIFE LOST!', 'pink'); Sfx.crash();
            const p = player.position;
            Particles.burst(p.x, p.y, p.z, 50, [0xff3a6a, 0xffffff, 0xffa0b8], 18, 1.4, 0.8, { drag: 2.5 });
            if (reason === 'GROUND') { S.y = World.groundHeight(S.x, S.T) + 10; S.vy = 22; }
            if (reason === 'STORM') { S.y = CFG.MAX_Y - 12; S.vy = -12; World.lightning(); }
            S.combo = 1; UI.combo(1);
            return false;
        }
        crash(reason); return true;
    }

    function crash(reason) {
        S.mode = 'CRASH'; S.crashTimer = 1.5; S.crashReason = reason; S.shake = 1.4;
        Sfx.crash(); Sfx.setEngine(false, 0, false); UI.flash(0.6); UI.warn(null);
        if (reason === 'STORM') World.lightning();
        const p = player.position;
        Particles.burst(p.x, p.y, p.z, 120, [0xffe08a, 0xff8a1f, 0xff3d00, 0xffffff], 30, 2.4, 1.2, { drag: 2.2, grow: 1.5 });
        Particles.burst(p.x, p.y, p.z, 60, [0x333333, 0x555555, 0x222222], 14, 3.5, 2.2, { drag: 1.2, grav: -4, grow: 2.5 });
        player.visible = false;
        UI.hide('touch');
    }

    function gameOver() {
        S.mode = 'GAMEOVER';
        UI.hide('hud');
        const best0 = Store.save.best;
        const r = runReward();
        commitRun(false);
        const dist = Math.floor(S.score), rec = dist > best0 || (S.recordShown && dist >= Store.save.best);
        $('go-title').textContent = { STORM: 'CAUGHT BY THE STORM!', GROUND: 'YOU CRASHED!', OBS: 'COLLISION!' }[S.crashReason] || 'CRASHED!';
        $('go-record').classList.toggle('hidden', !rec);
        $('go-dist').textContent = U.fmt(dist);
        $('go-zone').textContent = 'Reached: ' + BIOMES[World.biomeIndex(meters()) % BIOMES.length].name + ' · LVL ' + level();
        $('go-c1').textContent = r.coins; $('go-c2').textContent = r.bonus;
        $('go-rings').textContent = S.rings; $('go-near').textContent = S.near;
        $('go-hearts').textContent = S.heartsUsed; $('go-combo').textContent = 'x' + S.maxCombo;
        $('go-total').textContent = U.fmt(r.coins + r.bonus);
        UI.only('gameover'); UI.refreshMeta();
    }

    // save progress if the tab is closed mid-run
    addEventListener('pagehide', () => { if (S.mode === 'PLAYING' || S.mode === 'PAUSED') commitRun(true); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'PLAYING') togglePause(); });

    /* ---------- buttons ---------- */
    $('btn-play').onclick = startGame;
    $('btn-retry').onclick = startGame;
    $('btn-restart-p').onclick = () => { commitRun(false); startGame(); };
    $('btn-resume').onclick = togglePause;
    $('btn-pause').onclick = togglePause;
    $('btn-menu-p').onclick = toMenu;
    $('btn-go-menu').onclick = toMenu;
    const openHangar = () => { Sfx.init(); Sfx.click(); if (S.mode === 'GAMEOVER') toMenu(); UI.only('hangar'); UI.openHangar(); };
    $('btn-hangar').onclick = openHangar;
    $('btn-go-hangar').onclick = openHangar;
    $('btn-hangar-close').onclick = () => { Sfx.click(); UI.closeHangar(); UI.only('menu'); UI.refreshMeta(); };
    $('btn-settings').onclick = () => { Sfx.init(); Sfx.click(); UI.settingsSync(); $('code-msg').classList.add('hidden'); UI.only('settings'); };
    $('btn-settings-close').onclick = () => { Sfx.click(); UI.only('menu'); UI.refreshMeta(); };
    document.querySelectorAll('#seg-quality button').forEach((b) => (b.onclick = () => { Store.save.quality = b.dataset.v; Store.persist(); applyQuality(); buildPlayer(); UI.settingsSync(); }));
    document.querySelectorAll('#seg-sound button').forEach((b) => (b.onclick = () => { Sfx.init(); if ((b.dataset.v === 'off') !== Sfx.isMuted()) Sfx.toggleMute(); UI.settingsSync(); }));
    $('btn-mute').onclick = () => { Sfx.init(); Sfx.toggleMute(); UI.settingsSync(); };
    UI.hangarInit(buildPlayer);
    const onSaveLoaded = () => { buildPlayer(); UI.refreshMeta(); UI.settingsSync(); };
    UI.settingsInit(onSaveLoaded);
    Store.onChange(onSaveLoaded);

    /* ---------- collision points ---------- */
    const hitPts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const hitR = [1.0, 0.6, 0.6, 0.45, 0.45];
    const tipW = [new THREE.Vector3(), new THREE.Vector3()], exW = new THREE.Vector3();
    function updateHitPoints() {
        player.updateMatrixWorld(true);
        const g = model.group;
        hitPts[0].set(0, 0, 0); hitPts[1].set(0, 0, -2.8); hitPts[2].set(0, 0.3, 2.6);
        hitPts[3].copy(model.tips[0]).multiplyScalar(0.88); hitPts[4].copy(model.tips[1]).multiplyScalar(0.88);
        hitPts.forEach((p) => g.localToWorld(p));
        tipW[0].copy(model.tips[0]); tipW[1].copy(model.tips[1]);
        g.localToWorld(tipW[0]); g.localToWorld(tipW[1]);
        exW.copy(model.exhausts[0] || new THREE.Vector3(0, 0, 3)); g.localToWorld(exW);
    }

    /* ---------- gameplay ---------- */
    function addCombo() { S.combo = Math.min(10, S.combo + 1); S.maxCombo = Math.max(S.maxCombo, S.combo); S.comboTimer = 3.2; UI.combo(S.combo); }

    function playUpdate(dt) {
        const st = PLANES[Store.save.plane];
        const m = meters();
        if (S.turbo) { S.turboLeft -= dt; if (S.turboLeft <= 0) S.turbo = false; }
        else if (S.turboCd > 0) S.turboCd = Math.max(0, S.turboCd - dt);
        if (S.comboTimer > 0) { S.comboTimer -= dt; if (S.comboTimer <= 0) { S.combo = 1; UI.combo(1); } }
        if (S.invuln > 0) { S.invuln -= dt; player.visible = S.invuln <= 0 || Math.floor(S.invuln * 12) % 2 === 0; }

        // speed grows with distance
        let target = Math.min(CFG.MAX_SPEED * (0.85 + st.accel * 0.12), CFG.BASE_SPEED + m * CFG.SPEED_GROWTH * (0.8 + st.accel * 0.2));
        if (input.brake) target *= 0.62;
        if (S.turbo) target += CFG.TURBO_ADD;
        S.speed = U.damp(S.speed, target, input.brake ? 3 : 2.2, dt);
        const fwd = S.speed * dt;
        S.T += fwd;
        S.score += fwd * CFG.METERS_PER_UNIT;

        if (!S.recordShown && Store.save.best > 200 && S.score > Store.save.best) { S.recordShown = true; UI.popup('NEW RECORD!', 'green'); Sfx.ring(); }

        // steering gets a bit stronger as speed rises
        const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        S.vx = U.damp(S.vx, steer * 46 * st.agility * (1 + difficulty(m) * 0.15), 5.5, dt);
        S.x += S.vx * dt;
        if (Math.abs(S.x) > CFG.BOUND_X) { S.x = Math.sign(S.x) * CFG.BOUND_X; S.vx *= 0.3; }

        if (input.up) S.vy += CFG.LIFT * st.lift * dt; else S.vy -= CFG.GRAVITY * dt;
        S.vy = U.clamp(S.vy, -36, 32 + st.lift * 4);
        S.y += S.vy * dt;

        const gh = World.groundHeight(S.x, S.T);
        if (S.y < gh + 1.1) { S.y = gh + 1.1; if (damage('GROUND')) return; }
        const stormZone = S.y > CFG.MAX_Y - 9;
        if (stormZone) { S.stormT -= dt; if (S.stormT <= 0) { S.stormT = U.rand(0.3, 0.9); World.lightning(); UI.flash(0.25); S.shake = Math.max(S.shake, 0.3); } }
        if (S.y > CFG.MAX_Y) { if (damage('STORM')) return; }

        S.roll = U.damp(S.roll, -S.vx / 46 * 0.85, 6, dt);
        S.pitch = U.damp(S.pitch, U.clamp(S.vy * 0.016, -0.5, 0.5), 7, dt);
        S.yaw = U.damp(S.yaw, -S.vx * 0.004, 6, dt);
        player.position.set(S.x, S.y, 0);
        player.rotation.set(S.pitch, S.yaw, S.roll, 'YXZ');
        updateHitPoints();

        const ctx = { T: S.T, forward: fwd, speed: S.speed, px: S.x, py: S.y, dt, time: S.time, meters: m };
        Obstacles.update(ctx, true);
        let warnSide = null;
        for (const e of Obstacles.list) {
            const z = e.obj.position.z;
            if (e.kind === 'coin' || e.kind === 'heart') {
                if (e.taken) continue;
                const dx = S.x - e.x, dy = S.y - e.obj.position.y, d = Math.hypot(dx, dy, z);
                const magnet = e.kind === 'coin' ? 9 : 4.5;
                if (d < magnet && z > -12) { e.x += dx * Math.min(1, dt * 7); e.baseY += dy * Math.min(1, dt * 7); }
                if (d < (e.kind === 'coin' ? 3.3 : 3.6)) {
                    e.taken = true; e.dead = true;
                    if (e.kind === 'coin') {
                        S.coins += 1; Sfx.coin();
                        Particles.burst(e.x, e.obj.position.y, z, 10, [0xffe27a, 0xffffff], 9, 0.8, 0.5, { drag: 3 });
                    } else {
                        S.extra = Math.min(CFG.MAX_EXTRA_LIVES, S.extra + 1); UI.hearts(S.extra, S.extra - 1);
                        Sfx.ring(); UI.popup('+1 LIFE ♥', 'pink'); UI.flash(0.2);
                        Particles.burst(e.x, e.obj.position.y, z, 40, [0xff3a6a, 0xffffff, 0xff9ab8], 14, 1.2, 0.8, { drag: 2.5 });
                    }
                }
                continue;
            }
            if (e.kind === 'ring') {
                if (!e.passed && z >= 0) {
                    e.passed = true;
                    if (Math.hypot(S.x - e.x, S.y - e.obj.position.y) < e.r - 0.6) {
                        addCombo(); const gain = 5 * S.combo; S.coins += gain; S.rings++; S.score += 20;
                        Sfx.ring(); UI.popup(`RING +${gain}`, 'gold');
                        for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; Particles.emit(e.x + Math.cos(a) * e.r, e.obj.position.y + Math.sin(a) * e.r, z, Math.cos(a) * 6, Math.sin(a) * 6, 0, 0xffd34d, 1.1, 0.7, { drag: 2 }); }
                    }
                }
                continue;
            }
            if (e.kind === 'cross' && z < -30 && z > -380) {
                const sx = e.x - S.x;
                if (Math.abs(sx) > 40) { warnSide = sx < 0 ? 'left' : 'right'; if (!e.warned) { e.warned = true; Sfx.warn(); } }
            }
            if (!e.hazard) continue;
            if (Math.abs(z) < e.depth + 8 || e.kind === 'cross' || e.kind === 'meteor') {
                let mn = Infinity;
                for (let i = 0; i < hitPts.length; i++) {
                    const d = e.sdf(hitPts[i]) - hitR[i];
                    if (d < 0) { if (damage('OBS')) return; mn = 0; break; }
                    if (d < mn) mn = d;
                }
                if (mn < e.minDist) e.minDist = mn;
            } else if (z > e.depth + 8 && !e.credited) {
                e.credited = true;
                if (e.minDist > 0 && e.minDist < 4.2) {
                    addCombo(); S.near++; const b = 15 * S.combo; S.score += b;
                    Sfx.near(); UI.popup(`CLOSE CALL! +${b}m`, 'cyan');
                }
            }
        }
        if (warnSide !== S.warnSide) { S.warnSide = warnSide; UI.warn(warnSide); }

        const bi = World.biomeIndex(m + BIOME_LEN * 0.08);
        if (bi !== S.biome) { const n = BIOMES[bi % BIOMES.length].name; if (S.biome !== -1) { UI.zone(n); Sfx.zone(); } else UI.setText('hud-zone', n); S.biome = bi; }

        Sfx.setEngine(true, U.clamp((S.speed - 50) / 260, 0, 1), input.up);
        const danger = Math.max(U.smooth(CFG.MAX_Y - 12, CFG.MAX_Y, S.y), 1 - U.smooth(gh + 1.5, gh + 7, S.y)) * 0.9;
        return { fwd, danger, storm: stormZone };
    }

    /* ---------- plane effects ---------- */
    function planeFx(dt, lifting) {
        model.props.forEach((p) => (p.rotation.z += dt * (35 + S.speed * 0.3)));
        if (model.group.userData.spin) model.group.userData.spin.rotation.z += dt * 4;
        const thr = (lifting ? 0.25 : 0) + U.clamp((S.speed - 50) / 230, 0, 1) * 0.5 + (S.turbo ? 1.1 : 0);
        model.flames.forEach((f) => f.scale.set(1 + (S.turbo ? 0.3 : 0), 1 + (S.turbo ? 0.3 : 0), 0.45 + thr + Math.random() * 0.2));
        const conf = TRAILS[Store.save.trail];
        if (conf.sparkle && Math.random() < 0.7 && player.visible) TrailSystem.sparkle(tipW[Math.random() < 0.5 ? 0 : 1], S.time);
        if (S.turbo) {
            for (let i = 0; i < 2; i++) Particles.emit(exW.x + U.rand(-0.3, 0.3), exW.y + U.rand(-0.3, 0.3), exW.z, U.rand(-2, 2), U.rand(-2, 2), U.rand(10, 20), U.pick([0x2ef2ff, 0x7a5cff, 0xffffff]), U.rand(0.5, 1.0), U.rand(0.25, 0.5), { drag: 3 });
        } else if (model.flames.length && Math.random() < 0.4) {
            Particles.emit(exW.x, exW.y, exW.z, U.rand(-1, 1), U.rand(-1, 1), U.rand(6, 10), 0xffa040, U.rand(0.3, 0.6), 0.25, { drag: 3 });
        }
    }

    /* ---------- camera ---------- */
    const lookT = new THREE.Vector3();
    function chaseCamera(dt) {
        const s01 = U.clamp((S.speed - 50) / 240, 0, 1);
        camera.fov = U.damp(camera.fov, 60 + s01 * 16 + (S.turbo ? 10 : 0), 4, dt); camera.updateProjectionMatrix();
        const ext = Math.max(0, 1.25 - camera.aspect) * 20;
        const cx = S.x * 0.78, cy = S.y + 4.6 + ext * 0.18 - S.vy * 0.035, cz = 15 + ext - s01 * 2 + (S.turbo ? 1.5 : 0);
        camera.position.x = U.damp(camera.position.x, cx, 7, dt);
        camera.position.y = U.damp(camera.position.y, cy, 6, dt);
        camera.position.z = U.damp(camera.position.z, cz, 4, dt);
        lookT.set(S.x * 0.9, S.y + 0.8 + S.vy * 0.02, -42);
        camera.lookAt(lookT);
        camera.rotateZ(S.roll * 0.22);
        applyShake(dt);
    }
    function applyShake(dt) {
        if (S.shake > 0) {
            const a = S.shake * S.shake;
            camera.position.x += (Math.random() - 0.5) * a * 1.6; camera.position.y += (Math.random() - 0.5) * a * 1.6;
            S.shake = Math.max(0, S.shake - dt * 1.6);
        }
    }

    /* ---------- menu demo flight ---------- */
    let demoT = 0;
    function demoUpdate(dt) {
        demoT += dt;
        const spd = 60; S.speed = spd;
        const fwd = spd * dt; S.T += fwd;
        const nx = Math.sin(demoT * 0.35) * 16, ny = 28 + Math.sin(demoT * 0.6) * 6;
        const vx = (nx - S.x) / Math.max(dt, 0.001), vy = (ny - S.y) / Math.max(dt, 0.001);
        S.x = nx; S.y = ny;
        S.roll = U.damp(S.roll, -vx * 0.04, 3, dt); S.pitch = U.damp(S.pitch, vy * 0.02, 3, dt);
        player.position.set(S.x, S.y, 0); player.rotation.set(S.pitch, -vx * 0.006, S.roll, 'YXZ');
        updateHitPoints();
        camera.fov = U.damp(camera.fov, 55, 3, dt); camera.updateProjectionMatrix();
        const side = innerWidth > 760 ? 1 : 0;
        camera.position.set(S.x - 9 * side + Math.sin(demoT * 0.2) * 2, S.y + 4, 14 + (1 - side) * 10);
        lookT.set(S.x + 3 * side, S.y + 0.5, -30); camera.lookAt(lookT);
        Obstacles.update({ T: S.T, forward: fwd, speed: spd, px: S.x, py: S.y, dt, time: S.time, meters: 0 }, false);
        return fwd;
    }

    /* ---------- loop ---------- */
    let last = performance.now(), lastHud = 0;
    function frame(now) {
        requestAnimationFrame(frame);
        const dt = Math.min((now - last) / 1000, 0.05); last = now;
        S.time += dt;
        let fwd = 0;

        if (S.mode === 'PLAYING') {
            const info = playUpdate(dt);
            if (S.mode === 'PLAYING' && info) {
                fwd = info.fwd;
                planeFx(dt, input.up);
                chaseCamera(dt);
                if (now - lastHud > 50) { lastHud = now; UI.hud({ score: S.score, coins: S.coins, speed: S.speed, y: S.y, turbo: S.turbo, turboLeft: S.turboLeft, turboCd: S.turboCd, danger: info.danger, storm: info.storm, meters: meters(), level: level() }); }
            }
        } else if (S.mode === 'CRASH') {
            S.crashTimer -= dt;
            S.speed = U.damp(S.speed, 0, 2, dt); fwd = S.speed * dt * 0.3; S.T += fwd;
            Obstacles.update({ T: S.T, forward: fwd, speed: S.speed, px: S.x, py: S.y, dt, time: S.time, meters: meters() }, false);
            lookT.set(S.x, S.y, 0); camera.lookAt(lookT); applyShake(dt);
            if (S.crashTimer <= 0) gameOver();
        } else if (S.mode === 'MENU') {
            fwd = demoUpdate(dt); planeFx(dt, false);
        }

        if (S.mode !== 'PAUSED') {
            const flying = S.mode === 'PLAYING' || S.mode === 'MENU';
            TrailSystem.update(S.T, flying ? tipW : null, flying ? exW : null, S.roll, S.turbo && S.mode === 'PLAYING', S.time, S.mode !== 'GAMEOVER');
            Particles.update(dt, fwd);
            SpeedLines.update(dt, S.mode === 'PLAYING' ? U.clamp((S.speed - 50) / 240, 0, 1) : 0, S.turbo && S.mode === 'PLAYING');
            World.update(S.T, S.x, S.y, camera, dt, S.time, S.mode === 'PLAYING');
        }
        renderer.render(scene, camera);
    }

    addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

    /* ---------- start ---------- */
    applyQuality();
    buildPlayer();
    UI.refreshMeta();
    UI.settingsSync();
    UI.hearts(0);
    UI.only('menu');
    $('loading').classList.add('hidden');
    requestAnimationFrame((t) => { last = t; frame(t); });

    window.__PR = { S, input, startGame, Obstacles, buildPlayer };
})();
