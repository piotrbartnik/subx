const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const inquirer = require("inquirer");
const {
  execFileAsync,
  listFilesByExtension,
  replaceExtension,
} = require("../utils");

const inspectSubtitleTracks = async (videoFilePath) => {
  const ext = path.extname(videoFilePath).toLowerCase();

  if (ext === ".mkv") {
    try {
      const { stdout } = await execFileAsync("mkvmerge", ["-J", videoFilePath]);
      const data = JSON.parse(stdout);
      const tracks = (data.tracks || [])
        .filter((t) => t.type === "subtitles")
        .map((t) => ({
          id: t.id,
          codec: t.codec || "unknown",
          language: t.properties?.language || "und",
          name: t.properties?.track_name || "",
          isVobSub: /vobsub/i.test(t.codec || ""),
          tool: "mkvextract",
        }));
      return tracks;
    } catch {
      // Fall back to ffprobe if mkvmerge isn't available
    }
  }

  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_streams",
      "-select_streams",
      "s",
      videoFilePath,
    ]);
    const data = JSON.parse(stdout);
    return (data.streams || []).map((s, subIdx) => ({
      id: ext === ".mkv" ? s.index : subIdx,
      streamIndex: s.index,
      codec: s.codec_name || "unknown",
      language: s.tags?.language || "und",
      name: s.tags?.title || "",
      isVobSub: /dvd_subtitle|vobsub/i.test(s.codec_name || ""),
      tool: ext === ".mkv" ? "mkvextract" : "ffmpeg",
    }));
  } catch {
    return [];
  }
};

const formatTrackLabel = (t) => {
  const parts = [`Track ${t.id}`, t.language, t.codec];
  if (t.name) parts.push(`"${t.name}"`);
  if (t.isVobSub) parts.push("[VobSub]");
  return parts.join(" · ");
};

const extractSingleFile = async (filePath, track, options = {}) => {
  const ext = path.extname(filePath).toLowerCase();
  const useFfmpeg = Boolean(options.useFfmpeg) || ext !== ".mkv";
  const outputPath = replaceExtension(filePath, ".srt");

  if (!options.force && fs.existsSync(outputPath)) {
    console.log(
      chalk.gray(
        `  ↷ Skipping ${path.basename(filePath)} (${path.basename(outputPath)} already exists; use --force to overwrite)`
      )
    );
    return { status: "skipped", output: outputPath };
  }

  if (!useFfmpeg) {
    if (track === undefined || track === null || track === "") {
      throw new Error("Please specify a subtitle track, e.g. --track 2");
    }
    await execFileAsync("mkvextract", [
      "tracks",
      filePath,
      `${track}:${outputPath}`,
    ]);
  } else {
    const args = ["-y", "-i", filePath];
    if (options.explicitTrack && track !== undefined && track !== null) {
      args.push("-map", `0:s:${track}`);
    }
    args.push(outputPath);
    await execFileAsync("ffmpeg", args);
  }

  console.log(
    chalk.greenBright(
      `  ✔ Extracted subtitles for ${path.basename(filePath)} -> ${path.basename(outputPath)}`
    )
  );
  return { status: "extracted", output: outputPath };
};

const runExtraction = async (track, mpegOrOptions) => {
  const opts =
    typeof mpegOrOptions === "object" && mpegOrOptions !== null
      ? mpegOrOptions
      : { mp4: Boolean(mpegOrOptions) };

  const useMp4 = Boolean(opts.mp4 || opts.mpeg);
  const ext = (opts.ext || (useMp4 ? "mp4" : "mkv")).replace(/^\./, "");
  const dir = path.resolve(opts.dir || process.cwd());

  let files = [];
  if (opts.file) {
    const resolved = path.resolve(dir, opts.file);
    if (!fs.existsSync(resolved)) {
      throw new Error(`File not found: ${resolved}`);
    }
    files = [resolved];
  } else {
    const names = listFilesByExtension(dir, ext);
    files = names.map((name) => path.join(dir, name));
  }

  if (files.length === 0) {
    console.log(chalk.yellow(`No .${ext} files found in ${dir}.`));
    return { extracted: [], failed: [] };
  }

  if (opts.list) {
    const tracks = await inspectSubtitleTracks(files[0]);
    console.log(
      chalk.cyan(`\nSubtitle tracks in ${path.basename(files[0])}:`)
    );
    if (tracks.length === 0) {
      console.log(
        chalk.yellow(
          "  No subtitle tracks found (or mkvmerge/ffprobe is not installed)."
        )
      );
    } else {
      tracks.forEach((t) => console.log(`  - ${formatTrackLabel(t)}`));
    }
    return { tracks, extracted: [], failed: [] };
  }

  let selectedTrack = track;
  let explicitTrack = track !== undefined && track !== null && track !== "";

  if (opts.interactive) {
    const tracks = await inspectSubtitleTracks(files[0]);
    if (tracks.length === 0) {
      throw new Error(
        `Could not detect subtitle tracks in ${path.basename(files[0])}. Pass --track <number> manually.`
      );
    }
    const answer = await inquirer.prompt([
      {
        type: "list",
        name: "trackId",
        message: `Select subtitle track from ${path.basename(files[0])}:`,
        choices: tracks.map((t) => ({
          name: formatTrackLabel(t),
          value: t.id,
        })),
      },
    ]);
    selectedTrack = answer.trackId;
    explicitTrack = true;
  } else if (!explicitTrack && ext.toLowerCase() === "mkv") {
    selectedTrack = 2;
  }

  const summary = { extracted: [], skipped: [], failed: [] };
  console.log(
    chalk.cyan(
      `Extracting subtitles from ${files.length} .${ext} file(s)${explicitTrack || ext.toLowerCase() === "mkv" ? ` (track ${selectedTrack})` : ""}...`
    )
  );

  for (const filePath of files) {
    try {
      const result = await extractSingleFile(filePath, selectedTrack, {
        useFfmpeg: useMp4 || ext.toLowerCase() !== "mkv",
        explicitTrack,
        force: Boolean(opts.force),
      });
      if (result.status === "skipped") {
        summary.skipped.push(result.output);
      } else {
        summary.extracted.push(result.output);
      }
    } catch (err) {
      console.error(
        chalk.red(
          `  ✖ Failed to extract ${path.basename(filePath)}: ${err.stderr || err.message}`
        )
      );
      summary.failed.push({ file: filePath, error: err.message });
    }
  }

  return summary;
};

module.exports = {
  inspectSubtitleTracks,
  formatTrackLabel,
  extractSingleFile,
  runExtraction,
};
