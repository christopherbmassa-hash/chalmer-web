/* CHALMER main page: VHS counter, touch-tone keypad, and the secret doors. */
(() => {
  "use strict";

  const SECRET_PAGE = "/yoga.html";
  const SECRET_WORDS = ["namaste", "yogapants"];
  const SECRET_NUMBER = "18002425637"; // 1-800-CHALMER on a phone keypad
  const SUN_CLICKS = 5;

  /* ---------- footer year ---------- */
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- VHS tape counter ---------- */
  const counter = document.getElementById("vhs-counter");
  const started = Date.now();
  const tick = () => {
    const s = Math.floor((Date.now() - started) / 1000);
    const h = Math.floor(s / 3600);
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const sec = String(s % 60).padStart(2, "0");
    if (counter) counter.textContent = `${h}:${m}:${sec}`;
  };
  setInterval(tick, 1000);

  /* ---------- tiny synth (touch tones + boops) ---------- */
  let ctx;
  const audio = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  const DTMF = {
    "1": [697, 1209], "2": [697, 1336], "3": [697, 1477],
    "4": [770, 1209], "5": [770, 1336], "6": [770, 1477],
    "7": [852, 1209], "8": [852, 1336], "9": [852, 1477],
    "*": [941, 1209], "0": [941, 1336], "#": [941, 1477],
  };
  const tone = (freqs, dur = 0.14, vol = 0.08) => {
    const a = audio();
    if (!a) return;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    g.connect(a.destination);
    freqs.forEach((f) => {
      const o = a.createOscillator();
      o.frequency.value = f;
      o.connect(g);
      o.start();
      o.stop(a.currentTime + dur);
    });
  };

  /* ---------- the portal: channel-change static, then go ---------- */
  let leaving = false;
  const enterTheDesertDream = () => {
    if (leaving) return;
    leaving = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wrap = document.getElementById("static");
    const canvas = document.getElementById("static-canvas");
    if (reduce || !wrap || !canvas) { location.href = SECRET_PAGE; return; }

    wrap.classList.add("on");
    const c = canvas.getContext("2d");
    canvas.width = 320; canvas.height = 180;
    const img = c.createImageData(canvas.width, canvas.height);

    // white-noise hiss
    const a = audio();
    if (a) {
      const buf = a.createBuffer(1, a.sampleRate * 1.2, a.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.25;
      const src = a.createBufferSource();
      src.buffer = buf;
      src.connect(a.destination);
      src.start();
    }

    let done = false;
    const go = () => { if (!done) { done = true; location.href = SECRET_PAGE; } };
    const frame = () => {
      if (done) return;
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    setTimeout(go, 1100);
  };

  /* ---------- door 1: type a secret word anywhere ---------- */
  let typed = "";
  const longest = Math.max(...SECRET_WORDS.map((w) => w.length));
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, [contenteditable]")) return;
    if (e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-longest);
    if (SECRET_WORDS.some((w) => typed.endsWith(w))) enterTheDesertDream();
  });

  /* ---------- door 2: click the sun five times ---------- */
  const sun = document.getElementById("sun");
  let sunHits = 0;
  let sunTimer;
  if (sun) {
    sun.addEventListener("click", () => {
      sunHits++;
      sun.classList.remove("pulse");
      void sun.offsetWidth; // restart the animation
      sun.classList.add("pulse");
      tone([220 * Math.pow(1.26, sunHits)], 0.18, 0.06);
      clearTimeout(sunTimer);
      sunTimer = setTimeout(() => (sunHits = 0), 2500);
      if (sunHits >= SUN_CLICKS) enterTheDesertDream();
    });
  }

  /* ---------- door 3: dial 1-800-CHALMER ---------- */
  const display = document.getElementById("phone-display");
  const keypad = document.getElementById("keypad");
  const hangup = document.getElementById("hangup");
  let dialed = "";

  const pretty = (n) => {
    // show it the way you'd read it off a TV ad
    if (n.startsWith("1800")) {
      const rest = n.slice(4);
      return "1-800-" + rest.slice(0, 3) + (rest.length > 3 ? "-" + rest.slice(3) : "");
    }
    return n;
  };
  const show = (txt) => { if (display) display.textContent = txt || " "; };

  if (keypad) {
    keypad.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-k]");
      if (!btn) return;
      const k = btn.dataset.k;
      tone(DTMF[k]);
      dialed = (dialed + k).slice(-16);
      show(pretty(dialed));

      if (dialed.endsWith(SECRET_NUMBER)) {
        show("RINGING…");
        setTimeout(() => show("CONNECTED ✿"), 900);
        setTimeout(enterTheDesertDream, 1500);
      } else if (dialed.endsWith("0") && dialed.length === 1) {
        setTimeout(() => show("HINT: C-H-A-L-M-E-R"), 400);
      }
    });
  }
  if (hangup) {
    hangup.addEventListener("click", () => {
      dialed = "";
      tone([480, 620], 0.25, 0.05);
      show("");
    });
  }
})();
