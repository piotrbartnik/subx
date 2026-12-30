const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const { repairSrtTimestamps } = require("../srt");
const { listFilesByExtension, normalizeLanguageCode } = require("../utils");

const resolveTargetName = (fileName, suffixPattern, customSubtitleName) => {
  const baseWithoutSuffix = fileName.replace(suffixPattern, "");
  if (!customSubtitleName) {
    return `${baseWithoutSuffix}.srt`;
  }
  return `${customSubtitleName.replace("[episode]", baseWithoutSuffix)}.srt`;
};

const adjustSingleSubtitle = async (filePath, options = {}) => {
  const dir = path.dirname(filePath);
  const fileName = path.basename(filePath);
  const suffixPattern = options.suffixPattern || /\.(?:pol|[a-z]{2}(?:-[a-z]{2,4})?)\.srt$/i;

  const data = await fs.promises.readFile(filePath, "utf8");
  const repaired = repairSrtTimestamps(data);

  let targetFileName;
  if (options.inPlace) {
    targetFileName = fileName;
  } else {
    targetFileName = resolveTargetName(
      fileName,
      suffixPattern,
      options.customSubtitleName
    );
  }

  const targetPath = path.join(dir, targetFileName);
  await fs.promises.writeFile(targetPath, repaired, "utf8");

  console.log(
    chalk.greenBright(
      `  ✔ Adjusted ${fileName}${targetFileName !== fileName ? ` -> ${targetFileName}` : ""}`
    )
  );

  if (!options.keepOriginal && path.resolve(targetPath) !== path.resolve(filePath)) {
    await fs.promises.unlink(filePath);
    console.log(chalk.yellow(`    removed ${fileName}`));
  }

  return targetPath;
};

const adjustAllSubtitles = async (customSubtitleName, options = {}) => {
  const dir = path.resolve(options.dir || process.cwd());
  const allSrtFiles = listFilesByExtension(dir, "srt");

  let targetFiles;
  let suffixPattern;

  if (options.file) {
    targetFiles = [path.resolve(dir, options.file)];
    suffixPattern = options.lang
      ? new RegExp(`\\.(?:${options.lang}|${normalizeLanguageCode(options.lang)})\\.srt$`, "i")
      : /\.srt$/i;
  } else if (options.all) {
    targetFiles = allSrtFiles.map((f) => path.join(dir, f));
    suffixPattern = /\.srt$/i;
  } else if (options.lang) {
    const rawLang = options.lang.replace(/^\./, "");
    const normLang = normalizeLanguageCode(rawLang);
    const langs = [...new Set([rawLang, normLang])].map((l) =>
      l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    );
    suffixPattern = new RegExp(`\\.(?:${langs.join("|")})\\.srt$`, "i");
    targetFiles = allSrtFiles
      .filter((f) => suffixPattern.test(f))
      .map((f) => path.join(dir, f));
  } else {
    // Default: match translated files (.pol.srt, .pl.srt, or any .<lang>.srt)
    suffixPattern = /\.(?:pol|[a-z]{2}(?:-[a-z]{2,4})?)\.srt$/i;
    targetFiles = allSrtFiles
      .filter((f) => suffixPattern.test(f))
      .map((f) => path.join(dir, f));
  }

  const summary = { adjusted: [], failed: [] };

  if (targetFiles.length === 0) {
    console.log(
      chalk.yellow(
        "No matching translated .srt files found (use --all to repair all .srt files)."
      )
    );
    return summary;
  }

  for (const filePath of targetFiles) {
    try {
      const output = await adjustSingleSubtitle(filePath, {
        customSubtitleName,
        suffixPattern,
        keepOriginal: Boolean(options.keepOriginal),
        inPlace: Boolean(options.all && !customSubtitleName),
      });
      summary.adjusted.push(output);
    } catch (err) {
      console.error(
        chalk.red(`  ✖ Failed to adjust ${path.basename(filePath)}: ${err.message}`)
      );
      summary.failed.push({ file: filePath, error: err.message });
    }
  }

  return summary;
};

module.exports = {
  adjustSingleSubtitle,
  adjustAllSubtitles,
  resolveTargetName,
};
