import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    RARITY_DESIGNS,
    buildCardModel,
    buildEditionNumber,
    buildSetCode,
    computeCardSerial,
    formatTime,
    selectActivePlayer,
    selectRarityDesign
} from "../lib/yugioh-card.mjs";

describe("yugioh-card model", () => {
    it("prefers a playing player over a paused player", () => {
        const paused = { isPlaying: false, trackTitle: "Paused Song" };
        const playing = { isPlaying: true, trackTitle: "Active Song" };
        assert.equal(selectActivePlayer([paused, playing]), playing);
        assert.equal(selectActivePlayer([paused]), paused);
        assert.equal(selectActivePlayer([]), null);
    });

    it("formats track durations in MM:SS and H:MM:SS", () => {
        assert.equal(formatTime(0), "00:00");
        assert.equal(formatTime(65), "01:05");
        assert.equal(formatTime(3661), "1:01:01");
        assert.equal(formatTime(-5), "00:00");
    });

    it("maps playing track metadata to a super-rare card model", () => {
        const player = {
            isPlaying: true,
            trackTitle: "Blue-Eyes Beat",
            trackArtist: "Seto",
            trackAlbum: "Battle City",
            trackArtUrl: "file:///tmp/art.jpg",
            identity: "Spotify",
            length: 225,
            position: 90
        };
        const card = buildCardModel(player, 0.5, 0.4, 0);
        assert.equal(card.title, "Blue-Eyes Beat");
        assert.equal(card.style.state, "playing");
        assert.equal(card.style.attrSymbol, "音");
        assert.equal(card.style.badge, "EFFECT");
        assert.equal(card.level, 5);
        assert.equal(card.setCode, "SPOTIF-LIVE");
        assert.equal(card.serial.length, 8);
        assert.match(card.editionTag, /^\d{3}\/100E$/);
        assert.ok(card.rarity && typeof card.rarity.fullArt === "boolean");
        assert.equal(card.positionText, "01:30");
        assert.equal(card.lengthText, "03:45");
        assert.ok(Math.abs(card.progress - 0.4) < 1e-6);
        assert.ok(card.atk >= 1600 && card.atk <= 4000);
        assert.ok(card.def >= 500 && card.def <= 4000);
        assert.ok(card.typeLine.includes("SETO"));
    });

    it("cycles through all 24 full-art rare designs with valid patterns and borders", () => {
        const seenIds = new Set();
        const seenPatterns = new Set();
        const seenBorders = new Set();
        assert.ok(RARITY_DESIGNS.length >= 24);
        for (let i = 0; i < RARITY_DESIGNS.length; i++) {
            const design = selectRarityDesign("Track A|Artist A", i);
            assert.equal(design.fullArt, true);
            assert.ok(design.pattern >= 0 && design.pattern <= 7);
            assert.ok(design.borderStyle >= 0 && design.borderStyle <= 5);
            assert.equal(design.accent.length, 4);
            seenIds.add(design.id);
            seenPatterns.add(design.pattern);
            seenBorders.add(design.borderStyle);
        }
        assert.equal(seenIds.size, 24);
        assert.equal(seenPatterns.size, 8);
        assert.equal(seenBorders.size, 6);
        assert.match(buildEditionNumber("Track A|Artist A"), /^\d{3}\/100E$/);
    });

    it("maps paused and missing players to distinct frame styles and bounded levels", () => {
        const pausedCard = buildCardModel({
            isPlaying: false,
            trackTitle: "Long Mix",
            trackArtist: "DJ",
            identity: "Chromium",
            length: 4000,
            position: 100
        }, 0, 0);
        assert.equal(pausedCard.style.state, "paused");
        assert.equal(pausedCard.level, 12);
        assert.equal(buildSetCode("Chromium", "paused"), "CHROMI-HOLD");

        const idleCard = buildCardModel(null, 0, 0);
        assert.equal(idleCard.style.state, "stopped");
        assert.equal(idleCard.atk, 0);
        assert.equal(idleCard.def, 0);
        assert.equal(computeCardSerial("test").length, 8);
    });
});
