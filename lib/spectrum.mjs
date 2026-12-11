export const DEFAULT_BARS = 96;
export const CAVA_MAX_RANGE = 1000;

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

function mean(arr) {
    if (arr.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) {
        sum += arr[i];
    }
    return sum / arr.length;
}

function smoothEnvelope(prevVal, raw, dt) {
    if (raw > prevVal) {
        return prevVal + (raw - prevVal) * 0.6;
    }
    return prevVal + (raw - prevVal) * Math.min(1, 4 * dt);
}

export function parseCavaLine(line, bars = DEFAULT_BARS) {
    if (typeof line !== "string") {
        return null;
    }
    const rawParts = line.split(";");
    const parts = [];
    for (let i = 0; i < rawParts.length; i++) {
        const trimmed = rawParts[i].trim();
        if (trimmed.length > 0) {
            parts.push(trimmed);
        }
    }
    if (parts.length !== bars) {
        return null;
    }
    const values = new Array(bars);
    for (let i = 0; i < bars; i++) {
        const n = parseFloat(parts[i]);
        if (!Number.isFinite(n)) {
            return null;
        }
        values[i] = clamp(n / CAVA_MAX_RANGE, 0, 1);
    }
    return values;
}

export function stepSpectrum(prev, frame, dt) {
    const bars = frame.length;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
    const hasPrev = prev && Array.isArray(prev.peaks) && prev.peaks.length === bars;
    const peaks = new Array(bars);
    const values = new Array(bars);

    for (let i = 0; i < bars; i++) {
        const v = clamp(frame[i], 0, 1);
        values[i] = v;
        const p = hasPrev ? prev.peaks[i] : 0;
        peaks[i] = Math.max(v, p - 0.6 * safeDt);
    }

    const bassCount = Math.min(8, bars);
    let bassSum = 0;
    for (let i = 0; i < bassCount; i++) {
        bassSum += values[i];
    }
    const bassRaw = bassCount > 0 ? bassSum / bassCount : 0;
    const prevBass = prev && Number.isFinite(prev.bass) ? prev.bass : 0;

    return {
        values,
        peaks,
        bass: smoothEnvelope(prevBass, bassRaw, safeDt),
        peakAvg: mean(peaks)
    };
}

export function createInitialSpectrum(bars = DEFAULT_BARS) {
    return stepSpectrum(null, new Array(bars).fill(0), 1 / 60);
}

export function stepFromCavaLine(prev, line, nowMs, lastFrameMs, bars = DEFAULT_BARS) {
    const frame = parseCavaLine(line, bars);
    if (!frame) {
        return null;
    }
    const dt = lastFrameMs > 0
        ? clamp((nowMs - lastFrameMs) / 1000, 0.001, 0.25)
        : 1 / 60;
    return {
        spectrum: stepSpectrum(prev, frame, dt),
        lastFrameMs: nowMs
    };
}

export function synthesizeDemoFrame(phase, bars = DEFAULT_BARS) {
    const bassPulse = 0.55 + 0.45 * Math.max(0, Math.sin(phase * 1.4));
    const frame = new Array(bars);
    for (let i = 0; i < bars; i++) {
        const x = i / bars;
        const bassBump = i < 10 ? bassPulse * (1 - i / 14) : 0;
        const midBump = 0.42 * Math.exp(-Math.pow((x - 0.35 - 0.15 * Math.sin(phase * 0.7)) * 7, 2));
        const highBump = 0.36 * Math.exp(-Math.pow((x - 0.72 + 0.12 * Math.cos(phase * 0.9)) * 8, 2));
        const ripple = 0.12 + 0.1 * Math.sin(x * 18 + phase * 2.2);
        frame[i] = clamp(bassBump + midBump + highBump + ripple, 0, 1);
    }
    return frame;
}
