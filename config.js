// Cấu hình cửa hàng LUT & thanh toán bảo mật
// Không lưu mật khẩu, số dư Xu hay file trả phí trên trình duyệt / thư mục công khai.

window.STORE_CONFIG = {
  brandName: "Quan.NG photography",
  tagline: "Color Grading LUTs & Cinematic Presets (.cube)",
  sectionTitle: "LUT is here",
  currency: "VND",
  paypalCurrency: "USD",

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
      title: "🪔 3D Night Lamp Studio (Add-on)",
      subtitle: "Tự thiết kế đèn ngủ 3D & xuất file in .3MF/.STL chuẩn Bambu Lab A1",
      url: "./night-lamp.html",
      icon: "lamp",
    },
    {
      title: "🖼️ Image to 3D Print Studio (Add-on)",
      subtitle: "Chuyển ảnh, logo, thư pháp thành file in 3D (.3MF/.STL/.DXF) ≤ 250 mm",
      url: "./image-to-3d.html",
      icon: "lamp",
    },
    {
      title: "Instagram (@quan.psd)",
      subtitle: "Follow & inbox hỗ trợ đổi Xu / nhận LUT",
      url: "https://www.instagram.com/quan.psd/",
      icon: "instagram",
    },
  ],

  // 1. PayPal Live Client ID (chỉ điền Live Client ID thật từ developer.paypal.com; để trống sẽ ẩn tab PayPal SDK)
  paypalClientId: "",

  // 2. Tên tài khoản PayPal.me nhận thanh toán thật
  paypalMeUsername: "QuanNguyen0117",

  // 3. Email PayPal nhận tiền
  paypalEmail: "quanng0117@gmail.com",

  // 4. Ngân hàng Việt Nam nhận chuyển khoản VietQR thật
  vietnamBank: {
    bankId: "VCB",
    bankName: "Vietcombank",
    accountNumber: "9379003810",
    accountName: "NGUYEN VAN HOANG QUAN",
    usdToVndRate: 25000,
    // Dán URL Cloudflare Worker bảo mật (từ webhook-worker.js) để bật Đăng nhập, Ví Xu & Tải file R2 tự động
    // Ví dụ: "https://lut-webhook.yourname.workers.dev"
    webhookApiBase: "",
  },

  // 5. Cấu hình gói Hội viên VIP & Quyên góp Xu
  membership: {
    vipTitle: "Hội viên VIP (PRO)",
    vipPriceVnd: 490000,
    vipDiscountPercent: 20,
  },

  // 6. (Tuỳ chọn) Link Google Apps Script Web App để ghi danh sách người đăng ký vào Google Sheets
  googleSheetWebhookUrl: "",

  // Quy đổi: 1,000 VND = 1 Xu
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
