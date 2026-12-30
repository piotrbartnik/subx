const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  execCommand,
  execFileAsync,
  replaceExtension,
  listFilesByExtension,
  normalizeLanguageCode,
} = require("../utils");

describe("utils", () => {
  describe("execCommand", () => {
    it("resolves with stdout", async () => {
      const { stdout } = await execCommand("echo test message");
      expect(stdout.trim()).toBe("test message");
    });

    it("calls callback function with stdout", async () => {
      const callback = jest.fn();
      await execCommand("echo hello world", callback);
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback.mock.calls[0][0].trim()).toBe("hello world");
    });

    it("suppresses error and calls errorFn when suppressError is true", async () => {
      const errCallback = jest.fn();
      const result = await execCommand(
        "node -e 'process.exit(1)'",
        null,
        true,
        errCallback
      );
      expect(errCallback).toHaveBeenCalledTimes(1);
      expect(result.error).toBeDefined();
    });
  });

  describe("execFileAsync", () => {
    it("executes binaries safely without shell interpretation", async () => {
      const trickyArg = "hello $(echo pwned) [MkvDrama.Org]";
      const { stdout } = await execFileAsync(process.execPath, [
        "-e",
        "process.stdout.write(process.argv[1])",
        trickyArg,
      ]);
      expect(stdout).toBe(trickyArg);
    });
  });

  describe("replaceExtension", () => {
    it("replaces only the trailing extension even when mkv appears in filename", () => {
      expect(
        replaceExtension("[MkvDrama.Org]My.Sassy.Princess.EP01.mkv", ".srt")
      ).toBe("[MkvDrama.Org]My.Sassy.Princess.EP01.srt");
      expect(replaceExtension("mkv_movie.mkv", "srt")).toBe("mkv_movie.srt");
    });
  });

  describe("normalizeLanguageCode", () => {
    it("maps 3-letter ISO codes to 2-letter codes", () => {
      expect(normalizeLanguageCode("eng")).toBe("en");
      expect(normalizeLanguageCode("pol")).toBe("pl");
      expect(normalizeLanguageCode("deu")).toBe("de");
      expect(normalizeLanguageCode("auto")).toBe("auto-detect");
      expect(normalizeLanguageCode("pl")).toBe("pl");
    });
  });

  describe("listFilesByExtension", () => {
    it("filters by extension at end of filename and sorts naturally", () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "subx-utils-"));
      try {
        [
          "ep10.srt",
          "ep2.srt",
          "ep1.srt",
          "ep1.pl.srt",
          "srt_notes.txt",
        ].forEach((f) => fs.writeFileSync(path.join(tmpDir, f), ""));

        expect(
          listFilesByExtension(tmpDir, "srt", { excludeSuffixes: [".pl.srt"] })
        ).toEqual(["ep1.srt", "ep2.srt", "ep10.srt"]);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });
});
