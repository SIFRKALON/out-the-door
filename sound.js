// Sound: a quiet, generated city soundscape. Off until you turn it on (iPhone needs a tap first).
// Everything plays inside one shared "station": a soft tiled-hall reverb that glues the layers together,
// and a gentle limiter so nothing ever spikes when two things happen at once.
// - a low warm hum, like the city through a window, that slowly breathes
// - now and then an el train rolls by, left to right: a swelling rumble with soft clacks over the rail joints
// - a subway passing underneath: a long, deep rumble you feel through the floor, tuned to the chord
// - the two rumbles take turns, with quiet between them, so it never piles up
// - rain or wind when the weather says so (rain is a soft patter, not hiss); snow muffles everything
// - a few soft bell tones from around the room, tuned to the hour: a bright chord by day, a hushed one at night
// - very rarely a far-off two-note horn, softened so it sounds like it's blocks away
const Sound = (() => {
  let ac = null, master = null, muffle = null, verb = null, on = false;
  let hum = null, rain = null, wind = null, breath = null;
  let st = { night: false, wx: null };
  let busyUntil = 0;                 // when the current rumble ends, so the next one waits its turn
  const timers = [], bufs = {};

  function noiseBuffer(kind) {   // 4 seconds of looped noise; "brown" is deep, "pink" is soft, "white" is hiss (made once)
    if (bufs[kind]) return bufs[kind];
    const len = ac.sampleRate * 4, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === "pink") { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
      else d[i] = w;
    }
    return (bufs[kind] = b);
  }

  // a tiled hall: about 2.6 seconds of tail, darker as it fades, slightly different in each ear
  function hall() {
    const len = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) {
        const x = i / len, k = 0.5 - 0.42 * x;                  // the tail loses its brightness as it decays
        lp += k * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - x, 2.6) * (i < ac.sampleRate * 0.012 ? i / (ac.sampleRate * 0.012) : 1);
      }
    }
    const c = ac.createConvolver(); c.buffer = ir; return c;
  }

  // where a sound sits left to right, and how much of it reaches the hall
  function out(pan = 0, wet = 0.25) {
    const p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    if (p.pan) p.pan.value = pan;
    p.connect(muffle);
    if (wet) { const s = ac.createGain(); s.gain.value = wet; p.connect(s).connect(verb); }
    return p;
  }

  function loop(buf, filters, gain, dest) {
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    let node = src; const fs = filters.map(([type, freq, q]) => { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; node.connect(f); node = f; return f; });
    const g = ac.createGain(); g.gain.value = gain;
    node.connect(g).connect(dest); src.start(0, Math.random() * 3);
    return { src, f: fs[0], g };
  }
  const fade = (param, to, secs) => { const t = ac.currentTime; param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(to, t + secs); };
  const vary = (x, by = 0.2) => x * (1 - by + Math.random() * by * 2);   // nothing plays exactly the same twice

  // Rumbles take turns: if one is still going, try again a little after it ends.
  function rumble(fn) {
    return () => {
      if (!on) return;
      const now = ac.currentTime;
      if (now < busyUntil + 6) { timers.push(setTimeout(rumble(fn), (busyUntil + 6 - now + Math.random() * 4) * 1000)); return; }
      busyUntil = now + fn();
    };
  }

  // a train rolls past, left to right: rumble swells and fades over ~9 seconds, with clacks over the joints
  function trainBy() {
    const t = ac.currentTime, dur = vary(9, 0.15), dir = Math.random() < 0.5 ? 1 : -1;
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null, dest = out(0, 0.3);
    const bus = ac.createGain(); bus.gain.value = 1;
    if (pan) { pan.pan.setValueAtTime(-0.7 * dir, t); pan.pan.linearRampToValueAtTime(0.7 * dir, t + dur); bus.connect(pan).connect(dest); } else bus.connect(dest);
    const src = ac.createBufferSource(); src.buffer = noiseBuffer("brown"); src.loop = true;
    const f = ac.createBiquadFilter(); f.type = "lowpass";
    const g = ac.createGain(), top = vary(0.42);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(top, t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    f.frequency.setValueAtTime(90, t); f.frequency.linearRampToValueAtTime(260, t + dur * 0.45); f.frequency.linearRampToValueAtTime(90, t + dur);
    src.connect(f).connect(g).connect(bus); src.start(t, Math.random() * 3); src.stop(t + dur + 0.1);
    const low = ac.createOscillator(), lg = ac.createGain(); low.frequency.value = st.night ? 49.0 : 65.41;   // G1 at night, C2 by day
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0.08, t + dur * 0.45); lg.gain.linearRampToValueAtTime(0, t + dur);
    low.connect(lg).connect(bus); low.start(t); low.stop(t + dur + 0.1);
    // clack-clack, clack-clack: pairs of soft, rounded thuds, loudest as it passes
    for (let k = 0; k < 14; k++) {
      const at = t + 1.2 + k * 0.5 + (k % 2 ? 0.12 : 0), near = 1 - Math.abs((at - t) / dur - 0.45) * 2;
      if (near <= 0) continue;
      const b = ac.createBufferSource(); b.buffer = noiseBuffer("pink");
      const bf = ac.createBiquadFilter(); bf.type = "bandpass"; bf.frequency.value = vary(620, 0.1); bf.Q.value = 2.2;
      const bg = ac.createGain(); bg.gain.setValueAtTime(0.0001, at); bg.gain.exponentialRampToValueAtTime(0.07 * near, at + 0.006); bg.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      b.connect(bf).connect(bg).connect(bus); b.start(at, Math.random() * 3); b.stop(at + 0.13);
    }
    return dur;
  }

  // a train underneath: rolls in, holds, rolls away (~14 s). Noise for the weight, plus the chord's root and fifth
  // very low and soft so it hums in tune with the bells instead of droning. Phone speakers lose the deepest part,
  // so there's an octave-up layer you can actually hear.
  function underneath() {
    const t = ac.currentTime, dur = 12 + Math.random() * 5, peak = dur * (0.35 + Math.random() * 0.2), dest = out(0, 0.18);
    const env = (param, top) => { param.setValueAtTime(0.0001, t); param.linearRampToValueAtTime(top, t + peak); param.setValueAtTime(top, t + peak + 1.5); param.linearRampToValueAtTime(0.0001, t + dur); };
    const src = ac.createBufferSource(); src.buffer = noiseBuffer("brown"); src.loop = true;
    const f = ac.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 0.8;
    f.frequency.setValueAtTime(70, t); f.frequency.linearRampToValueAtTime(190, t + peak); f.frequency.linearRampToValueAtTime(70, t + dur);
    const g = ac.createGain(); env(g.gain, vary(0.36));
    const wob = ac.createOscillator(), wg = ac.createGain(); wob.frequency.value = vary(2.3, 0.1); wg.gain.value = 0.07;   // the wheels' slow throb
    wob.connect(wg).connect(g.gain);
    src.connect(f).connect(g).connect(dest); src.start(t, Math.random() * 3); src.stop(t + dur + 0.2); wob.start(t); wob.stop(t + dur + 0.2);
    const root = st.night ? 49.0 : 65.41, notes = [[root, 0.06], [root * 1.5, 0.03], [root * 2, 0.028], [root * 3, 0.011]];   // root, fifth, octave, fifth above
    notes.forEach(([fr, v]) => {
      const o = ac.createOscillator(), og = ac.createGain(); o.type = "sine"; o.frequency.value = fr;
      o.detune.setValueAtTime(-12, t); o.detune.linearRampToValueAtTime(8, t + peak); o.detune.linearRampToValueAtTime(-15, t + dur);   // a touch of doppler
      env(og.gain, v); o.connect(og).connect(dest); o.start(t); o.stop(t + dur + 0.2);
    });
    return dur;
  }

  // soft bells from around the room: a few notes of a chord, unhurried, each a slightly different loudness,
  // with a faint shimmer partial and a long tail in the hall
  const DAY = [261.63, 329.63, 392.0, 440.0, 523.25, 659.25];      // C E G A C E: open, sunny
  const NIGHT = [196.0, 246.94, 293.66, 369.99, 440.0, 587.33];    // G B D F# A D: hushed, a little starry
  function bells() {
    if (!on) return;
    const set = st.night ? NIGHT : DAY, t = ac.currentTime, n = 2 + Math.floor(Math.random() * 3);
    let prev = -1;
    for (let k = 0, at = t; k < n; k++, at += vary(1.5, 0.4)) {
      let i; do { i = Math.floor(Math.random() * set.length); } while (i === prev); prev = i;
      const f = set[i], vel = vary(0.8, 0.25) * (st.night ? 0.75 : 1), dest = out((Math.random() - 0.5) * 1.1, 0.55);
      [[1, 0.045], [2.0, 0.01], [3.0, 0.004], [4.07, 0.002]].forEach(([m, v]) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f * m;
        const len = m === 1 ? 5.5 : 5.5 / m;   // overtones fade first, like a real bell
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v * vel, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        o.connect(g).connect(dest); o.start(at); o.stop(at + len + 0.1);
      });
    }
  }

  // a horn, blocks away: two soft notes through a low filter, off to one side
  function horn() {
    if (!on || st.night) return;
    const t = ac.currentTime, f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 650; f.connect(out(Math.random() < 0.5 ? -0.6 : 0.6, 0.45));
    [[392, 0, 0.22], [392, 0.32, 0.4]].forEach(([fr, at, len]) => {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
      o.type = "sawtooth"; o2.type = "sawtooth"; o.frequency.value = fr; o2.frequency.value = fr * 1.26;   // a major-third honk, in key
      g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(0.009, t + at + 0.03); g.gain.setValueAtTime(0.009, t + at + len); g.gain.linearRampToValueAtTime(0, t + at + len + 0.08);
      o.connect(g); o2.connect(g); g.connect(f); o.start(t + at); o2.start(t + at); o.stop(t + at + len + 0.1); o2.stop(t + at + len + 0.1);
    });
  }

  function every(fn, a, b) {   // run fn at random intervals between a and b seconds
    const go = () => { fn(); timers.push(setTimeout(go, (a + Math.random() * (b - a)) * 1000)); };
    timers.push(setTimeout(go, (a * 0.3 + Math.random() * a * 0.4) * 1000));
  }

  function applyWeather() {
    if (!on) return;
    const k = st.wx?.kind;
    fade(rain.g.gain, k === "rain" || k === "storm" ? (st.wx.heavy || k === "storm" ? 0.2 : 0.12) : 0, 3);
    fade(wind.g.gain, (st.wx?.wind ?? 0) >= 18 ? 0.07 : 0.0, 4);
    fade(muffle.frequency, k === "snow" ? 900 : 12000, 3);   // snow hushes the city
    fade(hum.g.gain, st.night ? 0.11 : 0.15, 4);
    fade(master.gain, st.night ? 0.5 : 0.6, 3);              // a little quieter at night
  }

  return {
    start() {
      if (on) return;
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      ac.resume();
      master = ac.createGain(); master.gain.value = 0;
      const limit = ac.createDynamicsCompressor();             // keeps overlaps smooth instead of loud
      limit.threshold.value = -20; limit.knee.value = 14; limit.ratio.value = 3; limit.attack.value = 0.02; limit.release.value = 0.4;
      master.connect(limit).connect(ac.destination);
      muffle = ac.createBiquadFilter(); muffle.type = "lowpass"; muffle.frequency.value = 12000; muffle.connect(master);
      verb = hall(); const wet = ac.createGain(); wet.gain.value = 0.9; verb.connect(wet).connect(muffle);
      const brown = noiseBuffer("brown"), pink = noiseBuffer("pink");
      hum = loop(brown, [["lowpass", 220, 0.5]], 0.15, out(0, 0.12));
      rain = loop(pink, [["highpass", 700, 0.5], ["lowpass", 6500, 0.4]], 0, out(0, 0.35));   // a soft patter, not hiss
      wind = loop(brown, [["bandpass", 500, 0.6]], 0, out(0, 0.2));
      // the hum breathes: its tone and level drift very slowly, so it never feels like a fan
      breath = ac.createOscillator(); breath.frequency.value = 0.045;
      const bf = ac.createGain(); bf.gain.value = 55; breath.connect(bf).connect(hum.f.frequency);
      const bg = ac.createGain(); bg.gain.value = 0.025; breath.connect(bg).connect(hum.g.gain);
      breath.start();
      on = true; busyUntil = 0;
      fade(master.gain, st.night ? 0.5 : 0.6, 2.5);
      st.applied = false; applyWeather();
      every(rumble(trainBy), 40, 95);
      every(rumble(underneath), 35, 80);
      every(bells, 25, 60);
      every(horn, 150, 400);
    },
    stop() {
      if (!on) return;
      on = false;
      timers.splice(0).forEach(clearTimeout);
      fade(master.gain, 0, 1.2);
      const old = [hum, rain, wind];
      const br = breath;
      setTimeout(() => { old.forEach(n => { try { n.src.stop(); } catch (e) {} }); try { br.stop(); } catch (e) {} }, 1400);
    },
    pause(hidden) { if (ac && on) hidden ? ac.suspend() : ac.resume(); },
    set(s) {   // only re-fade when something actually changed (render calls this every second)
      const key = o => JSON.stringify([o.night, o.wx?.kind, o.wx?.heavy, (o.wx?.wind ?? 0) >= 18]);
      const before = key(st); st = { ...st, ...s };
      if (key(st) !== before || !st.applied) { st.applied = true; applyWeather(); }
    },
    get on() { return on; },
    // for trying it out: play one of each on demand
    trainBy() { if (on) busyUntil = ac.currentTime + trainBy(); },
    underneath() { if (on) busyUntil = ac.currentTime + underneath(); },
    bells() { bells(); },
    horn() { horn(); },
  };
})();
