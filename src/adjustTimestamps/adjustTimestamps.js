const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const {
  parseSrt,
  serializeSrt,
  shiftCues,
  formatTimestamp,
} = require("../srt");
const { listFilesByExtension } = require("../utils");

const adjustTimestampsForFile = async (filePath, deltaMs, options = {}) => {
  const scale = typeof options.scale === "number" ? options.scale : 1;
  const dryRun = Boolean(options.dryRun);
  const content = await fs.promises.readFile(filePath, "utf8");
  const cues = parseSrt(content);

  if (cues.length === 0) {
    console.log(
      chalk.yellow(`  ⚠ Skipping ${path.basename(filePath)} (no valid SRT cues)`)
    );
    return { file: filePath, cueCount: 0, skipped: true };
  }

  const shifted = shiftCues(cues, deltaMs, { scale });

  if (dryRun) {
    console.log(chalk.cyan(`\n[Dry run] ${path.basename(filePath)}:`));
    const previewCount = Math.min(3, cues.length);
    for (let i = 0; i < previewCount; i++) {
      console.log(
        `  #${cues[i].index}: ${formatTimestamp(cues[i].startMs)} --> ${formatTimestamp(cues[i].endMs)}` +
          `  =>  ${formatTimestamp(shifted[i].startMs)} --> ${formatTimestamp(shifted[i].endMs)}`
      );
    }
    return { file: filePath, cueCount: cues.length, dryRun: true };
  }

  const output = serializeSrt(shifted);
  await fs.promises.writeFile(filePath, output, "utf8");
  console.log(
    chalk.greenBright(
      `  ✔ Adjusted timestamps for ${path.basename(filePath)} (${cues.length} cues)`
    )
  );

  return { file: filePath, cueCount: cues.length };
};

const adjustAllTimestamps = async (seconds, options = {}) => {
  const parsedSeconds =
    seconds !== undefined && seconds !== null && seconds !== ""
      ? Number(seconds)
      : 0;
  const parsedMs =
    options.ms !== undefined && options.ms !== null && options.ms !== ""
      ? Number(options.ms)
      : 0;
  const scale =
    options.scale !== undefined && options.scale !== null && options.scale !== ""
      ? Number(options.scale)
      : 1;

  if (Number.isNaN(parsedSeconds)) {
    throw new Error(`Invalid --seconds value: "${seconds}"`);
  }
  if (Number.isNaN(parsedMs)) {
    throw new Error(`Invalid --ms value: "${options.ms}"`);
  }
  if (Number.isNaN(scale) || scale <= 0) {
    throw new Error(`Invalid --scale value: "${options.scale}" (must be > 0)`);
  }

  const deltaMs = Math.round(parsedSeconds * 1000 + parsedMs);

  if (deltaMs === 0 && scale === 1) {
    throw new Error(
      "Please provide a non-zero offset via --seconds <num>, --ms <num>, or --scale <factor>"
    );
  }

  const dir = path.resolve(options.dir || process.cwd());
  let files;
  if (options.file) {
    const resolved = path.resolve(dir, options.file);
    if (!fs.existsSync(resolved)) {
      throw new Error(`File not found: ${resolved}`);
    }
    files = [resolved];
  } else {
    files = listFilesByExtension(dir, "srt").map((f) => path.join(dir, f));
  }

  const summary = { adjusted: [], failed: [] };

  if (files.length === 0) {
    console.log(chalk.yellow(`No .srt files found in ${dir}.`));
    return summary;
  }

  console.log(
    chalk.cyan(
      `Shifting ${files.length} .srt file(s) by ${deltaMs >= 0 ? "+" : ""}${deltaMs}ms` +
        (scale !== 1 ? ` (scale ${scale}x)` : "") +
        "..."
    )
  );

  for (const filePath of files) {
    try {
      const res = await adjustTimestampsForFile(filePath, deltaMs, {
        scale,
        dryRun: options.dryRun,
      });
      summary.adjusted.push(res);
    } catch (err) {
      console.error(
        chalk.red(
          `  ✖ Failed to adjust ${path.basename(filePath)}: ${err.message}`
        )
      );
      summary.failed.push({ file: filePath, error: err.message });
    }
  }

  return summary;
};

module.exports = { adjustAllTimestamps, adjustTimestampsForFile };
