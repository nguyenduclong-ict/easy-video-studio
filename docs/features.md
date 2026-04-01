# Easy Video Studio - Feature Status

> Updated: 2026-03-31
> Purpose: quick reference for user-facing capabilities that are implemented now

## 1. Core Desktop App

Implemented:

- desktop shell with `pywebview`
- React + TypeScript frontend
- Python bridge API for app, project, media, AI, render, and runtime flows
- localized backend-to-UI status messages for major async jobs

## 2. Project Management

Implemented:

- create project
- save and load project
- recent projects
- per-project asset storage
- shared library storage

## 3. Timeline Editing

Implemented:

- add media and caption elements to timeline
- move, resize, split, and delete clips
- marquee and multi-select support
- CapCut-style snap behavior for drag and trim
- element-level transitions with `transitionStart` and `transitionEnd`
- source trimming with `sourceStart` and `sourceEnd`

Current limitation:

- advanced transition presets and complex grouped editing are not complete

## 4. Preview And Inspector

Implemented:

- timeline preview with current time sync
- asset preview modal
- property inspector for core media settings
- caption style editing and bulk style update
- inspector editing for trim ranges

Current limitation:

- preview behavior is usable but not yet a frame-accurate playback engine for every edge case

## 5. Caption Workflow

Implemented:

- create captions from STT
- bulk edit caption style
- text color, font family, font size, text align
- background on or off
- background wrapping modes
- `full` and `word-by-word` text effect modes
- stable preview for `word-by-word` layout
- export selected captions to `.srt`

Current limitation:

- advanced token-level animation effects such as fade, slide, or pop per word are not implemented

## 6. AI And Audio Workflows

Implemented:

- TTS generation with Edge TTS
- STT transcription with Whisper
- AI image search and music search
- modal-based AI feature entry from the top app bar
- model selection for STT-based flows

Current limitation:

- result quality still depends on provider quality, API configuration, and external media sources

## 7. Export

Implemented:

- export MP4 through MoviePy
- render with captions, audio, and timeline content
- runtime preparation before export to ensure `ffmpeg` is available

Current limitation:

- renderer coverage is still partial compared with the long-term spec for effects and transitions

## 8. Runtime Preparation

Implemented:

- runtime status API
- lazy runtime preparation for `ffmpeg`
- lazy runtime preparation for Whisper model files
- blocking overlay with translated progress messages
- cancel support for runtime preparation jobs

Current limitation:

- no lazy-install yet for heavy Python packages such as `torch`
- no background resume manager across app restarts yet

## 9. Packaging

Implemented:

- `PyInstaller` `onedir` desktop bundle
- `Inno Setup` Windows installer
- versioned build metadata
- runtime manifest generation

Current limitation:

- release automation, code signing, and installer optimization are not complete
