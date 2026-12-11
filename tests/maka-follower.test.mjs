import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    clampOutsideWindows,
    createMakaState,
    isPointInWindow,
    parseCursorPos,
    parseTrackerFrame,
    rotateY3D,
    stepMaka,
    toMonitorLocal
} from "../lib/maka-follower.mjs";

describe("parseCursorPos and parseTrackerFrame", () => {
    it("parses Hyprland cursorpos output", () => {
        assert.deepEqual(parseCursorPos("2937, 563\n"), { x: 2937, y: 563 });
        assert.deepEqual(parseCursorPos("0,0"), { x: 0, y: 0 });
    });

    it("parses JSON tracker frames with monitors and application windows", () => {
        const frame = parseTrackerFrame('{"x":1024,"y":512,"monitors":[{"x":0,"y":0,"w":1920,"h":1080}],"windows":[{"x":100,"y":50,"w":800,"h":600}]}');
        assert.deepEqual(frame, {
            x: 1024,
            y: 512,
            monitors: [{ x: 0, y: 0, w: 1920, h: 1080 }],
            windows: [{ x: 100, y: 50, w: 800, h: 600 }]
        });
        assert.deepEqual(parseCursorPos('{"x":1024,"y":512,"windows":[]}'), { x: 1024, y: 512 });
    });

    it("returns null on malformed strings", () => {
        assert.equal(parseCursorPos(""), null);
        assert.equal(parseCursorPos("abc, 10"), null);
        assert.equal(parseCursorPos("100"), null);
        assert.equal(parseCursorPos(null), null);
        assert.equal(parseTrackerFrame("{not-json"), null);
    });
});

describe("stepMaka state machine", () => {
    it("snaps near first valid cursor position without flying from origin", () => {
        const initial = createMakaState(0, 0);
        const next = stepMaka(initial, { x: 1000, y: 500 }, 1 / 60, { size: 100 });
        assert.equal(next.initialized, true);
        assert.equal(next.mode, "idle");
        assert.equal(next.expression, "neutral");
        assert.equal(next.x, 940);
        assert.equal(next.y, 500);
    });

    it("transitions idle -> chasing -> arrived -> idle with matching expressions", () => {
        let s = stepMaka(createMakaState(), { x: 500, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        assert.equal(s.mode, "idle");
        assert.equal(s.expression, "neutral");

        s = stepMaka(s, { x: 520, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        assert.equal(s.mode, "idle");

        s = stepMaka(s, { x: 760, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        assert.equal(s.mode, "chasing");
        assert.equal(s.expression, "focused");
        assert.equal(s.facing, 1);

        let sawArrivedHappy = false;
        let sawWaveUp = false;
        for (let i = 0; i < 120; i++) {
            s = stepMaka(s, { x: 760, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
            const speed = Math.hypot(s.vx, s.vy);
            assert.ok(speed <= 400.01, `speed ${speed} exceeded maxSpeed`);
            if (s.mode === "arrived") {
                assert.equal(s.expression, "happy");
                sawArrivedHappy = true;
                if (s.rig.armWave > 0.3) sawWaveUp = true;
            }
        }
        assert.equal(sawArrivedHappy, true);
        assert.equal(sawWaveUp, true);
        assert.ok(s.mode === "arrived" || s.mode === "idle");

        for (let i = 0; i < 90; i++) {
            s = stepMaka(s, { x: 760, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        }
        assert.equal(s.mode, "idle");
        assert.equal(s.vx, 0);
        assert.equal(s.vy, 0);
    });

    it("rotates freely in 360-degree 3D yaw (side, back, front) and runs forward not backwards", () => {
        let s = stepMaka(createMakaState(), { x: 500, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });

        for (let i = 0; i < 40; i++) {
            s = stepMaka(s, { x: 1400, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        }
        assert.ok(s.rig.yaw > 1.2 && s.rig.yaw < 1.9, `expected right-facing yaw ~1.57, got ${s.rig.yaw}`);
        const forwardVec = rotateY3D(0, 0, 1, s.rig.yaw);
        assert.ok(forwardVec.x > 0.9, `expected forward +Z to point right (+X), got ${forwardVec.x}`);
        const trailingCoat = rotateY3D(0, 0, -s.rig.coatTrail, s.rig.yaw);
        assert.ok(trailingCoat.x < -0.5, `expected coat trail behind Maka (-X), got ${trailingCoat.x}`);
        assert.ok(s.rig.torsoPitch > 0.2, `expected forward torso lean, got ${s.rig.torsoPitch}`);

        for (let i = 0; i < 50; i++) {
            s = stepMaka(s, { x: s.x, y: -1000 }, 1 / 60, { size: 100, maxSpeed: 400 });
        }
        const upForward = rotateY3D(0, 0, 1, s.rig.yaw);
        assert.ok(upForward.z < -0.8, `expected back view (forward pointing away -Z) when running up, got z=${upForward.z}`);

        for (let i = 0; i < 50; i++) {
            s = stepMaka(s, { x: s.x, y: 3000 }, 1 / 60, { size: 100, maxSpeed: 400 });
        }
        const downForward = rotateY3D(0, 0, 1, s.rig.yaw);
        assert.ok(downForward.z > 0.8, `expected front view (forward pointing toward camera +Z) when running down, got z=${downForward.z}`);
    });

    it("enters sprinting with panicked expression and speed boost when cursor is too far away", () => {
        let s = stepMaka(createMakaState(), { x: 200, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        s = stepMaka(s, { x: 900, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        assert.equal(s.mode, "sprinting");
        assert.equal(s.expression, "panicked");

        let maxObservedSpeed = 0;
        for (let i = 0; i < 40; i++) {
            s = stepMaka(s, { x: 900, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
            maxObservedSpeed = Math.max(maxObservedSpeed, Math.hypot(s.vx, s.vy));
        }
        assert.ok(maxObservedSpeed > 420, `expected sprint boost above 420, got ${maxObservedSpeed}`);
    });

    it("drives 2-bone legs, opposite-phase arms, pigtails, skirt, and coat tails while moving", () => {
        let s = stepMaka(createMakaState(), { x: 200, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        for (let i = 0; i < 30; i++) {
            s = stepMaka(s, { x: 200, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
        }
        assert.ok(Math.abs(s.rig.breath) > 0.1);

        let maxArm = 0;
        let maxLegHip = 0;
        let maxKnee = 0;
        let maxCoat = 0;
        let maxTail = 0;
        for (let i = 0; i < 60; i++) {
            s = stepMaka(s, { x: 1100, y: 500 }, 1 / 60, { size: 100, maxSpeed: 400 });
            maxArm = Math.max(maxArm, Math.abs(s.rig.armLShoulder));
            maxLegHip = Math.max(maxLegHip, Math.abs(s.rig.legLHip));
            maxKnee = Math.max(maxKnee, s.rig.legLKnee, s.rig.legRKnee);
            maxCoat = Math.max(maxCoat, s.rig.coatTrail);
            maxTail = Math.max(maxTail, s.rig.pigtailTrail);
        }
        assert.ok(maxArm > 0.7, `expected energetic arm swing, got ${maxArm}`);
        assert.ok(maxLegHip > 0.6, `expected full leg stride, got ${maxLegHip}`);
        assert.ok(maxKnee > 0.7, `expected 2-bone knee flexion, got ${maxKnee}`);
        assert.ok(maxCoat > 0.6, `expected trailing coat tails, got ${maxCoat}`);
        assert.ok(maxTail > 0.6, `expected trailing pigtails, got ${maxTail}`);
    });

    it("blinks during idle state", () => {
        let s = stepMaka(createMakaState(), { x: 500, y: 500 }, 1 / 60, { size: 100 });
        let sawBlink = false;
        for (let i = 0; i < 300; i++) {
            s = stepMaka(s, { x: 500, y: 500 }, 1 / 60, { size: 100 });
            if (s.expression === "blink") {
                sawBlink = true;
                break;
            }
        }
        assert.equal(sawBlink, true);
    });

    it("flips facing when chasing left and avoids jitter on small dx", () => {
        let s = stepMaka(createMakaState(), { x: 1000, y: 500 }, 1 / 60, { size: 100 });
        s = stepMaka(s, { x: 700, y: 500 }, 1 / 60, { size: 100 });
        assert.equal(s.mode, "chasing");
        assert.equal(s.facing, -1);

        const stable = stepMaka(s, { x: s.x + 3, y: s.y + 300 }, 1 / 60, { size: 100 });
        assert.equal(stable.facing, -1);
    });

    it("never enters an application window, stays on-screen for tall windows, and makes a sad face", () => {
        const monitors = [
            { x: 0, y: 0, w: 1920, h: 1080 },
            { x: 1920, y: 0, w: 1920, h: 1080 }
        ];
        const tallWindow = [{ x: 31, y: 71, w: 1858, h: 978 }];
        const onScreenClamp = clampOutsideWindows(1419, 712, tallWindow, 112, 6, monitors);
        assert.equal(onScreenClamp.clamped, true);
        assert.ok(onScreenClamp.y <= 1080, `expected on-screen y <= 1080, got ${onScreenClamp.y}`);
        assert.ok(onScreenClamp.x >= 1920, `expected right-edge clamp onto second monitor, got x=${onScreenClamp.x}`);

        const windows = [{ x: 600, y: 200, w: 600, h: 500 }];
        assert.equal(isPointInWindow(800, 400, windows), true);
        assert.equal(isPointInWindow(300, 400, windows), false);

        let s = stepMaka(createMakaState(), { x: 400, y: 400 }, 1 / 60, { size: 100, windows, monitors });
        assert.equal(s.mode, "idle");

        for (let i = 0; i < 180; i++) {
            s = stepMaka(s, { x: 850, y: 400 }, 1 / 60, { size: 100, maxSpeed: 400, windows, monitors });
            assert.equal(isPointInWindow(s.x, s.y, windows), false, `Maka entered window at (${s.x}, ${s.y})`);
        }
        assert.equal(s.mode, "blocked");
        assert.equal(s.expression, "sad");
        assert.equal(s.blockedByWindow, true);
        assert.equal(s.facing, 1);
        assert.ok(s.rig.headPitch > 0.15);

        s = stepMaka(s, { x: 300, y: 400 }, 1 / 60, { size: 100, maxSpeed: 400, windows, monitors });
        assert.equal(s.mode, "chasing");
        assert.equal(s.blockedByWindow, false);
    });

    it("projects global coordinates across dual monitors", () => {
        const dp2 = { x: 0, y: 0, width: 1920, height: 1080 };
        const hdmi = { x: 1920, y: 0, width: 1920, height: 1080 };
        const s = stepMaka(createMakaState(), { x: 2500, y: 400 }, 1 / 60, { size: 100 });

        const onDp2 = toMonitorLocal(s, dp2, 100);
        const onHdmi = toMonitorLocal(s, hdmi, 100);
        assert.equal(onDp2.visible, false);
        assert.equal(onHdmi.visible, true);
        assert.equal(onHdmi.localX, 2440 - 1920);
        assert.equal(onHdmi.localY, 400);
    });

    it("produces natural squash-stretch, torso twist, and secondary pigtail/coat motion without NaN", () => {
        let s = stepMaka(createMakaState(), { x: 200, y: 500 }, 1 / 60, { size: 112, maxSpeed: 420 });
        let minSquashY = 2;
        let maxSquashY = 0;
        let maxTwist = 0;
        let maxPigtailLift = -2;

        for (let i = 0; i < 60; i++) {
            s = stepMaka(s, { x: s.x + 900, y: 500 }, 1 / 60, { size: 112, maxSpeed: 420 });
            for (const val of Object.values(s.rig)) {
                assert.equal(Number.isFinite(val), true, `non-finite rig value: ${val}`);
            }
            minSquashY = Math.min(minSquashY, s.rig.squashY);
            maxSquashY = Math.max(maxSquashY, s.rig.squashY);
            maxTwist = Math.max(maxTwist, Math.abs(s.rig.torsoYawOffset));
            maxPigtailLift = Math.max(maxPigtailLift, s.rig.pigtailLift);
        }
        assert.ok(maxSquashY - minSquashY > 0.04, `expected sprint squash-stretch range, got ${maxSquashY - minSquashY}`);
        assert.ok(maxTwist > 0.08, `expected counter-rotating torso twist, got ${maxTwist}`);
        assert.ok(maxPigtailLift > 0.15, `expected pigtail secondary lift, got ${maxPigtailLift}`);
    });

    it("transitions from idle to napping after longIdleDelay and wakes up on cursor move", () => {
        let s = stepMaka(createMakaState(), { x: 400, y: 400 }, 1 / 60, { size: 100, longIdleDelay: 1.5 });
        assert.equal(s.mode, "idle");

        for (let i = 0; i < 120; i++) {
            s = stepMaka(s, { x: 400, y: 400 }, 1 / 60, { size: 100, longIdleDelay: 1.5 });
        }
        assert.equal(s.mode, "napping");
        assert.equal(s.expression, "sleepy");

        s = stepMaka(s, { x: 550, y: 400 }, 1 / 60, { size: 100, longIdleDelay: 1.5 });
        assert.equal(s.mode, "chasing");
        assert.equal(s.idleTime, 0);
    });
});
