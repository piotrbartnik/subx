const {
  parseTimestamp,
  formatTimestamp,
  parseSrt,
  serializeSrt,
  shiftCues,
  repairSrtTimestamps,
} = require("../srt");

describe("srt utilities", () => {
  it("parses and formats timestamps accurately", () => {
    expect(parseTimestamp("01:02:03,456")).toBe(3723456);
    expect(parseTimestamp("00:00:10.50")).toBe(10500);
    expect(formatTimestamp(3723456)).toBe("01:02:03,456");
    expect(formatTimestamp(-500)).toBe("00:00:00,000");
  });

  it("parses SRT with BOM, CRLF, multi-line dialogue, and re-serializes cleanly", () => {
    const raw =
      "\uFEFF1\r\n00:00:01,000 --> 00:00:03,500\r\nHello world!\r\nSecond line.\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,250\r\n<i>Italic line</i>\r\n";
    const cues = parseSrt(raw);

    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({
      index: 1,
      startMs: 1000,
      endMs: 3500,
      settings: "",
      text: "Hello world!\nSecond line.",
    });
    expect(cues[1].text).toBe("<i>Italic line</i>");

    const serialized = serializeSrt(cues);
    expect(serialized).toBe(
      "1\n00:00:01,000 --> 00:00:03,500\nHello world!\nSecond line.\n\n2\n00:00:04,000 --> 00:00:06,250\n<i>Italic line</i>\n"
    );
  });

  it("shifts and scales cue timestamps while clamping at 0", () => {
    const cues = parseSrt(
      "1\n00:00:01,000 --> 00:00:03,000\nFirst\n\n2\n00:00:10,000 --> 00:00:12,000\nSecond\n"
    );

    const shiftedBack = shiftCues(cues, -2000);
    expect(shiftedBack[0].startMs).toBe(0);
    expect(shiftedBack[0].endMs).toBe(1000);
    expect(shiftedBack[1].startMs).toBe(8000);
    expect(shiftedBack[1].endMs).toBe(10000);

    const scaled = shiftCues(cues, 0, { scale: 1.5 });
    expect(scaled[1].startMs).toBe(15000);
    expect(scaled[1].endMs).toBe(18000);
  });

  it("repairs broken timestamps without corrupting numbers in dialogue", () => {
    const mangled = [
      "1",
      "00: 01: 02.456 -> 00: 01: 05 789",
      "The price is 12 345 dollars and year 2026.",
      "",
      "2",
      "00:02:10,100 --> 00:02:12,200",
      "Room 12.345 is open -> enter now",
    ].join("\n");

    const repaired = repairSrtTimestamps(mangled);
    const lines = repaired.split("\n");
    expect(lines[1]).toBe("00:01:02,456 --> 00:01:05,789");
    expect(lines[2]).toBe("The price is 12 345 dollars and year 2026.");
    expect(lines[5]).toBe("00:02:10,100 --> 00:02:12,200");
  });
});
