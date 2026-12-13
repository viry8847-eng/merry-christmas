/* ==========================================================================
   customize.js — Local tree colors + photo manager
   Saved photos are compressed and stored in this browser. “导出 config.js”
   produces a portable configuration for deploying to GitHub Pages.
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "noel-customization-v1";
  const PASSWORD_HASH = "4f915614af147ec6e383f3e99675ed1c9caef6cf824a8097f52260cae6235a05";
  const MAX_PHOTOS = 15;
  const DEFAULT_COLORS = { tree: "#ff8fc8", lights: "#ffd28a" };
  const DEFAULT_COUNTDOWN = {
    enabled: true,
    unlockAt: "2026-12-25T00:00",
    title: "一份圣诞惊喜，正在等你",
    message: "距离拆信还有",
  };
  const DEFAULT_FINALE = {
    eyebrow: "EPILOGUE · 冬日尾声",
    lines: ["圣诞快乐，愿冬日与好运常伴。"],
    signature: "Merry Christmas & Always",
    acceptLabel: "收下这份圣诞祝福",
    acceptedLabel: "✨ 已签收 · 2027 也要一起走",
  };
  const ENVELOPE_SESSION_KEY = "noel-envelope-opened";
  const PRESETS = [
    { name: "粉金", tree: "#ff8fc8", lights: "#ffd28a" },
    { name: "森林", tree: "#4fd68b", lights: "#ffe1a1" },
    { name: "冰蓝", tree: "#78d8ff", lights: "#eaf7ff" },
    { name: "梦幻紫", tree: "#b78cff", lights: "#ffd0f2" },
    { name: "圣诞红", tree: "#ff4d6d", lights: "#ffd37a" },
    { name: "极光青", tree: "#45e0c4", lights: "#d6f4ff" },
  ];

  const baseConfig = cloneConfig(window.NOEL_CONFIG || {});
  const stored = readStoredSettings();

  if (stored) {
    window.NOEL_CONFIG = {
      ...baseConfig,
      toName: typeof stored.toName === "string" ? stored.toName : recipientFrom(baseConfig),
      colors: { ...colorsFrom(baseConfig.colors), ...stored.colors },
      countdown: stored.countdown,
      finale: stored.finale,
      photos: stored.photos,
    };
  } else {
    window.NOEL_CONFIG = {
      ...baseConfig,
      toName: recipientFrom(baseConfig),
      colors: colorsFrom(baseConfig.colors),
      countdown: countdownFrom(baseConfig.countdown),
      finale: finaleFrom(baseConfig.finale),
    };
  }

  const initialConfig = cloneConfig(window.NOEL_CONFIG);

  function cloneConfig(value) {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (_) {
      return {};
    }
  }

  function normalizeHex(raw, fallback) {
    if (typeof raw !== "string") return fallback;
    let hex = raw.trim();
    if (/^#?[0-9a-f]{3}$/i.test(hex)) {
      hex = "#" + hex.replace("#", "").split("").map((ch) => ch + ch).join("");
    } else if (/^#?[0-9a-f]{6}$/i.test(hex)) {
      hex = "#" + hex.replace("#", "");
    } else {
      return fallback;
    }
    return hex.toLowerCase();
  }

  function colorsFrom(raw) {
    return {
      tree: normalizeHex(raw && raw.tree, DEFAULT_COLORS.tree),
      lights: normalizeHex(raw && raw.lights, DEFAULT_COLORS.lights),
    };
  }

  function dateTimeInputValue(raw, fallback) {
    let value = typeof raw === "string" ? raw.trim() : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) value += "T00:00";
    let date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) {
      value = typeof fallback === "string" ? fallback : DEFAULT_COUNTDOWN.unlockAt;
      date = new Date(value);
    }
    if (Number.isNaN(date.getTime())) return DEFAULT_COUNTDOWN.unlockAt;
    const pad = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function countdownFrom(raw, fallback = DEFAULT_COUNTDOWN) {
    const base = fallback || DEFAULT_COUNTDOWN;
    const source = raw && typeof raw === "object" ? raw : {};
    return {
      enabled: typeof source.enabled === "boolean" ? source.enabled : base.enabled !== false,
      unlockAt: dateTimeInputValue(source.unlockAt, base.unlockAt),
      title: cleanText(source.title, 80) || base.title,
      message: cleanText(source.message, 80) || base.message,
    };
  }

  function finaleFrom(raw, fallback = DEFAULT_FINALE) {
    const base = fallback || DEFAULT_FINALE;
    const source = raw && typeof raw === "object" ? raw : {};
    const rawLines = Array.isArray(source.lines) ? source.lines : base.lines;
    const lines = (Array.isArray(rawLines) ? rawLines : [])
      .filter((line) => typeof line === "string")
      .slice(0, 30)
      .map((line) => line.slice(0, 800).trim())
      .filter(Boolean);
    return {
      eyebrow: cleanText(source.eyebrow, 80) || base.eyebrow || DEFAULT_FINALE.eyebrow,
      lines: lines.length ? lines : [...(base.lines || DEFAULT_FINALE.lines)],
      signature: cleanText(source.signature, 100) || base.signature || DEFAULT_FINALE.signature,
      acceptLabel: cleanText(source.acceptLabel, 50) || base.acceptLabel || DEFAULT_FINALE.acceptLabel,
      acceptedLabel: cleanText(source.acceptedLabel, 50) || base.acceptedLabel || DEFAULT_FINALE.acceptedLabel,
    };
  }

  function cleanText(value, maxLength) {
    return typeof value === "string" ? value.slice(0, maxLength) : "";
  }

  function normalizeRecipient(raw) {
    return cleanText(raw, 24)
      .replace(/[\u0000-\u001f\u007f<>]/g, "")
      .replace(/^to\s*[:：]\s*/i, "")
      .trim();
  }

  function recipientFrom(config) {
    if (!config || typeof config !== "object") return "";
    return normalizeRecipient(config.toName || config.to || "");
  }

  function safeImageSrc(raw) {
    if (typeof raw !== "string" || raw.length > 6_000_000) return false;
    if (/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(raw)) return true;
    if (/^https:\/\/[^\s"'<>]+$/i.test(raw)) return true;
    return /^(?:\.{1,2}\/)?[\w./-]+\.(?:jpe?g|png|webp|gif|avif)(?:\?[^\s"'<>]*)?$/i.test(raw);
  }

  function normalizePhoto(raw, index) {
    if (!raw || typeof raw !== "object" || !safeImageSrc(raw.src)) return null;
    return {
      src: raw.src,
      title: cleanText(raw.title, 80) || `No.${String(index + 1).padStart(2, "0")}`,
      date: cleanText(raw.date || raw.sub, 80),
      caption: cleanText(raw.caption || raw.title, 200),
    };
  }

  function normalizePhotos(list) {
    if (!Array.isArray(list)) return null;
    return list.slice(0, MAX_PHOTOS).map(normalizePhoto).filter(Boolean);
  }

  function readStoredSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.photos)) return null;
      const photos = normalizePhotos(parsed.photos);
      if (!photos) return null;
      const defaults = colorsFrom(baseConfig.colors);
      const countdownDefaults = countdownFrom(baseConfig.countdown);
      const finaleDefaults = finaleFrom(baseConfig.finale);
      return {
        toName: typeof parsed.toName === "string" ? normalizeRecipient(parsed.toName) : recipientFrom(baseConfig),
        colors: {
          tree: normalizeHex(parsed.colors && parsed.colors.tree, defaults.tree),
          lights: normalizeHex(parsed.colors && parsed.colors.lights, defaults.lights),
        },
        countdown: countdownFrom(parsed.countdown, countdownDefaults),
        finale: finaleFrom(parsed.finale, finaleDefaults),
        photos,
      };
    } catch (_) {
      return null;
    }
  }

  function photosFromConfig(config) {
    if (!Array.isArray(config.photos)) return [];
    return config.photos
      .filter((photo) => photo && photo.src)
      .map((photo, index) => ({
        src: photo.src,
        title: cleanText(photo.title, 80) || `No.${String(index + 1).padStart(2, "0")}`,
        date: cleanText(photo.date || photo.sub, 80),
        caption: cleanText(photo.caption || photo.title, 200),
      }));
  }

  const orbs = document.querySelector(".top-orbs");
  if (!orbs) return;

  orbs.insertAdjacentHTML(
    "afterbegin",
    `
    <button type="button" class="corner-orb customize-orb" id="customize-orb"
      aria-label="个性化设置：圣诞树颜色和照片" title="个性化设置">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
        stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="8" cy="17" r="2" />
      </svg>
    </button>`
  );

  document.body.insertAdjacentHTML(
    "beforeend",
    `
    <dialog class="customize-dialog" id="customize-dialog" aria-labelledby="customize-title">
      <div class="customize-shell">
        <header class="customize-header">
          <div>
            <p class="customize-eyebrow">MAKE IT YOURS</p>
            <h2 id="customize-title">个性化设置</h2>
          </div>
          <button type="button" class="customize-close" data-close aria-label="关闭设置">×</button>
        </header>

        <div class="customize-body">
          <section class="customize-section">
            <div class="customize-section-title">
              <h3>收件人与开场</h3>
              <button type="button" class="customize-button small" id="customize-preview-envelope">预览开场</button>
            </div>
            <label class="stacked-field recipient-field">
              <span>收件人</span>
              <input type="text" id="customize-to-name" maxlength="24" placeholder="亲爱的你（显示为 To：名字）" />
            </label>
            <p class="customize-note recipient-note">同时用于信封和圣诞树；若链接带有 <code>?to=名字</code>，链接中的名字会优先。</p>
            <label class="switch-field">
              <span>
                <strong>启用信封开场</strong>
                <small>未到目标时间时不可拆信；关闭后使用原来的星尘开场</small>
              </span>
              <input type="checkbox" id="customize-countdown-enabled" checked />
            </label>
            <div class="countdown-settings" id="countdown-settings">
              <label class="stacked-field">
                <span>拆信时间</span>
                <input type="datetime-local" id="customize-countdown-at" />
              </label>
              <label class="stacked-field">
                <span>信封标题</span>
                <input type="text" id="customize-countdown-title" maxlength="80" placeholder="一份圣诞惊喜，正在等你" />
              </label>
              <label class="stacked-field">
                <span>倒计时说明</span>
                <input type="text" id="customize-countdown-message" maxlength="80" placeholder="距离拆信还有" />
              </label>
              <p class="customize-note countdown-time-note">按访客设备的本地时间计算；时间到后，点击信封即可拆开。</p>
            </div>
          </section>

          <section class="customize-section">
            <div class="customize-section-title">
              <h3>圣诞树配色</h3>
              <span>拖动取色器即可实时预览</span>
            </div>
            <div class="customize-presets" id="customize-presets"></div>
            <div class="customize-colors">
              <label class="color-field">
                <span>树与丝带</span>
                <span class="color-input-wrap">
                  <input type="color" id="customize-tree-color" value="#ff8fc8" />
                  <code id="customize-tree-hex">#ff8fc8</code>
                </span>
              </label>
              <label class="color-field">
                <span>星光与暖色灯</span>
                <span class="color-input-wrap">
                  <input type="color" id="customize-lights-color" value="#ffd28a" />
                  <code id="customize-lights-hex">#ffd28a</code>
                </span>
              </label>
            </div>
          </section>

          <section class="customize-section">
            <div class="customize-section-title photo-section-heading">
              <div>
                <h3>回忆照片</h3>
                <span id="customize-photo-count">0 / 15</span>
              </div>
              <button type="button" class="customize-button small" id="customize-add-photo">＋ 添加照片</button>
            </div>
            <p class="customize-note">
              照片会自动压缩并保存在当前浏览器。要让收到链接的人也看到，请在保存后导出
              <code>config.js</code>，替换项目里的同名文件并重新部署。
            </p>
            <div class="customize-photo-list" id="customize-photo-list"></div>
          </section>

          <section class="customize-section" id="customize-finale-section">
            <div class="customize-section-title">
              <h3>最后尾声</h3>
              <span>翻到最后一张照片后显示</span>
            </div>
            <p class="customize-note">正文每一段单独占一行；会以打字机效果逐段出现。</p>
            <div class="finale-settings">
              <label class="stacked-field">
                <span>小标题</span>
                <input type="text" id="customize-finale-eyebrow" data-finale-field="eyebrow" maxlength="80" />
              </label>
              <label class="finale-textarea-field">
                <span>正文段落</span>
                <textarea id="customize-finale-lines" data-finale-field="lines" rows="9" maxlength="12000" placeholder="每一段单独一行"></textarea>
              </label>
              <label class="stacked-field">
                <span>署名</span>
                <input type="text" id="customize-finale-signature" data-finale-field="signature" maxlength="100" />
              </label>
              <div class="finale-button-grid">
                <label class="stacked-field">
                  <span>签收按钮</span>
                  <input type="text" id="customize-finale-accept" data-finale-field="acceptLabel" maxlength="50" />
                </label>
                <label class="stacked-field">
                  <span>签收后</span>
                  <input type="text" id="customize-finale-accepted" data-finale-field="acceptedLabel" maxlength="50" />
                </label>
              </div>
            </div>
          </section>
        </div>

        <footer class="customize-footer">
          <button type="button" class="customize-button subtle" id="customize-reset">恢复默认</button>
          <div class="customize-footer-actions">
            <button type="button" class="customize-button" id="customize-export">导出 config.js</button>
            <button type="button" class="customize-button primary" id="customize-save">保存并应用</button>
          </div>
        </footer>
        <p class="customize-status" id="customize-status" role="status" aria-live="polite"></p>
      </div>
      <input type="file" id="customize-file-input" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden />
    </dialog>

    <dialog class="customize-dialog auth-dialog" id="customize-auth-dialog" aria-labelledby="customize-auth-title">
      <form class="auth-shell" id="customize-auth-form">
        <button type="button" class="customize-close" id="customize-auth-close" aria-label="关闭密码验证">×</button>
        <div class="auth-lock" aria-hidden="true">✦</div>
        <p class="customize-eyebrow">PRIVATE SETTINGS</p>
        <h2 id="customize-auth-title">身份验证</h2>
        <p class="auth-description">请输入密码后打开个性化设置</p>
        <input
          type="password"
          id="customize-auth-password"
          class="auth-password"
          inputmode="numeric"
          pattern="[0-9]*"
          maxlength="32"
          autocomplete="off"
          placeholder="请输入密码"
          aria-label="个性化设置密码"
          required
        />
        <p class="auth-error" id="customize-auth-error" role="alert"></p>
        <button type="submit" class="customize-button primary auth-submit" id="customize-auth-submit">解锁设置</button>
      </form>
    </dialog>`
  );

  const dialog = document.getElementById("customize-dialog");
  const openButton = document.getElementById("customize-orb");
  const closeButton = dialog.querySelector("[data-close]");
  const authDialog = document.getElementById("customize-auth-dialog");
  const authForm = document.getElementById("customize-auth-form");
  const authPassword = document.getElementById("customize-auth-password");
  const authError = document.getElementById("customize-auth-error");
  const authSubmit = document.getElementById("customize-auth-submit");
  const authClose = document.getElementById("customize-auth-close");
  const toNameInput = document.getElementById("customize-to-name");
  const countdownEnabledInput = document.getElementById("customize-countdown-enabled");
  const countdownAtInput = document.getElementById("customize-countdown-at");
  const countdownTitleInput = document.getElementById("customize-countdown-title");
  const countdownMessageInput = document.getElementById("customize-countdown-message");
  const countdownSettings = document.getElementById("countdown-settings");
  const previewEnvelopeButton = document.getElementById("customize-preview-envelope");
  const treeInput = document.getElementById("customize-tree-color");
  const lightsInput = document.getElementById("customize-lights-color");
  const treeHex = document.getElementById("customize-tree-hex");
  const lightsHex = document.getElementById("customize-lights-hex");
  const presetsEl = document.getElementById("customize-presets");
  const photoListEl = document.getElementById("customize-photo-list");
  const photoCountEl = document.getElementById("customize-photo-count");
  const addPhotoButton = document.getElementById("customize-add-photo");
  const fileInput = document.getElementById("customize-file-input");
  const saveButton = document.getElementById("customize-save");
  const exportButton = document.getElementById("customize-export");
  const resetButton = document.getElementById("customize-reset");
  const statusEl = document.getElementById("customize-status");
  const finaleInputs = {
    eyebrow: document.getElementById("customize-finale-eyebrow"),
    lines: document.getElementById("customize-finale-lines"),
    signature: document.getElementById("customize-finale-signature"),
    acceptLabel: document.getElementById("customize-finale-accept"),
    acceptedLabel: document.getElementById("customize-finale-accepted"),
  };

  let draft = {
    toName: recipientFrom(initialConfig),
    colors: colorsFrom(initialConfig.colors),
    countdown: countdownFrom(initialConfig.countdown),
    finale: finaleFrom(initialConfig.finale),
    photos: photosFromConfig(initialConfig),
  };
  let fileMode = { action: "add", index: -1 };
  let busy = false;

  renderPresets();

  function renderPresets() {
    for (const preset of PRESETS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "color-preset";
      button.dataset.tree = preset.tree;
      button.dataset.lights = preset.lights;
      button.title = preset.name;
      button.setAttribute("aria-label", `${preset.name}配色`);
      button.innerHTML = `
        <span class="preset-dots">
          <i style="background:${preset.tree}"></i>
          <i style="background:${preset.lights}"></i>
        </span>
        <span>${preset.name}</span>`;
      presetsEl.appendChild(button);
    }
  }

  function setStatus(message, isError = false) {
    statusEl.textContent = message || "";
    statusEl.classList.toggle("error", isError);
  }

  function syncCountdownControls() {
    countdownEnabledInput.checked = draft.countdown.enabled;
    countdownAtInput.value = draft.countdown.unlockAt;
    countdownTitleInput.value = draft.countdown.title;
    countdownMessageInput.value = draft.countdown.message;
    countdownSettings.classList.toggle("disabled", !draft.countdown.enabled);
    countdownAtInput.disabled = !draft.countdown.enabled;
    countdownTitleInput.disabled = !draft.countdown.enabled;
    countdownMessageInput.disabled = !draft.countdown.enabled;
  }

  function syncFinaleControls() {
    finaleInputs.eyebrow.value = draft.finale.eyebrow;
    finaleInputs.lines.value = draft.finale.lines.join("\n");
    finaleInputs.signature.value = draft.finale.signature;
    finaleInputs.acceptLabel.value = draft.finale.acceptLabel;
    finaleInputs.acceptedLabel.value = draft.finale.acceptedLabel;
  }

  function syncColorControls() {
    treeInput.value = draft.colors.tree;
    lightsInput.value = draft.colors.lights;
    treeHex.textContent = draft.colors.tree;
    lightsHex.textContent = draft.colors.lights;
    for (const preset of presetsEl.querySelectorAll(".color-preset")) {
      const active =
        preset.dataset.tree.toLowerCase() === draft.colors.tree &&
        preset.dataset.lights.toLowerCase() === draft.colors.lights;
      preset.classList.toggle("active", active);
      preset.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function previewColors() {
    if (window.NoelApp && typeof window.NoelApp.setColors === "function") {
      window.NoelApp.setColors(draft.colors);
    }
  }

  function renderPhotos() {
    photoListEl.replaceChildren();
    photoCountEl.textContent = `${draft.photos.length} / ${MAX_PHOTOS}`;
    addPhotoButton.disabled = busy || draft.photos.length >= MAX_PHOTOS;

    if (!draft.photos.length) {
      const empty = document.createElement("div");
      empty.className = "photo-empty";
      empty.textContent = "还没有自定义照片，点击“添加照片”选择几张回忆吧。";
      photoListEl.appendChild(empty);
      return;
    }

    draft.photos.forEach((photo, index) => {
      const row = document.createElement("article");
      row.className = "photo-edit-row";
      row.dataset.index = String(index);

      const img = document.createElement("img");
      img.className = "photo-edit-thumb";
      img.alt = `第 ${index + 1} 张照片缩略图`;
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.src = photo.src;

      const fields = document.createElement("div");
      fields.className = "photo-edit-fields";

      const top = document.createElement("div");
      top.className = "photo-edit-top";
      const number = document.createElement("span");
      number.className = "photo-edit-number";
      number.textContent = `照片 ${String(index + 1).padStart(2, "0")}`;
      const actions = document.createElement("div");
      actions.className = "photo-edit-actions";

      const replace = document.createElement("button");
      replace.type = "button";
      replace.className = "text-button";
      replace.dataset.replace = String(index);
      replace.textContent = "更换图片";

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button danger";
      remove.dataset.remove = String(index);
      remove.textContent = "移除";

      actions.append(replace, remove);
      top.append(number, actions);

      const dateLabel = document.createElement("label");
      dateLabel.className = "photo-field";
      const dateText = document.createElement("span");
      dateText.textContent = "日期";
      const dateInput = document.createElement("input");
      dateInput.type = "text";
      dateInput.maxLength = 80;
      dateInput.dataset.field = "date";
      dateInput.value = photo.date || "";
      dateInput.placeholder = "例如 2026.12.24";
      dateLabel.append(dateText, dateInput);

      const captionLabel = document.createElement("label");
      captionLabel.className = "photo-field";
      const captionText = document.createElement("span");
      captionText.textContent = "说明";
      const captionInput = document.createElement("input");
      captionInput.type = "text";
      captionInput.maxLength = 200;
      captionInput.dataset.field = "caption";
      captionInput.value = photo.caption || "";
      captionInput.placeholder = "写下这张照片的回忆";
      captionLabel.append(captionText, captionInput);

      fields.append(top, dateLabel, captionLabel);
      row.append(img, fields);
      photoListEl.appendChild(row);
    });
  }

  function openSettingsDialog() {
    draft = {
      toName: recipientFrom(window.NOEL_CONFIG || {}),
      colors: colorsFrom(window.NOEL_CONFIG && window.NOEL_CONFIG.colors),
      countdown: countdownFrom(window.NOEL_CONFIG && window.NOEL_CONFIG.countdown),
      finale: finaleFrom(window.NOEL_CONFIG && window.NOEL_CONFIG.finale),
      photos: photosFromConfig(window.NOEL_CONFIG || {}),
    };
    toNameInput.value = draft.toName;
    syncCountdownControls();
    syncFinaleControls();
    syncColorControls();
    renderPhotos();
    setStatus("");
    if (window.NoelPhotoWall && typeof window.NoelPhotoWall.closeSpotlight === "function") {
      window.NoelPhotoWall.closeSpotlight();
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function openDialog() {
    if (busy) return;
    authPassword.value = "";
    authError.textContent = "";
    authSubmit.disabled = false;
    if (typeof authDialog.showModal === "function") authDialog.showModal();
    else authDialog.setAttribute("open", "");
    window.setTimeout(() => authPassword.focus(), 80);
  }

  window.NoelCustomization = { open: openDialog };

  function closeAuthDialog() {
    if (typeof authDialog.close === "function") authDialog.close();
    else authDialog.removeAttribute("open");
  }

  authClose.addEventListener("click", closeAuthDialog);
  authDialog.addEventListener("click", (event) => {
    if (event.target === authDialog) closeAuthDialog();
  });

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (authSubmit.disabled) return;
    authSubmit.disabled = true;
    authError.textContent = "";
    try {
      if (!window.crypto || !window.crypto.subtle) {
        throw new Error("secure-context");
      }
      const data = new TextEncoder().encode(`noel-settings:${authPassword.value}`);
      const digest = await window.crypto.subtle.digest("SHA-256", data);
      const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (hash !== PASSWORD_HASH) {
        authError.textContent = "密码不正确，请再试一次。";
        authPassword.select();
        return;
      }
      closeAuthDialog();
      openSettingsDialog();
    } catch (error) {
      authError.textContent =
        error && error.message === "secure-context"
          ? "当前访问方式不支持密码验证，请使用 localhost 或 HTTPS 打开。"
          : "验证失败，请重试。";
    } finally {
      authSubmit.disabled = false;
    }
  });

  function closeDialog() {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  openButton.addEventListener("click", openDialog);
  closeButton.addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener("close", () => {
    if (window.NoelApp && typeof window.NoelApp.setColors === "function") {
      window.NoelApp.setColors(initialConfig.colors);
    }
  });

  toNameInput.addEventListener("input", () => {
    draft.toName = toNameInput.value;
  });

  countdownEnabledInput.addEventListener("change", () => {
    draft.countdown.enabled = countdownEnabledInput.checked;
    syncCountdownControls();
  });

  countdownAtInput.addEventListener("input", () => {
    draft.countdown.unlockAt = countdownAtInput.value;
  });

  countdownTitleInput.addEventListener("input", () => {
    draft.countdown.title = countdownTitleInput.value;
  });

  countdownMessageInput.addEventListener("input", () => {
    draft.countdown.message = countdownMessageInput.value;
  });

  function readFinaleDraft() {
    return finaleFrom(
      {
        eyebrow: finaleInputs.eyebrow.value,
        lines: finaleInputs.lines.value.split(/\r?\n/),
        signature: finaleInputs.signature.value,
        acceptLabel: finaleInputs.acceptLabel.value,
        acceptedLabel: finaleInputs.acceptedLabel.value,
      },
      finaleFrom(baseConfig.finale)
    );
  }

  function readCountdownDraft() {
    const enabled = countdownEnabledInput.checked;
    const unlockAt = countdownAtInput.value;
    if (enabled && (!unlockAt || Number.isNaN(new Date(unlockAt).getTime()))) {
      setStatus("请选择有效的拆信时间。", true);
      countdownAtInput.focus();
      return null;
    }
    return {
      enabled,
      unlockAt: unlockAt || DEFAULT_COUNTDOWN.unlockAt,
      title: cleanText(countdownTitleInput.value, 80) || DEFAULT_COUNTDOWN.title,
      message: cleanText(countdownMessageInput.value, 80) || DEFAULT_COUNTDOWN.message,
    };
  }

  treeInput.addEventListener("input", () => {
    draft.colors.tree = normalizeHex(treeInput.value, DEFAULT_COLORS.tree);
    treeHex.textContent = draft.colors.tree;
    syncPresetSelection();
    previewColors();
  });

  lightsInput.addEventListener("input", () => {
    draft.colors.lights = normalizeHex(lightsInput.value, DEFAULT_COLORS.lights);
    lightsHex.textContent = draft.colors.lights;
    syncPresetSelection();
    previewColors();
  });

  function syncPresetSelection() {
    for (const preset of presetsEl.querySelectorAll(".color-preset")) {
      const active =
        preset.dataset.tree.toLowerCase() === draft.colors.tree &&
        preset.dataset.lights.toLowerCase() === draft.colors.lights;
      preset.classList.toggle("active", active);
    }
  }

  presetsEl.addEventListener("click", (event) => {
    const button = event.target.closest(".color-preset");
    if (!button) return;
    draft.colors = { tree: button.dataset.tree, lights: button.dataset.lights };
    syncColorControls();
    previewColors();
  });

  photoListEl.addEventListener("input", (event) => {
    const input = event.target.closest("input[data-field]");
    if (!input) return;
    const row = input.closest(".photo-edit-row");
    const index = Number(row && row.dataset.index);
    if (!Number.isInteger(index) || !draft.photos[index]) return;
    draft.photos[index][input.dataset.field] = input.value;
  });

  photoListEl.addEventListener("click", (event) => {
    const replaceButton = event.target.closest("button[data-replace]");
    const removeButton = event.target.closest("button[data-remove]");
    if (replaceButton) {
      const index = Number(replaceButton.dataset.replace);
      fileMode = { action: "replace", index };
      fileInput.multiple = false;
      fileInput.click();
    } else if (removeButton) {
      const index = Number(removeButton.dataset.remove);
      if (!Number.isInteger(index)) return;
      draft.photos.splice(index, 1);
      renderPhotos();
      setStatus("已移除，点击“保存并应用”后生效。");
    }
  });

  addPhotoButton.addEventListener("click", () => {
    if (draft.photos.length >= MAX_PHOTOS) {
      setStatus(`最多保留 ${MAX_PHOTOS} 张照片。`, true);
      return;
    }
    fileMode = { action: "add", index: -1 };
    fileInput.multiple = true;
    fileInput.click();
  });

  fileInput.addEventListener("change", async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = "";
    if (!files.length || busy) return;

    const mode = { ...fileMode };
    busy = true;
    addPhotoButton.disabled = true;
    saveButton.disabled = true;
    exportButton.disabled = true;
    setStatus(`正在处理 ${files.length} 张照片…`);

    try {
      if (mode.action === "replace") {
        const compressed = await compressImage(files[0]);
        if (!draft.photos[mode.index]) throw new Error("要替换的照片已不存在");
        draft.photos[mode.index] = { ...draft.photos[mode.index], src: compressed };
      } else {
        const remaining = MAX_PHOTOS - draft.photos.length;
        const accepted = files.slice(0, Math.max(0, remaining));
        for (const file of accepted) {
          const src = await compressImage(file);
          draft.photos.push({
            src,
            title: "",
            date: "",
            caption: "",
          });
        }
        if (files.length > accepted.length) {
          setStatus(`最多 ${MAX_PHOTOS} 张，已只添加前 ${accepted.length} 张。`, true);
        }
      }
      renderPhotos();
      if (!statusEl.classList.contains("error")) {
        setStatus("图片已加入，点击“保存并应用”后生效。");
      }
    } catch (error) {
      setStatus(error && error.message ? error.message : "图片处理失败，请换一张再试。", true);
    } finally {
      busy = false;
      saveButton.disabled = false;
      exportButton.disabled = false;
      addPhotoButton.disabled = draft.photos.length >= MAX_PHOTOS;
    }
  });

  function persistDraft() {
    const countdown = readCountdownDraft();
    if (!countdown) return false;
    draft.countdown = countdown;
    draft.finale = readFinaleDraft();
    draft.toName = normalizeRecipient(toNameInput.value);
    const payload = {
      version: 1,
      toName: draft.toName,
      colors: draft.colors,
      countdown,
      finale: draft.finale,
      photos: draft.photos.map(serializePhoto),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      setStatus("浏览器存储空间不足，无法保存全部照片。请减少照片，或使用“导出 config.js”。", true);
      return false;
    }
    return true;
  }

  saveButton.addEventListener("click", () => {
    if (!persistDraft()) return;
    setStatus("已保存，正在应用…");
    saveButton.disabled = true;
    window.setTimeout(() => window.location.reload(), 260);
  });

  previewEnvelopeButton.addEventListener("click", () => {
    if (!persistDraft()) return;
    try {
      window.sessionStorage.removeItem(ENVELOPE_SESSION_KEY);
    } catch (_) {}
    window.location.reload();
  });

  exportButton.addEventListener("click", () => {
    try {
      const countdown = readCountdownDraft();
      if (!countdown) return;
      const config = cloneConfig(baseConfig);
      config.toName = normalizeRecipient(toNameInput.value);
      delete config.to;
      config.colors = { ...draft.colors };
      config.countdown = countdown;
      config.finale = readFinaleDraft();
      config.photos = draft.photos.map(serializePhoto);
      const js =
        "/* 由圣诞网页“个性化设置”导出；替换项目根目录的同名 config.js 后重新部署。 */\n" +
        "window.NOEL_CONFIG = " +
        safeJson(config) +
        ";\n";
      const blob = new Blob([js], { type: "text/javascript;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "config.js";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatus("已导出 config.js。用它替换项目中的同名文件并重新部署，其他访客就能看到。");
    } catch (_) {
      setStatus("导出失败，请减少照片数量后重试。", true);
    }
  });

  resetButton.addEventListener("click", () => {
    if (!window.confirm("确定恢复默认配色和照片吗？这会清除当前浏览器中保存的修改。")) return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (_) {
      // Storage may be unavailable; reload still restores the repository defaults in memory.
    }
    window.location.reload();
  });

  function serializePhoto(photo, index) {
    const result = {
      src: photo.src,
      date: cleanText(photo.date, 80),
      caption: cleanText(photo.caption, 200),
    };
    const title = cleanText(photo.title, 80);
    if (title && !/^No\.\d+$/i.test(title)) result.title = title;
    if (index !== undefined) result.date = result.date || "";
    return result;
  }

  function safeJson(value) {
    return JSON.stringify(value, null, 2).replace(/</g, "\\u003c");
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.readAsDataURL(file);
    });
  }

  async function compressImage(file) {
    if (!file || !/^image\/(jpeg|png|webp|avif)$/i.test(file.type)) {
      throw new Error("请选择 JPG、PNG、WebP 或 AVIF 图片");
    }
    if (file.size > 30 * 1024 * 1024) {
      throw new Error("单张图片不能超过 30MB");
    }

    const dataUrl = await readFileAsDataUrl(file);
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("无法解码这张图片"));
      img.src = dataUrl;
    });

    let output = dataUrl;
    for (const maxSide of [1280, 960, 720]) {
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("当前浏览器无法处理图片");
      context.fillStyle = "#fffafd";
      context.fillRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, width, height);

      for (const quality of [0.82, 0.72, 0.62]) {
        output = canvas.toDataURL("image/jpeg", quality);
        if (output.length <= 240_000) return output;
      }
    }
    return output;
  }
})();
