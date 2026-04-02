# Easy Video Studio

> Simple and free

Easy Video Studio is an open-source desktop app for short-form video editing, built around a local-first workflow, an intuitive timeline, and AI-assisted tools for content creation, captions, voice generation, and MP4 export.

![Easy Video Studio screenshot](docs/assets/image.png)

## Key Features

- Create, save, and open video projects directly on desktop.
- Manage media with per-project storage and a shared library.
- Edit on a timeline with drag and drop, trim, split, snap, transitions, and multi-select.
- Preview video content live while editing.
- Generate captions with STT, bulk-edit caption styles, and export `.srt`.
- Generate voice with TTS, and search for images and background music through built-in AI workflows.
- Export MP4 videos with captions, audio, and media compositing.
- Prepare runtime dependencies such as `ffmpeg` and Whisper models on demand.

## Technology Stack

### Desktop App

- `pywebview` for the desktop shell.
- Python `3.10+` for the backend and bridge API.
- React 19 + TypeScript + Vite for the user interface.

### Video and AI

- `MoviePy` + `FFmpeg` for rendering and export.
- `Edge TTS` for text-to-speech.
- `Whisper` + `torch` for speech-to-text.
- `pydantic` for internal data models and validation.

### UI and State Management

- Tailwind CSS for styling.
- Zustand for frontend state management.
- i18n support with `vi` and `en`.

### Build and Release

- `PyInstaller` for desktop packaging.
- `Inno Setup` for the Windows installer.

## Architecture Overview

The app follows a React frontend plus Python backend architecture connected through a bridge API. The frontend handles the timeline, preview, inspector, and AI modals, while the backend manages projects, media, TTS/STT, runtime preparation, and the video rendering pipeline.

## Open Source

Easy Video Studio is an open-source project. The source code is released under the **MIT License**, allowing you to use, modify, distribute, and integrate it into other projects under the terms of the license.

See [LICENSE](LICENSE) for details.

## Current Status

The current version focuses on a desktop editor for short-form video, caption workflows, AI-assisted media workflows, and MP4 export. More advanced features such as richer transitions and effects, renderer improvements, and release automation are still being refined.
