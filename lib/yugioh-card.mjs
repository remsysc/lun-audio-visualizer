function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

const FRAME_STYLES = {
    playing: {
        state: "playing",
        frameTop: "#d48c46",
        frameBottom: "#9e5c28",
        border: "#1d1a24",
        accentGold: "#e5c168",
        loreBg: "#efe4c8",
        attrBg: "#7b2cbf",
        attrSymbol: "音",
        attrLabel: "SOUND",
        badge: "EFFECT"
    },
    paused: {
        state: "paused",
        frameTop: "#6d8fb8",
        frameBottom: "#415d82",
        border: "#1a1e29",
        accentGold: "#b8cde8",
        loreBg: "#e6ecf2",
        attrBg: "#2563eb",
        attrSymbol: "静",
        attrLabel: "PAUSE",
        badge: "RITUAL"
    },
    stopped: {
        state: "stopped",
        frameTop: "#2b8a78",
        frameBottom: "#18594d",
        border: "#16211f",
        accentGold: "#9ad9cb",
        loreBg: "#e2efe9",
        attrBg: "#0f766e",
        attrSymbol: "無",
        attrLabel: "IDLE",
        badge: "SPELL"
    }
};

function makeRare(id, label, pattern, borderStyle, accentRgb, hueShift, titleColor, darkLore, borderHex, innerHex, progStart, progEnd) {
    const loreBg = darkLore ? "#cc0c111e" : "#d0f2eee2";
    const loreTextColor = darkLore ? "#eef6ff" : "#15110c";
    const loreSubColor = darkLore ? "#bfd4e8" : "#2b2116";
    const loreStatColor = darkLore ? "#fff2ad" : "#110c07";
    const progressTrackColor = darkLore ? "#55ffffff" : "#4414100b";
    return {
        id: id,
        label: label,
        fullArt: true,
        pattern: pattern,
        borderStyle: borderStyle,
        accent: [accentRgb[0], accentRgb[1], accentRgb[2], hueShift],
        borderColor: "#0e111a",
        borderTrim: borderHex,
        titleColor: titleColor,
        titleShadow: "#e006080f",
        loreBg: loreBg,
        loreBorder: borderHex,
        loreInnerBorder: innerHex,
        loreTextColor: loreTextColor,
        loreSubColor: loreSubColor,
        loreStatColor: loreStatColor,
        progressTrackColor: progressTrackColor,
        progressStart: progStart,
        progressEnd: progEnd
    };
}

export const RARITY_DESIGNS = [
    makeRare("overframe-prismatic", "OVER-FRAME RARE", 0, 0, [0.55, 0.85, 1.0], 0.00, "#f2f8ff", false, "#7a98c4", "#2d3c57", "#4ea8de", "#e0f7ff"),
    makeRare("quarter-century-gold", "QUARTER-CENTURY GOLD", 1, 1, [1.0, 0.84, 0.36], 0.12, "#ffefc0", false, "#e0b342", "#785319", "#c98b2c", "#ffec9e"),
    makeRare("ghost-rare", "GHOST RARE", 2, 2, [0.80, 0.95, 1.0], 0.52, "#f2ffff", false, "#96c7d6", "#3a5c69", "#48a9c5", "#e6fcff"),
    makeRare("ultimate-collector", "ULTIMATE COLLECTOR", 3, 3, [0.98, 0.24, 0.48], 0.84, "#ffe2ec", false, "#c74870", "#5e1c32", "#c9325e", "#ffc2d4"),
    makeRare("platinum-shatter", "PLATINUM SHATTER", 4, 4, [0.46, 0.90, 1.0], 0.34, "#d9f6ff", true, "#68d8ff", "#295978", "#38bdf8", "#f0abfc"),
    makeRare("millennium-secret", "MILLENNIUM SECRET", 5, 0, [1.0, 0.78, 0.26], 0.08, "#fff0ba", false, "#d4a438", "#6b4d12", "#c48a1c", "#ffe680"),
    makeRare("pharaohs-rare", "PHARAOH'S RARE", 6, 5, [0.98, 0.74, 0.28], 0.18, "#ffe8a3", true, "#e8b84b", "#7a5818", "#d99b26", "#fff0a8"),
    makeRare("20th-secret-crimson", "20TH SECRET CRIMSON", 7, 3, [1.0, 0.18, 0.36], 0.92, "#ffd9e2", true, "#ff5c7c", "#7a1a2e", "#e11d48", "#fda4af"),
    makeRare("starlight-emerald", "STARLIGHT EMERALD", 1, 1, [0.20, 0.92, 0.62], 0.42, "#dcffee", false, "#2ec486", "#165c3e", "#10b981", "#a7f3d0"),
    makeRare("ghost-amethyst", "GHOST AMETHYST", 2, 2, [0.78, 0.58, 1.0], 0.72, "#f4e8ff", false, "#a87ce8", "#4b2c78", "#9333ea", "#e9d5ff"),
    makeRare("prismatic-sapphire", "PRISMATIC SAPPHIRE", 0, 0, [0.24, 0.56, 1.0], 0.58, "#e0efff", true, "#60a5fa", "#1e3a8a", "#2563eb", "#93c5fd"),
    makeRare("shatterfoil-solar", "SHATTERFOIL SOLAR", 4, 4, [1.0, 0.64, 0.18], 0.06, "#fff0d4", false, "#f59e0b", "#78350f", "#d97706", "#fde68a"),
    makeRare("ultimate-obsidian", "ULTIMATE OBSIDIAN", 3, 3, [0.96, 0.80, 0.38], 0.14, "#ffefc2", true, "#eab308", "#713f12", "#ca8a04", "#fef08a"),
    makeRare("astral-nebula", "ASTRAL NEBULA RARE", 6, 5, [0.32, 0.88, 1.0], 0.48, "#e0fbff", true, "#38bdf8", "#1e3a5f", "#06b6d4", "#e879f9"),
    makeRare("rainbow-hyper", "RAINBOW HYPER RARE", 7, 2, [0.95, 0.72, 1.0], 0.25, "#ffffff", false, "#c084fc", "#581c87", "#a855f7", "#67e8f9"),
    makeRare("millennium-cobalt", "MILLENNIUM COBALT", 5, 0, [0.30, 0.78, 1.0], 0.55, "#dff6ff", true, "#38bdf8", "#0c4a6e", "#0284c7", "#bae6fd"),
    makeRare("gold-secret-imperial", "GOLD SECRET IMPERIAL", 0, 1, [1.0, 0.86, 0.40], 0.10, "#fff2bd", false, "#eab308", "#713f12", "#d97706", "#fef08a"),
    makeRare("collectors-rose-gold", "COLLECTOR ROSE GOLD", 3, 5, [1.0, 0.68, 0.64], 0.96, "#ffe8e5", false, "#e58c82", "#78352e", "#e17066", "#ffd6d1"),
    makeRare("platinum-ghost-cryo", "PLATINUM GHOST CRYO", 2, 4, [0.36, 0.96, 0.98], 0.46, "#e3ffff", true, "#22d3ee", "#164e63", "#06b6d4", "#a5f3fc"),
    makeRare("duel-terminal-prism", "DUEL TERMINAL PRISM", 4, 0, [0.84, 0.42, 1.0], 0.76, "#f5e3ff", true, "#c084fc", "#4c1d95", "#9333ea", "#f0abfc"),
    makeRare("pharaohs-scarlet", "PHARAOH'S SCARLET", 6, 3, [1.0, 0.26, 0.22], 0.02, "#ffe2de", false, "#dc2626", "#7f1d1d", "#b91c1c", "#fca5a5"),
    makeRare("starlight-sakura", "STARLIGHT SAKURA", 1, 5, [1.0, 0.58, 0.78], 0.88, "#ffe6f2", false, "#f472b6", "#831843", "#ec4899", "#fbcfe8"),
    makeRare("20th-secret-emerald", "20TH SECRET EMERALD", 7, 4, [0.16, 0.94, 0.56], 0.38, "#dbffec", true, "#34d399", "#064e3b", "#059669", "#6ee7b7"),
    makeRare("celestial-overframe", "CELESTIAL OVER-FRAME", 0, 5, [0.74, 0.86, 1.0], 0.62, "#f0f6ff", false, "#93c5fd", "#1e3a8a", "#3b82f6", "#e0f2fe")
];

export function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
        return "00:00";
    }
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const mm = mins < 10 ? "0" + mins : "" + mins;
    const ss = secs < 10 ? "0" + secs : "" + secs;
    if (hrs > 0) {
        return hrs + ":" + mm + ":" + ss;
    }
    return mm + ":" + ss;
}

function hashSeed(seedText) {
    const text = seedText && seedText.length > 0 ? seedText : "LUN-AUDIO-VISUALIZER";
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return Math.abs(hash);
}

export function computeCardSerial(seedText) {
    const num = hashSeed(seedText) % 100000000;
    return ("00000000" + num).slice(-8);
}

export function selectRarityDesign(seedText, variantOffset) {
    const off = Number.isFinite(variantOffset) ? Math.floor(variantOffset) : 0;
    const count = RARITY_DESIGNS.length;
    const baseIdx = hashSeed(seedText) % count;
    const idx = ((baseIdx + off) % count + count) % count;
    return RARITY_DESIGNS[idx];
}

export function buildEditionNumber(seedText) {
    const n = (hashSeed(seedText) % 100) + 1;
    return ("000" + n).slice(-3) + "/100E";
}

export function buildSetCode(identity, state) {
    const raw = (identity || "AUDIO").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const prefix = (raw.length > 0 ? raw : "AUDIO").slice(0, 6);
    const suffix = state === "playing" ? "LIVE" : (state === "paused" ? "HOLD" : "IDLE");
    return prefix + "-" + suffix;
}

export function selectActivePlayer(players) {
    if (!players || players.length === 0) {
        return null;
    }
    let playingCandidate = null;
    let titledCandidate = null;
    for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!p) continue;
        if (p.isPlaying) {
            playingCandidate = p;
            break;
        }
        if (!titledCandidate && p.trackTitle && p.trackTitle.length > 0) {
            titledCandidate = p;
        }
    }
    return playingCandidate || titledCandidate || players[0] || null;
}

export function buildCardModel(player, bass, peakAvg, variantOffset) {
    const safeBass = Number.isFinite(bass) ? clamp(bass, 0, 1) : 0;
    const safePeak = Number.isFinite(peakAvg) ? clamp(peakAvg, 0, 1) : 0;

    if (!player) {
        const style = FRAME_STYLES.stopped;
        const seed = "NO-ACTIVE-TRACK";
        return {
            title: "No Active Track",
            artist: "Standby",
            album: "",
            artUrl: "",
            typeLine: "[ AUDIO / STANDBY / SPELL ]",
            loreText: "Awaiting audio playback from an active media player.",
            setCode: buildSetCode("LUN", "stopped"),
            serial: computeCardSerial(seed),
            editionTag: buildEditionNumber(seed),
            rarity: selectRarityDesign(seed, variantOffset),
            level: 1,
            atk: 0,
            def: 0,
            positionText: "00:00",
            lengthText: "00:00",
            progress: 0,
            hasLength: false,
            style
        };
    }

    const title = (player.trackTitle && player.trackTitle.trim().length > 0)
        ? player.trackTitle.trim()
        : (player.identity || "Unknown Track");
    const artist = (player.trackArtist && player.trackArtist.trim().length > 0)
        ? player.trackArtist.trim()
        : (player.identity || "Unknown Artist");
    const album = (player.trackAlbum && player.trackAlbum.trim().length > 0)
        ? player.trackAlbum.trim()
        : "";

    const state = player.isPlaying ? "playing" : (player.trackTitle ? "paused" : "stopped");
    const style = FRAME_STYLES[state] || FRAME_STYLES.stopped;

    const lengthSec = Number.isFinite(player.length) && player.length > 0 ? player.length : 0;
    const posSec = Number.isFinite(player.position) && player.position >= 0 ? player.position : 0;
    const hasLength = lengthSec > 0;
    const progress = hasLength ? clamp(posSec / lengthSec, 0, 1) : 0;

    const level = hasLength
        ? clamp(Math.round(lengthSec / 45), 1, 12)
        : 4;

    const baseAtk = state === "playing" ? 1600 : (state === "paused" ? 1200 : 0);
    const atk = state === "stopped"
        ? 0
        : Math.round((baseAtk + safeBass * 2400) / 50) * 50;
    const baseDef = hasLength ? clamp(Math.round(lengthSec * 5), 500, 2500) : 1000;
    const def = state === "stopped"
        ? 0
        : Math.round((baseDef + safePeak * 1500) / 50) * 50;

    const artistUpper = artist.toUpperCase().slice(0, 22);
    const typeLine = "[ " + artistUpper + " / AUDIO / " + style.badge + " ]";
    const loreParts = [];
    if (album.length > 0) {
        const cleanAlbum = album.replace(/[\s.]+$/, "");
        loreParts.push("Album: " + cleanAlbum + ".");
    }
    loreParts.push("Source: " + (player.identity || "Media Player") + " (" + state.toUpperCase() + ").");
    const loreText = loreParts.join(" ");
    const seed = title + "|" + artist;

    return {
        title,
        artist,
        album,
        artUrl: player.trackArtUrl || "",
        typeLine,
        loreText,
        setCode: buildSetCode(player.identity, state),
        serial: computeCardSerial(seed),
        editionTag: buildEditionNumber(seed),
        rarity: selectRarityDesign(seed, variantOffset),
        level,
        atk,
        def,
        positionText: formatTime(posSec),
        lengthText: formatTime(lengthSec),
        progress,
        hasLength,
        style
    };
}
