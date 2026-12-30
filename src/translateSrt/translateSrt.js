const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const { parseSrt, serializeSrt } = require("../srt");
const { listFilesByExtension, normalizeLanguageCode } = require("../utils");
const { createProvider } = require("./providers");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const LEADING_ASS_TAGS_REGEX = /^((?:\{\\[^}]+\})+)\s*/;
const CUE_MARKER_REGEX = /\[#\s*(\d+)\s*#\]/g;

const stripLeadingAssTags = (text) => {
  const match = text.match(LEADING_ASS_TAGS_REGEX);
  if (!match) return { prefix: "", cleanText: text };
  return {
    prefix: match[1],
    cleanText: text.slice(match[0].length),
  };
};

const formatCueBatch = (texts) =>
  texts.map((text, idx) => `[#${idx}#]\n${text}`).join("\n\n");

const parseCueBatchResponse = (translated, expectedCount) => {
  const matches = [];
  let match;
  CUE_MARKER_REGEX.lastIndex = 0;

  while ((match = CUE_MARKER_REGEX.exec(translated)) !== null) {
    matches.push({
      id: parseInt(match[1], 10),
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  if (matches.length !== expectedCount) {
    return null;
  }

  const results = new Array(expectedCount);
  const seen = new Set();

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    if (
      current.id < 0 ||
      current.id >= expectedCount ||
      seen.has(current.id)
    ) {
      return null;
    }
    seen.add(current.id);

    const contentEnd =
      i + 1 < matches.length ? matches[i + 1].start : translated.length;
    results[current.id] = translated.slice(current.end, contentEnd).trim();
  }

  return results;
};

const batchCues = (cues, maxChunkSize = 900) => {
  const batches = [];
  let currentBatch = [];
  let currentSize = 0;

  for (const cue of cues) {
    const estimatedSize = cue.text.length + 12;
    if (
      currentBatch.length > 0 &&
      currentSize + estimatedSize > maxChunkSize
    ) {
      batches.push(currentBatch);
      currentBatch = [cue];
      currentSize = estimatedSize;
    } else {
      currentBatch.push(cue);
      currentSize += estimatedSize;
    }
  }

  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  return batches;
};

const translateTextWithRetry = async (
  provider,
  text,
  inputLang,
  outputLang,
  retries = 3
) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await provider.translate(text, inputLang, outputLang);
    } catch (err) {
      if (attempt < retries) {
        const waitTime = attempt * 2000;
        process.stdout.write(
          `\n${chalk.yellow(`Warning: ${err.message}. Retrying in ${waitTime / 1000}s...`)}\n`
        );
        await sleep(waitTime);
      } else {
        throw err;
      }
    }
  }
};

const translateCueBatch = async (
  batch,
  provider,
  inputLang,
  outputLang,
  options = {}
) => {
  const retries = options.retries ?? 3;
  const delayMs = options.delayMs ?? 0;

  const prepared = batch.map((cue) => stripLeadingAssTags(cue.text));

  // Single cue: translate text directly without any markers
  if (batch.length === 1) {
    const { prefix, cleanText } = prepared[0];
    if (!cleanText.trim()) {
      return [{ ...batch[0] }];
    }
    const translated = await translateTextWithRetry(
      provider,
      cleanText,
      inputLang,
      outputLang,
      retries
    );
    return [{ ...batch[0], text: `${prefix}${translated.trim()}` }];
  }

  const payload = formatCueBatch(prepared.map((item) => item.cleanText));
  const rawTranslated = await translateTextWithRetry(
    provider,
    payload,
    inputLang,
    outputLang,
    retries
  );

  const parsed = parseCueBatchResponse(rawTranslated, batch.length);
  if (parsed) {
    return batch.map((cue, idx) => ({
      ...cue,
      text: `${prepared[idx].prefix}${parsed[idx]}`,
    }));
  }

  // Self-healing fallback: split the batch in half if the translator altered markers
  const mid = Math.ceil(batch.length / 2);
  const left = await translateCueBatch(
    batch.slice(0, mid),
    provider,
    inputLang,
    outputLang,
    options
  );
  if (delayMs > 0) await sleep(delayMs);
  const right = await translateCueBatch(
    batch.slice(mid),
    provider,
    inputLang,
    outputLang,
    options
  );

  return [...left, ...right];
};

const getOutputFileName = (fileName, suffix) => {
  const baseName = path.basename(fileName, path.extname(fileName));
  return `${baseName}.${suffix}.srt`;
};

const translateFile = async (filePath, options = {}) => {
  const inputLanguage = normalizeLanguageCode(options.inputLanguage || "en");
  const outputLanguage = normalizeLanguageCode(options.outputLanguage || "pl");
  const suffix = options.suffix || outputLanguage;
  const provider =
    options.providerInstance ||
    createProvider(options.provider || "bing", {
      apiKey: options.apiKey,
      model: options.model,
      baseUrl: options.baseUrl,
    });
  const maxChunkSize = options.chunkSize || provider.defaultChunkSize || 900;
  const delayMs =
    typeof options.delayMs === "number"
      ? options.delayMs
      : provider.defaultDelayMs ?? 600;
  const retries = options.retries ?? 3;
  const force = Boolean(options.force);
  const fileIndex = options.fileIndex || 1;
  const totalFiles = options.totalFiles || 1;

  const resolvedPath = path.resolve(filePath);
  const fileName = path.basename(resolvedPath);
  const dir = path.dirname(resolvedPath);
  const translatedFilename = getOutputFileName(fileName, suffix);
  const translatedFilePath = path.join(dir, translatedFilename);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`File not found: ${resolvedPath}`);
  }

  if (!force && fs.existsSync(translatedFilePath)) {
    console.log(
      chalk.gray(
        `[File ${fileIndex}/${totalFiles}] Skipping ${fileName} (${translatedFilename} already exists; use --force to overwrite)`
      )
    );
    return { status: "skipped", input: resolvedPath, output: translatedFilePath };
  }

  console.log(
    chalk.magentaBright(
      `\n[File ${fileIndex}/${totalFiles}] Translating ${fileName} (${inputLanguage} -> ${outputLanguage} via ${provider.name})`
    )
  );

  const srtContent = await fs.promises.readFile(resolvedPath, "utf8");
  const cues = parseSrt(srtContent);

  if (cues.length === 0) {
    console.log(chalk.yellow(`  ⚠ No valid SRT cues found in ${fileName}`));
    return { status: "skipped", input: resolvedPath, output: translatedFilePath };
  }

  const batches = batchCues(cues, maxChunkSize);
  const translatedCues = [];

  for (let i = 0; i < batches.length; i++) {
    process.stdout.write(
      `\r\x1b[K${chalk.gray(`  └─ Batch ${i + 1}/${batches.length} (${translatedCues.length}/${cues.length} cues)...`)}`
    );

    const translatedBatch = await translateCueBatch(
      batches[i],
      provider,
      inputLanguage,
      outputLanguage,
      { retries, delayMs }
    );

    translatedCues.push(...translatedBatch);
    if (delayMs > 0 && i + 1 < batches.length) {
      await sleep(delayMs);
    }
  }

  process.stdout.write(`\r\x1b[K`);

  const outputContent = serializeSrt(translatedCues);
  await fs.promises.writeFile(translatedFilePath, outputContent, "utf8");
  console.log(
    chalk.greenBright(
      `  ✔ Created ${translatedFilename} (${translatedCues.length} cues)`
    )
  );

  return {
    status: "translated",
    input: resolvedPath,
    output: translatedFilePath,
    cueCount: translatedCues.length,
  };
};

const translateAllFiles = async (
  inputLanguage = "en",
  outputLanguage = "pl",
  options = {}
) => {
  const normInput = normalizeLanguageCode(inputLanguage || "en");
  const normOutput = normalizeLanguageCode(outputLanguage || "pl");
  const suffix = options.suffix || normOutput;
  const provider =
    options.providerInstance ||
    createProvider(options.provider || "bing", {
      apiKey: options.apiKey,
      model: options.model,
      baseUrl: options.baseUrl,
    });

  const dir = path.resolve(options.dir || process.cwd());
  let targetFiles = [];

  if (options.file) {
    targetFiles = [path.resolve(dir, options.file)];
  } else {
    const excludeSuffixes = [`.${suffix}.srt`, ".pol.srt"];
    const srtFiles = listFilesByExtension(dir, "srt", { excludeSuffixes });
    targetFiles = srtFiles.map((f) => path.join(dir, f));
  }

  const summary = { translated: [], skipped: [], failed: [] };

  if (targetFiles.length === 0) {
    console.log(chalk.yellow("No untranslated .srt files found in directory."));
    return summary;
  }

  console.log(
    chalk.cyan(
      `Found ${targetFiles.length} .srt file(s) to translate (${normInput} -> ${normOutput} via ${provider.name}).`
    )
  );

  const interFileDelay =
    typeof options.interFileDelayMs === "number"
      ? options.interFileDelayMs
      : 1000;

  for (let index = 0; index < targetFiles.length; index++) {
    const filePath = targetFiles[index];
    try {
      const result = await translateFile(filePath, {
        ...options,
        inputLanguage: normInput,
        outputLanguage: normOutput,
        suffix,
        providerInstance: provider,
        fileIndex: index + 1,
        totalFiles: targetFiles.length,
      });

      if (result.status === "skipped") {
        summary.skipped.push(result);
      } else {
        summary.translated.push(result);
        if (interFileDelay > 0 && index + 1 < targetFiles.length) {
          await sleep(interFileDelay);
        }
      }
    } catch (err) {
      process.stdout.write(`\r\x1b[K`);
      console.error(
        chalk.red(
          `  ✖ Failed to translate ${path.basename(filePath)}: ${err.message}`
        )
      );
      summary.failed.push({ input: filePath, error: err.message });
    }
  }

  console.log(
    chalk.bold.green(
      `\nDone: ${summary.translated.length} translated, ${summary.skipped.length} skipped, ${summary.failed.length} failed.`
    )
  );

  return summary;
};

module.exports = {
  batchCues,
  formatCueBatch,
  parseCueBatchResponse,
  stripLeadingAssTags,
  translateCueBatch,
  translateFile,
  translateAllFiles,
};
