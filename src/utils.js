const { exec, execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

const LANGUAGE_ALIASES = {
  eng: "en",
  pol: "pl",
  deu: "de",
  ger: "de",
  fra: "fr",
  fre: "fr",
  spa: "es",
  ita: "it",
  por: "pt",
  rus: "ru",
  ukr: "uk",
  jpn: "ja",
  kor: "ko",
  zho: "zh-Hans",
  chi: "zh-Hans",
  ces: "cs",
  cze: "cs",
  slk: "sk",
  slo: "sk",
  nld: "nl",
  dut: "nl",
  swe: "sv",
  nor: "nb",
  dan: "da",
  fin: "fi",
  tur: "tr",
  ara: "ar",
  hin: "hi",
  vie: "vi",
  tha: "th",
  ron: "ro",
  rum: "ro",
  hun: "hu",
  bul: "bg",
  hrv: "hr",
  srp: "sr",
  ell: "el",
  gre: "el",
  heb: "he",
  ind: "id",
};

const normalizeLanguageCode = (code) => {
  if (!code || typeof code !== "string") return code;
  const trimmed = code.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "auto" || lower === "auto-detect") return "auto-detect";
  return LANGUAGE_ALIASES[lower] || trimmed;
};

const execCommand = (command, fn, suppressError, errorFn) =>
  new Promise((resolve, reject) => {
    exec(command, (err, stdout, stderr) => {
      if (err) {
        if (suppressError) {
          if (typeof errorFn === "function") {
            errorFn(err);
          }
          resolve({ stdout: stdout || "", stderr: stderr || "", error: err });
        } else {
          if (typeof errorFn === "function") {
            errorFn(err);
          } else {
            console.error(err);
          }
          reject(err);
        }
        return;
      }

      if (typeof fn === "function") {
        fn(stdout);
      }
      resolve({ stdout, stderr });
    });
  });

const execFileAsync = (file, args = [], options = {}) =>
  new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { maxBuffer: 50 * 1024 * 1024, ...options },
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = stdout;
          err.stderr = stderr;
          reject(err);
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });

const commandExists = async (binary) => {
  const lookupCmd = process.platform === "win32" ? "where" : "which";
  try {
    await execFileAsync(lookupCmd, [binary]);
    return true;
  } catch {
    return false;
  }
};

const extractFileNames = (stdout, track, filetype = "mkv", actionFn) => {
  const allFiles = stdout
    .split(/\r?\n/)
    .filter((file) => file.trim().length > 0 && file.match(filetype));

  if (actionFn) {
    allFiles.forEach((file) => actionFn(file, track));
  }

  return allFiles;
};

const naturalSort = (a, b) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

const listFilesByExtension = (dir, extensions, options = {}) => {
  const extList = (Array.isArray(extensions) ? extensions : [extensions]).map(
    (ext) => (ext.startsWith(".") ? ext.toLowerCase() : `.${ext.toLowerCase()}`)
  );
  const excludeSuffixes = (options.excludeSuffixes || []).map((s) =>
    s.toLowerCase()
  );

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => {
      const lower = name.toLowerCase();
      const matchesExt = extList.some((ext) => lower.endsWith(ext));
      if (!matchesExt) return false;
      return !excludeSuffixes.some((suffix) => lower.endsWith(suffix));
    })
    .sort(naturalSort);
};

const replaceExtension = (fileName, newExt) => {
  const normalizedExt = newExt.startsWith(".") ? newExt : `.${newExt}`;
  const parsed = path.parse(fileName);
  return path.join(parsed.dir, `${parsed.name}${normalizedExt}`);
};

module.exports = {
  execCommand,
  execFileAsync,
  commandExists,
  extractFileNames,
  listFilesByExtension,
  naturalSort,
  replaceExtension,
  normalizeLanguageCode,
};
