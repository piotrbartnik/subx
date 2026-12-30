const fs = require("fs");
const os = require("os");
const path = require("path");
const { parseSrt } = require("../srt");
const { adjustAllTimestamps } = require("../adjustTimestamps/adjustTimestamps");
const { adjustAllSubtitles } = require("../adjustSubtitles/adjustSubtitles");
const { renameAllSubtitles } = require("../renameAllSrt/renameAllSrt");
const { runPipeline } = require("../runPipeline/runPipeline");

const SAMPLE_SRT =
  "1\n00:00:10,000 --> 00:00:12,500\nLine one\n\n2\n00:00:20,000 --> 00:00:22,000\nLine two\n";

describe("subcommands", () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "subx-cmd-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("adjustAllTimestamps", () => {
    it("shifts timestamps by positive and negative seconds directly in JS", async () => {
      const srtPath = path.join(tmpDir, "ep01.srt");
      fs.writeFileSync(srtPath, SAMPLE_SRT, "utf8");

      await adjustAllTimestamps("-2.5", { dir: tmpDir });

      const cues = parseSrt(fs.readFileSync(srtPath, "utf8"));
      expect(cues[0].startMs).toBe(7500);
      expect(cues[0].endMs).toBe(10000);
      expect(cues[1].startMs).toBe(17500);
    });

    it("throws on missing or invalid offset", async () => {
      await expect(adjustAllTimestamps(undefined, { dir: tmpDir })).rejects.toThrow();
      await expect(adjustAllTimestamps("abc", { dir: tmpDir })).rejects.toThrow();
    });
  });

  describe("adjustAllSubtitles", () => {
    it("repairs mangled timestamps, writes target file, and safely removes source", async () => {
      const srcPath = path.join(tmpDir, "01.pol.srt");
      fs.writeFileSync(
        srcPath,
        "1\n00: 00: 10.500 -> 00: 00: 12 000\nTest 12 345\n",
        "utf8"
      );

      await adjustAllSubtitles("My Show EP[episode]", { dir: tmpDir });

      const destPath = path.join(tmpDir, "My Show EP01.srt");
      expect(fs.existsSync(destPath)).toBe(true);
      expect(fs.existsSync(srcPath)).toBe(false);

      const content = fs.readFileSync(destPath, "utf8");
      expect(content).toContain("00:00:10,500 --> 00:00:12,000");
      expect(content).toContain("Test 12 345");
    });
  });

  describe("renameAllSubtitles", () => {
    it("renames matching files via regex and safely skips non-matching files", async () => {
      fs.writeFileSync(path.join(tmpDir, "Show.S01E01.720p.srt"), SAMPLE_SRT);
      fs.writeFileSync(path.join(tmpDir, "bonus.srt"), SAMPLE_SRT);

      const summary = await renameAllSubtitles(".*E(\\d{2}).*", { dir: tmpDir });

      expect(summary.renamed).toHaveLength(1);
      expect(summary.skipped).toHaveLength(1);
      expect(fs.existsSync(path.join(tmpDir, "01.srt"))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, "bonus.srt"))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, "Show.S01E01.720p.srt"))).toBe(false);
    });

    it("renames .srt files in natural order to match video filenames with --from-videos", async () => {
      fs.writeFileSync(path.join(tmpDir, "Drama.EP1.mkv"), "");
      fs.writeFileSync(path.join(tmpDir, "Drama.EP2.mkv"), "");
      fs.writeFileSync(path.join(tmpDir, "Drama.EP10.mkv"), "");
      fs.writeFileSync(path.join(tmpDir, "sub1.srt"), "1");
      fs.writeFileSync(path.join(tmpDir, "sub2.srt"), "2");
      fs.writeFileSync(path.join(tmpDir, "sub10.srt"), "10");

      const summary = await renameAllSubtitles(undefined, {
        fromVideos: "mkv",
        dir: tmpDir,
      });

      expect(summary.renamed).toHaveLength(3);
      expect(fs.readFileSync(path.join(tmpDir, "Drama.EP1.srt"), "utf8")).toBe("1");
      expect(fs.readFileSync(path.join(tmpDir, "Drama.EP2.srt"), "utf8")).toBe("2");
      expect(fs.readFileSync(path.join(tmpDir, "Drama.EP10.srt"), "utf8")).toBe("10");
    });

    it("supports --dry-run without mutating files", async () => {
      fs.writeFileSync(path.join(tmpDir, "Show.E05.srt"), SAMPLE_SRT);

      const summary = await renameAllSubtitles(".*E(\\d{2}).*", {
        dir: tmpDir,
        dryRun: true,
      });

      expect(summary.renamed).toHaveLength(1);
      expect(fs.existsSync(path.join(tmpDir, "Show.E05.srt"))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, "05.srt"))).toBe(false);
    });
  });

  describe("runPipeline", () => {
    it("automatically translates, adjusts, and replaces the original .srt", async () => {
      const srtPath = path.join(tmpDir, "ep01.srt");
      fs.writeFileSync(srtPath, SAMPLE_SRT, "utf8");

      const mockProvider = {
        name: "mock",
        defaultChunkSize: 900,
        defaultDelayMs: 0,
        async translate(text) {
          return text
            .replace("Line one", "Linia pierwsza")
            .replace("Line two", "Linia druga");
        },
      };

      const result = await runPipeline({
        dir: tmpDir,
        inputLanguage: "en",
        outputLanguage: "pl",
        providerInstance: mockProvider,
        delayMs: 0,
        interFileDelayMs: 0,
        retries: 1,
        nonInteractive: true,
      });

      expect(result.translated).toBe(1);
      expect(result.replaced).toBe(1);
      expect(fs.existsSync(path.join(tmpDir, "ep01.pl.srt"))).toBe(false);

      const finalContent = fs.readFileSync(srtPath, "utf8");
      expect(finalContent).toContain("Linia pierwsza");
      expect(finalContent).toContain("Linia druga");
    });

    it("automatically skips extraction when matching .srt files already exist and adjusts any target language", async () => {
      fs.writeFileSync(path.join(tmpDir, "ep01.mkv"), "not a real mkv");
      fs.writeFileSync(path.join(tmpDir, "ep01.srt"), SAMPLE_SRT, "utf8");

      const mockProvider = {
        name: "mock",
        defaultChunkSize: 900,
        defaultDelayMs: 0,
        async translate(text) {
          return text
            .replace("Line one", "Zeile eins")
            .replace("Line two", "Zeile zwei");
        },
      };

      const result = await runPipeline({
        dir: tmpDir,
        inputLanguage: "en",
        outputLanguage: "de",
        providerInstance: mockProvider,
        delayMs: 0,
        interFileDelayMs: 0,
        retries: 1,
        nonInteractive: true,
      });

      expect(result.extracted).toBe(0);
      expect(result.translated).toBe(1);
      expect(result.replaced).toBe(1);
      expect(fs.existsSync(path.join(tmpDir, "ep01.de.srt"))).toBe(false);
      expect(fs.readFileSync(path.join(tmpDir, "ep01.srt"), "utf8")).toContain(
        "Zeile eins"
      );
    });

    it("leaves failed source .srt files intact while promoting successful translations", async () => {
      fs.writeFileSync(path.join(tmpDir, "ep01.srt"), SAMPLE_SRT, "utf8");
      fs.writeFileSync(
        path.join(tmpDir, "ep02.srt"),
        SAMPLE_SRT.replace("Line one", "Fail me"),
        "utf8"
      );

      const mockProvider = {
        name: "mock",
        defaultChunkSize: 900,
        defaultDelayMs: 0,
        async translate(text) {
          if (text.includes("Fail me")) {
            throw new Error("Simulated provider failure");
          }
          return text
            .replace("Line one", "Linia 1")
            .replace("Line two", "Linia 2");
        },
      };

      const result = await runPipeline({
        dir: tmpDir,
        inputLanguage: "en",
        outputLanguage: "pl",
        providerInstance: mockProvider,
        delayMs: 0,
        interFileDelayMs: 0,
        retries: 1,
        nonInteractive: true,
      });

      expect(result.translated).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.replaced).toBe(1);
      expect(fs.existsSync(path.join(tmpDir, "ep01.pl.srt"))).toBe(false);
      expect(fs.readFileSync(path.join(tmpDir, "ep01.srt"), "utf8")).toContain(
        "Linia 1"
      );
      expect(fs.readFileSync(path.join(tmpDir, "ep02.srt"), "utf8")).toContain(
        "Fail me"
      );
    });
  });
});
