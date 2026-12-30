const TIMESTAMP_LINE_REGEX =
  /^\s*(\d{1,2})\s*:\s*(\d{1,2})\s*:\s*(\d{1,2})\s*[.,\s]\s*(\d{1,3})\s*-+>\s*(\d{1,2})\s*:\s*(\d{1,2})\s*:\s*(\d{1,2})\s*[.,\s]\s*(\d{1,3})(.*)$/;

const LOOSE_TIMESTAMP_TOKEN_REGEX =
  /(\d{1,2})\s*:\s*(\d{1,2})\s*:\s*(\d{1,2})\s*[.,\s]?\s*(\d{3})/g;

const pad = (num, width = 2) => String(num).padStart(width, "0");

const parseTimestamp = (ts) => {
  if (typeof ts !== "string") return null;
  const match = ts
    .trim()
    .match(/^(\d{1,2})\s*:\s*(\d{1,2})\s*:\s*(\d{1,2})\s*[.,\s]\s*(\d{1,3})$/);
  if (!match) return null;

  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const seconds = parseInt(match[3], 10);
  const millis = parseInt(match[4].padEnd(3, "0"), 10);

  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
};

const formatTimestamp = (ms) => {
  const clamped = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(clamped / 1000);
  const millis = clamped % 1000;
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)},${pad(millis, 3)}`;
};

const parseTimestampLine = (line) => {
  const match = line.match(TIMESTAMP_LINE_REGEX);
  if (!match) return null;

  const startMs =
    ((parseInt(match[1], 10) * 60 + parseInt(match[2], 10)) * 60 +
      parseInt(match[3], 10)) *
      1000 +
    parseInt(match[4].padEnd(3, "0"), 10);

  const endMs =
    ((parseInt(match[5], 10) * 60 + parseInt(match[6], 10)) * 60 +
      parseInt(match[7], 10)) *
      1000 +
    parseInt(match[8].padEnd(3, "0"), 10);

  const settings = match[9] ? match[9].trim() : "";

  return { startMs, endMs, settings };
};

const parseSrt = (content) => {
  if (typeof content !== "string") return [];

  const normalized = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  const blocks = normalized.split(/\n{2,}/);
  const cues = [];

  for (const rawBlock of blocks) {
    const trimmedBlock = rawBlock.trim();
    if (!trimmedBlock) continue;

    const lines = trimmedBlock.split("\n");
    let tsLineIndex = -1;
    let parsedTs = null;

    for (let i = 0; i < Math.min(lines.length, 3); i++) {
      const candidate = parseTimestampLine(lines[i]);
      if (candidate) {
        tsLineIndex = i;
        parsedTs = candidate;
        break;
      }
    }

    if (tsLineIndex === -1 || !parsedTs) {
      continue;
    }

    const indexLine = tsLineIndex > 0 ? lines[tsLineIndex - 1].trim() : "";
    const parsedIndex = /^\d+$/.test(indexLine)
      ? parseInt(indexLine, 10)
      : cues.length + 1;

    const text = lines.slice(tsLineIndex + 1).join("\n");

    cues.push({
      index: parsedIndex,
      startMs: parsedTs.startMs,
      endMs: parsedTs.endMs,
      settings: parsedTs.settings,
      text,
    });
  }

  return cues;
};

const serializeSrt = (cues) => {
  if (!Array.isArray(cues) || cues.length === 0) return "";

  return (
    cues
      .map((cue, idx) => {
        const number = Number.isInteger(cue.index) ? cue.index : idx + 1;
        const start = formatTimestamp(cue.startMs);
        const end = formatTimestamp(cue.endMs);
        const settingsSuffix = cue.settings ? ` ${cue.settings}` : "";
        return `${number}\n${start} --> ${end}${settingsSuffix}\n${cue.text}`;
      })
      .join("\n\n") + "\n"
  );
};

const shiftCues = (cues, deltaMs = 0, options = {}) => {
  const scale = typeof options.scale === "number" ? options.scale : 1;

  return cues.map((cue) => {
    const startMs = Math.max(0, Math.round(cue.startMs * scale + deltaMs));
    const endMs = Math.max(startMs, Math.round(cue.endMs * scale + deltaMs));
    return {
      ...cue,
      startMs,
      endMs,
    };
  });
};

const repairTimestampLine = (line) => {
  // Only repair lines that look like SRT timestamp ranges (containing an arrow)
  if (!/->/.test(line)) {
    return line;
  }

  const parsed = parseTimestampLine(line);
  if (parsed) {
    const suffix = parsed.settings ? ` ${parsed.settings}` : "";
    return `${formatTimestamp(parsed.startMs)} --> ${formatTimestamp(parsed.endMs)}${suffix}`;
  }

  // Fallback for mangled separators (e.g. missing comma between seconds and ms)
  const parts = line.split(/\s*-+>\s*/);
  if (parts.length !== 2) return line;

  const fixToken = (part) =>
    part.replace(LOOSE_TIMESTAMP_TOKEN_REGEX, (_, h, m, s, ms) => {
      return `${pad(parseInt(h, 10), 2)}:${pad(parseInt(m, 10), 2)}:${pad(parseInt(s, 10), 2)},${ms}`;
    });

  return `${fixToken(parts[0].trim())} --> ${fixToken(parts[1].trim())}`;
};

const repairSrtTimestamps = (content) => {
  if (typeof content !== "string") return "";

  const normalized = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  return normalized
    .split("\n")
    .map((line) => repairTimestampLine(line))
    .join("\n");
};

module.exports = {
  parseTimestamp,
  formatTimestamp,
  parseTimestampLine,
  parseSrt,
  serializeSrt,
  shiftCues,
  repairTimestampLine,
  repairSrtTimestamps,
};
