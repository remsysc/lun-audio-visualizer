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
    float a = atan(od.y, od.x);
    float coreR = 0.068 * (1.0 + 0.14 * bass * intensity);

    if (r < 0.34) {
        float symAng = abs(a) / 3.14159265;
        float orbSpec = sampleSmooth(mix(0.04, 0.72, symAng), 0.0);

        float s1 = fract((a + time * 0.22) / 6.2831853 * 16.0);
        float tri1 = pow(1.0 - abs(s1 * 2.0 - 1.0), 1.5);
        float outerR1 = coreR * 0.92 + (0.045 + 0.115 * orbSpec + 0.045 * bass) * tri1 * intensity;

        float s2 = fract((a - time * 0.31) / 6.2831853 * 26.0);
        float tri2 = pow(1.0 - abs(s2 * 2.0 - 1.0), 2.1);
        float outerR2 = coreR * 0.96 + (0.032 + 0.095 * orbSpec + 0.03 * bass) * tri2 * intensity;

        float spikeR = max(outerR1, outerR2);
        float spikeMask = smoothstep(spikeR + 0.006, spikeR - 0.006, r) * smoothstep(coreR * 0.75, coreR * 0.98, r);
        float ridge = pow(max(tri1, tri2), 4.0);
        vec3 spikeCol = mix(edgeColor.rgb, vec3(1.0), ridge * 0.42);
        float outerBloom = exp(-max(0.0, r - spikeR) * 28.0) * 0.55;
        col = mix(col, spikeCol, clamp(spikeMask * 0.85, 0.0, 1.0));
        col += edgeColor.rgb * outerBloom * (1.0 - smoothstep(coreR * 0.8, coreR, r)) * 0.65;

        float coreMask = smoothstep(coreR + 0.004, coreR - 0.004, r);
        float specHighlight = exp(-length(od - vec2(-0.022, -0.022)) * 32.0) * 0.45;
        float rimShade = mix(1.0, 0.68, smoothstep(0.0, coreR, r));
        vec3 coreShaded = orbCoreColor.rgb * rimShade + vec3(1.0) * specHighlight;
        col = mix(col, coreShaded, coreMask * 0.88);

        float cs = cos(time * 0.25);
        float sn = sin(time * 0.25);
        vec2 rd = vec2(od.x * cs - od.y * sn, od.x * sn + od.y * cs);
        float g1 = abs(fract((rd.x + rd.y) * 26.0) - 0.5);
        float g2 = abs(fract((rd.x - rd.y) * 26.0) - 0.5);
        float net = smoothstep(0.37, 0.43, max(g1, g2)) * smoothstep(coreR * 1.18, coreR * 0.85, r);
        col = mix(col, mix(edgeColor.rgb, vec3(1.0), 0.18), net * 0.88);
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
