const { spawn } = require("child_process");
const chalk = require("chalk");
const inquirer = require("inquirer");
const { commandExists } = require("../utils");

const NEEDED_SOFTWARE = [
  {
    binary: "mkvextract",
    purpose: "Extract subtitles from .mkv files",
    aptPackage: "mkvtoolnix",
    optional: false,
  },
  {
    binary: "mkvmerge",
    purpose: "Inspect subtitle tracks in .mkv files",
    aptPackage: "mkvtoolnix",
    optional: true,
  },
  {
    binary: "mkvinfo",
    purpose: "Inspect .mkv container details",
    aptPackage: "mkvtoolnix",
    optional: true,
  },
  {
    binary: "ffmpeg",
    purpose: "Extract subtitles from .mp4 and other video formats",
    aptPackage: "ffmpeg",
    optional: true,
  },
  {
    binary: "ffprobe",
    purpose: "Inspect subtitle streams in non-MKV videos",
    aptPackage: "ffmpeg",
    optional: true,
  },
  {
    binary: "vobsub2srt",
    purpose: "Convert VobSub (.idx/.sub) image subtitles to .srt",
    snapPackage: "vobsub2srt",
    optional: true,
  },
];

const runInstall = (cmd, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
  });

const checkPrerequisites = async (options = {}) => {
  const results = [];
  const missingAptPackages = new Set();
  const missingSnapPackages = new Set();

  console.log(chalk.cyan("\nChecking external tools used by subx:\n"));

  for (const item of NEEDED_SOFTWARE) {
    const installed = await commandExists(item.binary);
    results.push({ ...item, installed });

    const tag = item.optional ? chalk.gray("(optional)") : chalk.yellow("(core)");
    if (installed) {
      console.log(
        `  ${chalk.green("✔")} ${chalk.bold(item.binary)} ${tag} — ${item.purpose}`
      );
    } else {
      console.log(
        `  ${chalk.red("✖")} ${chalk.bold(item.binary)} ${tag} — ${item.purpose}`
      );
      if (item.aptPackage) missingAptPackages.add(item.aptPackage);
      if (item.snapPackage) missingSnapPackages.add(item.snapPackage);
    }
  }

  console.log(
    chalk.gray(
      "\nNote: Translation and timestamp shifting run natively in Node.js (no external trans or srt binary required).\n"
    )
  );

  if (options.noInstall || process.platform !== "linux") {
    return results;
  }

  for (const pkg of missingAptPackages) {
    const { install } = await inquirer.prompt([
      {
        type: "confirm",
        name: "install",
        message: `Install missing package "${pkg}" via apt-get?`,
        default: false,
      },
    ]);
    if (install) {
      await runInstall("sudo", ["apt-get", "install", "-y", pkg]);
    }
  }

  for (const snapPkg of missingSnapPackages) {
    const { install } = await inquirer.prompt([
      {
        type: "confirm",
        name: "install",
        message: `Install optional package "${snapPkg}" via snap?`,
        default: false,
      },
    ]);
    if (install) {
      await runInstall("sudo", ["snap", "install", snapPkg]);
    }
  }

  return results;
};

module.exports = { checkPrerequisites, NEEDED_SOFTWARE };
