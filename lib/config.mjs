const DEFAULTS = Object.freeze({
    image: "",
    imageDir: "~/Pictures/Wallpapers",
    screen: "HDMI-A-1",
    geometry: "full",
    panels: 4,
    flare: Object.freeze([0.32, 0.42]),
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

function normalizeFlare(rawFlare) {
    if (!Array.isArray(rawFlare) || rawFlare.length < 2) {
        return DEFAULTS.flare;
    }
    const [fx, fy] = rawFlare;
    if (typeof fx !== "number" || !Number.isFinite(fx) || typeof fy !== "number" || !Number.isFinite(fy)) {
        return DEFAULTS.flare;
    }
    return Object.freeze([clamp(fx, 0, 1), clamp(fy, 0, 1)]);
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
    const flare = normalizeFlare(raw.flare);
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
        intensity
    });
}
