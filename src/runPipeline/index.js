#!/usr/bin/env node

const { program } = require("commander");
const chalk = require("chalk");
const { runPipeline } = require("./runPipeline");
const { SUPPORTED_PROVIDERS } = require("../translateSrt/providers");

const runPipelineCli = async () => {
  program
    .option("-t, --track <number>", "Subtitle track ID to extract")
    .option("-e, --ext <extension>", "Video file extension (e.g. mkv, mp4)")
    .option("-i, --input-language <string>", "Source language code (e.g. en, auto)")
    .option("-o, --output-language <string>", "Target language code (e.g. pl, de)")
    .option(
      "-p, --provider <string>",
      `Translation provider (${SUPPORTED_PROVIDERS.join(", ")})`
    )
    .option("-d, --dir <path>", "Working directory")
    .option("--suffix <string>", "Output filename suffix before .srt")
    .option("--skip-extract", "Skip subtitle extraction step", false)
    .option("--skip-translate", "Skip translation step", false)
    .option("--force", "Overwrite existing translated .srt files", false)
    .option(
      "--replace",
      "Replace original .srt files with translated ones without prompting",
      false
    )
    .option("-y, --non-interactive", "Run without interactive prompts", false)
    .option("--api-key <key>", "API key for deepl or openai providers")
    .option("--model <name>", "Model name for openai-compatible provider")
    .option("--base-url <url>", "Base URL for openai-compatible provider");

  program.parse();
  const opts = program.opts();

  try {
    const result = await runPipeline({
      track: opts.track,
      ext: opts.ext,
      inputLanguage: opts.inputLanguage,
      outputLanguage: opts.outputLanguage,
      provider: opts.provider,
      dir: opts.dir,
      suffix: opts.suffix,
      skipExtract: opts.skipExtract,
      skipTranslate: opts.skipTranslate,
      force: opts.force,
      replace: opts.replace,
      nonInteractive: opts.nonInteractive,
      apiKey: opts.apiKey,
      model: opts.model,
      baseUrl: opts.baseUrl,
    });

    if (result.failed && result.failed > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
};

runPipelineCli();
