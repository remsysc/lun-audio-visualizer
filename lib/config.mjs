const DEFAULTS = Object.freeze({
    image: "",
    imageDir: "~/Pictures/Wallpapers",
    screen: "HDMI-A-1",
    geometry: "full",
    panels: 4,
    flare: Object.freeze([0.32, 0.42]),
    orb: Object.freeze([0.125, 0.42]),
    topOffset: 40,
    intensity: 1.0
});

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

function cloneConfig(cfg) {
    const geom = typeof cfg.geometry === "object" && cfg.geometry !== null
        ? Object.freeze(Object.assign({}, cfg.geometry))
        : "full";
    return Object.freeze({
        image: cfg.image,
        imageDir: cfg.imageDir,
        screen: cfg.screen,
        geometry: geom,
        panels: cfg.panels,
        flare: Object.freeze(cfg.flare.slice()),
        orb: Object.freeze(cfg.orb.slice()),
        topOffset: cfg.topOffset,
        intensity: cfg.intensity
    });
}

function normalizeGeometry(rawGeom) {
    if (rawGeom === "full" || rawGeom === undefined || rawGeom === null) {
        return "full";
    }
    if (typeof rawGeom !== "object" || Array.isArray(rawGeom)) {
        return "full";
    }
    const { x, y, width, height } = rawGeom;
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
        return fallback;
    }
    const [px, py] = rawPair;
    if (typeof px !== "number" || !Number.isFinite(px) || typeof py !== "number" || !Number.isFinite(py)) {
        return fallback;
    }
    return Object.freeze([clamp(px, 0, 1), clamp(py, 0, 1)]);
}

export function normalizeConfig(raw, prev) {
    if (raw === null || raw === undefined || typeof raw !== "object" || Array.isArray(raw)) {
        return prev ? cloneConfig(prev) : cloneConfig(DEFAULTS);
    }

    const image = typeof raw.image === "string" ? raw.image : DEFAULTS.image;
    const imageDir = typeof raw.imageDir === "string" && raw.imageDir.length > 0
        ? raw.imageDir
        : DEFAULTS.imageDir;
    const screen = typeof raw.screen === "string" && raw.screen.length > 0
        ? raw.screen
        : DEFAULTS.screen;
    const geometry = normalizeGeometry(raw.geometry);
    const panels = typeof raw.panels === "number" && Number.isFinite(raw.panels)
        ? clamp(Math.round(raw.panels), 1, 6)
        : DEFAULTS.panels;
    const flare = normalizePair(raw.flare, DEFAULTS.flare);
    const orb = normalizePair(raw.orb, DEFAULTS.orb);
    const topOffset = typeof raw.topOffset === "number" && Number.isFinite(raw.topOffset)
        ? clamp(Math.round(raw.topOffset), 0, 200)
        : DEFAULTS.topOffset;
    const intensity = typeof raw.intensity === "number" && Number.isFinite(raw.intensity)
        ? clamp(raw.intensity, 0, 1.5)
        : DEFAULTS.intensity;

    return Object.freeze({
        image,
        imageDir,
        screen,
        geometry,
        panels,
        flare,
        orb,
        topOffset,
        intensity
    });
}
