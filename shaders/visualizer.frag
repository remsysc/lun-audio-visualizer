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
    vec3 col = mix(img, img * (0.45 + tint * 0.85) + tint * 0.08, 0.62);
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
    float coreR = 0.064 * (1.0 + 0.12 * bass * intensity);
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

        float dt = (2.0 * zMax) / 36.0;
        for (int s = 0; s < 36; s++) {
            float z = zMax - (float(s) + 0.5) * dt;
            vec3 p = vec3(od.x, od.y, z);
            vec3 q = p;
            q.xz = ry * q.xz;
            q.yz = rx * q.yz;

            float rad = length(q);
            vec3 dir = q / max(rad, 0.0001);
            float ang = atan(dir.y, dir.x);
            float spec = sampleSmooth(mix(0.05, 0.78, abs(ang) / 3.14159265), 0.0);

            vec2 v1 = voronoi3(dir * 3.6);
            vec2 v2 = voronoi3(dir * 7.4 + vec3(4.1));
            float p1 = pow(clamp(1.0 - v1.x * 1.68, 0.0, 1.0), 1.35);
            float p2 = pow(clamp(1.0 - v2.x * 1.58, 0.0, 1.0), 1.6);
            float tipR = coreR + (0.055 + 0.145 * spec + 0.065 * bass) * (0.78 * p1 + 0.55 * p2) * intensity;

            float inSpike = smoothstep(tipR + 0.002, tipR - 0.003, rad)
                * smoothstep(coreR * 1.01, coreR * 1.06, rad)
                * smoothstep(coreR * 0.86, coreR * 1.02, r);
            float strut = max(smoothstep(0.18, 0.04, v1.y), smoothstep(0.15, 0.04, v2.y) * 0.9);
            float tipSolid = smoothstep(0.14, 0.36, max(p1, p2));
            float shardDensity = clamp(inSpike * max(strut, tipSolid) * 1.75, 0.0, 1.0);

            if (shardDensity > 0.08) {
                float stepA = clamp(shardDensity * 0.92, 0.0, 1.0);
                float tipGlow = pow(clamp(max(p1, p2), 0.0, 1.0), 3.0) * 0.24;
                vec3 shardCol = mix(edgeColor.rgb, vec3(1.0), tipGlow);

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
            float specHit = pow(max(dot(n, normalize(vec3(-0.35, -0.45, 0.8))), 0.0), 16.0) * 0.55;
            float rim = mix(1.0, 0.78, smoothstep(0.0, coreR, r));
            vec3 coreShaded = orbCoreColor.rgb * rim + vec3(1.0) * specHit;
            col = mix(col, coreShaded, coreMask * 0.88);
        }

        float cageR = coreR * 1.04;
        if (r < cageR) {
            float zCage = sqrt(max(0.0, cageR * cageR - r * r));
            vec3 cq = vec3(od.x, od.y, zCage);
            cq.xz = ry * cq.xz;
            cq.yz = rx * cq.yz;
            vec3 cdir = normalize(cq);
            float dA = abs(fract((cq.x / cageR + cq.y / cageR) * 2.4) - 0.5);
            float dB = abs(fract((cq.x / cageR - cq.y / cageR) * 2.4) - 0.5);
            float cageLine = smoothstep(0.36, 0.42, max(dA, dB)) * smoothstep(cageR + 0.002, cageR - 0.004, r);
            col = mix(col, mix(edgeColor.rgb, vec3(1.0), 0.14), cageLine * 0.94);
        }

        col = col * (1.0 - frontAlpha) + frontCol;
        float outerBloom = exp(-max(0.0, r - coreR * 1.35) * 18.0) * (0.12 + 0.18 * bass) * intensity;
        col += edgeColor.rgb * outerBloom * (1.0 - frontAlpha * 0.7);
    }

    float px = uv.x * resolution.x;
    float fromBottomNorm = 1.0 - uv.y;
    float fromBottomPx = fromBottomNorm * resolution.y;

    if (fromBottomNorm <= 0.38) {
        col *= mix(1.0, 0.78, smoothstep(0.38, 0.0, fromBottomNorm));
        float barWidthPx = resolution.x / bars;
        float barLocalX = fract(uv.x * bars);
        float hGrid = step(mod(fromBottomPx, 20.0), 1.0);
        float vGrid = step(barLocalX * barWidthPx, 1.0);
        float gridMask = max(hGrid, vGrid);
        col = mix(col, vec3(1.0), gridMask * 0.07);

        float barIdx = clamp(floor(uv.x * bars), 0.0, bars - 1.0);
        float val = sampleData(barIdx, 0.0);
        float peak = sampleData(barIdx, 1.0);
        float barHeightPx = val * 0.38 * resolution.y;
        float peakHeightPx = peak * 0.38 * resolution.y;

        if (barLocalX < 0.78) {
            float cellMod = mod(fromBottomPx, 13.0);
            if (fromBottomPx <= barHeightPx && cellMod < 10.0) {
                float hFrac = clamp(fromBottomPx / max(0.38 * resolution.y, 1.0), 0.0, 1.0);
                vec3 barCol = mix(barLow.rgb, barHigh.rgb, hFrac);
                col = mix(col, barCol, 0.78);
            }
            if (peakHeightPx > 2.0 && abs(fromBottomPx - peakHeightPx) <= 1.5) {
                col = mix(col, edgeColor.rgb, 0.9);
            }
        }
    }

    float denseVal = sampleSmooth(uv.x, 0.0);
    float dotCol = step(mod(px, 4.0), 2.5);

    if (fromBottomNorm <= 0.06) {
        float stripH = denseVal * 0.06 * resolution.y;
        if (fromBottomPx <= stripH && mod(fromBottomPx, 6.0) < 4.0 && dotCol > 0.5) {
            col = mix(col, edgeColor.rgb, 0.9);
        }
    }

    float topLocalPx = uv.y * resolution.y - topOffset;
    float topLocalNorm = topLocalPx / max(resolution.y, 1.0);
    if (topLocalPx >= 0.0) {
        if (topLocalNorm <= 0.18) {
            col *= mix(1.0, 0.86, smoothstep(0.18, 0.0, topLocalNorm));
            float topBarIdx = clamp(floor((1.0 - uv.x) * bars), 0.0, bars - 1.0);
            float topBarLocalX = fract((1.0 - uv.x) * bars);
            float topVal = sampleData(topBarIdx, 0.0);
            float topPeak = sampleData(topBarIdx, 1.0);
            float topBarH = topVal * 0.18 * resolution.y;
            float topPeakH = topPeak * 0.18 * resolution.y;

            if (topBarLocalX < 0.78) {
                float topCellMod = mod(topLocalPx, 11.0);
                if (topLocalPx <= topBarH && topCellMod < 8.0) {
                    float thFrac = clamp(topLocalPx / max(0.18 * resolution.y, 1.0), 0.0, 1.0);
                    vec3 topBarCol = mix(barLow.rgb, barHigh.rgb, thFrac);
                    col = mix(col, topBarCol, 0.68);
                }
                if (topPeakH > 2.0 && abs(topLocalPx - topPeakH) <= 1.5) {
                    col = mix(col, edgeColor.rgb, 0.9);
                }
            }
        }

        if (topLocalNorm <= 0.075) {
            float topDenseVal = sampleSmooth(1.0 - uv.x, 0.0);
            float topStripH = topDenseVal * 0.075 * resolution.y;
            if (topLocalPx <= topStripH && mod(topLocalPx, 6.0) < 4.0 && dotCol > 0.5) {
                col = mix(col, edgeColor.rgb, 0.92);
            }
            if (topStripH > 2.0 && abs(topLocalPx - topStripH) < 3.0) {
                col += edgeColor.rgb * 0.35 * (1.0 - abs(topLocalPx - topStripH) / 3.0);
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
