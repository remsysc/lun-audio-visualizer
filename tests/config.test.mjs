import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CONFIG_VERSION, normalizeConfig } from "../lib/config.mjs";

describe("normalizeConfig", () => {
    it("returns v2 defaults when raw is null and no prev", () => {
        const cfg = normalizeConfig(null);
        assert.equal(cfg.configVersion, CONFIG_VERSION);
        assert.equal(cfg.screen, "auto");
        assert.equal(cfg.geometry, "full");
        assert.deepEqual(cfg.wallpaper, {
            source: "custom",
            image: "",
            imageDir: "~/Pictures/Wallpapers"
        });
        assert.deepEqual(cfg.layout, {
            panels: 4,
            topOffset: 40,
            intensity: 1.0
        });
        assert.deepEqual(cfg.modules, {
            flare: { enabled: true, style: "sun", position: [0.32, 0.42] },
            orb: { enabled: true, style: "wireframe", position: [0.125, 0.42] },
            particles: { enabled: true, style: "shards" },
            bottomBars: { enabled: true },
            topBars: { enabled: true },
            musicCard: { enabled: true },
            chibi: { enabled: false, character: "cc", size: 112, speed: 420, sprite: "" }
        });
    });

    it("keeps prev when raw is null", () => {
        const prev = normalizeConfig({
            configVersion: 2,
            screen: "DP-2",
            geometry: { x: 10, y: 20, width: 800, height: 600 },
            wallpaper: { source: "system", image: "/tmp/a.png", imageDir: "/tmp/walls" },
            layout: { panels: 3, topOffset: 24, intensity: 0.8 },
            modules: {
                flare: { enabled: false, style: "tiamat", position: [0.5, 0.3] },
                orb: { enabled: false, style: "kishin-egg", position: [0.2, 0.5] },
                particles: { enabled: false, style: "ofuda" },
                bottomBars: { enabled: false },
                topBars: { enabled: false },
                musicCard: { enabled: false },
                chibi: { enabled: true, character: "maka", size: 128, speed: 600, sprite: "/tmp/maka.png" }
            }
        });
        const next = normalizeConfig(null, prev);
        assert.deepEqual(next, prev);
    });

    it("clamps out-of-range values and falls back on invalid fields", () => {
        const cfg = normalizeConfig({
            screen: "   ",
            geometry: { x: -50, y: -10, width: 50, height: 100 },
            wallpaper: { source: "unknown", image: 123, imageDir: "" },
            layout: { panels: 99, topOffset: 999, intensity: 4.0 },
            modules: {
                flare: { enabled: "yes", style: "invalid", position: [-0.5, 2.5] },
                orb: { enabled: 0, style: "nope", position: [1.5, -0.2] },
                particles: { enabled: null, style: "bad" },
                bottomBars: { enabled: "no" },
                topBars: { enabled: 1 },
                musicCard: { enabled: [] },
                chibi: { enabled: "yes", character: "invalid", size: 10, speed: 9999, sprite: 42 }
            }
        });
        assert.equal(cfg.screen, "auto");
        assert.deepEqual(cfg.geometry, { x: 0, y: 0, width: 200, height: 200 });
        assert.deepEqual(cfg.wallpaper, {
            source: "custom",
            image: "",
            imageDir: "~/Pictures/Wallpapers"
        });
        assert.deepEqual(cfg.layout, { panels: 6, topOffset: 200, intensity: 1.5 });
        assert.equal(cfg.modules.flare.enabled, true);
        assert.equal(cfg.modules.flare.style, "sun");
        assert.deepEqual(cfg.modules.flare.position, [0, 1]);
        assert.equal(cfg.modules.orb.enabled, true);
        assert.equal(cfg.modules.orb.style, "wireframe");
        assert.deepEqual(cfg.modules.orb.position, [1, 0]);
        assert.equal(cfg.modules.particles.enabled, true);
        assert.equal(cfg.modules.particles.style, "shards");
        assert.equal(cfg.modules.bottomBars.enabled, true);
        assert.equal(cfg.modules.topBars.enabled, true);
        assert.equal(cfg.modules.musicCard.enabled, true);
        assert.equal(cfg.modules.chibi.enabled, false);
        assert.equal(cfg.modules.chibi.character, "cc");
        assert.equal(cfg.modules.chibi.size, 48);
        assert.equal(cfg.modules.chibi.speed, 1200);
        assert.equal(cfg.modules.chibi.sprite, "");
    });

    it("migrates legacy v1 flat config into v2 shape", () => {
        const cfg = normalizeConfig({
            image: "/tmp/soul.png",
            imageDir: "/tmp/walls",
            wallpaperSource: "system",
            screen: "HDMI-A-1",
            geometry: "full",
            panels: 3,
            flare: [0.4, 0.25],
            flareStyle: "tiamat",
            orb: [0.2, 0.5],
            orbStyle: "kishin-egg",
            particleStyle: "ofuda",
            topOffset: 20,
            intensity: 0.75,
            makaEnabled: true,
            makaCharacter: "maka",
            makaSize: 140,
            makaSpeed: 500,
            makaSprite: "/tmp/custom.webp"
        });
        assert.equal(cfg.configVersion, 2);
        assert.equal(cfg.screen, "HDMI-A-1");
        assert.deepEqual(cfg.wallpaper, {
            source: "system",
            image: "/tmp/soul.png",
            imageDir: "/tmp/walls"
        });
        assert.deepEqual(cfg.layout, { panels: 3, topOffset: 20, intensity: 0.75 });
        assert.deepEqual(cfg.modules.flare, { enabled: true, style: "tiamat", position: [0.4, 0.25] });
        assert.deepEqual(cfg.modules.orb, { enabled: true, style: "kishin-egg", position: [0.2, 0.5] });
        assert.deepEqual(cfg.modules.particles, { enabled: true, style: "ofuda" });
        assert.deepEqual(cfg.modules.chibi, {
            enabled: true,
            character: "maka",
            size: 140,
            speed: 500,
            sprite: "/tmp/custom.webp"
        });
    });

    it("lets v2 nested fields take precedence over legacy flat keys", () => {
        const cfg = normalizeConfig({
            flareStyle: "sun",
            makaEnabled: true,
            modules: {
                flare: { enabled: false, style: "oshi-no-ko" },
                chibi: { enabled: false }
            }
        });
        assert.equal(cfg.modules.flare.enabled, false);
        assert.equal(cfg.modules.flare.style, "oshi-no-ko");
        assert.equal(cfg.modules.chibi.enabled, false);
    });

    it("supports auto, all, and named screens and falls back on incomplete geometry", () => {
        assert.equal(normalizeConfig({ screen: "auto" }).screen, "auto");
        assert.equal(normalizeConfig({ screen: "all" }).screen, "all");
        assert.equal(normalizeConfig({ screen: "DP-1" }).screen, "DP-1");
        assert.equal(normalizeConfig({ geometry: { x: 10, width: 500 } }).geometry, "full");
    });

    it("accepts all documented flare, orb, and particle styles", () => {
        for (const style of ["sun", "oshi-no-ko", "your-name", "both", "tiamat"]) {
            assert.equal(normalizeConfig({ modules: { flare: { style } } }).modules.flare.style, style);
        }
        for (const style of ["wireframe", "soul-evans", "witch-soul", "kishin-egg"]) {
            assert.equal(normalizeConfig({ modules: { orb: { style } } }).modules.orb.style, style);
        }
        for (const style of ["shards", "mini-souls", "ofuda", "petals"]) {
            assert.equal(normalizeConfig({ modules: { particles: { style } } }).modules.particles.style, style);
        }
    });
});
