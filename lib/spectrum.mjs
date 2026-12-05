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

export function parseCavaLine(line, bars = 96) {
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
        values[i] = clamp(n / 1000, 0, 1);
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
    const energyRaw = mean(values);

    const prevBass = prev && Number.isFinite(prev.bass) ? prev.bass : 0;
    const prevEnergy = prev && Number.isFinite(prev.energy) ? prev.energy : 0;

    return {
        values,
        peaks,
        bass: smoothEnvelope(prevBass, bassRaw, safeDt),
        energy: smoothEnvelope(prevEnergy, energyRaw, safeDt)
    };
}
