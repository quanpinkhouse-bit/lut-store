// Cấu hình cửa hàng LUT & thanh toán PayPal
// Bạn chỉ cần sửa các thông tin bên dưới để sử dụng cho shop của mình.

window.STORE_CONFIG = {
  brandName: "Quan.NG photography",
  tagline: "Color Grading LUTs & Cinematic Presets (.cube)",
  sectionTitle: "LUT is here",
  currency: "VND",
  paypalCurrency: "USD", // PayPal thanh toán quy đổi sang USD tự động

  // Thông tin mạng xã hội & liên hệ
  socials: {
    email: "mailto:quanng0117@gmail.com",
    tiktok: "https://tiktok.com/@quan.ng0117",
    tiktokFollowers: "7.8k",
    instagram: "https://instagram.com/quan.psd",
  },

  // Nút nổi bật phía trên danh sách sản phẩm
  featuredLinks: [
    {
      title: "Step 1: Follow me on IG",
      subtitle: "CLICK HERE",
      url: "https://www.instagram.com/quan.psd/",
      icon: "instagram",
    },
    {
      title: "Mua LUT bằng CK ngân hàng VN",
      subtitle: "Mua màu CK ib mình chỉ từ 39K/LUT",
      url: "https://www.instagram.com/quan.psd/",
      icon: "bank",
    },
  ],

  // Cấu hình PayPal
  // 1. Lấy Client ID tại: https://developer.paypal.com/dashboard/applications
  //    Để "YOUR_PAYPAL_CLIENT_ID" nếu bạn muốn chạy thử ở chế độ Demo.
  paypalClientId: "YOUR_PAYPAL_CLIENT_ID",

  // 2. Tên tài khoản PayPal.me của bạn (ví dụ: https://paypal.me/QuanNguyen0117 -> điền "QuanNguyen0117")
  paypalMeUsername: "QuanNguyen0117",

  // 3. Email PayPal nhận tiền (hiển thị cho khách khi quét mã / chuyển khoản)
  paypalEmail: "quanng0117@gmail.com",

  // 4. Cấu hình chuyển khoản ngân hàng Việt Nam (VietQR)
  // Hỗ trợ mã ngân hàng chuẩn VietQR như: MB, VCB, TCB, ACB, BIDV, VPB, TPB...
  vietnamBank: {
    bankId: "VCB",
    bankName: "Vietcombank",
    accountNumber: "9379003810",
    accountName: "NGUYEN VAN HOANG QUAN",
    usdToVndRate: 25000,
    // Dán URL Cloudflare Worker (từ file webhook-worker.js) để tự động duyệt VietQR 100%
    // Ví dụ: "https://lut-webhook.yourname.workers.dev"
    webhookApiBase: "",
  },

  // 5. Cấu hình gói Hội viên VIP & Quyên góp Xu
  membership: {
    vipTitle: "Hội viên VIP (PRO)",
    vipPriceVnd: 490000,
    vipDiscountPercent: 20, // Giảm 20% cho tất cả LUT trả phí
  },

  // 6. (Tuỳ chọn) Link Google Apps Script Web App để ghi danh sách người đăng ký vào Google Sheets
  googleSheetWebhookUrl: "",

  // Quy đổi: 1,000 VND = 1 Xu (ví dụ $4.00 = 100,000đ = 100 Xu)
  vndPerXu: 1000,
  topupPackages: [
    { id: "pack-10k", vnd: 10000, xu: 10, bonus: 0, label: "Quyên góp 10,000 VND nhận 10 Xu" },
    { id: "pack-20k", vnd: 20000, xu: 20, bonus: 0, label: "Quyên góp 20,000 VND nhận 20 Xu" },
    { id: "pack-50k", vnd: 50000, xu: 50, bonus: 5, label: "Quyên góp 50,000 VND nhận 50 Xu + 5 Xu Bonus" },
    { id: "pack-100k", vnd: 100000, xu: 100, bonus: 10, label: "Quyên góp 100,000 VND nhận 100 Xu + 10 Xu Bonus" },
    { id: "pack-200k", vnd: 200000, xu: 200, bonus: 20, label: "Quyên góp 200,000 VND nhận 200 Xu + 20 Xu Bonus" },
    { id: "pack-500k", vnd: 500000, xu: 500, bonus: 50, label: "Quyên góp 500,000 VND nhận 500 Xu + 50 Xu Bonus" },
  ],
};
