const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const inquirer = require("inquirer");
const {
  listFilesByExtension,
  normalizeLanguageCode,
  replaceExtension,
} = require("../utils");
const {
  inspectSubtitleTracks,
  formatTrackLabel,
  runExtraction,
} = require("../extractSubtitles/extractSubtitles");
const { convertAllToSrt } = require("../vobSubToSrt/vobSubToSrt");
const { translateAllFiles } = require("../translateSrt/translateSrt");
const { SUPPORTED_PROVIDERS } = require("../translateSrt/providers");
const { adjustAllSubtitles } = require("../adjustSubtitles/adjustSubtitles");

const VIDEO_EXTENSIONS = ["mkv", "mp4", "avi", "mov"];

const runPipeline = async (options = {}) => {
  const dir = path.resolve(options.dir || process.cwd());
  const nonInteractive = Boolean(options.nonInteractive);

  const detectedExt = options.ext
    ? options.ext.replace(/^\./, "")
    : VIDEO_EXTENSIONS.find((ext) => listFilesByExtension(dir, ext).length > 0);

  const videoFiles = detectedExt ? listFilesByExtension(dir, detectedExt) : [];
  const existingSrts = listFilesByExtension(dir, "srt");

  if (videoFiles.length === 0 && existingSrts.length === 0) {
    console.log(
      chalk.yellow(
        `No video (${VIDEO_EXTENSIONS.join(", ")}) or .srt files found in ${dir}.`
      )
    );
    return { extracted: 0, converted: 0, translated: 0 };
  }

  let extractedCount = 0;
  let convertedCount = 0;

  if (!options.skipExtract && videoFiles.length > 0) {
    const missingSrts = videoFiles.filter(
      (video) => !fs.existsSync(path.join(dir, replaceExtension(video, ".srt")))
    );

    if (missingSrts.length === 0 && !options.force) {
      console.log(
        chalk.gray(
          `All ${videoFiles.length} .${detectedExt} file(s) already have matching .srt files — skipping extraction (use --force to re-extract).`
        )
      );
    } else {
      let shouldExtract = true;
      let selectedTrack = options.track;

      if (selectedTrack === undefined && !nonInteractive) {
        const sampleVideo = missingSrts[0] || videoFiles[0];
        const firstVideo = path.join(dir, sampleVideo);
        const tracks = await inspectSubtitleTracks(firstVideo);
        const existingCount = videoFiles.length - missingSrts.length;
        const countLabel =
          existingCount > 0 && !options.force
            ? `Found ${videoFiles.length} .${detectedExt} file(s) (${existingCount} already have .srt, ${missingSrts.length} missing)`
            : `Found ${videoFiles.length} .${detectedExt} file(s)`;

        if (tracks.length > 0) {
          const answer = await inquirer.prompt([
            {
              type: "list",
              name: "trackId",
              message: `${countLabel}. Pick a subtitle track to extract (from ${sampleVideo}):`,
              choices: [
                ...tracks.map((t) => ({
                  name: formatTrackLabel(t),
                  value: t.id,
                })),
                {
                  name: "Skip extraction (use existing .srt files)",
                  value: null,
                },
              ],
            },
          ]);
          if (answer.trackId === null) {
            shouldExtract = false;
          } else {
            selectedTrack = answer.trackId;
          }
        } else {
          const answer = await inquirer.prompt([
            {
              type: "confirm",
              name: "proceed",
              message: `${countLabel}. Extract subtitles (default track 2)?`,
              default: existingSrts.length === 0,
            },
          ]);
          shouldExtract = answer.proceed;
        }
      }

      if (shouldExtract) {
        const extractSummary = await runExtraction(selectedTrack, {
          ext: detectedExt,
          dir,
          force: options.force,
        });
        extractedCount = extractSummary.extracted.length;

        // Auto-convert VobSub files if extraction produced .idx/.sub
        const idxFiles = listFilesByExtension(dir, "idx");
        if (idxFiles.length > 0) {
          console.log(
            chalk.cyan(
              "\nDetected VobSub (.idx/.sub) subtitles — converting to .srt..."
            )
          );
          const vobSummary = await convertAllToSrt({ dir });
          convertedCount = vobSummary.converted.length;
        }
      }
    }
  }

  if (options.skipTranslate) {
    return { extracted: extractedCount, converted: convertedCount, translated: 0 };
  }

  let inputLanguage = options.inputLanguage;
  let outputLanguage = options.outputLanguage;
  let provider = options.provider;

  if (!nonInteractive && (!inputLanguage || !outputLanguage || !provider)) {
    const answers = await inquirer.prompt([
      {
        type: "input",
        name: "inputLanguage",
        message: "Source language (e.g. en, auto):",
        default: inputLanguage || "en",
        when: () => !inputLanguage,
      },
      {
        type: "input",
        name: "outputLanguage",
        message: "Target language (e.g. pl, de, es):",
        default: outputLanguage || "pl",
        when: () => !outputLanguage,
      },
      {
        type: "list",
        name: "provider",
        message: "Translation provider:",
        choices: SUPPORTED_PROVIDERS,
        default: provider || "bing",
        when: () => !provider,
      },
    ]);
    inputLanguage = inputLanguage || answers.inputLanguage;
    outputLanguage = outputLanguage || answers.outputLanguage;
    provider = provider || answers.provider;
  }

  const finalOutputLang = outputLanguage || "pl";
  const targetSuffix = options.suffix || normalizeLanguageCode(finalOutputLang);

  const translateSummary = await translateAllFiles(
    inputLanguage || "en",
    finalOutputLang,
    {
      dir,
      provider: provider || "bing",
      providerInstance: options.providerInstance,
      suffix: options.suffix,
      force: options.force,
      delayMs: options.delayMs,
      interFileDelayMs: options.interFileDelayMs,
      apiKey: options.apiKey,
      model: options.model,
      baseUrl: options.baseUrl,
    }
  );

  let replacedCount = 0;
  const hasTranslatedOutput =
    translateSummary.translated.length > 0 ||
    translateSummary.skipped.length > 0;

  if (hasTranslatedOutput) {
    let shouldReplace = Boolean(options.replace);

    if (!nonInteractive && !shouldReplace) {
      const { replaceOriginals } = await inquirer.prompt([
        {
          type: "confirm",
          name: "replaceOriginals",
          message: `Replace original .srt files with the translated .${targetSuffix}.srt files (removing the .${targetSuffix}.srt suffix)?`,
          default: true,
        },
      ]);
      shouldReplace = replaceOriginals;
    }

    if (shouldReplace) {
      const adjustSummary = await adjustAllSubtitles(undefined, {
        dir,
        lang: targetSuffix,
      });
      replacedCount = adjustSummary.adjusted.length;
    }
  }

  return {
    extracted: extractedCount,
    converted: convertedCount,
    translated: translateSummary.translated.length,
    replaced: replacedCount,
    failed: translateSummary.failed.length,
  };
};

module.exports = { runPipeline };
