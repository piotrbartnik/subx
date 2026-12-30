#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { translateAllFiles } = require("./translateSrt.js");
const { SUPPORTED_PROVIDERS } = require("./providers.js");

const translateAllFilesRun = async () => {
  program
    .option(
      "-i, --input-language <string>",
      "Input language of srt files (e.g. en, eng, auto). Defaults to en",
      "en"
    )
    .option(
      "-o, --output-language <string>",
      "Output language of srt files (e.g. pl, pol, de). Defaults to pl",
      "pl"
    )
    .option(
      "-p, --provider <string>",
      `Translation provider (${SUPPORTED_PROVIDERS.join(", ")})`,
      "bing"
    )
    .option("-f, --file <path>", "Translate a single .srt file")
    .option("-d, --dir <path>", "Directory containing .srt files")
    .option(
      "--suffix <string>",
      "Output filename suffix before .srt (defaults to target language code)"
    )
    .option("--force", "Re-translate even if output file already exists", false)
    .option(
      "--delay <ms>",
      "Delay between translation requests in ms",
      (v) => parseInt(v, 10)
    )
    .option(
      "--chunk-size <chars>",
      "Max characters per translation batch",
      (v) => parseInt(v, 10)
    )
    .option("--api-key <key>", "API key for deepl or openai providers")
    .option("--model <name>", "Model name for openai-compatible provider")
    .option("--base-url <url>", "Base URL for openai-compatible provider");

  program.parse();
  const opts = program.opts();

  try {
    const summary = await translateAllFiles(
      opts.inputLanguage,
      opts.outputLanguage,
      {
        provider: opts.provider,
        file: opts.file,
        dir: opts.dir,
        suffix: opts.suffix,
        force: opts.force,
        delayMs: opts.delay,
        chunkSize: opts.chunkSize,
        apiKey: opts.apiKey,
        model: opts.model,
        baseUrl: opts.baseUrl,
      }
    );

    if (summary.failed.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

translateAllFilesRun();
