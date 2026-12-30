const fs = require("fs");
const os = require("os");
const path = require("path");
const { parseSrt } = require("../srt");
const {
  batchCues,
  parseCueBatchResponse,
  stripLeadingAssTags,
  translateCueBatch,
  translateAllFiles,
} = require("../translateSrt/translateSrt");

describe("translateSrt", () => {
  it("strips and restores leading ASS formatting tags", () => {
    expect(stripLeadingAssTags("{\\an8}Top subtitle")).toEqual({
      prefix: "{\\an8}",
      cleanText: "Top subtitle",
    });
    expect(stripLeadingAssTags("Regular subtitle")).toEqual({
      prefix: "",
      cleanText: "Regular subtitle",
    });
  });

  it("parses cue batch responses even when translator adds spaces inside markers", () => {
    const raw = "[# 0 #]\nPierwsza linia\n\n[#1#]\nDruga linia";
    expect(parseCueBatchResponse(raw, 2)).toEqual([
      "Pierwsza linia",
      "Druga linia",
    ]);
    expect(parseCueBatchResponse("missing markers", 2)).toBeNull();
  });

  it("batches cues under chunk size limit", () => {
    const cues = Array.from({ length: 5 }, (_, i) => ({
      index: i + 1,
      startMs: i * 1000,
      endMs: (i + 1) * 1000,
      settings: "",
      text: "x".repeat(30),
    }));
    const batches = batchCues(cues, 90);
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.flat()).toHaveLength(5);
  });

  it("automatically splits and recovers when translator mangles batch markers", async () => {
    const cues = [
      { index: 1, startMs: 0, endMs: 1000, settings: "", text: "{\\an8}Hello" },
      { index: 2, startMs: 1000, endMs: 2000, settings: "", text: "World" },
      { index: 3, startMs: 2000, endMs: 3000, settings: "", text: "Bye" },
    ];

    const calls = [];
    const mockProvider = {
      name: "mock",
      async translate(text) {
        calls.push(text);
        // Simulate translator mangling markers on multi-cue batches
        if (text.includes("[#")) {
          return "mangled output without markers";
        }
        return `PL:${text}`;
      },
    };

    const translated = await translateCueBatch(cues, mockProvider, "en", "pl", {
      retries: 1,
      delayMs: 0,
    });

    expect(translated.map((c) => c.text)).toEqual([
      "{\\an8}PL:Hello",
      "PL:World",
      "PL:Bye",
    ]);
    // Timestamps remain untouched
    expect(translated[0].startMs).toBe(0);
    expect(translated[2].endMs).toBe(3000);
    expect(calls.length).toBeGreaterThan(3);
  });

  it("translates files end-to-end, preserves timestamps, uses target lang suffix, and skips existing", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "subx-tr-"));
    try {
      const srtPath = path.join(tmpDir, "movie.srt");
      fs.writeFileSync(
        srtPath,
        "1\n00:00:01,000 --> 00:00:02,500\nHello!\n\n2\n00:00:03,000 --> 00:00:04,500\nGoodbye!\n",
        "utf8"
      );

      const mockProvider = {
        name: "mock",
        defaultChunkSize: 900,
        defaultDelayMs: 0,
        async translate(text) {
          return text
            .replace("Hello!", "Hallo!")
            .replace("Goodbye!", "Tschuss!");
        },
      };

      const firstRun = await translateAllFiles("eng", "deu", {
        dir: tmpDir,
        providerInstance: mockProvider,
        delayMs: 0,
        interFileDelayMs: 0,
      });

      expect(firstRun.translated).toHaveLength(1);
      expect(firstRun.failed).toHaveLength(0);

      const outPath = path.join(tmpDir, "movie.de.srt");
      expect(fs.existsSync(outPath)).toBe(true);

      const parsed = parseSrt(fs.readFileSync(outPath, "utf8"));
      expect(parsed).toHaveLength(2);
      expect(parsed[0].startMs).toBe(1000);
      expect(parsed[0].endMs).toBe(2500);
      expect(parsed[0].text).toBe("Hallo!");
      expect(parsed[1].text).toBe("Tschuss!");

      // Second run should skip already translated file
      const secondRun = await translateAllFiles("en", "de", {
        dir: tmpDir,
        providerInstance: mockProvider,
        delayMs: 0,
        interFileDelayMs: 0,
      });
      expect(secondRun.translated).toHaveLength(0);
      expect(secondRun.skipped).toHaveLength(1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
