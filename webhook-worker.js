/**
 * Cloudflare Worker Backend Bảo Mật & Ví Xu Nguyên Tử (Cloudflare D1 + R2)
 * Đã vá toàn bộ lỗ hổng bảo mật người dùng & ví tiền:
 * 1. Chống Race Condition / Double-Spending: dùng SQLite Transaction (Cloudflare D1 `env.DB`)
 *    với câu lệnh nguyên tử `UPDATE users SET xu_balance = xu_balance - ? WHERE email = ? AND xu_balance >= ?`.
 * 2. Chống Replay & Giả mạo Webhook SePay: kiểm tra bắt buộc `SEPAY_API_KEY` (timing-safe),
 *    chỉ nhận giao dịch tiền VÀO (`transferType === "in"`), khóa cứng `sepay_transactions.tx_id`
 *    để 1 giao dịch ngân hàng không bao giờ được cộng Xu 2 lần, và tính Xu theo đúng số tiền thực nhận.
 * 3. Chống Ghi đè / Đoán mã nạp: mã `NAPxxxxxxxx` 8 ký tự ngẫu nhiên mật mã học do Server tự sinh,
 *    Client không được phép tự đặt mã.
 * 4. Chống Trừ Xu 2 lần: kiểm tra bảng `owned_luts` trước khi trừ Xu; LUT đã mua không bao giờ bị tính phí lại.
 * 5. Bảo mật Tài khoản & Chống Brute-force: PBKDF2-SHA256 (100,000 vòng), khóa tạm 15 phút nếu sai mật khẩu 5 lần,
 *    session lưu trong bảng `sessions` có thể thu hồi ngay khi bấm Đăng xuất (`/api/logout`).
 * 6. Chống Chia sẻ link tải lậu: link tải `.cube` từ R2 dùng One-Time Nonce (chỉ tải được đúng 1 lần trong 5 phút).
 *
 * Cấu hình bắt buộc trong Cloudflare Worker Settings:
 * - DB (D1 Database Binding - chạy file schema.sql trước)
 * - LUTS_R2 (R2 Bucket Binding - chứa 14 file .cube trả phí đặt tên theo mã `<lut-id>.cube`)
 * - AUTH_SECRET (Secret ngẫu nhiên >= 32 ký tự)
 * - SEPAY_API_KEY (Secret khớp với API Key cấu hình trên SePay.vn)
 * - ALLOWED_ORIGIN (Tuỳ chọn, mặc định: "https://quanpinkhouse-bit.github.io")
 */

const LUT_CATALOG = {
  "lut-01-apple-cine": { xu: 0, title: "1.QUAN - APLE CINE LUT", r2Key: "lut-01-apple-cine.cube" },
  "lut-02-cinematic-film": { xu: 149, title: "2.QNG_CINEMATIC FLIM", r2Key: "lut-02-cinematic-film.cube" },
  "lut-03-delog-3": { xu: 99, title: "3.QNG_DELOG 3", r2Key: "lut-03-delog-3.cube" },
  "lut-04-filmlook-2": { xu: 119, title: "4.QUAN.NG FLIMLOOK 2", r2Key: "lut-04-filmlook-2.cube" },
  "lut-05-sunset": { xu: 99, title: "5.QNG_SUNSET", r2Key: "lut-05-sunset.cube" },
  "lut-06-sunset-update": { xu: 199, title: "6.QUAN.NG SUNSET UPDATE", r2Key: "lut-06-sunset-update.cube" },
  "lut-07-sunset-2": { xu: 99, title: "7.QUAN.NG SUNSET 2", r2Key: "lut-07-sunset-2.cube" },
  "lut-08-dalat-1": { xu: 79, title: "8.QNG_DALAT 1", r2Key: "lut-08-dalat-1.cube" },
  "lut-09-dalat-2": { xu: 79, title: "9.QNG_DALAT 2", r2Key: "lut-09-dalat-2.cube" },
  "lut-10-dalat-3-6": { xu: 99, title: "10.QNG_DALAT 3_6", r2Key: "lut-10-dalat-3-6.cube" },
  "lut-11-dalat-night-8": { xu: 119, title: "11.QNG_DALAT_NIGHT_8", r2Key: "lut-11-dalat-night-8.cube" },
  "lut-12-nature-18": { xu: 99, title: "12.QNG_nature_18.IMG_0167", r2Key: "lut-12-nature-18.cube" },
  "lut-13-film-1": { xu: 139, title: "13.QNG_FILM_1.IMG_0131", r2Key: "lut-13-film-1.cube" },
  "lut-14-thailand-10": { xu: 179, title: "14.QNG_THAILAND_10.IMG_0841", r2Key: "lut-14-thailand-10.cube" },
  "lut-15-cityview": { xu: 119, title: "15. QNG_CITYVIEW", r2Key: "lut-15-cityview.cube" },
};

const VIP_PRICE_XU = 490;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 ngày
const MAX_FAILED_LOGIN = 5;
const LOCKOUT_MS = 1000 * 60 * 15; // 15 phút

let schemaInitialized = false;
async function ensureSchema(db) {
  if (schemaInitialized) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      email TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'vip')),
      xu_balance INTEGER NOT NULL DEFAULT 0 CHECK (xu_balance >= 0),
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS owned_luts (
      email TEXT NOT NULL,
      lut_id TEXT NOT NULL,
      purchased_at INTEGER NOT NULL,
      PRIMARY KEY (email, lut_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS topup_intents (
      code TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expected_vnd INTEGER NOT NULL CHECK (expected_vnd >= 10000),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
      paid_vnd INTEGER NOT NULL DEFAULT 0,
      credited_xu INTEGER NOT NULL DEFAULT 0,
      sepay_tx_id TEXT,
      created_at INTEGER NOT NULL,
      paid_at INTEGER
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS sepay_transactions (
      tx_id TEXT PRIMARY KEY,
      code TEXT,
      amount INTEGER NOT NULL,
      raw_content TEXT,
      processed_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS xu_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      delta_xu INTEGER NOT NULL,
      reason TEXT NOT NULL,
      ref_code TEXT,
      created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS download_nonces (
      nonce_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      lut_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS direct_orders (
      code TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      lut_ids_json TEXT NOT NULL,
      expected_vnd INTEGER NOT NULL CHECK (expected_vnd > 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
      paid_vnd INTEGER NOT NULL DEFAULT 0,
      sepay_tx_id TEXT,
      dl_claimed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      paid_at INTEGER
    )`),
  ]);
  schemaInitialized = true;
}

function corsHeaders(request, env) {
  const allowed = env.ALLOWED_ORIGIN || "https://quanpinkhouse-bit.github.io";
  const reqOrigin = request.headers.get("Origin") || "";
  const origin =
    reqOrigin === allowed || reqOrigin === "http://localhost:8123" || reqOrigin === "http://127.0.0.1:8123"
      ? reqOrigin
      : allowed;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

function toBase64Url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomCode(prefix, len = 8) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Bỏ O, 0, I, 1 tránh nhầm khi chuyển khoản
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = prefix;
  for (let i = 0; i < len; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function randomToken(bytesLen = 32) {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function pbkdf2Hash(password, salt) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return toBase64Url(new Uint8Array(bits));
}

async function timingSafeEqualStr(a, b, secret) {
  // Hash cả 2 chuỗi với secret để so sánh độ dài cố định 32-byte, chống rò rỉ độ dài qua timing
  const [ha, hb] = await Promise.all([sha256Hex(`${secret}:${a}`), sha256Hex(`${secret}:${b}`)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return a.length === b.length && diff === 0;
}

function calculateXuFromVnd(vndAmount) {
  const cleanVnd = Math.floor(Number(vndAmount || 0));
  if (cleanVnd < 10000) return 0;
  const baseXu = Math.floor(cleanVnd / 1000);
  const bonusXu = cleanVnd >= 50000 ? Math.floor(baseXu * 0.1) : 0;
  return baseXu + bonusXu;
}

async function getSessionAuth(request, env) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const rawToken = auth.slice(7).trim();
  if (rawToken.length < 20) return null;

  const tokenHash = await sha256Hex(`${env.AUTH_SECRET}:session:${rawToken}`);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.email, u.name, u.tier, u.xu_balance
     FROM sessions s
     JOIN users u ON u.email = s.email
     WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(tokenHash, now)
    .first();

  if (!row) return null;
  return { ...row, tokenHash };
}

async function buildUserProfile(env, email) {
  const user = await env.DB.prepare(`SELECT email, name, tier, xu_balance FROM users WHERE email = ?`)
    .bind(email)
    .first();
  if (!user) return null;

  const ownedRows = await env.DB.prepare(`SELECT lut_id FROM owned_luts WHERE email = ? ORDER BY purchased_at DESC`)
    .bind(email)
    .all();

  const historyRows = await env.DB.prepare(
    `SELECT code, expected_vnd, paid_vnd, credited_xu, status, created_at, paid_at
     FROM topup_intents
     WHERE email = ?
     ORDER BY created_at DESC
     LIMIT 25`
  )
    .bind(email)
    .all();

  const ownedLuts = (ownedRows.results || []).map((r) => ({
    id: r.lut_id,
    title: (LUT_CATALOG[r.lut_id] && LUT_CATALOG[r.lut_id].title) || r.lut_id,
  }));

  const topupHistory = (historyRows.results || []).map((h) => ({
    code: h.code,
    vnd: h.status === "paid" ? h.paid_vnd : h.expected_vnd,
    xu: h.status === "paid" ? h.credited_xu : calculateXuFromVnd(h.expected_vnd),
    method: "VietQR",
    status: h.status === "paid" ? "Đã duyệt (Tự động)" : "Chờ chuyển khoản",
    date: new Date(h.paid_at || h.created_at).toLocaleString("vi-VN"),
  }));

  return {
    name: user.name,
    email: user.email,
    tier: user.tier,
    xuBalance: Number(user.xu_balance || 0),
    ownedLuts,
    topupHistory,
  };
}

async function issueDownloadNonce(env, email, lutId) {
  const rawNonce = randomToken(24);
  const nonceHash = await sha256Hex(`${env.AUTH_SECRET}:dl:${rawNonce}`);
  const expiresAt = Date.now() + 1000 * 60 * 5; // 5 phút, chỉ dùng 1 lần
  await env.DB.prepare(
    `INSERT INTO download_nonces (nonce_hash, email, lut_id, expires_at, used) VALUES (?, ?, ?, ?, 0)`
  )
    .bind(nonceHash, email, lutId, expiresAt)
    .run();
  return rawNonce;
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { headers });

    if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 24 || !env.DB) {
      return Response.json(
        { error: "Máy chủ chưa cấu hình đầy đủ (thiếu AUTH_SECRET >= 24 ký tự hoặc D1 DB)." },
        { status: 500, headers }
      );
    }

    await ensureSchema(env.DB);

    const url = new URL(request.url);
    const now = Date.now();

    // 1. Đăng ký tài khoản mới
    if (url.pathname === "/api/register" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400, headers });
      }

      const cleanName = String(body.name || "").trim().slice(0, 60);
      const cleanEmail = String(body.email || "").trim().toLowerCase().slice(0, 120);
      const pwd = String(body.password || "");

      if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return Response.json({ error: "Tên hoặc email không hợp lệ." }, { status: 400, headers });
      }
      if (pwd.length < 6 || pwd.length > 128 || !/[a-zA-Z]/.test(pwd) || !/[0-9]/.test(pwd)) {
        return Response.json({ error: "Mật khẩu từ 6–128 ký tự, gồm cả chữ và số." }, { status: 400, headers });
      }

      const salt = crypto.randomUUID();
      const passwordHash = await pbkdf2Hash(pwd, salt);

      try {
        await env.DB.prepare(
          `INSERT INTO users (email, name, salt, password_hash, tier, xu_balance, failed_attempts, locked_until, created_at)
           VALUES (?, ?, ?, ?, 'free', 0, 0, 0, ?)`
        )
          .bind(cleanEmail, cleanName, salt, passwordHash, now)
          .run();
      } catch {
        return Response.json({ error: "Email này đã được đăng ký." }, { status: 409, headers });
      }

      const rawToken = randomToken(32);
      const tokenHash = await sha256Hex(`${env.AUTH_SECRET}:session:${rawToken}`);
      await env.DB.prepare(`INSERT INTO sessions (token_hash, email, expires_at, created_at) VALUES (?, ?, ?, ?)`)
        .bind(tokenHash, cleanEmail, now + SESSION_TTL_MS, now)
        .run();

      const profile = await buildUserProfile(env, cleanEmail);
      return Response.json({ token: rawToken, user: profile }, { headers });
    }

    // 2. Đăng nhập (chống Brute-force bằng khóa tạm sau 5 lần sai)
    if (url.pathname === "/api/login" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400, headers });
      }

      const cleanEmail = String(body.email || "").trim().toLowerCase();
      const pwd = String(body.password || "");

      const user = await env.DB.prepare(
        `SELECT email, salt, password_hash, failed_attempts, locked_until FROM users WHERE email = ?`
      )
        .bind(cleanEmail)
        .first();

      if (!user) {
        // Băm giả để chống dò email qua thời gian phản hồi (user enumeration timing)
        await pbkdf2Hash(pwd, "dummy-salt-constant");
        return Response.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401, headers });
      }

      if (Number(user.locked_until || 0) > now) {
        const minsLeft = Math.ceil((Number(user.locked_until) - now) / 60000);
        return Response.json(
          { error: `Tài khoản tạm khóa do nhập sai nhiều lần. Thử lại sau ${minsLeft} phút.` },
          { status: 429, headers }
        );
      }

      const candidateHash = await pbkdf2Hash(pwd, user.salt);
      const match = await timingSafeEqualStr(candidateHash, user.password_hash, env.AUTH_SECRET);

      if (!match) {
        const attempts = Number(user.failed_attempts || 0) + 1;
        const lockUntil = attempts >= MAX_FAILED_LOGIN ? now + LOCKOUT_MS : 0;
        await env.DB.prepare(`UPDATE users SET failed_attempts = ?, locked_until = ? WHERE email = ?`)
          .bind(attempts >= MAX_FAILED_LOGIN ? 0 : attempts, lockUntil, cleanEmail)
          .run();
        return Response.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401, headers });
      }

      const rawToken = randomToken(32);
      const tokenHash = await sha256Hex(`${env.AUTH_SECRET}:session:${rawToken}`);

      await env.DB.batch([
        env.DB.prepare(`UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE email = ?`).bind(cleanEmail),
        env.DB.prepare(`INSERT INTO sessions (token_hash, email, expires_at, created_at) VALUES (?, ?, ?, ?)`).bind(
          tokenHash,
          cleanEmail,
          now + SESSION_TTL_MS,
          now
        ),
      ]);

      const profile = await buildUserProfile(env, cleanEmail);
      return Response.json({ token: rawToken, user: profile }, { headers });
    }

    // 3. Đăng xuất & hủy session ngay trên Server
    if (url.pathname === "/api/logout" && request.method === "POST") {
      const session = await getSessionAuth(request, env);
      if (session) {
        await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(session.tokenHash).run();
      }
      return Response.json({ ok: true }, { headers });
    }

    // 4. Thông tin tài khoản & Ví Xu hiện tại
    if (url.pathname === "/api/me" && request.method === "GET") {
      const session = await getSessionAuth(request, env);
      if (!session) return Response.json({ error: "Unauthorized" }, { status: 401, headers });
      const profile = await buildUserProfile(env, session.email);
      return Response.json(profile, { headers });
    }

    // 5. Tạo mã nạp Xu (Server tự sinh mã mật mã học 8 ký tự, chống ghi đè / đoán mã)
    if (url.pathname === "/api/topup-intent" && request.method === "POST") {
      const session = await getSessionAuth(request, env);
      if (!session) return Response.json({ error: "Unauthorized" }, { status: 401, headers });

      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON" }, { status: 400, headers });
      }

      const cleanVnd = Math.floor(Number(body.vnd || 0));
      if (cleanVnd < 10000 || cleanVnd > 50000000) {
        return Response.json({ error: "Số tiền quyên góp không hợp lệ (10,000đ – 50,000,000đ)." }, { status: 400, headers });
      }

      const expectedXu = calculateXuFromVnd(cleanVnd);
      let code = "";
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = randomCode("QN", 10);
        try {
          await env.DB.prepare(
            `INSERT INTO topup_intents (code, email, expected_vnd, status, created_at) VALUES (?, ?, ?, 'pending', ?)`
          )
            .bind(candidate, session.email, cleanVnd, now)
            .run();
          code = candidate;
          break;
        } catch {
          // Retry nếu trùng mã hiếm gặp
        }
      }

      if (!code) {
        return Response.json({ error: "Không thể khởi tạo mã giao dịch. Thử lại sau." }, { status: 500, headers });
      }

      return Response.json({ ok: true, code, vnd: cleanVnd, xu: expectedXu }, { headers });
    }

    // 5b. Tạo mã đơn mua trực tiếp bằng VietQR (ORDxxxxxxxx) với giá chuẩn tính trên Server
    if (url.pathname === "/api/order-intent" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON" }, { status: 400, headers });
      }

      const session = await getSessionAuth(request, env);
      const email = session ? session.email : String(body.email || "guest@local").trim().toLowerCase().slice(0, 120);
      const rawIds = Array.isArray(body.lutIds) ? [...new Set(body.lutIds.map(String))] : [];
      if (rawIds.length === 0 || rawIds.length > 20) {
        return Response.json({ error: "Danh sách sản phẩm không hợp lệ." }, { status: 400, headers });
      }

      const discount = session && session.tier === "vip" ? 0.8 : 1;
      let expectedVnd = 0;
      for (const id of rawIds) {
        if (id === "vip-membership") {
          expectedVnd += VIP_PRICE_XU * 1000;
          continue;
        }
        const item = LUT_CATALOG[id];
        if (!item) return Response.json({ error: "Sản phẩm không tồn tại." }, { status: 400, headers });
        if (item.xu > 0) expectedVnd += Math.round(item.xu * 1000 * discount);
      }

      if (expectedVnd <= 0) {
        return Response.json({ error: "Đơn miễn phí không cần tạo VietQR." }, { status: 400, headers });
      }

      const claimSecret = randomToken(24);
      const claimHash = await sha256Hex(`${env.AUTH_SECRET}:orderclaim:${claimSecret}`);

      let code = "";
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = randomCode("OD", 10);
        try {
          await env.DB.prepare(
            `INSERT INTO direct_orders (code, email, lut_ids_json, expected_vnd, status, sepay_tx_id, dl_claimed, created_at)
             VALUES (?, ?, ?, ?, 'pending', ?, 0, ?)`
          )
            .bind(candidate, email, JSON.stringify(rawIds), expectedVnd, claimHash, now)
            .run();
          code = candidate;
          break;
        } catch {
          // Retry on rare code collision
        }
      }

      if (!code) {
        return Response.json({ error: "Không thể khởi tạo mã đơn VietQR." }, { status: 500, headers });
      }

      return Response.json({ ok: true, code, expectedVnd, claimSecret }, { headers });
    }

    // 5c. Kiểm tra & nhận link tải 1 lần cho đơn VietQR trực tiếp (yêu cầu đúng claimSecret)
    if (url.pathname === "/api/check-direct-order" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ paid: false }, { headers });
      }

      const code = String(body.code || "").toUpperCase();
      const claimSecret = String(body.claimSecret || "");
      if (!/^OD[A-Z2-9]{10}$/.test(code) || claimSecret.length < 16) {
        return Response.json({ paid: false }, { headers });
      }

      const row = await env.DB.prepare(
        `SELECT code, email, lut_ids_json, status, sepay_tx_id, dl_claimed FROM direct_orders WHERE code = ?`
      )
        .bind(code)
        .first();

      if (!row || row.status !== "paid") {
        return Response.json({ paid: false }, { headers });
      }

      // sepay_tx_id lưu dạng "<claimHash>:<bankTxId>" sau khi thanh toán
      const storedClaimHash = String(row.sepay_tx_id || "").split(":")[0];
      const candidateHash = await sha256Hex(`${env.AUTH_SECRET}:orderclaim:${claimSecret}`);
      const validClaim = await timingSafeEqualStr(candidateHash, storedClaimHash, env.AUTH_SECRET);
      if (!validClaim) {
        return Response.json({ error: "Forbidden" }, { status: 403, headers });
      }

      const claimUpdate = await env.DB.prepare(
        `UPDATE direct_orders SET dl_claimed = 1 WHERE code = ? AND status = 'paid' AND dl_claimed = 0`
      )
        .bind(code)
        .run();

      if (!claimUpdate.meta || claimUpdate.meta.changes !== 1) {
        return Response.json({ paid: true, alreadyClaimed: true }, { headers });
      }

      const lutIds = JSON.parse(row.lut_ids_json || "[]");
      const dlTokens = {};
      for (const id of lutIds) {
        if (id !== "vip-membership" && LUT_CATALOG[id]) {
          dlTokens[id] = await issueDownloadNonce(env, row.email, id);
        }
      }

      return Response.json({ paid: true, dlTokens }, { headers });
    }

    // 6. Đổi Xu lấy LUT hoặc nâng cấp VIP (Nguyên tử 100%, chống Double-Spending & chống mua trùng)
    if (url.pathname === "/api/redeem-xu" && request.method === "POST") {
      const session = await getSessionAuth(request, env);
      if (!session) return Response.json({ error: "Unauthorized" }, { status: 401, headers });

      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON" }, { status: 400, headers });
      }

      const rawIds = Array.isArray(body.lutIds) ? [...new Set(body.lutIds.map(String))] : [];
      if (rawIds.length === 0 || rawIds.length > 20) {
        return Response.json({ error: "Danh sách sản phẩm không hợp lệ." }, { status: 400, headers });
      }

      // Kiểm tra các LUT khách đã sở hữu để không bao giờ trừ Xu 2 lần
      const ownedRows = await env.DB.prepare(`SELECT lut_id FROM owned_luts WHERE email = ?`)
        .bind(session.email)
        .all();
      const ownedSet = new Set((ownedRows.results || []).map((r) => r.lut_id));

      const wantsVip = rawIds.includes("vip-membership") && session.tier !== "vip";
      const effectiveVip = session.tier === "vip" || wantsVip;
      const discount = effectiveVip ? 0.8 : 1;

      let totalCost = wantsVip ? VIP_PRICE_XU : 0;
      const newLutIds = [];

      for (const id of rawIds) {
        if (id === "vip-membership") continue;
        const item = LUT_CATALOG[id];
        if (!item) {
          return Response.json({ error: "Sản phẩm không tồn tại." }, { status: 400, headers });
        }
        if (item.xu > 0 && !ownedSet.has(id)) {
          totalCost += Math.round(item.xu * discount);
          newLutIds.push(id);
        }
      }

      // Trừ Xu nguyên tử bằng điều kiện `xu_balance >= totalCost` ngay trong SQLite
      if (totalCost > 0) {
        const deductRes = await env.DB.prepare(
          `UPDATE users
           SET xu_balance = xu_balance - ?,
               tier = CASE WHEN ? = 1 THEN 'vip' ELSE tier END
           WHERE email = ? AND xu_balance >= ?`
        )
          .bind(totalCost, wantsVip ? 1 : 0, session.email, totalCost)
          .run();

        if (!deductRes.meta || deductRes.meta.changes !== 1) {
          const fresh = await env.DB.prepare(`SELECT xu_balance FROM users WHERE email = ?`).bind(session.email).first();
          const curBal = fresh ? fresh.xu_balance : 0;
          return Response.json(
            { error: `Số dư Xu không đủ (${curBal}/${totalCost} Xu).` },
            { status: 402, headers }
          );
        }

        const batchStmts = [
          env.DB.prepare(
            `INSERT INTO xu_ledger (email, delta_xu, reason, ref_code, created_at) VALUES (?, ?, 'redeem', ?, ?)`
          ).bind(session.email, -totalCost, rawIds.join(",").slice(0, 120), now),
        ];

        for (const id of newLutIds) {
          batchStmts.push(
            env.DB.prepare(`INSERT OR IGNORE INTO owned_luts (email, lut_id, purchased_at) VALUES (?, ?, ?)`).bind(
              session.email,
              id,
              now
            )
          );
        }
        await env.DB.batch(batchStmts);
      }

      // Cấp One-Time Download Nonce cho tất cả LUT hợp lệ trong đơn
      const dlTokens = {};
      for (const id of rawIds) {
        if (id === "vip-membership") continue;
        if (LUT_CATALOG[id]) {
          dlTokens[id] = await issueDownloadNonce(env, session.email, id);
        }
      }

      const profile = await buildUserProfile(env, session.email);
      return Response.json(
        {
          ok: true,
          xuBalance: profile.xuBalance,
          tier: profile.tier,
          ownedLuts: profile.ownedLuts,
          dlTokens,
        },
        { headers }
      );
    }

    // 7. Cấp lại One-Time Download Nonce cho LUT khách đã mua trước đó
    if (url.pathname === "/api/download-token" && request.method === "POST") {
      const session = await getSessionAuth(request, env);
      if (!session) return Response.json({ error: "Unauthorized" }, { status: 401, headers });

      const { lutId } = await request.json();
      const item = LUT_CATALOG[lutId];
      if (!item) return Response.json({ error: "Not found" }, { status: 404, headers });

      if (item.xu > 0) {
        const owned = await env.DB.prepare(`SELECT 1 FROM owned_luts WHERE email = ? AND lut_id = ?`)
          .bind(session.email, lutId)
          .first();
        if (!owned) {
          return Response.json({ error: "Bạn chưa sở hữu LUT này." }, { status: 403, headers });
        }
      }

      const token = await issueDownloadNonce(env, session.email, lutId);
      return Response.json({ token }, { headers });
    }

    // 8. Tải file .cube từ R2 riêng tư (One-Time Nonce: chỉ tải được đúng 1 lần, chống share link)
    if (url.pathname === "/api/download" && request.method === "GET") {
      const lutId = url.searchParams.get("id") || "";
      const rawNonce = url.searchParams.get("token") || "";
      const item = LUT_CATALOG[lutId];
      if (!item) return new Response("Not found", { status: 404 });

      if (item.xu > 0) {
        if (!rawNonce) return new Response("Forbidden", { status: 403 });
        const nonceHash = await sha256Hex(`${env.AUTH_SECRET}:dl:${rawNonce}`);
        const consume = await env.DB.prepare(
          `UPDATE download_nonces
           SET used = 1
           WHERE nonce_hash = ? AND lut_id = ? AND used = 0 AND expires_at > ?`
        )
          .bind(nonceHash, lutId, now)
          .run();

        if (!consume.meta || consume.meta.changes !== 1) {
          return new Response("Link tải đã hết hạn hoặc đã được sử dụng.", { status: 403 });
        }
      }

      if (!env.LUTS_R2) return new Response("R2 bucket not configured", { status: 500 });
      const obj = await env.LUTS_R2.get(item.r2Key);
      if (!obj) return new Response("File missing in R2", { status: 404 });

      return new Response(obj.body, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${item.title}.cube"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // 9. SePay Webhook (Bắt buộc xác thực SEPAY_API_KEY, chỉ nhận tiền VÀO, chống Replay bằng tx_id)
    if (url.pathname === "/webhook/sepay" && request.method === "POST") {
      if (!env.SEPAY_API_KEY || env.SEPAY_API_KEY.length < 12) {
        return new Response("SEPAY_API_KEY not configured", { status: 500 });
      }
      const auth = request.headers.get("Authorization") || "";
      const validKey = await timingSafeEqualStr(auth, `Apikey ${env.SEPAY_API_KEY}`, env.AUTH_SECRET);
      if (!validKey) {
        return new Response("Unauthorized", { status: 401 });
      }

      const payload = await request.json();

      // Chặn giao dịch tiền RA (chỉ cộng Xu khi tài khoản ngân hàng NHẬN tiền vào)
      if (payload.transferType && String(payload.transferType).toLowerCase() !== "in") {
        return Response.json({ success: true, ignored: "not_incoming" });
      }

      // Kiểm tra đúng số tài khoản nhận (nếu SePay gửi accountNumber)
      if (payload.accountNumber && String(payload.accountNumber).trim() !== "9379003810") {
        return Response.json({ success: true, ignored: "wrong_account" });
      }

      const txId = String(payload.id || payload.referenceCode || "").trim();
      const content = String(payload.content || payload.description || "").toUpperCase();
      const amount = Math.floor(Number(payload.transferAmount || payload.amount || 0));

      if (!txId || amount < 10000) {
        return Response.json({ success: true, ignored: "invalid_tx_or_amount" });
      }

      const codeMatch = content.match(/(?:QN|OD)[A-Z2-9]{10}/);
      const matchedCode = codeMatch ? codeMatch[0] : null;

      // Ghi nhận tx_id nguyên tử: nếu giao dịch ngân hàng này đã xử lý rồi thì bỏ qua ngay (chống cộng trùng)
      const insertTx = await env.DB.prepare(
        `INSERT OR IGNORE INTO sepay_transactions (tx_id, code, amount, raw_content, processed_at)
         VALUES (?, ?, ?, ?, ?)`
      )
        .bind(txId, matchedCode, amount, content.slice(0, 250), now)
        .run();

      if (!insertTx.meta || insertTx.meta.changes !== 1) {
        return Response.json({ success: true, duplicate: true });
      }

      if (matchedCode && matchedCode.startsWith("QN")) {
        const intent = await env.DB.prepare(
          `SELECT code, email, status FROM topup_intents WHERE code = ?`
        )
          .bind(matchedCode)
          .first();

        if (intent && intent.status === "pending") {
          const creditedXu = calculateXuFromVnd(amount);
          if (creditedXu > 0) {
            const markPaid = await env.DB.prepare(
              `UPDATE topup_intents
               SET status = 'paid', paid_vnd = ?, credited_xu = ?, sepay_tx_id = ?, paid_at = ?
               WHERE code = ? AND status = 'pending'`
            )
              .bind(amount, creditedXu, txId, now, matchedCode)
              .run();

            if (markPaid.meta && markPaid.meta.changes === 1) {
              await env.DB.batch([
                env.DB.prepare(`UPDATE users SET xu_balance = xu_balance + ? WHERE email = ?`).bind(
                  creditedXu,
                  intent.email
                ),
                env.DB.prepare(
                  `INSERT INTO xu_ledger (email, delta_xu, reason, ref_code, created_at)
                   VALUES (?, ?, 'sepay_topup', ?, ?)`
                ).bind(intent.email, creditedXu, `${matchedCode}:${txId}`, now),
              ]);
            }
          }
        }
      } else if (matchedCode && matchedCode.startsWith("OD")) {
        const order = await env.DB.prepare(
          `SELECT code, email, lut_ids_json, expected_vnd, status, sepay_tx_id FROM direct_orders WHERE code = ?`
        )
          .bind(matchedCode)
          .first();

        // Chỉ mở khóa đơn trực tiếp khi số tiền chuyển khoản >= đủ giá đơn (chống chuyển thiếu tiền)
        if (order && order.status === "pending" && amount >= Number(order.expected_vnd || 0)) {
          const combinedRef = `${order.sepay_tx_id}:${txId}`;
          const markOrderPaid = await env.DB.prepare(
            `UPDATE direct_orders
             SET status = 'paid', paid_vnd = ?, sepay_tx_id = ?, paid_at = ?
             WHERE code = ? AND status = 'pending'`
          )
            .bind(amount, combinedRef, now, matchedCode)
            .run();

          if (markOrderPaid.meta && markOrderPaid.meta.changes === 1) {
            const userExists = await env.DB.prepare(`SELECT 1 FROM users WHERE email = ?`).bind(order.email).first();
            if (userExists) {
              const lutIds = JSON.parse(order.lut_ids_json || "[]");
              const stmts = [];
              if (lutIds.includes("vip-membership")) {
                stmts.push(env.DB.prepare(`UPDATE users SET tier = 'vip' WHERE email = ?`).bind(order.email));
              }
              for (const id of lutIds) {
                if (id !== "vip-membership" && LUT_CATALOG[id]) {
                  stmts.push(
                    env.DB.prepare(`INSERT OR IGNORE INTO owned_luts (email, lut_id, purchased_at) VALUES (?, ?, ?)`).bind(
                      order.email,
                      id,
                      now
                    )
                  );
                }
              }
              if (stmts.length > 0) await env.DB.batch(stmts);
            }
          }
        }
      }

      return Response.json({ success: true });
    }

    // 10. Kiểm tra trạng thái nạp Xu (yêu cầu đăng nhập đúng chủ sở hữu của mã NAP)
    if (url.pathname === "/api/check-order" && request.method === "GET") {
      const session = await getSessionAuth(request, env);
      if (!session) return Response.json({ error: "Unauthorized" }, { status: 401, headers });

      const code = (url.searchParams.get("code") || "").toUpperCase();
      if (!/^QN[A-Z2-9]{10}$/.test(code)) {
        return Response.json({ paid: false }, { headers });
      }

      const row = await env.DB.prepare(`SELECT status, credited_xu FROM topup_intents WHERE code = ? AND email = ?`)
        .bind(code, session.email)
        .first();

      return Response.json(
        {
          paid: Boolean(row && row.status === "paid"),
          creditedXu: row ? row.credited_xu : 0,
        },
        { headers }
      );
    }

    return new Response("Not Found", { status: 404, headers });
  },
};
