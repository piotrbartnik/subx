#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { adjustAllTimestamps } = require("./adjustTimestamps");

const adjustAllTimestampsRun = async () => {
  program
    .option(
      "-s, --seconds <number>",
      "Offset in seconds (positive or negative float, e.g. 2.5 or -1.25)"
    )
    .option("--ms <number>", "Offset in milliseconds (can be combined with --seconds)")
    .option(
      "--scale <number>",
      "Optional framerate stretch factor (e.g. 1.0427 for 23.976 -> 25 fps)"
    )
    .option("-f, --file <path>", "Adjust a single .srt file")
    .option("-d, --dir <path>", "Directory containing .srt files")
    .option("--dry-run", "Preview shifted timestamps without modifying files", false);

  program.parse();
  const opts = program.opts();

  try {
    const summary = await adjustAllTimestamps(opts.seconds, {
      ms: opts.ms,
      scale: opts.scale,
      file: opts.file,
      dir: opts.dir,
      dryRun: opts.dryRun,
    });
    if (summary.failed.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

adjustAllTimestampsRun();
