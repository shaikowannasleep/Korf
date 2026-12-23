# Korf — Binary Releases & Official APT Repository

> **Cập nhật chuẩn Ubuntu/Debian (`sudo apt update`):** Kho phát hành **Korf** đã tích hợp sẵn **APT Repository ký chữ ký số GPG** ngay trên GitHub Pages! Anh em chỉ cần chạy lệnh cài lần đầu (hoặc nâng cấp từ bản cũ `fork-linux`), từ các bản sau chỉ cần gõ `sudo apt update && sudo apt upgrade` là Korf tự lên bản mới.

Kho lưu trữ **chỉ chứa bản cài đặt đã đóng gói (Binary Release & APT Pool)** dành cho nội bộ team. Mã nguồn được giữ riêng tại repository phát triển private.

- **Trang tải & xem Changelog trực quan:** [https://shaikowannasleep.github.io/Korf/](https://shaikowannasleep.github.io/Korf/)
- **Bản phát hành mới nhất:** [Releases](https://github.com/shaikowannasleep/Korf/releases/latest)

---

## 1. Cài lần đầu hoặc nâng cấp từ bản cũ (Tự động thêm kho APT)

```bash
curl -fsSL https://raw.githubusercontent.com/shaikowannasleep/Korf/main/install.sh | bash
```
*(Lệnh trên tự động chuyển cấu hình cũ sang `~/.config/korf/`, gỡ gói tên cũ nếu có, thêm GPG key vào `/usr/share/keyrings/korf-archive-keyring.gpg`, tạo `/etc/apt/sources.list.d/korf.list` và cài `korf` qua `apt`).*

## 2. Cập nhật các bản sau bằng `apt` chuẩn Ubuntu

Sau khi đã cài 1 lần ở bước 1, mỗi khi có bản mới anh em chỉ cần chạy:
```bash
sudo apt update && sudo apt install --only-upgrade -y korf
```
*(Hoặc chạy `sudo apt update && sudo apt upgrade` chung với toàn hệ thống Ubuntu thì `korf` cũng tự động được nâng cấp luôn!).*

### Nếu muốn tự thêm kho APT thủ công (3 dòng chuẩn Debian)
```bash
curl -fsSL https://shaikowannasleep.github.io/Korf/apt/korf-archive-keyring.gpg | sudo tee /usr/share/keyrings/korf-archive-keyring.gpg >/dev/null
echo "deb [arch=amd64 signed-by=/usr/share/keyrings/korf-archive-keyring.gpg] https://shaikowannasleep.github.io/Korf/apt stable main" | sudo tee /etc/apt/sources.list.d/korf.list
sudo apt update && sudo apt install -y korf
```

---

## 3. Cài vào User hiện tại (`~/.local/bin/korf`, không cần `sudo`)
```bash
curl -fsSL https://raw.githubusercontent.com/shaikowannasleep/Korf/main/install.sh | bash -s -- --user
```
*(Với chế độ `--user`, có thể bấm nút cập nhật trực tiếp ngay trong menu `Help -> Check for Updates...` của ứng dụng Korf).*
