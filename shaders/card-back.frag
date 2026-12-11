#version 440

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    float time;
    float bass;
    vec2 tilt;
};

float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
}

float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
        v += a * noise2(p);
        p = p * 2.03 + vec2(11.3, 23.7);
        a *= 0.5;
    }
    return v;
}

void main() {
    vec2 uv = qt_TexCoord0;

    vec2 oval = (uv - vec2(0.5, 0.5)) / vec2(0.28, 0.34);
    float r = length(oval);
    float ang = atan(oval.y, oval.x);

    float twist = 4.6 * exp(-max(r - 0.55, 0.0) * 0.92) - time * 0.06;
    vec2 q = vec2(cos(ang + twist), sin(ang + twist)) * r;

    vec2 warp = vec2(
        fbm(q * 2.1 + vec2(1.7, 3.2)),
        fbm(q * 2.1 + vec2(5.4, 2.1))
    ) - 0.5;
    vec2 q2 = q + warp * (0.48 + 0.35 * smoothstep(0.9, 2.2, r));
    float r2 = length(q2);
    float ang2 = atan(q2.y, q2.x);

    float phaseA = r2 * 16.0 - ang2 * 2.0 + fbm(q2 * 3.4) * 3.8;
    float phaseB = r2 * 25.0 + ang2 * 1.0 - fbm(q2 * 5.2 + vec2(4.1, 1.9)) * 3.0;

    float waveA = 1.0 - abs(sin(phaseA));
    float waveB = 1.0 - abs(sin(phaseB));

    float ribbonDark = pow(waveA, 2.2);
    float ribbonHot = pow(waveA, 7.5) * (0.55 + 0.45 * waveB);
    float cornerAccent = smoothstep(0.95, 1.85, r) * pow(1.0 - abs(sin(phaseA * 0.65 + warp.x * 5.0)), 6.0);

    float outerSwirlMask = smoothstep(0.68, 1.05, r);
    float coreVoid = smoothstep(0.84, 0.58, r + warp.y * 0.12);

    vec3 pitchBlack = vec3(0.015, 0.006, 0.004);
    vec3 darkMahogany = vec3(0.24, 0.075, 0.018);
    vec3 moltenAmber = vec3(0.76, 0.35, 0.05);
    vec3 liquidGold = vec3(1.0, 0.84, 0.38);

    vec3 col = pitchBlack;
    col = mix(col, darkMahogany, ribbonDark * outerSwirlMask * 0.82);
    col += moltenAmber * (ribbonHot * 0.88 + cornerAccent * 0.72) * outerSwirlMask * (0.85 + 0.25 * bass);
    col += liquidGold * (pow(waveA, 14.0) * 0.85 + cornerAccent * 0.65) * outerSwirlMask * (0.80 + 0.30 * bass);
    col = mix(col, pitchBlack, coreVoid);



    vec2 lightPos = vec2(0.5, 0.5) - tilt * 0.45;
    float sheen = exp(-dot(uv - lightPos, uv - lightPos) * 5.2) * (0.06 + 0.22 * clamp(length(tilt), 0.0, 1.2));
    col += vec3(1.0, 0.86, 0.58) * sheen;

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0) * qt_Opacity;
}
