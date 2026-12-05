function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

function mixColor(a, b, t) {
    const k = clamp(t, 0, 1);
    return {
        r: a.r + (b.r - a.r) * k,
        g: a.g + (b.g - a.g) * k,
        b: a.b + (b.b - a.b) * k
    };
}

export function rgbToHsl(c) {
    const r = clamp(c.r, 0, 1);
    const g = clamp(c.g, 0, 1);
    const b = clamp(c.b, 0, 1);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) {
        return { h: 0, s: 0, l };
    }
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === r) {
        h = (g - b) / d + (g < b ? 6 : 0);
    } else if (max === g) {
        h = (b - r) / d + 2;
    } else {
        h = (r - g) / d + 4;
    }
    return { h: (h * 60 + 360) % 360, s, l };
}

export function hslToRgb(hsl) {
    const h = ((hsl.h % 360) + 360) % 360;
    const s = clamp(hsl.s, 0, 1);
    const l = clamp(hsl.l, 0, 1);
    if (s === 0) {
        return { r: l, g: l, b: l };
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = t => {
        let u = t;
        if (u < 0) u += 1;
        if (u > 1) u -= 1;
        if (u < 1 / 6) return p + (q - p) * 6 * u;
        if (u < 1 / 2) return q;
        if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
        return p;
    };
    const hk = h / 360;
    return {
        r: hue2rgb(hk + 1 / 3),
        g: hue2rgb(hk),
        b: hue2rgb(hk - 1 / 3)
    };
}

function vividness(hsl) {
    return hsl.s * (1 - 1.5 * Math.abs(hsl.l - 0.55));
}

function hueDistance(h1, h2) {
    const d = Math.abs(h1 - h2);
    return Math.min(d, 360 - d);
}

function defaultPalette(panelCount) {
    const cyan = { r: 0.0, g: 0.88, b: 0.96 };
    const magenta = { r: 0.96, g: 0.18, b: 0.78 };
    const warm = { r: 1.0, g: 0.72, b: 0.25 };
    const blue = { r: 0.12, g: 0.52, b: 0.96 };
    const baseTints = [cyan, warm, magenta, blue];
    const tints = [];
    for (let i = 0; i < panelCount; i++) {
        tints.push(baseTints[i % baseTints.length]);
    }
    return {
        gutter: { r: 0.04, g: 0.04, b: 0.06 },
        edge: magenta,
        peak: magenta,
        barLow: mixColor({ r: 1, g: 1, b: 1 }, cyan, 0.25),
        barHigh: mixColor({ r: 1, g: 1, b: 1 }, magenta, 0.15),
        flare: warm,
        orbCore: { r: 0.90, g: 0.08, b: 0.16 },
        tints
    };
}

export function derivePalette(swatches, panels = 4) {
    const panelCount = clamp(Math.round(Number.isFinite(panels) ? panels : 4), 1, 6);
    if (!Array.isArray(swatches) || swatches.length === 0) {
        return defaultPalette(panelCount);
    }

    const items = swatches
        .filter(c => c && typeof c.r === "number" && typeof c.g === "number" && typeof c.b === "number")
        .map(c => {
            const rgb = { r: clamp(c.r, 0, 1), g: clamp(c.g, 0, 1), b: clamp(c.b, 0, 1) };
            const hsl = rgbToHsl(rgb);
            return { rgb, hsl, viv: vividness(hsl) };
        });

    if (items.length === 0) {
        return defaultPalette(panelCount);
    }

    const byVivid = items.slice().sort((a, b) => b.viv - a.viv);
    const accent = byVivid[0];

    const warmPool = byVivid.filter(item => hueDistance(item.hsl.h, 356) <= 60);
    let orbHue = 356;
    if (warmPool.length > 0) {
        let diff = warmPool[0].hsl.h - 356;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        orbHue = (356 + clamp(diff * 0.25, -12, 12) + 360) % 360;
    }
    const orbCore = hslToRgb({ h: orbHue, s: 0.88, l: 0.48 });

    let edgeHsl = { h: accent.hsl.h, s: Math.max(accent.hsl.s, 0.85), l: 0.6 };
    if (hueDistance(accent.hsl.h, orbHue) < 35) {
        const contrastCandidate = byVivid.find(item => hueDistance(item.hsl.h, orbHue) >= 45);
        edgeHsl = contrastCandidate
            ? { h: contrastCandidate.hsl.h, s: Math.max(contrastCandidate.hsl.s, 0.88), l: 0.58 }
            : { h: (orbHue + 300) % 360, s: 0.88, l: 0.58 };
    }
    const edge = hslToRgb(edgeHsl);
    const peak = Object.assign({}, edge);

    const farCandidate = byVivid.find(item => hueDistance(item.hsl.h, edgeHsl.h) >= 60);
    const secondary = farCandidate
        ? farCandidate.rgb
        : hslToRgb({ h: (edgeHsl.h + 150) % 360, s: 0.8, l: 0.6 });

    const vividPool = items.filter(item => item.viv > 0.15);
    const tintSource = (vividPool.length >= 2 ? vividPool : items)
        .slice()
        .sort((a, b) => a.hsl.h - b.hsl.h);
    const tints = [];
    for (let i = 0; i < panelCount; i++) {
        tints.push(tintSource[i % tintSource.length].rgb);
    }

    const darkest = items.slice().sort((a, b) => a.hsl.l - b.hsl.l)[0];
    const gutter = hslToRgb({
        h: darkest.hsl.h,
        s: darkest.hsl.s,
        l: Math.min(darkest.hsl.l, 0.08)
    });

    const white = { r: 1, g: 1, b: 1 };
    const barLow = mixColor(white, secondary, 0.25);
    const barHigh = mixColor(white, edge, 0.15);

    const flareCandidate = byVivid.find(
        item => (item.hsl.h >= 20 && item.hsl.h <= 70) || item.hsl.l > 0.7
    );
    const flare = flareCandidate ? flareCandidate.rgb : edge;

    return {
        gutter,
        edge,
        peak,
        barLow,
        barHigh,
        flare,
        orbCore,
        tints
    };
}
