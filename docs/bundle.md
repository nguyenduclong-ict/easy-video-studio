# Easy Video Studio - Build And Bundle Notes

> Updated: 2026-03-31
> Scope: build pipeline, packaging strategy, runtime dependency loading

## 1. Current Release Model

The application now ships with a three-step release flow:

1. Build the frontend with Vite into `ui/dist`
2. Bundle the desktop app with `PyInstaller` in `onedir` mode
3. Package the app with `Inno Setup` into a Windows installer

The main release artifact is:

- `dist/installer/EasyVideoStudio-Setup-{version}.exe`

The desktop bundle generated before installer packaging is:

- `dist/app/EasyVideoStudio/`

This is intentionally not a `onefile` executable. The project now treats `PyInstaller onedir` as the canonical packaging target because it is easier to debug, easier to inspect, and works better with runtime-managed heavy dependencies.

## 2. Build Files

The current packaging flow is defined by these files:

- `scripts/build.py`: orchestrates build steps
- `PyInstaller.spec`: controls the desktop bundle
- `installer/EasyVideoStudio.iss`: creates the Windows installer
- `dist/runtime-manifest.json`: release-time runtime artifact manifest
- `dist/build-metadata.json`: build metadata used by the app and installer

## 3. Current Build Commands

Typical commands:

```bash
poetry run python scripts/build.py
poetry run python scripts/build.py --app-only
poetry run python scripts/build.py --installer-only
poetry run python scripts/build.py --web-only
```

Default behavior:

- build frontend
- generate runtime manifest
- generate build metadata
- build `PyInstaller` app bundle
- build Inno Setup installer

## 4. Runtime Dependency Strategy

The app now has a dedicated runtime dependency manager in `src/core/runtime.py`.

Runtime artifacts are cached outside the install directory:

- Windows: `%LOCALAPPDATA%/EasyVideoStudio/runtime/`
- Dev mode: `%LOCALAPPDATA%/EasyVideoStudio.dev/runtime/`

The runtime manager currently supports:

- `ffmpeg`
- Whisper STT model files

It does not yet lazy-install Python packages such as:

- `torch`
- `openai-whisper`

Those packages are still bundled in the Python environment used by the desktop app.

## 5. Runtime Manifest

The release manifest describes:

- `artifacts[]`
- `features`

Each artifact currently carries:

- `id`
- `kind`
- `version`
- `sha256`
- `size`
- `downloadUrl`
- `installedPath`

Feature mapping currently looks like:

- `render` -> `ffmpeg`
- `stt` -> `ffmpeg` + `whisper-model:{model}`

The app also maintains a local runtime manifest in the runtime cache directory to track installed artifacts and checksum validity.

## 6. FFmpeg Loading

`ffmpeg` is no longer treated as an implicit dependency hidden behind media code. The app now resolves it through the runtime manager before render or STT flows proceed.

Current behavior:

- verify whether a valid cached runtime binary already exists
- if missing, resolve the binary via `imageio_ffmpeg`
- copy it into the runtime cache
- activate it through environment variables and process `PATH`

This gives the app one place to manage `ffmpeg` readiness and future progress/error handling.

## 7. STT Model Loading

Whisper model files are no longer assumed to ship with the installer.

Current behavior:

- before STT work starts, the app checks the requested model in runtime cache
- if missing, it downloads the model into the runtime models directory
- the model is then reused on future runs

The default model used by the new runtime status flow is currently `small`, but the preparation API accepts an explicit model name.

## 8. Frontend Runtime UX

The frontend now listens to runtime preparation events and shows a blocking overlay while environment preparation is in progress.

Implemented event flow:

- `runtime-prepare-started`
- `runtime-prepare-progress`
- `runtime-prepare-completed`
- `runtime-prepare-failed`

Implemented UX pieces:

- progress percentage
- translated status message
- translated error handling
- cancel button

This overlay is used before:

- export video
- STT transcript extraction
- caption generation from audio

## 9. Inno Setup Packaging

The installer now uses `Inno Setup` and is configured for:

- per-user installation by default
- install path under `{localappdata}\Programs\EasyVideoStudio`
- optional desktop shortcut
- modern wizard UI
- `lzma2/ultra64` compression
- runtime cache directory creation under `{localappdata}\EasyVideoStudio\runtime`

The installer also includes version metadata derived from the app version.

## 10. Current Tradeoffs

Benefits of the current model:

- predictable Windows installer output
- app can start without pre-downloading all runtime assets
- `ffmpeg` and Whisper model management are now explicit
- runtime cache is separated from install directory

Current limitations:

- bundle size is still large because `torch` and `openai-whisper` are still part of the packaged Python app
- runtime preparation progress is functional, but not yet a full resumable download manager
- installer signing, auto-update, and CI release automation are not implemented yet

## 11. Recommended Next Steps

If installer size becomes the next priority, the next phase should focus on:

1. splitting `torch` and potentially `openai-whisper` out of the packaged app
2. extending the runtime bootstrapper to support Python package installation safely
3. adding CI-driven release artifacts and code signing
