const chalk = require("chalk");
const fs = require("fs");
const path = require("path");
const { execCommand, extractFileNames } = require("../utils");

const translateFile = (
  fileName,
  inputLanguage = "eng",
  outputLanguage = "pol",
) => {
  console.log(
    chalk.magentaBright(
      `Translating ${fileName} from ${inputLanguage} to ${outputLanguage}`,
    ),
  );

  const translatedFilename = fileName.replace(".srt", `.${outputLanguage}.srt`);

  execCommand(
    `trans -i "${fileName}" -o "${translatedFilename}" -l ${inputLanguage} -t ${outputLanguage} -b -show-original n`,
    () => {
      console.log(chalk.greenBright(`File ${fileName} was translated \n`));

      const cwd = process.cwd();
      const doneDir = path.join(cwd, "done");
      const oldPathTranslated = path.join(cwd, translatedFilename);
      const newPathTranslated = path.join(doneDir, translatedFilename);

      const originalPathTranslated = path.join(cwd, fileName);
      const originalNewPathTranslated = path.join(doneDir, fileName);

      if (!fs.existsSync(doneDir)) {
        fs.mkdirSync(doneDir);
      }

      fs.rename(oldPathTranslated, newPathTranslated, (err) => {
        if (err) {
          console.error(chalk.red(`Failed to move file: ${err.message}`));
        } else {
          console.log(chalk.blueBright(`Moved ${translatedFilename} to /done`));
        }
      });

      fs.rename(originalPathTranslated, originalNewPathTranslated, (err) => {
        if (err) {
          console.error(
            chalk.red(`Failed to move original file: ${err.message}`),
          );
        } else {
          console.log(chalk.blueBright(`Moved original ${fileName} to /done`));
        }
      });
    },
  );
};

const translateAllFiles = (inputLanguage, outputLanguage) =>
  execCommand("ls", (stdout) => {
    const allSrtSubtitleFiles = extractFileNames(stdout, undefined, ".srt");

    allSrtSubtitleFiles.forEach((file) =>
      translateFile(file, inputLanguage, outputLanguage),
    );
  });

module.exports = { translateAllFiles };
