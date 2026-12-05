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
    float energy;
    float time;
    float intensity;
    vec2 flarePos;
    vec4 edgeColor;
    vec4 barLow;
    vec4 barHigh;
    vec4 gutterColor;
    vec4 flareColor;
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

    float px = uv.x * resolution.x;
    float fromBottomNorm = 1.0 - uv.y;
    float fromTopNorm = uv.y;
    float fromBottomPx = fromBottomNorm * resolution.y;
    float fromTopPx = fromTopNorm * resolution.y;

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

    if (fromTopNorm <= 0.04) {
        float stripH = denseVal * 0.04 * resolution.y;
        if (fromTopPx <= stripH && mod(fromTopPx, 6.0) < 4.0 && dotCol > 0.5) {
            col = mix(col, edgeColor.rgb, 0.9);
        }
    }

    float panelPx = resolution.x / panels;
    float nearestSeam = abs(mod(px + 3.0, panelPx) - 3.0);
    if (px > 3.0 && px < resolution.x - 3.0 && nearestSeam <= 3.0) {
        col = gutterColor.rgb;
    }

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0) * qt_Opacity;
}
