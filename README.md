# Quan.NG LUT Store (PayPal Checkout & QR)

Website bán nút màu (LUT `.cube`) lấy cảm hứng từ giao diện Beacons (`beacons.ai/quanng0117`), hỗ trợ **đặt hàng trực tiếp, giỏ hàng, và thanh toán bằng PayPal Checkout + Mã QR PayPal**.

## Cấu trúc thư mục
- `index.html` — Trang cửa hàng chính & các modal thanh toán / giỏ hàng.
- `styles.css` — Giao diện tối viền trắng (`Space Mono` + `Audiowide`) trên nền hoàng hôn biển.
- `config.js` — Cấu hình tên shop, mạng xã hội, **PayPal Client ID** và **PayPal.me**.
- `products.js` — Danh sách sản phẩm LUT, giá USD, mô tả và link tải `.cube`.
- `app.js` — Logic giỏ hàng, lọc sản phẩm, tích hợp PayPal SDK, tạo mã QR PayPal và tải file `.cube`.

## Hướng dẫn cấu hình PayPal thật
1. Mở file `config.js`.
2. Điền **`paypalClientId`** của bạn (lấy tại [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/applications)) để bật nút thanh toán PayPal chính thức.
3. Điền **`paypalMeUsername`** và **`paypalEmail`** để khách có thể quét **Mã QR PayPal** hoặc bấm link `paypal.me` thanh toán nhanh.
4. Mở `products.js` để thay ảnh thật (`image`) và link tải file LUT thật (`downloadUrl`, ví dụ Google Drive / Dropbox / R2).

## Chạy thử trên máy
```bash
python3 -m http.server 8080
```
Sau đó mở trình duyệt tại `http://localhost:8080`.
