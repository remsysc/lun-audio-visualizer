#version 440

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec2 resolution;
    float panels;
    float bars;
    float bass;
    float time;
    float intensity;
    float topOffset;
    float flareMode;
    float orbMode;
    float particleMode;
    float bottomBarsEnabled;
    float topBarsEnabled;
    vec2 flarePos;
    vec2 orbPos;
    vec4 edgeColor;
    vec4 barLow;
    vec4 barHigh;
    vec4 gutterColor;
    vec4 flareColor;
    vec4 orbCoreColor;
};

layout(binding = 1) uniform sampler2D source;
layout(binding = 2) uniform sampler2D dataTex;
layout(binding = 3) uniform sampler2D skyMask;

float sampleData(float idx, float row) {
    return texture(dataTex, vec2((idx + 0.5) / bars, (row + 0.5) / 3.0)).r;
}

vec3 sampleTint(float panelIdx) {
    return texture(dataTex, vec2((panelIdx + 0.5) / bars, 2.5 / 3.0)).rgb;
}

float sampleSmooth(float xNorm, float row) {
    float f = clamp(xNorm * bars - 0.5, 0.0, bars - 1.0);
    float i0 = floor(f);
    float i1 = min(i0 + 1.0, bars - 1.0);
    float t = fract(f);
    return mix(sampleData(i0, row), sampleData(i1, row), t);
}

mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
}

vec3 hash33(vec3 p) {
    p = vec3(
        dot(p, vec3(127.1, 311.7, 74.7)),
        dot(p, vec3(269.5, 183.3, 246.1)),
        dot(p, vec3(113.5, 271.9, 124.6))
    );
    return fract(sin(p) * 43758.5453123);
}

vec2 voronoi3(vec3 x) {
    vec3 n = floor(x);
    vec3 f = fract(x);
    float f1 = 8.0;
    float f2 = 8.0;
    for (int k = -1; k <= 1; k++) {
        for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
                vec3 g = vec3(float(i), float(j), float(k));
                vec3 o = hash33(n + g);
                vec3 r = g + o - f;
                float d = dot(r, r);
                if (d < f1) {
                    f2 = f1;
                    f1 = d;
                } else if (d < f2) {
                    f2 = d;
                }
            }
        }
    }
    float s1 = sqrt(f1);
    float s2 = sqrt(f2);
    return vec2(s1, s2 - s1);
}

float geodesicWire(vec3 dir) {
    vec3 a = abs(dir);
    a /= max(a.x + a.y + a.z, 0.0001);
    float n = 4.0;
    vec2 f = fract(a.xy * n);
    float e1 = min(f.x, 1.0 - f.x);
    float e2 = min(f.y, 1.0 - f.y);
    float e3 = abs(f.x + f.y - 1.0) * 0.70710678;
    return min(min(e1, e2), e3);
}

vec2 orbSurface(vec3 dir, float coreR) {
    float ang = atan(dir.y, dir.x);
    float spec = sampleSmooth(mix(0.05, 0.85, abs(ang) / 3.14159265), 0.0);
    vec2 v1 = voronoi3(dir * 2.25);
    vec2 v2 = voronoi3(dir * 4.3 + vec3(3.7, 1.9, 2.5));
    float spike1 = pow(clamp(1.0 - v1.x * 1.32, 0.0, 1.0), 1.85);
    float spike2 = pow(clamp(1.0 - v2.x * 1.28, 0.0, 1.0), 2.15);
    float spikeExt = (0.115 + 0.115 * spec + 0.070 * bass) * (1.05 * spike1 + 0.58 * spike2) * intensity;
    return vec2(coreR * 1.05 + spikeExt, min(v1.y, v2.y));
}

void glassPolyEdge(vec2 p, vec2 a, vec2 b, inout float d2, inout float s) {
    vec2 e = b - a;
    vec2 w = p - a;
    vec2 proj = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-8), 0.0, 1.0);
    d2 = min(d2, dot(proj, proj));

    bool c1 = p.y >= a.y;
    bool c2 = p.y < b.y;
    bool c3 = e.x * w.y > e.y * w.x;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) {
        s = -s;
    }
}

float brokenGlassSdf(vec2 p, vec3 seed) {
    vec3 hShape = hash33(seed + vec3(1.7, 3.1, 5.3));
    int vertCount = min(6, 3 + int(floor(hShape.x * 4.0)));

    float elongX = mix(0.95, 1.45, hShape.y);
    float elongY = mix(0.28, 0.78, hShape.z);
    float baseR = 0.042;

    vec3 hNotch = hash33(seed + vec3(9.2, 4.4, 2.1));
    bool hasNotch = (vertCount >= 4) && (hNotch.x > 0.35);
    int notchIdx = 1 + int(floor(hNotch.y * float(vertCount - 1)));
    float sector = 6.2831853 / float(vertCount);

    float d2 = 1e9;
    float s = 1.0;
    vec2 v0 = vec2(0.0);
    vec2 prev = vec2(0.0);

    for (int k = 0; k < 6; k++) {
        if (k < vertCount) {
            vec3 hv = hash33(seed + vec3(float(k) * 13.7, 7.3, 2.9));
            float ang = (float(k) + mix(0.12, 0.88, hv.x)) * sector;
            float r = baseR * mix(0.52, 1.15, hv.y);
            if (hasNotch && k == notchIdx) {
                r *= mix(0.25, 0.50, hv.z);
            }
            vec2 cur = vec2(cos(ang) * elongX, sin(ang) * elongY) * r;
            if (k == 0) {
                v0 = cur;
            } else {
                glassPolyEdge(p, prev, cur, d2, s);
            }
            prev = cur;
        }
    }

    glassPolyEdge(p, prev, v0, d2, s);
    return s * sqrt(d2);
}

float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash33(vec3(i, 1.7)).x;
    float b = hash33(vec3(i + vec2(1.0, 0.0), 1.7)).x;
    float c = hash33(vec3(i + vec2(0.0, 1.0), 1.7)).x;
    float d = hash33(vec3(i + vec2(1.0, 1.0), 1.7)).x;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm2(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
        v += amp * noise2(p);
        p = p * 2.03 + vec2(17.1, 31.7);
        amp *= 0.5;
    }
    return v;
}

vec2 largeLightShafts(float angle, float d, float bins, float seed, float t, float audioEnergy) {
    float a = fract((angle + 3.14159265) / 6.2831853) * bins;
    float idx = mod(floor(a), bins);
    float f0 = fract(a) - 0.5;
    vec3 h = hash33(vec3(idx, seed, 4.7));
    float jitter = (h.y - 0.5) * 0.18;
    float f = f0 - jitter;
    float maxHalf = max(0.28, 0.5 - abs(jitter));
    float swell = 0.5 + 0.5 * sin(t * (0.50 + h.y * 0.80) + h.x * 25.0);
    float gate = smoothstep(0.38, 0.74, h.z * 0.72 + swell * 0.38);
    float widthScale = mix(1.02, 1.85, h.z) / maxHalf;
    float cone = clamp(1.0 - abs(f) * widthScale, 0.0, 1.0);
    float softEdge = pow(cone, 1.20);
    float hotCore = pow(cone, 1.45);
    float maxLen = (0.28 + pow(h.x, 1.65) * 0.96) * (0.78 + 0.95 * audioEnergy);
    float radialEnv = pow(smoothstep(maxLen, 0.015, d), 0.48) * smoothstep(0.008, 0.04, d);
    float amp = 0.50 + 0.80 * h.y;
    return vec2(softEdge, hotCore) * radialEnv * gate * amp;
}

float radialEmbers(float angle, float d, float angBins, float radScale, float seed, float t) {
    if (d < 0.05 || d > 0.36) {
        return 0.0;
    }
    float a = (angle + 3.14159265) / 6.2831853 * angBins;
    float r = d * radScale - t * (0.40 + seed * 0.05);
    vec2 cell = floor(vec2(a, r));
    vec2 local = fract(vec2(a, r)) - 0.5;
    vec3 h = hash33(vec3(cell, seed));
    float gate = step(0.66, h.x);
    vec2 off = (h.yz - 0.5) * vec2(0.45, 0.55);
    vec2 diff = local - off;
    float streakDist = length(vec2(diff.x * 3.8, diff.y * 1.1));
    float ember = gate * smoothstep(0.30, 0.04, streakDist);
    float env = smoothstep(0.36, 0.11, d) * smoothstep(0.05, 0.11, d);
    return ember * env * (0.65 + 0.35 * sin(t * 4.2 + h.x * 40.0));
}

void drawFlyingShard(inout vec3 col, vec2 uv, vec2 aspect, float idx, float t, float boost) {
    vec3 h1 = hash33(vec3(idx, 3.7, 9.1));
    vec3 h2 = hash33(vec3(idx, 11.3, 5.4));

    float speed = 0.08 + h1.x * 0.08;
    float phase = t * speed + h1.y;
    float cycle = floor(phase);
    float life = fract(phase);
    vec3 shapeSeed = vec3(idx, cycle, 17.3);
    vec3 hc = hash33(shapeSeed + vec3(4.1, 2.7, 8.3));

    float gustPhase = life * 6.8 + h1.y * 6.2831853;
    float wavePhase = life * 5.6 + h1.z * 6.2831853;
    float subPhase = wavePhase * 1.85 + h2.x * 6.2831853;
    float x = 1.10 - life * 1.24 - 0.036 * sin(gustPhase);
    float baseY = 0.14 + hc.x * 0.68;
    float slope = 0.14 + (hc.y - 0.5) * 0.22;
    float y = baseY + (life - 0.5) * slope + 0.072 * sin(wavePhase) + 0.026 * cos(subPhase);
    vec2 center = vec2(x, y);

    float scale = (0.72 + 0.48 * hc.z) * (0.88 + 0.22 * sin(life * 3.14159265));
    vec2 d = (uv - center) * aspect;
    float bound = 0.105 * scale + 0.06;
    if (length(d) > bound) {
        return;
    }

    float edgeFade = smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.94, life);
    float velX = (-1.24 - 0.036 * 6.8 * cos(gustPhase)) * aspect.x;
    float velY = (slope + 0.072 * 5.6 * cos(wavePhase) - 0.026 * 5.6 * 1.85 * sin(subPhase)) * aspect.y;
    float windAng = atan(velY, velX);
    float flutterRock = 0.55 * sin(t * (1.7 + h2.y * 1.1) + h2.z * 6.2831853);
    float spin = -windAng + flutterRock + (hc.y - 0.5) * 0.9;
    vec2 local = rot2(spin) * d / max(scale, 0.001);
    float bank = mix(0.46, 1.0, abs(cos(t * (1.4 + h2.x * 0.9) + h1.y * 6.2831853)));
    local.y /= bank;

    vec3 cyanGlow = vec3(0.08, 0.88, 1.0);
    vec3 blueHalo = vec3(0.06, 0.38, 1.0);
    float effBoost = boost * edgeFade;

    float sd = brokenGlassSdf(local, shapeSeed);
    float outerHalo = exp(-max(sd, 0.0) * 62.0) * 0.55;
    float tightGlow = exp(-max(sd, 0.0) * 170.0) * 0.90;
    float rim = smoothstep(0.0038, 0.0005, abs(sd + 0.0014));
    float inside = smoothstep(0.0012, -0.0012, sd);

    float facetAng = hc.x * 6.2831853;
    float facetCoord = dot(local, vec2(cos(facetAng), sin(facetAng)));
    float facetSplit = smoothstep(-0.003, 0.003, facetCoord - (hc.z - 0.5) * 0.012);
    float sheen = smoothstep(-0.025, 0.03, local.x + local.y * 0.6) * 0.22 + facetSplit * 0.16;
    vec3 glassFill = mix(col, vec3(0.92, 0.99, 1.0), 0.58 + sheen);

    col = mix(col, glassFill, inside * 0.84 * edgeFade);
    col += (blueHalo * outerHalo * 0.70 + cyanGlow * (tightGlow * 0.75 + rim * 0.95) + vec3(1.0) * rim * 0.70) * effBoost;
}

vec2 quadBezier(vec2 a, vec2 b, vec2 c, float t) {
    float u = 1.0 - t;
    return u * u * a + 2.0 * u * t * b + t * t * c;
}

vec2 quadBezierDeriv(vec2 a, vec2 b, vec2 c, float t) {
    return 2.0 * (1.0 - t) * (b - a) + 2.0 * t * (c - b);
}

float closestQuadBezierT(vec2 p, vec2 a, vec2 b, vec2 c) {
    vec2 ab = c - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    vec2 dd = 2.0 * (a - 2.0 * b + c);
    for (int i = 0; i < 5; i++) {
        vec2 pos = quadBezier(a, b, c, t);
        vec2 d1 = quadBezierDeriv(a, b, c, t);
        vec2 diff = pos - p;
        float num = dot(diff, d1);
        float den = dot(d1, d1) + dot(diff, dd);
        t = clamp(t - num / max(den, 1e-5), 0.0, 1.0);
    }
    return t;
}

float distToSegment(vec2 p, vec2 a, vec2 b, out float segT) {
    vec2 ab = b - a;
    segT = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    return length(p - (a + ab * segT));
}

void drawTiamatComet(inout vec3 col, vec2 uv, vec2 aspect, float tNow, float energy, float effIntensity, float sky) {
    vec2 p = uv * aspect;
    vec2 sway = vec2(0.010 * sin(tNow * 0.19), 0.006 * cos(tNow * 0.23));

    // Distant high-altitude sweeping arc shifted slightly right so the head & blue glow sit in open sky
    vec2 P0 = (vec2(0.460, 0.355) + sway * 0.35) * aspect;
    vec2 P1 = (vec2(0.600, 0.142) + sway * 0.50) * aspect;
    vec2 P2 = (vec2(0.950, -0.025) + sway * 0.30) * aspect;

    float bt = closestQuadBezierT(p, P0, P1, P2);
    vec2 bPos = quadBezier(P0, P1, P2, bt);
    vec2 bTang = normalize(quadBezierDeriv(P0, P1, P2, bt));
    // Normal pointing toward lower-right side of the sweeping arc
    vec2 bNorm = vec2(-bTang.y, bTang.x);
    if (bNorm.y < 0.0) {
        bNorm = -bNorm;
    }
    float signedD = dot(p - bPos, bNorm);
    float absD = length(p - bPos);

    // Fine distant Shinkai painted striations along the arc
    float flow1 = noise2(vec2(bt * 11.0 - tNow * 0.38, signedD * 88.0 + sin(bt * 5.0) * 1.4));
    float flow2 = noise2(vec2(bt * 20.0 - tNow * 0.62, signedD * 145.0 - 2.3));
    float rays = smoothstep(0.24, 0.86, noise2(vec2(bt * 7.5 - tNow * 0.20, signedD * 185.0 + bt * 18.0)));
    float plumeEnv = smoothstep(0.04, 0.28, bt);
    float headFade = smoothstep(-0.01, 0.04, bt);
    float audioBoost = 0.74 + 0.34 * energy;

    // 1. Slender, distant cyan-white main spine widening gracefully toward upper-right
    float spineW = mix(0.0018, 0.0135, pow(bt, 1.60)) * (0.94 + 0.12 * energy);
    float spineCore = exp(-pow(absD / max(spineW * 0.42, 0.0010), 1.65)) * (0.90 + 0.30 * flow1);
    float spineGlow = exp(-absD / max(spineW * 2.15, 0.0038)) * (0.72 + 0.35 * flow1);

    // 2. Delicate upper-left feathered streaks fanning softly off the spine
    float upperW = mix(0.003, 0.046, pow(bt, 1.50));
    float upperSide = smoothstep(0.006, -0.008, signedD);
    float upperFeather = exp(-abs(signedD) / max(upperW, 0.003)) * upperSide * plumeEnv * (0.35 + 0.65 * rays) * (0.55 + 0.45 * flow2);

    // 3. Lower-right iridescent Shinkai aurora ribbons (aqua-mint -> magenta-pink -> deep sapphire blue)
    float mintOff = 0.005 + 0.028 * pow(bt, 1.45) + 0.003 * sin(bt * 10.0 - tNow * 0.8);
    float mintW = 0.005 + 0.022 * pow(bt, 1.35);
    float mintBand = exp(-pow((signedD - mintOff) / max(mintW, 0.004), 2.0)) * plumeEnv * (0.52 + 0.52 * flow1);

    float magOff = 0.010 + 0.058 * pow(bt, 1.52) + 0.005 * cos(bt * 8.0 - tNow * 0.6);
    float magW = 0.007 + 0.036 * pow(bt, 1.38);
    float magBand = exp(-pow((signedD - magOff) / max(magW, 0.005), 2.0)) * smoothstep(0.14, 0.42, bt) * (0.46 + 0.58 * flow2);

    float blueOff = 0.008 + 0.048 * pow(bt, 1.48);
    float blueW = 0.014 + 0.084 * pow(bt, 1.42);
    float blueWash = exp(-pow((signedD - blueOff) / max(blueW, 0.010), 2.0)) * smoothstep(0.01, 0.22, bt) * (0.50 + 0.52 * flow1) * (0.62 + 0.38 * rays);

    // 4. Fine glittering stardust inside the upper-right aurora plume
    vec2 starGrid = vec2(bt * 125.0 - tNow * 0.30, signedD * 145.0);
    vec2 sCell = floor(starGrid);
    vec2 sLoc = fract(starGrid) - 0.5;
    vec3 sh = hash33(vec3(sCell, 31.7));
    float sTwink = 0.45 + 0.55 * sin(tNow * (3.0 + sh.y * 5.0) + sh.x * 50.0);
    float sDot = step(0.78, sh.x) * smoothstep(0.22, 0.02, length(sLoc - (sh.yz - 0.5) * 0.62));
    float starMask = clamp((blueWash * 1.2 + magBand * 1.1 + upperFeather * 0.9) * smoothstep(0.22, 0.52, bt), 0.0, 1.0);
    float stardust = sDot * sTwink * starMask * (0.78 + 0.48 * energy);

    // 5. Distant pinpoint cyan comet head with richer electric-blue halo + delicate hairline fork
    float headD = length(p - P0);
    float headCore = exp(-headD * 150.0) * (1.08 + 0.40 * energy);
    float headHalo = exp(-headD * 34.0) * (0.68 + 0.36 * energy);
    float headBlueAura = exp(-headD * 16.0) * (0.42 + 0.28 * energy);
    vec2 forkEnd = P0 + vec2(0.022, -0.105) * aspect;
    float forkT;
    float forkD = distToSegment(p, P0, forkEnd, forkT);
    float forkLine = exp(-forkD * 420.0) * smoothstep(1.0, 0.05, forkT) * (0.72 + 0.25 * energy);
    float forkGlow = exp(-forkD * 115.0) * smoothstep(1.0, 0.05, forkT) * 0.42;

    // 6. Distant splitting red-orange falling fragment peeling off into the open sky
    vec2 S0 = quadBezier(P0, P1, P2, 0.38);
    vec2 S1 = (vec2(0.558, 0.280) + sway * 0.40) * aspect;
    vec2 S2 = (vec2(0.535, 0.392) + sway * 0.30) * aspect;
    float st = closestQuadBezierT(p, S0, S1, S2);
    vec2 sPos = quadBezier(S0, S1, S2, st);
    float splitD = length(p - sPos);
    float splitEnv = smoothstep(0.0, 0.08, st);
    float splitLine = exp(-splitD * mix(460.0, 320.0, st)) * splitEnv;
    float splitHalo = exp(-splitD * mix(135.0, 92.0, st)) * splitEnv * 0.45;
    float redMix = smoothstep(0.74, 0.96, st);
    vec3 splitTrailCol = mix(vec3(0.24, 0.52, 1.0), vec3(1.0, 0.24, 0.14), redMix);

    // Small distant blazing red-orange fragment tip + fine sparks right behind S2
    float fragD = length(p - S2);
    float fragFlicker = 0.90 + 0.20 * sin(tNow * 14.0) * (0.5 + 0.5 * energy);
    float fragCore = exp(-fragD * 185.0) * (1.15 + 0.45 * energy) * fragFlicker;
    float fragFlame = exp(-fragD * 58.0) * (0.78 + 0.42 * energy) * fragFlicker;
    float fragSparks = 0.0;
    for (int k = 0; k < 4; k++) {
        float fk = float(k);
        float spPhase = fract(tNow * (0.85 + 0.22 * fk) + fk * 0.37);
        vec2 spOff = vec2(0.004 * sin(fk * 4.1 + tNow * 3.0), -0.022 * spPhase) * aspect;
        float spd = length(p - (S2 + spOff));
        fragSparks += exp(-spd * 300.0) * (1.0 - spPhase) * 0.75;
    }

    // 7. Animated distant debris pieces breaking off the comet, falling down, and fading out
    vec3 fallingCol = vec3(0.0);
    for (int f = 0; f < 4; f++) {
        float ff = float(f);
        float fSpeed = 0.16 + 0.035 * ff;
        float fPhase = tNow * fSpeed + ff * 0.29;
        float fCycle = floor(fPhase);
        float fLife = fract(fPhase);
        vec3 fh = hash33(vec3(ff, fCycle, 41.9));

        // Detach from a point along the comet arc and arc downward with gravity
        float spawnT = mix(0.14, 0.68, fh.x);
        vec2 spawnPos = quadBezier(P0, P1, P2, spawnT);
        vec2 driftV = vec2(-0.045 - 0.035 * fh.y, 0.11 + 0.06 * fh.z) * aspect;
        vec2 gravA = vec2(-0.012, 0.095) * aspect;
        vec2 curPos = spawnPos + driftV * fLife + gravA * (fLife * fLife);
        float tailLife = max(0.0, fLife - 0.14);
        vec2 tailPos = spawnPos + driftV * tailLife + gravA * (tailLife * tailLife);

        // Smooth ignite on break-off, then gradual distant fade-out as it falls
        float fEnv = smoothstep(0.0, 0.10, fLife) * pow(smoothstep(1.0, 0.28, fLife), 1.35);
        float fSegT;
        float fSegD = distToSegment(p, tailPos, curPos, fSegT);
        float fTrail = exp(-fSegD * 520.0) * smoothstep(0.0, 1.0, fSegT) * fEnv;
        float fTrailGlow = exp(-fSegD * 145.0) * smoothstep(0.0, 1.0, fSegT) * fEnv * 0.45;
        float fHeadD = length(p - curPos);
        float fHead = exp(-fHeadD * 260.0) * fEnv;
        float fHalo = exp(-fHeadD * 82.0) * fEnv * 0.55;

        // Transitions from icy cyan-blue on detachment to warm amber-orange as it burns & fades
        vec3 pieceTint = mix(vec3(0.32, 0.86, 1.0), vec3(1.0, 0.48, 0.22), smoothstep(0.15, 0.72, fLife));
        fallingCol += pieceTint * (fTrail * 0.85 + fTrailGlow * 0.70 + fHalo * 0.85)
            + vec3(1.0) * (fHead * 1.05 + fTrail * 0.45);
    }

    vec3 cCobalt = vec3(0.08, 0.36, 1.0);
    vec3 cCyan = vec3(0.22, 0.92, 1.0);
    vec3 cMint = vec3(0.18, 0.96, 0.78);
    vec3 cMagenta = vec3(0.92, 0.22, 0.82);
    vec3 cRedFlame = vec3(1.0, 0.18, 0.05);
    vec3 cGold = vec3(1.0, 0.82, 0.40);

    vec3 softAtmos = cCobalt * (blueWash * 0.86 + headBlueAura * 0.95 + upperFeather * 0.44 + forkGlow * 0.70)
        + cCyan * (spineGlow * 0.82 + upperFeather * 0.52 + headHalo * 0.88)
        + cMint * (mintBand * 0.64)
        + cMagenta * (magBand * 0.62);
    vec3 crispBody = cCyan * (forkLine * 0.72)
        + splitTrailCol * (splitLine * 0.92 + splitHalo * 0.60)
        + cRedFlame * (fragFlame * 1.08 + fragSparks * 0.85)
        + cGold * (fragCore * 0.50 + fragSparks * 0.40)
        + fallingCol
        + vec3(1.0) * (spineCore * 0.88 * headFade + headCore * 0.92 + forkLine * 0.40 + splitLine * 0.40 + fragCore * 0.90 + stardust * 0.90);

    // Occlude strictly behind foreground silhouettes, with a whisper-thin atmospheric rim-wrap
    col += (crispBody * sky + softAtmos * max(sky, 0.03 * smoothstep(0.0, 0.25, sky + 0.05))) * audioBoost * effIntensity;
}

float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-5), 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}

// Returns vec4(localX, localY, cellIdX, cellIdY) for a pointy-top hexagonal tiling
vec4 hexGrid2(vec2 uv) {
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(uv, r) - h;
    vec2 b = mod(uv - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    vec2 id = uv - gv;
    return vec4(gv, id);
}

float hexDist2(vec2 p) {
    p = abs(p);
    return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
}

// Anime-faithful 3D Kishin Egg (fiery crimson core + dark maroon cracked shell + sharp S-flame wisp + contained aura)
void drawSoulEaterSoul(inout vec3 col, vec2 od, float mode, float tNow, float bassVal, float effIntensity) {
    if (length(od) > 0.34) {
        return;
    }

    float sc = 0.96 + 0.08 * bassVal * effIntensity;
    vec2 p = od / sc;

    bool isEvans = mode < 1.5;
    bool isWitch = mode >= 1.5 && mode < 2.5;
    bool isKishin = mode >= 2.5;

    // Anime Kishin Egg fiery crimson-red & deep blood-maroon palette (plus Evans cyan & Witch violet)
    vec3 glowCore = isKishin ? vec3(1.0, 0.22, 0.30)
        : (isWitch ? vec3(0.78, 0.30, 1.0) : vec3(0.32, 0.86, 1.0));
    vec3 glowRim = isKishin ? vec3(0.96, 0.12, 0.22)
        : (isWitch ? vec3(0.62, 0.14, 1.0) : vec3(0.14, 0.66, 1.0));
    vec3 innerBlood = isKishin ? vec3(0.56, 0.04, 0.13)
        : (isWitch ? vec3(0.28, 0.05, 0.48) : vec3(0.08, 0.32, 0.62));
    vec3 wispShade = isKishin ? vec3(0.90, 0.14, 0.24)
        : (isWitch ? vec3(0.56, 0.14, 0.88) : vec3(0.18, 0.62, 0.94));
    vec3 shellBase = isKishin ? vec3(0.24, 0.02, 0.05)
        : (isWitch ? vec3(0.14, 0.05, 0.22) : vec3(0.06, 0.12, 0.20));
    vec3 shellDark = isKishin ? vec3(0.07, 0.005, 0.015)
        : (isWitch ? vec3(0.05, 0.02, 0.10) : vec3(0.02, 0.05, 0.10));

    float R = 0.102;
    float r2d = length(p);

    // 1. Sharp, sleek anime S-curved flame wisp on top (tapered razor point matching anime Kishin Egg)
    float wSway = 0.004 * sin(tNow * 2.1);
    vec2 w0 = vec2(-0.012, -R + 0.008);
    vec2 w1 = vec2(0.042 + wSway, -R - 0.024);
    vec2 w2 = vec2(-0.028 - wSway * 0.7, -R - 0.062);
    vec2 w3 = vec2(0.028 + wSway * 1.2, -R - 0.102);

    float tA = closestQuadBezierT(p, w0, vec2(0.054 + wSway, -R - 0.008), w1);
    vec2 posA = quadBezier(w0, vec2(0.054 + wSway, -R - 0.008), w1, tA);
    float dA = length(p - posA) - mix(0.026, 0.015, tA);

    float tB = closestQuadBezierT(p, w1, vec2(0.014 + wSway, -R - 0.044), w2);
    vec2 posB = quadBezier(w1, vec2(0.014 + wSway, -R - 0.044), w2, tB);
    float dB = length(p - posB) - mix(0.016, 0.012, tB);

    float tC = closestQuadBezierT(p, w2, vec2(-0.012, -R - 0.092), w3);
    vec2 posC = quadBezier(w2, vec2(-0.012, -R - 0.092), w3, tC);
    float dC = length(p - posC) - mix(0.012, 0.0012, pow(tC, 0.85));

    float dCollar = length((p - vec2(-0.006, -R + 0.005)) * vec2(0.50, 1.55)) - 0.024;
    float dWisp = smin(dCollar, dA, 0.012);
    dWisp = smin(dWisp, dB, 0.009);
    dWisp = smin(dWisp, dC, 0.007);

    // Contained crimson multi-layer bloom + licking flame aura + curling energy threads
    float dSphere2d = r2d - R;
    float dWhole = min(dSphere2d, dWisp);
    float innerBloom = exp(-max(dWhole, 0.0) * 44.0) * (0.72 + 0.32 * bassVal) * effIntensity;
    float midBloom = exp(-max(dWhole, 0.0) * 19.0) * (0.58 + 0.30 * bassVal) * effIntensity;
    float wideBloom = exp(-max(dWhole, 0.0) * 11.5) * (0.26 + 0.16 * bassVal) * effIntensity;

    float fAng = atan(p.y, p.x);
    float flameEnv = smoothstep(R * 0.90, R * 1.04, r2d) * smoothstep(R * 1.46, R * 1.04, r2d);
    vec2 flameUv = vec2(p.x * 22.0 + sin(p.y * 28.0 + tNow * 3.2) * 0.55, p.y * 18.0 + tNow * 2.4);
    float flameN = fbm2(flameUv);
    float flameAura = pow(smoothstep(0.32, 0.86, flameN), 1.8) * flameEnv * (0.74 + 0.45 * bassVal) * effIntensity;

    float threads = 0.0;
    for (int th = 0; th < 3; th++) {
        float ft = float(th);
        float swirlAng = fAng + r2d * (14.0 + 4.0 * ft) - tNow * (1.2 + 0.35 * ft) + ft * 2.094;
        float targetR = R * (1.10 + 0.08 * ft + 0.065 * sin(swirlAng * (2.0 + ft) + tNow * 1.6));
        float thDist = abs(r2d - targetR);
        float thArc = smoothstep(0.10, 0.78, sin(fAng * (1.5 + 0.5 * ft) - tNow * (0.9 + 0.25 * ft) + ft * 2.4));
        float thFade = smoothstep(R * 1.44, R * 1.06, r2d);
        threads += exp(-thDist * 260.0) * thArc * thFade;
    }
    threads *= (0.75 + 0.45 * bassVal) * effIntensity;

    float wispEmbers = 0.0;
    for (int e = 0; e < 6; e++) {
        float fe = float(e);
        float ePhase = fract(tNow * (0.38 + 0.09 * fe) + fe * 0.19);
        vec2 ePos = w3 + vec2(0.018 * sin(fe * 3.7 + ePhase * 5.0), -0.075 * ePhase);
        float eD = length(p - ePos);
        float eEnv = smoothstep(0.0, 0.12, ePhase) * smoothstep(1.0, 0.25, ePhase);
        wispEmbers += exp(-eD * 220.0) * eEnv;
    }

    col += glowRim * (midBloom * 0.68 + wideBloom * 0.52 + flameAura * 0.88 + threads * 0.68)
        + glowCore * (innerBloom * 0.72 + flameAura * 0.42 + threads * 0.72 + wispEmbers * 0.90)
        + vec3(1.0, 0.72, 0.78) * (threads * 0.30 + wispEmbers * 0.55);

    // Draw the sharp S-curved anime flame wisp
    if (dWisp < 0.004) {
        float wMask = smoothstep(0.0022, -0.0018, dWisp);
        float foldShade = smoothstep(-0.022, 0.022, (p.x - 0.004) * 0.7 + (p.y + R + 0.05) * 0.7);
        vec3 wCol = mix(wispShade, glowCore, 0.35 + 0.65 * foldShade);
        float edgeGlow = smoothstep(-0.014, 0.0, dWisp);
        wCol = mix(wCol, glowRim * 1.15, edgeGlow * 0.35);
        col = mix(col, wCol, wMask * 0.98);
    }

    // 2. 3D Anime Kishin Egg Sphere: Blood-Maroon Center + Glowing Crimson Hex Ring + Dark Cracked Side Shell
    float shellR = R * 1.024;
    if (r2d < shellR + 0.003) {
        float zShell = sqrt(max(0.0, shellR * shellR - r2d * r2d));
        vec3 n = normalize(vec3(p.x, p.y, zShell));

        vec3 rotN = n;
        rotN.xz = rot2(tNow * 0.28) * rotN.xz;
        rotN.yz = rot2(0.12 * sin(tNow * 0.22)) * rotN.yz;

        vec2 sphUv = vec2(atan(rotN.x, rotN.z), asin(clamp(rotN.y, -0.999, 0.999))) * 1.75;
        vec4 hg = hexGrid2(sphUv);
        vec2 hexLoc = hg.xy;
        vec2 hexId = hg.zw;
        float hd = hexDist2(hexLoc);

        vec2 cellAngles = hexId / 1.75;
        vec3 cellDir = vec3(
            sin(cellAngles.x) * cos(cellAngles.y),
            sin(cellAngles.y),
            cos(cellAngles.x) * cos(cellAngles.y)
        );
        float clusterN = noise2(cellDir.xy * 2.2 + vec2(cellDir.z * 1.9, 2.3));
        float clusterN2 = noise2(cellDir.zx * 2.8 - vec2(1.4, cellDir.y * 2.0));
        // Side-hugging cracked dark shell leaving a vertical/ringed glowing crimson rift in front
        float sideWrap = smoothstep(0.24, 0.74, abs(cellDir.x)) * 0.64 + smoothstep(0.35, 0.85, cellDir.y) * 0.16;
        float topClear = smoothstep(-0.68, -0.22, cellDir.y);
        float plateScore = (clusterN * 0.38 + clusterN2 * 0.26 + sideWrap) * topClear;

        // Only Kishin Eggs have the dark cracked shell; human & witch souls are pure glowing souls
        bool hasPlate = isKishin && (plateScore > 0.60);

        float sphereMask = smoothstep(R + 0.0020, R - 0.0018, r2d);
        float fresnel = pow(1.0 - max(n.z, 0.0), 2.4);

        // Anime Kishin Egg interior: darker blood-maroon inner core ringed by glowing fiery crimson
        float innerCoreMask = smoothstep(R * 0.56, R * 0.24, r2d) * (0.82 + 0.18 * noise2(p * 34.0 + tNow * 0.8));
        vec3 coreFinal = mix(glowCore * (1.02 + 0.16 * bassVal), innerBlood, isKishin ? innerCoreMask * 0.82 : innerCoreMask * 0.25);
        // Soft bright edge bloom where the glowing crimson rift meets the dark shell
        coreFinal += glowRim * (fresnel * 0.45);

        if (hasPlate) {
            float shellMask = smoothstep(shellR + 0.0020, shellR - 0.0018, r2d);
            float seam = smoothstep(0.468, 0.498, hd);
            float edgeGlow = smoothstep(0.36, 0.48, hd);

            // Deep near-black blood-maroon curved shell with vivid crimson Fresnel rim (exact anime look)
            vec3 lightDir = normalize(vec3(-0.30, -0.50, 0.80));
            float diff = clamp(dot(n, lightDir), 0.0, 1.0);
            vec3 plateCol = mix(shellDark, shellBase, 0.30 + 0.55 * diff);
            // Dark hairline cracks between hex plates
            plateCol = mix(plateCol, vec3(0.015, 0.0, 0.005), seam * 0.92);
            // Fiery red subsurface edge glow & vivid crimson outer Fresnel rim around the sphere
            plateCol += glowRim * (fresnel * 0.92 + edgeGlow * 0.10);

            col = mix(col, coreFinal, sphereMask * 0.98);
            col = mix(col, plateCol, shellMask);
        } else if (sphereMask > 0.001) {
            col = mix(col, coreFinal, sphereMask * 0.98);
        }
    }
}

// Switchable anime drifting particles: mini-souls (1), ofuda paper talismans (2), sakura petals (3)
void drawDriftingParticle(inout vec3 col, vec2 uv, vec2 aspect, float idx, float t, float boost, float mode, float sky) {
    vec3 h1 = hash33(vec3(idx, 3.7, 9.1));
    vec3 h2 = hash33(vec3(idx, 11.3, 5.4));

    bool isGhostSoul = mode < 1.5;
    bool isOfuda = mode >= 1.5 && mode < 2.5;
    bool isSlowDrift = isGhostSoul || isOfuda;
    float speed = isGhostSoul ? (0.015 + h1.x * 0.013)
        : (isOfuda ? (0.022 + h1.x * 0.014) : (0.072 + h1.x * 0.045));
    float phase = t * speed + h1.y;
    float cycle = floor(phase);
    float life = fract(phase);
    vec3 seed = vec3(idx, cycle, 17.3);
    vec3 hc = hash33(seed + vec3(4.1, 2.7, 8.3));

    float gustFreq = isOfuda ? 4.4 : (isGhostSoul ? 3.4 : 6.2);
    float waveFreq = isOfuda ? 4.8 : (isGhostSoul ? 3.2 : 5.2);
    float gustPhase = life * gustFreq + h1.y * 6.2831853;
    float wavePhase = life * waveFreq + h1.z * 6.2831853;
    float subPhase = wavePhase * 1.6 + h2.x * 6.2831853;
    float gustAmp = isOfuda ? 0.038 : (isGhostSoul ? 0.026 : 0.032);
    float waveAmp = isOfuda ? 0.058 : (isGhostSoul ? 0.048 : 0.062);
    float subAmp = isOfuda ? 0.020 : (isGhostSoul ? 0.018 : 0.022);
    float x = 1.08 - life * 1.18 - gustAmp * sin(gustPhase);
    float baseY = isOfuda ? (0.12 + hc.x * 0.40) : (0.16 + hc.x * 0.62);
    float slope = (isGhostSoul ? -0.08 : (isOfuda ? 0.06 : 0.14)) + (hc.y - 0.5) * 0.14;
    float y = baseY + (life - 0.5) * slope + waveAmp * sin(wavePhase) + subAmp * cos(subPhase);
    vec2 center = vec2(x, y);

    float scale = isOfuda
        ? (0.30 + 0.16 * hc.z) * (0.90 + 0.16 * sin(life * 3.14159265))
        : (0.72 + 0.42 * hc.z) * (0.88 + 0.22 * sin(life * 3.14159265));
    vec2 d = (uv - center) * aspect;
    if (length(d) > 0.11 * scale + 0.04) {
        return;
    }

    float edgeFade = smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.92, life);
    float effBoost = boost * edgeFade;

    if (mode < 1.5) {
        // 1. Drifting Mini-Souls (Soul Eater style: tiny glowing orb + wavering upward flame tail)
        vec2 p = d / max(scale, 0.001);
        float R = 0.0165;
        float tailH = 0.044;
        float h = clamp(-p.y / tailH, 0.0, 1.0);
        float tailX = sin(h * 5.2 - t * 2.1 + idx * 2.1) * (0.0070 * h * h) + 0.003 * sin(t * 1.1 + idx);
        float tailW = R * pow(max(0.0, 1.0 - h), 1.45);
        float dOrb = length(p) - R;
        float dTail = max(abs(p.x - tailX) - tailW, max(p.y - 0.002, -p.y - tailH));
        float sd = smin(dOrb, dTail, 0.009);

        // Mostly classic Soul Eater pale-blue human souls, with occasional crimson Kishin & violet witch wisps
        float kind = fract(hc.x * 3.7 + idx * 0.31);
        vec3 soulCore = kind < 0.62 ? vec3(0.42, 0.90, 1.0) : (kind < 0.85 ? vec3(1.0, 0.24, 0.34) : vec3(0.78, 0.36, 1.0));
        vec3 soulAura = kind < 0.62 ? vec3(0.14, 0.62, 1.0) : (kind < 0.85 ? vec3(0.96, 0.10, 0.22) : vec3(0.58, 0.14, 1.0));

        float outerHalo = exp(-max(sd, 0.0) * 58.0) * 0.65;
        float tightGlow = exp(-max(sd, 0.0) * 180.0) * 0.88;
        float inside = smoothstep(0.0014, -0.0014, sd);
        float hotCore = exp(-length(p) * 95.0) * 0.85;

        vec3 fillCol = mix(soulCore, vec3(1.0), clamp(hotCore * 0.72 + h * 0.25, 0.0, 0.92));
        col = mix(col, fillCol, inside * 0.88 * edgeFade);
        col += (soulAura * outerHalo * 0.72 + soulCore * tightGlow * 0.78 + vec3(1.0) * hotCore * 0.35) * effBoost;
    } else if (mode < 2.5) {
        // 2. Kishin Asura Bandage Ofuda carried by the wind (gliding, leaning into gusts, 3D flipping, occluded behind foreground)
        if (sky < 0.01) {
            return;
        }
        // Lean naturally into the right-to-left wind-glide velocity
        float velX = (1.18 + gustAmp * gustFreq * cos(gustPhase)) * aspect.x;
        float velY = (slope + waveAmp * waveFreq * cos(wavePhase) - subAmp * waveFreq * 1.6 * sin(subPhase)) * aspect.y;
        float windTilt = atan(velY, velX) * 0.65;
        float spin = windTilt + 0.30 * sin(t * (0.65 + h2.y * 0.28) + h2.z * 6.2831853) + (hc.y - 0.5) * 0.55;
        vec2 local = rot2(spin) * d / max(scale, 0.001);

        // Realistic wind-blown 3D paper flip/tumble (turns edge-on then flips smoothly)
        float flipCos = cos(t * (0.85 + h2.x * 0.35) + h1.y * 6.2831853 + sin(wavePhase) * 0.6);
        float bank = max(0.14, abs(flipCos));
        float pitch = mix(0.76, 1.0, abs(cos(t * (0.52 + h2.y * 0.22) + h2.z * 4.1)));
        local.x /= bank;
        local.y /= pitch;

        // Single gentle C-curve paper arch (stiff sheet catching a breeze, no wavy noodle wobble)
        float xRatio = clamp(local.x / 0.022, -1.2, 1.2);
        float archSign = (flipCos >= 0.0) ? 1.0 : -1.0;
        local.y += 0.0036 * (xRatio * xRatio) * archSign;

        vec2 halfSz = vec2(0.022, 0.032);
        vec2 q = abs(local) - halfSz;
        float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float inside = smoothstep(0.0012, -0.0012, sd);
        float glow = exp(-max(sd, 0.0) * 88.0) * 0.58;

        // Subtle sky-light shading as the paper face tilts & flips in the wind
        float faceLight = 0.11 * (bank - 0.58) + 0.045 * xRatio * flipCos;
        float wrapLine = smoothstep(0.0014, 0.0004, abs(fract((local.y + 0.04) * 38.0) - 0.5) / 38.0) * 0.14;
        float clothGrain = (noise2(local * 140.0 + idx * 5.0) - 0.5) * 0.07;
        vec3 clothCol = clamp(vec3(0.91, 0.87, 0.79) + vec3(faceLight) - vec3(wrapLine + clothGrain), 0.0, 1.0);
        float outerInk = smoothstep(0.0022, 0.0006, abs(sd)) * inside;

        // Kishin Asura's iconic 3 vertical pointed almond eyes (center taller, flanking left & right)
        float eyeInk = 0.0;
        float eyeWhite = 0.0;
        for (int e = -1; e <= 1; e++) {
            float fe = float(e);
            float ex = fe * 0.0115;
            float ey = (e == 0) ? 0.001 : -0.0025;
            float eH = (e == 0) ? 0.0185 : 0.0145;
            float eW = (e == 0) ? 0.0048 : 0.0038;
            vec2 ep = local - vec2(ex, ey);
            float yNorm = clamp(abs(ep.y) / eH, 0.0, 1.0);
            float halfWidth = eW * (1.0 - yNorm * yNorm);
            float eyeD = max(abs(ep.x) - halfWidth, abs(ep.y) - eH);
            float eIn = smoothstep(0.0009, -0.0009, eyeD);
            float eRim = smoothstep(0.0018, 0.0005, abs(eyeD));
            float pupilD = length(vec2(ep.x * 1.15, ep.y * 0.85)) - (e == 0 ? 0.0032 : 0.0025);
            float pupil = smoothstep(0.0009, -0.0009, pupilD) * eIn;
            eyeWhite = max(eyeWhite, eIn);
            eyeInk = max(eyeInk, max(eRim, pupil));
        }

        vec3 inkBlack = vec3(0.05, 0.04, 0.06);
        vec3 paperCol = mix(clothCol, vec3(0.97, 0.96, 0.93), eyeWhite * 0.85);
        paperCol = mix(paperCol, inkBlack, max(outerInk * 0.85, eyeInk) * inside);
        // Occlude strictly behind Maka, buildings, and giant red hands with subtle distant sky softness
        col = mix(col, paperCol, inside * 0.84 * edgeFade * sky);
        col += vec3(0.88, 0.10, 0.18) * glow * 0.36 * effBoost * sky;
    } else {
        // 3. Senbonzakura / Sakura Petals (notched pink-white petal with subtle metallic glint)
        float spin = t * (0.9 + h2.y * 0.7) + h2.z * 6.2831853;
        vec2 local = rot2(spin) * d / max(scale, 0.001);
        float bank = mix(0.38, 1.0, abs(cos(t * (1.8 + h2.x * 0.9) + h1.y * 6.2831853)));
        local.y /= bank;
        // Teardrop petal with classic cherry-blossom tip notch
        vec2 pp = local;
        pp.y += 0.004 * abs(pp.x) * 30.0;
        float petalD = length(vec2(pp.x * 1.45, pp.y * 0.88)) - 0.019;
        float notchD = length(local - vec2(0.0, -0.022)) - 0.0075;
        float sd = max(petalD, -notchD);
        float inside = smoothstep(0.0012, -0.0012, sd);
        float glow = exp(-max(sd, 0.0) * 110.0) * 0.55;
        float glint = smoothstep(0.75, 0.98, abs(cos(t * 3.5 + idx * 2.3))) * 0.45;
        vec3 petalCol = mix(vec3(1.0, 0.62, 0.80), vec3(1.0, 0.94, 0.97), smoothstep(0.018, -0.012, local.y) + glint);
        col = mix(col, petalCol, inside * 0.88 * edgeFade);
        col += vec3(1.0, 0.45, 0.78) * glow * 0.65 * effBoost;
    }
}

void main() {
    vec2 uv = qt_TexCoord0;
    float zoom = 1.0 + 0.02 * bass * intensity;
    vec2 zoomedUv = (uv - 0.5) / zoom + 0.5;
    vec3 img = texture(source, clamp(zoomedUv, 0.0, 1.0)).rgb;

    float p = clamp(floor(uv.x * panels), 0.0, panels - 1.0);
    vec3 tint = sampleTint(p);
    vec3 nextTint = sampleTint(mod(p + 1.0, panels));
    float luma = dot(img, vec3(0.299, 0.587, 0.114));
    vec3 graded = img * mix(vec3(0.62), tint * 1.08 + vec3(0.22), 0.72)
        + tint * (0.04 + 0.09 * (1.0 - luma));
    vec3 col = mix(img, graded, 0.50);
    col *= 1.0 + 0.14 * bass * intensity;

    vec2 aspect = vec2(resolution.x / max(resolution.y, 1.0), 1.0);
    float midEnergy = (sampleSmooth(0.28, 0.0) + sampleSmooth(0.45, 0.0) + sampleSmooth(0.62, 0.0)) / 3.0;
    float sunEnergy = clamp(bass * 0.72 + midEnergy * 0.45, 0.0, 1.35);
    vec2 flareDrift = vec2(
        0.15 * sin(time * 0.21) + 0.05 * cos(time * 0.37 + 1.1),
        -0.06 + 0.085 * sin(time * 0.29 + 0.7) + 0.03 * cos(time * 0.17)
    );
    vec2 dynFlarePos = clamp(flarePos + flareDrift, vec2(0.24, 0.15), vec2(0.68, 0.50));
    vec2 delta = (uv - dynFlarePos) * aspect;
    float d = length(delta);
    float angle = atan(delta.y, delta.x);

    if (flareMode >= 0.0 && flareMode < 0.5) {
        vec3 sunCoreCol = vec3(1.0);
        vec3 sunMid = flareColor.rgb;
        vec3 sunInner = mix(sunMid, vec3(1.0), 0.36);
        vec3 sunOuter = clamp(sunMid * sunMid * 0.85 + sunMid * 0.25, 0.0, 1.0);

        vec2 radialDir = delta / max(d, 0.0001);
        float coreTurb = fbm2(delta * 15.0 - radialDir * time * 0.35);
        float cloudTurb = fbm2(delta * 10.5 - radialDir * time * 0.45 + vec2(3.4, 7.1));
        float coreScale = 0.84 + 0.66 * sunEnergy;
        float glowScale = 0.80 + 0.62 * sunEnergy;
        float dWarped = max(0.0, d - (coreTurb - 0.45) * (0.030 + 0.022 * sunEnergy));
        float dCore = dWarped / coreScale;
        float dGlow = d / glowScale;

        float sphereMask = smoothstep(0.145, 0.018, dCore);
        float hotCore = (sphereMask * 0.95 + exp(-dCore * 10.0)) * (0.68 + 0.62 * sunEnergy);
        vec3 sphereCol = mix(sunInner, sunCoreCol, smoothstep(0.13, 0.035, dCore));
        float plasmaCollar = exp(-max(0.0, dGlow - 0.06) * 6.5) * (0.58 + 0.72 * smoothstep(0.24, 0.76, cloudTurb)) * (0.52 + 0.68 * sunEnergy);
        float outerGlow = exp(-max(0.0, dGlow - 0.05) * 4.8) * (0.42 + 0.56 * sunEnergy) * smoothstep(0.36 * glowScale, 0.07, d);

        vec2 shaftA = largeLightShafts(angle, d, 4.0, 2.3, time, sunEnergy);
        vec2 shaftB = largeLightShafts(angle + 0.37, d, 7.0, 8.1, time * 0.85, sunEnergy);
        vec2 shaftC = largeLightShafts(angle - 0.19, d, 11.0, 14.7, time * 1.05, sunEnergy);
        float shaftGlow = (shaftA.x * 0.62 + shaftB.x * 0.48 + shaftC.x * 0.32) * (0.38 + 0.72 * sunEnergy);
        float shaftHot = (shaftA.y * 1.32 + shaftB.y * 1.00 + shaftC.y * 0.65) * (0.68 + 1.18 * sunEnergy);

        float emb1 = radialEmbers(angle, d, 52.0, 16.0, 3.1, time);
        float emb2 = radialEmbers(angle + 0.04, d, 92.0, 26.0, 9.7, time * 1.2);
        float embBoost = 0.42 + 0.95 * sunEnergy;

        float haloMask = clamp((plasmaCollar * 0.78 + outerGlow * 0.68) * intensity, 0.0, 0.92);
        vec3 glowTint = mix(sunOuter, sunMid, clamp(exp(-max(0.0, dGlow - 0.04) * 6.0) + plasmaCollar * 0.25, 0.0, 1.0));
        vec3 dynTinted = mix(col * glowTint * 0.96, glowTint, 0.76);
        col = mix(col, dynTinted, haloMask * 0.88);
        col += (sunMid * (plasmaCollar * 0.26) + sunOuter * (outerGlow * 0.36)) * intensity;
        float rayWhite = clamp((shaftHot * 0.95 + shaftGlow * 0.42) * exp(-d * 0.42) * intensity, 0.0, 0.99);
        col = mix(col, vec3(1.0), rayWhite);
        col += vec3(1.0) * shaftGlow * 0.38 * exp(-d * 0.35) * intensity;
        col = mix(col, sphereCol, clamp(hotCore * 0.96 * intensity, 0.0, 0.99));
        col += (vec3(1.0) * emb1 * 1.05 + mix(sunOuter, sunMid, 0.45) * emb2 * 0.85) * embBoost * intensity;
    } else if (flareMode >= 0.5 && flareMode < 3.5) {
        // Your Name (Kimi no Na wa) - Comet Tiamat twin splitting tails
        if (flareMode > 1.5) {
            float cometWeight = (flareMode > 2.5) ? 0.78 : 1.0;
            vec2 cDir = rot2(0.09 * sin(time * 0.19)) * normalize(vec2(-0.84, 0.54));
            vec2 cPerp = vec2(-cDir.y, cDir.x);
            float along = dot(delta, cDir);
            float perp = dot(delta, cPerp);
            float tailDist = max(0.0, -along);
            float tailLen = 0.78 + 0.18 * sunEnergy;
            float tailEnv = smoothstep(tailLen, 0.0, tailDist) * smoothstep(-0.03, 0.03, tailDist);
            float flow = noise2(vec2(tailDist * 14.0 - time * 1.65, perp * 26.0 + 3.1));
            float flow2 = noise2(vec2(tailDist * 24.0 - time * 2.35, perp * 38.0 - 5.4));

            // Upper ion tail (electric cyan-blue) gently arching upward
            float curveA = -0.055 * pow(tailDist, 1.35) + 0.008 * sin(tailDist * 12.0 - time * 1.8);
            float wA = 0.009 + tailDist * 0.062;
            float distA = abs(perp - curveA);
            float coreA = exp(-pow(distA / max(wA * 0.30, 0.0025), 1.6)) * tailEnv;
            float glowA = exp(-distA / max(wA * 1.15, 0.007)) * tailEnv * (0.65 + 0.45 * flow);

            // Lower split fragment tail (rose-magenta / violet) diverging cleanly
            float splitStart = smoothstep(0.05, 0.22, tailDist);
            float curveB = 0.145 * pow(max(0.0, tailDist - 0.04), 1.22) + 0.006 * cos(tailDist * 15.0 - time * 2.1);
            float wB = 0.008 + tailDist * 0.056;
            float distB = abs(perp - curveB);
            float coreB = exp(-pow(distB / max(wB * 0.32, 0.0025), 1.6)) * tailEnv * splitStart;
            float glowB = exp(-distB / max(wB * 1.20, 0.007)) * tailEnv * splitStart * (0.60 + 0.48 * flow2);

            // Atmospheric violet-blue twilight veil spanning between the twin tails
            float midCurve = 0.5 * (curveA + curveB);
            float spanW = max(0.026, abs(curveB - curveA) * 0.65 + 0.022);
            float veil = exp(-pow((perp - midCurve) / spanW, 2.0)) * tailEnv * (0.24 + 0.24 * flow);

            // Secondary fragment nucleus glowing along the lower split
            vec2 fragPos = -cDir * (0.22 + 0.015 * sin(time * 1.3)) + cPerp * (0.145 * pow(0.18, 1.22));
            float fragD = length(delta - fragPos);
            float fragGlow = exp(-fragD * 52.0) * (0.72 + 0.48 * sunEnergy);
            float fragHalo = exp(-fragD * 18.0) * (0.30 + 0.24 * sunEnergy);

            // Main comet coma & short anamorphic streak at flarePos
            float headScale = 0.82 + 0.28 * sunEnergy;
            float headCore = exp(-d * 48.0 / headScale) * (0.75 + 0.35 * sunEnergy);
            float headHalo = exp(-d * 13.0 / headScale) * (0.30 + 0.24 * sunEnergy);
            float streak = exp(-abs(perp) * 115.0) * exp(-abs(along) * 14.0 / headScale) * (0.45 + 0.40 * sunEnergy);

            // Sparkling stardust along the tails
            vec2 dustUv = vec2(tailDist * 42.0 - time * 1.1, perp * 42.0);
            vec2 dustCell = floor(dustUv);
            vec2 dustLoc = fract(dustUv) - 0.5;
            vec3 dh = hash33(vec3(dustCell, 19.3));
            float dustTwinkle = 0.5 + 0.5 * sin(time * (3.5 + dh.y * 4.5) + dh.x * 40.0);
            float dustDot = step(0.84, dh.x) * smoothstep(0.24, 0.03, length(dustLoc - (dh.yz - 0.5) * 0.55));
            float dustMask = clamp(glowA + glowB + veil * 0.8, 0.0, 1.0);
            float stardust = dustDot * dustTwinkle * dustMask * (0.65 + 0.65 * sunEnergy);

            vec3 ionCyan = vec3(0.26, 0.82, 1.0);
            vec3 splitPink = vec3(0.98, 0.36, 0.86);
            vec3 twilightViolet = mix(vec3(0.38, 0.26, 0.92), flareColor.rgb, 0.28);

            vec3 cometCol = twilightViolet * (veil * 0.52 + headHalo * 0.45)
                + ionCyan * (glowA * 0.58 + coreA * 0.52 + headHalo * 0.36 + streak * 0.45)
                + splitPink * (glowB * 0.58 + coreB * 0.50 + fragHalo * 0.68)
                + vec3(1.0) * (coreA * 0.56 + coreB * 0.46 + headCore * 0.68 + fragGlow * 0.80 + streak * 0.35 + stardust * 0.95);

            col += cometCol * cometWeight * intensity;
        }

        // Oshi no Ko - Iconic razor-sharp 4-point + 8-ray idol eye star with prism chromatic aberration
        if (flareMode < 1.5 || flareMode > 2.5) {
            float starWeight = (flareMode > 2.5) ? 0.92 : 1.0;
            float starScale = 0.72 + 0.26 * sunEnergy;
            mat2 tilt = rot2(0.06 * sin(time * 0.85));
            vec2 sp = (tilt * delta) / starScale;

            // Chromatic aberration offsets (idol magenta + electric cyan)
            vec2 caOff = vec2(0.0055, -0.0028) * (0.85 + 0.35 * sunEnergy);
            vec2 spR = sp - caOff;
            vec2 spB = sp + caOff;

            // Razor-sharp concave 4-point anime eye star (astroid superellipse)
            float astC = pow(abs(sp.x), 0.46) + pow(abs(sp.y), 0.46);
            float astR = pow(abs(spR.x), 0.46) + pow(abs(spR.y), 0.46);
            float astB = pow(abs(spB.x), 0.46) + pow(abs(spB.y), 0.46);
            float starInnerW = smoothstep(0.20, 0.11, astC);
            float starOuterMask = smoothstep(0.29, 0.17, astC);
            float starRimR = smoothstep(0.31, 0.19, astR);
            float starRimB = smoothstep(0.31, 0.19, astB);

            // Crisp long axial needle rays (vertical slightly taller like anime eye glint)
            float rayH = exp(-abs(sp.y) * 88.0) * exp(-abs(sp.x) * 5.2);
            float rayV = exp(-abs(sp.x) * 88.0) * exp(-abs(sp.y) * 4.0);
            float rayHR = exp(-abs(spR.y) * 62.0) * exp(-abs(spR.x) * 4.5);
            float rayHB = exp(-abs(spB.y) * 62.0) * exp(-abs(spB.x) * 4.5);
            float rayVR = exp(-abs(spR.x) * 62.0) * exp(-abs(spR.y) * 3.6);
            float rayVB = exp(-abs(spB.x) * 62.0) * exp(-abs(spB.y) * 3.6);

            // Secondary 45-degree 4-point star for layered sparkle depth
            vec2 sp45 = rot2(0.78539816) * sp;
            float ast45 = pow(abs(sp45.x), 0.50) + pow(abs(sp45.y), 0.50);
            float subStar = smoothstep(0.16, 0.08, ast45) * 0.65;
            float diagRays = (exp(-abs(sp45.y) * 95.0) * exp(-abs(sp45.x) * 10.5)
                            + exp(-abs(sp45.x) * 95.0) * exp(-abs(sp45.y) * 10.5)) * 0.55;

            // Delicate concentric iris jewel ring & controlled pastel halo
            float sd = length(sp);
            float jewelRing = exp(-abs(sd - 0.068) * 135.0) * (0.48 + 0.36 * sunEnergy);
            float softBloom = exp(-sd * 15.0) * (0.28 + 0.22 * sunEnergy);
            float hotCenter = exp(-sd * 56.0) * (0.78 + 0.30 * sunEnergy);

            // Orbiting mini 4-point idol sparkles
            float miniStars = 0.0;
            for (int m = 0; m < 5; m++) {
                float fm = float(m);
                float mAng = fm * 1.256637 + time * (0.24 + 0.05 * fm) + 0.4;
                float mRad = (0.115 + 0.045 * sin(fm * 2.7 + time * 0.7)) * (0.92 + 0.22 * sunEnergy);
                vec2 mp = sp - vec2(cos(mAng), sin(mAng)) * mRad;
                float mAst = pow(abs(mp.x), 0.50) + pow(abs(mp.y), 0.50);
                float mTwink = 0.45 + 0.55 * sin(time * (3.2 + fm * 0.9) + fm * 4.1);
                miniStars += smoothstep(0.082, 0.028, mAst) * mTwink;
            }

            vec3 idolPink = mix(vec3(1.0, 0.18, 0.68), flareColor.rgb, 0.18);
            vec3 idolCyan = vec3(0.15, 0.88, 1.0);
            vec3 idolViolet = vec3(0.68, 0.32, 1.0);
            vec3 idolGold = vec3(1.0, 0.86, 0.48);

            // Colored jewel star outline + prism split, keeping center crisp white without giant blowout
            vec3 starPrism = idolPink * (starRimR * 0.78 + (rayHR + rayVR) * 0.48 + jewelRing * 0.55)
                + idolCyan * (starRimB * 0.78 + (rayHB + rayVB) * 0.48 + jewelRing * 0.55)
                + idolViolet * (starOuterMask * 0.45 + softBloom * 0.55 + diagRays * 0.55)
                + idolGold * (miniStars * 0.45);

            float whiteMask = clamp((starInnerW * 0.96 + (rayH + rayV) * 0.76 + subStar * 0.45 + hotCenter * 0.75) * starWeight * intensity, 0.0, 0.98);
            col += starPrism * starWeight * intensity;
            col = mix(col, vec3(1.0), whiteMask * 0.92);
            col += vec3(1.0) * (miniStars * 0.78 + diagRays * 0.30) * starWeight * intensity;
        }
    }
    float sky = texture(skyMask, clamp(zoomedUv, 0.0, 1.0)).r;
    if (flareMode > 3.5) {
        drawTiamatComet(col, uv, aspect, time, sunEnergy, intensity, sky);
    }

    float shardPulse = (0.85 + 0.30 * bass) * intensity;
    if (particleMode >= 0.0 && particleMode < 0.5) {
        for (int i = 0; i < 4; i++) {
            drawFlyingShard(col, uv, aspect, float(i), time, shardPulse);
        }
    } else if (particleMode >= 0.5) {
        int pCount = (particleMode < 2.5) ? 3 : 5;
        for (int i = 0; i < 5; i++) {
            if (i < pCount) {
                drawDriftingParticle(col, uv, aspect, float(i), time, shardPulse, particleMode, sky);
            }
        }
    }

    vec3 orbWireCol = mix(edgeColor.rgb, vec3(1.0, 0.04, 0.90), 0.78);
    vec3 orbHotCol = vec3(1.0, 0.56, 0.98);
    vec2 orbCenter = orbPos + vec2(0.004 * sin(time * 0.9), 0.012 * sin(time * 1.3));
    vec2 od = (uv - orbCenter) * aspect;
    float r = length(od);
    float coreR = 0.066 * (1.0 + 0.10 * bass * intensity);
    float boundR = 0.28;

    if (orbMode >= 0.5) {
        drawSoulEaterSoul(col, od, orbMode, time, bass, intensity);
    } else if (orbMode >= 0.0 && r < boundR) {
        float zMax = sqrt(max(0.0, boundR * boundR - r * r));
        bool hitCore = r < coreR;
        float zCore = hitCore ? sqrt(max(0.0, coreR * coreR - r * r)) : -1.0;
        mat2 ry = rot2(time * 0.35);
        mat2 rx = rot2(time * 0.22);

        vec3 backEmit = vec3(0.0);
        float backAlpha = 0.0;
        vec3 frontEmit = vec3(0.0);
        float frontAlpha = 0.0;

        float dt = (2.0 * zMax) / 72.0;
        vec3 prevQ = vec3(0.0);
        float prevF = 1.0;
        bool hasPrev = false;

        for (int s = 0; s <= 72; s++) {
            float z = zMax - float(s) * dt;
            vec3 q = vec3(od.x, od.y, z);
            q.xz = ry * q.xz;
            q.yz = rx * q.yz;

            float rad = length(q);
            vec3 dir = q / max(rad, 0.0001);
            vec2 surf = orbSurface(dir, coreR);
            float currF = rad - surf.x;

            if (hasPrev && prevF * currF <= 0.0) {
                float t = abs(prevF) / max(abs(prevF) + abs(currF), 0.00001);
                vec3 hitQ = mix(prevQ, q, t);
                float hitZ = z + dt * (1.0 - t);
                float hitRad = length(hitQ);
                vec3 hitDir = hitQ / max(hitRad, 0.0001);

                float edgeD = geodesicWire(hitDir);
                float ridgeD = surf.y;
                float wireCore = max(smoothstep(0.115, 0.030, edgeD), smoothstep(0.070, 0.020, ridgeD) * 0.78);
                float wireGlow = max(smoothstep(0.24, 0.030, edgeD) * 0.62, smoothstep(0.15, 0.020, ridgeD) * 0.42);
                float spikeTip = smoothstep(coreR * 1.45, coreR * 2.55, hitRad);

                if (wireGlow > 0.01) {
                    float depthFade = (hitCore && hitZ < zCore) ? 0.58 : 1.0;
                    vec3 emit = (orbWireCol * (wireGlow * 0.85 + wireCore * 1.10)
                        + orbHotCol * (wireCore * 0.14 + wireCore * spikeTip * 0.16)) * depthFade;
                    float alpha = clamp(wireCore * 0.84 + wireGlow * 0.34, 0.0, 0.95) * depthFade;

                    if (hitCore && hitZ < zCore) {
                        backEmit += emit * (1.0 - backAlpha * 0.60);
                        backAlpha = clamp(backAlpha + alpha * (1.0 - backAlpha), 0.0, 0.94);
                    } else {
                        frontEmit += emit * (1.0 - frontAlpha * 0.60);
                        frontAlpha = clamp(frontAlpha + alpha * (1.0 - frontAlpha), 0.0, 0.96);
                    }
                }
            }
            prevQ = q;
            prevF = currF;
            hasPrev = true;
        }

        vec3 backCol = 1.0 - exp(-backEmit * 1.45);
        col = mix(col, backCol, clamp(backAlpha * 0.88, 0.0, 0.92)) + backCol * 0.22;

        if (hitCore) {
            float coreMask = smoothstep(coreR + 0.002, coreR - 0.002, r);
            vec3 n = normalize(vec3(od.x, od.y, zCore));
            vec2 refrUv = clamp(zoomedUv - n.xy * 0.035, 0.0, 1.0);
            vec3 refrImg = texture(source, refrUv).rgb;
            vec3 redCore = mix(orbCoreColor.rgb, vec3(0.96, 0.06, 0.20), 0.55);
            float fresnel = pow(1.0 - max(n.z, 0.0), 2.4);
            float spec1 = pow(max(dot(n, normalize(vec3(-0.32, -0.48, 0.82))), 0.0), 30.0) * 0.55;
            vec3 glassCore = mix(refrImg * (0.22 + redCore * 1.10), redCore, 0.82)
                + redCore * fresnel * 0.30
                + vec3(1.0, 0.72, 0.80) * spec1;
            col = mix(col, glassCore, coreMask * 0.96);
        }

        float cageR = coreR * 1.03;
        if (r < cageR) {
            float zCage = sqrt(max(0.0, cageR * cageR - r * r));
            vec3 cq = vec3(od.x, od.y, zCage);
            cq.xz = ry * cq.xz;
            cq.yz = rx * cq.yz;
            float dA = abs(fract((cq.x / cageR + cq.y / cageR) * 2.15) - 0.5);
            float dB = abs(fract((cq.x / cageR - cq.y / cageR) * 2.15) - 0.5);
            float dMax = max(dA, dB);
            float cageEdge = smoothstep(0.38, 0.445, dMax);
            float cageGlow = smoothstep(0.28, 0.445, dMax) * 0.42;
            float cageMask = smoothstep(cageR + 0.002, cageR - 0.004, r);
            vec3 cageCol = mix(orbWireCol, orbHotCol, cageEdge * 0.22);
            col = mix(col, cageCol, cageEdge * cageMask * 0.94);
            col += orbWireCol * cageGlow * cageMask * 0.36;
        }

        float centerClear = smoothstep(coreR * 0.80, coreR * 1.06, r);
        vec3 frontCol = 1.0 - exp(-frontEmit * 1.50);
        float frontMix = clamp(frontAlpha * 0.90 * centerClear, 0.0, 0.95);
        col = mix(col, frontCol, frontMix) + frontCol * (0.24 * centerClear);
        float outerBloom = exp(-max(0.0, r - coreR * 1.45) * 14.0) * (0.14 + 0.16 * bass) * intensity;
        col += orbWireCol * outerBloom * (1.0 - frontMix * 0.5);
    }

    float px = uv.x * resolution.x;
    float fromBottomNorm = 1.0 - uv.y;
    float fromBottomPx = fromBottomNorm * resolution.y;
    float barWidthPx = resolution.x / bars;
    float barLocalX = fract(uv.x * bars);
    float barIdx = clamp(floor(uv.x * bars), 0.0, bars - 1.0);
    float val = sampleData(barIdx, 0.0);
    float peak = sampleData(barIdx, 1.0);
    float denseVal = sampleSmooth(uv.x, 0.0);
    float panelLocalX = fract(uv.x * panels);
    vec3 barTint = mix(tint, nextTint, clamp(panelLocalX * 0.42 + 0.14 * sin(barIdx * 1.7), 0.0, 1.0));

    if (bottomBarsEnabled > 0.5 && fromBottomNorm <= 0.34) {
        col *= mix(1.0, 0.80, smoothstep(0.34, 0.0, fromBottomNorm));
        float hGrid = step(mod(fromBottomPx, 18.0), 1.0);
        float vGrid = step(barLocalX * barWidthPx, 1.0);
        float gridMask = max(hGrid, vGrid);
        col = mix(col, mix(vec3(1.0), tint, 0.45), gridMask * 0.12);

        if (fromBottomNorm <= 0.26 && barLocalX < 0.82) {
            float wideH = val * 0.26 * resolution.y;
            if (fromBottomPx <= wideH) {
                float grad = clamp(fromBottomPx / max(wideH, 1.0), 0.0, 1.0);
                vec3 wideCol = mix(barTint, mix(barTint, vec3(1.0), 0.35), grad);
                col = mix(col, wideCol, 0.56);
            }
        }

        if (fromBottomNorm <= 0.17 && barLocalX > 0.18 && barLocalX < 0.66) {
            float ledVal = val * 0.70 + denseVal * 0.30;
            float ledH = ledVal * 0.17 * resolution.y;
            float ledPeakH = peak * 0.17 * resolution.y;
            if (fromBottomPx <= ledH && mod(fromBottomPx, 7.0) < 4.2) {
                vec3 ledCol = mix(barTint, vec3(1.0), 0.58);
                col = mix(col, ledCol, 0.92);
            }
            if (ledPeakH > 2.0 && abs(fromBottomPx - ledPeakH) <= 1.0) {
                col = mix(col, mix(orbWireCol, barTint, 0.35), 0.92);
            }
        }

        if (fromBottomNorm <= 0.12) {
            vec3 wireCol = mix(edgeColor.rgb, barTint, 0.42);
            for (int k = 0; k < 4; k++) {
                float fk = float(k);
                float phase = fk * 1.9 + time * (1.2 + fk * 0.25);
                float n1 = abs(sin(uv.x * (55.0 + fk * 17.0) + phase));
                float n2 = abs(sin(uv.x * (120.0 + fk * 29.0) - phase * 1.4));
                float spikeWave = denseVal * (0.45 + 0.55 * pow(n1 * 0.65 + n2 * 0.35, 1.4));
                float sliceH = clamp(spikeWave, 0.0, 1.0) * (0.075 + fk * 0.015) * resolution.y;
                if (fromBottomPx <= sliceH + 2.0) {
                    float vLine = smoothstep(0.86, 0.96, abs(sin((px + fk * 7.0) * 0.38)));
                    float dLine = smoothstep(0.88, 0.97, abs(sin(px * 0.26 + fromBottomPx * 0.32 + fk * 2.1)));
                    float ridge = smoothstep(2.0, 0.4, abs(fromBottomPx - sliceH));
                    float wire = max(ridge, max(vLine, dLine) * 0.72 * step(fromBottomPx, sliceH));
                    col = mix(col, wireCol, wire * 0.72);
                    col += wireCol * ridge * 0.22;
                }
            }
        }
    }

    float topLocalPx = uv.y * resolution.y - topOffset;
    float topLocalNorm = topLocalPx / max(resolution.y, 1.0);
    if (topBarsEnabled > 0.5 && topLocalPx >= 0.0) {
        float topBarIdx = clamp(floor((1.0 - uv.x) * bars), 0.0, bars - 1.0);
        float topBarLocalX = fract((1.0 - uv.x) * bars);
        float topVal = sampleData(topBarIdx, 0.0);
        float topPeak = sampleData(topBarIdx, 1.0);
        float topDenseVal = sampleSmooth(1.0 - uv.x, 0.0);

        if (topLocalNorm <= 0.13) {
            col *= mix(1.0, 0.86, smoothstep(0.13, 0.0, topLocalNorm));
            if (topBarLocalX < 0.82) {
                float topWideH = topVal * 0.13 * resolution.y;
                if (topLocalPx <= topWideH) {
                    vec3 topWideCol = mix(barTint, vec3(1.0), 0.24);
                    col = mix(col, topWideCol, 0.48);
                }
            }
        }

        if (topLocalNorm <= 0.11 && topBarLocalX > 0.18 && topBarLocalX < 0.66) {
            float topLedVal = topVal * 0.70 + topDenseVal * 0.30;
            float topLedH = topLedVal * 0.11 * resolution.y;
            float topLedPeakH = topPeak * 0.11 * resolution.y;
            if (topLocalPx <= topLedH && mod(topLocalPx, 7.0) < 4.2) {
                vec3 topLedCol = mix(barTint, vec3(1.0), 0.55);
                col = mix(col, topLedCol, 0.90);
            }
            if (topLedPeakH > 2.0 && abs(topLocalPx - topLedPeakH) <= 1.0) {
                col = mix(col, mix(orbWireCol, barTint, 0.35), 0.90);
            }
        }

        if (topLocalNorm <= 0.09) {
            vec3 topWireCol = mix(orbWireCol, barTint, 0.30);
            for (int k = 0; k < 4; k++) {
                float fk = float(k);
                float phase = fk * 1.9 + time * (1.2 + fk * 0.25);
                float n1 = abs(sin((1.0 - uv.x) * (55.0 + fk * 17.0) + phase));
                float n2 = abs(sin((1.0 - uv.x) * (120.0 + fk * 29.0) - phase * 1.4));
                float spikeWave = topDenseVal * (0.45 + 0.55 * pow(n1 * 0.65 + n2 * 0.35, 1.4));
                float sliceH = clamp(spikeWave, 0.0, 1.0) * (0.055 + fk * 0.011) * resolution.y;
                if (topLocalPx <= sliceH + 2.0) {
                    float vLine = smoothstep(0.86, 0.96, abs(sin((px + fk * 7.0) * 0.38)));
                    float dLine = smoothstep(0.88, 0.97, abs(sin(px * 0.26 + topLocalPx * 0.32 + fk * 2.1)));
                    float ridge = smoothstep(2.0, 0.4, abs(topLocalPx - sliceH));
                    float wire = max(ridge, max(vLine, dLine) * 0.72 * step(topLocalPx, sliceH));
                    col = mix(col, topWireCol, wire * 0.72);
                    col += topWireCol * ridge * 0.22;
                }
            }
        }
    }

    float panelPx = resolution.x / panels;
    float nearestSeam = abs(mod(px + 3.0, panelPx) - 3.0);
    if (px > 3.0 && px < resolution.x - 3.0 && nearestSeam <= 3.0) {
        col = gutterColor.rgb;
    }

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0) * qt_Opacity;
}
