#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { runExtraction } = require("./extractSubtitles");

const extractSubtitlesRun = async () => {
  program
    .option(
      "-t, --track <number>",
      "Track ID of subtitle in video file (defaults to 2 for mkv). Example: subx extract-subtitles -t 5"
    )
    .option(
      "-e, --ext <extension>",
      "Video file extension to process (e.g. mkv, mp4, avi). Defaults to mkv"
    )
    .option("-m, --mp4", "Extract from .mp4 files using ffmpeg", false)
    .option("--mpeg", "Alias for --mp4 (extract from .mp4 using ffmpeg)", false)
    .option("-f, --file <path>", "Extract subtitles from a single video file")
    .option("-d, --dir <path>", "Directory containing video files")
    .option(
      "-l, --list",
      "List available subtitle tracks instead of extracting",
      false
    )
    .option(
      "-I, --interactive",
      "Interactively pick which subtitle track to extract",
      false
    )
    .option("--force", "Re-extract even if matching .srt already exists", false);

  program.parse();
  const opts = program.opts();

  try {
    const summary = await runExtraction(opts.track, {
      ext: opts.ext,
      mp4: opts.mp4,
      mpeg: opts.mpeg,
      file: opts.file,
      dir: opts.dir,
      list: opts.list,
      interactive: opts.interactive,
      force: opts.force,
    });

    if (summary.failed && summary.failed.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

extractSubtitlesRun();
