import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig } from "../lib/config.mjs";

describe("normalizeConfig", () => {
    it("returns defaults when raw is null and no prev", () => {
        const cfg = normalizeConfig(null);
        assert.equal(cfg.image, "");
        assert.equal(cfg.imageDir, "~/Pictures/Wallpapers");
        assert.equal(cfg.screen, "HDMI-A-1");
        assert.equal(cfg.geometry, "full");
        assert.equal(cfg.panels, 4);
        assert.deepEqual(cfg.flare, [0.32, 0.42]);
        assert.deepEqual(cfg.orb, [0.125, 0.42]);
        assert.equal(cfg.topOffset, 40);
        assert.equal(cfg.intensity, 1.0);
    });

    it("keeps prev when raw is null", () => {
        const prev = normalizeConfig({
            image: "/tmp/a.png",
            screen: "DP-2",
            panels: 3,
            geometry: { x: 10, y: 20, width: 800, height: 600 }
        });
        const next = normalizeConfig(null, prev);
        assert.deepEqual(next, prev);
    });

    it("clamps out-of-range values and falls back on invalid fields", () => {
        const cfg = normalizeConfig({
            image: 123,
            imageDir: "",
            screen: null,
            geometry: { x: -50, y: -10, width: 50, height: 100 },
            panels: 99,
            flare: [-0.5, 2.5],
            orb: [1.5, -0.2],
            topOffset: 999,
            intensity: 4.0
        });
        assert.equal(cfg.image, "");
        assert.equal(cfg.imageDir, "~/Pictures/Wallpapers");
        assert.equal(cfg.screen, "HDMI-A-1");
        assert.deepEqual(cfg.geometry, { x: 0, y: 0, width: 200, height: 200 });
        assert.equal(cfg.panels, 6);
        assert.deepEqual(cfg.flare, [0, 1]);
        assert.deepEqual(cfg.orb, [1, 0]);
        assert.equal(cfg.topOffset, 200);
        assert.equal(cfg.intensity, 1.5);
    });

    it("falls back to full geometry when rect is incomplete", () => {
        const cfg = normalizeConfig({ geometry: { x: 10, width: 500 } });
        assert.equal(cfg.geometry, "full");
    });
});
