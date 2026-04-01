from __future__ import annotations

import hashlib
import importlib.metadata
import importlib.util
import json
import os
import runpy
import shutil
import site
import stat
import subprocess
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Callable

from src.core.env import (
    RUNTIME_ARTIFACTS_DIR,
    RUNTIME_DIR,
    RUNTIME_MANIFEST_PATH,
    RUNTIME_MODELS_DIR,
    RUNTIME_PACKAGES_DIR,
)

RuntimeProgressCallback = Callable[[dict[str, Any]], None]


def _windows_subprocess_no_window_kwargs() -> dict[str, Any]:
    if sys.platform != "win32":
        return {}

    startupinfo = subprocess.STARTUPINFO()
    startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startupinfo.wShowWindow = getattr(subprocess, "SW_HIDE", 0)
    return {
        "startupinfo": startupinfo,
        "creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0),
    }


_DEFAULT_MODEL = "small"
_TORCH_CPU_INDEX_URL = "https://download.pytorch.org/whl/cpu"
_TORCH_DISTRIBUTION = "torch"
_WHISPER_DISTRIBUTION = "openai-whisper"
_WHISPER_MODULE = "whisper"
_FFMPEG_RUNTIME_VERSION = "5.0"
_FFMPEG_DOWNLOADS = {
    "win32": "https://github.com/zackees/ffmpeg_bins/raw/main/v5.0/win32.zip",
    "darwin": "https://github.com/zackees/ffmpeg_bins/raw/main/v5.0/darwin.zip",
    "linux": "https://github.com/zackees/ffmpeg_bins/raw/main/v5.0/linux.zip",
}


def _runtime_manifest_template_path() -> Path:
    root_dir = Path(__file__).resolve().parent.parent.parent
    candidates = [
        root_dir / "dist" / "runtime-manifest.json",
        root_dir / "runtime-manifest.json",
    ]
    return next(
        (candidate for candidate in candidates if candidate.exists()), candidates[0]
    )


def _read_json(path: Path) -> dict[str, Any]:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True),
        encoding="utf-8",
    )


def _sha256_for_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _resolve_whisper_model_url(model_name: str) -> str:
    try:
        import whisper
    except ImportError:
        return ""
    models = getattr(whisper, "_MODELS", {})
    url = models.get(model_name)
    return url if isinstance(url, str) else ""


def _resolve_ffmpeg_download_url() -> str:
    return _FFMPEG_DOWNLOADS.get(sys.platform, "")


def _ffmpeg_binary_name() -> str:
    return "ffmpeg.exe" if sys.platform == "win32" else "ffmpeg"


def _ffmpeg_target_path(version: str) -> Path:
    return (
        Path(RUNTIME_ARTIFACTS_DIR)
        / "ffmpeg"
        / version
        / sys.platform
        / _ffmpeg_binary_name()
    )


def _model_target_path(model_name: str) -> Path:
    return Path(RUNTIME_MODELS_DIR) / f"{model_name}.pt"


def _artifact_record(
    artifact_id: str,
    kind: str,
    version: str,
    download_url: str,
    installed_path: Path,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    size = installed_path.stat().st_size if installed_path.exists() else None
    sha256 = _sha256_for_file(installed_path) if installed_path.exists() else ""
    record = {
        "id": artifact_id,
        "kind": kind,
        "version": version,
        "sha256": sha256,
        "size": size,
        "downloadUrl": download_url,
        "installedPath": str(installed_path),
    }
    if extra:
        record.update(extra)
    return record


def _distribution_version(distribution_name: str) -> str:
    try:
        return importlib.metadata.version(distribution_name)
    except importlib.metadata.PackageNotFoundError:
        return ""


def _torch_runtime_version() -> str:
    installed_version = _distribution_version(_TORCH_DISTRIBUTION)
    base_version = (installed_version or "2.5.1").split("+", 1)[0]
    return f"{base_version}+cpu"


def _whisper_runtime_version() -> str:
    return _distribution_version(_WHISPER_DISTRIBUTION) or "latest"


def _runtime_package_path() -> Path:
    return Path(RUNTIME_PACKAGES_DIR)


def _runtime_package_marker_path(distribution_name: str) -> Path:
    return Path(RUNTIME_ARTIFACTS_DIR) / "python" / f"{distribution_name}.json"


def _use_environment_python_packages() -> bool:
    return os.environ.get("EASY_VIDEO_STUDIO_USE_ENV_PACKAGES") == "1"


def _activate_runtime_packages() -> None:
    packages_dir = _runtime_package_path()
    packages_dir.mkdir(parents=True, exist_ok=True)
    packages_dir_str = str(packages_dir)
    if packages_dir_str not in sys.path:
        sys.path.insert(0, packages_dir_str)
        site.addsitedir(packages_dir_str)

    torch_lib_dir = packages_dir / "torch" / "lib"
    if torch_lib_dir.exists():
        current_path = os.environ.get("PATH", "")
        path_entries = current_path.split(os.pathsep) if current_path else []
        torch_lib_dir_str = str(torch_lib_dir)
        if torch_lib_dir_str not in path_entries:
            os.environ["PATH"] = (
                torch_lib_dir_str + os.pathsep + current_path
                if current_path
                else torch_lib_dir_str
            )


def _python_package_artifact(
    *,
    distribution_name: str,
    import_name: str,
    version: str,
    download_url: str,
) -> dict[str, Any]:
    marker_path = _runtime_package_marker_path(distribution_name)
    return _artifact_record(
        f"python-package:{distribution_name}",
        "python-package",
        version,
        download_url,
        marker_path,
        extra={
            "distributionName": distribution_name,
            "importName": import_name,
            "packagesPath": str(_runtime_package_path()),
        },
    )


def _stt_package_artifacts() -> list[dict[str, Any]]:
    return [
        _python_package_artifact(
            distribution_name=_TORCH_DISTRIBUTION,
            import_name=_TORCH_DISTRIBUTION,
            version=_torch_runtime_version(),
            download_url=_TORCH_CPU_INDEX_URL,
        ),
        _python_package_artifact(
            distribution_name=_WHISPER_DISTRIBUTION,
            import_name=_WHISPER_MODULE,
            version=_whisper_runtime_version(),
            download_url="https://pypi.org/project/openai-whisper/",
        ),
    ]


def _install_python_packages(
    package_records: list[dict[str, Any]],
    *,
    progress_callback: RuntimeProgressCallback | None,
    cancel_event: Any,
    feature: str,
    verifying_message: str,
    installing_message: str,
    verifying_percent: int,
    installing_percent: int,
    ready_percent: int = 100,
) -> list[dict[str, Any]]:
    if _use_environment_python_packages() and all(
        _python_package_available(record) for record in package_records
    ):
        for record in package_records:
            _emit_progress(
                progress_callback,
                feature=feature,
                artifact_id=str(record["id"]),
                stage="ready",
                message_key=f'Python package "{record["distributionName"]}" is ready.',
                percent=100,
            )
        return package_records

    if all(_is_valid_artifact(record) for record in package_records):
        for record in package_records:
            _emit_progress(
                progress_callback,
                feature=feature,
                artifact_id=str(record["id"]),
                stage="ready",
                message_key=f'Python package "{record["distributionName"]}" is ready.',
                percent=100,
            )
        return package_records

    primary_record = package_records[0]
    primary_artifact_id = str(primary_record["id"])
    _check_cancel(cancel_event)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id=primary_artifact_id,
        stage="verifying",
        message_key=verifying_message,
        percent=verifying_percent,
    )

    packages_dir = _runtime_package_path()
    packages_dir.mkdir(parents=True, exist_ok=True)
    _activate_runtime_packages()

    _check_cancel(cancel_event)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id=primary_artifact_id,
        stage="installing",
        message_key=installing_message,
        percent=installing_percent,
    )

    install_args = [
        "install",
        "--disable-pip-version-check",
        "--no-input",
        "--upgrade",
        "--target",
        str(packages_dir),
    ]
    extra_index_urls: list[str] = []
    for record in package_records:
        download_url = str(record.get("downloadUrl") or "").strip()
        if (
            "download.pytorch.org" in download_url
            and download_url not in extra_index_urls
        ):
            extra_index_urls.append(download_url)
    for extra_index_url in extra_index_urls:
        install_args.extend(["--extra-index-url", extra_index_url])

    for record in package_records:
        distribution_name = str(record["distributionName"])
        version = str(record.get("version") or "").strip()
        install_args.append(
            distribution_name
            if not version or version == "latest"
            else f"{distribution_name}=={version}"
        )

    if _run_pip_install(install_args) != 0:
        raise RuntimeError(
            "Runtime preparation failed while installing Python packages."
        )

    _activate_runtime_packages()
    refreshed_records: list[dict[str, Any]] = []
    for record in package_records:
        distribution_name = str(record["distributionName"])
        import_name = str(record["importName"])
        marker_path = Path(str(record["installedPath"]))
        marker_path.parent.mkdir(parents=True, exist_ok=True)
        installed_version = _distribution_version(distribution_name)
        marker_path.write_text(
            json.dumps(
                {
                    "distribution": distribution_name,
                    "importName": import_name,
                    "packagesPath": str(packages_dir),
                    "version": installed_version,
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )
        refreshed_record = _python_package_artifact(
            distribution_name=distribution_name,
            import_name=import_name,
            version=installed_version or str(record.get("version") or ""),
            download_url=str(record.get("downloadUrl") or ""),
        )
        _update_local_artifact_record(refreshed_record)
        _emit_progress(
            progress_callback,
            feature=feature,
            artifact_id=str(refreshed_record["id"]),
            stage="ready",
            message_key=f'Python package "{distribution_name}" is ready.',
            percent=ready_percent,
        )
        refreshed_records.append(refreshed_record)

    return refreshed_records


def _bundled_pip_package_dir() -> Path | None:
    candidates = [
        Path(sys.executable).resolve().parent / "_internal" / "pip",
    ]
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(str(meipass)) / "pip")
    return next((candidate for candidate in candidates if candidate.is_dir()), None)


def _run_bundled_pip_install(install_args: list[str]) -> int:
    pip_dir = _bundled_pip_package_dir()
    if pip_dir is None:
        raise RuntimeError("Bundled pip runtime is not available on disk.")

    # Keep this stdlib module bundled; pip imports it dynamically at runtime.
    __import__("logging.handlers")

    pip_parent_dir = str(pip_dir.parent)
    previous_argv = sys.argv[:]
    previous_path = sys.path[:]
    previous_modules = {
        name: module
        for name, module in list(sys.modules.items())
        if name == "pip" or name.startswith("pip.")
    }
    try:
        for name in previous_modules:
            sys.modules.pop(name, None)
        sys.path.insert(0, pip_parent_dir)
        sys.argv = ["pip", *install_args]
        try:
            runpy.run_path(str(pip_dir / "__main__.py"), run_name="__main__")
        except SystemExit as exc:
            code = exc.code
            if isinstance(code, int):
                return code
            return 0 if code in (None, "") else 1
        return 0
    finally:
        sys.argv = previous_argv
        sys.path[:] = previous_path
        for name in list(sys.modules):
            if name == "pip" or name.startswith("pip."):
                sys.modules.pop(name, None)
        sys.modules.update(previous_modules)


def _run_pip_install(install_args: list[str]) -> int:
    pip_dir = _bundled_pip_package_dir()
    if pip_dir is not None:
        return _run_bundled_pip_install(install_args)

    try:
        from pip._internal.cli.main import main as pip_main
    except ImportError as exc:
        raise RuntimeError(
            "Bundled pip runtime is not available. Rebuild the app bundle with pip support."
        ) from exc
    return pip_main(install_args)


def build_release_manifest(default_model: str = _DEFAULT_MODEL) -> dict[str, Any]:
    ffmpeg_version = _FFMPEG_RUNTIME_VERSION
    ffmpeg_path = _ffmpeg_target_path(ffmpeg_version)
    model_path = _model_target_path(default_model)
    return {
        "version": 1,
        "artifacts": [
            _artifact_record(
                "ffmpeg",
                "binary",
                ffmpeg_version,
                _resolve_ffmpeg_download_url(),
                ffmpeg_path,
            ),
            *_stt_package_artifacts(),
            _artifact_record(
                f"whisper-model:{default_model}",
                "model",
                default_model,
                _resolve_whisper_model_url(default_model),
                model_path,
            ),
        ],
        "features": {
            "startup": [],
            "render": ["ffmpeg"],
            "stt-core": [
                "ffmpeg",
                "python-package:torch",
                "python-package:openai-whisper",
            ],
            "stt": [
                "ffmpeg",
                "python-package:torch",
                "python-package:openai-whisper",
            ],
        },
    }


def _get_local_manifest() -> dict[str, Any]:
    manifest = _read_json(Path(RUNTIME_MANIFEST_PATH))
    if not isinstance(manifest, dict):
        return {"artifacts": {}}
    artifacts = manifest.get("artifacts")
    if not isinstance(artifacts, dict):
        manifest["artifacts"] = {}
    return manifest


def _save_local_manifest(manifest: dict[str, Any]) -> None:
    _write_json(Path(RUNTIME_MANIFEST_PATH), manifest)


def _update_local_artifact_record(record: dict[str, Any]) -> None:
    local_manifest = _get_local_manifest()
    artifacts = local_manifest.setdefault("artifacts", {})
    if isinstance(artifacts, dict):
        artifacts[record["id"]] = record
    _save_local_manifest(local_manifest)


def _is_valid_artifact(record: dict[str, Any]) -> bool:
    if record.get("kind") == "python-package":
        return _is_valid_python_package(record)
    installed_path = Path(str(record.get("installedPath", "")))
    if not installed_path.exists() or not installed_path.is_file():
        return False
    expected_sha256 = str(record.get("sha256", "")).strip()
    if expected_sha256:
        try:
            return _sha256_for_file(installed_path) == expected_sha256
        except OSError:
            return False
    return True


def _is_valid_python_package(record: dict[str, Any]) -> bool:
    if _use_environment_python_packages():
        return _python_package_available(record)

    marker_path = Path(str(record.get("installedPath", "")))
    if not marker_path.exists() or not marker_path.is_file():
        return False

    return _python_package_available(record)


def _python_package_available(record: dict[str, Any]) -> bool:
    _activate_runtime_packages()
    import_name = str(
        record.get("importName") or record.get("distributionName") or ""
    ).strip()
    if not import_name or importlib.util.find_spec(import_name) is None:
        return False

    expected_version = str(record.get("version", "")).strip()
    distribution_name = str(record.get("distributionName", "")).strip()
    if expected_version and distribution_name:
        installed_version = _distribution_version(distribution_name)
        if installed_version and installed_version != expected_version:
            return False

    return True


def _emit_progress(
    callback: RuntimeProgressCallback | None,
    *,
    feature: str,
    artifact_id: str,
    stage: str,
    message_key: str,
    percent: int,
    message_params: dict[str, Any] | None = None,
    downloaded_bytes: int | None = None,
    total_bytes: int | None = None,
) -> None:
    if callback is None:
        return
    payload: dict[str, Any] = {
        "feature": feature,
        "artifactId": artifact_id,
        "stage": stage,
        "message": message_key,
        "messageKey": message_key,
        "percent": max(0, min(percent, 100)),
    }
    if message_params:
        payload["messageParams"] = message_params
    if downloaded_bytes is not None:
        payload["downloadedBytes"] = downloaded_bytes
    if total_bytes is not None:
        payload["totalBytes"] = total_bytes
    callback(payload)


def _check_cancel(cancel_event: Any) -> None:
    if cancel_event is not None and getattr(cancel_event, "is_set", lambda: False)():
        raise RuntimeError("Runtime preparation was cancelled.")


def _activate_ffmpeg(binary_path: Path) -> None:
    binary_dir = str(binary_path.parent)
    os.environ["IMAGEIO_FFMPEG_EXE"] = str(binary_path)
    current_path = os.environ.get("PATH", "")
    path_entries = current_path.split(os.pathsep) if current_path else []
    if binary_dir not in path_entries:
        os.environ["PATH"] = (
            binary_dir + os.pathsep + current_path if current_path else binary_dir
        )


def prime_ffmpeg_environment() -> Path:
    binary_path = _ffmpeg_target_path(_FFMPEG_RUNTIME_VERSION)
    if not os.environ.get("IMAGEIO_FFMPEG_EXE"):
        _activate_ffmpeg(binary_path)
    return binary_path


def _ffmpeg_binary_is_usable(binary_path: Path) -> bool:
    try:
        result = subprocess.run(
            [str(binary_path), "-version"],
            capture_output=True,
            text=False,
            check=False,
            **_windows_subprocess_no_window_kwargs(),
        )
    except OSError:
        return False
    return result.returncode == 0


def _download_file(
    *,
    url: str,
    destination: Path,
    progress_callback: RuntimeProgressCallback | None,
    cancel_event: Any,
    feature: str,
    artifact_id: str,
    stage: str,
    message_key: str,
    start_percent: int,
    end_percent: int,
) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "EasyVideoStudio/0.1.0 runtime-bootstrap",
        },
    )
    try:
        with (
            urllib.request.urlopen(request) as response,
            destination.open("wb") as file,
        ):
            total_bytes_header = response.headers.get("Content-Length")
            total_bytes = (
                int(total_bytes_header)
                if total_bytes_header and total_bytes_header.isdigit()
                else None
            )
            downloaded_bytes = 0
            _emit_progress(
                progress_callback,
                feature=feature,
                artifact_id=artifact_id,
                stage=stage,
                message_key=message_key,
                percent=start_percent,
                downloaded_bytes=downloaded_bytes,
                total_bytes=total_bytes,
            )
            while True:
                _check_cancel(cancel_event)
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                file.write(chunk)
                downloaded_bytes += len(chunk)
                percent = start_percent
                if total_bytes and total_bytes > 0:
                    progress_ratio = min(downloaded_bytes / total_bytes, 1.0)
                    percent = start_percent + int(
                        (end_percent - start_percent) * progress_ratio
                    )
                _emit_progress(
                    progress_callback,
                    feature=feature,
                    artifact_id=artifact_id,
                    stage=stage,
                    message_key=message_key,
                    percent=percent,
                    downloaded_bytes=downloaded_bytes,
                    total_bytes=total_bytes,
                )
    except urllib.error.URLError as exc:
        raise RuntimeError("Runtime preparation failed.") from exc


def _extract_ffmpeg_archive(
    archive_path: Path,
    target_dir: Path,
    *,
    progress_callback: RuntimeProgressCallback | None,
    cancel_event: Any,
    feature: str,
    artifact_id: str,
) -> Path:
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id=artifact_id,
        stage="extracting",
        message_key="Extracting FFmpeg runtime...",
        percent=90,
    )
    with zipfile.ZipFile(archive_path, mode="r") as zip_file:
        zip_file.extractall(target_dir.parent)
    binary_path = target_dir / _ffmpeg_binary_name()
    if not binary_path.exists():
        raise FileNotFoundError("FFmpeg executable could not be extracted.")
    _check_cancel(cancel_event)
    return binary_path


def ensure_stt_packages(
    progress_callback: RuntimeProgressCallback | None = None,
    cancel_event: Any = None,
    feature: str = "stt",
) -> list[dict[str, Any]]:
    return _install_python_packages(
        _stt_package_artifacts(),
        progress_callback=progress_callback,
        cancel_event=cancel_event,
        feature=feature,
        verifying_message="Verifying Python runtime packages...",
        installing_message="Installing speech runtime packages...",
        verifying_percent=30,
        installing_percent=45,
        ready_percent=65,
    )


def ensure_ffmpeg(
    progress_callback: RuntimeProgressCallback | None = None,
    cancel_event: Any = None,
    feature: str = "render",
) -> str:
    artifact_version = _FFMPEG_RUNTIME_VERSION
    target_path = _ffmpeg_target_path(artifact_version)
    target_path.parent.mkdir(parents=True, exist_ok=True)

    local_manifest = _get_local_manifest()
    artifacts = local_manifest.get("artifacts", {})
    local_record = artifacts.get("ffmpeg") if isinstance(artifacts, dict) else None
    if isinstance(local_record, dict) and _is_valid_artifact(local_record):
        installed_path = Path(str(local_record.get("installedPath", "")))
        if _ffmpeg_binary_is_usable(installed_path):
            _activate_ffmpeg(installed_path)
            _emit_progress(
                progress_callback,
                feature=feature,
                artifact_id="ffmpeg",
                stage="ready",
                message_key="FFmpeg runtime is ready.",
                percent=100,
            )
            return str(installed_path)

    _check_cancel(cancel_event)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id="ffmpeg",
        stage="verifying",
        message_key="Verifying FFmpeg runtime...",
        percent=5,
    )

    _check_cancel(cancel_event)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id="ffmpeg",
        stage="downloading",
        message_key="Downloading FFmpeg runtime...",
        percent=20,
    )
    ffmpeg_url = _resolve_ffmpeg_download_url()
    if not ffmpeg_url:
        raise RuntimeError(f"Unsupported platform for FFmpeg runtime: {sys.platform}")

    os.environ.pop("IMAGEIO_FFMPEG_EXE", None)
    archive_path = target_path.parent / "ffmpeg-runtime.zip"
    shutil.rmtree(target_path.parent, ignore_errors=True)
    target_path.parent.mkdir(parents=True, exist_ok=True)
    _download_file(
        url=ffmpeg_url,
        destination=archive_path,
        progress_callback=progress_callback,
        cancel_event=cancel_event,
        feature=feature,
        artifact_id="ffmpeg",
        stage="downloading",
        message_key="Downloading FFmpeg runtime...",
        start_percent=20,
        end_percent=85,
    )
    extracted_binary = _extract_ffmpeg_archive(
        archive_path,
        target_path.parent,
        progress_callback=progress_callback,
        cancel_event=cancel_event,
        feature=feature,
        artifact_id="ffmpeg",
    )
    if extracted_binary.resolve() != target_path.resolve():
        shutil.copy2(extracted_binary, target_path)
    try:
        archive_path.unlink()
    except OSError:
        pass
    target_path.chmod(target_path.stat().st_mode | stat.S_IEXEC)
    if not _ffmpeg_binary_is_usable(target_path):
        raise RuntimeError("Downloaded FFmpeg runtime is invalid.")

    record = _artifact_record(
        "ffmpeg",
        "binary",
        artifact_version,
        ffmpeg_url,
        target_path,
    )
    _update_local_artifact_record(record)
    _activate_ffmpeg(target_path)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id="ffmpeg",
        stage="ready",
        message_key="FFmpeg runtime is ready.",
        percent=100,
    )
    return str(target_path)


def ensure_stt_model(
    model_name: str = _DEFAULT_MODEL,
    progress_callback: RuntimeProgressCallback | None = None,
    cancel_event: Any = None,
    feature: str = "stt",
) -> str:
    ensure_stt_packages(
        progress_callback=progress_callback,
        cancel_event=cancel_event,
        feature=feature,
    )

    try:
        import whisper
    except ImportError as exc:
        raise RuntimeError(
            "Whisper is not installed. Install 'openai-whisper' to enable STT."
        ) from exc

    target_path = _model_target_path(model_name)
    target_path.parent.mkdir(parents=True, exist_ok=True)
    artifact_id = f"whisper-model:{model_name}"
    local_manifest = _get_local_manifest()
    artifacts = local_manifest.get("artifacts", {})
    local_record = artifacts.get(artifact_id) if isinstance(artifacts, dict) else None
    if isinstance(local_record, dict) and _is_valid_artifact(local_record):
        _emit_progress(
            progress_callback,
            feature=feature,
            artifact_id=artifact_id,
            stage="ready",
            message_key='STT model "{{model}}" is ready.',
            message_params={"model": model_name},
            percent=100,
        )
        return str(Path(str(local_record.get("installedPath", target_path))))

    _check_cancel(cancel_event)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id=artifact_id,
        stage="verifying",
        message_key='Verifying STT model "{{model}}"...',
        message_params={"model": model_name},
        percent=55,
    )

    model_url = _resolve_whisper_model_url(model_name)
    if not model_url:
        raise RuntimeError(f"Unsupported Whisper model: {model_name}")

    _check_cancel(cancel_event)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id=artifact_id,
        stage="downloading",
        message_key='Downloading STT model "{{model}}"...',
        message_params={"model": model_name},
        percent=70,
    )
    try:
        downloaded_path = whisper._download(model_url, str(target_path.parent), False)
    except urllib.error.URLError as exc:
        raise RuntimeError("Runtime preparation failed.") from exc
    downloaded_model_path = Path(str(downloaded_path))
    if downloaded_model_path.resolve() != target_path.resolve():
        shutil.copy2(downloaded_model_path, target_path)

    record = _artifact_record(
        artifact_id,
        "model",
        model_name,
        model_url,
        target_path,
    )
    _update_local_artifact_record(record)
    _emit_progress(
        progress_callback,
        feature=feature,
        artifact_id=artifact_id,
        stage="ready",
        message_key='STT model "{{model}}" is ready.',
        message_params={"model": model_name},
        percent=100,
    )
    return str(target_path)


def ensure_feature_ready(
    feature: str,
    model_name: str = _DEFAULT_MODEL,
    progress_callback: RuntimeProgressCallback | None = None,
    cancel_event: Any = None,
) -> dict[str, Any]:
    if feature not in {"startup", "render", "stt-core", "stt"}:
        raise ValueError(f"Unsupported runtime feature: {feature}")

    Path(RUNTIME_DIR).mkdir(parents=True, exist_ok=True)
    artifacts: list[dict[str, Any]] = []
    if feature in {"render", "stt-core", "stt"}:
        ffmpeg_path = ensure_ffmpeg(progress_callback, cancel_event, feature=feature)
        artifacts.append(
            _artifact_record(
                "ffmpeg",
                "binary",
                _FFMPEG_RUNTIME_VERSION,
                _resolve_ffmpeg_download_url(),
                Path(ffmpeg_path),
            )
        )

    if feature in {"stt-core", "stt"}:
        artifacts.extend(
            ensure_stt_packages(
                progress_callback=progress_callback,
                cancel_event=cancel_event,
                feature=feature,
            )
        )
        if feature == "stt":
            model_path = ensure_stt_model(
                model_name,
                progress_callback,
                cancel_event,
                feature=feature,
            )
            artifacts.append(
                _artifact_record(
                    f"whisper-model:{model_name}",
                    "model",
                    model_name,
                    _resolve_whisper_model_url(model_name),
                    Path(model_path),
                )
            )

    return {
        "success": True,
        "feature": feature,
        "artifacts": artifacts,
    }


def get_ffmpeg_executable() -> str:
    return ensure_ffmpeg()


def get_runtime_status(model_name: str = _DEFAULT_MODEL) -> dict[str, Any]:
    release_manifest = _read_json(_runtime_manifest_template_path())
    if not release_manifest:
        release_manifest = build_release_manifest(model_name)
    local_manifest = _get_local_manifest()
    local_artifacts = local_manifest.get("artifacts", {})
    installed_artifacts: list[dict[str, Any]] = []
    for artifact in release_manifest.get("artifacts", []):
        if not isinstance(artifact, dict):
            continue
        artifact_id = str(artifact.get("id", "")).strip()
        local_record = (
            local_artifacts.get(artifact_id)
            if isinstance(local_artifacts, dict)
            else None
        )
        if (
            artifact.get("kind") == "python-package"
            and _use_environment_python_packages()
        ):
            installed = _python_package_available(artifact)
        else:
            installed = isinstance(local_record, dict) and _is_valid_artifact(
                local_record
            )
        installed_path = (
            str(local_record.get("installedPath"))
            if isinstance(local_record, dict) and local_record.get("installedPath")
            else artifact.get("installedPath")
        )
        installed_artifacts.append(
            {
                **artifact,
                "installed": installed,
                "installedPath": installed_path,
            }
        )

    feature_status: dict[str, Any] = {}
    for feature_name, artifact_ids in release_manifest.get("features", {}).items():
        resolved_ids = list(artifact_ids) if isinstance(artifact_ids, list) else []
        if feature_name == "stt":
            model_artifact_id = f"whisper-model:{model_name}"
            if model_artifact_id not in resolved_ids:
                resolved_ids.append(model_artifact_id)
        matching_artifacts = [
            artifact
            for artifact in installed_artifacts
            if artifact.get("id") in resolved_ids
        ]
        feature_status[feature_name] = {
            "ready": (
                True
                if not resolved_ids
                else bool(matching_artifacts)
                and all(
                    bool(artifact.get("installed")) for artifact in matching_artifacts
                )
            ),
            "artifactIds": resolved_ids,
        }

    return {
        "success": True,
        "data": {
            "artifacts": installed_artifacts,
            "features": feature_status,
            "defaultModel": model_name,
        },
    }
