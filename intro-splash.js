/* ==========================================================================
   intro-splash.js — Poetic Golden 4-Point Diamond Stardust Opening Curtain
   Matches the hushed black-and-gold stardust astroid silhouette;
   clicking/tapping anywhere disperses the gold dust, starts BGM & begins noel.js.
   ========================================================================== */

(() => {
  "use strict";

  const splash = document.getElementById("intro-splash");
  const canvas = document.getElementById("splash-canvas");
  const quoteEl = document.getElementById("splash-quote");
  const hintEl = document.getElementById("splash-hint");
  if (!splash || !canvas) return;

  // Populate custom splash text from config.js if provided
  const cfg = window.NOEL_CONFIG || {};
  if (Array.isArray(cfg.splash) && cfg.splash.length && quoteEl) {
    quoteEl.innerHTML = "";
    cfg.splash.forEach((line) => {
      const p = document.createElement("p");
      p.className = "splash-line";
      p.textContent = line;
      quoteEl.appendChild(p);
    });
  }
  if (cfg.splashHint && hintEl) {
    hintEl.textContent = cfg.splashHint;
  }

  // Bypass splash automatically when deep-linking with ?t=... or ?skipSplash=1
  const params = new URLSearchParams(window.location.search);
  if (params.has("t") || params.get("skipSplash") === "1") {
    splash.hidden = true;
    return;
  }

  const ctx = canvas.getContext("2d");
  let cw = 1, ch = 1, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = window.innerWidth;
    ch = window.innerHeight;
    canvas.width = Math.max(2, Math.floor(cw * dpr));
    canvas.height = Math.max(2, Math.floor(ch * dpr));
  }
  window.addEventListener("resize", resize);
  resize();

  /* ------------------------------------------------------------------------
     Generate ~3,800 Micro-Fine Golden Stardust Grains inside a 4-Point Astroid
     Silhouette (Curved Diamond Star Cloud with Organic Flowing Filaments)
     ------------------------------------------------------------------------ */
  const isCompact = Math.min(window.innerWidth, window.innerHeight) < 620;
  const COUNT = isCompact ? 2400 : 3800;

  let seed = 20261209;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const particles = [];
  for (let i = 0; i < COUNT; i++) {
    // Rejection-sample inside a concave 4-point astroid star: |u|^p + |v|^p <= 1
    let u = 0, v = 0, d = 2;
    const pExp = 0.64;
    for (let tries = 0; tries < 20; tries++) {
      u = (rand() - 0.5) * 2.0;
      v = (rand() - 0.5) * 2.0;
      d = Math.pow(Math.abs(u), pExp) + Math.pow(Math.abs(v), pExp);
      if (d <= 1.0) break;
    }
    if (d > 1.0) {
      const s = 0.72 / Math.max(0.001, d);
      u *= s;
      v *= s;
      d = Math.pow(Math.abs(u), pExp) + Math.pow(Math.abs(v), pExp);
    }

    // Subtle S-curve organic wisp along vertical spine (just like the reference's upper curl!)
    const wisp = Math.sin(v * 3.1) * 0.065 * (1.0 - Math.abs(u) * 0.5);
    u += wisp;

    // Subtle layered golden-amber tone variation
    const edgeFade = Math.pow(Math.max(0, 1.0 - d), 0.72);
    const brightCore = rand() < 0.14;
    const r = brightCore ? 255 : 210 + Math.floor(rand() * 42);
    const g = brightCore ? 236 : 158 + Math.floor(rand() * 48);
    const b = brightCore ? 192 : 82 + Math.floor(rand() * 42);

    const outAng = Math.atan2(v, u) + (rand() - 0.5) * 0.55;
    particles.push({
      u,
      v,
      r,
      g,
      b,
      baseAlpha: (0.14 + 0.52 * edgeFade) * (brightCore ? 1.4 : 0.92),
      size: brightCore ? 1.2 + rand() * 1.0 : 0.72 + rand() * 1.0,
      phase: rand() * Math.PI * 2,
      driftSpd: 0.35 + rand() * 0.65,
      swirlR: 0.006 + rand() * 0.014,
      burstVx: Math.cos(outAng) * (0.45 + rand() * 1.45),
      burstVy: Math.sin(outAng) * (0.45 + rand() * 1.45),
    });
  }

  let running = true;
  let leaving = false;
  let leaveStart = 0;

  function renderSplash(now) {
    if (!running) return;
    const t = now * 0.001;
    let disperse = 0;
    if (leaving) {
      disperse = Math.min(1, (now - leaveStart) / 1050);
    }
    const dispEase = disperse * disperse;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // Tall graceful 4-point star-diamond scale matching the reference proportions
    const minDim = Math.min(cw, ch);
    const rx = cw < ch ? cw * 0.48 : minDim * 0.46;
    const ry = cw < ch ? ch * 0.34 : minDim * 0.50;
    const cx = cw * 0.5;
    const cy = ch * 0.505;

    // Whisper-soft warm amber ambient glow at the heart of the diamond
    const glowR = Math.max(rx, ry) * (0.72 + dispEase * 0.35);
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowR);
    const glowA = 0.075 * (1.0 - dispEase);
    grad.addColorStop(0, `rgba(225, 168, 86, ${glowA.toFixed(4)})`);
    grad.addColorStop(0.5, `rgba(165, 110, 48, ${(glowA * 0.38).toFixed(4)})`);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // Draw 3,800 fine golden stardust grains with gentle alive shimmer
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const swX = Math.cos(t * p.driftSpd + p.phase) * p.swirlR;
      const swY = Math.sin(t * p.driftSpd * 0.85 + p.phase) * p.swirlR;

      const x = cx + (p.u + swX) * rx + p.burstVx * dispEase * minDim * 0.38;
      const y = cy + (p.v + swY) * ry + p.burstVy * dispEase * minDim * 0.38;

      const tw = 0.62 + 0.38 * Math.sin(t * 2.1 + p.phase * 2.0);
      const a = p.baseAlpha * tw * (1.0 - dispEase * 0.92);
      if (a <= 0.01) continue;

      ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${a.toFixed(3)})`;
      ctx.fillRect(x, y, p.size, p.size);
    }

    requestAnimationFrame(renderSplash);
  }

  requestAnimationFrame(renderSplash);

  /* ------------------------------------------------------------------------
     Click / Tap Anywhere -> Unlock BGM + Disperse Gold Stardust + Start Tree
     ------------------------------------------------------------------------ */
  function enterExperience(e) {
    if (leaving) return;
    if (e) e.stopPropagation();
    leaving = true;
    leaveStart = performance.now();
    splash.classList.add("leaving");

    // 1. Start Silent Night BGM + Immersive Background AI Hand Gestures inside user gesture
    if (window.NoelAudio && typeof window.NoelAudio.startNow === "function") {
      window.NoelAudio.startNow(1500);
    }
    if (window.NoelGesture && typeof window.NoelGesture.start === "function") {
      window.NoelGesture.start(true);
    }

    // 2. Begin noel.js & 3D gift opening choreography right as gold dust opens up
    setTimeout(() => {
      if (window.NoelApp && typeof window.NoelApp.startExperience === "function") {
        window.NoelApp.startExperience();
      }
    }, 320);

    // 3. Remove splash completely after smooth 1.15s fade
    setTimeout(() => {
      running = false;
      splash.hidden = true;
      window.removeEventListener("resize", resize);
    }, 1200);
  }

  window.NoelIntro = {
    enterFromEnvelope() {
      if (leaving) return;
      splash.hidden = false;
      void splash.offsetWidth;
      enterExperience();
    },
  };

  splash.addEventListener("click", enterExperience);
  splash.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      enterExperience(e);
    }
  });
})();
