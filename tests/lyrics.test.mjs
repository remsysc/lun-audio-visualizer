import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    buildLrclibGetUrl,
    buildLrclibSearchUrl,
    findActiveLyricIndex,
    getLyricWindow,
    parseLrc,
    parsePlainLyrics,
    pickBestLyricResult
} from "../lib/lyrics.mjs";

describe("lyrics core", () => {
    it("parses multi-timestamp and fractional LRC lines sorted by time", () => {
        const sample = [
            "[ar:Artist]",
            "[00:12.50]Second line",
            "[00:05.00][00:25.125]Repeated chorus",
            "[00:18.00]   "
        ].join("\n");
        const parsed = parseLrc(sample);
        assert.equal(parsed.length, 3);
        assert.equal(parsed[0].timeSec, 5);
        assert.equal(parsed[0].text, "Repeated chorus");
        assert.equal(parsed[1].timeSec, 12.5);
        assert.equal(parsed[1].text, "Second line");
        assert.ok(Math.abs(parsed[2].timeSec - 25.125) < 1e-6);
    });

    it("finds the active synced lyric index for a playback position", () => {
        const lines = parseLrc("[00:05.00]First\n[00:10.00]Second\n[00:20.00]Third");
        assert.equal(findActiveLyricIndex(lines, 2.0), -1);
        assert.equal(findActiveLyricIndex(lines, 5.0), 0);
        assert.equal(findActiveLyricIndex(lines, 15.0), 1);
        assert.equal(findActiveLyricIndex(lines, 30.0), 2);
        assert.equal(findActiveLyricIndex(parsePlainLyrics("Line A\nLine B"), 10.0), -1);
    });

    it("prefers synced lyrics over plain lyrics from LRCLIB payloads", () => {
        const chosen = pickBestLyricResult([
            { plainLyrics: "Only plain" },
            { syncedLyrics: "[00:01.00]Synced line", plainLyrics: "Fallback plain" }
        ]);
        assert.equal(chosen.synced, true);
        assert.equal(chosen.lines.length, 1);
        assert.equal(chosen.lines[0].text, "Synced line");

        const fallback = pickBestLyricResult({ plainLyrics: "Plain one\n\nPlain two" });
        assert.equal(fallback.synced, false);
        assert.equal(fallback.lines.length, 2);
    });

    it("builds encoded LRCLIB get and search URLs", () => {
        const getUrl = buildLrclibGetUrl("nobodyknows+", "Hero's Come Back!!", "vulgarhythm", 273.4);
        assert.ok(getUrl.startsWith("https://lrclib.net/api/get?"));
        assert.ok(getUrl.includes("artist_name=nobodyknows%2B"));
        assert.ok(getUrl.includes("duration=273"));
        const searchUrl = buildLrclibSearchUrl("Ed Sheeran", "I Don't Care");
        assert.ok(searchUrl.startsWith("https://lrclib.net/api/search?q="));
    });

    it("returns a focused prev, current, and next lyric window", () => {
        const lines = parseLrc("[00:05.00]First\n[00:10.00]Second\n[00:20.00]Third");
        assert.deepEqual(getLyricWindow(lines, -1, true, 0), { prev: "", current: "\u266A", next: "First" });
        assert.deepEqual(getLyricWindow(lines, 1, true, 0.5), { prev: "First", current: "Second", next: "Third" });
        assert.deepEqual(getLyricWindow(lines, 2, true, 0.9), { prev: "Second", current: "Third", next: "" });
        const plain = parsePlainLyrics("One\nTwo\nThree\nFour");
        assert.deepEqual(getLyricWindow(plain, -1, false, 0.5), { prev: "Two", current: "Three", next: "Four" });
    });
});
