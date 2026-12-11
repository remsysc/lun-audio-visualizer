import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_BARS,
    createInitialSpectrum,
    parseCavaLine,
    stepFromCavaLine,
    stepSpectrum,
    synthesizeDemoFrame
} from "../lib/spectrum.mjs";

describe("parseCavaLine", () => {
    it("parses valid 96-bar line into normalized values", () => {
        const line = Array.from({ length: 96 }, (_, i) => (i === 0 ? "1500" : i === 1 ? "500" : "0")).join(";") + ";";
        const parsed = parseCavaLine(line, 96);
        assert.ok(Array.isArray(parsed));
        assert.equal(parsed.length, 96);
        assert.equal(parsed[0], 1);
        assert.equal(parsed[1], 0.5);
        assert.equal(parsed[2], 0);
    });

    it("returns null on malformed or wrong-length lines", () => {
        assert.equal(parseCavaLine("100;200;300;", 96), null);
        assert.equal(parseCavaLine("abc;".repeat(96), 96), null);
        assert.equal(parseCavaLine(null, 96), null);
    });
});

describe("stepSpectrum", () => {
    it("decays peaks over time without dropping below current values and computes peakAvg", () => {
        const high = new Array(96).fill(0.9);
        const s1 = stepSpectrum(null, high, 1 / 60);
        assert.equal(s1.peaks[0], 0.9);
        assert.ok(Math.abs(s1.peakAvg - 0.9) < 1e-9);
        assert.equal("energy" in s1, false);

        const low = new Array(96).fill(0.1);
        const s2 = stepSpectrum(s1, low, 0.25);
        assert.ok(s2.peaks[0] < 0.9);
        assert.ok(s2.peaks[0] >= 0.1);
        assert.ok(Math.abs(s2.peaks[0] - (0.9 - 0.6 * 0.25)) < 1e-9);
        assert.ok(Math.abs(s2.peakAvg - (0.9 - 0.6 * 0.25)) < 1e-9);
    });

    it("rises bass quickly on attack and falls slowly on release", () => {
        const silence = new Array(96).fill(0);
        const kick = new Array(96).fill(0).map((_, i) => (i < 8 ? 1.0 : 0));

        const atSilence = stepSpectrum(null, silence, 1 / 60);
        const onAttack = stepSpectrum(atSilence, kick, 1 / 60);
        assert.ok(onAttack.bass >= 0.59);

        const onRelease = stepSpectrum(onAttack, silence, 1 / 60);
        assert.ok(onRelease.bass < onAttack.bass);
        assert.ok(onRelease.bass > onAttack.bass * 0.85);
    });

    it("steps from Cava lines with clamped dt and synthesizes bounded demo frames", () => {
        const init = createInitialSpectrum();
        assert.equal(init.values.length, DEFAULT_BARS);
        assert.equal(init.peakAvg, 0);

        const fullLine = new Array(DEFAULT_BARS).fill("1000").join(";") + ";";
        const first = stepFromCavaLine(init, fullLine, 1000, 0);
        assert.ok(first);
        assert.equal(first.lastFrameMs, 1000);
        assert.equal(first.spectrum.peakAvg, 1);

        const silentLine = new Array(DEFAULT_BARS).fill("0").join(";") + ";";
        const clamped = stepFromCavaLine(first.spectrum, silentLine, 10000, 1000);
        assert.ok(Math.abs(clamped.spectrum.peaks[0] - (1 - 0.6 * 0.25)) < 1e-9);

        assert.equal(stepFromCavaLine(init, "bad", 2000, 1000), null);

        const demo = synthesizeDemoFrame(1.2);
        assert.equal(demo.length, DEFAULT_BARS);
        assert.ok(demo.every(v => v >= 0 && v <= 1));
    });
});
