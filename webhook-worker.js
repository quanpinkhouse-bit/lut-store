/**
 * Mẫu Cloudflare Worker nhận Webhook tự động từ SePay / Casso (Vietcombank)
 * để tự động xác nhận đơn hàng ORD-XXXX và mở khóa tải LUT .cube.
 *
 * Cách dùng:
 * 1. Tạo Cloudflare Worker + KV Namespace (tên: ORDERS_KV) trên dash.cloudflare.com.
 * 2. Đặt biến môi trường SEPAY_API_KEY trong Worker Settings.
 * 3. Dán URL Worker (vd: https://lut-webhook.yourname.workers.dev/webhook/sepay)
 *    vào mục Webhook trên trang quản trị SePay.vn (liên kết tài khoản Vietcombank 9379003810).
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    // 1. SePay gọi Webhook này khi Vietcombank có biến động số dư
    if (url.pathname === "/webhook/sepay" && request.method === "POST") {
      const auth = request.headers.get("Authorization") || "";
      if (env.SEPAY_API_KEY && auth !== `Apikey ${env.SEPAY_API_KEY}`) {
        return new Response("Unauthorized", { status: 401 });
      }

      const payload = await request.json();
      const content = String(payload.content || payload.description || "").toUpperCase();
      const amount = Number(payload.transferAmount || payload.amount || 0);

      // Tìm mã đơn dạng ORD-1234 hoặc NAP-1234 trong nội dung chuyển khoản
      const match = content.match(/(ORD|NAP)-\d{4}/);
      if (match && amount > 0 && env.ORDERS_KV) {
        const orderCode = match[0];
        await env.ORDERS_KV.put(
          orderCode,
          JSON.stringify({ paid: true, amount, paidAt: Date.now() }),
          { expirationTtl: 60 * 60 * 24 * 7 }
        );
      }

      return Response.json({ success: true }, { headers: cors });
    }

    // 2. Website của khách gọi endpoint này mỗi 3 giây để kiểm tra đã nhận tiền chưa
    if (url.pathname === "/api/check-order" && request.method === "GET") {
      const code = (url.searchParams.get("code") || "").toUpperCase();
      if (!code || !env.ORDERS_KV) {
        return Response.json({ paid: false }, { headers: cors });
      }
      const record = await env.ORDERS_KV.get(code, "json");
      return Response.json(record || { paid: false }, { headers: cors });
    }

    return new Response("OK", { headers: cors });
  },
};
