/* ==========================================================================
   envelope.js — Countdown lock + Opening Envelope Prelude
   Runs after the WebGL engine and intro-splash so it can start the experience
   once the letter has been opened.
   ========================================================================== */

(() => {
  "use strict";

  const SESSION_KEY = "noel-envelope-opened";
  const cfg = window.NOEL_CONFIG || {};
  const countdown = cfg.countdown || {};
  const params = new URLSearchParams(window.location.search);

  if (countdown.enabled === false || params.has("t") || params.get("skipSplash") === "1") return;

  const introSplash = document.getElementById("intro-splash");
  let alreadyOpened = false;
  try {
    alreadyOpened = window.sessionStorage.getItem(SESSION_KEY) === "1";
  } catch (_) {}

  if (alreadyOpened) {
    if (introSplash) introSplash.hidden = true;
    if (window.NoelApp && typeof window.NoelApp.startExperience === "function") {
      window.NoelApp.startExperience();
    }
    return;
  }

  if (introSplash) introSplash.hidden = true;

  const targetTime = new Date(countdown.unlockAt || "2026-12-25T00:00").getTime();
  const hasValidTarget = Number.isFinite(targetTime);

  document.body.insertAdjacentHTML(
    "beforeend",
    `
    <section class="envelope-overlay" id="envelope-overlay" aria-label="圣诞信件倒计时">
      <div class="envelope-stars" id="envelope-stars" aria-hidden="true"></div>
      <button type="button" class="envelope-settings" id="envelope-settings" aria-label="个性化设置" title="个性化设置">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
          stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
        </svg>
      </button>

      <div class="envelope-content">
        <p class="envelope-eyebrow">A CHRISTMAS LETTER FOR YOU</p>
        <h1 class="envelope-title" id="envelope-title"></h1>
        <p class="envelope-to" id="envelope-to"></p>

        <div class="envelope-stage" id="envelope-stage" role="button" tabindex="0"
          aria-label="圣诞信封，等待拆信">
          <div class="envelope-halo" aria-hidden="true"></div>
          <div class="envelope" id="envelope">
            <div class="envelope-back"></div>
            <div class="envelope-letter">
              <span class="letter-star">✦</span>
              <span class="letter-word">Merry Christmas</span>
              <span class="letter-line"></span>
              <span class="letter-line short"></span>
            </div>
            <div class="envelope-front"></div>
            <div class="envelope-flap"></div>
            <div class="envelope-seal" aria-hidden="true">✦</div>
          </div>
        </div>

        <div class="countdown-block" id="countdown-block">
          <p class="countdown-message" id="countdown-message"></p>
          <div class="countdown-units" aria-live="off">
            <div class="countdown-unit"><strong id="countdown-days">00</strong><span>天</span></div>
            <i>:</i>
            <div class="countdown-unit"><strong id="countdown-hours">00</strong><span>时</span></div>
            <i>:</i>
            <div class="countdown-unit"><strong id="countdown-minutes">00</strong><span>分</span></div>
            <i>:</i>
            <div class="countdown-unit"><strong id="countdown-seconds">00</strong><span>秒</span></div>
          </div>
          <p class="envelope-target-date" id="envelope-target-date"></p>
        </div>

        <p class="envelope-hint" id="envelope-hint" role="status" aria-live="polite"></p>
      </div>
    </section>`
  );

  const overlay = document.getElementById("envelope-overlay");
  const settingsButton = document.getElementById("envelope-settings");
  const stage = document.getElementById("envelope-stage");
  const envelope = document.getElementById("envelope");
  const titleEl = document.getElementById("envelope-title");
  const toEl = document.getElementById("envelope-to");
  const messageEl = document.getElementById("countdown-message");
  const hintEl = document.getElementById("envelope-hint");
  const targetDateEl = document.getElementById("envelope-target-date");
  const countdownBlock = document.getElementById("countdown-block");
  const daysEl = document.getElementById("countdown-days");
  const hoursEl = document.getElementById("countdown-hours");
  const minutesEl = document.getElementById("countdown-minutes");
  const secondsEl = document.getElementById("countdown-seconds");

  titleEl.textContent = countdown.title || "一份圣诞惊喜，正在等你";
  messageEl.textContent = countdown.message || "距离拆信还有";
  toEl.textContent = recipientLine();

  if (hasValidTarget) {
    try {
      targetDateEl.textContent =
        "开启时间 · " +
        new Intl.DateTimeFormat("zh-CN", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(targetTime));
    } catch (_) {
      targetDateEl.textContent = "";
    }
  } else {
    targetDateEl.textContent = "开启时间未设置，现在就可以拆信";
  }

  createStars();

  let locked = true;
  let opening = false;
  let hintTimer = 0;
  let lastCountdownState = null;

  function recipientLine() {
    let raw = cfg.toName || cfg.to || "亲爱的你";
    try {
      const urlTo = params.get("to");
      if (urlTo) raw = urlTo;
    } catch (_) {}
    const clean = String(raw).replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
    if (!clean) return "TO: 亲爱的你";
    return /^to\s*[:：]/i.test(clean) ? clean : `TO: ${clean}`;
  }

  function createStars() {
    const stars = document.getElementById("envelope-stars");
    if (!stars) return;
    let seed = 20261225;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 46; i++) {
      const star = document.createElement("i");
      const size = random() < 0.82 ? 1 : 2;
      star.style.left = `${(random() * 100).toFixed(2)}%`;
      star.style.top = `${(random() * 100).toFixed(2)}%`;
      star.style.width = `${size}px`;
      star.style.height = `${size}px`;
      star.style.animationDelay = `${(-random() * 6).toFixed(2)}s`;
      star.style.animationDuration = `${(2.8 + random() * 4.5).toFixed(2)}s`;
      stars.appendChild(star);
    }
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function setHint(text) {
    hintEl.textContent = text;
  }

  function updateCountdown() {
    if (opening) return;
    const remaining = hasValidTarget ? targetTime - Date.now() : 0;
    locked = remaining > 0;

    if (locked) {
      const days = Math.floor(remaining / 86_400_000);
      const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
      const minutes = Math.floor((remaining % 3_600_000) / 60_000);
      const seconds = Math.floor((remaining % 60_000) / 1000);
      daysEl.textContent = pad(days);
      hoursEl.textContent = pad(hours);
      minutesEl.textContent = pad(minutes);
      secondsEl.textContent = pad(seconds);
      overlay.classList.add("is-locked");
      overlay.classList.remove("is-ready");
      countdownBlock.classList.remove("is-complete");
      if (lastCountdownState !== true) setHint("耐心等一等，时间到了就可以拆开 ✦");
      stage.setAttribute("aria-label", "信封尚未到开启时间");
    } else {
      daysEl.textContent = "00";
      hoursEl.textContent = "00";
      minutesEl.textContent = "00";
      secondsEl.textContent = "00";
      overlay.classList.remove("is-locked");
      overlay.classList.add("is-ready");
      countdownBlock.classList.add("is-complete");
      messageEl.textContent = "期待已久的日子到了";
      if (lastCountdownState !== false) setHint("点击信封，拆开这份圣诞礼物");
      stage.setAttribute("aria-label", "信封已可开启，点击拆信");
      window.clearInterval(timer);
    }
    lastCountdownState = locked;
  }

  function handleActivation() {
    if (opening) return;
    if (locked) {
      envelope.classList.remove("shake");
      void envelope.offsetWidth;
      envelope.classList.add("shake");
      setHint("还没到拆信时间哦，这份惊喜值得再等一会儿");
      window.clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => {
        if (locked && !opening) setHint("耐心等一等，时间到了就可以拆开 ✦");
      }, 1800);
      return;
    }
    openLetter();
  }

  function openLetter() {
    opening = true;
    window.clearInterval(timer);
    window.clearTimeout(hintTimer);
    overlay.classList.remove("is-ready", "is-locked");
    overlay.classList.add("is-opening");
    envelope.classList.add("open");
    setHint("正在拆开…");
    stage.setAttribute("aria-label", "正在拆开圣诞信封");

    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch (_) {}

    if (window.NoelAudio && typeof window.NoelAudio.startNow === "function") {
      window.NoelAudio.startNow(1400);
    }
    if (window.NoelGesture && typeof window.NoelGesture.start === "function") {
      window.NoelGesture.start(true);
    }

    window.setTimeout(() => {
      overlay.classList.add("is-leaving");
      if (window.NoelIntro && typeof window.NoelIntro.enterFromEnvelope === "function") {
        window.NoelIntro.enterFromEnvelope();
      } else if (window.NoelApp && typeof window.NoelApp.startExperience === "function") {
        window.NoelApp.startExperience();
      }
      window.dispatchEvent(new CustomEvent("noel:envelope-opened"));
    }, 1000);

    window.setTimeout(() => {
      overlay.hidden = true;
    }, 1800);
  }

  stage.addEventListener("click", handleActivation);
  stage.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleActivation();
    }
  });

  settingsButton.addEventListener("click", () => {
    if (window.NoelCustomization && typeof window.NoelCustomization.open === "function") {
      window.NoelCustomization.open();
    }
  });

  const timer = window.setInterval(updateCountdown, 1000);
  updateCountdown();
})();
