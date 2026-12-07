/* =========================================================================
   AUDIO — efectos sintetizados (sin archivos externos)
   ========================================================================= */
const Sfx = (() => {
    let ctx = null, master = null, engineOsc = null, engineGain = null, windGain = null, windFilter = null;
    let muted = Store.save.muted;

    function init() {
        if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);

        // motor
        engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 60;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
        engineGain = ctx.createGain(); engineGain.gain.value = 0;
        engineOsc.connect(lp); lp.connect(engineGain); engineGain.connect(master); engineOsc.start();

        // viento (ruido filtrado)
        const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
        windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 600; windFilter.Q.value = 0.6;
        windGain = ctx.createGain(); windGain.gain.value = 0;
        noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master); noise.start();
    }

    function tone(freq, type, dur, vol = 0.2, slideTo = null, delay = 0) {
        if (!ctx) return;
        const t = ctx.currentTime + delay;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, t);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
    }

    function noiseBurst(dur, vol, freq) {
        if (!ctx) return;
        const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
        const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
        const src = ctx.createBufferSource(); src.buffer = buf;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
        const g = ctx.createGain(); g.gain.value = vol;
        src.connect(f); f.connect(g); g.connect(master); src.start();
    }

    return {
        init,
        setEngine(on, speed01, lifting) {
            if (!ctx) return;
            const t = ctx.currentTime;
            engineGain.gain.setTargetAtTime(on ? 0.05 + speed01 * 0.04 : 0, t, 0.15);
            engineOsc.frequency.setTargetAtTime(55 + speed01 * 70 + (lifting ? 14 : 0), t, 0.2);
            windGain.gain.setTargetAtTime(on ? 0.03 + speed01 * 0.09 : 0, t, 0.2);
            windFilter.frequency.setTargetAtTime(500 + speed01 * 1400, t, 0.2);
        },
        coin() { tone(1318, 'sine', 0.12, 0.14); tone(1760, 'sine', 0.14, 0.1, null, 0.05); },
        ring() { tone(660, 'triangle', 0.16, 0.2); tone(990, 'triangle', 0.2, 0.2, null, 0.08); tone(1320, 'triangle', 0.3, 0.16, null, 0.16); },
        near() { tone(900, 'square', 0.08, 0.06, 1400); },
        turbo() { tone(140, 'sawtooth', 0.7, 0.18, 520); noiseBurst(0.6, 0.25, 2200); },
        zone() { tone(523, 'sine', 0.3, 0.12); tone(784, 'sine', 0.4, 0.12, null, 0.12); },
        click() { tone(700, 'sine', 0.05, 0.08); },
        buy() { tone(880, 'triangle', 0.1, 0.15); tone(1320, 'triangle', 0.18, 0.15, null, 0.08); },
        warn() { tone(440, 'square', 0.12, 0.05); },
        crash() { noiseBurst(1.2, 0.7, 900); tone(110, 'sawtooth', 0.8, 0.3, 30); },
        toggleMute() {
            muted = !muted; Store.save.muted = muted; Store.persist();
            if (master) master.gain.value = muted ? 0 : 0.7;
            return muted;
        },
        isMuted: () => muted
    };
})();
