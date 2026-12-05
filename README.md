<div align="center">

<img src="docs/assets/app-icon.png" width="120" height="120" alt="App Cleaner for Windows Logo" />

# App Cleaner (Windows Edition)

**Phần mềm dọn dẹp ứng dụng, quét file rác `AppData`, làm sạch Recycle Bin và theo dõi Activity Monitor (CPU/RAM) cho Windows 10 & Windows 11.**  
*100% Free & Open Source (MIT License).*

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20(x64)-0078D6?logo=windows&style=flat-square)](https://github.com/dinhhungnoracom/app-cleaner-windows)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Website](https://img.shields.io/badge/Website-GitHub%20Pages-blueviolet?style=flat-square)](https://dinhhungnoracom.github.io/app-cleaner-windows/)

[**🌐 Trang chủ & Tải về (.EXE)**](https://dinhhungnoracom.github.io/app-cleaner-windows/) • [**📦 GitHub Releases**](../../releases) • [**🍏 Phiên bản macOS**](https://github.com/dinhhungnoracom/mac-app-cleaner)

</div>

---

## 🌟 Tính năng chính

- 🔍 **Quét toàn bộ phần mềm Windows**: Đọc danh sách ứng dụng từ Windows Registry (`HKLM` / `HKCU Uninstall`) và Microsoft Store (`Get-AppxPackage`).
- 🧹 **Dọn file rác `AppData` & `ProgramData`**: Tự động phát hiện các thư mục còn sót lại sau khi gỡ cài đặt (`AppData\Roaming`, `AppData\Local`, `LocalLow`, `ProgramData`) và chuyển an toàn vào **Recycle Bin**.
- 🗑️ **Quản lý Recycle Bin**: Xem chi tiết các mục trong Thùng rác Windows và dọn sạch chỉ với 1 click.
- 📊 **Activity Monitor (Giám sát hệ thống)**: Theo dõi CPU, RAM, ổ đĩa `C:` và danh sách tiến trình theo thời gian thực (tự cập nhật mỗi 2 giây), hỗ trợ **Thoát** hoặc **Buộc dừng (`taskkill /F`)**.

---

## 🛠️ Phát triển & Đóng gói (Local / CI)

```bash
# Cài đặt dependencies
npm install

# Chạy ứng dụng (hỗ trợ xem trước giao diện trên Windows/macOS)
npm start

# Đóng gói bản cài đặt Windows (.exe Setup & Portable)
npm run build:win
```

GitHub Actions (`.github/workflows/build.yml`) được cấu hình sẵn trên `windows-latest` để tự động biên dịch file `AppCleaner-Setup-1.0.0.exe` và `AppCleaner-Portable-1.0.0.exe` mỗi khi đẩy code hoặc tạo tag `v*`.
