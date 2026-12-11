export const CONFIG_VERSION = 2;
export const MODULE_NAMES = Object.freeze([
    "flare",
    "orb",
    "particles",
    "bottomBars",
    "topBars",
    "musicCard",
    "chibi"
]);
export const FLARE_STYLES = Object.freeze(["sun", "oshi-no-ko", "your-name", "both", "tiamat"]);
export const ORB_STYLES = Object.freeze(["wireframe", "soul-evans", "witch-soul", "kishin-egg"]);
export const PARTICLE_STYLES = Object.freeze(["shards", "mini-souls", "ofuda", "petals"]);
export const WALLPAPER_SOURCES = Object.freeze(["custom", "system"]);
export const MAKA_CHARACTERS = Object.freeze(["cc", "maka"]);

export const DEFAULTS = Object.freeze({
    configVersion: CONFIG_VERSION,
    screen: "auto",
    geometry: "full",
    wallpaper: Object.freeze({
        source: "custom",
        image: "",
        imageDir: "~/Pictures/Wallpapers"
    }),
    layout: Object.freeze({
        panels: 4,
        topOffset: 40,
        intensity: 1.0
    }),
    modules: Object.freeze({
        flare: Object.freeze({
            enabled: true,
            style: "sun",
            position: Object.freeze([0.32, 0.42])
        }),
        orb: Object.freeze({
            enabled: true,
            style: "wireframe",
            position: Object.freeze([0.125, 0.42])
        }),
        particles: Object.freeze({
            enabled: true,
            style: "shards"
        }),
        bottomBars: Object.freeze({
            enabled: true
        }),
        topBars: Object.freeze({
            enabled: true
        }),
        musicCard: Object.freeze({
            enabled: true
        }),
        chibi: Object.freeze({
            enabled: false,
            character: "cc",
            size: 112,
            speed: 420,
            sprite: ""
        })
    })
});

function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
}

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

function pickDefined(primary, legacy) {
    return primary !== undefined ? primary : legacy;
}

function normalizeBool(value, fallback) {
    return typeof value === "boolean" ? value : fallback;
}

function normalizeEnum(value, allowed, fallback) {
    return typeof value === "string" && allowed.indexOf(value) !== -1 ? value : fallback;
}

function normalizeNumber(value, min, max, fallback, roundInt) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return fallback;
    }
    const clamped = clamp(value, min, max);
    return roundInt ? Math.round(clamped) : clamped;
}

function normalizeGeometry(rawGeom) {
    if (rawGeom === "full" || rawGeom === undefined || rawGeom === null) {
        return "full";
    }
    if (!isPlainObject(rawGeom)) {
        return "full";
    }
    const x = rawGeom.x;
    const y = rawGeom.y;
    const width = rawGeom.width;
    const height = rawGeom.height;
    if (![x, y, width, height].every(n => typeof n === "number" && Number.isFinite(n))) {
        return "full";
    }
    return Object.freeze({
        x: Math.max(0, Math.round(x)),
        y: Math.max(0, Math.round(y)),
        width: Math.max(200, Math.round(width)),
        height: Math.max(200, Math.round(height))
    });
}

function normalizePair(rawPair, fallback) {
    if (!Array.isArray(rawPair) || rawPair.length < 2) {
        return Object.freeze(fallback.slice());
    }
    const px = rawPair[0];
    const py = rawPair[1];
    if (typeof px !== "number" || !Number.isFinite(px) || typeof py !== "number" || !Number.isFinite(py)) {
        return Object.freeze(fallback.slice());
    }
    return Object.freeze([clamp(px, 0, 1), clamp(py, 0, 1)]);
}

function cloneConfig(cfg) {
    const geom = isPlainObject(cfg.geometry)
        ? Object.freeze(Object.assign({}, cfg.geometry))
        : "full";
    return Object.freeze({
        configVersion: CONFIG_VERSION,
        screen: cfg.screen,
        geometry: geom,
        wallpaper: Object.freeze({
            source: cfg.wallpaper.source,
            image: cfg.wallpaper.image,
            imageDir: cfg.wallpaper.imageDir
        }),
        layout: Object.freeze({
            panels: cfg.layout.panels,
            topOffset: cfg.layout.topOffset,
            intensity: cfg.layout.intensity
        }),
        modules: Object.freeze({
            flare: Object.freeze({
                enabled: cfg.modules.flare.enabled,
                style: cfg.modules.flare.style,
                position: Object.freeze(cfg.modules.flare.position.slice())
            }),
            orb: Object.freeze({
                enabled: cfg.modules.orb.enabled,
                style: cfg.modules.orb.style,
                position: Object.freeze(cfg.modules.orb.position.slice())
            }),
            particles: Object.freeze({
                enabled: cfg.modules.particles.enabled,
                style: cfg.modules.particles.style
            }),
            bottomBars: Object.freeze({
                enabled: cfg.modules.bottomBars.enabled
            }),
            topBars: Object.freeze({
                enabled: cfg.modules.topBars.enabled
            }),
            musicCard: Object.freeze({
                enabled: cfg.modules.musicCard.enabled
            }),
            chibi: Object.freeze({
                enabled: cfg.modules.chibi.enabled,
                character: cfg.modules.chibi.character,
                size: cfg.modules.chibi.size,
                speed: cfg.modules.chibi.speed,
                sprite: cfg.modules.chibi.sprite
            })
        })
    });
}

export function normalizeConfig(raw, prev) {
    if (!isPlainObject(raw)) {
        return prev ? cloneConfig(prev) : cloneConfig(DEFAULTS);
    }

    const rawWallpaper = isPlainObject(raw.wallpaper) ? raw.wallpaper : {};
    const rawLayout = isPlainObject(raw.layout) ? raw.layout : {};
    const rawModules = isPlainObject(raw.modules) ? raw.modules : {};
    const rawFlare = isPlainObject(rawModules.flare) ? rawModules.flare : {};
    const rawOrb = isPlainObject(rawModules.orb) ? rawModules.orb : {};
    const rawParticles = isPlainObject(rawModules.particles) ? rawModules.particles : {};
    const rawBottomBars = isPlainObject(rawModules.bottomBars) ? rawModules.bottomBars : {};
    const rawTopBars = isPlainObject(rawModules.topBars) ? rawModules.topBars : {};
    const rawMusicCard = isPlainObject(rawModules.musicCard) ? rawModules.musicCard : {};
    const rawChibi = isPlainObject(rawModules.chibi) ? rawModules.chibi : {};

    const screenRaw = typeof raw.screen === "string" ? raw.screen.trim() : "";
    const screen = screenRaw.length > 0 ? screenRaw : DEFAULTS.screen;
    const geometry = normalizeGeometry(raw.geometry);

    const wpSourceRaw = pickDefined(rawWallpaper.source, raw.wallpaperSource);
    const wpImageRaw = pickDefined(rawWallpaper.image, raw.image);
    const wpImageDirRaw = pickDefined(rawWallpaper.imageDir, raw.imageDir);

    const wallpaper = Object.freeze({
        source: normalizeEnum(wpSourceRaw, WALLPAPER_SOURCES, DEFAULTS.wallpaper.source),
        image: typeof wpImageRaw === "string" ? wpImageRaw : DEFAULTS.wallpaper.image,
        imageDir: typeof wpImageDirRaw === "string" && wpImageDirRaw.length > 0
            ? wpImageDirRaw
            : DEFAULTS.wallpaper.imageDir
    });

    const layout = Object.freeze({
        panels: normalizeNumber(pickDefined(rawLayout.panels, raw.panels), 1, 6, DEFAULTS.layout.panels, true),
        topOffset: normalizeNumber(pickDefined(rawLayout.topOffset, raw.topOffset), 0, 200, DEFAULTS.layout.topOffset, true),
        intensity: normalizeNumber(pickDefined(rawLayout.intensity, raw.intensity), 0, 1.5, DEFAULTS.layout.intensity, false)
    });

    const chibiSpriteRaw = pickDefined(rawChibi.sprite, raw.makaSprite);

    const modules = Object.freeze({
        flare: Object.freeze({
            enabled: normalizeBool(rawFlare.enabled, DEFAULTS.modules.flare.enabled),
            style: normalizeEnum(pickDefined(rawFlare.style, raw.flareStyle), FLARE_STYLES, DEFAULTS.modules.flare.style),
            position: normalizePair(pickDefined(rawFlare.position, raw.flare), DEFAULTS.modules.flare.position)
        }),
        orb: Object.freeze({
            enabled: normalizeBool(rawOrb.enabled, DEFAULTS.modules.orb.enabled),
            style: normalizeEnum(pickDefined(rawOrb.style, raw.orbStyle), ORB_STYLES, DEFAULTS.modules.orb.style),
            position: normalizePair(pickDefined(rawOrb.position, raw.orb), DEFAULTS.modules.orb.position)
        }),
        particles: Object.freeze({
            enabled: normalizeBool(rawParticles.enabled, DEFAULTS.modules.particles.enabled),
            style: normalizeEnum(pickDefined(rawParticles.style, raw.particleStyle), PARTICLE_STYLES, DEFAULTS.modules.particles.style)
        }),
        bottomBars: Object.freeze({
            enabled: normalizeBool(rawBottomBars.enabled, DEFAULTS.modules.bottomBars.enabled)
        }),
        topBars: Object.freeze({
            enabled: normalizeBool(rawTopBars.enabled, DEFAULTS.modules.topBars.enabled)
        }),
        musicCard: Object.freeze({
            enabled: normalizeBool(rawMusicCard.enabled, DEFAULTS.modules.musicCard.enabled)
        }),
        chibi: Object.freeze({
            enabled: normalizeBool(pickDefined(rawChibi.enabled, raw.makaEnabled), DEFAULTS.modules.chibi.enabled),
            character: normalizeEnum(pickDefined(rawChibi.character, raw.makaCharacter), MAKA_CHARACTERS, DEFAULTS.modules.chibi.character),
            size: normalizeNumber(pickDefined(rawChibi.size, raw.makaSize), 48, 256, DEFAULTS.modules.chibi.size, true),
            speed: normalizeNumber(pickDefined(rawChibi.speed, raw.makaSpeed), 100, 1200, DEFAULTS.modules.chibi.speed, true),
            sprite: typeof chibiSpriteRaw === "string" ? chibiSpriteRaw : DEFAULTS.modules.chibi.sprite
        })
    });

    return Object.freeze({
        configVersion: CONFIG_VERSION,
        screen,
        geometry,
        wallpaper,
        layout,
        modules
    });
}
