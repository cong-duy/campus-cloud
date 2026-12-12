# Hệ thống Quản lý và Lưu trữ Dữ liệu Sinh viên

Hệ thống quản lý và lưu trữ dữ liệu sinh viên trên nền tảng điện toán đám mây tại Đại học Thái Nguyên.

Ứng dụng sử dụng Cloudflare Workers và Cloudflare D1. Để biên dịch Worker, chạy `npm ci` và `npm run build`.

## Chạy thử trên máy

Cài dependencies bằng `npm ci`, sau đó chạy `npm run dev` và mở http://localhost:3000. Dữ liệu local được lưu trong `.local/campus.sqlite` và tách biệt với Cloudflare D1.

## Triển khai lên Cloudflare

Ứng dụng sử dụng Cloudflare Workers và Cloudflare D1.

1. Cài đăng nhập:

```sh
npx wrangler login
```

2. Tạo cơ sở dữ liệu:

```sh
npx wrangler d1 create campus-cloud-db
```

Lấy `database_id` trong kết quả tạo database, rồi điền vào `wrangler.toml`.

3. Tạo bảng trong database đám mây:

```sh
npx wrangler d1 migrations apply campus-cloud-db --remote
```

4. Biên dịch và triển khai:

```sh
npm run deploy
```
