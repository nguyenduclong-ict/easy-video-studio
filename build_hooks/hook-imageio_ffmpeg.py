from PyInstaller.utils.hooks import is_module_satisfies

datas = []

if is_module_satisfies("imageio_ffmpeg >= 0.5.0"):
    hiddenimports = ["imageio_ffmpeg.binaries"]
