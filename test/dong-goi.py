"""Đóng gói extension/ thành tien-ich.zip (cài tay) và store/mai-home-auto-store.zip (nộp Store). Chạy lại sau mỗi lần sửa tiện ích."""
import pathlib, zipfile
goc = pathlib.Path(__file__).resolve().parent.parent
for dich, goc_zip in (('tien-ich.zip', 'mai-home-auto-tien-ich/'), ('store/mai-home-auto-store.zip', '')):
    with zipfile.ZipFile(goc / dich, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in sorted((goc / 'extension').iterdir()):
            z.writestr(zipfile.ZipInfo(goc_zip + f.name, (2026, 1, 1, 0, 0, 0)), f.read_bytes(), zipfile.ZIP_DEFLATED)
