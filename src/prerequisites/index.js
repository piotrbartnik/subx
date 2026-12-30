#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { checkPrerequisites } = require("./prerequisites.js");

const checkPrerequisitesRun = async () => {
  program.option(
    "--no-install",
    "Only report tool availability without prompting to install"
  );

  program.parse();
  const opts = program.opts();

  try {
    await checkPrerequisites({ noInstall: !opts.install });
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

checkPrerequisitesRun();
