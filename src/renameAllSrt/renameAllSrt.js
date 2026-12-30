const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const { listFilesByExtension, replaceExtension } = require("../utils");

const performRename = async (srcPath, destPath, options = {}) => {
  const srcName = path.basename(srcPath);
  const destName = path.basename(destPath);

  if (path.resolve(srcPath) === path.resolve(destPath)) {
    return { status: "skipped", from: srcName, to: destName, reason: "same name" };
  }

  if (!options.force && fs.existsSync(destPath)) {
    console.log(
      chalk.yellow(
        `  ⚠ Skipping ${srcName} -> ${destName} (target already exists; use --force to overwrite)`
      )
    );
    return { status: "skipped", from: srcName, to: destName, reason: "exists" };
  }

  if (options.dryRun) {
    console.log(chalk.cyan(`  [Dry run] ${srcName} -> ${destName}`));
    return { status: "dry-run", from: srcName, to: destName };
  }

  await fs.promises.rename(srcPath, destPath);
  console.log(chalk.greenBright(`  ✔ ${srcName} -> ${destName}`));
  return { status: "renamed", from: srcName, to: destName };
};

const renameFromVideos = async (videoExt = "mkv", options = {}) => {
  const dir = path.resolve(options.dir || process.cwd());
  const normalizedExt =
    typeof videoExt === "string" && videoExt.trim() ? videoExt.trim() : "mkv";

  const videoFiles = listFilesByExtension(dir, normalizedExt);
  const srtFiles = listFilesByExtension(dir, "srt");

  const summary = { renamed: [], skipped: [], failed: [] };

  if (videoFiles.length === 0) {
    console.log(chalk.yellow(`No .${normalizedExt} video files found in ${dir}.`));
    return summary;
  }
  if (srtFiles.length === 0) {
    console.log(chalk.yellow(`No .srt files found in ${dir}.`));
    return summary;
  }

  if (videoFiles.length !== srtFiles.length) {
    console.log(
      chalk.yellow(
        `Warning: Found ${videoFiles.length} .${normalizedExt} file(s) and ${srtFiles.length} .srt file(s). Pairing the first ${Math.min(videoFiles.length, srtFiles.length)} in natural order.`
      )
    );
  }

  const pairCount = Math.min(videoFiles.length, srtFiles.length);
  for (let i = 0; i < pairCount; i++) {
    const srcPath = path.join(dir, srtFiles[i]);
    const targetName = replaceExtension(videoFiles[i], ".srt");
    const destPath = path.join(dir, targetName);

    try {
      const res = await performRename(srcPath, destPath, options);
      if (res.status === "skipped") summary.skipped.push(res);
      else summary.renamed.push(res);
    } catch (err) {
      console.error(
        chalk.red(`  ✖ Failed to rename ${srtFiles[i]}: ${err.message}`)
      );
      summary.failed.push({ from: srtFiles[i], error: err.message });
    }
  }

  return summary;
};

const renameAllSubtitles = async (fileNamePattern, options = {}) => {
  if (options.fromVideos) {
    const ext =
      typeof options.fromVideos === "string" ? options.fromVideos : "mkv";
    return renameFromVideos(ext, options);
  }

  if (!fileNamePattern) {
    throw new Error(
      'Please provide either --file-pattern <regex> (e.g. -p ".*E(\\d{2}).*") or --from-videos [ext]'
    );
  }

  let regex;
  try {
    regex = new RegExp(fileNamePattern);
  } catch (err) {
    throw new Error(`Invalid regular expression "${fileNamePattern}": ${err.message}`);
  }

  const dir = path.resolve(options.dir || process.cwd());
  const allSrtFiles = listFilesByExtension(dir, "srt");
  const summary = { renamed: [], skipped: [], failed: [] };

  if (allSrtFiles.length === 0) {
    console.log(chalk.yellow(`No .srt files found in ${dir}.`));
    return summary;
  }

  for (const fileName of allSrtFiles) {
    const match = fileName.match(regex);
    if (!match || !match[1]) {
      console.log(
        chalk.yellow(
          `  ⚠ Skipping ${fileName} (did not match pattern with capture group 1)`
        )
      );
      summary.skipped.push({ from: fileName, reason: "no match" });
      continue;
    }

    const destName = `${match[1]}.srt`;
    const srcPath = path.join(dir, fileName);
    const destPath = path.join(dir, destName);

    try {
      const res = await performRename(srcPath, destPath, options);
      if (res.status === "skipped") summary.skipped.push(res);
      else summary.renamed.push(res);
    } catch (err) {
      console.error(
        chalk.red(`  ✖ Failed to rename ${fileName}: ${err.message}`)
      );
      summary.failed.push({ from: fileName, error: err.message });
    }
  }

  return summary;
};

module.exports = { renameAllSubtitles, renameFromVideos };
