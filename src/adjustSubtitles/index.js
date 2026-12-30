#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { adjustAllSubtitles } = require("./adjustSubtitles");

const adjustAllSubtitlesRun = async () => {
  program
    .option(
      "-n, --name <string>",
      'Custom subtitle name. Can be used with [episode] keyword. Example: subx adjust-subtitles -n "Because of Our Love EP[episode]"'
    )
    .option(
      "-l, --lang <string>",
      "Target language suffix to match (e.g. pl, pol, de). Defaults to matching translated .<lang>.srt/.pol.srt files"
    )
    .option("-a, --all", "Repair timestamps in-place across all .srt files", false)
    .option("-f, --file <path>", "Adjust a single .srt file")
    .option("-d, --dir <path>", "Directory containing .srt files")
    .option(
      "-k, --keep-original",
      "Keep the original translated .<lang>.srt file instead of deleting it",
      false
    );

  program.parse();
  const opts = program.opts();

  try {
    const summary = await adjustAllSubtitles(opts.name, {
      lang: opts.lang,
      all: opts.all,
      file: opts.file,
      dir: opts.dir,
      keepOriginal: opts.keepOriginal,
    });
    if (summary.failed.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

adjustAllSubtitlesRun();
