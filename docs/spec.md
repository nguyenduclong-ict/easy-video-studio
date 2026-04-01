# Easy Video Studio - Current Technical Spec

> Version: 0.1.0
> Updated: 2026-03-31
> Purpose: describe the application as it exists in the codebase today

## 1. Overview

Easy Video Studio is a desktop application for AI-assisted short-form video editing. The current architecture is:

- desktop shell: `pywebview`
- frontend: React + TypeScript + Vite
- backend: Python
- render pipeline: MoviePy + FFmpeg
- speech tools: Edge TTS + Whisper STT

The app supports creating and editing projects, managing local media assets, generating or extracting audio/text with AI-assisted workflows, and exporting MP4 output.

## 2. Runtime Stack

### Frontend

- React 19
- TypeScript
- Vite
- Tailwind CSS

### Backend

- Python `>=3.10,<3.13`
- `pywebview`
- `moviepy`
- `edge-tts`
- `openai-whisper`
- `torch`
- `pydantic`
- `imageio-ffmpeg`
- `static-ffmpeg`

### Packaging

- `PyInstaller`
- `Inno Setup`

## 3. Main Application Areas

### Project Area

The app supports:

- creating projects
- loading and saving project state
- storing recent projects
- storing project-local imported assets

### Timeline Area

The timeline supports:

- image, video, audio, and caption elements
- moving, resizing, splitting, and deleting clips
- source trimming
- snapping for drag and trim operations
- element-level transitions

### AI Area

The AI entry point is exposed from the app bar and currently includes:

- TTS
- STT transcription
- caption generation from media
- image search
- background music search

### Export Area

The export pipeline currently supports:

- MP4 export
- caption rendering
- media compositing
- runtime preparation before export starts

## 4. Runtime Dependency Model

The app now separates install-time files from runtime-cached heavy artifacts.

Runtime cache location:

- production: `%LOCALAPPDATA%/EasyVideoStudio/runtime`
- development: `%LOCALAPPDATA%/EasyVideoStudio.dev/runtime`

Subdirectories:

- `artifacts/`
- `models/`

Runtime state file:

- `manifest.json`

Currently managed runtime artifacts:

- `ffmpeg`
- Whisper model files

Currently not runtime-managed:

- `torch`
- `openai-whisper`

These are still part of the Python bundle/environment.

## 5. Bridge API Surface

The Python bridge in `src/api/bridge.py` exposes the app to the frontend.

Important groups currently present:

- window controls
- project lifecycle
- asset import and file dialogs
- project assets and library assets
- TTS and STT
- export/render
- AI search flows
- runtime status and preparation APIs

The runtime-specific bridge methods now include:

- `get_runtime_status()`
- `prepare_runtime(feature, model_name)`
- `cancel_runtime_prepare(job_id)`

The frontend listens to these runtime preparation events:

- `runtime-prepare-started`
- `runtime-prepare-progress`
- `runtime-prepare-completed`
- `runtime-prepare-failed`

## 6. Build And Release Outputs

### Build Script

`scripts/build.py` is now the release entry point.

It can:

- build frontend assets
- write runtime manifest
- write build metadata
- build the desktop bundle
- build the installer

### Bundle Output

The desktop bundle is generated at:

- `dist/app/EasyVideoStudio/`

### Installer Output

The Windows installer is generated at:

- `dist/installer/EasyVideoStudio-Setup-{version}.exe`

### Metadata

Release metadata files:

- `dist/runtime-manifest.json`
- `dist/build-metadata.json`

## 7. Packaging Strategy

The current packaging strategy is:

- use `PyInstaller` in `onedir` mode
- package the result with `Inno Setup`
- keep runtime cache outside the installation directory
- prepare runtime dependencies on demand when users trigger supported features

This means:

- the installer remains the main user-facing deliverable
- the app can start without preloading every optional runtime artifact
- runtime dependencies can evolve separately from the install directory

## 8. Current Limitations

- installer size is still large because Python-heavy dependencies remain bundled
- advanced renderer features are incomplete
- runtime preparation does not yet install heavy Python packages on demand
- no auto-update or signing flow is implemented
- the installer path is currently Windows-specific

## 9. Current Repository Structure

```text
easy-video-editor/
|-- docs/
|   |-- bundle.md
|   |-- features.md
|   |-- progress.md
|   `-- spec.md
|-- installer/
|   `-- EasyVideoStudio.iss
|-- scripts/
|   |-- build.py
|   `-- dev.py
|-- src/
|   |-- api/
|   |   |-- bridge.py
|   |   |-- render/
|   |   |-- stt.py
|   |   `-- tts.py
|   |-- core/
|   |   |-- env.py
|   |   `-- runtime.py
|   |-- resources/
|   `-- utils/
|       `-- app_metadata.py
|-- ui/
|   |-- dist/
|   `-- src/
`-- PyInstaller.spec
```
