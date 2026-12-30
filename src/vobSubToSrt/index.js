#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { convertAllToSrt } = require("./vobSubToSrt.js");

const convertAllToSrtRun = async () => {
  program
    .option("-d, --dir <path>", "Directory containing .idx/.sub files")
    .option("-k, --keep", "Keep original .idx and .sub files after conversion", false);

  program.parse();
  const opts = program.opts();

  try {
    const summary = await convertAllToSrt({
      dir: opts.dir,
      keep: opts.keep,
    });
    if (summary.failed.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

convertAllToSrtRun();
