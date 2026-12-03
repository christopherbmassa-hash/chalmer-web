/* ✿ CATCH THE PANTS ✿
   A psychedelic desert-dream mini game for Chalmer's "Yoga Pants".
   Plain canvas + Web Audio, no libraries. */
(() => {
  "use strict";

  /* ================= setup ================= */
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);

  const ui = {
    hud: $("hud"), score: $("score"), combo: $("combo"), vibe: $("vibe"), lives: $("lives"),
    title: $("title-screen"), pause: $("pause-screen"), over: $("over-screen"),
    start: $("start-btn"), resume: $("resume-btn"), again: $("again-btn"),
    pauseBtn: $("pause-btn"), mute: $("mute-btn"),
    finalScore: $("final-score"), bestTitle: $("best-title"), bestOver: $("best-over"), rank: $("rank"),
  };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BEST_KEY = "chalmer-yoga-best";
  const MUTE_KEY = "chalmer-yoga-muted";
  const MAX_LIVES = 3;
  const POINTS_PER_VIBE = 15;
  const VIBES = ["MOUNTAIN POSE", "DOWNWARD DOG", "WARRIOR II", "TREE POSE", "HAPPY BABY", "FULL LOTUS", "COSMIC SAVASANA"];
  const CATCH_WORDS = ["NAMASTE!", "STRETCHY!", "FAR OUT!", "GROOVY!", "OM NOM OM", "SO FLEXIBLE", "BENDY!", "GOOD. HUMAN.", "DESERT SOUL!"];
  const OUCH_WORDS = ["OUCH!", "PRICKLY!", "YEOWCH!", "NOT A PANT!"];

  let W = 0, H = 0, S = 1, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = Math.max(0.6, Math.min(1.3, Math.min(W, H) / 760));
    player.y = H - 70 * S;
    player.w = Math.max(96, Math.min(170, W * 0.15)) * (S < 0.8 ? 1.1 : 1);
    player.h = 62 * S;
    player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x || W / 2));
    player.tx = player.x;
  };

  /* ================= state ================= */
  const player = { x: 0, tx: 0, y: 0, w: 120, h: 60, tilt: 0, squash: 0 };
  let state = "title"; // title | play | paused | over
  let items = [], particles = [], texts = [];
  let score = 0, lives = MAX_LIVES, combo = 0, bestCombo = 0, level = 0;
  let spawnTimer = 0, demoTimer = 0;
  let shake = 0, flash = 0, flashRGB = "255,40,80", time = 0;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  const keys = { left: false, right: false };

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  /* ================= audio ================= */
  let actx = null, master = null, drone = null;
  let muted = localStorage.getItem(MUTE_KEY) === "1";
  const initAudio = () => {
    if (actx) { if (actx.state === "suspended") actx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(actx.destination);
  };
  const env = (dur, vol) => {
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(vol, actx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    g.connect(master);
    return g;
  };
  const sweep = (type, f0, f1, dur, vol, delay = 0) => {
    if (!actx) return;
    const t = actx.currentTime + delay;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  };
  const sfx = {
    catch(c) {
      const f = 330 * Math.pow(2, Math.min(c, 24) / 12);
      sweep("triangle", f, f * 2, 0.14, 0.25);
    },
    gold() { [523, 659, 784, 1047].forEach((f, i) => sweep("square", f, f * 1.01, 0.12, 0.08, i * 0.06)); },
    lotus() { [392, 494, 587, 784].forEach((f) => sweep("sine", f, f, 0.9, 0.08)); },
    ouch() {
      sweep("sawtooth", 160, 50, 0.35, 0.2);
      if (!actx) return;
      const buf = actx.createBuffer(1, actx.sampleRate * 0.2, actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = actx.createBufferSource();
      s.buffer = buf; s.connect(env(0.2, 0.2)); s.start();
    },
    miss() { sweep("sine", 300, 180, 0.12, 0.06); },
    level() { [392, 523, 659, 784, 1047].forEach((f, i) => sweep("triangle", f, f, 0.18, 0.12, i * 0.07)); },
    over() { sweep("sawtooth", 440, 60, 1.2, 0.15); sweep("sine", 220, 40, 1.4, 0.15); },
  };
  // a slow, warbly "om" pad while you play
  const startDrone = () => {
    if (!actx || drone) return;
    const g = actx.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.05, actx.currentTime + 1.5);
    g.connect(master);
    const lfo = actx.createOscillator();
    const lfoGain = actx.createGain();
    lfo.frequency.value = 0.25; lfoGain.gain.value = 3;
    lfo.connect(lfoGain);
    const oscs = [110, 164.81, 220.5].map((f, i) => {
      const o = actx.createOscillator();
      o.type = i === 1 ? "triangle" : "sine";
      o.frequency.value = f;
      lfoGain.connect(o.frequency);
      o.connect(g); o.start();
      return o;
    });
    lfo.start();
    drone = { g, oscs, lfo };
  };
  const stopDrone = () => {
    if (!drone || !actx) return;
    const d = drone; drone = null;
    d.g.gain.cancelScheduledValues(actx.currentTime);
    d.g.gain.setValueAtTime(d.g.gain.value, actx.currentTime);
    d.g.gain.linearRampToValueAtTime(0, actx.currentTime + 0.6);
    setTimeout(() => { d.oscs.forEach((o) => o.stop()); d.lfo.stop(); }, 700);
  };
  const setMuted = (m) => {
    muted = m;
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
    ui.mute.classList.toggle("off", m);
    ui.mute.setAttribute("aria-label", m ? "Unmute sound" : "Mute sound");
    if (master) master.gain.value = m ? 0 : 0.5;
  };

  /* ================= pants patterns ================= */
  const makePattern = (draw, size = 48) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d"), size);
    return ctx.createPattern(c, "repeat");
  };
  const PATTERNS = [
    makePattern((g, s) => { // tie-dye swirl
      for (let r = s; r > 0; r -= 6) {
        g.fillStyle = `hsl(${(r * 9) % 360},95%,60%)`;
        g.beginPath(); g.arc(s / 2, s / 2, r, 0, Math.PI * 2); g.fill();
      }
    }, 64),
    makePattern((g, s) => { // zebra stripes
      g.fillStyle = "#ff5fa2"; g.fillRect(0, 0, s, s);
      g.fillStyle = "#1a0030";
      for (let i = -s; i < s * 2; i += 14) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 7, 0); g.lineTo(i + 7 - s, s); g.lineTo(i - s, s); g.fill();
      }
    }),
    makePattern((g, s) => { // checkerboard
      g.fillStyle = "#b6ff3b"; g.fillRect(0, 0, s, s);
      g.fillStyle = "#7a3bff";
      g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2);
    }, 28),
    makePattern((g, s) => { // polka dots
      g.fillStyle = "#3bf2ff"; g.fillRect(0, 0, s, s);
      g.fillStyle = "#ffd23b";
      [[8, 8], [32, 20], [16, 36], [40, 42]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); });
    }),
    makePattern((g, s) => { // galaxy
      g.fillStyle = "#24004a"; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 18; i++) {
        g.fillStyle = `hsla(${rand(180, 320)},100%,${rand(70, 100)}%,${rand(0.5, 1)})`;
        g.fillRect(rand(0, s), rand(0, s), rand(1, 3), rand(1, 3));
      }
    }),
    makePattern((g, s) => { // rainbow bands
      for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(${i * 60},90%,58%)`; g.fillRect(0, (i * s) / 6, s, s / 6 + 1); }
    }),
  ];
  const WAIST = ["#ffd23b", "#3bf2ff", "#ff5fa2", "#b6ff3b", "#ffffff", "#ff8a3b"];

  /* ================= drawing helpers ================= */
  const pantsPath = (s) => {
    const w = s * 0.62;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -s / 2);
    ctx.lineTo(w / 2, -s / 2);
    ctx.lineTo(w / 2 + s * 0.02, -s * 0.05);
    ctx.quadraticCurveTo(w / 2 + s * 0.04, s * 0.3, w / 2 + s * 0.14, s / 2); // bell bottom
    ctx.lineTo(s * 0.05, s / 2);
    ctx.lineTo(0, -s * 0.08);
    ctx.lineTo(-s * 0.05, s / 2);
    ctx.lineTo(-w / 2 - s * 0.14, s / 2);
    ctx.quadraticCurveTo(-w / 2 - s * 0.04, s * 0.3, -w / 2 - s * 0.02, -s * 0.05);
    ctx.closePath();
  };

  const drawPants = (it) => {
    const s = it.size;
    pantsPath(s);
    if (it.type === "gold") {
      const gr = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
      gr.addColorStop(0, "#fff6b0"); gr.addColorStop(0.5, "#ffc21b"); gr.addColorStop(1, "#c97a00");
      ctx.fillStyle = gr;
    } else {
      ctx.fillStyle = PATTERNS[it.pattern];
    }
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#120022"; ctx.stroke();
    // waistband
    const w = s * 0.62;
    ctx.fillStyle = it.type === "gold" ? "#fff" : WAIST[it.pattern];
    ctx.fillRect(-w / 2, -s / 2, w, s * 0.11);
    ctx.strokeRect(-w / 2, -s / 2, w, s * 0.11);
    if (it.type === "gold") { // sparkle
      const tw = (Math.sin(time * 10 + it.seed) + 1) / 2;
      drawStar(s * 0.3, -s * 0.25, s * 0.12 * (0.5 + tw), "#fff");
      drawStar(-s * 0.25, s * 0.2, s * 0.08 * (1.5 - tw), "#fff");
    }
  };

  const drawStar = (x, y, r, color) => {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.35 : r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  };

  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  };

  const drawCactus = (it) => {
    const s = it.size;
    ctx.fillStyle = "#2fbf4a"; ctx.strokeStyle = "#0b3a14"; ctx.lineWidth = 3;
    roundRect(-s * 0.14, -s / 2, s * 0.28, s, s * 0.14); ctx.fill(); ctx.stroke();
    roundRect(-s * 0.42, -s * 0.15, s * 0.16, s * 0.4, s * 0.08); ctx.fill(); ctx.stroke();
    roundRect(-s * 0.42, s * 0.12, s * 0.3, s * 0.13, s * 0.06); ctx.fill();
    roundRect(s * 0.26, -s * 0.3, s * 0.16, s * 0.4, s * 0.08); ctx.fill(); ctx.stroke();
    roundRect(s * 0.12, -s * 0.02, s * 0.3, s * 0.13, s * 0.06); ctx.fill();
    // spines
    ctx.strokeStyle = "#fff6c8"; ctx.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) {
      const y = -s * 0.4 + i * s * 0.13;
      ctx.beginPath(); ctx.moveTo(-s * 0.14, y); ctx.lineTo(-s * 0.22, y - 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.14, y + 6); ctx.lineTo(s * 0.22, y + 3); ctx.stroke();
    }
    // grumpy face
    ctx.fillStyle = "#120022";
    ctx.beginPath(); ctx.arc(-s * 0.06, -s * 0.3, 2.5, 0, 7); ctx.arc(s * 0.06, -s * 0.3, 2.5, 0, 7); ctx.fill();
    ctx.strokeStyle = "#120022"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.38); ctx.lineTo(-s * 0.02, -s * 0.34);
    ctx.moveTo(s * 0.1, -s * 0.38); ctx.lineTo(s * 0.02, -s * 0.34); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -s * 0.18, s * 0.05, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    // a flower on top, because desert
    ctx.fillStyle = "#ff5fa2";
    ctx.beginPath(); ctx.arc(0, -s * 0.52, s * 0.07, 0, 7); ctx.fill();
  };

  const drawLotus = (it) => {
    const s = it.size;
    const petals = 8;
    for (let i = 0; i < petals; i++) {
      ctx.save();
      ctx.rotate((i / petals) * Math.PI * 2 + time);
      ctx.fillStyle = `hsl(${320 + i * 6},90%,${70 + (i % 2) * 10}%)`;
      ctx.beginPath(); ctx.ellipse(0, -s * 0.25, s * 0.13, s * 0.28, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#ffd23b";
    ctx.beginPath(); ctx.arc(0, 0, s * 0.13, 0, 7); ctx.fill();
  };

  const drawBasket = () => {
    const { x, y, w, h } = player;
    const sq = player.squash;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(player.tilt);
    ctx.scale(1 + sq * 0.18, 1 - sq * 0.18);
    // glow aura
    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, w * 0.9);
    aura.addColorStop(0, `hsla(${(time * 90) % 360},100%,70%,.45)`);
    aura.addColorStop(1, "hsla(0,0%,0%,0)");
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, 0, w * 0.9, 0, 7); ctx.fill();
    // basket body (trapezoid)
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2);
    ctx.lineTo(w * 0.38, h / 2); ctx.lineTo(-w * 0.38, h / 2); ctx.closePath();
    ctx.fillStyle = "#d9973f"; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#5a3210"; ctx.stroke();
    // weave
    ctx.save(); ctx.clip();
    ctx.strokeStyle = "rgba(90,50,16,.55)"; ctx.lineWidth = 2;
    for (let i = -w; i < w; i += 12) { ctx.beginPath(); ctx.moveTo(i, -h / 2); ctx.lineTo(i + h * 0.6, h / 2); ctx.stroke(); }
    for (let j = -h / 2; j < h / 2; j += 10) { ctx.beginPath(); ctx.moveTo(-w, j); ctx.lineTo(w, j); ctx.stroke(); }
    ctx.restore();
    // rim
    ctx.fillStyle = "#8b5a24";
    roundRect(-w / 2 - 6, -h / 2 - 7, w + 12, 13, 6); ctx.fill();
    // label
    ctx.fillStyle = "#fff6e0";
    roundRect(-w * 0.32, -h * 0.12, w * 0.64, h * 0.38, 4); ctx.fill();
    ctx.fillStyle = "#5a3210";
    ctx.font = `bold ${Math.round(h * 0.24)}px Karla, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("CHALMER", 0, h * 0.07);
    // little feet doing a little dance
    ctx.fillStyle = "#5a3210";
    const step = Math.sin(time * 12) * (Math.abs(player.tx - player.x) > 2 ? 4 : 0);
    ctx.beginPath(); ctx.ellipse(-w * 0.22, h / 2 + 4 + step, 9, 5, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.22, h / 2 + 4 - step, 9, 5, 0, 0, 7); ctx.fill();
    ctx.restore();
  };

  /* ================= background: the melting desert ================= */
  const blobs = Array.from({ length: 6 }, (_, i) => ({
    ox: Math.random(), oy: Math.random() * 0.6, r: rand(0.12, 0.28), sp: rand(0.05, 0.15), ph: i * 1.7, hue: i * 60,
  }));

  const drawBackground = (intensity) => {
    const t = time;
    const hue = (t * 18 * intensity) % 360;
    const horizon = H * 0.64;
    const sunR = Math.min(W, H) * 0.2;
    const cx = W / 2, cy = horizon - sunR * 0.15;

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, `hsl(${hue + 260},70%,12%)`);
    sky.addColorStop(0.55, `hsl(${hue + 300},80%,30%)`);
    sky.addColorStop(1, `hsl(${hue + 20},95%,55%)`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon + 2);

    // spinning rays
    const R = Math.hypot(W, H);
    const rays = 18;
    const rot = reduceMotion ? 0 : t * 0.12 * intensity;
    for (let i = 0; i < rays; i += 2) {
      const a0 = rot + (i / rays) * Math.PI * 2;
      const a1 = rot + ((i + 1) / rays) * Math.PI * 2;
      ctx.fillStyle = `hsla(${(hue + i * 25) % 360},100%,65%,.14)`;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
      ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
      ctx.closePath(); ctx.fill();
    }

    // lava-lamp blobs
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    blobs.forEach((b) => {
      const x = (b.ox + Math.sin(t * b.sp + b.ph) * 0.25) * W;
      const y = (b.oy + Math.cos(t * b.sp * 1.3 + b.ph) * 0.12) * H;
      const r = b.r * Math.min(W, H) * (1 + Math.sin(t * 0.8 + b.ph) * 0.15);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `hsla(${(b.hue + hue * 2) % 360},100%,60%,.35)`);
      g.addColorStop(1, "hsla(0,0%,0%,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    });
    ctx.restore();

    // the meditating sun (wobbly rings)
    for (let k = 0; k < 6; k++) {
      const r = sunR * (1 - k * 0.14);
      ctx.fillStyle = `hsl(${(hue + 30 + k * 28) % 360},100%,${60 + k * 4}%)`;
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 40) {
        const wob = 1 + 0.035 * intensity * Math.sin(a * 7 + t * (2 + k * 0.4));
        ctx.lineTo(cx + Math.cos(a) * r * wob, cy + Math.sin(a) * r * wob);
      }
      ctx.fill();
    }
    // blissed-out face
    ctx.strokeStyle = "#3a0a2a"; ctx.lineWidth = Math.max(3, sunR * 0.035); ctx.lineCap = "round";
    const ey = cy - sunR * 0.12, ex = sunR * 0.28, er = sunR * 0.11;
    ctx.beginPath(); ctx.arc(cx - ex, ey, er, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + ex, ey, er, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + sunR * 0.12, sunR * 0.22, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    ctx.fillStyle = `hsl(${(hue + 200) % 360},100%,60%)`; // third eye
    ctx.beginPath(); ctx.arc(cx, cy - sunR * 0.38, sunR * 0.06 * (1 + Math.sin(t * 3) * 0.3), 0, 7); ctx.fill();

    // desert floor
    const floor = ctx.createLinearGradient(0, horizon, 0, H);
    floor.addColorStop(0, `hsl(${(hue + 330) % 360},80%,35%)`);
    floor.addColorStop(1, `hsl(${(hue + 280) % 360},70%,12%)`);
    ctx.fillStyle = floor;
    ctx.fillRect(0, horizon, W, H - horizon);

    // horizon cacti silhouettes (they sway)
    ctx.fillStyle = `hsl(${(hue + 280) % 360},60%,10%)`;
    [0.12, 0.3, 0.74, 0.9].forEach((fx, i) => {
      const x = fx * W, hgt = (40 + (i % 2) * 25) * S;
      ctx.save();
      ctx.translate(x, horizon);
      ctx.transform(1, 0, Math.sin(t * 1.5 + i) * 0.25 * intensity, 1, 0, 0);
      roundRect(-7 * S, -hgt, 14 * S, hgt + 4, 7 * S); ctx.fill();
      roundRect(-20 * S, -hgt * 0.65, 8 * S, hgt * 0.35, 4 * S); ctx.fill();
      roundRect(-20 * S, -hgt * 0.36, 16 * S, 7 * S, 3 * S); ctx.fill();
      roundRect(12 * S, -hgt * 0.8, 8 * S, hgt * 0.35, 4 * S); ctx.fill();
      roundRect(4 * S, -hgt * 0.5, 16 * S, 7 * S, 3 * S); ctx.fill();
      ctx.restore();
    });

    // groovy wavy grid rolling toward you
    const N = 12;
    const phase = reduceMotion ? 0 : (t * 0.5 * intensity) % 1;
    ctx.lineWidth = 2;
    for (let j = 0; j < N; j++) {
      const p = (j + phase) / N;
      const y = horizon + (H - horizon) * p * p;
      ctx.strokeStyle = `hsla(${(hue + j * 30) % 360},100%,65%,${0.25 + p * 0.6})`;
      ctx.beginPath();
      for (let x = 0; x <= W + 20; x += 20) {
        ctx.lineTo(x, y + Math.sin(x * 0.012 + t * 2 + j) * 8 * p * intensity);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = `hsla(${(hue + 180) % 360},100%,70%,.3)`;
    for (let i = -10; i <= 10; i++) {
      const bx = cx + i * W * 0.12 + Math.sin(t + i) * 6 * intensity;
      ctx.beginPath(); ctx.moveTo(cx + i * 4, horizon); ctx.lineTo(bx, H); ctx.stroke();
    }
  };

  /* ================= game logic ================= */
  const vibeIntensity = () => 1 + level * 0.35 + Math.min(combo, 30) * 0.02;

  const spawn = (demo = false) => {
    let type = "pants";
    if (!demo) {
      const r = Math.random();
      const cactusChance = Math.min(0.13 + level * 0.03, 0.32);
      if (r < cactusChance) type = "cactus";
      else if (r < cactusChance + 0.05) type = "gold";
      else if (r < cactusChance + 0.08 && lives < MAX_LIVES) type = "lotus";
    }
    const size = (type === "lotus" ? 52 : type === "cactus" ? 70 : 72) * S * rand(0.9, 1.15);
    const speed = demo ? rand(60, 110) * S : (165 + level * 32 + rand(0, 60)) * S;
    items.push({
      type, size,
      x: rand(size, W - size), y: -size,
      vy: Math.min(speed, 560 * S),
      sway: rand(20, 70) * S, swaySpeed: rand(1, 3), ph: rand(0, 6.28),
      rot: rand(-0.3, 0.3), vr: rand(-0.8, 0.8),
      pattern: (Math.random() * PATTERNS.length) | 0,
      seed: rand(0, 100),
      demo,
    });
  };

  const burst = (x, y, n, hueBase) => {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(80, 360) * S;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120 * S,
        life: 1, decay: rand(0.8, 1.6), hue: hueBase + rand(-40, 40), size: rand(3, 8) * S, star: Math.random() < 0.4,
      });
    }
  };
  const floatText = (x, y, text, hue, size = 30) => texts.push({ x, y, text, hue, size: size * S, life: 1 });

  const updateHud = () => {
    ui.score.textContent = score;
    ui.combo.textContent = combo >= 3 ? `${combo}× COMBO` : "";
    ui.vibe.textContent = `VIBE ${level + 1} · ${VIBES[Math.min(level, VIBES.length - 1)]}`;
    ui.lives.textContent = "🪷".repeat(lives) + "·".repeat(MAX_LIVES - lives);
  };

  const onCatch = (it) => {
    const x = it.x, y = player.y - player.h / 2;
    player.squash = 1;
    if (it.type === "cactus") {
      lives--; combo = 0; shake = 0.5; flash = 0.6; flashRGB = "255,40,80";
      sfx.ouch();
      floatText(x, y - 20, pick(OUCH_WORDS), 0, 36);
      burst(x, y, 16, 120);
      if (navigator.vibrate) navigator.vibrate(120);
      if (lives <= 0) return gameOver();
    } else if (it.type === "lotus") {
      lives = Math.min(MAX_LIVES, lives + 1);
      sfx.lotus();
      floatText(x, y - 20, "+1 LIFE ✿", 320, 32);
      burst(x, y, 24, 320);
    } else {
      const pts = it.type === "gold" ? 5 : 1;
      combo++;
      bestCombo = Math.max(bestCombo, combo);
      const bonus = combo >= 10 ? 1 : 0;
      score += pts + bonus;
      if (it.type === "gold") {
        sfx.gold();
        floatText(x, y - 20, "GOLDEN PANTS! +5", 50, 34);
        burst(x, y, 34, 50);
      } else {
        sfx.catch(combo);
        floatText(x, y - 20, combo >= 5 && Math.random() < 0.5 ? pick(CATCH_WORDS) : `+${pts + bonus}`, (time * 120) % 360, 28);
        burst(x, y, 14, (time * 120) % 360);
      }
      const newLevel = Math.floor(score / POINTS_PER_VIBE);
      if (newLevel > level) {
        level = newLevel;
        sfx.level();
        floatText(W / 2, H * 0.35, VIBES[Math.min(level, VIBES.length - 1)], 90, 46);
        flash = 0.25; flashRGB = "255,255,255";
      }
    }
    updateHud();
  };

  const update = (dt) => {
    time += dt;

    // player
    if (state === "play") {
      const kSpeed = 760 * S;
      if (keys.left) player.tx -= kSpeed * dt;
      if (keys.right) player.tx += kSpeed * dt;
      player.tx = Math.max(player.w / 2, Math.min(W - player.w / 2, player.tx));
      const prev = player.x;
      player.x += (player.tx - player.x) * Math.min(1, dt * 14);
      const vx = (player.x - prev) / Math.max(dt, 0.001);
      player.tilt += (Math.max(-0.35, Math.min(0.35, vx * 0.0006)) - player.tilt) * Math.min(1, dt * 10);
    }
    player.squash = Math.max(0, player.squash - dt * 5);

    // spawning
    if (state === "play") {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawn();
        if (level >= 3 && Math.random() < 0.25) spawn();
        spawnTimer = Math.max(0.3, 0.9 - level * 0.08) * rand(0.75, 1.25);
      }
    } else if (state === "title" || state === "over") {
      demoTimer -= dt;
      if (demoTimer <= 0) { spawn(true); demoTimer = rand(0.5, 1.1); }
    }

    // items
    if (state !== "paused") {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy * dt;
        it.rot += it.vr * dt;
        const swayX = Math.sin(time * it.swaySpeed + it.ph) * it.sway;
        it.drawX = it.x + swayX;

        if (state === "play" && !it.demo) {
          const top = player.y - player.h / 2 - 8;
          const inX = Math.abs(it.drawX - player.x) < player.w / 2 + it.size * 0.15;
          const inY = it.y + it.size * 0.35 >= top && it.y - it.size * 0.3 <= player.y;
          if (inX && inY) {
            items.splice(i, 1);
            onCatch(it);
            if (state !== "play") return;
            continue;
          }
        }
        if (it.y - it.size > H) {
          items.splice(i, 1);
          if (state === "play" && !it.demo && (it.type === "pants" || it.type === "gold")) {
            if (combo >= 3) floatText(it.drawX, H - 30 * S, "dropped…", 200, 22);
            if (combo > 0) sfx.miss();
            combo = 0;
            updateHud();
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vy += 520 * S * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i--) {
        const tx = texts[i];
        tx.y -= 60 * S * dt; tx.life -= dt * 0.9;
        if (tx.life <= 0) texts.splice(i, 1);
      }
    }
    shake = Math.max(0, shake - dt);
    flash = Math.max(0, flash - dt);
  };

  const render = () => {
    const intensity = state === "play" ? vibeIntensity() : 1;
    ctx.save();
    if (shake > 0 && !reduceMotion) ctx.translate(rand(-10, 10) * shake * 2, rand(-10, 10) * shake * 2);
    drawBackground(intensity);

    items.forEach((it) => {
      ctx.save();
      ctx.translate(it.drawX ?? it.x, it.y);
      ctx.rotate(it.rot);
      if (it.demo) ctx.globalAlpha = 0.75;
      if (it.type === "cactus") drawCactus(it);
      else if (it.type === "lotus") drawLotus(it);
      else drawPants(it);
      ctx.restore();
    });

    if (state === "play" || state === "paused") drawBasket();

    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life);
      if (p.star) drawStar(p.x, p.y, p.size * 1.6, `hsl(${p.hue},100%,70%)`);
      else { ctx.fillStyle = `hsl(${p.hue},100%,65%)`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
    });
    ctx.globalAlpha = 1;

    texts.forEach((tx) => {
      ctx.globalAlpha = Math.max(0, Math.min(1, tx.life * 1.5));
      ctx.font = `${Math.round(tx.size)}px Shrikhand, cursive`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineWidth = 6; ctx.strokeStyle = "#120022";
      ctx.strokeText(tx.text, tx.x, tx.y);
      ctx.fillStyle = `hsl(${tx.hue},100%,70%)`;
      ctx.fillText(tx.text, tx.x, tx.y);
    });
    ctx.globalAlpha = 1;
    ctx.restore();

    if (flash > 0) {
      ctx.fillStyle = `rgba(${flashRGB},${flash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }
  };

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  };

  /* ================= screens ================= */
  const show = (el, on) => { el.hidden = !on; };
  const showBest = () => {
    const txt = best > 0 ? `BEST: ${best} PANTS` : "";
    ui.bestTitle.textContent = txt;
    ui.bestOver.textContent = txt;
  };

  const startGame = () => {
    initAudio();
    startDrone();
    items = []; particles = []; texts = [];
    score = 0; lives = MAX_LIVES; combo = 0; bestCombo = 0; level = 0;
    spawnTimer = 0.6;
    player.x = player.tx = W / 2;
    state = "play";
    show(ui.title, false); show(ui.over, false); show(ui.pause, false); show(ui.hud, true);
    updateHud();
    floatText(W / 2, H * 0.4, "BREATHE…", 300, 48);
  };

  const pauseGame = () => {
    if (state !== "play") return;
    state = "paused";
    stopDrone();
    show(ui.pause, true);
    ui.resume.focus();
  };
  const resumeGame = () => {
    if (state !== "paused") return;
    state = "play";
    initAudio(); startDrone();
    show(ui.pause, false);
    last = performance.now();
  };

  const rankFor = (s) => {
    if (s < 10) return "Stiff as a fence post. Stretch it out and try again.";
    if (s < 25) return "Limber! The desert approves.";
    if (s < 50) return "Certified yoga pants wrangler.";
    if (s < 100) return "Chalmer would like you to join the band.";
    return "You have transcended pants. You are the pants.";
  };

  const gameOver = () => {
    state = "over";
    stopDrone();
    sfx.over();
    const isBest = score > best;
    if (isBest) { best = score; localStorage.setItem(BEST_KEY, String(best)); }
    ui.finalScore.textContent = score;
    showBest();
    ui.rank.textContent = (isBest && score > 0 ? "★ NEW BEST! ★ " : "") + rankFor(score) +
      (bestCombo >= 5 ? ` Longest combo: ${bestCombo}.` : "");
    items = items.filter((it) => it.type !== "cactus");
    show(ui.hud, false);
    setTimeout(() => { show(ui.over, true); ui.again.focus(); }, 700);
  };

  /* ================= input ================= */
  const pointerMove = (e) => { if (state === "play") player.tx = e.clientX; };
  window.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerdown", (e) => {
    if (state === "play") { player.tx = e.clientX; canvas.setPointerCapture?.(e.pointerId); }
  });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") { keys.left = true; e.preventDefault(); }
    if (k === "arrowright" || k === "d") { keys.right = true; e.preventDefault(); }
    if (k === "p" || k === "escape") { state === "play" ? pauseGame() : resumeGame(); }
    if (k === "m") setMuted(!muted);
    if ((k === " " || k === "enter") && (state === "title" || (state === "over" && !ui.over.hidden))) {
      e.preventDefault(); startGame();
    }
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") keys.left = false;
    if (k === "arrowright" || k === "d") keys.right = false;
  });

  ui.start.addEventListener("click", startGame);
  ui.again.addEventListener("click", startGame);
  ui.resume.addEventListener("click", resumeGame);
  ui.pauseBtn.addEventListener("click", pauseGame);
  ui.mute.addEventListener("click", () => { initAudio(); setMuted(!muted); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
  window.addEventListener("blur", pauseGame);
  window.addEventListener("resize", resize);

  /* ================= go ================= */
  resize();
  setMuted(muted);
  showBest();
  requestAnimationFrame(loop);
})();
