# CLI Usage

This document describes how to run Easy Video Editor from command line.

## Command

```powershell
EasyVideoStudio.exe cli render --config-file="C:\Projects\Demo\project.json"
```

You can also pass a project folder:

```powershell
EasyVideoStudio.exe cli render --config-file="C:\Projects\Demo"
```

CLI will resolve `project.json` automatically when `--config-file` points to a directory.

## Parameters

- `--config-file` (required): path to `project.json` or its containing project folder.

## Render Config Resolution Order

CLI builds export config in this order:

1. Built-in defaults
2. Auto-derived values from project (`name`, `path`, `aspectRatio`)
3. `project.exportConfig` overrides (if present and valid)

## `exportConfig` in `project.json`

You can define export options directly in `project.json`:

```json
{
  "id": "proj-abc123",
  "name": "Demo Project",
  "path": "C:/Projects/demo",
  "aspectRatio": "9:16",
  "exportConfig": {
    "resolution": "1080x1920",
    "fileName": "demo-final",
    "outputDirectory": "C:/Projects/demo/exports",
    "codec": "h264",
    "format": "mp4",
    "fps": 30,
    "quality": "balanced",
    "audioBitrate": "192k",
    "includeAudio": true
  },
  "assets": [],
  "elements": []
}
```

### Supported `exportConfig` fields

- `resolution`: string (example: `1080x1920`)
- `fileName`: string
- `outputDirectory`: string
- `codec`: `h264`
- `format`: `mp4` | `mov`
- `fps`: `24` | `30` | `60`
- `quality`: `draft` | `balanced` | `high`
- `audioBitrate`: `128k` | `192k` | `320k`
- `includeAudio`: boolean

If a field is missing/invalid, CLI keeps fallback value.

## Project Payload Schema (for third-party builders)

Use this structure to build `project.json` correctly.

### Top-level

```json
{
  "id": "string",
  "name": "string",
  "path": "string (optional)",
  "script": "string (optional)",
  "aspectRatio": "string (optional, example: 9:16)",
  "exportConfig": {},
  "assets": [],
  "elements": [],
  "config": {
    "timelineTracks": [],
    "aiSeriesReferences": {}
  }
}
```

### `assets[]` schema

```json
{
  "id": "string (required)",
  "kind": "image | video | audio (required)",
  "name": "string (required)",
  "path": "string absolute/local path (required)",
  "createdAt": "string (optional)",
  "duration": "number (optional)",
  "sourceKey": "string (optional)"
}
```

### `elements[]` schema

```json
{
  "id": "string (required)",
  "type": "image | video | audio | caption | effect (required)",
  "subType": "voice | bgm | overlay | transition | visual-effect | null (optional)",
  "name": "string (optional)",
  "start": "number seconds (required)",
  "end": "number seconds, must be > start (required)",
  "trackId": "string (optional but recommended)",
  "trimStart": "number (optional)",
  "trimEnd": "number (optional)",
  "originalDuration": "number (optional)",
  "assetId": "string (optional, recommended for media)",
  "url": "string path/url (optional, recommended for media)",
  "text": "string (caption content, optional)",
  "volume": "number (audio/video, optional)",
  "transitionStart": {
    "type": "fadein | fadeout | fade | crossfade | cross-fade | slide",
    "duration": "number > 0"
  },
  "transitionEnd": {
    "type": "fadein | fadeout | fade | crossfade | cross-fade | slide",
    "duration": "number > 0"
  },
  "effectType": "blackwhite | invert | mirror_x | mirror_y | gamma | painting | noise | shake | float | null",
  "params": {},
  "style": {},
  "audioConfig": {
    "fadeIn": "number (optional)",
    "fadeOut": "number (optional)"
  },
  "config": {
    "mute": "boolean (optional)"
  }
}
```

### `style` schema (inside element)

```json
{
  "layout": {
    "xPct": "number (required if layout used)",
    "yPct": "number (required if layout used)",
    "widthPct": "number (optional)",
    "heightPct": "number (optional)"
  },
  "position": "center | top | bottom | left | right | [x,y]",
  "size": "number | [w,h]",
  "opacity": "number",
  "color": "string",
  "fontSize": "number",
  "fontFamily": "string",
  "fontStyle": "normal | italic",
  "fontWeight": "number",
  "textAlign": "left | center | right",
  "textEffect": "full | word-by-word",
  "backgroundEnabled": "boolean",
  "backgroundColor": "string",
  "backgroundWrap": "boolean",
  "backgroundMode": "box | per-line",
  "backgroundPaddingX": "number",
  "backgroundPaddingY": "number",
  "backgroundRadius": "number",
  "strokeEnabled": "boolean",
  "strokeColor": "string",
  "strokeWidth": "number",
  "shadowEnabled": "boolean",
  "shadowColor": "string",
  "shadowBlur": "number",
  "shadowOffsetX": "number",
  "shadowOffsetY": "number"
}
```

### `config.timelineTracks[]` schema

```json
{
  "id": "string (required)",
  "kind": "visual | audio | caption | effect | null",
  "enabled": "boolean (optional, default true)"
}
```

### `config.aiSeriesReferences` schema

```json
{
  "sceneReferencesEnabled": "boolean",
  "characterReferencesEnabled": "boolean",
  "sceneReferences": [
    {
      "assetId": "string",
      "path": "string",
      "name": "string",
      "role": "scene"
    }
  ],
  "characterReferences": [
    {
      "assetId": "string",
      "path": "string",
      "name": "string",
      "role": "character",
      "characterName": "string (optional)"
    }
  ]
}
```

### `exportConfig` schema

```json
{
  "resolution": "string (example: 1080x1920)",
  "fileName": "string",
  "outputDirectory": "string",
  "codec": "h264",
  "format": "mp4 | mov",
  "fps": "24 | 30 | 60",
  "quality": "draft | balanced | high",
  "audioBitrate": "128k | 192k | 320k",
  "includeAudio": "boolean"
}
```

### Canonical full schema source

For JSON-Schema format (`$schema`, `$defs`, strict property listing), use:

- [project_schema.md](c:/Users/ADMIN/Desktop/Code/tiktok-tools/easy-video-editor/docs/project_schema.md)

## Fallback Behavior (when no valid override)

- `resolution` from `aspectRatio`:
  - `16:9` -> `1920x1080`
  - `1:1` -> `1080x1080`
  - `4:5` -> `1080x1350`
  - default -> `1080x1920`
- `fileName`: from project `name` (fallback: project file name)
- `outputDirectory`: from project `path` (fallback: folder of `project.json`)
- defaults:
  - `codec: h264`
  - `format: mp4`
  - `fps: 30`
  - `quality: balanced`
  - `audioBitrate: 192k`
  - `includeAudio: true`

## Exit Codes

- `0`: success
- `1`: failure

## Console Logs

- `[RUNTIME] ...` runtime/dependency progress
- `[RENDER] ...` rendering progress
- `[CLI] Render complete: <output_path>` success message
