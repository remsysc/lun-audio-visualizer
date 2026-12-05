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

void main() {
    vec2 uv = qt_TexCoord0;
    float zoom = 1.0 + 0.02 * bass * intensity;
    vec2 zoomedUv = (uv - 0.5) / zoom + 0.5;
    vec3 img = texture(source, clamp(zoomedUv, 0.0, 1.0)).rgb;

    float p = clamp(floor(uv.x * panels), 0.0, panels - 1.0);
    vec3 tint = sampleTint(p);
    vec3 nextTint = sampleTint(mod(p + 1.0, panels));
    vec3 col = mix(img, img * (0.42 + tint * 0.92) + tint * 0.08, 0.65);
    col *= 1.0 + 0.22 * bass * intensity;

    vec2 aspect = vec2(resolution.x / max(resolution.y, 1.0), 1.0);
    vec2 delta = (uv - flarePos) * aspect;
    float d = length(delta);
    float angle = atan(delta.y, delta.x);
    float glow = exp(-d * 6.0) * (0.35 + 1.2 * bass);
    float rays = pow(abs(sin(angle * 6.0 + time * 0.3)), 12.0) * exp(-d * 3.0) * bass * 0.6;
    col += flareColor.rgb * (glow + rays) * intensity;

    vec2 orbCenter = orbPos + vec2(0.004 * sin(time * 0.9), 0.012 * sin(time * 1.3));
    vec2 od = (uv - orbCenter) * aspect;
    float r = length(od);
    float coreR = 0.068 * (1.0 + 0.12 * bass * intensity);
    float boundR = 0.24;

    if (r < boundR) {
        float zMax = sqrt(max(0.0, boundR * boundR - r * r));
        bool hitCore = r < coreR;
        float zCore = hitCore ? sqrt(max(0.0, coreR * coreR - r * r)) : -1.0;
        mat2 ry = rot2(time * 0.35);
        mat2 rx = rot2(time * 0.22);

        vec3 backCol = vec3(0.0);
        float backAlpha = 0.0;
        vec3 frontCol = vec3(0.0);
        float frontAlpha = 0.0;

        float dt = (2.0 * zMax) / 48.0;
        for (int s = 0; s < 48; s++) {
            float z = zMax - (float(s) + 0.5) * dt;
            vec3 p3 = vec3(od.x, od.y, z);
            vec3 q = p3;
            q.xz = ry * q.xz;
            q.yz = rx * q.yz;

            float rad = length(q);
            vec3 dir = q / max(rad, 0.0001);
            float ang = atan(dir.y, dir.x);
            float spec = sampleSmooth(mix(0.05, 0.80, abs(ang) / 3.14159265), 0.0);

            vec2 v1 = voronoi3(dir * 3.8);
            vec2 v2 = voronoi3(dir * 7.5 + vec3(3.7));
            float p1 = pow(clamp(1.0 - v1.x * 1.55, 0.0, 1.0), 2.1);
            float p2 = pow(clamp(1.0 - v2.x * 1.45, 0.0, 1.0), 2.4);
            float spikeExt = (0.042 + 0.135 * spec + 0.055 * bass) * (0.76 * p1 + 0.52 * p2) * intensity;
            float surfR = coreR * 1.03 + spikeExt;

            float shellMask = smoothstep(0.017, 0.003, abs(rad - surfR));

            float lat = abs(fract(asin(clamp(dir.y, -1.0, 1.0)) * 2.8) - 0.5);
            float lon = abs(fract(atan(dir.z, dir.x) * 2.2) - 0.5);
            float uvWire = smoothstep(0.41, 0.46, max(lat, lon));
            float vWire = max(smoothstep(0.11, 0.025, v1.y), smoothstep(0.09, 0.02, v2.y) * 0.85);
            float wire = max(uvWire, vWire);
            float dens = shellMask * wire;

            if (dens > 0.04) {
                float stepA = clamp(dens * 0.88, 0.0, 1.0);
                vec3 shardCol = mix(edgeColor.rgb, vec3(1.0), smoothstep(0.7, 0.95, max(p1, p2)) * 0.16);

                if (hitCore && z < zCore) {
                    backCol += (1.0 - backAlpha) * shardCol * stepA;
                    backAlpha += (1.0 - backAlpha) * stepA;
                } else {
                    frontCol += (1.0 - frontAlpha) * shardCol * stepA;
                    frontAlpha += (1.0 - frontAlpha) * stepA;
                }
            }
        }

        col = col * (1.0 - backAlpha) + backCol;

        if (hitCore) {
            float coreMask = smoothstep(coreR + 0.002, coreR - 0.002, r);
            vec3 n = normalize(vec3(od.x, od.y, zCore));
            vec2 refrUv = clamp(zoomedUv - n.xy * 0.045, 0.0, 1.0);
            vec3 refrImg = texture(source, refrUv).rgb;
            float fresnel = pow(1.0 - max(n.z, 0.0), 2.4);
            float spec1 = pow(max(dot(n, normalize(vec3(-0.32, -0.48, 0.82))), 0.0), 30.0) * 0.85;
            float spec2 = pow(max(dot(n, normalize(vec3(0.4, 0.35, 0.84))), 0.0), 10.0) * 0.22;
            vec3 glassCore = mix(refrImg * (0.4 + orbCoreColor.rgb * 1.15), orbCoreColor.rgb, 0.58)
                + orbCoreColor.rgb * fresnel * 0.45
                + vec3(1.0) * (spec1 + spec2);
            col = mix(col, glassCore, coreMask * 0.92);
        }

        float cageR = coreR * 1.04;
        if (r < cageR) {
            float zCage = sqrt(max(0.0, cageR * cageR - r * r));
            vec3 cq = vec3(od.x, od.y, zCage);
            cq.xz = ry * cq.xz;
            cq.yz = rx * cq.yz;
            vec3 cdir = normalize(cq);
            float cLat = abs(fract(asin(clamp(cdir.y, -1.0, 1.0)) * 2.8) - 0.5);
            float cLon = abs(fract(atan(cdir.z, cdir.x) * 2.2) - 0.5);
            float dA = abs(fract((cq.x / cageR + cq.y / cageR) * 2.2) - 0.5);
            float dB = abs(fract((cq.x / cageR - cq.y / cageR) * 2.2) - 0.5);
            float cageGrid = max(smoothstep(0.40, 0.46, max(cLat, cLon)), smoothstep(0.39, 0.45, max(dA, dB)));
            float cageLine = cageGrid * smoothstep(cageR + 0.002, cageR - 0.004, r);
            col = mix(col, mix(edgeColor.rgb, vec3(1.0), 0.10), cageLine * 0.90);
        }

        col = col * (1.0 - frontAlpha) + frontCol;
        float outerBloom = exp(-max(0.0, r - coreR * 1.35) * 18.0) * (0.10 + 0.16 * bass) * intensity;
        col += edgeColor.rgb * outerBloom * (1.0 - frontAlpha * 0.7);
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
    vec3 barTint = mix(tint, nextTint, fract(uv.x * panels) * 0.45 + 0.15 * sin(barIdx * 1.7));

    if (fromBottomNorm <= 0.34) {
        col *= mix(1.0, 0.80, smoothstep(0.34, 0.0, fromBottomNorm));
        float hGrid = step(mod(fromBottomPx, 18.0), 1.0);
        float vGrid = step(barLocalX * barWidthPx, 1.0);
        float gridMask = max(hGrid, vGrid);
        col = mix(col, mix(vec3(1.0), tint, 0.35), gridMask * 0.10);

        if (fromBottomNorm <= 0.26 && barLocalX < 0.80) {
            float wideH = val * 0.26 * resolution.y;
            if (fromBottomPx <= wideH) {
                vec3 wideCol = mix(barTint, vec3(1.0), 0.30);
                col = mix(col, wideCol, 0.44);
            }
        }

        if (fromBottomNorm <= 0.17 && barLocalX > 0.18 && barLocalX < 0.66) {
            float ledVal = val * 0.70 + denseVal * 0.30;
            float ledH = ledVal * 0.17 * resolution.y;
            float ledPeakH = peak * 0.17 * resolution.y;
            if (fromBottomPx <= ledH && mod(fromBottomPx, 7.0) < 4.2) {
                vec3 ledCol = mix(vec3(1.0), barHigh.rgb, 0.20);
                col = mix(col, ledCol, 0.90);
            }
            if (ledPeakH > 2.0 && abs(fromBottomPx - ledPeakH) <= 1.0) {
                col = mix(col, mix(edgeColor.rgb, barTint, 0.30), 0.90);
            }
        }

        if (fromBottomNorm <= 0.12) {
            vec3 wireCol = mix(edgeColor.rgb, barTint, 0.28);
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
                    col += wireCol * ridge * 0.20;
                }
            }
        }
    }

    float topLocalPx = uv.y * resolution.y - topOffset;
    float topLocalNorm = topLocalPx / max(resolution.y, 1.0);
    if (topLocalPx >= 0.0) {
        float topBarIdx = clamp(floor((1.0 - uv.x) * bars), 0.0, bars - 1.0);
        float topBarLocalX = fract((1.0 - uv.x) * bars);
        float topVal = sampleData(topBarIdx, 0.0);
        float topPeak = sampleData(topBarIdx, 1.0);
        float topDenseVal = sampleSmooth(1.0 - uv.x, 0.0);

        if (topLocalNorm <= 0.13) {
            col *= mix(1.0, 0.86, smoothstep(0.13, 0.0, topLocalNorm));
            if (topBarLocalX < 0.80) {
                float topWideH = topVal * 0.13 * resolution.y;
                if (topLocalPx <= topWideH) {
                    vec3 topWideCol = mix(barTint, vec3(1.0), 0.25);
                    col = mix(col, topWideCol, 0.36);
                }
            }
        }

        if (topLocalNorm <= 0.11 && topBarLocalX > 0.18 && topBarLocalX < 0.66) {
            float topLedVal = topVal * 0.70 + topDenseVal * 0.30;
            float topLedH = topLedVal * 0.11 * resolution.y;
            float topLedPeakH = topPeak * 0.11 * resolution.y;
            if (topLocalPx <= topLedH && mod(topLocalPx, 7.0) < 4.2) {
                vec3 topLedCol = mix(vec3(1.0), barHigh.rgb, 0.20);
                col = mix(col, topLedCol, 0.88);
            }
            if (topLedPeakH > 2.0 && abs(topLocalPx - topLedPeakH) <= 1.0) {
                col = mix(col, mix(edgeColor.rgb, barTint, 0.30), 0.88);
            }
        }

        if (topLocalNorm <= 0.09) {
            vec3 topWireCol = mix(edgeColor.rgb, barTint, 0.28);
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
                    col += topWireCol * ridge * 0.20;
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
