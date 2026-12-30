const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const { execFileAsync, listFilesByExtension } = require("../utils");

const convertSingleFileFromVobSubToSrt = async (baseFilePath, options = {}) => {
  const dir = path.dirname(baseFilePath);
  const baseName = path.basename(baseFilePath);

  await execFileAsync("vobsub2srt", [baseName], { cwd: dir });
  console.log(
    chalk.greenBright(`  ✔ Created ${baseName}.srt from VobSub`)
  );

  if (!options.keep) {
    for (const ext of [".idx", ".sub"]) {
      const artifact = `${baseFilePath}${ext}`;
      if (fs.existsSync(artifact)) {
        await fs.promises.unlink(artifact);
        console.log(chalk.cyan(`    removed ${baseName}${ext}`));
      }
    }
  }

  return `${baseFilePath}.srt`;
};

const convertAllToSrt = async (options = {}) => {
  const dir = path.resolve(options.dir || process.cwd());
  const idxFiles = listFilesByExtension(dir, "idx");

  let basePaths = idxFiles.map((f) =>
    path.join(dir, path.basename(f, path.extname(f)))
  );

  // Backwards-compatible fallback if only .mkv names exist in a test/mock scenario
  if (basePaths.length === 0 && options.fallbackToMkv) {
    const mkvFiles = listFilesByExtension(dir, "mkv");
    basePaths = mkvFiles.map((f) =>
      path.join(dir, path.basename(f, path.extname(f)))
    );
  }

  const summary = { converted: [], failed: [] };

  if (basePaths.length === 0) {
    console.log(chalk.yellow(`No .idx VobSub files found in ${dir}.`));
    return summary;
  }

  console.log(
    chalk.cyan(`Found ${basePaths.length} VobSub file(s) to convert to .srt...`)
  );

  for (const basePath of basePaths) {
    try {
      const srtPath = await convertSingleFileFromVobSubToSrt(basePath, options);
      summary.converted.push(srtPath);
    } catch (err) {
      console.error(
        chalk.red(
          `  ✖ Failed to convert ${path.basename(basePath)}: ${err.stderr || err.message}`
        )
      );
      summary.failed.push({ file: basePath, error: err.message });
    }
  }

  return summary;
};

module.exports = { convertAllToSrt, convertSingleFileFromVobSubToSrt };
