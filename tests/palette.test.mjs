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

    it("derives vivid dynamic sun flare color and distinct panel tints even on white-heavy images", () => {
        const swatches = [
            { r: 0.98, g: 0.98, b: 0.98 },
            { r: 0.92, g: 0.91, b: 0.93 },
            { r: 0.55, g: 0.48, b: 0.62 },
            { r: 0.2, g: 0.18, b: 0.24 }
        ];
        const pal = derivePalette(swatches, 4);
        const flareHsl = rgbToHsl(pal.flare);
        const accentH = rgbToHsl({ r: 0.55, g: 0.48, b: 0.62 }).h;
        assert.ok(hueDist(flareHsl.h, accentH) <= 5, `expected flare hue near ${accentH}, got ${flareHsl.h}`);
        assert.ok(flareHsl.s >= 0.85, `expected saturated flare, got ${flareHsl.s}`);
        for (const t of pal.tints) {
            assert.ok(rgbToHsl(t).s >= 0.7, "panel tint should stay vivid");
        }
        assert.ok(hueDist(rgbToHsl(pal.tints[0]).h, rgbToHsl(pal.tints[1]).h) >= 40);
        assert.ok(hueDist(rgbToHsl(pal.tints[2]).h, rgbToHsl(pal.tints[3]).h) >= 40);
    });

    it("dynamically derives high-contrast panel tints from distinct image swatches", () => {
        const imageA = [
            { r: 0.90, g: 0.15, b: 0.15 },
            { r: 0.15, g: 0.85, b: 0.25 },
            { r: 0.15, g: 0.30, b: 0.92 },
            { r: 0.92, g: 0.78, b: 0.12 }
        ];
        const imageB = [
            { r: 0.78, g: 0.18, b: 0.88 },
            { r: 0.12, g: 0.82, b: 0.85 },
            { r: 0.95, g: 0.45, b: 0.12 },
            { r: 0.20, g: 0.22, b: 0.25 }
        ];
        const palA = derivePalette(imageA, 4);
        const palB = derivePalette(imageB, 4);
        assert.ok(hueDist(rgbToHsl(palA.tints[0]).h, rgbToHsl(palB.tints[0]).h) >= 40);
        for (let i = 0; i < 4; i++) {
            for (let j = i + 1; j < 4; j++) {
                assert.ok(hueDist(rgbToHsl(palA.tints[i]).h, rgbToHsl(palA.tints[j]).h) >= 40);
            }
        }
    });
});
