# subX — Extract, Translate & Adjust Movie Subtitles

CLI tool for extracting subtitles from video files (`.mkv`, `.mp4`, etc.), converting VobSub (`.idx`/`.sub`) to `.srt`, translating `.srt` files cleanly without corrupting timestamps, shifting/rescaling timestamps, and batch-renaming subtitles.

## Prerequisites

Translation (`translate-subtitles`) and timestamp shifting (`adjust-timestamps`) work natively in Node.js with no extra system binaries required.

External tools are only needed for video extraction and VobSub OCR:

1. **mkvtoolnix** (`mkvextract`, `mkvmerge`, `mkvinfo`) — for `.mkv` subtitle extraction & track inspection
   https://mkvtoolnix.download/
2. **ffmpeg / ffprobe** *(optional)* — for `.mp4` and other video formats
3. **vobsub2srt** *(optional)* — only if subtitles are in VobSub (`.idx`/`.sub`) format
   https://github.com/ruediger/VobSub2SRT

Run `subx prerequisites` to check which tools are installed on your system.

## Installation

```bash
npm install
npm i . -g
```

After global installation, you can run `subx` in any movie directory.

## Commands

### Interactive End-to-End Pipeline
Inspect tracks, extract subtitles, convert VobSub if needed, translate, repair timestamps, and automatically replace original `.srt` files with translated subtitles:

```bash
subx run
# Or non-interactively:
subx run -t 2 -i en -o pl -p bing -y
```

After translation, `adjust-subtitles` runs automatically to repair timestamps and replace the original `.srt` files with the translated ones (failed translations leave their source files intact).

### Check Prerequisites

```bash
subx prerequisites
subx prerequisites --no-install
```

### Extract Subtitles

```bash
# List available subtitle tracks in the video
subx extract-subtitles --list

# Interactively pick a track
subx extract-subtitles --interactive

# Extract track 2 from all .mkv files
subx extract-subtitles --track 2

# Extract from .mp4 or another extension via ffmpeg
subx extract-subtitles --mp4
subx extract-subtitles --ext avi --track 0
```

### Convert VobSub to SRT

```bash
subx vobsub-to-srt
subx vobsub-to-srt --keep
```

### Translate Subtitles
Parses `.srt` files structurally and translates dialogue only, preserving original cue indices and timestamps intact. Supports `bing` (default), `google`, `deepl`, and `openai`-compatible providers:

```bash
# Default: en -> pl via Bing (outputs *.pl.srt)
subx translate-subtitles

# Specify languages and provider (accepts both 2-letter and 3-letter codes like en/eng, pl/pol)
subx translate-subtitles -i en -o de -p google

# Translate a single file or force overwrite existing output
subx translate-subtitles -f movie.srt --force

# Use DeepL or an OpenAI-compatible API
DEEPL_API_KEY=... subx translate-subtitles -i en -o pl -p deepl
OPENAI_API_KEY=... subx translate-subtitles -i en -o pl -p openai --model gpt-4o-mini
```

### Shift or Rescale Timestamps
Pure-JS timestamp shifting (supports positive/negative floats, milliseconds, framerate scaling, and dry-run previews):

```bash
# Shift all .srt files forward by 2.5 seconds
subx adjust-timestamps -s 2.5

# Shift backward by 1.25 seconds (preview first)
subx adjust-timestamps -s -1.25 --dry-run

# Rescale for framerate mismatch (e.g. 23.976 -> 25 fps)
subx adjust-timestamps --scale 1.0427
```

### Repair Subtitle Timestamps & Clean Up

```bash
# Repair mangled timestamps in translated files and rename/remove originals
subx adjust-subtitles

# Rename using [episode] placeholder
subx adjust-subtitles -n "Because of Our Love EP[episode]"

# Repair all .srt files in-place without deleting anything
subx adjust-subtitles --all
```

### Rename Subtitles

```bash
# Rename using a regex capture group
subx rename-subtitles -p ".*E(\d{2}).*"

# Rename .srt files in natural order to match video filenames in the directory
subx rename-subtitles --from-videos mkv --dry-run
subx rename-subtitles --from-videos mkv
```

## Development

```bash
npm test
npm run lint
npm run build
```

## License

[MIT](https://choosealicense.com/licenses/mit/)
