#!/usr/bin/env node

const { program } = require("commander");
const { resolve } = require("path");
const CFonts = require("cfonts");
const pkg = require("../package.json");

if (!process.env.SUBX_NO_BANNER) {
  CFonts.say("subX", {
    font: "3d",
    align: "left",
    colors: ["red", "blue"],
    letterSpacing: 4,
    space: true,
    maxLength: "0",
    env: "node",
  });
}

program
  .name("subx")
  .version(pkg.version)
  .description(
    "Extract, translate, rename, and adjust SRT subtitle files for movies"
  )
  .command(
    "run",
    "Interactive end-to-end pipeline (extract -> convert -> translate -> adjust)",
    {
      executableFile: resolve(__dirname, "../src/runPipeline/index.js"),
    }
  )
  .command("prerequisites", "Check if needed external software is installed", {
    executableFile: resolve(__dirname, "../src/prerequisites/index.js"),
  })
  .command("extract-subtitles", "Extract subtitles from video files", {
    executableFile: resolve(__dirname, "../src/extractSubtitles/index.js"),
  })
  .command("translate-subtitles", "Translate .srt subtitle files", {
    executableFile: resolve(__dirname, "../src/translateSrt/index.js"),
  })
  .command(
    "adjust-subtitles",
    "Repair subtitle timestamps and optionally rename/remove source files",
    {
      executableFile: resolve(__dirname, "../src/adjustSubtitles/index.js"),
    }
  )
  .command(
    "rename-subtitles",
    "Rename subtitle files by regex pattern or matching video filenames",
    {
      executableFile: resolve(__dirname, "../src/renameAllSrt/index.js"),
    }
  )
  .command(
    "adjust-timestamps",
    "Shift or rescale subtitle timestamps directly in .srt files",
    {
      executableFile: resolve(__dirname, "../src/adjustTimestamps/index.js"),
    }
  )
  .command("vobsub-to-srt", "Convert VobSub (.idx/.sub) subtitles to .srt", {
    executableFile: resolve(__dirname, "../src/vobSubToSrt/index.js"),
  });

program.parse();
