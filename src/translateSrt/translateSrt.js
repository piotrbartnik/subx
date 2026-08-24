const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const { translate } = require("@vitalets/google-translate-api");

// Helper: Sleep function
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Larger chunk size reduces the total number of requests per file
const splitSrtIntoChunks = (srtContent, maxChunkSize = 4200) => {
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

// Translate individual chunk with retry logic
const translateChunkWithRetry = async (
  chunk,
  inputLang,
  outputLang,
  retries = 3,
) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await translate(chunk, { from: inputLang, to: outputLang });
      return res.text;
    } catch (err) {
      if (err.status === 429 || err.message.includes("Too Many Requests")) {
        const waitTime = attempt * 5000; // Wait 5s, 10s, 15s on 429 errors
        console.log(
          chalk.yellow(
            `Rate limited (429). Retrying chunk in ${waitTime / 1000}s (Attempt ${attempt}/${retries})...`,
          ),
        );
        await sleep(waitTime);
      } else {
        throw err;
      }
    }
  }
  throw new Error("Exceeded maximum retries due to rate limiting.");
};

const translateFile = async (
  fileName,
  inputLanguage = "en",
  outputLanguage = "pl",
) => {
  console.log(
    chalk.magentaBright(
      `Translating ${fileName} from ${inputLanguage} to ${outputLanguage}...`,
    ),
  );

  const cwd = process.cwd();
  const filePath = path.join(cwd, fileName);

  if (!fs.existsSync(filePath)) {
    console.error(chalk.red(`File not found: ${fileName}`));
    return;
  }

  try {
    const srtContent = fs.readFileSync(filePath, "utf8");
    const chunks = splitSrtIntoChunks(srtContent);

    console.log(chalk.yellow(`Split file into ${chunks.length} chunks.`));

    const translatedChunks = [];

    for (let i = 0; i < chunks.length; i++) {
      console.log(chalk.gray(`Translating chunk ${i + 1}/${chunks.length}...`));

      const translatedText = await translateChunkWithRetry(
        chunks[i],
        inputLanguage,
        outputLanguage,
      );

      translatedChunks.push(translatedText);

      // Random delay between 2.5s - 4s between requests
      const delay = Math.floor(Math.random() * 1500) + 2500;
      await sleep(delay);
    }

    const fullTranslatedText = translatedChunks.join("\n\n");

    const baseName = path.basename(fileName, ".srt");
    const translatedFilename = `${baseName}.${outputLanguage}.srt`;

    const doneDir = path.join(cwd, "done");
    if (!fs.existsSync(doneDir)) {
      fs.mkdirSync(doneDir, { recursive: true });
    }

    fs.writeFileSync(
      path.join(doneDir, translatedFilename),
      fullTranslatedText,
    );
    console.log(
      chalk.greenBright(`Saved full file to /done/${translatedFilename}`),
    );

    fs.renameSync(filePath, path.join(doneDir, fileName));
    console.log(chalk.blueBright(`Moved original ${fileName} to /done\n`));
  } catch (err) {
    console.error(chalk.red(`Failed to translate ${fileName}: ${err.message}`));
  }
};

const translateAllFiles = async (
  inputLanguage = "en",
  outputLanguage = "pl",
) => {
  const cwd = process.cwd();
  const files = fs.readdirSync(cwd);
  const srtFiles = files.filter(
    (f) => f.endsWith(".srt") && !f.includes(`.${outputLanguage}.`),
  );

  for (const file of srtFiles) {
    await translateFile(file, inputLanguage, outputLanguage);
    // Pause between entire files
    await sleep(3000);
  }
};

module.exports = { translateAllFiles };
