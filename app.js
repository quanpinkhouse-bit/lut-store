(() => {
  const cfg = window.STORE_CONFIG || {};
  const products = window.LUT_PRODUCTS || [];

  const CART_KEY = "lut_store_cart_v1";
  const API_TOKEN_KEY = "lut_api_token_v1";

  // Xóa triệt để các khóa localStorage cũ từng lưu dữ liệu người dùng cục bộ
  try {
    localStorage.removeItem("lut_store_users_v1");
    localStorage.removeItem("lut_store_session_v1");
  } catch {
    // Ignore storage access errors
  }

  let cart = loadCart();
  let currentFilter = "all";
  let activeCheckoutItems = [];
  let currentOrderCode = "";
  let paypalSdkLoaded = false;
  let orderPollTimer = null;
  let topupPollTimer = null;
  let topupCountdownTimer = null;
  let historyFilter = "paid";
  let currentOrderClaimSecret = "";
  let serverUserCache = null;
  let redeemInFlight = false;
  let topupInFlight = false;
  const serverDlTokens = {};

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function sanitizeUrl(rawUrl, allowMailto = false) {
    const val = String(rawUrl || "").trim();
    if (!val) return "";
    if (val.startsWith("./") || val.startsWith("/")) return val;
    try {
      const parsed = new URL(val, window.location.origin);
      if (parsed.protocol === "https:") return parsed.href;
      if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
        return parsed.href;
      }
      if (allowMailto && parsed.protocol === "mailto:") return val;
    } catch {
      return "";
    }
    return "";
  }

  function randomRefCode(prefix, len = 10) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    let out = prefix;
    for (let i = 0; i < bytes.length; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  }

  function getApiBase() {
    const raw = ((cfg.vietnamBank && cfg.vietnamBank.webhookApiBase) || "").trim().replace(/\/+$/, "");
    return sanitizeUrl(raw).replace(/\/+$/, "");
  }

  function hasLivePayPalClientId() {
    const id = (cfg.paypalClientId || "").trim();
    return Boolean(id && id !== "YOUR_PAYPAL_CLIENT_ID" && id !== "sb");
  }

  function formatPrice(amountVnd) {
    if (!amountVnd || amountVnd <= 0) return "FREE";
    return new Intl.NumberFormat("vi-VN").format(Math.round(amountVnd)) + "đ";
  }

  function vndToUsd(amountVnd) {
    const rate = (cfg.vietnamBank && cfg.vietnamBank.usdToVndRate) || 25000;
    return Number((amountVnd / rate).toFixed(2));
  }

  function vndToXu(totalVnd) {
    const vndPerXu = cfg.vndPerXu || 1000;
    return Math.max(1, Math.round(totalVnd / vndPerXu));
  }

  function formatPriceWithUsd(amountVnd) {
    if (!amountVnd || amountVnd <= 0) return "FREE";
    const xu = vndToXu(amountVnd);
    return `${xu} Xu (~$${vndToUsd(amountVnd).toFixed(2)})`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function reportRegistration(payload) {
    try {
      fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ "form-name": "member-registrations", ...payload }).toString(),
      }).catch(() => {});
    } catch {
      // Ignore on static hosts without form handler
    }

    const sheetUrl = sanitizeUrl(cfg.googleSheetWebhookUrl);
    if (sheetUrl) {
      try {
        fetch(sheetUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
      } catch {
        // Ignore network errors
      }
    }
  }

  // Server-only Authentication & Wallet
  function getCurrentUser() {
    return getApiBase() ? serverUserCache : null;
  }

  function userOwnsLut(lutId) {
    const user = getCurrentUser();
    if (!user || !Array.isArray(user.ownedLuts)) return false;
    return user.ownedLuts.some((o) => o.id === lutId);
  }

  function clearSensitiveClientState() {
    serverUserCache = null;
    Object.keys(serverDlTokens).forEach((k) => delete serverDlTokens[k]);
    const emailInput = $("#customer-email");
    if (emailInput) emailInput.value = "";
  }

  async function syncServerSession() {
    const apiBase = getApiBase();
    const token = localStorage.getItem(API_TOKEN_KEY);
    if (!apiBase || !token) {
      clearSensitiveClientState();
      updateAuthButton();
      renderProducts();
      return;
    }
    try {
      const res = await fetch(`${apiBase}/api/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        localStorage.removeItem(API_TOKEN_KEY);
        clearSensitiveClientState();
      } else {
        serverUserCache = await res.json();
        // Loại bỏ khỏi giỏ hàng các LUT mà tài khoản này đã mua trước đó
        cart = cart.filter((item) => !userOwnsLut(item.id));
        saveCart();
      }
    } catch {
      // Keep current state on transient network error
    }
    updateAuthButton();
    renderProducts();
  }

  function setSessionToken(apiToken) {
    if (apiToken) {
      localStorage.setItem(API_TOKEN_KEY, apiToken);
    } else {
      localStorage.removeItem(API_TOKEN_KEY);
      clearSensitiveClientState();
    }
    updateAuthButton();
    renderProducts();
  }

  function updateAuthButton() {
    const user = getCurrentUser();
    const labelEl = $("#auth-btn-label");
    if (!labelEl) return;
    if (!user) {
      labelEl.textContent = "Đăng nhập";
    } else {
      const xu = Number(user.xuBalance || 0);
      const tag = user.tier === "vip" ? `VIP · ${xu} Xu` : `${xu} Xu`;
      labelEl.textContent = `${user.name} · ${tag}`;
    }
  }

  function openAuthModal() {
    const user = getCurrentUser();
    const errEl = $("#auth-error");
    errEl.hidden = true;

    if (!getApiBase()) {
      $("#auth-guest-view").hidden = false;
      $("#auth-member-view").hidden = true;
      errEl.textContent =
        "Để bảo mật thông tin khách hàng, hệ thống Tài khoản & Ví Xu chỉ hoạt động khi kết nối Máy chủ bảo mật (webhookApiBase). Hiện tại bạn có thể Quyên góp qua VietQR / PayPal và gửi bill qua Instagram (@quan.psd) để nhận LUT trực tiếp.";
      errEl.hidden = false;
      openModal("auth-modal");
      return;
    }

    if (user) {
      $("#auth-guest-view").hidden = true;
      $("#auth-member-view").hidden = false;
      renderMemberView(user);
    } else {
      $("#auth-guest-view").hidden = false;
      $("#auth-member-view").hidden = true;
    }
    openModal("auth-modal");
  }

  function renderMemberView(user) {
    const mCfg = cfg.membership || { vipPriceVnd: 490000, vipDiscountPercent: 20 };
    $("#member-name-heading").textContent = user.name;
    $("#member-email-display").textContent = user.email;
    $("#member-xu-display").textContent = `Số dư ví: ${Number(user.xuBalance || 0)} Xu`;

    const badge = $("#member-tier-badge");
    if (user.tier === "vip") {
      badge.textContent = `Gói: Hội viên VIP (Giảm ${mCfg.vipDiscountPercent}%)`;
      badge.classList.add("is-vip");
      $("#vip-upgrade-box").hidden = true;
    } else {
      badge.textContent = "Gói: Thành viên Free";
      badge.classList.remove("is-vip");
      $("#vip-upgrade-box").hidden = false;
      $("#vip-price-label").textContent = formatPriceWithUsd(mCfg.vipPriceVnd || 490000);
      $("#vip-discount-label").textContent = `${mCfg.vipDiscountPercent}%`;
    }

    const ordersList = $("#member-orders-list");
    const owned = user.ownedLuts || [];
    if (owned.length === 0) {
      ordersList.innerHTML = `<p class="modal-desc" style="margin:0;">Bạn chưa sở hữu LUT trả phí nào.</p>`;
    } else {
      ordersList.innerHTML = owned
        .map(
          (item) => `
          <div class="checkout-item">
            <span>${escapeHtml(item.title)}</span>
            <button class="mini-copy-btn btn-member-dl" data-lut-id="${escapeHtml(item.id)}" type="button">Tải .cube</button>
          </div>
        `
        )
        .join("");
    }
  }

  // Cart (chỉ lưu ID sản phẩm công khai, không bao giờ lưu giá ở client)
  function loadCart() {
    try {
      const raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw
        .map((entry) => {
          const id = typeof entry === "string" ? entry : entry && entry.id;
          return products.find((p) => p.id === id && p.price > 0) || null;
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveCart() {
    const idsOnly = cart.map((item) => item.id);
    localStorage.setItem(CART_KEY, JSON.stringify(idsOnly));
    updateCartCount();
  }

  function updateCartCount() {
    const countEl = $("#cart-count");
    if (countEl) countEl.textContent = String(cart.length);
  }

  function addToCart(productId) {
    if (userOwnsLut(productId)) {
      triggerLutDownload(productId);
      return;
    }
    const product = products.find((p) => p.id === productId && p.price > 0);
    if (!product) return;
    if (!cart.some((item) => item.id === productId)) {
      cart.push(product);
      saveCart();
    }
    openCartModal();
  }

  function removeFromCart(productId) {
    cart = cart.filter((item) => item.id !== productId);
    saveCart();
    renderCartList();
  }

  function buildThumbnailSvg(product) {
    const [c1, c2, c3, c4] = product.palette || ["#1b263b", "#415a77", "#e07a5f", "#f2cc8f"];
    const shortLabel = product.title.slice(0, 18);
    return `
      <svg viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="g-${escapeHtml(product.id)}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${escapeHtml(c1)}" />
            <stop offset="48%" stop-color="${escapeHtml(c2)}" />
            <stop offset="82%" stop-color="${escapeHtml(c3)}" />
            <stop offset="100%" stop-color="${escapeHtml(c4)}" />
          </linearGradient>
        </defs>
        <rect width="300" height="300" fill="url(#g-${escapeHtml(product.id)})" />
        <circle cx="220" cy="78" r="56" fill="${escapeHtml(c4)}" opacity="0.35" />
        <path d="M0 215 Q80 175 160 205 T300 190 L300 300 L0 300 Z" fill="${escapeHtml(c1)}" opacity="0.72" />
        <rect x="16" y="236" width="268" height="44" rx="6" fill="rgba(0,0,0,0.58)" />
        <rect x="26" y="246" width="18" height="24" rx="3" fill="${escapeHtml(c1)}" stroke="#fff" stroke-width="1"/>
        <rect x="48" y="246" width="18" height="24" rx="3" fill="${escapeHtml(c2)}" stroke="#fff" stroke-width="1"/>
        <rect x="70" y="246" width="18" height="24" rx="3" fill="${escapeHtml(c3)}" stroke="#fff" stroke-width="1"/>
        <rect x="92" y="246" width="18" height="24" rx="3" fill="${escapeHtml(c4)}" stroke="#fff" stroke-width="1"/>
        <text x="122" y="262" fill="#fefefe" font-family="Space Mono, monospace" font-size="11" font-weight="700">${escapeHtml(shortLabel)}</text>
      </svg>
    `;
  }

  function initProfile() {
    if (cfg.brandName) $("#brand-name").textContent = cfg.brandName;
    if (cfg.tagline) $("#brand-tagline").textContent = cfg.tagline;
    if (cfg.sectionTitle) $("#store-section-title").textContent = cfg.sectionTitle;

    if (cfg.socials) {
      const safeEmail = sanitizeUrl(cfg.socials.email, true);
      const safeTiktok = sanitizeUrl(cfg.socials.tiktok);
      const safeIg = sanitizeUrl(cfg.socials.instagram);
      if (safeEmail) $("#social-email").href = safeEmail;
      if (safeTiktok) {
        $("#social-tiktok").href = safeTiktok;
        $("#tiktok-card").href = safeTiktok;
      }
      if (safeIg) $("#social-instagram").href = safeIg;
      if (cfg.socials.tiktokFollowers) {
        $("#tiktok-followers").textContent = cfg.socials.tiktokFollowers;
      }
    }

    const linksWrap = $("#featured-links");
    if (linksWrap && Array.isArray(cfg.featuredLinks)) {
      linksWrap.innerHTML = cfg.featuredLinks
        .map((link) => {
          const safeHref = sanitizeUrl(link.url) || "#";
          const isInternal = safeHref.startsWith("./") || safeHref.startsWith("/");
          const targetAttr = isInternal ? "" : ` target="_blank" rel="noopener noreferrer"`;
          const iconSvg =
            link.icon === "lamp"
              ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>`
              : link.icon === "bank"
              ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M2 18h20M12 3 2 8h20z"/></svg>`
              : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/></svg>`;
          return `
            <a class="bordered-card link-btn" href="${escapeHtml(safeHref)}"${targetAttr}>
              <span class="link-btn-icon">${iconSvg}</span>
              <span class="link-btn-text">
                <span class="link-btn-title">${escapeHtml(link.title)}</span>
                <span class="link-btn-sub">${escapeHtml(link.subtitle || "")}</span>
              </span>
              <span class="link-btn-more">⋮</span>
            </a>
          `;
        })
        .join("");
    }
  }

  function renderProducts() {
    const grid = $("#product-grid");
    const filtered = products.filter((p) => {
      if (currentFilter === "free") return p.price === 0;
      if (currentFilter === "paid") return p.price > 0;
      return true;
    });

    grid.innerHTML = filtered
      .map((p) => {
        const isFree = p.price === 0;
        const alreadyOwned = !isFree && userOwnsLut(p.id);
        const safeImg = sanitizeUrl(p.image);
        const thumbHtml = safeImg
          ? `<img src="${escapeHtml(safeImg)}" alt="${escapeHtml(p.title)}" loading="lazy" />`
          : buildThumbnailSvg(p);

        const priceBadgeHtml = isFree
          ? "FREE"
          : alreadyOwned
          ? "ĐÃ SỞ HỮU"
          : `${vndToXu(p.price)} Xu<span class="price-usd-sub">~$${vndToUsd(p.price).toFixed(2)}</span>`;

        const actionLabel = isFree ? "Tải miễn phí" : alreadyOwned ? "⬇ Tải lại (.cube)" : "Đổi Xu tải về";

        return `
          <article class="bordered-card product-card">
            <div class="product-thumb">
              ${thumbHtml}
              ${p.tag ? `<span class="tag-badge">${escapeHtml(p.tag)}</span>` : ""}
              <span class="price-badge">${priceBadgeHtml}</span>
            </div>
            <div class="product-body">
              <div>
                <h3 class="product-title">${escapeHtml(p.title)}</h3>
                <p class="product-sub">${escapeHtml(p.subtitle || p.compatibility || "")}</p>
              </div>
              <div class="product-actions">
                <button class="cta-btn cta-primary btn-buy-now" data-id="${escapeHtml(p.id)}" type="button">
                  ${actionLabel}
                </button>
                ${
                  isFree || alreadyOwned
                    ? ""
                    : `<button class="cta-btn cta-outline btn-add-cart" data-cart-id="${escapeHtml(
                        p.id
                      )}" title="Thêm vào giỏ" aria-label="Thêm vào giỏ" type="button">+</button>`
                }
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
    if (id === "checkout-modal" && orderPollTimer) {
      clearInterval(orderPollTimer);
      orderPollTimer = null;
    }
    if (id === "topup-modal") {
      if (topupPollTimer) {
        clearInterval(topupPollTimer);
        topupPollTimer = null;
      }
      if (topupCountdownTimer) {
        clearInterval(topupCountdownTimer);
        topupCountdownTimer = null;
      }
    }
  }

  function openCartModal() {
    cart = cart.filter((item) => !userOwnsLut(item.id));
    saveCart();
    renderCartList();
    openModal("cart-modal");
  }

  function renderCartList() {
    const listEl = $("#cart-list");
    const totalEl = $("#cart-total");
    const checkoutBtn = $("#btn-cart-checkout");

    if (cart.length === 0) {
      listEl.innerHTML = `<p class="modal-desc" style="margin:0;">Giỏ hàng đang trống. Chọn "Đổi Xu tải về" hoặc "+" để thêm LUT.</p>`;
      totalEl.textContent = "0 Xu";
      checkoutBtn.disabled = true;
      checkoutBtn.style.opacity = "0.5";
      return;
    }

    checkoutBtn.disabled = false;
    checkoutBtn.style.opacity = "1";

    listEl.innerHTML = cart
      .map(
        (item) => `
        <div class="checkout-item">
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <div style="font-size:11px;color:#b8b8b8;">${formatPriceWithUsd(item.price)}</div>
          </div>
          <button class="checkout-item-remove" data-remove-id="${escapeHtml(item.id)}" type="button">Xóa</button>
        </div>
      `
      )
      .join("");

    const total = cart.reduce((sum, item) => sum + Number(item.price || 0), 0);
    totalEl.textContent = formatPriceWithUsd(total);
  }

  function resolveCanonicalItems(rawItems) {
    const user = getCurrentUser();
    const mCfg = cfg.membership || { vipTitle: "Hội viên VIP (PRO)", vipPriceVnd: 490000 };
    return (rawItems || [])
      .map((item) => {
        if (item && item.id === "vip-membership") {
          if (user && user.tier === "vip") return null;
          return {
            id: "vip-membership",
            title: mCfg.vipTitle || "Hội viên VIP (PRO)",
            price: Number(mCfg.vipPriceVnd || 490000),
          };
        }
        const found = products.find((p) => p.id === (item && item.id)) || null;
        if (found && found.price > 0 && userOwnsLut(found.id)) return null;
        return found;
      })
      .filter(Boolean);
  }

  function switchPayTab(target) {
    $$(".pay-tab").forEach((t) => t.classList.toggle("active", t.dataset.paytab === target));
    $("#tab-bank-vn").hidden = target !== "bank-vn";
    $("#tab-wallet-xu").hidden = target !== "wallet-xu";
    $("#tab-paypal-sdk").hidden = target !== "paypal-sdk";
    $("#tab-paypal-qr").hidden = target !== "paypal-qr";
  }

  function openCheckout(rawItems) {
    // Nếu khách bấm trực tiếp vào 1 LUT mà họ đã mua rồi -> tải lại luôn không trừ Xu
    if (Array.isArray(rawItems) && rawItems.length === 1 && rawItems[0] && userOwnsLut(rawItems[0].id)) {
      triggerLutDownload(rawItems[0].id);
      return;
    }

    const items = resolveCanonicalItems(rawItems);
    if (items.length === 0) return;
    activeCheckoutItems = items;
    currentOrderCode = randomRefCode("OD", 10);

    $("#checkout-form-view").hidden = false;
    $("#checkout-success-view").hidden = true;
    $("#checkout-error").hidden = true;

    const user = getCurrentUser();
    if (user) {
      $("#customer-email").value = user.email;
    }

    const mCfg = cfg.membership || { vipDiscountPercent: 20 };
    const isVip = user && user.tier === "vip";
    const isMembershipPurchase = items.some((i) => i.id === "vip-membership");
    const rawTotal = items.reduce((sum, item) => sum + Number(item.price || 0), 0);
    const total =
      isVip && !isMembershipPurchase && rawTotal > 0
        ? Math.round(rawTotal * (1 - (mCfg.vipDiscountPercent || 20) / 100))
        : rawTotal;

    $("#checkout-items").innerHTML = items
      .map(
        (item) => `
        <div class="checkout-item">
          <span>${escapeHtml(item.title)}</span>
          <strong>${formatPriceWithUsd(item.price)}</strong>
        </div>
      `
      )
      .join("");

    $("#checkout-total").textContent =
      total <= 0
        ? "FREE (0 Xu)"
        : isVip && !isMembershipPurchase
        ? `${formatPriceWithUsd(total)} (VIP -${mCfg.vipDiscountPercent}%)`
        : formatPriceWithUsd(total);

    if (total <= 0) {
      $("#free-checkout-box").hidden = false;
      $("#paid-checkout-box").hidden = true;
    } else {
      $("#free-checkout-box").hidden = true;
      $("#paid-checkout-box").hidden = false;

      const livePayPal = hasLivePayPalClientId();
      const sdkTabBtn = $("#tab-btn-paypal-sdk");
      if (sdkTabBtn) sdkTabBtn.hidden = !livePayPal;

      const tabsWrap = $("#paid-checkout-box .pay-tabs");
      if (tabsWrap) {
        tabsWrap.style.gridTemplateColumns = livePayPal ? "repeat(4, 1fr)" : "repeat(3, 1fr)";
      }

      setupBankTransfer(total);
      setupXuWallet(total);
      if (livePayPal) setupPayPalCheckout(total);
      setupPayPalQr(total);

      switchPayTab("bank-vn");
    }

    openModal("checkout-modal");
  }

  function validateEmailInput() {
    const email = $("#customer-email").value.trim();
    const errEl = $("#checkout-error");
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errEl.textContent = "Vui lòng nhập email hợp lệ để nhận link tải LUT.";
      errEl.hidden = false;
      $("#customer-email").focus();
      return null;
    }
    errEl.hidden = true;
    return email;
  }

  function setupPayPalCheckout(totalVnd) {
    const container = $("#paypal-button-container");
    const clientId = (cfg.paypalClientId || "").trim();
    const totalUsd = vndToUsd(totalVnd);
    container.innerHTML = "";

    if (!hasLivePayPalClientId()) return;

    const renderButtons = () => {
      if (!window.paypal) return;
      window.paypal
        .Buttons({
          style: { layout: "vertical", color: "gold", shape: "rect", label: "paypal" },
          createOrder: (_data, actions) => {
            if (!validateEmailInput()) {
              return Promise.reject(new Error("Missing email"));
            }
            return actions.order.create({
              purchase_units: [
                {
                  description: activeCheckoutItems.map((i) => i.title).join(", ").slice(0, 120),
                  amount: {
                    currency_code: cfg.paypalCurrency || "USD",
                    value: totalUsd.toFixed(2),
                  },
                },
              ],
            });
          },
          onApprove: (_data, actions) => {
            return actions.order.capture().then((details) => {
              // Luôn đối soát đơn PayPal qua mã giao dịch để bảo vệ file trả phí
              completeOrder(details.id || currentOrderCode, "PayPal Checkout", true);
            });
          },
          onError: () => {
            const errEl = $("#checkout-error");
            errEl.textContent = "Không thể khởi tạo thanh toán PayPal. Vui lòng dùng QR PayPal hoặc Ví Xu.";
            errEl.hidden = false;
          },
        })
        .render("#paypal-button-container");
    };

    if (paypalSdkLoaded && window.paypal) {
      renderButtons();
      return;
    }

    const script = document.createElement("script");
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(
      clientId
    )}&currency=${encodeURIComponent(cfg.paypalCurrency || "USD")}`;
    script.onload = () => {
      paypalSdkLoaded = true;
      renderButtons();
    };
    document.head.appendChild(script);
  }

  function setupPayPalQr(totalVnd) {
    const username = cfg.paypalMeUsername || "QuanNguyen0117";
    const totalUsd = vndToUsd(totalVnd);
    const payUrl = `https://paypal.me/${encodeURIComponent(username)}/${totalUsd.toFixed(2)}USD`;

    $("#qr-order-code").textContent = currentOrderCode;
    const linkEl = $("#paypal-me-link");
    linkEl.href = payUrl;
    linkEl.dataset.payUrl = payUrl;

    const canvas = $("#paypal-qr-canvas");
    const ctx = canvas.getContext("2d");
    drawFallbackQrCard(ctx, canvas.width, canvas.height, username, totalUsd);

    const qrImg = new Image();
    qrImg.crossOrigin = "anonymous";
    qrImg.onload = () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(qrImg, 0, 0, canvas.width, canvas.height);
    };
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=188x188&data=${encodeURIComponent(payUrl)}`;
  }

  function drawFallbackQrCard(ctx, w, h, username, totalUsd) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#003087";
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = "#003087";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PayPal.me", w / 2, 54);

    ctx.fillStyle = "#000000";
    ctx.font = "bold 13px monospace";
    ctx.fillText(`@${username}`, w / 2, 90);
    ctx.fillText(`$${totalUsd.toFixed(2)} USD`, w / 2, 118);

    ctx.fillStyle = "#555555";
    ctx.font = "11px monospace";
    ctx.fillText(currentOrderCode, w / 2, 152);
  }

  function renderVietQrImage(bank, vndAmount, memoCode) {
    const vndFormatted = formatPrice(vndAmount);
    $("#bank-name-val").textContent = bank.bankName || bank.bankId;
    $("#bank-stk-val").textContent = bank.accountNumber;
    $("#bank-owner-val").textContent = bank.accountName;
    $("#bank-vnd-val").textContent = `${vndFormatted} (~$${vndToUsd(vndAmount).toFixed(2)})`;
    $("#bank-memo-val").textContent = memoCode;

    const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(
      bank.bankId
    )}-${encodeURIComponent(bank.accountNumber)}-compact2.png?amount=${vndAmount}&addInfo=${encodeURIComponent(
      memoCode
    )}&accountName=${encodeURIComponent(bank.accountName)}`;

    const imgEl = $("#vietqr-img");
    imgEl.src = qrUrl;
    imgEl.onerror = () => {
      imgEl.alt = `${bank.bankId} - ${bank.accountNumber} - ${vndFormatted}`;
    };
  }

  async function setupBankTransfer(totalVnd) {
    if (orderPollTimer) {
      clearInterval(orderPollTimer);
      orderPollTimer = null;
    }
    currentOrderClaimSecret = "";

    const bank = cfg.vietnamBank || {
      bankId: "VCB",
      bankName: "Vietcombank",
      accountNumber: "9379003810",
      accountName: "NGUYEN VAN HOANG QUAN",
      usdToVndRate: 25000,
    };
    const vndAmount = Math.round(totalVnd);
    renderVietQrImage(bank, vndAmount, currentOrderCode);

    const apiBase = getApiBase();
    if (!apiBase) return;

    const token = localStorage.getItem(API_TOKEN_KEY);
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      const res = await fetch(`${apiBase}/api/order-intent`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: $("#customer-email").value.trim() || "guest@local",
          lutIds: activeCheckoutItems.map((i) => i.id),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.code || !data.claimSecret) return;

      currentOrderCode = data.code;
      currentOrderClaimSecret = data.claimSecret;
      renderVietQrImage(bank, Number(data.expectedVnd || vndAmount), currentOrderCode);
      setupPayPalQr(Number(data.expectedVnd || vndAmount));

      const watchCode = currentOrderCode;
      const watchSecret = currentOrderClaimSecret;
      orderPollTimer = setInterval(async () => {
        if ($("#checkout-modal").hidden || currentOrderCode !== watchCode) {
          clearInterval(orderPollTimer);
          orderPollTimer = null;
          return;
        }
        try {
          const pollRes = await fetch(`${apiBase}/api/check-direct-order`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: watchCode, claimSecret: watchSecret }),
          });
          const pollData = await pollRes.json();
          if (pollData && pollData.paid) {
            clearInterval(orderPollTimer);
            orderPollTimer = null;
            if (pollData.dlTokens) Object.assign(serverDlTokens, pollData.dlTokens);
            await syncServerSession();
            if (!$("#customer-email").value.trim()) {
              $("#customer-email").value = (getCurrentUser() && getCurrentUser().email) || "paid@vietqr.vn";
            }
            completeOrder(watchCode, "VietQR Tự động (SePay)", false);
          }
        } catch {
          // Ignore transient network error
        }
      }, 3000);
    } catch {
      // Fallback to manual receipt confirmation if backend unreachable
    }
  }

  function setupXuWallet(totalVnd) {
    const user = getCurrentUser();
    const balance = user ? Number(user.xuBalance || 0) : 0;
    const costXu = vndToXu(totalVnd);
    $("#checkout-xu-balance").textContent = `${balance} Xu`;
    $("#checkout-xu-cost").textContent = `${costXu} Xu`;

    const payBtn = $("#btn-pay-xu");
    payBtn.dataset.costXu = String(costXu);
    payBtn.disabled = false;

    if (!getApiBase()) {
      payBtn.textContent = "Quyên góp qua VietQR / IG";
    } else if (!user) {
      payBtn.textContent = "Đăng nhập để đổi Xu";
    } else if (balance < costXu) {
      payBtn.textContent = `Thiếu ${costXu - balance} Xu`;
    } else {
      payBtn.textContent = `Đổi ${costXu} Xu tải về`;
    }
  }

  // Top-up / Quyên góp Modal
  let topupMethod = "qr";
  let pendingTopup = null;

  function openTopupModal() {
    const user = getCurrentUser();
    $("#topup-current-xu").textContent = `${user ? Number(user.xuBalance || 0) : 0} Xu`;
    $("#topup-error").hidden = true;
    $("#topup-select-panel").hidden = false;
    $("#topup-pay-panel").hidden = true;
    $("#topup-history-panel").hidden = true;

    $$(".topup-tab").forEach((t) => t.classList.toggle("active", t.dataset.topuptab === "qr"));
    topupMethod = "qr";

    renderTopupPackages();
    renderTopupHistory(user);
    openModal("topup-modal");
  }

  function renderTopupPackages() {
    const list = $("#topup-packages-list");
    const packs = cfg.topupPackages || [];
    list.innerHTML = packs
      .map(
        (p, idx) => `
        <label class="topup-pack-item">
          <input type="radio" name="topup-pack" value="${escapeHtml(p.id)}" ${idx === 0 ? "checked" : ""} />
          <span>${escapeHtml(p.label)} <small style="color:#94a3b8;">(~$${vndToUsd(p.vnd).toFixed(2)})</small></span>
        </label>
      `
      )
      .join("");
    const customWrap = $("#topup-custom-wrap");
    if (customWrap) customWrap.hidden = true;
    const customInput = $("#topup-custom-input");
    if (customInput) customInput.value = "";
    updateTopupPreview();
  }

  function parseCleanCustomVnd() {
    const raw = String(($("#topup-custom-input") && $("#topup-custom-input").value) || "").replace(/\D/g, "");
    return raw ? Math.floor(Number(raw)) : 0;
  }

  function getSelectedTopupInfo() {
    const selected = document.querySelector('input[name="topup-pack"]:checked');
    const vndPerXu = cfg.vndPerXu || 1000;
    if (!selected) return { vnd: 10000, xu: 10, bonus: 0 };

    if (selected.value === "custom") {
      const vnd = parseCleanCustomVnd();
      const xu = Math.floor(vnd / vndPerXu);
      const bonus = vnd >= 50000 ? Math.floor(xu * 0.1) : 0;
      return { vnd, xu, bonus };
    }

    const pack = (cfg.topupPackages || []).find((p) => p.id === selected.value);
    return pack ? { vnd: pack.vnd, xu: pack.xu, bonus: pack.bonus || 0 } : { vnd: 10000, xu: 10, bonus: 0 };
  }

  function updateTopupPreview() {
    const info = getSelectedTopupInfo();
    const totalXu = info.xu + info.bonus;
    $("#topup-preview-vnd").textContent = `${new Intl.NumberFormat("vi-VN").format(info.vnd)} VND (~$${vndToUsd(
      info.vnd
    ).toFixed(2)})`;
    $("#topup-preview-xu").textContent =
      info.bonus > 0 ? `${totalXu} Xu (${info.xu} + ${info.bonus} Bonus)` : `${totalXu} Xu`;

    const hintEl = $("#topup-custom-hint");
    if (hintEl) {
      if (info.vnd < 10000) {
        hintEl.textContent = "Tối thiểu: 10.000 đ";
      } else {
        hintEl.textContent =
          info.bonus > 0
            ? `Bạn sẽ nhận: ${info.xu} Xu và ${info.bonus} Xu Bonus`
            : `Bạn sẽ nhận: ${info.xu} Xu`;
      }
    }
  }

  function startTopupCountdown(seconds = 360) {
    if (topupCountdownTimer) {
      clearInterval(topupCountdownTimer);
      topupCountdownTimer = null;
    }
    const pill = $("#topup-countdown");
    let remaining = seconds;
    const renderTime = () => {
      if (!pill) return;
      const m = String(Math.floor(remaining / 60)).padStart(2, "0");
      const s = String(remaining % 60).padStart(2, "0");
      pill.textContent = `${m}:${s}`;
    };
    renderTime();
    topupCountdownTimer = setInterval(() => {
      if ($("#topup-modal").hidden || $("#topup-pay-panel").hidden) {
        clearInterval(topupCountdownTimer);
        topupCountdownTimer = null;
        return;
      }
      remaining = Math.max(0, remaining - 1);
      renderTime();
      if (remaining <= 0) {
        clearInterval(topupCountdownTimer);
        topupCountdownTimer = null;
      }
    }, 1000);
  }

  function openTopupQrView(record) {
    const bank = cfg.vietnamBank || { bankId: "VCB", bankName: "Vietcombank", accountNumber: "9379003810", accountName: "NGUYEN VAN HOANG QUAN" };
    const igUrl = sanitizeUrl(cfg.socials && cfg.socials.instagram) || "https://instagram.com/quan.psd";

    pendingTopup = record;
    $("#topup-bank-name").textContent = bank.bankName || bank.bankId;
    $("#topup-bank-stk").textContent = bank.accountNumber;
    $("#topup-code-val").textContent = record.code;
    $("#topup-pay-amount").textContent = `${new Intl.NumberFormat("vi-VN").format(record.vnd)} đ (~$${vndToUsd(record.vnd).toFixed(2)})`;
    $("#topup-pay-xu").textContent = `${record.xu} Xu`;
    if ($("#btn-topup-ig-support")) $("#btn-topup-ig-support").href = igUrl;

    if (record.method === "PayPal") {
      const rate = bank.usdToVndRate || 25000;
      const usd = (record.vnd / rate).toFixed(2);
      const username = cfg.paypalMeUsername || "QuanNguyen0117";
      const paypalUrl = `https://paypal.me/${encodeURIComponent(username)}/${usd}USD`;
      $("#topup-vietqr-img").hidden = true;
      $("#topup-paypal-info").hidden = false;
      $("#topup-paypal-link").href = paypalUrl;
    } else {
      $("#topup-paypal-info").hidden = true;
      $("#topup-vietqr-img").hidden = false;
      $("#topup-vietqr-img").src = `https://img.vietqr.io/image/${encodeURIComponent(bank.bankId)}-${encodeURIComponent(
        bank.accountNumber
      )}-compact2.png?amount=${record.vnd}&addInfo=${encodeURIComponent(record.code)}&accountName=${encodeURIComponent(
        bank.accountName
      )}`;
    }

    $("#topup-select-panel").hidden = true;
    $("#topup-history-panel").hidden = true;
    $("#topup-pay-panel").hidden = false;
    startTopupCountdown(360);
    if (record.method !== "PayPal") {
      startTopupAutoPolling(record);
    }
  }

  function renderTopupHistory(user) {
    const list = $("#topup-history-list");
    const igUrl = sanitizeUrl(cfg.socials && cfg.socials.instagram) || "https://instagram.com/quan.psd";

    if (!getApiBase() || !user) {
      list.innerHTML = `
        <p class="modal-desc" style="margin:0 0 10px;">
          Sau khi chuyển khoản đúng nội dung <code>QN...</code>, nếu sau 30 giây hệ thống chưa tự động cộng Xu, bạn bấm nút bên dưới gửi ảnh CK để hỗ trợ cộng thủ công.
        </p>
        <a class="cta-btn cta-primary" href="${escapeHtml(igUrl)}" target="_blank" rel="noopener noreferrer">
          Hỗ trợ qua Instagram (@quan.psd)
        </a>
      `;
      return;
    }

    const allHistory = user.topupHistory || [];
    const filtered = allHistory.filter((h) => {
      const isPending = String(h.status || "").toLowerCase().includes("chờ");
      return historyFilter === "pending" ? isPending : !isPending;
    });

    if (filtered.length === 0) {
      list.innerHTML = `<p class="modal-desc" style="margin:0;">Không có giao dịch nào trong mục "${
        historyFilter === "pending" ? "Chưa nạp xu" : "Hoàn thành"
      }".</p>`;
      return;
    }

    list.innerHTML = filtered
      .map((h) => {
        const status = h.status || "Đã duyệt";
        const isPending = status.toLowerCase().includes("chờ");
        const pendingActions = isPending
          ? `<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">
              <button class="mini-copy-btn btn-reopen-qr" data-code="${escapeHtml(h.code)}" data-vnd="${Number(h.vnd || 0)}" data-xu="${Number(h.xu || 0)}" type="button">Mở mã QR</button>
              <button class="mini-copy-btn btn-recheck-topup" data-code="${escapeHtml(h.code)}" type="button">🔄 Kiểm tra lại</button>
              <a class="mini-copy-btn" style="text-decoration:none;opacity:0.8;" href="${escapeHtml(igUrl)}" target="_blank" rel="noopener noreferrer">Gửi bill IG</a>
            </div>`
          : "";

        return `
        <div class="checkout-item">
          <div>
            <strong>+${Number(h.xu || 0)} Xu · ${escapeHtml(h.method)} (${escapeHtml(h.code)})</strong>
            <div style="font-size:11px;color:#b8b8b8;">${escapeHtml(h.date)} · ${isPending ? "Chưa nạp xu" : "✓ Hoàn thành"}</div>
            ${pendingActions}
          </div>
          <strong>${new Intl.NumberFormat("vi-VN").format(Number(h.vnd || 0))}đ</strong>
        </div>
      `;
      })
      .join("");
  }

  function startTopupAutoPolling(topupRecord) {
    if (topupPollTimer) {
      clearInterval(topupPollTimer);
      topupPollTimer = null;
    }
    const apiBase = getApiBase();
    const token = localStorage.getItem(API_TOKEN_KEY);
    if (!apiBase || !token || !topupRecord) return;

    topupPollTimer = setInterval(async () => {
      if ($("#topup-modal").hidden || !pendingTopup || pendingTopup.code !== topupRecord.code) {
        clearInterval(topupPollTimer);
        topupPollTimer = null;
        return;
      }
      try {
        const res = await fetch(`${apiBase}/api/check-order?code=${encodeURIComponent(topupRecord.code)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data && data.paid) {
          clearInterval(topupPollTimer);
          topupPollTimer = null;
          pendingTopup = null;
          await syncServerSession();
          const user = getCurrentUser();
          if (user) {
            $("#topup-current-xu").textContent = `${Number(user.xuBalance || 0)} Xu`;
            renderTopupHistory(user);
          }
          launchCelebrationEffect();
          $("#topup-pay-panel").hidden = true;
          $("#topup-history-panel").hidden = false;
          $$(".topup-tab").forEach((t) => t.classList.toggle("active", t.dataset.topuptab === "history"));
        }
      } catch {
        // Ignore transient network errors while polling
      }
    }, 3000);
  }

  function launchCelebrationEffect() {
    const canvas = document.createElement("canvas");
    canvas.className = "celebration-canvas";
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const colors = ["#ffd166", "#06d6a0", "#118ab2", "#ef476f", "#fefefe", "#f77f00"];
    const particles = [];

    for (let i = 0; i < 110; i++) {
      const angle = Math.random() * Math.PI + Math.PI;
      const speed = 5 + Math.random() * 10;
      particles.push({
        x: canvas.width * (0.25 + Math.random() * 0.5),
        y: canvas.height * (0.55 + Math.random() * 0.2),
        vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 4,
        vy: Math.sin(angle) * speed - Math.random() * 4,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        alpha: 1,
      });
    }

    const start = performance.now();
    const duration = 2600;

    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      particles.forEach((p) => {
        p.vy += 0.26;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        p.alpha = Math.max(0, 1 - elapsed / duration);

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      });

      if (elapsed < duration) {
        requestAnimationFrame(frame);
      } else {
        canvas.remove();
      }
    }

    requestAnimationFrame(frame);
  }

  function completeOrder(orderId, methodLabel, isPendingApproval = false) {
    const email = validateEmailInput();
    if (!email) return;

    $("#checkout-form-view").hidden = true;
    $("#checkout-success-view").hidden = false;

    const badgeEl = $("#checkout-success-view .success-badge");
    const headingEl = $("#checkout-success-view .modal-title");
    const igUrl = sanitizeUrl(cfg.socials && cfg.socials.instagram) || "https://instagram.com/quan.psd";

    if (isPendingApproval) {
      if (badgeEl) {
        badgeEl.textContent = "⏳ ĐANG CHỜ ĐỐI SOÁT CHUYỂN KHOẢN";
        badgeEl.style.background = "#f59e0b";
      }
      if (headingEl) headingEl.textContent = "Đã ghi nhận mã đơn!";

      $("#success-summary").innerHTML = `
        Mã đơn: <strong>${escapeHtml(orderId)}</strong><br/>
        Phương thức: <strong>${escapeHtml(methodLabel)}</strong><br/>
        Email nhận LUT: <strong>${escapeHtml(email)}</strong><br/><br/>
        Vui lòng gửi ảnh biên lai chuyển khoản kèm mã <strong>${escapeHtml(orderId)}</strong> qua Instagram để shop đối soát và gửi link tải file <code>.cube</code> riêng cho bạn!
      `;

      $("#success-downloads").innerHTML = `
        <a class="cta-btn cta-primary" href="${escapeHtml(igUrl)}" target="_blank" rel="noopener noreferrer">
          Gửi ảnh bill qua Instagram (@quan.psd)
        </a>
      `;
      return;
    }

    if (badgeEl) {
      badgeEl.textContent = "✓ HOÀN TẤT";
      badgeEl.style.background = "#10b981";
    }
    if (headingEl) headingEl.textContent = "Sẵn sàng tải file!";

    $("#success-summary").innerHTML = `
      Mã đơn: <strong>${escapeHtml(orderId)}</strong><br/>
      Phương thức: <strong>${escapeHtml(methodLabel)}</strong><br/>
      Email: <strong>${escapeHtml(email)}</strong>
    `;

    const hasVipUpgrade = activeCheckoutItems.some((i) => i.id === "vip-membership");
    const lutItems = activeCheckoutItems.filter((i) => i.id !== "vip-membership");

    $("#success-downloads").innerHTML =
      hasVipUpgrade && lutItems.length === 0
        ? `<p class="success-text" style="margin:0;">Tài khoản của bạn đã được nâng cấp lên <strong>Hội viên VIP</strong>!</p>`
        : lutItems
            .map(
              (item) => `
            <button class="cta-btn cta-primary btn-download-lut" data-lut-id="${escapeHtml(item.id)}" type="button">
              ⬇ Tải ${escapeHtml(item.title)} (.cube)
            </button>
          `
            )
            .join("");

    const purchasedIds = new Set(activeCheckoutItems.map((i) => i.id));
    cart = cart.filter((item) => !purchasedIds.has(item.id));
    saveCart();
    renderProducts();
    launchCelebrationEffect();
  }

  async function triggerLutDownload(lutId) {
    const item = products.find((p) => p.id === lutId);
    if (!item) return;

    // 1. LUT miễn phí
    const safeFreeUrl = sanitizeUrl(item.downloadUrl);
    if (Number(item.price || 0) <= 0 && safeFreeUrl) {
      const a = document.createElement("a");
      a.href = encodeURI(safeFreeUrl);
      a.download = safeFreeUrl.split("/").pop() || `${item.id}.cube`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    // 2. LUT trả phí: bắt buộc dùng One-Time Nonce từ Server
    const apiBase = getApiBase();
    if (!apiBase) {
      alert("File trả phí được bảo vệ riêng. Vui lòng gửi biên lai qua Instagram (@quan.psd) để nhận link tải.");
      return;
    }

    let dlToken = serverDlTokens[lutId];
    // Xóa ngay khỏi bộ nhớ vì mỗi Nonce chỉ được dùng đúng 1 lần trên Server
    delete serverDlTokens[lutId];

    if (!dlToken) {
      const authToken = localStorage.getItem(API_TOKEN_KEY);
      if (authToken) {
        try {
          const res = await fetch(`${apiBase}/api/download-token`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ lutId }),
          });
          const data = await res.json();
          if (res.ok && data.token) {
            dlToken = data.token;
          }
        } catch {
          // Ignore network error
        }
      }
    }

    if (!dlToken) {
      alert("Không tìm thấy quyền tải hợp lệ trên máy chủ cho file này.");
      return;
    }

    const a = document.createElement("a");
    a.href = `${apiBase}/api/download?id=${encodeURIComponent(lutId)}&token=${encodeURIComponent(dlToken)}`;
    a.download = `${lutId}.cube`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function bindEvents() {
    $$(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$(".filter-pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentFilter = btn.dataset.filter;
        renderProducts();
      });
    });

    $("#product-grid").addEventListener("click", (e) => {
      const buyBtn = e.target.closest(".btn-buy-now");
      if (buyBtn) {
        const product = products.find((p) => p.id === buyBtn.dataset.id);
        if (product) openCheckout([product]);
        return;
      }
      const addBtn = e.target.closest(".btn-add-cart");
      if (addBtn) {
        addToCart(addBtn.dataset.cartId);
      }
    });

    $("#cart-list").addEventListener("click", (e) => {
      const rmBtn = e.target.closest(".checkout-item-remove");
      if (rmBtn) removeFromCart(rmBtn.dataset.removeId);
    });

    $("#btn-cart").addEventListener("click", openCartModal);
    $("#btn-sticky-checkout").addEventListener("click", () => {
      if (cart.length > 0) {
        openCheckout(cart);
      } else {
        openTopupModal();
      }
    });

    $("#btn-cart-checkout").addEventListener("click", () => {
      if (cart.length === 0) return;
      closeModal("cart-modal");
      openCheckout(cart);
    });

    $("#btn-subscribe").addEventListener("click", () => {
      $("#subscribe-msg").hidden = true;
      openModal("subscribe-modal");
    });

    $("#subscribe-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const email = $("#subscribe-email").value.trim();
      if (!email) return;
      reportRegistration({ name: "Subscriber", email, registeredAt: new Date().toISOString() });
      $("#subscribe-msg").textContent = `Đã đăng ký nhận thông báo cho ${email}!`;
      $("#subscribe-msg").hidden = false;
      $("#subscribe-email").value = "";
    });

    $$(".pay-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        switchPayTab(tab.dataset.paytab);
      });
    });

    $("#btn-pay-xu").addEventListener("click", async () => {
      if (redeemInFlight) return;
      const apiBase = getApiBase();
      if (!apiBase) {
        closeModal("checkout-modal");
        openTopupModal();
        return;
      }

      const user = getCurrentUser();
      if (!user) {
        closeModal("checkout-modal");
        openAuthModal();
        return;
      }

      if (!validateEmailInput()) return;

      const payBtn = $("#btn-pay-xu");
      const prevText = payBtn.textContent;
      redeemInFlight = true;
      payBtn.disabled = true;
      payBtn.textContent = "Đang xác thực...";

      const token = localStorage.getItem(API_TOKEN_KEY);
      const lutIds = activeCheckoutItems.map((i) => i.id);
      try {
        const res = await fetch(`${apiBase}/api/redeem-xu`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ lutIds }),
        });
        const data = await res.json();
        if (!res.ok) {
          const errEl = $("#checkout-error");
          errEl.textContent = data.error || "Không thể đổi Xu trên máy chủ.";
          errEl.hidden = false;
          return;
        }
        if (serverUserCache) {
          serverUserCache.xuBalance = data.xuBalance;
          serverUserCache.tier = data.tier || serverUserCache.tier;
          serverUserCache.ownedLuts = data.ownedLuts;
        }
        if (data.dlTokens) {
          Object.assign(serverDlTokens, data.dlTokens);
        }
        updateAuthButton();
        completeOrder(currentOrderCode, "Đổi Xu (Máy chủ xác thực)", false);
      } catch {
        const errEl = $("#checkout-error");
        errEl.textContent = "Lỗi kết nối máy chủ xác thực Xu.";
        errEl.hidden = false;
      } finally {
        redeemInFlight = false;
        payBtn.disabled = false;
        payBtn.textContent = prevText;
      }
    });

    $("#btn-goto-topup").addEventListener("click", () => {
      closeModal("checkout-modal");
      openTopupModal();
    });

    $("#btn-free-download").addEventListener("click", () => {
      if (activeCheckoutItems.length === 0) return;
      if (!activeCheckoutItems.every((i) => Number(i.price || 0) <= 0)) return;
      completeOrder(currentOrderCode, "Miễn phí (Free)", false);
    });

    $("#btn-confirm-qr").addEventListener("click", () => {
      completeOrder(currentOrderCode, "QR PayPal / PayPal.me", true);
    });

    $("#btn-confirm-bank").addEventListener("click", () => {
      completeOrder(currentOrderCode, "Chuyển khoản VietQR", true);
    });

    $("#btn-copy-stk").addEventListener("click", async () => {
      const stk = $("#bank-stk-val").textContent.trim();
      try {
        await navigator.clipboard.writeText(stk);
        $("#btn-copy-stk").textContent = "Đã copy!";
        setTimeout(() => {
          $("#btn-copy-stk").textContent = "Copy";
        }, 1800);
      } catch {
        // Ignore clipboard errors
      }
    });

    $("#btn-copy-paypal").addEventListener("click", async () => {
      const url = $("#paypal-me-link").dataset.payUrl || $("#paypal-me-link").href;
      try {
        await navigator.clipboard.writeText(url);
        $("#btn-copy-paypal").textContent = "Đã copy!";
        setTimeout(() => {
          $("#btn-copy-paypal").textContent = "Copy link";
        }, 1800);
      } catch {
        // Ignore clipboard errors
      }
    });

    $("#success-downloads").addEventListener("click", (e) => {
      const dlBtn = e.target.closest(".btn-download-lut");
      if (dlBtn) triggerLutDownload(dlBtn.dataset.lutId);
    });

    // Auth & Membership events (Server-only)
    $("#btn-auth").addEventListener("click", openAuthModal);

    $$(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$(".auth-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        const isLogin = tab.dataset.authtab === "login";
        $("#login-form").hidden = !isLogin;
        $("#register-form").hidden = isLogin;
        $("#auth-modal-title").textContent = isLogin ? "Đăng nhập" : "Đăng ký hội viên";
        if (getApiBase()) $("#auth-error").hidden = true;
      });
    });

    $("#register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("#auth-error");
      const apiBase = getApiBase();
      if (!apiBase) {
        errEl.textContent = "Chưa kết nối máy chủ bảo mật (webhookApiBase). Không tạo tài khoản cục bộ trên trình duyệt.";
        errEl.hidden = false;
        return;
      }

      const name = $("#reg-name").value.trim();
      const email = $("#reg-email").value.trim().toLowerCase();
      const password = $("#reg-password").value;

      if (password.length < 6 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
        errEl.textContent = "Mật khẩu phải có tối thiểu 6 ký tự gồm cả chữ và số.";
        errEl.hidden = false;
        return;
      }

      try {
        const res = await fetch(`${apiBase}/api/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          errEl.textContent = data.error || "Đăng ký thất bại.";
          errEl.hidden = false;
          return;
        }
        serverUserCache = data.user;
        setSessionToken(data.token);
        reportRegistration({ name, email, registeredAt: new Date().toISOString() });
        $("#register-form").reset();
        openAuthModal();
      } catch {
        errEl.textContent = "Không kết nối được máy chủ đăng ký.";
        errEl.hidden = false;
      }
    });

    $("#login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("#auth-error");
      const apiBase = getApiBase();
      if (!apiBase) {
        errEl.textContent = "Chưa kết nối máy chủ bảo mật (webhookApiBase).";
        errEl.hidden = false;
        return;
      }

      const email = $("#login-email").value.trim().toLowerCase();
      const password = $("#login-password").value;

      try {
        const res = await fetch(`${apiBase}/api/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          errEl.textContent = data.error || "Email hoặc mật khẩu không đúng.";
          errEl.hidden = false;
          return;
        }
        serverUserCache = data.user;
        setSessionToken(data.token);
        cart = cart.filter((item) => !userOwnsLut(item.id));
        saveCart();
        $("#login-form").reset();
        openAuthModal();
      } catch {
        errEl.textContent = "Không kết nối được máy chủ đăng nhập.";
        errEl.hidden = false;
      }
    });

    $("#btn-logout").addEventListener("click", async () => {
      const apiBase = getApiBase();
      const token = localStorage.getItem(API_TOKEN_KEY);
      if (apiBase && token) {
        try {
          await fetch(`${apiBase}/api/logout`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
          });
        } catch {
          // Ignore network error on logout
        }
      }
      setSessionToken(null);
      closeModal("auth-modal");
    });

    $("#btn-upgrade-vip").addEventListener("click", () => {
      const mCfg = cfg.membership || { vipTitle: "Hội viên VIP (PRO)", vipPriceVnd: 490000 };
      closeModal("auth-modal");
      openCheckout([
        {
          id: "vip-membership",
          title: mCfg.vipTitle || "Hội viên VIP (PRO)",
          price: Number(mCfg.vipPriceVnd || 490000),
        },
      ]);
    });

    $("#member-orders-list").addEventListener("click", (e) => {
      const dlBtn = e.target.closest(".btn-member-dl");
      if (dlBtn) triggerLutDownload(dlBtn.dataset.lutId);
    });

    // Top-up / Quyên góp events
    $("#btn-topup").addEventListener("click", openTopupModal);
    $("#btn-member-topup").addEventListener("click", () => {
      closeModal("auth-modal");
      openTopupModal();
    });

    $$(".topup-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$(".topup-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        const mode = tab.dataset.topuptab;
        if (mode === "history") {
          $("#topup-select-panel").hidden = true;
          $("#topup-pay-panel").hidden = true;
          $("#topup-history-panel").hidden = false;
          renderTopupHistory(getCurrentUser());
        } else {
          topupMethod = mode;
          $("#topup-select-panel").hidden = false;
          $("#topup-pay-panel").hidden = true;
          $("#topup-history-panel").hidden = true;
        }
      });
    });

    $("#topup-modal").addEventListener("change", (e) => {
      if (e.target.name === "topup-pack") {
        const isCustom = e.target.value === "custom";
        const customWrap = $("#topup-custom-wrap");
        if (customWrap) customWrap.hidden = !isCustom;
        if (isCustom && $("#topup-custom-input")) {
          $("#topup-custom-input").focus();
        }
        updateTopupPreview();
      }
    });

    $("#topup-custom-input").addEventListener("input", (e) => {
      const digits = String(e.target.value || "").replace(/\D/g, "");
      e.target.value = digits ? new Intl.NumberFormat("vi-VN").format(Number(digits)) : "";
      updateTopupPreview();
    });

    $$("[data-histfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("[data-histfilter]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        historyFilter = btn.dataset.histfilter || "paid";
        renderTopupHistory(getCurrentUser());
      });
    });

    $("#btn-copy-topup-stk").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("#topup-bank-stk").textContent.trim());
        $("#btn-copy-topup-stk").textContent = "Đã copy!";
        setTimeout(() => {
          $("#btn-copy-topup-stk").textContent = "Copy";
        }, 1800);
      } catch {}
    });

    $("#btn-copy-topup-code").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("#topup-code-val").textContent.trim());
        $("#btn-copy-topup-code").textContent = "Đã copy!";
        setTimeout(() => {
          $("#btn-copy-topup-code").textContent = "Copy";
        }, 1800);
      } catch {}
    });

    $("#btn-topup-execute").addEventListener("click", async () => {
      if (topupInFlight) return;
      const errEl = $("#topup-error");
      if (!$("#topup-agree-terms").checked) {
        errEl.textContent = "Vui lòng đồng ý với Điều khoản & Thỏa thuận.";
        errEl.hidden = false;
        return;
      }
      const info = getSelectedTopupInfo();
      if (info.vnd < 10000 || info.vnd > 50000000) {
        errEl.textContent = "Số tiền quyên góp tối thiểu: 10.000 đ.";
        errEl.hidden = false;
        return;
      }

      const apiBase = getApiBase();
      if (apiBase && !getCurrentUser()) {
        closeModal("topup-modal");
        openAuthModal();
        return;
      }

      errEl.hidden = true;
      topupInFlight = true;
      const execBtn = $("#btn-topup-execute");
      execBtn.disabled = true;

      let code = randomRefCode("QN", 10);
      let totalXu = info.xu + info.bonus;

      try {
        if (apiBase) {
          const token = localStorage.getItem(API_TOKEN_KEY);
          const res = await fetch(`${apiBase}/api/topup-intent`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ vnd: info.vnd }),
          });
          const data = await res.json();
          if (!res.ok || !data.code) {
            errEl.textContent = data.error || "Không thể khởi tạo mã nạp từ máy chủ.";
            errEl.hidden = false;
            return;
          }
          code = data.code;
          totalXu = Number(data.xu || totalXu);
          await syncServerSession();
        }

        const record = { code, vnd: info.vnd, xu: totalXu, method: topupMethod === "paypal" ? "PayPal" : "VietQR" };
        if (topupMethod === "paypal") {
          const rate = (cfg.vietnamBank && cfg.vietnamBank.usdToVndRate) || 25000;
          const usd = (info.vnd / rate).toFixed(2);
          const username = cfg.paypalMeUsername || "QuanNguyen0117";
          window.open(`https://paypal.me/${encodeURIComponent(username)}/${usd}USD`, "_blank", "noopener,noreferrer");
        }
        openTopupQrView(record);
      } catch {
        errEl.textContent = "Lỗi kết nối máy chủ khi tạo mã giao dịch.";
        errEl.hidden = false;
      } finally {
        topupInFlight = false;
        execBtn.disabled = false;
      }
    });

    $("#btn-topup-back").addEventListener("click", () => {
      if (topupPollTimer) {
        clearInterval(topupPollTimer);
        topupPollTimer = null;
      }
      if (topupCountdownTimer) {
        clearInterval(topupCountdownTimer);
        topupCountdownTimer = null;
      }
      $("#topup-pay-panel").hidden = true;
      $("#topup-select-panel").hidden = false;
    });

    $("#topup-history-list").addEventListener("click", async (e) => {
      const reopenBtn = e.target.closest(".btn-reopen-qr");
      if (reopenBtn) {
        openTopupQrView({
          code: reopenBtn.dataset.code,
          vnd: Number(reopenBtn.dataset.vnd || 10000),
          xu: Number(reopenBtn.dataset.xu || 10),
          method: "VietQR",
        });
        return;
      }
      const btn = e.target.closest(".btn-recheck-topup");
      if (!btn) return;
      const code = btn.dataset.code;
      const apiBase = getApiBase();
      const token = localStorage.getItem(API_TOKEN_KEY);
      if (!apiBase || !token || !code) return;
      btn.textContent = "Đang kiểm tra...";
      try {
        const res = await fetch(`${apiBase}/api/check-order?code=${encodeURIComponent(code)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data && data.paid) {
          await syncServerSession();
          const user = getCurrentUser();
          if (user) {
            $("#topup-current-xu").textContent = `${Number(user.xuBalance || 0)} Xu`;
            renderTopupHistory(user);
          }
          launchCelebrationEffect();
        } else {
          btn.textContent = "Chưa nhận được CK";
          setTimeout(() => {
            btn.textContent = "🔄 Kiểm tra lại";
          }, 2200);
        }
      } catch {
        btn.textContent = "Lỗi kết nối";
      }
    });

    // Terms & Agreement Modal events
    const openTerms = () => openModal("terms-modal");
    const btnOpenTerms = $("#btn-open-terms");
    const btnFooterTerms = $("#btn-footer-terms");
    const btnAcceptTerms = $("#btn-accept-terms");
    if (btnOpenTerms) btnOpenTerms.addEventListener("click", openTerms);
    if (btnFooterTerms) btnFooterTerms.addEventListener("click", openTerms);
    if (btnAcceptTerms) {
      btnAcceptTerms.addEventListener("click", () => {
        const agreeBox = $("#topup-agree-terms");
        if (agreeBox) agreeBox.checked = true;
        const errEl = $("#topup-error");
        if (errEl) errEl.hidden = true;
        closeModal("terms-modal");
      });
    }

    $$("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });

    $$(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });
  }

  // Boot
  initProfile();
  renderProducts();
  updateCartCount();
  updateAuthButton();
  syncServerSession();
  bindEvents();
})();
