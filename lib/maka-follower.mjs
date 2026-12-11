const DEFAULTS = Object.freeze({
    size: 112,
    maxSpeed: 420,
    accel: 2400,
    damping: 10,
    startFactor: 0.85,
    stopFactor: 0.45,
    farStartFactor: 3.8,
    farStopFactor: 2.5,
    sprintSpeedMult: 1.45,
    sprintAccelMult: 1.5,
    idleDelay: 1.2,
    longIdleDelay: 600,
    blinkPeriod: 4.2,
    blinkDuration: 0.14,
    windowMargin: 6
});

const MODE_EXPRESSION = Object.freeze({
    idle: "neutral",
    napping: "sleepy",
    chasing: "focused",
    sprinting: "panicked",
    arrived: "happy",
    blocked: "sad"
});

const NEUTRAL_RIG = Object.freeze({
    yaw: 0,
    hipY: 0,
    squashX: 1,
    squashY: 1,
    torsoPitch: 0,
    torsoRoll: 0,
    torsoYawOffset: 0,
    headPitch: 0,
    headYawOffset: 0,
    headRoll: 0,
    headBobY: 0,
    pigtailTrail: 0.12,
    pigtailSway: 0,
    pigtailLift: 0,
    armLShoulder: 0.06,
    armLElbow: 0.28,
    armRShoulder: -0.06,
    armRElbow: 0.28,
    armWave: 0,
    armWaveSwing: 0,
    legLHip: 0.02,
    legLKnee: 0.05,
    legRHip: -0.02,
    legRKnee: 0.05,
    skirtFlare: 0.06,
    skirtTrail: 0.05,
    coatTrail: 0.14,
    coatSway: 0,
    coatFlare: 0.08,
    breath: 0,
    strideAmp: 0,
    blinkAmount: 0
});

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function wrapAngle(a) {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
}

function lerpAngle(current, target, t) {
    return wrapAngle(current + wrapAngle(target - current) * t);
}

export function rotateY3D(lx, ly, lz, yaw) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return Object.freeze({
        x: lx * c + lz * s,
        y: ly,
        z: -lx * s + lz * c
    });
}

function normalizeRects(rawList) {
    if (!Array.isArray(rawList) || rawList.length === 0) {
        return Object.freeze([]);
    }
    const out = [];
    for (let i = 0; i < rawList.length; i++) {
        const r = rawList[i];
        if (!r || typeof r !== "object") {
            continue;
        }
        const x = Number(r.x);
        const y = Number(r.y);
        const w = Number(r.w);
        const h = Number(r.h);
        if (
            Number.isFinite(x) &&
            Number.isFinite(y) &&
            Number.isFinite(w) &&
            Number.isFinite(h) &&
            w > 0 &&
            h > 0
        ) {
            out.push(Object.freeze({ x, y, w, h }));
        }
    }
    return Object.freeze(out);
}

export function parseTrackerFrame(rawText) {
    if (typeof rawText !== "string") {
        return null;
    }
    const trimmed = rawText.trim();
    if (trimmed.length === 0) {
        return null;
    }
    if (trimmed.startsWith("{")) {
        try {
            const parsed = JSON.parse(trimmed);
            if (!parsed || typeof parsed !== "object") {
                return null;
            }
            const x = Number(parsed.x);
            const y = Number(parsed.y);
            if (!Number.isFinite(x) || !Number.isFinite(y)) {
                return null;
            }
            return Object.freeze({
                x,
                y,
                monitors: normalizeRects(parsed.monitors),
                windows: normalizeRects(parsed.windows)
            });
        } catch (e) {
            return null;
        }
    }
    const parts = trimmed.split(",");
    if (parts.length !== 2) {
        return null;
    }
    const x = Number(parts[0].trim());
    const y = Number(parts[1].trim());
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return null;
    }
    return Object.freeze({
        x,
        y,
        monitors: Object.freeze([]),
        windows: Object.freeze([])
    });
}

export function parseCursorPos(rawText) {
    const frame = parseTrackerFrame(rawText);
    if (!frame) {
        return null;
    }
    return Object.freeze({ x: frame.x, y: frame.y });
}

export function isPointInWindow(x, y, windows) {
    if (!Array.isArray(windows) || windows.length === 0) {
        return false;
    }
    for (let i = 0; i < windows.length; i++) {
        const r = windows[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
            return true;
        }
    }
    return false;
}

function paddedBounds(r, size, margin) {
    const halfW = size * 0.28 + margin;
    return {
        left: r.x - halfW,
        right: r.x + r.w + halfW,
        top: r.y - margin,
        bottom: r.y + r.h + size + margin
    };
}

function isOnAnyMonitor(x, y, monitors, size) {
    if (!Array.isArray(monitors) || monitors.length === 0) {
        return true;
    }
    for (let i = 0; i < monitors.length; i++) {
        const m = monitors[i];
        if (
            x >= m.x &&
            x <= m.x + m.w &&
            y >= m.y + size &&
            y <= m.y + m.h
        ) {
            return true;
        }
    }
    return false;
}

export function clampOutsideWindows(x, y, windows, size = DEFAULTS.size, margin = DEFAULTS.windowMargin, monitors = []) {
    if (!Array.isArray(windows) || windows.length === 0) {
        return Object.freeze({ x, y, clamped: false });
    }

    let cx = x;
    let cy = y;
    let clamped = false;

    for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (let i = 0; i < windows.length; i++) {
            const b = paddedBounds(windows[i], size, margin);
            if (cx > b.left && cx < b.right && cy > b.top && cy < b.bottom) {
                const candidates = [
                    { x: b.left, y: cy, d: cx - b.left },
                    { x: b.right, y: cy, d: b.right - cx },
                    { x: cx, y: b.top, d: cy - b.top },
                    { x: cx, y: b.bottom, d: b.bottom - cy }
                ];
                const onScreen = candidates.filter(c => isOnAnyMonitor(c.x, c.y, monitors, size));
                const pool = onScreen.length > 0 ? onScreen : candidates;
                pool.sort((a, bCand) => a.d - bCand.d);
                cx = pool[0].x;
                cy = pool[0].y;
                clamped = true;
                moved = true;
            }
        }
        if (!moved) {
            break;
        }
    }

    return Object.freeze({ x: cx, y: cy, clamped });
}

function findBlockedGoal(fromX, fromY, targetX, targetY, windows, size, margin, monitors) {
    const dx = targetX - fromX;
    const dy = targetY - fromY;
    let bestT = Infinity;

    for (let i = 0; i < windows.length; i++) {
        const b = paddedBounds(windows[i], size, margin);
        let tMin = 0;
        let tMax = 1;

        if (Math.abs(dx) < 1e-6) {
            if (fromX <= b.left || fromX >= b.right) {
                continue;
            }
        } else {
            const tx1 = (b.left - fromX) / dx;
            const tx2 = (b.right - fromX) / dx;
            tMin = Math.max(tMin, Math.min(tx1, tx2));
            tMax = Math.min(tMax, Math.max(tx1, tx2));
        }

        if (Math.abs(dy) < 1e-6) {
            if (fromY <= b.top || fromY >= b.bottom) {
                continue;
            }
        } else {
            const ty1 = (b.top - fromY) / dy;
            const ty2 = (b.bottom - fromY) / dy;
            tMin = Math.max(tMin, Math.min(ty1, ty2));
            tMax = Math.min(tMax, Math.max(ty1, ty2));
        }

        if (tMax >= tMin && tMin >= 0 && tMin <= 1 && tMin < bestT) {
            bestT = tMin;
        }
    }

    if (Number.isFinite(bestT)) {
        const hitX = fromX + dx * bestT;
        const hitY = fromY + dy * bestT;
        const candidate = clampOutsideWindows(hitX, hitY, windows, size, margin, monitors);
        if (isOnAnyMonitor(candidate.x, candidate.y, monitors, size)) {
            return candidate;
        }
    }
    return clampOutsideWindows(targetX, targetY, windows, size, margin, monitors);
}

function expressionFor(mode, isBlinking) {
    if (mode === "idle" && isBlinking) {
        return "blink";
    }
    return MODE_EXPRESSION[mode] || "neutral";
}

function computeRig(prevRig, params) {
    const prev = prevRig || NEUTRAL_RIG;
    const {
        mode,
        dt,
        animTime,
        walkPhase,
        breathPhase,
        arriveProgress,
        sadTime,
        speedRatio,
        vx,
        vy,
        lookDx,
        lookDy,
        blinkAmount
    } = params;

    const isChasing = mode === "chasing";
    const isSprinting = mode === "sprinting";
    const isMoving = isChasing || isSprinting;
    const isArrived = mode === "arrived";
    const isBlocked = mode === "blocked";

    const smoothFast = Math.min(1, dt * 16);
    const smoothCloth = Math.min(1, dt * 9);
    const smoothYaw = Math.min(1, dt * (isMoving ? 13 : 6.5));

    let targetYaw = 0;
    if (isMoving && Math.hypot(vx, vy) > 12) {
        targetYaw = Math.atan2(vx, vy);
    } else if (isBlocked) {
        const rawYaw = Math.atan2(lookDx, Math.max(45, Math.abs(lookDy)));
        targetYaw = clamp(rawYaw * 0.5, -0.68, 0.68);
    } else if (isArrived) {
        targetYaw = 0;
    } else {
        targetYaw = Math.sin(animTime * 0.65) * 0.12;
    }
    const yaw = lerpAngle(prev.yaw || 0, targetYaw, smoothYaw);

    const targetStride = isSprinting
        ? Math.max(0.95, Math.min(1.38, speedRatio))
        : (isChasing ? clamp(speedRatio, 0.4, 1.0) : 0);
    const strideAmp = lerp(prev.strideAmp, targetStride, smoothFast);

    const s = Math.sin(walkPhase);
    const c = Math.cos(walkPhase);
    const bounceWave = Math.cos(walkPhase * 2.0);
    const breath = Math.sin(breathPhase);
    const breeze = Math.sin(animTime * 1.9) * 0.14 + Math.sin(animTime * 3.3) * 0.05;

    let targetHipY = breath * 0.01;
    let targetSquashX = 1.0 + breath * 0.012;
    let targetSquashY = 1.0 - breath * 0.012;
    let targetTorsoPitch = 0.015;
    let targetTorsoRoll = Math.sin(animTime * 1.15) * 0.025;
    let targetTorsoYawOffset = 0;
    let targetHeadPitch = Math.sin(animTime * 1.35) * 0.03;
    let targetHeadYawOffset = Math.sin(animTime * 0.9) * 0.07;
    let targetHeadRoll = Math.sin(animTime * 1.15 - 0.4) * 0.035;
    let targetHeadBobY = Math.sin(breathPhase - 0.5) * 0.007;
    let targetArmLShoulder = 0.06 + Math.sin(animTime * 1.7) * 0.05;
    let targetArmLElbow = 0.28 + breath * 0.04;
    let targetArmRShoulder = -0.06 - Math.sin(animTime * 1.7) * 0.05;
    let targetArmRElbow = 0.28 + breath * 0.04;
    let targetArmWave = 0;
    let targetArmWaveSwing = 0;
    let targetLegLHip = 0.02;
    let targetLegLKnee = 0.05;
    let targetLegRHip = -0.02;
    let targetLegRKnee = 0.05;
    let targetSkirtFlare = 0.06 + Math.abs(breath) * 0.02;
    let targetSkirtTrail = 0.05 + breeze * 0.25;
    let targetCoatTrail = 0.14 + breeze * 0.35;
    let targetCoatSway = breeze;
    let targetCoatFlare = 0.08 + Math.abs(breath) * 0.03;
    let targetPigtailTrail = 0.12 + breeze * 0.32;
    let targetPigtailSway = breeze;
    let targetPigtailLift = breath * 0.03;

    if (isMoving) {
        const boost = isSprinting ? 1.24 : 1.0;
        const amp = Math.min(1.25, strideAmp);
        const verticalBounce = bounceWave * (isSprinting ? 0.068 : 0.042) * amp;
        targetHipY = (isSprinting ? -0.024 : -0.012) - verticalBounce;
        const sq = bounceWave * (isSprinting ? 0.055 : 0.03) * amp;
        targetSquashX = 1.0 - sq * 0.85;
        targetSquashY = 1.0 + sq;

        targetTorsoPitch = (isSprinting ? 0.34 : 0.18) * amp;
        targetTorsoRoll = s * (isSprinting ? 0.075 : 0.05) * amp;
        targetTorsoYawOffset = -s * (isSprinting ? 0.16 : 0.11) * amp;
        targetHeadPitch = -(isSprinting ? 0.12 : 0.06) + Math.cos(walkPhase * 2.0 - 0.5) * 0.045;
        targetHeadYawOffset = -s * 0.06 * amp;
        targetHeadRoll = -s * 0.04 * amp;
        targetHeadBobY = -Math.cos(walkPhase * 2.0 - 0.55) * (isSprinting ? 0.024 : 0.015) * amp;

        const hipSwing = (isSprinting ? 0.86 : 0.68) * amp;
        targetLegLHip = s * hipSwing;
        targetLegRHip = -s * hipSwing;
        const swingBackL = Math.max(0, -s);
        const liftThruL = Math.max(0, c);
        const swingBackR = Math.max(0, s);
        const liftThruR = Math.max(0, -c);
        targetLegLKnee = (0.08 + swingBackL * 0.92 + liftThruL * 0.48) * boost * Math.min(1.15, amp + 0.15);
        targetLegRKnee = (0.08 + swingBackR * 0.92 + liftThruR * 0.48) * boost * Math.min(1.15, amp + 0.15);

        targetArmLShoulder = -s * (isSprinting ? 0.96 : 0.72) * amp;
        targetArmRShoulder = s * (isSprinting ? 0.96 : 0.72) * amp;
        targetArmLElbow = (isSprinting ? 1.22 : 0.86) + Math.max(0, -s) * 0.32;
        targetArmRElbow = (isSprinting ? 1.22 : 0.86) + Math.max(0, s) * 0.32;

        const clothLag = Math.cos(walkPhase * 2.0 - 0.85);
        targetSkirtFlare = (isSprinting ? 0.28 : 0.17) + Math.max(0, -clothLag) * 0.1;
        targetSkirtTrail = (isSprinting ? 0.46 : 0.26) * amp;
        targetCoatTrail = (isSprinting ? 0.92 : 0.58) * amp + Math.sin(walkPhase - 0.8) * 0.16;
        targetCoatSway = Math.sin(walkPhase - 0.65) * 0.28 * amp;
        targetCoatFlare = (isSprinting ? 0.34 : 0.2) + Math.max(0, -clothLag) * 0.14;
        targetPigtailTrail = (isSprinting ? 0.94 : 0.54) * amp + Math.sin(walkPhase - 0.6) * 0.18;
        targetPigtailSway = Math.sin(walkPhase - 0.5) * 0.26 * amp;
        targetPigtailLift = (isSprinting ? 0.28 : 0.12) * amp - clothLag * 0.14;
    } else if (isArrived) {
        const p = arriveProgress;
        let hopArc = 0;
        let landSquash = 0;
        let anticSquash = 0;
        if (p < 0.14) {
            anticSquash = Math.sin((p / 0.14) * Math.PI);
        } else if (p < 0.62) {
            hopArc = Math.sin(((p - 0.14) / 0.48) * Math.PI);
        } else if (p < 0.84) {
            landSquash = Math.sin(((p - 0.62) / 0.22) * Math.PI);
        }
        const fade = 1.0 - p;
        const dropLag = p > 0.38 && p < 0.82 ? Math.sin(((p - 0.38) / 0.44) * Math.PI) : 0;

        targetHipY = anticSquash * 0.032 - hopArc * 0.135 + landSquash * 0.028;
        targetSquashX = 1.0 + anticSquash * 0.08 - hopArc * 0.065 + landSquash * 0.075;
        targetSquashY = 1.0 - anticSquash * 0.085 + hopArc * 0.07 - landSquash * 0.08;
        targetTorsoPitch = anticSquash * 0.08 - hopArc * 0.07;
        targetTorsoRoll = (hopArc * 0.08 + Math.sin(p * Math.PI * 4.0) * 0.04) * fade;
        targetHeadPitch = -0.08 * fade - hopArc * 0.06;
        targetHeadYawOffset = Math.sin(p * Math.PI * 3.0) * 0.14 * fade;
        targetHeadRoll = 0.09 * fade;
        targetHeadBobY = -hopArc * 0.02 + landSquash * 0.015;

        targetArmWave = clamp(fade * 1.15, 0, 1) * (0.68 + 0.32 * Math.sin(p * Math.PI * 6.0));
        targetArmWaveSwing = Math.sin(p * Math.PI * 7.0) * fade;
        targetArmLShoulder = -0.22 * fade;
        targetArmLElbow = 0.62 * fade + 0.28;
        targetArmRShoulder = 0.15;
        targetArmRElbow = 0.48;

        targetLegLHip = hopArc * 0.24 - anticSquash * 0.08;
        targetLegRHip = -hopArc * 0.18 - anticSquash * 0.08;
        targetLegLKnee = 0.08 + hopArc * 0.62 + anticSquash * 0.38 + landSquash * 0.32;
        targetLegRKnee = 0.08 + hopArc * 0.54 + anticSquash * 0.38 + landSquash * 0.32;

        targetSkirtFlare = 0.1 + hopArc * 0.18 + dropLag * 0.18;
        targetCoatTrail = 0.18 + hopArc * 0.26 + dropLag * 0.22;
        targetCoatFlare = 0.12 + dropLag * 0.28;
        targetPigtailTrail = 0.16 + hopArc * 0.28 + dropLag * 0.22;
        targetPigtailLift = dropLag * 0.42 - hopArc * 0.08;
    } else if (isBlocked) {
        const sigh = Math.sin(sadTime * 1.9);
        const sway = Math.sin(sadTime * 1.15);
        targetHipY = 0.028 + sigh * 0.01;
        targetSquashX = 1.02 + sigh * 0.012;
        targetSquashY = 0.975 - sigh * 0.014;
        targetTorsoPitch = 0.15 + sigh * 0.035;
        targetTorsoRoll = sway * 0.045;
        targetHeadPitch = 0.2 + sigh * 0.045;
        targetHeadYawOffset = sway * 0.13;
        targetHeadRoll = -sway * 0.055;
        targetHeadBobY = 0.016 + sigh * 0.006;
        targetArmLShoulder = 0.2 + sigh * 0.04;
        targetArmRShoulder = 0.2 + sigh * 0.04;
        targetArmLElbow = 0.38 + sigh * 0.05;
        targetArmRElbow = 0.38 + sigh * 0.05;
        targetLegLHip = 0.06;
        targetLegRHip = -0.06;
        targetLegLKnee = 0.16 + sigh * 0.03;
        targetLegRKnee = 0.16 + sigh * 0.03;
        targetCoatTrail = 0.05;
        targetCoatFlare = 0.02;
        targetPigtailTrail = 0.04;
        targetPigtailLift = -0.18;
    }

    return Object.freeze({
        yaw,
        hipY: lerp(prev.hipY, targetHipY, smoothFast),
        squashX: lerp(prev.squashX !== undefined ? prev.squashX : 1, targetSquashX, smoothFast),
        squashY: lerp(prev.squashY !== undefined ? prev.squashY : 1, targetSquashY, smoothFast),
        torsoPitch: lerp(prev.torsoPitch, targetTorsoPitch, smoothFast),
        torsoRoll: lerp(prev.torsoRoll, targetTorsoRoll, smoothFast),
        torsoYawOffset: lerp(prev.torsoYawOffset || 0, targetTorsoYawOffset, smoothFast),
        headPitch: lerp(prev.headPitch, targetHeadPitch, smoothFast),
        headYawOffset: lerp(prev.headYawOffset, targetHeadYawOffset, smoothFast),
        headRoll: lerp(prev.headRoll || 0, targetHeadRoll, smoothFast),
        headBobY: lerp(prev.headBobY, targetHeadBobY, smoothFast),
        pigtailTrail: lerp(prev.pigtailTrail, targetPigtailTrail, smoothCloth),
        pigtailSway: lerp(prev.pigtailSway, targetPigtailSway, smoothCloth),
        pigtailLift: lerp(prev.pigtailLift || 0, targetPigtailLift, smoothCloth),
        armLShoulder: lerp(prev.armLShoulder, targetArmLShoulder, smoothFast),
        armLElbow: lerp(prev.armLElbow, targetArmLElbow, smoothFast),
        armRShoulder: lerp(prev.armRShoulder, targetArmRShoulder, smoothFast),
        armRElbow: lerp(prev.armRElbow, targetArmRElbow, smoothFast),
        armWave: lerp(prev.armWave, targetArmWave, smoothFast),
        armWaveSwing: lerp(prev.armWaveSwing || 0, targetArmWaveSwing, smoothFast),
        legLHip: lerp(prev.legLHip, targetLegLHip, smoothFast),
        legLKnee: lerp(prev.legLKnee, targetLegLKnee, smoothFast),
        legRHip: lerp(prev.legRHip, targetLegRHip, smoothFast),
        legRKnee: lerp(prev.legRKnee, targetLegRKnee, smoothFast),
        skirtFlare: lerp(prev.skirtFlare, targetSkirtFlare, smoothCloth),
        skirtTrail: lerp(prev.skirtTrail, targetSkirtTrail, smoothCloth),
        coatTrail: lerp(prev.coatTrail, targetCoatTrail, smoothCloth),
        coatSway: lerp(prev.coatSway, targetCoatSway, smoothCloth),
        coatFlare: lerp(prev.coatFlare !== undefined ? prev.coatFlare : 0.08, targetCoatFlare, smoothCloth),
        breath,
        strideAmp,
        blinkAmount: blinkAmount !== undefined ? blinkAmount : 0
    });
}

export function createMakaState(x = 0, y = 0) {
    return Object.freeze({
        x,
        y,
        vx: 0,
        vy: 0,
        facing: 1,
        mode: "idle",
        expression: "neutral",
        animTime: 0,
        walkPhase: 0,
        idleTime: 0,
        arriveProgress: 0,
        sadTime: 0,
        sprintIntensity: 0,
        speedRatio: 0,
        breathPhase: 0,
        blockedByWindow: false,
        blinkTime: 0,
        isBlinking: false,
        lean: 0,
        bobY: 0,
        rig: NEUTRAL_RIG,
        initialized: false
    });
}

export function stepMaka(prevState, target, rawDt, rawOptions) {
    const state = prevState || createMakaState(0, 0);
    const opts = Object.assign({}, DEFAULTS, rawOptions || {});
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 1 / 60, 0.001, 0.1);
    const size = clamp(opts.size, 48, 256);
    const maxSpeed = clamp(opts.maxSpeed, 100, 1200);
    const windows = normalizeRects(opts.windows);
    const monitors = normalizeRects(opts.monitors);

    const animTime = (state.animTime || 0) + dt;
    const nextBlinkTime = (state.blinkTime + dt) % opts.blinkPeriod;
    const blinkStart = opts.blinkPeriod - opts.blinkDuration;
    const isBlinking = nextBlinkTime >= blinkStart;
    const blinkAmount = isBlinking
        ? Math.sin(((nextBlinkTime - blinkStart) / opts.blinkDuration) * Math.PI)
        : 0;
    const breathPhase = ((state.breathPhase || 0) + dt * 2.4) % (Math.PI * 2);

    if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) {
        const idleTime = state.idleTime + dt;
        const noTargetMode = idleTime >= opts.longIdleDelay ? "napping" : "idle";
        const pos = clampOutsideWindows(state.x, state.y, windows, size, opts.windowMargin, monitors);
        const rig = computeRig(state.rig, {
            mode: noTargetMode,
            dt,
            animTime,
            walkPhase: state.walkPhase,
            breathPhase,
            arriveProgress: 0,
            sadTime: 0,
            speedRatio: 0,
            vx: 0,
            vy: 0,
            lookDx: 0,
            lookDy: 1,
            blinkAmount
        });
        return Object.freeze({
            x: pos.x,
            y: pos.y,
            vx: 0,
            vy: 0,
            facing: state.facing,
            mode: noTargetMode,
            expression: expressionFor(noTargetMode, isBlinking),
            animTime,
            walkPhase: state.walkPhase,
            idleTime,
            arriveProgress: 0,
            sadTime: 0,
            sprintIntensity: 0,
            speedRatio: 0,
            breathPhase,
            blockedByWindow: false,
            blinkTime: nextBlinkTime,
            isBlinking,
            lean: 0,
            bobY: rig.hipY * size,
            rig,
            initialized: state.initialized
        });
    }

    if (!state.initialized) {
        const offsetX = size * 0.6;
        const spawn = clampOutsideWindows(
            target.x - offsetX,
            target.y,
            windows,
            size,
            opts.windowMargin,
            monitors
        );
        const blocked = isPointInWindow(target.x, target.y, windows);
        const initialMode = blocked ? "blocked" : "idle";
        const rig = computeRig(NEUTRAL_RIG, {
            mode: initialMode,
            dt,
            animTime,
            walkPhase: 0,
            breathPhase,
            arriveProgress: 0,
            sadTime: 0,
            speedRatio: 0,
            vx: 0,
            vy: 0,
            lookDx: target.x - spawn.x,
            lookDy: target.y - spawn.y
        });
        return Object.freeze({
            x: spawn.x,
            y: spawn.y,
            vx: 0,
            vy: 0,
            facing: target.x >= spawn.x ? 1 : -1,
            mode: initialMode,
            expression: expressionFor(initialMode, isBlinking),
            animTime,
            walkPhase: 0,
            idleTime: 0,
            arriveProgress: 0,
            sadTime: 0,
            sprintIntensity: 0,
            speedRatio: 0,
            breathPhase,
            blockedByWindow: blocked,
            blinkTime: nextBlinkTime,
            isBlinking,
            lean: 0,
            bobY: 0,
            rig,
            initialized: true
        });
    }

    const startDist = size * opts.startFactor;
    const stopDist = size * opts.stopFactor;
    const farStartDist = size * opts.farStartFactor;
    const farStopDist = size * opts.farStopFactor;

    const targetBlocked = isPointInWindow(target.x, target.y, windows);
    const navGoal = targetBlocked
        ? findBlockedGoal(state.x, state.y, target.x, target.y, windows, size, opts.windowMargin, monitors)
        : target;

    const dx = navGoal.x - state.x;
    const dy = navGoal.y - state.y;
    const dist = Math.hypot(dx, dy);

    let mode = state.mode;
    if (targetBlocked) {
        if (dist <= stopDist || (mode === "blocked" && dist <= startDist)) {
            mode = "blocked";
        } else if (mode === "sprinting") {
            mode = dist <= farStopDist ? "chasing" : "sprinting";
        } else if (dist > farStartDist) {
            mode = "sprinting";
        } else {
            mode = "chasing";
        }
    } else if (mode === "sprinting") {
        if (dist <= stopDist) {
            mode = "arrived";
        } else if (dist <= farStopDist) {
            mode = "chasing";
        }
    } else if (mode === "chasing") {
        if (dist <= stopDist) {
            mode = "arrived";
        } else if (dist > farStartDist) {
            mode = "sprinting";
        }
    } else {
        if (dist > farStartDist) {
            mode = "sprinting";
        } else if (dist > startDist) {
            mode = "chasing";
        } else if (mode === "blocked") {
            mode = "idle";
        }
    }

    let vx = state.vx;
    let vy = state.vy;
    let facing = state.facing;
    let walkPhase = state.walkPhase;
    let idleTime = state.idleTime;
    let sadTime = state.sadTime || 0;

    const isMoving = mode === "chasing" || mode === "sprinting";
    const isSprinting = mode === "sprinting";
    const activeMaxSpeed = isSprinting ? maxSpeed * opts.sprintSpeedMult : maxSpeed;
    const activeAccel = isSprinting ? opts.accel * opts.sprintAccelMult : opts.accel;

    if (isMoving) {
        idleTime = 0;
        sadTime = 0;
        const slowRadius = startDist * 1.6;
        const desiredSpeed = !isSprinting && dist < slowRadius
            ? activeMaxSpeed * clamp((dist - stopDist * 0.5) / Math.max(1, slowRadius - stopDist * 0.5), 0.2, 1)
            : activeMaxSpeed;
        const invDist = dist > 0.0001 ? 1 / dist : 0;
        const desiredVx = dx * invDist * desiredSpeed;
        const desiredVy = dy * invDist * desiredSpeed;
        const dvx = desiredVx - vx;
        const dvy = desiredVy - vy;
        const dvLen = Math.hypot(dvx, dvy);
        const maxDv = activeAccel * dt;
        if (dvLen > maxDv && dvLen > 0) {
            vx += (dvx / dvLen) * maxDv;
            vy += (dvy / dvLen) * maxDv;
        } else {
            vx = desiredVx;
            vy = desiredVy;
        }

        const speed = Math.hypot(vx, vy);
        if (speed > activeMaxSpeed) {
            vx = (vx / speed) * activeMaxSpeed;
            vy = (vy / speed) * activeMaxSpeed;
        }
        if (Math.abs(dx) > 6) {
            facing = dx > 0 ? 1 : -1;
        }
        const cadence = isSprinting ? 11.0 + (speed / activeMaxSpeed) * 9.0 : 7.5 + (speed / maxSpeed) * 6.5;
        walkPhase = (walkPhase + dt * cadence) % (Math.PI * 2);
    } else {
        const decay = Math.exp(-opts.damping * dt);
        vx *= decay;
        vy *= decay;
        if (Math.hypot(vx, vy) < 4) {
            vx = 0;
            vy = 0;
        }
        if (mode === "blocked") {
            idleTime = 0;
            sadTime += dt;
            const rawDx = target.x - state.x;
            if (Math.abs(rawDx) > 6) {
                facing = rawDx > 0 ? 1 : -1;
            }
        } else {
            sadTime = 0;
            idleTime += dt;
            if (mode === "arrived" && idleTime >= opts.idleDelay) {
                mode = "idle";
            }
            if (mode === "idle" && idleTime >= opts.longIdleDelay) {
                mode = "napping";
            }
        }
    }

    const stepped = clampOutsideWindows(
        state.x + vx * dt,
        state.y + vy * dt,
        windows,
        size,
        opts.windowMargin,
        monitors
    );
    const x = stepped.x;
    const y = stepped.y;
    if (stepped.clamped) {
        vx *= 0.5;
        vy *= 0.5;
    }

    const speed = Math.hypot(vx, vy);
    const speedRatio = clamp(speed / maxSpeed, 0, opts.sprintSpeedMult);
    const prevSprint = state.sprintIntensity || 0;
    const sprintTarget = isSprinting ? 1 : 0;
    const sprintIntensity = clamp(prevSprint + (sprintTarget - prevSprint) * Math.min(1, dt * 10), 0, 1);

    const arriveProgress = mode === "arrived"
        ? clamp(idleTime / opts.idleDelay, 0, 1)
        : 0;

    const rig = computeRig(state.rig, {
        mode,
        dt,
        animTime,
        walkPhase,
        breathPhase,
        arriveProgress,
        sadTime,
        speedRatio,
        vx,
        vy,
        lookDx: target.x - x,
        lookDy: target.y - y,
        blinkAmount: mode === "idle" ? blinkAmount : 0
    });

    const lean = isMoving ? rig.torsoPitch * (180 / Math.PI) * Math.sin(rig.yaw) : 0;
    const bobY = rig.hipY * size;

    return Object.freeze({
        x,
        y,
        vx,
        vy,
        facing,
        mode,
        expression: expressionFor(mode, isBlinking),
        animTime,
        walkPhase,
        idleTime,
        arriveProgress,
        sadTime,
        sprintIntensity,
        speedRatio,
        breathPhase,
        blockedByWindow: targetBlocked,
        blinkTime: nextBlinkTime,
        isBlinking,
        lean,
        bobY,
        rig,
        initialized: true
    });
}

export function toMonitorLocal(state, monitorRect, size) {
    if (!state || !state.initialized || !monitorRect) {
        return Object.freeze({ visible: false, localX: 0, localY: 0 });
    }
    const s = Number.isFinite(size) ? size : DEFAULTS.size;
    const mx = Number.isFinite(monitorRect.x) ? monitorRect.x : 0;
    const my = Number.isFinite(monitorRect.y) ? monitorRect.y : 0;
    const mw = Number.isFinite(monitorRect.width) ? monitorRect.width : 0;
    const mh = Number.isFinite(monitorRect.height) ? monitorRect.height : 0;

    const localX = state.x - mx;
    const localY = state.y - my;
    const pad = s;
    const visible = (
        localX >= -pad &&
        localX <= mw + pad &&
        localY >= -pad &&
        localY <= mh + pad
    );
    return Object.freeze({ visible, localX, localY });
}
