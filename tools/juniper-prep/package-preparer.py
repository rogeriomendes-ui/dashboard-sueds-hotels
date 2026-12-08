"""Build the portable Dot preparer from the same normalizers as the service."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

base = Path(__file__).resolve().parent
target = base.parents[1] / "public" / "juniper-preparador.pyz"
with ZipFile(target, "w") as bundle:
    for source, name in (
        ("prepare-consolidated.py", "__main__.py"),
        ("normalizers/normalize_juniper_local.py", "normalizers/normalize_juniper_local.py"),
        ("normalizers/normalize_juniper_xls.py", "normalizers/normalize_juniper_xls.py"),
    ):
        entry = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        bundle.writestr(entry, (base / source).read_bytes().replace(b"\r\n", b"\n"), compress_type=ZIP_DEFLATED)
