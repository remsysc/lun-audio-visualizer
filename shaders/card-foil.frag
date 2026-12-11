#version 440

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    float time;
    float bass;
    float pattern;
    float borderStyle;
    vec4 accent;
    vec2 tilt;
};

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 prismColor(float phase) {
    return 0.58 + 0.42 * cos(6.2831853 * (phase + accent.a + vec3(0.0, 0.33, 0.67)));
}

vec3 voronoiShatter(vec2 x) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    float d1 = 8.0;
    float d2 = 8.0;
    float id = 0.0;
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < d1) {
                d2 = d1;
                d1 = d;
                id = hash21(n + g);
            } else if (d < d2) {
                d2 = d;
            }
        }
    }
    return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), id);
}

float glyphCell(vec2 uv, vec2 scale, vec2 seedOff) {
    vec2 g = floor(uv * scale);
    vec2 f = fract(uv * scale);
    float h = hash21(g + seedOff);
    float barH = step(0.18, f.y) * step(f.y, 0.82);
    float barV = step(0.20, f.x) * step(f.x, 0.80);
    if (h > 0.66) {
        return max(step(abs(f.x - 0.5), 0.14) * barH, step(abs(f.y - 0.5), 0.14) * barV);
    }
    if (h > 0.33) {
        return step(0.24, f.x) * step(f.x, 0.76) * step(0.24, f.y) * step(f.y, 0.76);
    }
    return max(step(abs(f.x - 0.32), 0.09) * barH, step(abs(f.x - 0.68), 0.09) * barH);
}

void main() {
    vec2 uv = qt_TexCoord0;
    float u = uv.x + uv.y;
    float v = uv.x - uv.y;
    float tiltMag = clamp(length(tilt), 0.0, 1.4);
    float energy = 1.0 + 0.38 * clamp(bass, 0.0, 1.0) + 0.58 * tiltMag;

    vec2 lightPos = vec2(0.5, 0.5) - tilt * 0.46;
    float spotDist = length(uv - lightPos);
    float glare = exp(-spotDist * spotDist * 7.2) * (0.18 + 0.82 * clamp(tiltMag, 0.0, 1.0));
    float tiltShift = tilt.x * 1.45 + tilt.y * 1.15;
    float sweep = exp(-pow(fract(u * 0.44 - time * 0.14 + tiltShift * 0.34) - 0.5, 2.0) * 20.0);
    float loreCalm = 1.0 - 0.52 * smoothstep(0.66, 0.72, uv.y) * smoothstep(0.95, 0.90, uv.y);

    vec3 acc = accent.rgb;
    vec3 foilCol = vec3(0.0);
    float foilAlpha = 0.0;

    if (pattern < 0.5) {
        float hatchA = pow(0.5 + 0.5 * sin(u * 175.0), 4.0);
        float hatchB = pow(0.5 + 0.5 * sin(v * 175.0), 4.5);
        float microGrid = hatchA * 0.65 + hatchB * 0.55;
        vec2 cell = floor(vec2(u, v) * 38.0);
        vec2 cellF = fract(vec2(u, v) * 38.0) - 0.5;
        float h = hash21(cell);
        float twinkle = pow(0.5 + 0.5 * sin(h * 6.2831853 + time * 2.8 + tiltShift * 5.8 + u * 5.0), 5.0);
        float diamond = smoothstep(0.36, 0.04, abs(cellF.x) + abs(cellF.y)) * step(0.60, h) * twinkle;
        vec3 rainbow = mix(prismColor(u * 1.25 + v * 0.45 - time * 0.18 + tiltShift * 0.90), acc, 0.25);
        foilCol = rainbow * microGrid * (0.24 + 0.76 * max(sweep, glare))
            + mix(vec3(1.0), rainbow, 0.35) * diamond * (1.35 + 0.85 * tiltMag)
            + vec3(1.0, 0.99, 0.95) * glare * 0.44;
        foilAlpha = microGrid * (0.12 + 0.24 * max(sweep, glare)) + glare * 0.26 + diamond * 0.62;
    } else if (pattern < 1.5) {
        float gridX = pow(0.5 + 0.5 * sin(uv.x * 165.0), 6.0);
        float gridY = pow(0.5 + 0.5 * sin(uv.y * 235.0), 6.0);
        float starGrid = max(gridX, gridY);
        float crossNode = gridX * gridY;
        vec3 rainbow = prismColor(u * 1.15 - v * 0.45 - time * 0.16 + tiltShift * 0.85);
        foilCol = mix(acc, rainbow, 0.45) * starGrid * (0.30 + 0.70 * max(sweep, glare))
            + mix(vec3(1.0), acc, 0.35) * (crossNode * 1.65 + glare * 0.52);
        foilAlpha = starGrid * (0.14 + 0.26 * max(sweep, glare)) + crossNode * 0.46 + glare * 0.26;
    } else if (pattern < 2.5) {
        float mistSweep = exp(-pow(fract(u * 0.38 - time * 0.10 + tiltShift * 0.36) - 0.5, 2.0) * 12.0);
        float silverGrad = 0.5 + 0.5 * sin(u * 6.0 - v * 4.0 + tiltShift * 3.0 - time * 0.5);
        vec3 spectral = mix(acc, prismColor(u * 0.95 + v * 0.55 + tiltShift * 0.95 - time * 0.12), 0.42);
        vec3 pearl = mix(vec3(0.92, 0.97, 1.0), spectral, 0.55 + 0.45 * silverGrad);
        foilCol = pearl * (0.28 + 0.55 * max(mistSweep, glare)) + vec3(1.0) * glare * 0.68;
        foilAlpha = 0.18 + 0.24 * mistSweep + 0.36 * glare;
    } else if (pattern < 3.5) {
        vec2 p = (uv - 0.5) * vec2(1.0, 1.45);
        float rad = length(p);
        float rings = pow(0.5 + 0.5 * sin(rad * 68.0 - time * 1.1 + tiltShift * 3.5), 4.0);
        float mosaic = pow(0.5 + 0.5 * sin(u * 95.0) * cos(v * 95.0), 3.0);
        vec3 prism = prismColor(rad * 1.8 + u * 0.8 - time * 0.16 + tiltShift * 0.85);
        foilCol = mix(acc, prism, 0.38) * (rings * 0.54 + mosaic * 0.46) * (0.35 + 0.65 * max(sweep, glare))
            + prism * glare * 0.55;
        foilAlpha = (rings * 0.18 + mosaic * 0.16) * (0.35 + 0.65 * max(sweep, glare)) + glare * 0.28;
    } else if (pattern < 4.5) {
        vec3 vor = voronoiShatter(uv * vec2(8.5, 12.5));
        float facetFlash = pow(0.5 + 0.5 * sin(vor.z * 6.2831853 + tiltShift * 2.2 - time * 0.45), 4.0);
        float shardEdge = smoothstep(0.075, 0.012, vor.y);
        vec3 shardCol = mix(prismColor(vor.z * 1.8 + u * 0.65 - time * 0.16 + tiltShift * 0.85), acc, 0.32);
        foilCol = shardCol * (facetFlash * 0.48 + shardEdge * 0.85)
            + mix(vec3(1.0), acc, 0.3) * (glare * 0.58 + shardEdge * glare * 0.90);
        foilAlpha = facetFlash * 0.22 + shardEdge * 0.26 + glare * 0.30;
    } else if (pattern < 5.5) {
        float mg = glyphCell(uv, vec2(12.0, 17.0), vec2(7.3, 2.9));
        float glintWave = 0.5 + 0.5 * sin(u * 14.0 - time * 1.1 + tiltShift * 4.0);
        vec3 glyphCol = mix(acc, prismColor(u * 1.3 - time * 0.15 + tiltShift * 0.8), 0.35);
        foilCol = glyphCol * mg * (0.32 + 0.68 * max(sweep, glare)) * (0.65 + 0.35 * glintWave)
            + mix(vec3(1.0), acc, 0.4) * glare * 0.50;
        foilAlpha = mg * (0.16 + 0.24 * max(sweep, glare)) + glare * 0.24;
    } else if (pattern < 6.5) {
        vec2 p = (uv - 0.5) * vec2(1.0, 1.45);
        float rad = length(p);
        float ang = atan(p.y, p.x);
        float swirl = pow(0.5 + 0.5 * sin(ang * 6.0 + rad * 18.0 - time * 0.9 + tiltShift * 3.8), 5.0);
        float nebula = pow(0.5 + 0.5 * cos(ang * 4.0 - rad * 11.0 + time * 0.6 + tiltShift * 2.6), 4.0);
        vec3 astralCol = mix(acc, prismColor(ang * 0.32 + rad * 1.2 - time * 0.15 + tiltShift * 0.7), 0.48);
        foilCol = astralCol * (swirl * 0.65 + nebula * 0.40) * (0.35 + 0.65 * max(sweep, glare))
            + mix(vec3(1.0), acc, 0.25) * glare * 0.55;
        foilAlpha = (swirl * 0.22 + nebula * 0.14) * (0.35 + 0.65 * max(sweep, glare)) + glare * 0.28;
    } else {
        float laserA = pow(0.5 + 0.5 * sin((u * 1.35 + v * 0.25) * 140.0), 5.0);
        float hexX = abs(fract(uv.x * 22.0) - 0.5);
        float hexY = abs(fract(uv.y * 32.0 + 0.5 * floor(uv.x * 22.0)) - 0.5);
        float hexSpark = smoothstep(0.18, 0.03, max(hexX, hexY))
            * pow(0.5 + 0.5 * sin(hash21(floor(uv * vec2(22.0, 32.0))) * 6.283 + time * 2.5 + tiltShift * 5.0), 5.0);
        vec3 rainbow = mix(prismColor(u * 1.55 - v * 0.35 - time * 0.20 + tiltShift * 0.95), acc, 0.22);
        foilCol = rainbow * laserA * (0.28 + 0.72 * max(sweep, glare))
            + mix(vec3(1.0), rainbow, 0.35) * hexSpark * 1.45
            + vec3(1.0) * glare * 0.45;
        foilAlpha = laserA * (0.14 + 0.24 * max(sweep, glare)) + hexSpark * 0.52 + glare * 0.26;
    }

    foilCol *= loreCalm;
    foilAlpha *= loreCalm * energy;

    float edgeX = min(uv.x, 1.0 - uv.x);
    float edgeY = min(uv.y, 1.0 - uv.y);
    float edge = min(edgeX * 1.45, edgeY);

    vec3 borderCol = vec3(0.0);
    float borderMask = 0.0;
    vec3 pinCol = vec3(0.0);
    float pinAlpha = 0.0;

    if (borderStyle < 0.5) {
        borderMask = step(edge, 0.038);
        float cut = glyphCell(uv, vec2(26.0, 38.0), vec2(3.1, 7.7));
        vec3 bp = mix(prismColor(u * 1.8 - v * 0.7 - time * 0.20 + tiltShift * 1.1), acc, 0.30);
        borderCol = mix(vec3(0.05, 0.06, 0.09), mix(bp, vec3(1.0), 0.28 + 0.35 * max(sweep, glare)), cut * (0.55 + 0.45 * max(sweep, glare)));
        pinAlpha = smoothstep(0.043, 0.039, edge) * (1.0 - borderMask) * 0.80;
        pinCol = mix(bp, vec3(1.0), 0.35);
    } else if (borderStyle < 1.5) {
        borderMask = step(edge, 0.042);
        float metal = 0.5 + 0.5 * sin(u * 12.0 - time * 1.2 + tiltShift * 3.8);
        borderCol = mix(acc * 0.48, mix(acc, vec3(1.0), 0.42), 0.35 + 0.65 * metal);
        pinAlpha = smoothstep(0.052, 0.046, edge) * smoothstep(0.041, 0.045, edge) * 0.85;
        pinCol = mix(acc, vec3(1.0), 0.50);
    } else if (borderStyle < 2.5) {
        borderMask = step(edge, 0.034);
        borderCol = mix(acc * 0.58, vec3(0.96, 0.99, 1.0), 0.40 + 0.60 * max(sweep, glare));
        pinAlpha = smoothstep(0.044, 0.035, edge) * (1.0 - borderMask) * 0.75;
        pinCol = mix(acc, vec3(1.0), 0.65);
    } else if (borderStyle < 3.5) {
        borderMask = step(edge, 0.040);
        float vein = pow(0.5 + 0.5 * sin((uv.x * 24.0 + uv.y * 34.0) + sin(uv.y * 18.0) * 1.6), 5.0);
        borderCol = mix(acc * 0.14, mix(acc, vec3(1.0, 0.90, 0.55), 0.55), vein * (0.55 + 0.45 * max(sweep, glare)));
        float innerBevel = smoothstep(0.048, 0.042, edge) * (1.0 - borderMask);
        float cornerDiamond = step(max(abs(edgeX * 1.45 - 0.042), abs(edgeY - 0.042)), 0.022);
        pinAlpha = max(innerBevel * 0.80, cornerDiamond * 0.88);
        pinCol = mix(acc, vec3(1.0, 0.92, 0.62), 0.60);
    } else if (borderStyle < 4.5) {
        borderMask = step(edge, 0.036);
        float chrome = 0.5 + 0.5 * sin(u * 16.0 - time * 1.4 + tiltShift * 4.0);
        borderCol = mix(vec3(0.06, 0.09, 0.16), mix(acc, vec3(1.0), 0.55), 0.35 + 0.65 * chrome);
        float pinA = smoothstep(0.044, 0.039, edge) * (1.0 - borderMask);
        float pinB = smoothstep(0.056, 0.052, edge) * smoothstep(0.047, 0.050, edge);
        pinAlpha = max(pinA * 0.85, pinB * 0.62);
        pinCol = mix(acc, prismColor(u * 1.6 - time * 0.2), 0.45);
    } else {
        borderMask = step(edge, 0.026);
        float cornerArm = step(edge, 0.046) * step(max(edgeX * 1.45, edgeY), 0.18);
        borderMask = max(borderMask, cornerArm);
        float sheenB = 0.5 + 0.5 * sin(u * 10.0 + tiltShift * 3.4 - time * 0.9);
        borderCol = mix(acc * 0.24, mix(acc, vec3(1.0), 0.45), 0.45 + 0.55 * sheenB);
        pinAlpha = smoothstep(0.034, 0.028, edge) * (1.0 - step(edge, 0.026)) * 0.82;
        pinCol = mix(acc, vec3(1.0), 0.55);
    }

    vec3 outCol = mix(foilCol, borderCol, borderMask) + pinCol * pinAlpha;
    float outAlpha = clamp(max(foilAlpha, max(borderMask * 0.92, pinAlpha)), 0.0, 0.95);
    fragColor = vec4(outCol * outAlpha, outAlpha) * qt_Opacity;
}
