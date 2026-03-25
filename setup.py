"""
setup.py — Easy Video Studio
Kiểm tra và cài đặt các công cụ cần thiết để bắt đầu phát triển.
Chạy: python setup.py
"""

import subprocess
import sys
import shutil


def run(cmd: list[str], check=True, **kwargs) -> subprocess.CompletedProcess:
    print(f"  >> {' '.join(cmd)}")
    return subprocess.run(cmd, check=check, **kwargs)


def is_installed(tool: str) -> bool:
    return shutil.which(tool) is not None


def check_python_version():
    print("\n[1/4] Kiểm tra Python version...")
    major, minor = sys.version_info[:2]
    if (major, minor) < (3, 12):
        print(f"  ✗ Python {major}.{minor} không đủ yêu cầu. Cần Python >= 3.12")
        sys.exit(1)
    print(f"  ✓ Python {major}.{minor} OK")


def install_poetry():
    print("\n[2/4] Kiểm tra Poetry...")
    if is_installed("poetry"):
        result = run(["poetry", "--version"], capture_output=True, text=True)
        print(f"  ✓ Poetry đã cài: {result.stdout.strip()}")
        return

    print("  ! Poetry chưa được cài. Đang tải...")
    if sys.platform == "win32":
        # Dùng PowerShell installer chính thức của Poetry
        powershell_cmd = (
            "(Invoke-WebRequest -Uri https://install.python-poetry.org -UseBasicParsing).Content | py -"
        )
        run(["powershell", "-Command", powershell_cmd])
    else:
        run(["curl", "-sSL", "https://install.python-poetry.org", "|", "python3", "-"])

    if not is_installed("poetry"):
        print(
            "\n  ⚠ Poetry đã được cài nhưng chưa có trong PATH.\n"
            "  Vui lòng thêm thư mục sau vào biến môi trường PATH rồi chạy lại:\n"
            "    Windows: %APPDATA%\\Python\\Scripts\n"
            "    Linux/Mac: $HOME/.local/bin"
        )
        sys.exit(1)

    print("  ✓ Poetry cài đặt thành công")


def install_poe():
    print("\n[3/4] Kiểm tra Poe the Poet (poe)...")
    if is_installed("poe"):
        print("  ✓ poe đã cài")
        return

    print("  ! poe chưa được cài. Đang cài qua pip...")
    run([sys.executable, "-m", "pip", "install", "poethepoet", "--quiet"])
    print("  ✓ poethepoet cài đặt thành công")


def configure_poetry():
    print("\n[4/4] Cấu hình Poetry (virtualenvs.in-project = true)...")
    run(["poetry", "config", "virtualenvs.in-project", "true"])
    print("  ✓ Poetry sẽ tạo .venv ngay trong thư mục dự án")


def main():
    print("=" * 50)
    print("  Easy Video Studio — Setup Tool")
    print("=" * 50)

    check_python_version()
    install_poetry()
    install_poe()
    configure_poetry()

    print("\n" + "=" * 50)
    print("  ✅ Setup hoàn tất!")
    print("  Chạy tiếp: poetry install")
    print("=" * 50 + "\n")


if __name__ == "__main__":
    main()
