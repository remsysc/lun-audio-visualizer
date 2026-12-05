import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { derivePalette, rgbToHsl } from "../lib/palette.mjs";

function hueDist(h1, h2) {
    const d = Math.abs(h1 - h2);
    return Math.min(d, 360 - d);
}

describe("derivePalette", () => {
    it("picks saturated accent over gray and sets tints length", () => {
        const swatches = [
            { r: 0.5, g: 0.5, b: 0.5 },
            { r: 0.0, g: 0.85, b: 0.85 },
            { r: 0.95, g: 0.15, b: 0.75 },
            { r: 0.2, g: 0.2, b: 0.22 }
        ];
        const pal = derivePalette(swatches, 5);
        const edgeHsl = rgbToHsl(pal.edge);
        assert.ok(edgeHsl.s >= 0.8);
        assert.equal(pal.tints.length, 5);
        assert.ok(rgbToHsl(pal.gutter).l <= 0.081);
        const orbHsl = rgbToHsl(pal.orbCore);
        assert.ok(orbHsl.s >= 0.84);
        assert.ok(hueDist(orbHsl.h, 356) <= 20);
        assert.ok(hueDist(edgeHsl.h, orbHsl.h) >= 35);
    });

    it("synthesizes a distant secondary hue when input is single-hue", () => {
        const swatches = [
            { r: 0.95, g: 0.2, b: 0.2 },
            { r: 0.75, g: 0.25, b: 0.22 },
            { r: 0.4, g: 0.1, b: 0.1 }
        ];
        const pal = derivePalette(swatches, 4);
        const edgeH = rgbToHsl(pal.edge).h;
        const barLowH = rgbToHsl(pal.barLow).h;
        assert.ok(hueDist(edgeH, barLowH) >= 59);
    });

    it("returns neon default palette when swatches are empty", () => {
        const pal = derivePalette([], 4);
        assert.equal(pal.tints.length, 4);
        assert.ok(rgbToHsl(pal.gutter).l <= 0.08);
        assert.ok(rgbToHsl(pal.orbCore).s >= 0.7);
    });
});
