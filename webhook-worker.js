/**
 * Cloudflare Worker Backend bảo mật chuẩn (Fail-Closed, PBKDF2 + HMAC-SHA256)
 * cho Quan.NG LUT Store:
 * - Không lưu bất kỳ mật khẩu, số dư Xu hay gói VIP nào ở phía trình duyệt.
 * - Mật khẩu băm bằng PBKDF2-SHA256 (100,000 vòng) + salt ngẫu nhiên.
 * - Token phiên & token tải file ký bằng HMAC-SHA256 với AUTH_SECRET bắt buộc.
 * - Webhook SePay bắt buộc xác thực SEPAY_API_KEY (fail-closed).
 * - 14 file .cube trả phí lưu kín trong Cloudflare R2 (LUTS_R2), không public trên GitHub.
 *
 * Biến bắt buộc trong Cloudflare Worker Settings:
 * - ORDERS_KV (KV Namespace Binding)
 * - LUTS_R2 (R2 Bucket Binding - upload 14 file trong _private_paid_luts/ lên đây)
 * - AUTH_SECRET (Secret ngẫu nhiên >= 32 ký tự)
 * - SEPAY_API_KEY (Secret khớp với cấu hình Webhook trên SePay.vn)
 * - ALLOWED_ORIGIN (Tuỳ chọn, mặc định: "https://quanpinkhouse-bit.github.io")
 */

const LUT_CATALOG = {
  "lut-01-apple-cine": { xu: 0, file: "1.QUAN - APLE CINE LUT.cube" },
  "lut-02-cinematic-film": { xu: 149, file: "2.QNG_CINEMATIC FLIM .cube" },
  "lut-03-delog-3": { xu: 99, file: "3.QNG_DELOG 3.cube" },
  "lut-04-filmlook-2": { xu: 119, file: "4.QUAN.NG FLIMLOOK 2.cube" },
  "lut-05-sunset": { xu: 99, file: "5.QNG_SUNSET.cube" },
  "lut-06-sunset-update": { xu: 199, file: "6.QUAN.NG SUNSET UPDATE.cube" },
  "lut-07-sunset-2": { xu: 99, file: "7.QUAN.NG SUNSET 2.cube" },
  "lut-08-dalat-1": { xu: 79, file: "8.QNG_DALAT 1.cube" },
  "lut-09-dalat-2": { xu: 79, file: "9.QNG_DALAT 2.cube" },
  "lut-10-dalat-3-6": { xu: 99, file: "10.QNG_DALAT 3_6.cube" },
  "lut-11-dalat-night-8": { xu: 119, file: "11.QNG_DALAT_NIGHT_8.cube" },
  "lut-12-nature-18": { xu: 99, file: "12.QNG_nature_18.IMG_0167.cube" },
  "lut-13-film-1": { xu: 139, file: "13.QNG_FILM_1.IMG_0131.cube" },
  "lut-14-thailand-10": { xu: 179, file: "14.QNG_THAILAND_10.IMG_0841.cube" },
  "lut-15-cityview": { xu: 119, file: "15. QNG_CITYVIEW.cube" },
};

const VIP_PRICE_XU = 490;

function corsHeaders(request, env) {
  const allowed = env.ALLOWED_ORIGIN || "https://quanpinkhouse-bit.github.io";
  const reqOrigin = request.headers.get("Origin") || "";
  const origin = reqOrigin === allowed || reqOrigin.startsWith("http://localhost:") ? reqOrigin : allowed;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
}

function toBase64Url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pbkdf2Hash(password, saltHex) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(saltHex), iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return toBase64Url(new Uint8Array(bits));
}

async function getHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signToken(payloadObj, secret) {
  const data = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
  const key = await getHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyToken(token, secret) {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  try {
    const key = await getHmacKey(secret);
    const valid = await crypto.subtle.verify("HMAC", key, fromBase64Url(sig), new TextEncoder().encode(data));
    if (!valid) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(data)));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function publicUserView(user) {
  return {
    name: user.name,
    email: user.email,
    tier: user.tier,
    xuBalance: Number(user.xuBalance || 0),
    ownedLuts: user.ownedLuts || [],
    topupHistory: user.topupHistory || [],
  };
}

async function getAuthUser(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const payload = await verifyToken(token, env.AUTH_SECRET);
  if (!payload || !payload.email) return null;
  return await env.ORDERS_KV.get(`user:${payload.email}`, "json");
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { headers });

    if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 16 || !env.ORDERS_KV) {
      return Response.json({ error: "Server misconfigured (missing AUTH_SECRET or ORDERS_KV)." }, { status: 500, headers });
    }

    const url = new URL(request.url);

    // 1. Đăng ký tài khoản (PBKDF2-SHA256)
    if (url.pathname === "/api/register" && request.method === "POST") {
      const { name, email, password } = await request.json();
      const cleanName = String(name || "").trim().slice(0, 60);
      const cleanEmail = String(email || "").trim().toLowerCase();
      const pwd = String(password || "");

      if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return Response.json({ error: "Tên hoặc email không hợp lệ." }, { status: 400, headers });
      }
      if (pwd.length < 6 || !/[a-zA-Z]/.test(pwd) || !/[0-9]/.test(pwd)) {
        return Response.json({ error: "Mật khẩu tối thiểu 6 ký tự gồm chữ và số." }, { status: 400, headers });
      }

      const existing = await env.ORDERS_KV.get(`user:${cleanEmail}`, "json");
      if (existing) {
        return Response.json({ error: "Email này đã được đăng ký." }, { status: 409, headers });
      }

      const salt = crypto.randomUUID();
      const passwordHash = await pbkdf2Hash(pwd, salt);
      const user = {
        name: cleanName,
        email: cleanEmail,
        salt,
        passwordHash,
        tier: "free",
        xuBalance: 0,
        ownedLuts: [],
        topupHistory: [],
      };
      await env.ORDERS_KV.put(`user:${cleanEmail}`, JSON.stringify(user));

      const token = await signToken({ email: cleanEmail, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 }, env.AUTH_SECRET);
      return Response.json({ token, user: publicUserView(user) }, { headers });
    }

    // 2. Đăng nhập
    if (url.pathname === "/api/login" && request.method === "POST") {
      const { email, password } = await request.json();
      const cleanEmail = String(email || "").trim().toLowerCase();
      const user = await env.ORDERS_KV.get(`user:${cleanEmail}`, "json");
      if (!user) {
        return Response.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401, headers });
      }
      const candidateHash = await pbkdf2Hash(String(password || ""), user.salt);
      if (!timingSafeEqualStr(candidateHash, user.passwordHash)) {
        return Response.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401, headers });
      }
      const token = await signToken({ email: cleanEmail, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 }, env.AUTH_SECRET);
      return Response.json({ token, user: publicUserView(user) }, { headers });
    }

    // 3. Thông tin tài khoản hiện tại
    if (url.pathname === "/api/me" && request.method === "GET") {
      const user = await getAuthUser(request, env);
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401, headers });
      return Response.json(publicUserView(user), { headers });
    }

    // 4. Tạo ý định nạp Xu gắn với tài khoản
    if (url.pathname === "/api/topup-intent" && request.method === "POST") {
      const user = await getAuthUser(request, env);
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401, headers });
      const { code, vnd } = await request.json();
      const cleanCode = String(code || "").toUpperCase();
      const cleanVnd = Math.floor(Number(vnd || 0));
      if (!/^NAP-\d{4}$/.test(cleanCode) || cleanVnd < 10000) {
        return Response.json({ error: "Invalid topup intent" }, { status: 400, headers });
      }
      // Tính Xu chuẩn trên Server (không tin tham số xu từ trình duyệt)
      const baseXu = Math.floor(cleanVnd / 1000);
      const bonusXu = cleanVnd >= 50000 ? Math.floor(baseXu * 0.1) : 0;
      const totalXu = baseXu + bonusXu;

      await env.ORDERS_KV.put(
        `intent:${cleanCode}`,
        JSON.stringify({ email: user.email, vnd: cleanVnd, xu: totalXu, paid: false }),
        { expirationTtl: 86400 }
      );
      return Response.json({ ok: true, xu: totalXu }, { headers });
    }

    // 5. Đổi Xu lấy LUT hoặc nâng cấp VIP trên Server
    if (url.pathname === "/api/redeem-xu" && request.method === "POST") {
      const user = await getAuthUser(request, env);
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401, headers });
      const { lutIds } = await request.json();
      if (!Array.isArray(lutIds) || lutIds.length === 0) {
        return Response.json({ error: "Danh sách trống." }, { status: 400, headers });
      }

      let totalCost = 0;
      const discount = user.tier === "vip" ? 0.8 : 1;
      for (const id of lutIds) {
        if (id === "vip-membership") {
          totalCost += VIP_PRICE_XU;
          continue;
        }
        const item = LUT_CATALOG[id];
        if (!item) return Response.json({ error: "Sản phẩm không tồn tại." }, { status: 400, headers });
        totalCost += Math.round(item.xu * discount);
      }

      if (Number(user.xuBalance || 0) < totalCost) {
        return Response.json({ error: `Số dư Xu không đủ (${user.xuBalance}/${totalCost} Xu).` }, { status: 402, headers });
      }

      user.xuBalance = Number(user.xuBalance || 0) - totalCost;
      if (lutIds.includes("vip-membership")) {
        user.tier = "vip";
      }

      const dlTokens = {};
      for (const id of lutIds) {
        if (id === "vip-membership") continue;
        if (!user.ownedLuts.some((o) => o.id === id)) {
          user.ownedLuts.push({ id, title: LUT_CATALOG[id].file.replace(/\.cube$/i, "") });
        }
        dlTokens[id] = await signToken({ email: user.email, lutId: id, exp: Date.now() + 1000 * 60 * 15 }, env.AUTH_SECRET);
      }

      await env.ORDERS_KV.put(`user:${user.email}`, JSON.stringify(user));
      return Response.json(
        { ok: true, xuBalance: user.xuBalance, tier: user.tier, ownedLuts: user.ownedLuts, dlTokens },
        { headers }
      );
    }

    // 6. Cấp lại token tải file 15 phút cho LUT đã sở hữu
    if (url.pathname === "/api/download-token" && request.method === "POST") {
      const user = await getAuthUser(request, env);
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401, headers });
      const { lutId } = await request.json();
      const owns = (user.ownedLuts || []).some((o) => o.id === lutId);
      if (!owns || !LUT_CATALOG[lutId]) {
        return Response.json({ error: "Bạn chưa sở hữu LUT này." }, { status: 403, headers });
      }
      const token = await signToken({ email: user.email, lutId, exp: Date.now() + 1000 * 60 * 15 }, env.AUTH_SECRET);
      return Response.json({ token }, { headers });
    }

    // 7. Tải file .cube từ R2 riêng tư
    if (url.pathname === "/api/download" && request.method === "GET") {
      const lutId = url.searchParams.get("id") || "";
      const token = url.searchParams.get("token") || "";
      const item = LUT_CATALOG[lutId];
      if (!item) return new Response("Not found", { status: 404 });

      if (item.xu > 0) {
        const payload = await verifyToken(token, env.AUTH_SECRET);
        if (!payload || payload.lutId !== lutId) {
          return new Response("Forbidden", { status: 403 });
        }
      }

      if (!env.LUTS_R2) return new Response("R2 bucket not configured", { status: 500 });
      const obj = await env.LUTS_R2.get(item.file);
      if (!obj) return new Response("File missing in R2", { status: 404 });

      return new Response(obj.body, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${item.file}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    // 8. SePay Webhook (BẮT BUỘC xác thực SEPAY_API_KEY - fail-closed)
    if (url.pathname === "/webhook/sepay" && request.method === "POST") {
      if (!env.SEPAY_API_KEY) {
        return new Response("SEPAY_API_KEY not configured", { status: 500 });
      }
      const auth = request.headers.get("Authorization") || "";
      if (!timingSafeEqualStr(auth, `Apikey ${env.SEPAY_API_KEY}`)) {
        return new Response("Unauthorized", { status: 401 });
      }

      const payload = await request.json();
      const content = String(payload.content || payload.description || "").toUpperCase();
      const amount = Math.floor(Number(payload.transferAmount || payload.amount || 0));
      const match = content.match(/(ORD|NAP)-\d{4}/);

      if (match && amount > 0) {
        const orderCode = match[0];
        await env.ORDERS_KV.put(orderCode, JSON.stringify({ paid: true, paidAt: Date.now() }), { expirationTtl: 604800 });

        const intent = await env.ORDERS_KV.get(`intent:${orderCode}`, "json");
        if (intent && !intent.paid && amount >= intent.vnd) {
          intent.paid = true;
          await env.ORDERS_KV.put(`intent:${orderCode}`, JSON.stringify(intent), { expirationTtl: 604800 });
          const user = await env.ORDERS_KV.get(`user:${intent.email}`, "json");
          if (user) {
            user.xuBalance = Number(user.xuBalance || 0) + Number(intent.xu || 0);
            user.topupHistory = user.topupHistory || [];
            user.topupHistory.push({
              code: orderCode,
              vnd: amount,
              xu: intent.xu,
              method: "VietQR Tự động (SePay)",
              status: "Đã duyệt (Tự động)",
              date: new Date().toLocaleString("vi-VN"),
            });
            await env.ORDERS_KV.put(`user:${intent.email}`, JSON.stringify(user));
          }
        }
      }
      return Response.json({ success: true }, { headers });
    }

    // 9. Kiểm tra trạng thái mã giao dịch (không lộ thông tin cá nhân)
    if (url.pathname === "/api/check-order" && request.method === "GET") {
      const code = (url.searchParams.get("code") || "").toUpperCase();
      if (!/^(ORD|NAP)-\d{4}$/.test(code)) {
        return Response.json({ paid: false }, { headers });
      }
      const record = await env.ORDERS_KV.get(code, "json");
      return Response.json({ paid: Boolean(record && record.paid) }, { headers });
    }

    return new Response("Not Found", { status: 404, headers });
  },
};
