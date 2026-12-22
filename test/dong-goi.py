"""Đóng gói thư mục extension/ thành tien-ich.zip. Chạy lại sau mỗi lần sửa tiện ích."""
import pathlib, zipfile
goc = pathlib.Path(__file__).resolve().parent.parent
with zipfile.ZipFile(goc / 'tien-ich.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted((goc / 'extension').iterdir()):
        z.writestr(zipfile.ZipInfo('mai-home-auto-tien-ich/' + f.name, (2026, 1, 1, 0, 0, 0)), f.read_bytes(), zipfile.ZIP_DEFLATED)
