#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { renameAllSubtitles } = require("./renameAllSrt");

const renameAllSubtitlesRun = async () => {
  program
    .option(
      "-p, --file-pattern <string>",
      'Regex pattern to extract new name (capture group 1). Example: subx rename-subtitles -p ".*E(\\d{2}).*"'
    )
    .option(
      "--from-videos [ext]",
      "Match and rename .srt files in natural order to video files (default ext: mkv)"
    )
    .option("-d, --dir <path>", "Directory containing subtitle files")
    .option("--dry-run", "Preview renames without modifying files", false)
    .option("--force", "Overwrite target file if it already exists", false);

  program.parse();
  const opts = program.opts();

  try {
    const summary = await renameAllSubtitles(opts.filePattern, {
      fromVideos: opts.fromVideos,
      dir: opts.dir,
      dryRun: opts.dryRun,
      force: opts.force,
    });
    if (summary.failed.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

renameAllSubtitlesRun();
