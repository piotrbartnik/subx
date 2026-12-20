const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const { translate } = require("bing-translate-api");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const splitSrtIntoChunks = (srtContent, maxChunkSize = 900) => {
  const blocks = srtContent.split(/\r?\n\r?\n/);
  const chunks = [];
  let currentChunk = "";

  for (const block of blocks) {
    if ((currentChunk + block).length > maxChunkSize) {
      if (currentChunk.trim().length > 0) {
        chunks.push(currentChunk.trim());
      }
      currentChunk = block + "\n\n";
    } else {
      currentChunk += block + "\n\n";
    }
  }

  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
};

const translateChunkWithRetry = async (
  chunk,
  inputLang,
  outputLang,
  retries = 3,
) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await translate(chunk, inputLang, outputLang);
      if (res && res.translation) {
        return res.translation;
      }
      throw new Error("Empty response from Bing Translate API");
    } catch (err) {
      if (attempt < retries) {
        const waitTime = attempt * 2000;
        process.stdout.write(
          `\n${chalk.yellow(`Warning: ${err.message}. Retrying in ${waitTime / 1000}s...`)}\n`,
        );
        await sleep(waitTime);
      } else {
        throw err;
      }
    }
  }
};

const translateFile = async (
  fileName,
  fileIndex,
  totalFiles,
  inputLanguage = "en",
  outputLanguage = "pl",
) => {
  console.log(
    chalk.magentaBright(
      `\n[File ${fileIndex}/${totalFiles}] Translating ${fileName} (${inputLanguage} -> ${outputLanguage})`,
    ),
  );

  const cwd = process.cwd();
  const filePath = path.join(cwd, fileName);

  if (!fs.existsSync(filePath)) {
    console.error(chalk.red(`File not found: ${fileName}`));
    return;
  }

  const srtContent = fs.readFileSync(filePath, "utf8");
  const chunks = splitSrtIntoChunks(srtContent, 900);
  const translatedChunks = [];

  for (let i = 0; i < chunks.length; i++) {
    process.stdout.write(
      `\r\x1b[K${chalk.gray(`  └─ Chunk ${i + 1}/${chunks.length}...`)}`,
    );

    const translatedText = await translateChunkWithRetry(
      chunks[i],
      inputLanguage,
      outputLanguage,
    );

    translatedChunks.push(translatedText);
    await sleep(600);
  }

  // Clear inline chunk progress line
  process.stdout.write(`\r\x1b[K`);

  const fullTranslatedText = translatedChunks.join("\n\n");
  const baseName = path.basename(fileName, ".srt");
  const translatedFilename = `${baseName}.pol.srt`;
  const translatedFilePath = path.join(cwd, translatedFilename);

  // Write translated output directly in current directory
  fs.writeFileSync(translatedFilePath, fullTranslatedText);
  console.log(chalk.greenBright(`  ✔ Created ${translatedFilename}`));
};

const translateAllFiles = async (
  inputLanguage = "en",
  outputLanguage = "pl",
) => {
  const cwd = process.cwd();
  const files = fs.readdirSync(cwd);

  const srtFiles = files.filter(
    (f) => f.endsWith(".srt") && !f.endsWith(".pol.srt"),
  );

  const totalFiles = srtFiles.length;

  if (totalFiles === 0) {
    console.log(chalk.yellow("No untranslated .srt files found in directory."));
    return;
  }

  console.log(chalk.cyan(`Found ${totalFiles} .srt file(s) to translate.`));

  for (let index = 0; index < totalFiles; index++) {
    const file = srtFiles[index];
    try {
      await translateFile(
        file,
        index + 1,
        totalFiles,
        inputLanguage,
        outputLanguage,
      );
    } catch (err) {
      process.stdout.write(`\r\x1b[K`);
      console.error(
        chalk.red(`  ✖ Failed to translate ${file}: ${err.message}`),
      );
      // Stops execution if a file fails completely
      throw err;
    }
    await sleep(1500);
  }

  console.log(
    chalk.bold.green(`\nFinished processing all ${totalFiles} file(s)!`),
  );
};

module.exports = { translateAllFiles };
