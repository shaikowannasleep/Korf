# Korf — Binary Releases

> **Thông báo đổi tên:** Kể từ bản này trở đi, dự án chính thức sử dụng tên **Korf** (lệnh chạy `korf`, gói cài đặt `korf_<ver>_amd64.deb`). Nếu máy đã cài gói cũ, trình cài `.deb` sẽ tự động gỡ bỏ và thay thế mượt mà, đồng thời tự chuyển cấu hình sang `~/.config/korf/`.

Kho lưu trữ **chỉ chứa bản cài đặt đã đóng gói (Binary Release)** dành cho nội bộ team. Mã nguồn được giữ riêng tại repository phát triển private.

- **Trang tải & xem Changelog trực quan:** [https://shaikowannasleep.github.io/Korf/](https://shaikowannasleep.github.io/Korf/)
- **Bản phát hành mới nhất:** [Releases](https://github.com/shaikowannasleep/Korf/releases/latest)

## Cài đặt nhanh 1 dòng (Ubuntu / Debian x86_64)

### Cài toàn hệ thống (`.deb` chuẩn, khuyên dùng)
```bash
curl -fsSL https://raw.githubusercontent.com/shaikowannasleep/Korf/main/install.sh | bash
```

### Cài vào user hiện tại (`~/.local/bin/korf`, không cần `sudo`)
```bash
curl -fsSL https://raw.githubusercontent.com/shaikowannasleep/Korf/main/install.sh | bash -s -- --user
```

## Kiểm tra toàn vẹn gói cài

Mỗi bản release đều đính kèm tệp `SHA256SUMS.txt` và đã được kiểm chứng tự động không chứa mã nguồn (`.rs`, `Cargo.toml`).

```bash
sha256sum -c SHA256SUMS.txt
```
