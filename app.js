(() => {
  const cfg = window.STORE_CONFIG || {};
  const products = window.LUT_PRODUCTS || [];

  const CART_KEY = "lut_store_cart_v1";
  const USERS_KEY = "lut_store_users_v1";
  const SESSION_KEY = "lut_store_session_v1";
  let cart = loadCart();
  let currentFilter = "all";
  let activeCheckoutItems = [];
  let currentOrderCode = "";
  let paypalSdkLoaded = false;
  let bankPollTimer = null;
  let topupPollTimer = null;
  const unlockedLutIds = new Set();

  // DOM helpers
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function formatPrice(amountVnd) {
    if (!amountVnd || amountVnd <= 0) return "FREE";
    return new Intl.NumberFormat("vi-VN").format(Math.round(amountVnd)) + "đ";
  }

  function vndToUsd(amountVnd) {
    const rate = (cfg.vietnamBank && cfg.vietnamBank.usdToVndRate) || 25000;
    return Number((amountVnd / rate).toFixed(2));
  }

  function formatPriceWithUsd(amountVnd) {
    if (!amountVnd || amountVnd <= 0) return "FREE";
    const xu = vndToXu(amountVnd);
    return `${xu} Xu (~$${vndToUsd(amountVnd).toFixed(2)})`;
  }

  function reportRegistration(payload) {
    // 1. Gửi về Netlify Forms (tự động hoạt động khi host trên Netlify)
    try {
      fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ "form-name": "member-registrations", ...payload }).toString(),
      }).catch(() => {});
    } catch {
      // Ignore on local file/static server
    }

    // 2. Gửi về Google Sheets nếu có cấu hình googleSheetWebhookUrl
    const sheetUrl = (cfg.googleSheetWebhookUrl || "").trim();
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

  function randomHex(bytes = 12) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function computeLocalSeal(user) {
    // Integrity check to deter casual DevTools localStorage tampering
    const raw = `${user.email}|${user.tier}|${Number(user.xuBalance || 0)}|${(user.ownedLuts || []).length}|qng_seal_2026`;
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function loadUsers() {
    try {
      const users = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
      let dirty = false;
      const sanitized = users.map((u) => {
        const clean = { ...u };
        if ("password" in clean) {
          delete clean.password;
          dirty = true;
        }
        if (clean.seal && clean.seal !== computeLocalSeal(clean)) {
          clean.tier = "free";
          clean.xuBalance = 0;
          clean.seal = computeLocalSeal(clean);
          dirty = true;
        }
        return clean;
      });
      if (dirty) localStorage.setItem(USERS_KEY, JSON.stringify(sanitized));
      return sanitized;
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    const sealed = users.map((u) => {
      const clean = { ...u };
      delete clean.password;
      clean.seal = computeLocalSeal(clean);
      return clean;
    });
    localStorage.setItem(USERS_KEY, JSON.stringify(sealed));
  }

  function getCurrentUser() {
    const email = localStorage.getItem(SESSION_KEY);
    if (!email) return null;
    return loadUsers().find((u) => u.email.toLowerCase() === email.toLowerCase()) || null;
  }

  function setSession(email) {
    if (email) {
      localStorage.setItem(SESSION_KEY, email);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
    updateAuthButton();
  }

  function updateAuthButton() {
    const user = getCurrentUser();
    const labelEl = $("#auth-btn-label");
    if (!labelEl) return;
    if (!user) {
      labelEl.textContent = "Đăng nhập";
    } else {
      const xu = Number(user.xuBalance || 0);
      const tag = user.tier === "vip" ? "VIP" : `${xu} Xu`;
      labelEl.textContent = `${user.name} · ${tag}`;
    }
  }

  function openAuthModal() {
    const user = getCurrentUser();
    $("#auth-error").hidden = true;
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
      ordersList.innerHTML = `<p class="modal-desc" style="margin:0;">Bạn chưa sở hữu LUT nào. Hãy chọn LUT miễn phí hoặc mua ngay!</p>`;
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

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartCount();
  }

  function updateCartCount() {
    const countEl = $("#cart-count");
    if (countEl) countEl.textContent = String(cart.length);
  }

  function addToCart(productId) {
    const product = products.find((p) => p.id === productId);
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

  // Generate procedural cinematic thumbnail SVG when no custom image is set
  function buildThumbnailSvg(product) {
    const [c1, c2, c3, c4] = product.palette || ["#1b263b", "#415a77", "#e07a5f", "#f2cc8f"];
    const shortLabel = product.title.slice(0, 18);
    return `
      <svg viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="g-${product.id}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c1}" />
            <stop offset="48%" stop-color="${c2}" />
            <stop offset="82%" stop-color="${c3}" />
            <stop offset="100%" stop-color="${c4}" />
          </linearGradient>
        </defs>
        <rect width="300" height="300" fill="url(#g-${product.id})" />
        <circle cx="220" cy="78" r="56" fill="${c4}" opacity="0.35" />
        <path d="M0 215 Q80 175 160 205 T300 190 L300 300 L0 300 Z" fill="${c1}" opacity="0.72" />
        <rect x="16" y="236" width="268" height="44" rx="6" fill="rgba(0,0,0,0.58)" />
        <rect x="26" y="246" width="18" height="24" rx="3" fill="${c1}" stroke="#fff" stroke-width="1"/>
        <rect x="48" y="246" width="18" height="24" rx="3" fill="${c2}" stroke="#fff" stroke-width="1"/>
        <rect x="70" y="246" width="18" height="24" rx="3" fill="${c3}" stroke="#fff" stroke-width="1"/>
        <rect x="92" y="246" width="18" height="24" rx="3" fill="${c4}" stroke="#fff" stroke-width="1"/>
        <text x="122" y="262" fill="#fefefe" font-family="Space Mono, monospace" font-size="11" font-weight="700">${escapeHtml(shortLabel)}</text>
      </svg>
    `;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function initProfile() {
    if (cfg.brandName) $("#brand-name").textContent = cfg.brandName;
    if (cfg.tagline) $("#brand-tagline").textContent = cfg.tagline;
    if (cfg.sectionTitle) $("#store-section-title").textContent = cfg.sectionTitle;

    if (cfg.socials) {
      if (cfg.socials.email) $("#social-email").href = cfg.socials.email;
      if (cfg.socials.tiktok) {
        $("#social-tiktok").href = cfg.socials.tiktok;
        $("#tiktok-card").href = cfg.socials.tiktok;
      }
      if (cfg.socials.instagram) $("#social-instagram").href = cfg.socials.instagram;
      if (cfg.socials.tiktokFollowers) {
        $("#tiktok-followers").textContent = cfg.socials.tiktokFollowers;
      }
    }

    const linksWrap = $("#featured-links");
    if (linksWrap && Array.isArray(cfg.featuredLinks)) {
      linksWrap.innerHTML = cfg.featuredLinks
        .map((link) => {
          const iconSvg =
            link.icon === "bank"
              ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M2 18h20M12 3 2 8h20z"/></svg>`
              : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/></svg>`;
          return `
            <a class="bordered-card link-btn" href="${escapeHtml(link.url)}" target="_blank" rel="noopener">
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
        const thumbHtml = p.image
          ? `<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" loading="lazy" />`
          : buildThumbnailSvg(p);

        const priceBadgeHtml = isFree
          ? "FREE"
          : `${vndToXu(p.price)} Xu<span class="price-usd-sub">~$${vndToUsd(p.price).toFixed(2)}</span>`;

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
                  ${isFree ? "Tải miễn phí" : "Đổi Xu tải về"}
                </button>
                ${
                  isFree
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

  // Modal helpers
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
    if (id === "checkout-modal" && bankPollTimer) {
      clearInterval(bankPollTimer);
      bankPollTimer = null;
    }
    if (id === "topup-modal" && topupPollTimer) {
      clearInterval(topupPollTimer);
      topupPollTimer = null;
    }
  }

  // Cart Modal
  function openCartModal() {
    renderCartList();
    openModal("cart-modal");
  }

  function renderCartList() {
    const listEl = $("#cart-list");
    const totalEl = $("#cart-total");
    const checkoutBtn = $("#btn-cart-checkout");

    if (cart.length === 0) {
      listEl.innerHTML = `<p class="modal-desc" style="margin:0;">Giỏ hàng đang trống. Chọn "Buy now" hoặc "+" để thêm LUT.</p>`;
      totalEl.textContent = "0đ";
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
            <div style="font-size:11px;color:#b8b8b8;">${formatPrice(item.price)}</div>
          </div>
          <button class="checkout-item-remove" data-remove-id="${escapeHtml(item.id)}" type="button">Xóa</button>
        </div>
      `
      )
      .join("");

    const total = cart.reduce((sum, item) => sum + Number(item.price || 0), 0);
    totalEl.textContent = formatPriceWithUsd(total);
  }

  // Checkout Modal
  function openCheckout(items) {
    if (!items || items.length === 0) return;
    activeCheckoutItems = items;
    currentOrderCode = "ORD-" + Math.floor(1000 + Math.random() * 9000);

    $("#checkout-form-view").hidden = false;
    $("#checkout-success-view").hidden = true;
    $("#checkout-error").hidden = true;

    const user = getCurrentUser();
    if (user && !$("#customer-email").value.trim()) {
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
      $$(".pay-tab").forEach((t) => t.classList.toggle("active", t.dataset.paytab === "wallet-xu"));
      $("#tab-wallet-xu").hidden = false;
      $("#tab-paypal-sdk").hidden = true;
      $("#tab-paypal-qr").hidden = true;
      setupXuWallet(total);
      setupPayPalCheckout(total);
      setupPayPalQr(total);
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
    const demoBox = $("#paypal-demo-box");
    const clientId = (cfg.paypalClientId || "").trim();
    const totalUsd = vndToUsd(totalVnd);

    $("#demo-amount").textContent = `${vndToXu(totalVnd)} Xu (~$${totalUsd.toFixed(2)})`;
    container.innerHTML = "";

    if (!clientId || clientId === "YOUR_PAYPAL_CLIENT_ID") {
      demoBox.hidden = false;
      return;
    }

    demoBox.hidden = true;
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
              completeOrder(details.id || currentOrderCode, "PayPal Checkout");
            });
          },
          onError: () => {
            const errEl = $("#checkout-error");
            errEl.textContent = "Không thể khởi tạo thanh toán PayPal. Hãy kiểm tra Client ID hoặc dùng Mã QR PayPal.";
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
    script.onerror = () => {
      demoBox.hidden = false;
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

    // Load real scannable QR image onto canvas when online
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

  function setupBankTransfer(totalVnd) {
    const bank = cfg.vietnamBank || {
      bankId: "VCB",
      bankName: "Vietcombank",
      accountNumber: "9379003810",
      accountName: "NGUYEN VAN HOANG QUAN",
      usdToVndRate: 25000,
    };
    const vndAmount = Math.round(totalVnd);
    const vndFormatted = formatPrice(vndAmount);

    $("#bank-name-val").textContent = bank.bankName || bank.bankId;
    $("#bank-stk-val").textContent = bank.accountNumber;
    $("#bank-owner-val").textContent = bank.accountName;
    $("#bank-vnd-val").textContent = vndFormatted;
    $("#bank-memo-val").textContent = currentOrderCode;

    const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(
      bank.bankId
    )}-${encodeURIComponent(bank.accountNumber)}-compact2.png?amount=${vndAmount}&addInfo=${encodeURIComponent(
      currentOrderCode
    )}&accountName=${encodeURIComponent(bank.accountName)}`;

    const imgEl = $("#vietqr-img");
    imgEl.src = qrUrl;
    imgEl.onerror = () => {
      imgEl.alt = `${bank.bankId} - ${bank.accountNumber} - ${vndFormatted}`;
    };

    // Tự động kiểm tra thanh toán nếu đã cấu hình webhookApiBase (SePay + Cloudflare Worker)
    if (bankPollTimer) {
      clearInterval(bankPollTimer);
      bankPollTimer = null;
    }
    const apiBase = (bank.webhookApiBase || "").trim().replace(/\/+$/, "");
    if (apiBase) {
      const orderCode = currentOrderCode;
      bankPollTimer = setInterval(async () => {
        if ($("#checkout-modal").hidden || currentOrderCode !== orderCode) {
          clearInterval(bankPollTimer);
          bankPollTimer = null;
          return;
        }
        try {
          const res = await fetch(`${apiBase}/api/check-order?code=${encodeURIComponent(orderCode)}`);
          const data = await res.json();
          if (data && data.paid) {
            clearInterval(bankPollTimer);
            bankPollTimer = null;
            completeOrder(orderCode, "VietQR Tự động (SePay)", false);
          }
        } catch {
          // Ignore transient network errors while polling
        }
      }, 3000);
    }
  }

  function vndToXu(totalVnd) {
    const vndPerXu = cfg.vndPerXu || 1000;
    return Math.max(1, Math.round(totalVnd / vndPerXu));
  }

  function setupXuWallet(totalVnd) {
    const user = getCurrentUser();
    const balance = user ? Number(user.xuBalance || 0) : 0;
    const costXu = vndToXu(totalVnd);
    $("#checkout-xu-balance").textContent = `${balance} Xu`;
    $("#checkout-xu-cost").textContent = `${costXu} Xu`;

    const payBtn = $("#btn-pay-xu");
    payBtn.dataset.costXu = String(costXu);
    if (!user) {
      payBtn.textContent = "Đăng nhập để đổi Xu";
    } else if (balance < costXu) {
      payBtn.textContent = `Thiếu ${costXu - balance} Xu`;
    } else {
      payBtn.textContent = `Đổi ${costXu} Xu tải về`;
    }
  }

  // Top-up Xu Modal logic
  let topupMethod = "qr";
  let pendingTopup = null;

  function openTopupModal() {
    const user = getCurrentUser();
    if (!user) {
      openAuthModal();
      const errEl = $("#auth-error");
      errEl.textContent = "Vui lòng đăng nhập hoặc đăng ký tài khoản trước khi quyên góp.";
      errEl.hidden = false;
      return;
    }

    $("#topup-current-xu").textContent = `${Number(user.xuBalance || 0)} Xu`;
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
    $("#topup-custom-input").hidden = true;
    updateTopupPreview();
  }

  function getSelectedTopupInfo() {
    const selected = document.querySelector('input[name="topup-pack"]:checked');
    const vndPerXu = cfg.vndPerXu || 1000;
    if (!selected) return { vnd: 10000, xu: 10, bonus: 0 };

    if (selected.value === "custom") {
      const vnd = Math.max(0, Number($("#topup-custom-input").value || 0));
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
  }

  function renderTopupHistory(user) {
    const list = $("#topup-history-list");
    const history = user.topupHistory || [];
    if (history.length === 0) {
      list.innerHTML = `<p class="modal-desc" style="margin:0;">Chưa có giao dịch quyên góp nào.</p>`;
      return;
    }
    const igUrl = (cfg.socials && cfg.socials.instagram) || "https://instagram.com/quan.psd";
    const apiBase = ((cfg.vietnamBank && cfg.vietnamBank.webhookApiBase) || "").trim().replace(/\/+$/, "");

    list.innerHTML = history
      .slice()
      .reverse()
      .map((h) => {
        const status = h.status || "Đã duyệt";
        const isPending = status.toLowerCase().includes("chờ");
        const pendingActions = isPending
          ? `<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">
              <a class="mini-copy-btn" style="text-decoration:none;" href="${escapeHtml(igUrl)}" target="_blank" rel="noopener">Gửi bill IG</a>
              ${
                apiBase
                  ? `<button class="mini-copy-btn btn-recheck-topup" data-code="${escapeHtml(h.code)}" type="button">Kiểm tra tự động</button>`
                  : ""
              }
            </div>`
          : "";

        return `
        <div class="checkout-item">
          <div>
            <strong>${escapeHtml(h.code)} · +${h.xu} Xu</strong>
            <div style="font-size:11px;color:#b8b8b8;">${escapeHtml(h.date)} · ${escapeHtml(h.method)} · ${escapeHtml(status)}</div>
            ${pendingActions}
          </div>
          <strong>${new Intl.NumberFormat("vi-VN").format(h.vnd)}đ</strong>
        </div>
      `;
      })
      .join("");
  }

  function approveTopupForCurrentUser(topupRecord, methodLabel) {
    const user = getCurrentUser();
    if (!user || !topupRecord) return false;
    const users = loadUsers();
    const idx = users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
    if (idx === -1) return false;

    users[idx].topupHistory = users[idx].topupHistory || [];
    const existingIdx = users[idx].topupHistory.findIndex((h) => h.code === topupRecord.code);
    if (existingIdx !== -1 && users[idx].topupHistory[existingIdx].status === "Đã duyệt (Tự động)") {
      return false;
    }

    users[idx].xuBalance = Number(users[idx].xuBalance || 0) + Number(topupRecord.xu || 0);
    if (existingIdx !== -1) {
      users[idx].topupHistory[existingIdx].status = "Đã duyệt (Tự động)";
    } else {
      users[idx].topupHistory.push({
        ...topupRecord,
        method: methodLabel || topupRecord.method,
        status: "Đã duyệt (Tự động)",
        date: new Date().toLocaleString("vi-VN"),
      });
    }

    saveUsers(users);
    updateAuthButton();
    $("#topup-current-xu").textContent = `${users[idx].xuBalance} Xu`;
    renderTopupHistory(users[idx]);
    launchCelebrationEffect();
    return true;
  }

  function startTopupAutoPolling(topupRecord) {
    if (topupPollTimer) {
      clearInterval(topupPollTimer);
      topupPollTimer = null;
    }
    const apiBase = ((cfg.vietnamBank && cfg.vietnamBank.webhookApiBase) || "").trim().replace(/\/+$/, "");
    if (!apiBase || !topupRecord) return;

    topupPollTimer = setInterval(async () => {
      if ($("#topup-modal").hidden || !pendingTopup || pendingTopup.code !== topupRecord.code) {
        clearInterval(topupPollTimer);
        topupPollTimer = null;
        return;
      }
      try {
        const res = await fetch(`${apiBase}/api/check-order?code=${encodeURIComponent(topupRecord.code)}`);
        const data = await res.json();
        if (data && data.paid) {
          clearInterval(topupPollTimer);
          topupPollTimer = null;
          approveTopupForCurrentUser(topupRecord, "VietQR Tự động (SePay)");
          pendingTopup = null;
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
      const angle = (Math.random() * Math.PI) + Math.PI; // upward fan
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
        p.vy += 0.26; // gravity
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

    if (isPendingApproval) {
      if (badgeEl) {
        badgeEl.textContent = "⏳ ĐANG CHỜ XÁC NHẬN THANH TOÁN";
        badgeEl.style.background = "#f59e0b";
      }
      if (headingEl) headingEl.textContent = "Đã ghi nhận đơn hàng!";

      $("#success-summary").innerHTML = `
        Mã đơn hàng: <strong>${escapeHtml(orderId)}</strong><br/>
        Phương thức: <strong>${escapeHtml(methodLabel)}</strong><br/>
        Email nhận LUT: <strong>${escapeHtml(email)}</strong><br/><br/>
        Vui lòng gửi ảnh chụp biên lai chuyển khoản kèm mã <strong>${escapeHtml(orderId)}</strong> qua Instagram để shop kiểm tra và mở link tải cho bạn nhé!
      `;

      const igUrl = (cfg.socials && cfg.socials.instagram) || "https://instagram.com/quan.psd";
      $("#success-downloads").innerHTML = `
        <a class="cta-btn cta-primary" href="${escapeHtml(igUrl)}" target="_blank" rel="noopener">
          Gửi ảnh bill qua Instagram (@quan.psd)
        </a>
      `;
      return;
    }

    if (badgeEl) {
      badgeEl.textContent = "✓ THANH TOÁN THÀNH CÔNG";
      badgeEl.style.background = "#10b981";
    }
    if (headingEl) headingEl.textContent = "Cảm ơn bạn đã đặt hàng!";

    $("#success-summary").innerHTML = `
      Mã đơn hàng: <strong>${escapeHtml(orderId)}</strong><br/>
      Phương thức: <strong>${escapeHtml(methodLabel)}</strong><br/>
      Link tải đã được chuẩn bị cho email: <strong>${escapeHtml(email)}</strong>
    `;

    const hasVipUpgrade = activeCheckoutItems.some((i) => i.id === "vip-membership");
    const lutItems = activeCheckoutItems.filter((i) => i.id !== "vip-membership");

    // Persist VIP upgrade & owned LUTs for logged-in user
    const user = getCurrentUser();
    if (user) {
      const users = loadUsers();
      const idx = users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
      if (idx !== -1) {
        if (hasVipUpgrade) users[idx].tier = "vip";
        const existing = users[idx].ownedLuts || [];
        lutItems.forEach((lut) => {
          if (!existing.some((e) => e.id === lut.id)) {
            existing.push({ id: lut.id, title: lut.title });
          }
        });
        users[idx].ownedLuts = existing;
        saveUsers(users);
        updateAuthButton();
      }
    }

    lutItems.forEach((lut) => {
      unlockedLutIds.add(lut.id);
    });

    $("#success-downloads").innerHTML = hasVipUpgrade && lutItems.length === 0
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

    // Clear purchased items from cart
    const purchasedIds = new Set(activeCheckoutItems.map((i) => i.id));
    cart = cart.filter((item) => !purchasedIds.has(item.id));
    saveCart();
    launchCelebrationEffect();
  }

  function triggerLutDownload(lutId) {
    const item = products.find((p) => p.id === lutId);
    if (!item) return;

    if (Number(item.price || 0) > 0) {
      const user = getCurrentUser();
      const ownsInAccount = user && (user.ownedLuts || []).some((o) => o.id === lutId);
      if (!unlockedLutIds.has(lutId) && !ownsInAccount) {
        alert("Vui lòng hoàn tất đổi Xu hoặc xác nhận thanh toán trước khi tải file này.");
        return;
      }
    }

    if (item.downloadUrl) {
      const a = document.createElement("a");
      a.href = encodeURI(item.downloadUrl);
      a.download = item.downloadUrl.split("/").pop() || `${item.id}.cube`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    // Generate a valid sample 3D .cube LUT file for instant testing
    const cubeContent = [
      `TITLE "${item.title}"`,
      `# Generated by LUT Store`,
      `LUT_3D_SIZE 2`,
      `0.000000 0.000000 0.000000`,
      `1.000000 0.020000 0.000000`,
      `0.000000 1.000000 0.020000`,
      `1.000000 1.000000 0.040000`,
      `0.020000 0.000000 1.000000`,
      `1.000000 0.040000 1.000000`,
      `0.020000 1.000000 1.000000`,
      `1.000000 1.000000 1.000000`,
    ].join("\n");

    const blob = new Blob([cubeContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.id}.cube`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Event Listeners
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
        openCartModal();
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
      $("#subscribe-msg").textContent = `Đã đăng ký thành công cho ${email}!`;
      $("#subscribe-msg").hidden = false;
      $("#subscribe-email").value = "";
    });

    $$(".pay-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$(".pay-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        const target = tab.dataset.paytab;
        $("#tab-paypal-sdk").hidden = target !== "paypal-sdk";
        $("#tab-paypal-qr").hidden = target !== "paypal-qr";
        $("#tab-wallet-xu").hidden = target !== "wallet-xu";
      });
    });

    $("#btn-pay-xu").addEventListener("click", () => {
      const user = getCurrentUser();
      if (!user) {
        closeModal("checkout-modal");
        openAuthModal();
        return;
      }
      const costXu = Number($("#btn-pay-xu").dataset.costXu || 0);
      const balance = Number(user.xuBalance || 0);
      if (balance < costXu) {
        const errEl = $("#checkout-error");
        errEl.textContent = `Số dư Xu không đủ (${balance}/${costXu} Xu). Hãy bấm "Quyên góp thêm Xu".`;
        errEl.hidden = false;
        return;
      }
      const users = loadUsers();
      const idx = users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
      if (idx !== -1) {
        users[idx].xuBalance = balance - costXu;
        saveUsers(users);
        updateAuthButton();
      }
      completeOrder(currentOrderCode, `Đổi Xu (-${costXu} Xu)`);
    });

    $("#btn-goto-topup").addEventListener("click", () => {
      closeModal("checkout-modal");
      openTopupModal();
    });

    $("#btn-free-download").addEventListener("click", () => {
      if (!activeCheckoutItems.every((i) => Number(i.price || 0) <= 0)) return;
      completeOrder(currentOrderCode, "Miễn phí (Free)");
    });

    $("#btn-demo-paypal").addEventListener("click", () => {
      $$(".pay-tab").forEach((t) => t.classList.toggle("active", t.dataset.paytab === "paypal-qr"));
      $("#tab-wallet-xu").hidden = true;
      $("#tab-paypal-sdk").hidden = true;
      $("#tab-paypal-qr").hidden = false;
    });

    $("#btn-confirm-qr").addEventListener("click", () => {
      completeOrder(currentOrderCode, "Mã QR PayPal / PayPal.me", true);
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

    // Auth & Membership events
    $("#btn-auth").addEventListener("click", openAuthModal);

    $$(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$(".auth-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        const isLogin = tab.dataset.authtab === "login";
        $("#login-form").hidden = !isLogin;
        $("#register-form").hidden = isLogin;
        $("#auth-modal-title").textContent = isLogin ? "Đăng nhập" : "Đăng ký hội viên";
        $("#auth-error").hidden = true;
      });
    });

    $("#register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = $("#reg-name").value.trim();
      const email = $("#reg-email").value.trim().toLowerCase();
      const password = $("#reg-password").value;
      const errEl = $("#auth-error");

      const users = loadUsers();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        errEl.textContent = "Email này đã được đăng ký. Vui lòng đăng nhập.";
        errEl.hidden = false;
        return;
      }

      if (password.length < 6 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
        errEl.textContent = "Mật khẩu phải có tối thiểu 6 ký tự gồm cả chữ và số.";
        errEl.hidden = false;
        return;
      }

      const salt = randomHex(16);
      const passwordHash = await sha256Hex(`${salt}:${password}`);
      users.push({ name, email, salt, passwordHash, tier: "free", xuBalance: 0, ownedLuts: [], topupHistory: [] });
      saveUsers(users);
      setSession(email);
      reportRegistration({ name, email, registeredAt: new Date().toISOString() });
      $("#register-form").reset();
      openAuthModal();
    });

    $("#login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("#login-email").value.trim().toLowerCase();
      const password = $("#login-password").value;
      const errEl = $("#auth-error");

      const user = loadUsers().find((u) => u.email.toLowerCase() === email);
      let valid = false;
      if (user && user.passwordHash && user.salt) {
        const candidateHash = await sha256Hex(`${user.salt}:${password}`);
        valid = candidateHash === user.passwordHash;
      }

      if (!valid) {
        errEl.textContent = "Email hoặc mật khẩu không đúng.";
        errEl.hidden = false;
        return;
      }

      setSession(user.email);
      $("#login-form").reset();
      openAuthModal();
    });

    $("#btn-logout").addEventListener("click", () => {
      setSession(null);
      openAuthModal();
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

    // Top-up Xu modal events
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
          const user = getCurrentUser();
          if (user) renderTopupHistory(user);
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
        $("#topup-custom-input").hidden = e.target.value !== "custom";
        updateTopupPreview();
      }
    });

    $("#topup-custom-input").addEventListener("input", updateTopupPreview);

    $("#btn-topup-execute").addEventListener("click", () => {
      const errEl = $("#topup-error");
      if (!$("#topup-agree-terms").checked) {
        errEl.textContent = "Vui lòng đồng ý với Điều khoản & Thỏa thuận.";
        errEl.hidden = false;
        return;
      }
      const info = getSelectedTopupInfo();
      if (info.vnd < 10000) {
        errEl.textContent = "Số tiền quyên góp tối thiểu là 10,000 VND.";
        errEl.hidden = false;
        return;
      }
      errEl.hidden = true;
      const code = "NAP-" + Math.floor(1000 + Math.random() * 9000);
      const totalXu = info.xu + info.bonus;
      pendingTopup = { code, vnd: info.vnd, xu: totalXu, method: topupMethod === "paypal" ? "PayPal" : "VietQR" };

      $("#topup-code-val").textContent = code;
      $("#topup-pay-amount").textContent = `${new Intl.NumberFormat("vi-VN").format(info.vnd)} VND (~$${vndToUsd(
        info.vnd
      ).toFixed(2)})`;
      $("#topup-pay-xu").textContent = `${totalXu} Xu`;

      if (topupMethod === "paypal") {
        const rate = (cfg.vietnamBank && cfg.vietnamBank.usdToVndRate) || 25000;
        const usd = (info.vnd / rate).toFixed(2);
        const username = cfg.paypalMeUsername || "QuanNguyen0117";
        const paypalUrl = `https://paypal.me/${encodeURIComponent(username)}/${usd}USD`;
        $("#topup-vietqr-img").hidden = true;
        $("#topup-paypal-info").hidden = false;
        $("#topup-paypal-link").href = paypalUrl;
        window.open(paypalUrl, "_blank", "noopener");
      } else {
        const bank = cfg.vietnamBank || { bankId: "VCB", accountNumber: "9379003810", accountName: "NGUYEN VAN HOANG QUAN" };
        $("#topup-paypal-info").hidden = true;
        $("#topup-vietqr-img").hidden = false;
        $("#topup-vietqr-img").src = `https://img.vietqr.io/image/${encodeURIComponent(bank.bankId)}-${encodeURIComponent(
          bank.accountNumber
        )}-compact2.png?amount=${info.vnd}&addInfo=${encodeURIComponent(code)}&accountName=${encodeURIComponent(
          bank.accountName
        )}`;
      }

      $("#topup-select-panel").hidden = true;
      $("#topup-pay-panel").hidden = false;
      if (topupMethod !== "paypal") {
        startTopupAutoPolling(pendingTopup);
      }
    });

    $("#btn-topup-back").addEventListener("click", () => {
      if (topupPollTimer) {
        clearInterval(topupPollTimer);
        topupPollTimer = null;
      }
      $("#topup-pay-panel").hidden = true;
      $("#topup-select-panel").hidden = false;
    });

    $("#topup-history-list").addEventListener("click", async (e) => {
      const btn = e.target.closest(".btn-recheck-topup");
      if (!btn) return;
      const code = btn.dataset.code;
      const apiBase = ((cfg.vietnamBank && cfg.vietnamBank.webhookApiBase) || "").trim().replace(/\/+$/, "");
      if (!apiBase || !code) return;
      btn.textContent = "Đang kiểm tra...";
      try {
        const res = await fetch(`${apiBase}/api/check-order?code=${encodeURIComponent(code)}`);
        const data = await res.json();
        const user = getCurrentUser();
        const rec = user && (user.topupHistory || []).find((h) => h.code === code);
        if (data && data.paid && rec) {
          approveTopupForCurrentUser(rec, "VietQR Tự động (SePay)");
        } else {
          btn.textContent = "Chưa thấy tiền";
          setTimeout(() => {
            btn.textContent = "Kiểm tra tự động";
          }, 2000);
        }
      } catch {
        btn.textContent = "Lỗi kết nối";
      }
    });

    $("#btn-topup-confirm-done").addEventListener("click", () => {
      const user = getCurrentUser();
      if (!user || !pendingTopup) return;
      const users = loadUsers();
      const idx = users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
      if (idx !== -1) {
        users[idx].topupHistory = users[idx].topupHistory || [];
        users[idx].topupHistory.push({
          ...pendingTopup,
          status: "Chờ shop duyệt",
          date: new Date().toLocaleString("vi-VN"),
        });
        saveUsers(users);
        renderTopupHistory(users[idx]);
      }
      pendingTopup = null;
      $("#topup-pay-panel").hidden = true;
      $("#topup-history-panel").hidden = false;
      $$(".topup-tab").forEach((t) => t.classList.toggle("active", t.dataset.topuptab === "history"));
    });

    // Close modals
    $$("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });

    $$(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });
  }

  // Boot
  initProfile();
  renderProducts();
  updateCartCount();
  updateAuthButton();
  bindEvents();
})();
