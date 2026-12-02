// GLSL for the five kinds of thing on screen: cartoon characters, the realistic
// woodland, the forest floor, the sky, and flat sprites (particles and ground marks).

const NOISE = `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
             mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s;
}
`;

// ---------------------------------------------------------------- characters

export const TOON_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aBone;
layout(location=4) in vec3 aOutlineNormal;
layout(location=5) in float aGlow;
uniform mat4 uVP;
uniform mat4 uBones[12];
uniform float uOutline;
uniform vec3 uCam;
out vec3 vNormal;
out vec3 vColor;
out vec3 vWorld;
out float vGlow;
void main() {
  mat4 B = uBones[int(aBone + 0.5)];
  vec4 wp = B * vec4(aPos, 1.0);
  if (uOutline > 0.0) {
    vec3 on = normalize(mat3(B) * aOutlineNormal);
    float d = distance(wp.xyz, uCam);
    wp.xyz += on * uOutline * clamp(d * 0.07, 0.55, 3.2);
  }
  vNormal = mat3(B) * aNormal;
  vColor = aColor;
  vWorld = wp.xyz;
  vGlow = aGlow;
  gl_Position = uVP * wp;
}`;

export const TOON_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
in vec3 vWorld;
in float vGlow;
uniform vec3 uCam;
uniform vec3 uLightDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uOutline;
uniform vec3 uTint;
uniform float uFlash;
uniform float uAlpha;
uniform vec3 uShade;
out vec4 outColor;
void main() {
  vec3 col;
  float fogAmount = 0.8;
  if (uOutline > 0.0) {
    col = vec3(0.09, 0.06, 0.12);
  } else {
    vec3 n = normalize(vNormal);
    float d = dot(n, uLightDir) * 0.5 + 0.5;
    // Two hard steps of light, like a cartoon cel.
    float band = smoothstep(0.40, 0.44, d) * 0.6 + smoothstep(0.74, 0.78, d) * 0.4;
    vec3 base = vColor * uTint;
    vec3 lit = base * mix(uShade, vec3(1.0), band);
    vec3 v = normalize(uCam - vWorld);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    lit += rim * 0.10;
    col = mix(lit, base * 1.15, vGlow);
    col = mix(col, vec3(1.0), uFlash);
    fogAmount *= 1.0 - vGlow * 0.85;
  }
  float dist = distance(uCam, vWorld);
  float f = (1.0 - exp(-dist * uFogDensity)) * fogAmount;
  col = mix(col, uFogColor, f);
  outColor = vec4(col, uAlpha);
}`;

// ------------------------------------------------------------------ woodland

export const ENV_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aMaterial;
layout(location=5) in float aGlow;
layout(location=6) in mat4 aModel;
layout(location=10) in vec4 aTint;
uniform mat4 uVP;
uniform float uTime;
out vec3 vNormal;
out vec3 vColor;
out vec3 vWorld;
out vec3 vLocal;
out float vMaterial;
out float vGlow;
void main() {
  vec4 wp = aModel * vec4(aPos, 1.0);
  // Leaves and needles sway a little, more so higher up.
  if (aMaterial > 0.5 && aMaterial < 1.5) {
    float sway = sin(uTime * 0.9 + wp.x * 0.35 + wp.z * 0.27) * 0.035 * aPos.y;
    wp.x += sway;
    wp.z += sway * 0.6;
  }
  vNormal = mat3(aModel) * aNormal;
  vColor = aColor * aTint.rgb;
  vWorld = wp.xyz;
  vLocal = aPos;
  vMaterial = aMaterial;
  vGlow = aGlow * aTint.a;
  gl_Position = uVP * wp;
}`;

export const ENV_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
in vec3 vWorld;
in vec3 vLocal;
in float vMaterial;
in float vGlow;
uniform vec3 uCam;
uniform vec3 uLightDir;
uniform vec3 uMoonColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform vec3 uGlowColor;
uniform vec2 uHome;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uTopColor;   // what settles on top of things: moss, snow, or ash
uniform float uTopAmount;
uniform float uTopAll;    // 0: stones only. 1: everything, as snow does
out vec4 outColor;
${NOISE}
void main() {
  vec3 n = normalize(vNormal);
  float grain;
  if (vMaterial < 0.5) {
    // Bark: long streaks running up the trunk.
    grain = fbm(vec2((vLocal.x + vLocal.z) * 5.0, vLocal.y * 0.9)) * 0.7 + vnoise(vLocal.xy * 14.0) * 0.3;
  } else if (vMaterial < 1.5) {
    // Leaves and needles: fine clumps.
    grain = fbm(vWorld.xz * 2.2 + vWorld.y * 1.7) * 0.6 + vnoise(vWorld.xy * 9.0 + vWorld.z * 7.0) * 0.4;
  } else {
    // Stone: blotches and speckle.
    grain = fbm(vLocal.xy * 2.4 + vLocal.z * 1.9) * 0.75 + vnoise(vLocal.xz * 22.0) * 0.25;
  }
  vec3 albedo = vColor * (0.55 + 0.9 * grain);
  if (vMaterial > 1.5 || uTopAll > 0.5) {
    // Moss grows in patches on the tops of stones. Snow lies on everything.
    float patches = mix(smoothstep(0.45, 0.7, fbm(vWorld.xz * 1.3)), 1.0, uTopAll);
    float top = smoothstep(0.35 - 0.3 * uTopAll, 0.8 - 0.3 * uTopAll, n.y) * patches;
    albedo = mix(albedo, uTopColor * (0.85 + 0.3 * grain), top * uTopAmount * (1.0 - vGlow));
  }
  float diff = max(dot(n, uLightDir), 0.0);
  vec3 light = uMoonColor * diff + mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5);
  vec3 toGlow = vec3(uHome.x, 1.6, uHome.y) - vWorld;
  float gd = length(toGlow);
  light += uGlowColor * max(dot(n, toGlow / gd), 0.0) / (1.0 + gd * gd * 0.02);
  vec3 col = albedo * light;
  col = mix(col, vColor * 1.25, vGlow);
  float dist = distance(uCam, vWorld);
  float f = 1.0 - exp(-dist * uFogDensity);
  col = mix(col, uFogColor, f * (1.0 - vGlow * 0.6));
  outColor = vec4(col, 1.0);
}`;

// -------------------------------------------------------------- forest floor

export const GROUND_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
uniform mat4 uVP;
out vec3 vWorld;
void main() {
  vWorld = vec3(aCorner.x * 400.0, 0.0, aCorner.y * 400.0);
  gl_Position = uVP * vec4(vWorld, 1.0);
}`;

export const GROUND_FS = `#version 300 es
precision highp float;
in vec3 vWorld;
uniform vec3 uCam;
uniform vec3 uLightDir;
uniform vec3 uMoonColor;
uniform vec3 uAmbSky;
uniform vec3 uGlowColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uArena;
uniform vec2 uHome;        // where the unicorn stands
uniform float uTime;
uniform vec3 uSoil;
uniform vec3 uMoss;
uniform vec3 uGrass;
uniform vec3 uLeaf;
uniform float uLitter;     // fallen leaves and pebbles
uniform float uCrack;      // dry, cracked earth
uniform vec3 uCrackColor;
uniform float uCrackGlow;  // above 0, the cracks glow like lava
uniform float uSparkle;    // glints in snow
out vec4 outColor;
${NOISE}
// How far a point is from the nearest edge of a cobbled pattern. Small along the cracks.
float cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hash21(i + g), hash21(i + g + 57.0));
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return d2 - d1;
}
void main() {
  vec2 p = vWorld.xz;
  float r = length(p);
  float dist = distance(uCam, vWorld);
  float big = fbm(p * 0.09);
  float mid = fbm(p * 0.55 + 9.0);
  // Fine detail fades with distance so the far ground does not shimmer.
  float lod = exp(-dist * 0.045);
  float fine = mix(0.5, vnoise(p * 7.0), lod);
  float blades = mix(0.5, vnoise(p * vec2(31.0, 23.0)), lod * lod);

  vec3 soil = uSoil;
  vec3 moss = uMoss;
  vec3 grass = uGrass;
  vec3 leaf = uLeaf;
  vec3 col = mix(soil, moss, smoothstep(0.32, 0.6, big));
  float clearing = smoothstep(uArena + 6.0, uArena - 10.0, r);
  col = mix(col, grass, clearing * smoothstep(0.3, 0.62, mid) * 0.85);
  col = mix(col, leaf, smoothstep(0.62, 0.8, fbm(p * 1.7 + 31.0)) * 0.55);
  // A trampled patch of earth where the unicorn stands.
  float hr = length(p - uHome);
  col = mix(col, soil * 1.15, smoothstep(5.5, 2.0, hr + (mid - 0.5) * 3.0) * 0.8);
  col *= 0.62 + 0.5 * fine + 0.28 * blades;
  // Close up: streaks of grass, fallen leaves, and pebbles.
  float near = exp(-dist * 0.09);
  float streak = vnoise(p * 34.0) * 0.6 + vnoise(p * 71.0 + 5.0) * 0.4;
  float grassy = smoothstep(0.25, 0.6, mid) * clearing;
  col *= 1.0 + (streak - 0.5) * 0.7 * near * (0.4 + grassy);
  float litter = smoothstep(0.71, 0.77, vnoise(p * 31.0 + 3.0)) * near;
  vec3 litterColor = mix(vec3(0.40, 0.25, 0.10), vec3(0.46, 0.37, 0.14), vnoise(p * 4.0 + 20.0));
  col = mix(col, litterColor, litter * 0.45 * uLitter);
  float pebble = smoothstep(0.86, 0.89, vnoise(p * 17.0 + 11.0)) * near;
  col = mix(col, vec3(0.40, 0.39, 0.44), pebble * 0.6 * uLitter);

  // Cracks. They widen with distance, then fade, so they never shimmer.
  float crack = 0.0;
  if (uCrack > 0.0) {
    float c = cells(p * 0.42 + (mid - 0.5) * 0.6);
    crack = (1.0 - smoothstep(0.0, 0.035 + dist * 0.0022, c)) * exp(-dist * 0.018) * uCrack;
    crack *= 1.0 - smoothstep(5.5, 2.5, hr) * 0.7;
    col = mix(col, uCrackColor, crack * (1.0 - step(0.001, uCrackGlow)));
  }
  col += uSparkle * step(0.965, vnoise(p * 46.0 + floor(uTime * 3.0) * 0.37)) * near * 0.9;

  // Fake bumps from the slope of the noise, lit by the moon.
  float e = 0.35;
  float hx = fbm((p + vec2(e, 0.0)) * 0.55 + 9.0) - mid;
  float hz = fbm((p + vec2(0.0, e)) * 0.55 + 9.0) - mid;
  vec3 n = normalize(vec3(-hx * 2.2, 1.0, -hz * 2.2));
  float diff = max(dot(n, uLightDir), 0.0);
  vec3 light = uMoonColor * diff + uAmbSky;
  vec3 toGlow = vec3(uHome.x, 1.6, uHome.y) - vWorld;
  float gd = length(toGlow);
  light += uGlowColor * 1.4 * max(dot(n, toGlow / gd), 0.0) / (1.0 + gd * gd * 0.02);
  // The forest beyond the clearing lies in deeper shade.
  light *= mix(0.55, 1.0, clearing);
  col *= light;
  // Lava glows by itself, and pulses slowly.
  col = mix(col, uCrackColor * (0.8 + 0.25 * sin(uTime * 1.3 + big * 12.0)), crack * step(0.001, uCrackGlow));

  float f = 1.0 - exp(-dist * uFogDensity);
  col = mix(col, uFogColor, f);
  outColor = vec4(col, 1.0);
}`;

// ----------------------------------------------------------------------- sky

export const SKY_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
out vec2 vNdc;
void main() {
  vNdc = aCorner;
  gl_Position = vec4(aCorner, 0.9999, 1.0);
}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform float uTanHalf;
uniform float uAspect;
uniform float uTime;
uniform float uDawn;
uniform vec3 uMoonDir;
uniform vec3 uFogColor;
uniform vec3 uZenith;
uniform vec3 uMiddle;
uniform vec3 uHorizon;
uniform float uStars;
uniform vec3 uOrbColor;    // the moon, or the sun
uniform float uOrbSize;
uniform vec3 uOrbGlow;
uniform float uOrbSeas;    // the dark patches on the moon
uniform vec3 uCloudDark;
uniform vec3 uCloudLit;
uniform float uCloudCover;
uniform float uRainbow;
uniform float uAurora;
uniform float uRidge;      // what stands on the horizon: 0 trees, 1 mesas, 2 mountains, 3 a volcano
uniform vec3 uRidgeColor;
out vec4 outColor;
${NOISE}
vec3 spectrum(float t) {
  // 0 is violet, on the inside of the bow. 1 is red, on the outside.
  float h = 0.78 * (1.0 - t);
  return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
}
float treeline(float a, float n, float seed) {
  float x = a * n;
  float c = floor(x);
  float t = 1.0 - abs(fract(x) - 0.5) * 2.0;
  return (0.35 + 0.65 * hash21(vec2(c, seed))) * pow(t, 0.75);
}
float bow(vec3 d, vec3 axis, float inner, float width, out float t) {
  float ang = degrees(acos(clamp(dot(d, axis), -1.0, 1.0)));
  t = (ang - inner) / width;
  return smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.8, t);
}
void main() {
  vec3 d = normalize(uFwd + vNdc.x * uAspect * uTanHalf * uRight + vNdc.y * uTanHalf * uUp);
  float h = d.y;

  vec3 col = mix(uHorizon, uMiddle, smoothstep(0.0, 0.3, h));
  col = mix(col, uZenith, smoothstep(0.2, 0.9, h));

  float md = dot(d, uMoonDir);
  col += uOrbGlow * pow(max(md, 0.0), 20.0) * 0.4 * (1.0 - uDawn * 0.7);

  // Stars.
  vec3 sp = d * 95.0;
  vec3 ip = floor(sp);
  float sh = fract(sin(dot(ip, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float star = step(0.9962, sh) * smoothstep(0.5, 0.08, length(fract(sp) - 0.5));
  star *= 0.6 + 0.4 * sin(uTime * 2.5 + sh * 90.0);
  col += star * smoothstep(0.04, 0.4, h) * vec3(0.9, 0.95, 1.0) * (1.0 - uDawn) * uStars;

  // Northern lights: tall, slow curtains of green and violet.
  if (uAurora > 0.0 && h > 0.04) {
    vec2 auv = d.xz / (h + 0.3);
    float band = fbm(vec2(auv.x * 1.1 + uTime * 0.015, auv.y * 0.45 - uTime * 0.008));
    float curtain = smoothstep(0.42, 0.7, band) * smoothstep(0.04, 0.28, h) * smoothstep(1.0, 0.45, h);
    float rays = 0.55 + 0.45 * vnoise(vec2(auv.x * 13.0 + auv.y * 2.0 + uTime * 0.08, 1.0));
    vec3 ac = mix(vec3(0.15, 1.0, 0.55), vec3(0.62, 0.3, 1.0), smoothstep(0.15, 0.65, h));
    col += ac * curtain * rays * 0.55 * uAurora * (1.0 - uDawn);
  }

  // The moon, with soft seas and a darker edge. In some places it is a low sun.
  float mr = uOrbSize;
  float ang = acos(clamp(md, -1.0, 1.0));
  if (ang < mr * 1.2) {
    vec3 mx = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
    vec3 my = cross(mx, uMoonDir);
    vec2 muv = vec2(dot(d, mx), dot(d, my)) / mr;
    float seas = smoothstep(0.5, 0.72, fbm(muv * 2.1 + 3.0));
    float limb = sqrt(max(1.0 - dot(muv, muv), 0.0));
    vec3 mc = uOrbColor * (0.9 + 0.1 * fbm(muv * 6.0)) * (1.0 - 0.28 * seas * uOrbSeas) * (0.6 + 0.4 * limb);
    col = mix(col, mc, smoothstep(mr, mr * 0.94, ang));
  }

  // Drifting clouds, silver where the moon is behind them.
  if (h > 0.0) {
    vec2 cuv = d.xz / (h + 0.14) * 0.85 + vec2(uTime * 0.012, uTime * 0.004);
    float c = fbm(cuv * 1.25);
    float cover = smoothstep(0.8 - 0.3 * uCloudCover, 1.1 - 0.3 * uCloudCover, c) * smoothstep(0.02, 0.28, h);
    float lit = pow(max(md, 0.0), 5.0);
    vec3 cc = mix(uCloudDark, uCloudLit, lit * 0.75 + 0.1 * c);
    cc = mix(cc, vec3(1.0, 0.8, 0.7), uDawn * 0.7);
    col = mix(col, cc, cover * 0.85);
  }

  // Rainbows. A bright double bow opposite the moon, and a fainter one off to the side.
  float lift = smoothstep(-0.02, 0.16, h);
  float t1, t2, t3;
  vec3 axis = normalize(vec3(-uMoonDir.x, -0.30, -uMoonDir.z));
  float b1 = bow(d, axis, 39.0, 4.0, t1);
  float b2 = bow(d, axis, 50.0, 5.0, t2);
  lift *= uRainbow;
  col += spectrum(clamp(t1, 0.0, 1.0)) * b1 * 0.62 * lift;
  col += spectrum(1.0 - clamp(t2, 0.0, 1.0)) * b2 * 0.24 * lift;
  col += vec3(0.05, 0.05, 0.07) * step(t1, 0.0) * lift;
  vec3 axis2 = normalize(vec3(uMoonDir.z, -0.52, -uMoonDir.x));
  float b3 = bow(d, axis2, 40.0, 3.2, t3);
  col += spectrum(clamp(t3, 0.0, 1.0)) * b3 * 0.34 * lift;

  // What stands on the horizon, sinking into the mist. "around" goes once round the compass
  // with no seam, so the shapes join up behind you.
  float a = atan(d.x, d.z) / 6.2831853;
  vec2 around = normalize(d.xz + vec2(1e-5, 0.0));
  float h1, h2;
  vec3 far1 = mix(uFogColor, uRidgeColor, 0.38);
  vec3 far2 = mix(uFogColor, uRidgeColor * 0.7, 0.62);
  if (uRidge < 0.5) {
    // Far tree lines.
    h1 = 0.05 + 0.075 * treeline(a, 230.0, 1.0) + 0.02 * vnoise(vec2(a * 60.0, 3.0));
    h2 = 0.02 + 0.055 * treeline(a, 380.0, 2.0);
  } else if (uRidge < 1.5) {
    // Flat-topped mesas.
    float m1 = vnoise(around * 6.0 + 3.0);
    float m2 = vnoise(around * 9.0 + 21.0);
    h1 = 0.035 + 0.13 * smoothstep(0.5, 0.56, m1) * (0.45 + 0.55 * vnoise(around * 2.2 + 9.0)) + 0.012 * vnoise(around * 48.0);
    h2 = 0.02 + 0.06 * smoothstep(0.46, 0.54, m2) + 0.01 * vnoise(around * 70.0 + 5.0);
  } else {
    // Jagged peaks.
    float m1 = fbm(around * 3.2 + 5.0);
    float m2 = fbm(around * 6.5 + 40.0);
    h1 = 0.05 + 0.34 * pow(m1, 1.6) + 0.03 * abs(vnoise(around * 26.0) - 0.5);
    h2 = 0.03 + 0.14 * pow(m2, 1.3) + 0.02 * abs(vnoise(around * 44.0 + 7.0) - 0.5);
    if (uRidge < 2.5) {
      // Snow on the heights.
      far1 = mix(far1, mix(uFogColor, vec3(0.9, 0.94, 1.0), 0.75), smoothstep(0.14, 0.2, h + 0.03 * vnoise(around * 30.0)));
    } else {
      // One great cone with fire in its mouth.
      vec2 vdir = normalize(vec2(0.55, -0.83));
      float da = acos(clamp(dot(around, vdir), -1.0, 1.0));
      float cone = min(0.36 - da * 0.62, 0.27 + 0.012 * vnoise(around * 60.0));
      h1 = max(h1 * 0.45, cone);
      float mouth = smoothstep(0.2, 0.0, da) * smoothstep(0.22, 0.27, h) * smoothstep(0.75, 0.27, h);
      float plume = fbm(vec2(da * 9.0, h * 5.0 - uTime * 0.05));
      col = mix(col, vec3(0.16, 0.1, 0.11), mouth * smoothstep(0.35, 0.7, plume) * 0.8);
      col += vec3(1.0, 0.36, 0.08) * smoothstep(0.16, 0.0, da) * smoothstep(0.42, 0.27, h) * step(0.265, h) * 0.75 * (0.8 + 0.2 * sin(uTime * 2.0));
      // Lava runs down its side.
      float run = smoothstep(0.012, 0.0, abs(da - 0.05 - (0.27 - h) * 0.5 + 0.02 * vnoise(vec2(h * 40.0, 2.0))));
      far1 = mix(far1, vec3(1.0, 0.42, 0.1), run * step(da, 0.3) * smoothstep(0.3, 0.26, h) * smoothstep(0.02, 0.1, h));
    }
  }
  col = mix(col, far1, smoothstep(h1, h1 - 0.006, h));
  col = mix(col, far2, smoothstep(h2, h2 - 0.005, h));
  col = mix(col, uFogColor, smoothstep(0.09, -0.03, h) * 0.85);
  if (h < -0.03) col = uFogColor;
  outColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------- sprites

export const PARTICLE_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPosSize;
layout(location=2) in vec4 aColor;
uniform mat4 uVP;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uCam;
out vec2 vUv;
out vec4 vColor;
void main() {
  vUv = aCorner;
  vColor = aColor;
  // Fade out anything about to fill the screen.
  vColor.a *= smoothstep(0.8, 3.5, distance(aPosSize.xyz, uCam));
  vec3 wp = aPosSize.xyz + (uRight * aCorner.x + uUp * aCorner.y) * aPosSize.w;
  gl_Position = uVP * vec4(wp, 1.0);
}`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
out vec4 outColor;
void main() {
  float r = length(vUv);
  float a = smoothstep(1.0, 0.25, r);
  outColor = vec4(vColor.rgb, vColor.a * a);
}`;

export const DECAL_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPlace;
layout(location=2) in vec4 aColor;
uniform mat4 uVP;
out vec2 vUv;
out vec4 vColor;
out float vMode;
out vec3 vWorld;
void main() {
  vUv = aCorner;
  vColor = aColor;
  vMode = aPlace.w;
  vWorld = vec3(aPlace.x + aCorner.x * aPlace.z, 0.04, aPlace.y + aCorner.y * aPlace.z);
  gl_Position = uVP * vec4(vWorld, 1.0);
}`;

export const DECAL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
in float vMode;
in vec3 vWorld;
uniform vec3 uCam;
uniform float uFogDensity;
out vec4 outColor;
void main() {
  float r = length(vUv);
  float a;
  if (vMode < 0.5) {
    a = smoothstep(1.0, 0.35, r);            // soft blob shadow
  } else if (vMode < 1.5) {
    a = smoothstep(0.045, 0.0, abs(r - 0.95)) + 0.10 * step(r, 0.95);  // ring with a faint fill
  } else {
    a = smoothstep(1.0, 0.9, r);             // a solid patch: tar, or ice
  }
  float fog = exp(-distance(uCam, vWorld) * uFogDensity);
  outColor = vec4(vColor.rgb, vColor.a * a * fog);
}`;
