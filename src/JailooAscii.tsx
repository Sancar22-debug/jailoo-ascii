"use client";

import React, { useEffect, useRef } from "react";

export interface JailooAsciiProps {
  onEnter: () => void;
  onRevealStart?: () => void;
}

// ── Shared Fullscreen Triangle Vertex Shader (WebGL2) ─────────────────────────
const VERT_SRC = `#version 300 es
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

// ── Pass 1: Wide Far-Shot Photographic Tian Shan Scene with 8-Layer 3D Depth ──
const SCENE_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;      // smoothed 0..1 mouse X, Y
uniform float uHdrEncode; // 0.0 = float FBO (raw linear HDR), 1.0 = RGBA8 fallback (div 4)

const float PI       = 3.14159265359;
const float DAY_LOOP = 44.0; // Seamless 24-hour alpine cycle

// ── Fast Procedural Noise & Hashing ───────────────────────────────────────────
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

const mat2 M2 = mat2(0.80, -0.60, 0.60, 0.80);

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = M2 * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float fbm3(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = M2 * p * 2.05 + vec2(13.7, 29.3);
    a *= 0.5;
  }
  return v;
}

float ridgedFbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  float w = 1.0;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    n = n * n * w;
    w = clamp(n * 1.85, 0.12, 1.0);
    v += n * a;
    p = M2 * p * 2.13 + vec2(7.3, 19.1);
    a *= 0.49;
  }
  return v;
}

// ── Full 24-Hour Alpine Lighting (Deep Minimalistic Night + Vivid Crisp Day) ──
struct LightEnv {
  vec3 skyTop;
  vec3 skyMid;
  vec3 skyHor;
  vec3 lightCol;
  vec3 lightDir;
  vec2 sunUv;
  vec2 moonUv;
  float sunVis;
  float moonVis;
  float starVis;
  float birdVis;
  float hearthGlow;
  float nightAmt;
  float sunsetAmt;
  vec3 cloudHi;
  vec3 cloudLo;
  vec3 snowSun;
  vec3 snowShd;
  vec3 rockSun;
  vec3 rockShd;
  vec3 hazeCol;
  vec3 hillSun;
  vec3 hillShd;
  vec3 grassSun;
  vec3 grassShd;
  vec3 waterDeep;
  vec3 waterTurq;
};

float phaseBand(float c, float a, float b, float e0, float e1) {
  return smoothstep(a, b, c) * (1.0 - smoothstep(e0, e1, c));
}

LightEnv getLightEnv(float t) {
  float cyc = fract(t / DAY_LOOP);

  float wSunset = phaseBand(cyc, 0.22, 0.37, 0.44, 0.54);
  float wNight  = phaseBand(cyc, 0.43, 0.55, 0.74, 0.85);
  float wDawn   = phaseBand(cyc, 0.75, 0.86, 0.92, 1.00);
  float wDay    = clamp(1.0 - wSunset - wNight - wDawn, 0.0, 1.0);
  float normW   = max(wDay + wSunset + wNight + wDawn, 1e-4);
  wDay /= normW; wSunset /= normW; wNight /= normW; wDawn /= normW;

  LightEnv e;
  e.nightAmt   = wNight;
  e.sunsetAmt  = clamp(wSunset + wDawn * 0.62, 0.0, 1.0);
  e.starVis    = smoothstep(0.41, 0.56, cyc) * (1.0 - smoothstep(0.74, 0.88, cyc));
  e.moonVis    = smoothstep(0.46, 0.57, cyc) * (1.0 - smoothstep(0.75, 0.86, cyc));
  e.sunVis     = clamp(1.0 - smoothstep(0.38, 0.48, cyc) + smoothstep(0.78, 0.90, cyc), 0.0, 1.0);
  e.birdVis    = clamp(1.0 - smoothstep(0.36, 0.46, cyc) + smoothstep(0.80, 0.91, cyc), 0.0, 1.0);
  e.hearthGlow = smoothstep(0.34, 0.49, cyc) * (1.0 - smoothstep(0.78, 0.91, cyc));

  float dayArc = cyc < 0.5 ? (cyc / 0.46) : ((cyc - 0.78) / 0.46 - 0.5);
  e.sunUv  = vec2(0.19 + clamp(dayArc, -0.2, 1.0) * 0.24, 0.87 - clamp(dayArc, 0.0, 1.0) * 0.30);
  float nightArc = clamp((cyc - 0.45) / 0.40, 0.0, 1.0);
  e.moonUv = vec2(0.81 - nightArc * 0.16, 0.76 + sin(nightArc * PI) * 0.11);

  vec3 sunDir  = normalize(vec3(-0.78 + 0.16 * wSunset, 0.42 - 0.18 * wSunset, 0.46));
  vec3 moonDir = normalize(vec3( 0.68, 0.46, 0.56));
  e.lightDir   = normalize(mix(sunDir, moonDir, smoothstep(0.35, 0.75, wNight)));

  // Vivid photographic day + ultra-deep minimalistic strong obsidian-indigo night!
  e.skyTop = wDay    * vec3(0.012, 0.19, 0.48)
           + wSunset * vec3(0.048, 0.080, 0.26)
           + wNight  * vec3(0.001, 0.003, 0.013)
           + wDawn   * vec3(0.048, 0.105, 0.33);

  e.skyMid = wDay    * vec3(0.044, 0.36, 0.68)
           + wSunset * vec3(0.36,  0.20, 0.33)
           + wNight  * vec3(0.003, 0.010, 0.035)
           + wDawn   * vec3(0.24,  0.24, 0.45);

  e.skyHor = wDay    * vec3(0.22,  0.58, 0.80)
           + wSunset * vec3(1.12,  0.42, 0.19)
           + wNight  * vec3(0.011, 0.030, 0.075)
           + wDawn   * vec3(0.80,  0.46, 0.42);

  e.lightCol = wDay    * vec3(2.35, 2.25, 2.02)
             + wSunset * vec3(3.15, 1.48, 0.68)
             + wNight  * vec3(0.76, 0.96, 1.35)
             + wDawn   * vec3(2.22, 1.52, 1.24);

  e.cloudHi = wDay    * vec3(1.40, 1.44, 1.48)
            + wSunset * vec3(1.88, 0.88, 0.50)
            + wNight  * vec3(0.025,0.045,0.092)
            + wDawn   * vec3(1.40, 0.98, 0.88);

  e.cloudLo = wDay    * vec3(0.24, 0.42, 0.62)
            + wSunset * vec3(0.28, 0.14, 0.24)
            + wNight  * vec3(0.004,0.010,0.025)
            + wDawn   * vec3(0.24, 0.20, 0.36);

  e.snowSun = wDay    * vec3(1.48, 1.54, 1.62)
            + wSunset * vec3(1.88, 1.00, 0.70)
            + wNight  * vec3(0.28, 0.44, 0.72)
            + wDawn   * vec3(1.40, 1.08, 1.04);

  e.snowShd = wDay    * vec3(0.11, 0.24, 0.44)
            + wSunset * vec3(0.11, 0.12, 0.29)
            + wNight  * vec3(0.007,0.018,0.050)
            + wDawn   * vec3(0.11, 0.17, 0.34);

  e.rockSun = wDay    * vec3(0.18, 0.23, 0.29)
            + wSunset * vec3(0.32, 0.18, 0.19)
            + wNight  * vec3(0.032,0.054,0.100)
            + wDawn   * vec3(0.22, 0.19, 0.24);

  e.rockShd = wDay    * vec3(0.032,0.074,0.16)
            + wSunset * vec3(0.040,0.038,0.11)
            + wNight  * vec3(0.003,0.007,0.022)
            + wDawn   * vec3(0.040,0.052,0.12);

  e.hazeCol = wDay    * vec3(0.19, 0.45, 0.66)
            + wSunset * vec3(0.54, 0.28, 0.30)
            + wNight  * vec3(0.010,0.025,0.062)
            + wDawn   * vec3(0.45, 0.36, 0.46);

  e.hillSun = wDay    * vec3(0.30, 0.33, 0.085)
            + wSunset * vec3(0.42, 0.22, 0.060)
            + wNight  * vec3(0.015,0.032,0.048)
            + wDawn   * vec3(0.27, 0.23, 0.105);

  e.hillShd = wDay    * vec3(0.050,0.092,0.048)
            + wSunset * vec3(0.055,0.048,0.054)
            + wNight  * vec3(0.003,0.008,0.018)
            + wDawn   * vec3(0.045,0.058,0.062);

  e.grassSun = wDay    * vec3(0.28, 0.36, 0.048)
             + wSunset * vec3(0.40, 0.22, 0.036)
             + wNight  * vec3(0.012,0.032,0.034)
             + wDawn   * vec3(0.24, 0.24, 0.072);

  e.grassShd = wDay    * vec3(0.035,0.084,0.016)
             + wSunset * vec3(0.038,0.044,0.020)
             + wNight  * vec3(0.002,0.008,0.013)
             + wDawn   * vec3(0.030,0.052,0.028);

  e.waterDeep = wDay    * vec3(0.007,0.17, 0.29)
              + wSunset * vec3(0.020,0.072,0.16)
              + wNight  * vec3(0.001,0.007,0.025)
              + wDawn   * vec3(0.020,0.10, 0.21);

  e.waterTurq = wDay    * vec3(0.018,0.36, 0.48)
              + wSunset * vec3(0.078,0.165,0.245)
              + wNight  * vec3(0.003,0.020,0.052)
              + wDawn   * vec3(0.052,0.21, 0.33);

  return e;
}

// ── Wide Scenic Far-View Terrain Curves (Grand Alpine Photography Scale!) ────
float farShoreY(float x) {
  return 0.464 + 0.003 * sin(x * 7.0 + 0.5) + 0.002 * smoothstep(0.35, 0.65, x);
}

float spitTopY(float x) {
  // Distant curving grassy shoreline peninsula (classic wide alpine photograph proportion!)
  float leftMeadow = 0.048 * (1.0 - smoothstep(0.20, 0.52, x));
  float rightSlope = -0.014 * smoothstep(0.44, 0.98, x);
  float curve = 0.005 * sin(x * 7.5 + 0.6) + 0.0025 * sin(x * 18.0 - 0.5);
  return 0.342 + leftMeadow + rightSlope + curve;
}

float spitBotY(float x) {
  float slightDip = -0.009 * smoothstep(0.0, 0.45, x) + 0.008 * smoothstep(0.55, 1.0, x);
  float shoreWave = 0.0045 * sin(x * 9.0 - 0.8) + 0.0022 * sin(x * 22.0 + 1.1);
  return 0.304 + slightDip + shoreWave;
}

float peakPyramid(float x, float cx, float w, float h, float sharp) {
  float d = abs(x - cx) / w;
  float tri = pow(max(0.0, 1.0 - d), sharp);
  float g = exp(-d * d * 2.2);
  return h * (0.72 * tri + 0.28 * g);
}

// Layer 3: Deeper Back Snow Glacier Range (peeking behind the main Tian Shan peaks for real 3D depth!)
float backRangeSkyline(float x) {
  float h = 0.500;
  h += peakPyramid(x, 0.06,  0.14, 0.21, 1.45);
  h += peakPyramid(x, 0.24,  0.13, 0.24, 1.40);
  h += peakPyramid(x, 0.44,  0.15, 0.25, 1.38);
  h += peakPyramid(x, 0.63,  0.14, 0.25, 1.40);
  h += peakPyramid(x, 0.88,  0.16, 0.22, 1.42);
  float crag = 0.011 * (1.0 - abs(sin(x * 46.0 + 1.4))) + 0.005 * (1.0 - abs(sin(x * 108.0 - 0.3)));
  return h + crag * smoothstep(0.02, 0.12, h - 0.50);
}

// Layer 4: Main Hero Sculpted Tian Shan Snow-Capped Range (wide majestic panorama!)
float mountainSkyline(float x) {
  float h = 0.480;
  h += peakPyramid(x, 0.135, 0.125, 0.195, 1.42);
  h += peakPyramid(x, 0.215, 0.095, 0.168, 1.50);
  h += peakPyramid(x, 0.312, 0.165, 0.315, 1.38); // Grand Hero Pyramidal Peak
  h += peakPyramid(x, 0.445, 0.100, 0.135, 1.55);
  h += peakPyramid(x, 0.555, 0.132, 0.248, 1.44); // Center Glacier Peak
  h += peakPyramid(x, 0.692, 0.124, 0.236, 1.42); // Right-Center Sharp Peak
  h += peakPyramid(x, 0.812, 0.120, 0.212, 1.46); // Far-Right Peak
  h += peakPyramid(x, 0.930, 0.115, 0.178, 1.45);

  float crag =
    0.014 * (1.0 - abs(sin(x * 42.0 + 0.6))) +
    0.0075 * (1.0 - abs(sin(x * 92.0 + 2.1))) +
    0.0035 * (1.0 - abs(sin(x * 190.0 - 0.9)));
  return h + crag * smoothstep(0.02, 0.14, h - 0.48);
}

float mountainFacetH(vec2 p) {
  float topY = mountainSkyline(p.x);
  float depth = max(0.0, topY - p.y);

  float s1 = max(0.0, 1.0 - abs(p.x - (0.312 + depth * 0.18)) / (0.13 + depth * 0.22));
  float s2 = max(0.0, 1.0 - abs(p.x - (0.555 + depth * 0.10)) / (0.11 + depth * 0.18));
  float s3 = max(0.0, 1.0 - abs(p.x - (0.692 + depth * 0.12)) / (0.10 + depth * 0.16));
  float s4 = max(0.0, 1.0 - abs(p.x - (0.135 + depth * 0.10)) / (0.09 + depth * 0.14));
  float s5 = max(0.0, 1.0 - abs(p.x - (0.812 + depth * 0.08)) / (0.09 + depth * 0.14));
  float spine = max(max(max(s1 * 0.48, s2 * 0.36), max(s3 * 0.34, s4 * 0.28)), s5 * 0.28);

  vec2 wp = vec2(p.x * 19.0 + depth * 5.2, p.y * 17.0 - depth * 2.8);
  float warp = (fbm3(wp * 0.5) - 0.5) * 1.25;
  float rf = ridgedFbm(wp + vec2(warp, warp * 0.45));
  float fine = ridgedFbm(wp * 2.9 + vec2(4.2, 9.1));

  return (1.0 - clamp(depth * 2.4, 0.0, 1.0)) * 0.58 + spine * 0.88 + rf * 0.36 + fine * 0.14;
}

float leftValleyY(float x) {
  float slope = 0.625 - 0.185 * smoothstep(-0.08, 0.52, x);
  float ridge = 0.015 * exp(-pow((x - 0.33) / 0.11, 2.0));
  return slope + ridge + 0.004 * sin(x * 14.0 + 0.4);
}

float leftForeHillY(float x) {
  float slope = 0.585 - 0.175 * smoothstep(-0.08, 0.34, x);
  return slope + 0.004 * sin(x * 18.0 - 0.7);
}

float rightValleyY(float x) {
  float u = smoothstep(0.45, 1.08, x);
  float slope = 0.462 + 0.325 * pow(u, 1.24);
  return slope + 0.006 * sin(x * 11.0 - 1.4) * u;
}

float midFootSlopeY(float x) {
  float cone1 = 0.165 * pow(max(0.0, 1.0 - abs(x - 0.368) / 0.22), 1.48);
  float cone2 = 0.118 * pow(max(0.0, 1.0 - abs(x - 0.682) / 0.20), 1.42);
  return 0.464 + max(cone1, cone2) + 0.0035 * sin(x * 24.0);
}

// ── Minimalistic, Deep, Strong Starry Night Sky (Clean Stars + Slender Crescent Moon + 1 Quiet Falling Star) ─
vec3 evalNightSkyDetails(vec2 p, float t, LightEnv e) {
  vec3 addCol = vec3(0.0);

  // 1. Clean, Crisp, Delicate Pinpoint Stars (zero muddy blotches or giant cross flares!)
  if (e.starVis > 0.02 && p.y > 0.48) {
    float horizonFade = smoothstep(0.49, 0.68, p.y);

    vec2 gA = p * vec2(84.0, 48.0);
    vec2 idA = floor(gA);
    vec2 fA  = fract(gA) - 0.5;
    vec2 rA  = hash22(idA);
    if (rA.x > 0.905) {
      float d = length(fA - (rA - 0.5) * 0.62);
      float tw = 0.68 + 0.32 * sin(t * (1.8 + rA.y * 2.8) + rA.x * 120.0);
      float core = exp(-d * d * 175.0) * 2.15 * tw * e.starVis * horizonFade;
      vec3 tint = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.93, 0.82), fract(rA.y * 11.7));
      addCol += tint * core;
    }

    vec2 gB = p * vec2(170.0, 96.0);
    vec2 idB = floor(gB);
    vec2 fB  = fract(gB) - 0.5;
    vec2 rB  = hash22(idB + vec2(41.2, 19.8));
    if (rB.x > 0.93) {
      float d = length(fB - (rB - 0.5) * 0.58);
      float tw = 0.65 + 0.35 * sin(t * (2.3 + rB.y * 3.0) + rB.x * 80.0);
      addCol += vec3(0.82, 0.90, 1.0) * exp(-d * d * 210.0) * 0.95 * tw * e.starVis * horizonFade;
    }
  }

  // 2. Single Quiet, Razor-Sharp Falling Star streaking gracefully every ~6.4 seconds!
  if (e.starVis > 0.22 && p.y > 0.54) {
    float period = 6.4;
    float slot = floor((t + 2.2) / period);
    float localT = fract((t + 2.2) / period) * period;
    float dur = 0.78;
    if (localT < dur) {
      float prog = localT / dur;
      vec2 seed = hash22(vec2(slot * 17.3, slot * 7.1 + 5.3));
      vec2 startP = vec2(0.18 + seed.x * 0.64, 0.78 + seed.y * 0.16);
      float dirSign = seed.x > 0.52 ? -1.0 : 1.0;
      vec2 dir = normalize(vec2(dirSign * 0.84, -0.44));
      vec2 head = startP + dir * (prog * 0.26);
      vec2 rel = p - head;
      float along = dot(rel, dir);
      float perp  = abs(rel.x * (-dir.y) + rel.y * dir.x);
      float tailLen = 0.095 * sin(prog * PI);
      if (along <= 0.005 && along >= -tailLen && perp < 0.012) {
        float tailU = clamp(-along / max(tailLen, 1e-4), 0.0, 1.0);
        float w = mix(0.0014, 0.00022, tailU);
        float streak = exp(-pow(perp / w, 2.0)) * pow(1.0 - tailU, 2.2);
        float headPt = exp(-dot(rel, rel) * 190000.0);
        float fade = sin(prog * PI);
        addCol += (vec3(1.8, 2.2, 3.0) * streak + vec3(2.8, 3.0, 3.4) * headPt) * fade * e.starVis;
      }
    }
  }

  // 3. Minimalist Slender Silver Crescent Moon (sharp, restrained, zero big bright white blob!)
  if (e.moonVis > 0.02) {
    vec2 md = (p - e.moonUv) * vec2(1.72, 1.0);
    float dist = length(md);
    float mR = 0.026;
    // Whisper-soft silver halo
    addCol += vec3(0.22, 0.38, 0.66) * exp(-dist * 14.5) * 0.22 * e.moonVis;
    if (dist < mR * 1.15) {
      float disc = smoothstep(mR + 0.0020, mR - 0.0020, dist);
      float shadowCut = smoothstep(mR * 0.94 + 0.0022, mR * 0.94 - 0.0022, length(md - vec2(-0.010, 0.005)));
      float crescent = clamp(disc * (1.0 - shadowCut * 0.95), 0.0, 1.0);
      addCol = mix(addCol, vec3(1.85, 2.05, 2.35), crescent * e.moonVis);
    }
  }

  return addCol;
}

// ── Sky, Sun Corona, Crisp Clouds & Stars ─────────────────────────────────────
vec3 evalSky(vec2 p, float t, LightEnv e, vec2 parSky, vec2 parCloud) {
  vec2 ps = p - parSky;
  vec2 pc = p - parCloud;

  float sy = clamp((ps.y - 0.46) / 0.54, 0.0, 1.0);
  vec3 col = sy < 0.42
    ? mix(e.skyHor, e.skyMid, smoothstep(0.0, 0.42, sy))
    : mix(e.skyMid, e.skyTop, smoothstep(0.42, 1.0, sy));

  // Crisp alpine sun brilliance (Day / Sunset / Dawn)
  if (e.sunVis > 0.02) {
    vec2 sd = (ps - e.sunUv) * vec2(1.65, 1.0);
    float sunD = length(sd);
    float corona = exp(-sunD * 5.0) * 0.22 + exp(-sunD * 17.0) * 0.38;
    col += e.lightCol * corona * (0.28 + 0.20 * e.sunsetAmt) * e.sunVis;
  }

  col += evalNightSkyDetails(ps, t, e);

  // Clean drifting alpine cumulus clouds (fades away cleanly at night so night stays deep & minimalist!)
  float cloudVis = 1.0 - 0.88 * e.nightAmt;
  float cloudBand = smoothstep(0.68, 0.78, pc.y) * (1.0 - smoothstep(0.94, 1.02, pc.y));
  if (cloudBand > 0.002 && cloudVis > 0.04) {
    float drift = t * 0.010;
    vec2 cp = vec2((pc.x - drift) * 6.4, (pc.y - 0.74) * 18.0);
    float c1 = fbm4(cp);
    float c2 = fbm3(cp * 2.3 + vec2(3.4 - drift * 1.5, 1.9));
    float puffs = c1 * 0.72 + c2 * 0.28;
    float dens = smoothstep(0.57, 0.79, puffs) * cloudBand * 0.88 * cloudVis;

    float litSample = fbm3(cp + vec2(-0.18, 0.24));
    float rim = clamp(0.58 + (puffs - litSample) * 3.0 + (pc.y - 0.78) * 2.2, 0.0, 1.0);
    vec3 cloudCol = mix(e.cloudLo, e.cloudHi, smoothstep(0.20, 0.85, rim));
    if (e.sunVis > 0.02) {
      float sunD = length((pc - e.sunUv) * vec2(1.65, 1.0));
      cloudCol += e.lightCol * exp(-sunD * 3.2) * (0.16 + 0.16 * e.sunsetAmt) * rim * e.sunVis;
    }
    col = mix(col, cloudCol, dens);
  }

  return col;
}

// ── Simple Graceful Distant Alpine Birds ──────────────────────────────────────
void blendBirds(inout vec3 col, vec2 p, float t, LightEnv e) {
  if (e.birdVis < 0.02 || p.y < 0.70 || p.y > 0.96) return;

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float flock = fi < 2.0 ? 0.0 : 1.0;
    float idx = fi < 2.0 ? fi : (fi - 2.0);

    float baseX = fract(0.44 + flock * 0.30 + t * (0.021 + flock * 0.006)) * 1.24 - 0.12;
    float bx = baseX - idx * (0.032 + flock * 0.008);
    float by = 0.81 + flock * 0.068
             + sin(t * 0.40 + flock * 2.1 + idx * 0.55) * 0.020
             + (idx - 0.5) * 0.012;

    vec2 d = p - vec2(bx, by);
    if (abs(d.x) > 0.028 || abs(d.y) > 0.018) continue;

    float sc = (1.0 - idx * 0.14) * (1.0 - flock * 0.16);
    float wx = abs(d.x) / (0.016 * sc);
    if (wx < 1.0) {
      float beat = sin(t * (3.4 + fi * 0.35) + fi * 1.7);
      float wingY = sin(wx * PI) * 0.0030 * sc + beat * 0.0040 * sc * pow(wx, 1.32);
      float thick = mix(0.0018, 0.00055, wx) * sc;
      float m = smoothstep(thick, thick * 0.22, abs(d.y - wingY));
      vec3 birdCol = mix(vec3(0.022, 0.042, 0.078), vec3(0.16, 0.08, 0.06), e.sunsetAmt * 0.6);
      col = mix(col, birdCol, m * 0.88 * e.birdVis);
    }
  }
}

// ── Traditional Kyrgyz Oymo / Kochkorok Swirl Ornament ────────────────────────
float kyrgyzOrnament(float u, float v) {
  float f = fract(u);
  float sym = abs(f - 0.5) * 2.0;
  float yc  = (v - 0.5) * 2.0;
  float wave = 0.54 * sin(sym * PI * 1.65) * cos(yc * 1.15);
  float stroke = smoothstep(0.25, 0.09, min(abs(yc - wave), abs(yc + wave)));
  float curl   = length(vec2((sym - 0.52) * 1.45, abs(yc) - 0.42));
  float spirals = smoothstep(0.32, 0.14, curl) * (1.0 - smoothstep(0.16, 0.06, curl));
  float center  = smoothstep(0.42, 0.22, sym * 1.3 + abs(yc) * 0.9);
  float borders = smoothstep(0.84, 0.95, abs(yc));
  return clamp(max(max(stroke, spirals), max(center * 0.85, borders)), 0.0, 1.0);
}

// ── Authentic Detailed Kyrgyz Boz Uy (Natural Distant Photographic Scale + 3D Side-Angle Rotation!) ─
vec4 evalYurt(vec2 p, float t, LightEnv e, vec2 parSpit, vec2 mxMy) {
  // Properly scaled from afar (like a wide scenic alpine photograph!), seated on the grassy promontory!
  vec2 base = vec2(0.245, 0.362) + parSpit;
  float rx = 0.060;
  float wallH = 0.041;
  float domeH = 0.050;

  vec2 lp = p - base;
  if (lp.x < -rx * 1.25 || lp.x > rx * 1.35 || lp.y < -0.018 || lp.y > wallH + domeH + 0.075) {
    return vec4(0.0);
  }

  float dx = lp.x / rx;
  float dxC = clamp(dx, -1.0, 1.0);
  float arc = sqrt(max(0.0, 1.0 - dxC * dxC));

  // Subtle 3D pitch curvature reacting to mouse up/down!
  float pitchTilt = 1.0 - mxMy.y * 0.45;
  float botY = -arc * 0.0072 * pitchTilt;
  float wallTop = wallH - arc * 0.0065 * pitchTilt;
  float aa = 0.0012;

  // 1. Open Crimson Wooden Tunduk Crown at Peak
  float tundukBase = wallH + domeH * 0.91;
  float tundukH = 0.011;
  float tundukRx = rx * 0.24;
  float tAlpha = 0.0;
  vec3 tCol = vec3(0.0);
  if (lp.y >= tundukBase - aa && lp.y <= tundukBase + tundukH + aa && abs(lp.x) <= tundukRx + aa * 4.0) {
    float tx = lp.x / tundukRx;
    float ty = (lp.y - tundukBase) / tundukH;
    float archTop = sqrt(max(0.0, 1.0 - clamp(tx * tx, 0.0, 1.0)));
    if (ty <= archTop + 0.12 && ty >= 0.0) {
      float rim = smoothstep(0.18, 0.04, abs(ty - archTop));
      float baseRing = smoothstep(0.16, 0.03, ty);
      float spoke1 = smoothstep(0.09, 0.02, abs(fract(tx * 2.5 + 0.5) - 0.5)) * step(ty, archTop);
      float spoke2 = smoothstep(0.10, 0.02, abs(ty - archTop * 0.56)) * step(abs(tx), 0.88);
      float woodMask = clamp(max(max(rim, baseRing), max(spoke1 * 0.85, spoke2 * 0.75)), 0.0, 1.0);
      float openMask = smoothstep(archTop + 0.04, archTop - 0.04, ty) * smoothstep(1.0, 0.88, abs(tx));

      // Restrained, deeply cozy warm hearth glow peeking inside tunduk at night!
      float flicker = 0.94 + 0.06 * sin(t * 5.8);
      vec3 woodCol = mix(vec3(0.38, 0.065, 0.042), vec3(0.07, 0.020, 0.018), e.nightAmt * 0.78);
      vec3 innerCol = mix(vec3(0.018, 0.022, 0.030), vec3(1.15, 0.52, 0.11) * flicker, e.hearthGlow);
      tCol = mix(innerCol, woodCol + vec3(0.28, 0.11, 0.03) * e.hearthGlow, woodMask);
      tAlpha = max(woodMask, openMask * (0.55 + 0.45 * e.hearthGlow));
    }
  }

  // 2. Wall & Curved Bell Dome
  float maskWall = 0.0;
  float maskDome = 0.0;
  float domeU = 0.0;

  float wallRad = mix(1.02, 1.00, clamp((lp.y - botY) / max(wallTop - botY, 1e-4), 0.0, 1.0));
  if (abs(dx) <= wallRad + 0.04) {
    float sideA = smoothstep(wallRad + aa * 10.0, wallRad - aa * 8.0, abs(dx));
    float yA = smoothstep(botY - aa, botY + aa, lp.y) * smoothstep(wallTop + aa, wallTop - aa, lp.y);
    maskWall = sideA * yA;
  }

  if (lp.y >= wallTop - aa && lp.y <= wallH + domeH * 0.93 + aa) {
    domeU = clamp((lp.y - wallTop) / (domeH * 0.93), 0.0, 1.0);
    float rAtY = 0.235 + 0.765 * pow(1.0 - domeU, 0.68);
    maskDome = smoothstep(rAtY + aa * 10.0, rAtY - aa * 8.0, abs(dx))
             * smoothstep(wallTop - aa, wallTop + aa, lp.y)
             * smoothstep(wallH + domeH * 0.93 + aa, wallH + domeH * 0.93 - aa, lp.y);
  }

  float bodyAlpha = clamp(max(maskWall, maskDome), 0.0, 1.0);

  // 3. Delicate Quiet Hearth Smoke drifting gently downwind
  if (bodyAlpha < 0.002 && tAlpha < 0.002) {
    vec2 sp = lp - vec2(0.002, wallH + domeH + 0.003);
    if (sp.y > 0.0 && sp.y < 0.064 && abs(sp.x) < 0.056) {
      float su = sp.y / 0.064;
      float sway = sin(su * 6.0 - t * 1.25) * 0.0055 * su + pow(su, 1.15) * 0.024;
      float dist = abs(sp.x - sway) / (0.0045 + su * 0.015);
      float wisp = exp(-dist * dist * 2.2) * sin(su * PI) * mix(0.11, 0.075, e.nightAmt);
      float n = fbm3(vec2(sp.x * 55.0 - t * 0.35, sp.y * 55.0 - t * 0.9));
      wisp *= smoothstep(0.28, 0.78, n);
      vec3 smokeCol = mix(vec3(0.86, 0.91, 0.96), vec3(0.16, 0.22, 0.34), e.nightAmt);
      return vec4(smokeCol, wisp);
    }
    return vec4(0.0);
  }

  if (bodyAlpha < 0.002) return vec4(tCol, tAlpha);

  // 4. Subtle 3D Cylindrical Angle Rotating Gently with Mouse X
  float angle = asin(dxC) - mxMy.x * 0.16;
  vec3 N = maskDome > maskWall
    ? normalize(vec3(sin(asin(dxC)) * 0.84, 0.56 + domeU * 0.26, cos(asin(dxC)) * 0.70))
    : normalize(vec3(sin(asin(dxC)), 0.05, cos(asin(dxC))));

  float ndl = max(0.0, dot(N, e.lightDir));
  float wrapLit = clamp((dot(N, e.lightDir) + 0.26) / 1.26, 0.0, 1.0);

  float feltTex = (fbm3(vec2(angle * 10.0, lp.y * 140.0)) - 0.5) * 0.14;
  vec3 feltSun = mix(vec3(1.02, 0.94, 0.82), vec3(1.26, 0.82, 0.56), e.sunsetAmt);
  feltSun = mix(feltSun, vec3(0.20, 0.30, 0.50), e.nightAmt);
  vec3 feltShd = mix(vec3(0.15, 0.19, 0.24), vec3(0.014, 0.026, 0.060), e.nightAmt);

  vec3 col = mix(feltShd, feltSun, smoothstep(0.04, 0.88, wrapLit));
  col += feltSun * pow(ndl, 4.0) * (0.22 - 0.12 * e.nightAmt);
  col *= (0.96 + feltTex);

  vec3 darkCord = mix(vec3(0.045, 0.034, 0.026), vec3(0.005, 0.008, 0.016), e.nightAmt);
  vec3 crimson  = mix(vec3(0.54, 0.070, 0.040), vec3(0.10, 0.022, 0.018), e.nightAmt * 0.80) * (0.60 + 0.55 * wrapLit);

  // Doorway angled slightly toward the right-side 3/4 view (and orbits slightly as you move mouse X!)
  float doorAng = 0.28;
  float doorHalfAng = 0.22;

  if (maskDome > maskWall) {
    float rA = abs(fract(angle * 1.45 + domeU * 1.25 + 0.15) - 0.5);
    float rB = abs(fract(angle * 1.45 - domeU * 1.25 + 0.15) - 0.5);
    float ropeMask = smoothstep(0.036, 0.014, min(rA, rB));
    col = mix(col, darkCord, ropeMask * 0.84);
    col *= 1.0 - 0.24 * exp(-pow(domeU / 0.055, 2.0));
    if (domeU > 0.90) {
      col = mix(col, crimson, smoothstep(0.90, 0.96, domeU) * 0.85);
    }
  } else {
    float wy = clamp((lp.y - botY) / max(wallTop - botY, 1e-4), 0.0, 1.0);
    float hRope1 = smoothstep(0.025, 0.009, abs(wy - 0.42));
    float hRope2 = smoothstep(0.023, 0.009, abs(wy - 0.68));
    float vRope  = smoothstep(0.028, 0.010, abs(fract(angle * 2.4 + wy * 0.22) - 0.5));
    col = mix(col, darkCord, clamp(max(max(hRope1, hRope2), vRope * 0.8), 0.0, 1.0) * 0.82);

    if (wy > 0.78) {
      float pat = kyrgyzOrnament(angle * 3.4, (wy - 0.78) / 0.22);
      col = mix(mix(feltShd * 1.15, feltSun * 1.05, wrapLit), darkCord, pat * 0.92);
    } else if (wy > 0.73) {
      float tu = fract(angle * 15.0);
      float tassel = smoothstep(0.32, 0.14, abs(tu - 0.5)) * smoothstep(0.0, 0.6, (wy - 0.73) / 0.05);
      col = mix(col, darkCord, tassel * 0.82);
    }

    if (wy < 0.20) {
      float pat = kyrgyzOrnament(angle * 3.4 + 0.25, wy / 0.20);
      col = mix(mix(feltShd * 1.05, feltSun * 0.95, wrapLit), darkCord, pat * 0.90);
      col *= mix(0.64, 1.0, smoothstep(0.0, 0.10, wy));
    }

    float dDoor = abs(angle - doorAng);
    if (dDoor < doorHalfAng * 1.62 && wy < 0.86) {
      if (dDoor > doorHalfAng) {
        float pat = kyrgyzOrnament(wy * 4.2, (dDoor - doorHalfAng) / (doorHalfAng * 0.62));
        col = mix(mix(feltShd * 1.1, feltSun * 1.04, wrapLit), darkCord, pat * 0.92);
      } else if (wy > 0.73) {
        float rollShade = sin(((wy - 0.73) / 0.13) * PI);
        float strap = smoothstep(0.14, 0.05, abs(dDoor - doorHalfAng * 0.55));
        col = mix(mix(feltShd, feltSun, 0.35 + 0.65 * rollShade * wrapLit), darkCord, strap * 0.85);
      } else {
        float frameEdge = max(smoothstep(doorHalfAng * 0.76, doorHalfAng * 0.96, dDoor), smoothstep(0.07, 0.01, wy));
        float flicker = 0.94 + 0.06 * sin(t * 5.8) + 0.03 * sin(t * 11.2);
        float hearthCore = exp(-pow((angle - doorAng) / (doorHalfAng * 0.75), 2.0)) * (1.08 - wy * 0.70);
        vec3 dayIn = vec3(0.014, 0.012, 0.018);
        // Deep, intimate, restrained warm amber hearth glow at night (never blown-out neon!)
        vec3 nightIn = mix(vec3(0.26, 0.085, 0.015), vec3(1.48, 0.68, 0.15), clamp(hearthCore, 0.0, 1.0)) * flicker;
        col = mix(mix(dayIn, nightIn, e.hearthGlow), crimson + vec3(0.30, 0.11, 0.02) * e.hearthGlow, frameEdge);
      }
    }
  }

  if (tAlpha > 0.01 && lp.y >= tundukBase) {
    col = mix(col, tCol, tAlpha);
  }

  return vec4(col, clamp(max(bodyAlpha, tAlpha), 0.0, 1.0));
}

// ── 6-Layer Upper World Evaluator (Cohesive Subtle 3D Depth Stack!) ───────────
vec3 evalUpperWorld(vec2 p, float t, LightEnv e, vec2 mxMy, bool includeBirds) {
  vec2 parSky     = vec2(mxMy.x * 0.003, mxMy.y * 0.002);
  vec2 parCloud   = vec2(mxMy.x * 0.006, mxMy.y * 0.004);
  vec2 parBackMtn = vec2(mxMy.x * 0.010, mxMy.y * 0.006);
  vec2 parMainMtn = vec2(mxMy.x * 0.016, mxMy.y * 0.010);
  vec2 parMidFoot = vec2(mxMy.x * 0.023, mxMy.y * 0.014);
  vec2 parValley  = vec2(mxMy.x * 0.031, mxMy.y * 0.019);

  // 1. Sky + Minimalistic Stars + Crescent Moon + Falling Star + Clouds
  vec3 col = evalSky(p, t, e, parSky, parCloud);
  if (includeBirds) {
    blendBirds(col, p - parCloud, t, e);
  }

  // 2. Deeper Back Snow Glacier Range (mountain-behind-mountain 3D depth)
  vec2 pb = p - parBackMtn;
  float backTop = backRangeSkyline(pb.x);
  if (pb.y < backTop + 0.003) {
    float bMask = smoothstep(backTop + 0.0022, backTop - 0.0018, pb.y);
    float bDepth = clamp((backTop - pb.y) / 0.26, 0.0, 1.0);
    float bNoise = ridgedFbm(vec2(pb.x * 16.0, pb.y * 15.0));
    float bLit = smoothstep(0.25, 0.78, bNoise + (0.45 - pb.x) * 0.15);
    vec3 backCol = mix(e.snowShd, e.snowSun * 0.86, bLit * 0.65);
    backCol = mix(backCol, e.hazeCol, 0.48 + bDepth * 0.30);
    col = mix(col, backCol, bMask);
  }

  // 3. Main Hero Sculpted Tian Shan Snow-Capped Mountains
  vec2 pm = p - parMainMtn;
  float mtnTop = mountainSkyline(pm.x);
  if (pm.y < mtnTop + 0.003) {
    float mtnMask = smoothstep(mtnTop + 0.0020, mtnTop - 0.0016, pm.y);

    float eps = 0.0018;
    float hC = mountainFacetH(pm);
    float hX = mountainFacetH(pm + vec2(eps, 0.0));
    float hY = mountainFacetH(pm + vec2(0.0, eps));
    vec3 N = normalize(vec3((hC - hX) * 4.4, (hC - hY) * 3.8, 0.48));

    float ndl = dot(N, e.lightDir);
    float sunAmt = smoothstep(-0.12, 0.74, ndl);
    float specSnow = pow(max(0.0, ndl), 6.0);

    float depth = clamp((mtnTop - pm.y) / 0.28, 0.0, 1.0);
    float snowNoise = fbm4(pm * vec2(28.0, 32.0));
    float couloir = ridgedFbm(vec2(pm.x * 26.0 + depth * 4.0, pm.y * 22.0));
    float steepRock = smoothstep(0.32, 0.78, abs(N.x));
    float snowScore = 0.56 + sunAmt * 0.20 + (snowNoise - 0.5) * 0.34 + (couloir - 0.45) * 0.28
                    - depth * 0.58 - steepRock * 0.44;
    float snowMask = smoothstep(0.24, 0.56, snowScore);

    vec3 rockCol = mix(e.rockShd, e.rockSun, sunAmt);
    vec3 snowCol = mix(e.snowShd, e.snowSun, sunAmt) + e.lightCol * specSnow * (0.28 - 0.14 * e.nightAmt);
    vec3 mtnCol = mix(rockCol, snowCol, snowMask);

    float haze = smoothstep(0.28, 0.98, depth) * 0.34;
    mtnCol = mix(mtnCol, e.hazeCol, haze);

    col = mix(col, mtnCol, mtnMask);
  }

  // 4. Mid-Valley Conical Foothill Ridges
  vec2 pf = p - parMidFoot;
  float midY = midFootSlopeY(pf.x);
  if (pf.y < midY + 0.003) {
    float mask = smoothstep(midY + 0.0020, midY - 0.0016, pf.y);
    float d = clamp((midY - pf.y) / 0.18, 0.0, 1.0);
    float apexX = pf.x < 0.52 ? 0.368 : 0.682;
    float fan = (pf.x - apexX) / (0.14 + d * 0.55);
    float g0 = fbm4(vec2(fan * 9.0, d * 5.0));
    float g1 = fbm4(vec2(fan * 9.0 + 0.22, d * 5.0));
    float sideSun = smoothstep(0.45, -0.35, pf.x - apexX);
    float lit = clamp(0.28 + sideSun * 0.38 + (g0 - g1) * 3.8, 0.06, 0.94);
    vec3 hCol = mix(e.hillShd * 0.92, e.hillSun * 0.82, lit);
    hCol = mix(hCol, e.hazeCol * 0.78, 0.24 * (1.0 - d * 0.45));
    col = mix(col, hCol, mask);
  }

  // 5. Sweeping Left & Right Golden-Green Valley Slopes
  vec2 pv = p - parValley;
  float lY = leftValleyY(pv.x);
  if (pv.x < 0.56 && pv.y < lY + 0.003) {
    float mask = smoothstep(lY + 0.0020, lY - 0.0016, pv.y) * (1.0 - smoothstep(0.46, 0.56, pv.x));
    float d = clamp((lY - pv.y) / 0.22, 0.0, 1.0);
    vec2 fp = vec2(pv.x * 11.0 + pv.y * 7.0, pv.y * 16.0 - pv.x * 4.0);
    float warp = fbm3(fp * 0.7) * 0.9;
    float f0 = fbm4(fp + vec2(warp, -warp * 0.5));
    float f1 = fbm4(fp + vec2(warp + 0.22, -warp * 0.5 - 0.12));
    float wind = 0.07 * sin(pv.x * 19.0 - t * 1.75 + pv.y * 8.0 + f0 * 4.5);
    float lit = clamp(0.32 + (f0 - f1) * 4.2 + (1.0 - d) * 0.24 + wind, 0.06, 0.98);
    vec3 hCol = mix(e.hillShd, e.hillSun * 0.96, lit);
    col = mix(col, hCol, mask);
  }

  float lfY = leftForeHillY(pv.x);
  if (pv.x < 0.36 && pv.y < lfY + 0.003) {
    float mask = smoothstep(lfY + 0.0020, lfY - 0.0016, pv.y) * (1.0 - smoothstep(0.27, 0.36, pv.x));
    vec2 fp = vec2(pv.x * 13.0 + pv.y * 9.0, pv.y * 19.0);
    float f0 = fbm4(fp);
    float f1 = fbm4(fp + vec2(0.24, -0.09));
    float lit = clamp(0.24 + (f0 - f1) * 4.5 + pv.x * 0.52, 0.04, 0.88);
    vec3 hCol = mix(e.hillShd * 0.72, e.hillSun * 0.88, lit);
    col = mix(col, hCol, mask);
  }

  float rY = rightValleyY(pv.x);
  if (pv.x > 0.43 && pv.y < rY + 0.003) {
    float mask = smoothstep(rY + 0.0020, rY - 0.0016, pv.y) * smoothstep(0.43, 0.50, pv.x);
    float d = clamp((rY - pv.y) / 0.30, 0.0, 1.0);
    vec2 fp = vec2(pv.x * 9.5 - pv.y * 6.5, pv.y * 17.0 + pv.x * 5.0);
    float warp = fbm3(fp * 0.65) * 1.1;
    float f0 = fbm4(fp + vec2(warp, warp * 0.4));
    float f1 = fbm4(fp + vec2(warp - 0.22, warp * 0.4 + 0.14));
    float micro = vnoise(vec2(pv.x * 75.0, pv.y * 90.0)) * 0.10;
    float wind = 0.075 * sin(pv.x * 17.0 - t * 1.85 + pv.y * 9.0 + f0 * 3.8);
    float ridgeSun = clamp(0.50 + (f0 - f1) * 4.0 + (1.0 - d) * 0.22 + wind + micro - 0.05, 0.10, 1.0);
    vec3 warmGold = mix(e.hillSun, e.hillSun * vec3(1.22, 1.12, 0.84), smoothstep(0.45, 0.90, ridgeSun));
    vec3 hCol = mix(e.hillShd * 1.10, warmGold, ridgeSun);
    col = mix(col, hCol, mask);
  }

  return col;
}

// ── Distant Grassy Shoreline Peninsula Evaluator ──────────────────────────────
vec3 evalGrassSpit(vec2 p, float t, LightEnv e, vec2 parSpit) {
  vec2 ps = p - parSpit;
  float yTop = spitTopY(ps.x);
  float yBot = spitBotY(ps.x);
  float u = clamp((ps.y - yBot) / max(yTop - yBot, 0.005), 0.0, 1.0);

  vec2 gp = vec2(ps.x * 32.0, u * 14.0);
  float gMacro = fbm4(gp);
  float gFine = vnoise(vec2(ps.x * 260.0, ps.y * 200.0));
  float gust1 = sin(ps.x * 24.0 - t * 2.1 + u * 5.0 + gMacro * 4.2);
  float gust2 = sin(ps.x * 42.0 - t * 2.9 + u * 8.0);
  float breeze = 0.5 + 0.35 * gust1 + 0.15 * gust2;

  vec3 col = mix(e.grassShd, e.grassSun, smoothstep(0.12, 0.88, gMacro * 0.58 + breeze * 0.42));
  col *= (0.84 + 0.32 * gFine);
  col += e.grassSun * smoothstep(0.42, 0.96, u) * (0.22 + 0.18 * breeze);
  col *= mix(0.24, 1.0, smoothstep(0.0, 0.17, u));

  // Grounded cast shadow from the distant Boz Uy
  vec2 yBase = vec2(0.245, 0.362) + parSpit;
  float shSide = mix(0.032, -0.028, e.nightAmt);
  vec2 sdY = (p - (yBase + vec2(shSide, -0.006))) / vec2(0.082, 0.014);
  col *= 1.0 - (0.54 - 0.18 * e.nightAmt) * exp(-dot(sdY, sdY) * 1.7);

  // Restrained, intimate warm hearth firelight glow on grass in front of doorway at night!
  if (e.hearthGlow > 0.02) {
    float flicker = 0.94 + 0.06 * sin(t * 5.8);
    vec2 doorGround = yBase + vec2(0.060 * 0.24, -0.008);
    vec2 fd = (p - doorGround) / vec2(0.056, 0.020);
    float pool = exp(-dot(fd, fd) * 2.4) * e.hearthGlow * flicker;
    col += vec3(0.48, 0.21, 0.04) * pool;
  }

  return col;
}

void main() {
  // Subtle 5% overscan for clean edge-to-edge full-screen panning
  float aspect = uRes.x / max(uRes.y, 1.0);
  float refAspect = 1.72;
  vec2 p = (vUv - 0.5) * 0.95 + 0.5;
  if (aspect > refAspect) {
    float k = refAspect / aspect;
    p.y = (p.y - 0.46) * k + 0.46;
  } else {
    float k = aspect / refAspect;
    p.x = (p.x - 0.50) * k + 0.50;
  }

  vec2 mxMy = 0.5 - uMouse;
  float t = uTime;
  LightEnv e = getLightEnv(t);

  // Cohesive gentle parallax: looking left gently moves scene left with subtle 3D depth!
  vec2 parValley = vec2(mxMy.x * 0.031, mxMy.y * 0.019);
  vec2 parSpit   = vec2(mxMy.x * 0.042, mxMy.y * 0.025);
  vec2 parFront  = vec2(mxMy.x * 0.056, mxMy.y * 0.033);

  float yFar     = farShoreY(p.x - parValley.x) + parValley.y;
  float ySpitTop = spitTopY(p.x - parSpit.x) + parSpit.y;
  float ySpitBot = spitBotY(p.x - parSpit.x) + parSpit.y;

  vec3 col = vec3(0.0);

  if (p.y < ySpitBot) {
    // ── PERSPECTIVE-FORESHORTENED FOREGROUND GLASSY ALPINE LAGOON ─────────────
    float dShore = max(0.0, ySpitBot - p.y);
    float depthT = clamp(dShore / 0.34, 0.0, 1.0);
    vec2 parWater = mix(parSpit, parFront, depthT);
    float wx = p.x - (parWater.x - parSpit.x);

    float w1 = sin(dShore * 145.0 - t * 1.30 + wx * 14.0);
    float w2 = sin(dShore * 270.0 + t * 0.95 - wx * 23.0);
    float wN = fbm3(vec2(wx * 14.0 - t * 0.12, dShore * 55.0 + t * 0.16)) - 0.5;

    float ripAmp = smoothstep(0.0, 0.04, dShore) * (0.0022 + dShore * 0.009) * mix(1.0, 0.72, e.nightAmt);
    vec2 rOff = vec2(
      (w1 * 0.25 + wN * 0.95) * ripAmp * 1.4,
      (w1 * 0.45 + w2 * 0.25 + wN * 0.65) * ripAmp
    );

    // Mirror the full multi-layer 3D world
    vec2 reflWorldP = vec2(wx + rOff.x, 0.445 + parValley.y + dShore * 1.48 + rOff.y);
    vec3 reflCol = evalUpperWorld(reflWorldP, t, e, mxMy, false);

    if (dShore < 0.032) {
      float bankT = smoothstep(0.032, 0.0, dShore);
      vec3 gRefl = evalGrassSpit(vec2(wx + rOff.x, ySpitBot + dShore * 0.9), t, e, parSpit);
      reflCol = mix(reflCol, gRefl * 0.74, bankT * 0.62);
    }

    // Crisp mirrored reflection of the distant Kyrgyz Boz Uy (and its quiet night hearth glow!)
    vec4 yurtR = evalYurt(vec2(wx + rOff.x * 1.15, ySpitBot + dShore * 1.00 + 0.056 + rOff.y * 1.4), t, e, parSpit, mxMy);
    if (yurtR.a > 0.001) {
      reflCol = mix(reflCol, yurtR.rgb * 0.82, yurtR.a * 0.90);
    }

    float fresnel = mix(0.76, 0.46, smoothstep(0.0, 0.28, dShore));
    vec3 waterBody = mix(e.waterTurq, e.waterDeep, smoothstep(0.0, 0.28, dShore));
    waterBody += vec3(0.012, 0.09, 0.11) * (1.0 - 0.78 * e.nightAmt) * exp(-dShore * 8.0);

    vec3 waterTint = mix(vec3(0.70, 0.94, 1.00), vec3(0.78, 0.88, 1.02), e.nightAmt);
    col = mix(waterBody, reflCol * waterTint, fresnel);

    // Delicate fine water shimmer (sunlit sparkle by day, subtle quiet silver glint by moon)
    float rippleSlope = (w1 * 0.55 + w2 * 0.45);
    float microSpec = vnoise(vec2(wx * 195.0 - t * 0.40, dShore * 430.0 + t * 1.10));
    float fineGlint = pow(max(0.0, rippleSlope), 5.0) * smoothstep(0.65, 0.95, microSpec);
    float celestialX = mix(e.sunUv.x + 0.08, e.moonUv.x, e.nightAmt);
    float shimmerCorridor = exp(-pow((wx - celestialX) / (0.36 - 0.16 * e.nightAmt), 2.0));
    col += e.lightCol * fineGlint * (0.16 + 0.52 * shimmerCorridor) * mix(0.42, 0.24, e.nightAmt);

    // Subtle warm golden reflection whisper below distant Boz Uy doorway at night
    if (e.hearthGlow > 0.02) {
      float hearthX = 0.245 + parSpit.x + 0.060 * 0.24;
      float hPath = exp(-pow((wx - hearthX) / 0.036, 2.0)) * exp(-dShore * 9.5);
      float hRip = 0.55 + 0.45 * sin(dShore * 190.0 - t * 2.0);
      col += vec3(0.62, 0.26, 0.05) * hPath * hRip * e.hearthGlow * 0.42;
    }

    col *= mix(0.55, 1.0, smoothstep(0.0, 0.006, dShore));

  } else if (p.y < ySpitTop) {
    // ── DISTANT LUSH GRASSY SHORELINE PENINSULA ───────────────────────────────
    col = evalGrassSpit(p, t, e, parSpit);

    float topEdge = smoothstep(ySpitTop, ySpitTop - 0.0035, p.y);
    if (topEdge < 0.999) {
      vec3 lakeEdge = mix(e.waterTurq, e.skyMid * 0.72, 0.32);
      col = mix(lakeEdge, col, topEdge);
    }

  } else if (p.y < yFar) {
    // ── PERSPECTIVE-INTERPOLATED MIDGROUND ALPINE LAKE ────────────────────────
    float dFar = max(0.0, yFar - p.y);
    float midT = clamp(dFar / max(yFar - ySpitTop, 0.02), 0.0, 1.0);
    vec2 parMidLake = mix(parValley, parSpit, midT);
    float lx = p.x - (parMidLake.x - parValley.x);

    float rWave = sin(dFar * 340.0 - t * 1.45 + lx * 24.0) * 0.0013
                + (fbm3(vec2(lx * 20.0 - t * 0.14, dFar * 85.0 + t * 0.20)) - 0.5) * 0.0030;

    vec2 reflP = vec2(lx + rWave, yFar + dFar * 1.42 + rWave * 1.4);
    vec3 reflCol = evalUpperWorld(reflP, t, e, mxMy, false);

    float fresnel = mix(0.60, 0.40, smoothstep(0.0, 0.13, dFar));
    vec3 body = mix(e.waterDeep, e.waterTurq * 1.12, smoothstep(0.0, 0.12, dFar));
    col = mix(body, reflCol * vec3(0.74, 0.92, 0.99), fresnel);

    float wFine = vnoise(vec2(lx * 240.0 - t * 0.60, dFar * 520.0 + t * 1.20));
    float wWave = 0.5 + 0.5 * sin(dFar * 390.0 - t * 1.8 + lx * 32.0);
    float sparkle = smoothstep(0.78, 0.97, wFine) * pow(wWave, 3.0);
    col += e.lightCol * sparkle * mix(0.32, 0.16, e.nightAmt);

    col = mix(col, mix(e.waterTurq * 1.12, e.hazeCol, 0.45), exp(-dFar * 180.0) * 0.28);

  } else {
    // ── UPPER WORLD (6-Layer 3D Depth Stack!) ─────────────────────────────────
    col = evalUpperWorld(p, t, e, mxMy, true);
  }

  // ── DISTANT DETAILED KYRGYZ BOZ UY ──────────────────────────────────────────
  if (p.y >= ySpitBot - 0.005) {
    vec4 yurt = evalYurt(p, t, e, parSpit, mxMy);
    if (yurt.a > 0.001) {
      col = mix(col, yurt.rgb, yurt.a);
    }
  }

  // Subtle daytime alpine breeze wisps only (completely quiet & clean at night!)
  float windVis = 1.0 - smoothstep(0.38, 0.52, e.nightAmt);
  if (windVis > 0.02) {
    vec2 pw = p - vec2(mxMy.x * 0.046, mxMy.y * 0.028);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float prog = fract(t * (0.22 + fi * 0.04) + fi * 0.34);
      float headX = prog * 1.45 - 0.22;
      float waveY = 0.30 + fi * 0.13 + sin(pw.x * 5.0 + fi * 2.1 + t * 0.5) * 0.022
                  + sin(pw.x * 11.0 - t * 2.2 + fi * 1.7) * 0.009;
      float dx = pw.x - headX;
      float ribbonLen = 0.20 + fi * 0.03;
      if (dx <= 0.0 && dx >= -ribbonLen) {
        float u = -dx / ribbonLen;
        float wisp = exp(-pow((pw.y - waveY) / 0.0022, 2.0)) * sin(u * PI) * sin(prog * PI);
        vec3 wCol = mix(vec3(0.95, 0.99, 1.05), vec3(1.15, 0.84, 0.56), e.sunsetAmt);
        col += wCol * wisp * 0.15 * windVis;
      }
    }
  }

  vec3 outRgb = uHdrEncode > 0.5 ? (col * 0.25) : col;
  fragColor = vec4(max(outRgb, 0.0), 1.0);
}
`;

// ── Pass 2: High-Density Luminous HDR ASCII Matrix + 3px Pixel Lightwave Pass ─
const ASCII_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uScene;
uniform sampler2D uGlyphAtlas;
uniform vec2 uRes;
uniform vec2 uGrid;
uniform float uGlyphCnt;
uniform float uHdrEncode;
uniform vec2 uClickPos;
uniform float uClickTime;  // < 0.0 idle, >= 0.0 seconds since click
uniform float uPixelSize;  // crisp 3px CSS pixel-art lightwave cell size

const float PI  = 3.14159265359;
const float TAU = 6.28318530718;

vec3 sampleHdr(vec2 uv) {
  vec3 c = texture(uScene, clamp(uv, 0.001, 0.999)).rgb;
  return uHdrEncode > 0.5 ? (c * 4.0) : c;
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 gridPos = vUv * uGrid;
  vec2 cellId  = floor(gridPos);
  vec2 cellUv  = fract(gridPos);

  vec2 cellCenter = (cellId + 0.5) / uGrid;
  vec2 texStep = 0.30 / uGrid;

  vec3 c0 = sampleHdr(cellCenter);
  vec3 c1 = sampleHdr(cellCenter + vec2(texStep.x, 0.0));
  vec3 c2 = sampleHdr(cellCenter - vec2(texStep.x, 0.0));
  vec3 c3 = sampleHdr(cellCenter + vec2(0.0, texStep.y));
  vec3 c4 = sampleHdr(cellCenter - vec2(0.0, texStep.y));
  vec3 cellCol = (c0 * 2.0 + c1 + c2 + c3 + c4) / 6.0;
  vec3 fineCol = sampleHdr(vUv);

  float lum = max(luma(cellCol), luma(fineCol) * 0.85);
  float mapped = pow(clamp(lum / (lum + 0.44), 0.0, 1.0), 0.80);
  float edgeBoost = clamp((luma(c1) - luma(c2)) * 0.5 + (luma(c3) - luma(c4)) * 0.5, -0.09, 0.09);
  float gIdx = clamp(floor((mapped + edgeBoost) * (uGlyphCnt - 0.01)), 0.0, uGlyphCnt - 1.0);

  vec2 atlasUv = vec2((gIdx + cellUv.x) / uGlyphCnt, 1.0 - cellUv.y);
  float glyph = texture(uGlyphAtlas, atlasUv).r;
  // Razor-sharp HD terminal glyph stroke
  glyph = smoothstep(0.28, 0.68, glyph);

  vec2 edgeD = min(cellUv, 1.0 - cellUv);
  float cellMask = smoothstep(0.0, 0.08, edgeD.x) * smoothstep(0.0, 0.06, edgeD.y);

  // Ultra-crisp HD Terminal HDR ASCII
  vec3 glyphColor = mix(cellCol, fineCol, 0.50);
  vec3 baseUnder  = mix(cellCol, fineCol, 0.78) * (0.16 + 0.10 * cellMask);

  float hdrLift = 1.34 + 0.52 * smoothstep(0.55, 1.65, lum);
  vec3 outCol = mix(baseUnder, glyphColor * hdrLift, glyph * (0.92 + 0.08 * cellMask));

  float superBright = smoothstep(0.95, 2.2, luma(fineCol));
  outCol += fineCol * superBright * 0.34 * cellMask;

  // ── Step 1 Click Transition: Every Pixel Smoothly Turns Pure Black & Gray ──
  if (uClickTime >= 0.0) {
    float ct = uClickTime;
    float aspect = uRes.x / max(uRes.y, 1.0);
    vec2 d = (vUv - uClickPos) * vec2(aspect, 1.0);
    float r = length(d);

    // Smooth radial sweep from click point + subtle per-cell pixel stagger
    float waveFront = ct * 3.2;
    float cellJitter = (hash12(cellId) - 0.5) * 0.09;
    float bwMask = smoothstep(waveFront + 0.14, waveFront - 0.14, r + cellJitter);
    // Guarantee every single pixel on screen reaches 100% black & gray cleanly by ~0.55s
    bwMask = max(bwMask, smoothstep(0.32, 0.56, ct));

    // Convert every pixel cleanly into rich dark terminal black & gray (zero leftover color)
    float g = luma(outCol);
    // Deepen contrast toward terminal #050505 black with crisp silver-gray pixel tones
    float mono = pow(clamp(g * 0.72, 0.0, 1.0), 1.18) * 0.55;
    // Slight per-pixel terminal grain/step so every pixel reads crisp in black & gray
    float pixShade = 0.88 + 0.12 * glyph;
    vec3 bwCol = vec3(mono * pixShade);

    outCol = mix(outCol, bwCol, bwMask);
  }

  vec3 encoded = uHdrEncode > 0.5 ? (outCol * 0.25) : outCol;
  fragColor = vec4(max(encoded, 0.0), 1.0);
}
`;

// ── Pass 3: Refined HDR Bright-Pass Extraction ────────────────────────────────
const BRIGHT_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uHdrEncode;

vec3 readHdr(vec2 uv) {
  vec3 c = texture(uTex, clamp(uv, 0.001, 0.999)).rgb;
  return uHdrEncode > 0.5 ? (c * 4.0) : c;
}

vec3 softThreshold(vec3 c, float thresh, float knee) {
  float br = max(c.r, max(c.g, c.b));
  float soft = br - thresh + knee;
  soft = clamp(soft, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-5);
  float contrib = max(soft, br - thresh) / max(br, 1e-5);
  return c * max(contrib, 0.0);
}

void main() {
  vec3 c0 = readHdr(vUv);
  vec3 c1 = readHdr(vUv + vec2( uTexel.x,  uTexel.y));
  vec3 c2 = readHdr(vUv + vec2(-uTexel.x,  uTexel.y));
  vec3 c3 = readHdr(vUv + vec2( uTexel.x, -uTexel.y));
  vec3 c4 = readHdr(vUv + vec2(-uTexel.x, -uTexel.y));

  vec3 avg = (c0 * 2.0 + c1 + c2 + c3 + c4) / 6.0;
  vec3 bloom = softThreshold(avg, 0.86, 0.34);

  vec3 h1 = softThreshold(readHdr(vUv + vec2(uTexel.x * 5.0, 0.0)), 1.16, 0.30);
  vec3 h2 = softThreshold(readHdr(vUv - vec2(uTexel.x * 5.0, 0.0)), 1.16, 0.30);
  bloom += (h1 + h2) * 0.12;

  vec3 encoded = uHdrEncode > 0.5 ? (bloom * 0.25) : bloom;
  fragColor = vec4(max(encoded, 0.0), 1.0);
}
`;

// ── Pass 4: Fast Separable 9-Tap Gaussian Bloom Blur ──────────────────────────
const BLUR_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uDir;
uniform float uHdrEncode;

vec3 readHdr(vec2 uv) {
  vec3 c = texture(uTex, clamp(uv, 0.001, 0.999)).rgb;
  return uHdrEncode > 0.5 ? (c * 4.0) : c;
}

void main() {
  vec3 sum = readHdr(vUv) * 0.227027027;
  sum += (readHdr(vUv + uDir * 1.38461538) + readHdr(vUv - uDir * 1.38461538)) * 0.316216216;
  sum += (readHdr(vUv + uDir * 3.23076923) + readHdr(vUv - uDir * 3.23076923)) * 0.070270270;

  vec3 encoded = uHdrEncode > 0.5 ? (sum * 0.25) : sum;
  fragColor = vec4(max(encoded, 0.0), 1.0);
}
`;

// ── Pass 5: Final HDR Composite + Step 1 Black/Gray + Step 2 3px Bayer Dither Wave Reveal ─
const COMPOSITE_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAscii;
uniform sampler2D uBloomTight;
uniform sampler2D uBloomWide;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uHdrEncode;
uniform vec2 uClickPos;
uniform float uClickTime;
uniform float uPixelSize;

vec3 readHdr(sampler2D tex, vec2 uv) {
  vec3 c = texture(tex, clamp(uv, 0.001, 0.999)).rgb;
  return uHdrEncode > 0.5 ? (c * 4.0) : c;
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Exact 8x8 Ordered Bayer Dither Threshold Matrix (0..63 / 64)
float bayer8(vec2 p) {
  int x = int(mod(p.x, 8.0));
  int y = int(mod(p.y, 8.0));
  int m = 0;
  for (int i = 0; i < 3; i++) {
    int bx = (x >> i) & 1;
    int by = (y >> i) & 1;
    int q = ((bx ^ by) << 1) | by;
    m = (m << 2) | q;
  }
  return (float(m) + 0.5) / 64.0;
}

void main() {
  vec2 centered = vUv - 0.5;
  float r2 = dot(centered, centered);

  vec2 caOff = centered * r2 * 0.0028;
  vec3 base;
  base.r = readHdr(uAscii, vUv + caOff).r;
  base.g = readHdr(uAscii, vUv).g;
  base.b = readHdr(uAscii, vUv - caOff).b;

  vec3 bloomTight = readHdr(uBloomTight, vUv);
  vec3 bloomWide  = readHdr(uBloomWide, vUv);

  vec3 hdr = base + bloomTight * 0.46 + bloomWide * 0.38;

  // ACES Filmic HDR Tone Mapping
  hdr *= 1.08;
  vec3 col = acesFilm(hdr);

  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, 1.16);
  col = clamp(col, 0.0, 1.0);

  // Linear -> sRGB gamma
  col = pow(col, vec3(1.0 / 2.2));

  // Subtle cinematic vignette
  float vig = 1.0 - smoothstep(0.28, 0.88, r2) * 0.22;
  col *= vig;

  // ── Step 1: Pure Black & Gray Monochrome Sweep ──
  if (uClickTime >= 0.0) {
    float ct = uClickTime;
    float bwMix = smoothstep(0.0, 0.34, ct);
    float gray = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 pureMono = max(vec3(gray), vec3(0.0196)); // #050505 deep terminal black floor
    col = mix(col, pureMono, bwMix);

    // ── Step 2: 3px Ordered Bayer Dither Radial Lightwave Opening Instantly Into Profile! ──
    if (ct > 0.26) {
      float p = clamp((ct - 0.26) / 0.78, 0.0, 1.0);
      // Snappy smooth expansion starting right from the clicked pixel
      float ease = mix(p * p * (3.0 - 2.0 * p), pow(p, 1.35), 0.35);

      float aspect = uRes.x / max(uRes.y, 1.0);
      float ps = max(uPixelSize, 1.0);
      vec2 pixId = floor(gl_FragCoord.xy / ps);
      vec2 pixUv = (pixId + 0.5) * ps / uRes;
      vec2 d = (pixUv - uClickPos) * vec2(aspect, 1.0);
      float r = length(d);

      float maxR = max(
        max(length((vec2(0.0, 0.0) - uClickPos) * vec2(aspect, 1.0)), length((vec2(1.0, 0.0) - uClickPos) * vec2(aspect, 1.0))),
        max(length((vec2(0.0, 1.0) - uClickPos) * vec2(aspect, 1.0)), length((vec2(1.0, 1.0) - uClickPos) * vec2(aspect, 1.0)))
      ) + 0.28;

      float bandW = 0.22;
      float waveR = ease * maxR - bandW * 0.5;
      float u = (r - waveR) / bandW; // > +1 ahead, +1..0 leading dither crest, 0..-1 trailing cutout, < -1 open!

      // Behind the wave: 100% transparent — portfolio is instantly right there!
      if (u <= -1.0) {
        fragColor = vec4(0.0);
        return;
      }

      if (u < 1.0) {
        float thr = bayer8(pixId);
        // Subtle travelling radial lightwave ripple modulation inside the dither band
        float ripple = 0.10 * sin(r * 52.0 - ct * 20.0);

        if (u >= 0.0) {
          // Leading half (+1 -> 0): crisp 3px Bayer dither lightwave crest over black & gray!
          float lightDens = clamp(smoothstep(1.0, 0.0, u) + ripple, 0.0, 1.0);
          float lit = step(thr, lightDens);
          // Crisp monochrome silver-white lightwave pixel crest with subtle cool cyan sheen
          vec3 crestCol = mix(vec3(0.76, 0.80, 0.82), vec3(0.94, 0.99, 1.0), smoothstep(0.55, 0.0, u));
          col = mix(col, crestCol, lit);
        } else {
          // Trailing half (0 -> -1): ordered Bayer dither dissolve revealing the live profile instantly!
          float keepDens = clamp(smoothstep(-1.0, 0.0, u) + ripple * 0.65, 0.0, 1.0);
          if (keepDens <= thr) {
            fragColor = vec4(0.0);
            return;
          }
          // Remaining dithered pixels step cleanly from bright crest -> crisp silver -> dark gray
          float tailTone = smoothstep(-0.85, 0.0, u);
          vec3 tailCol = mix(vec3(0.16, 0.18, 0.19), vec3(0.92, 0.97, 0.99), tailTone);
          col = tailCol;
        }
      }
    }
  }

  fragColor = vec4(col, 1.0);
}
`;

// ── WebGL Helpers ─────────────────────────────────────────────────────────────
function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("Failed to create shader");
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || "Shader compile error";
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error("Failed to create program");
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || "Program link error";
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

interface RenderTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

function createTarget(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  useFloat: boolean
): RenderTarget {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  if (useFloat) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h };
}

function deleteTarget(gl: WebGL2RenderingContext, rt: RenderTarget | null) {
  if (!rt) return;
  gl.deleteFramebuffer(rt.fbo);
  gl.deleteTexture(rt.tex);
}

const ASCII_RAMP = " .,:;-~=+*x#%&@$";

function createGlyphAtlas(gl: WebGL2RenderingContext): WebGLTexture {
  const cellW = 36;
  const cellH = 54;
  const count = ASCII_RAMP.length;

  const canvas = document.createElement("canvas");
  canvas.width = cellW * count;
  canvas.height = cellH;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 42px ui-monospace, 'JetBrains Mono', 'Fira Code', SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < count; i++) {
    ctx.fillText(ASCII_RAMP[i], i * cellW + cellW * 0.5, cellH * 0.53);
  }

  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

// ── React Component (100% Fullscreen Edge-to-Edge HD Terminal + 3px Bayer Dither Reveal) ─
const REVEAL_START_SEC = 0.26;
const ENTER_DONE_SEC = 1.08;

export const JailooAscii: React.FC<JailooAsciiProps> = ({ onEnter, onRevealStart }) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseTargetRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });

  // Click dither transition refs (zero React re-renders during 60fps animation)
  const clickOriginRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const clickStartMsRef = useRef<number | null>(null);
  const revealFiredRef = useRef<boolean>(false);
  const enterFiredRef = useRef<boolean>(false);
  const onEnterRef = useRef(onEnter);
  const onRevealStartRef = useRef(onRevealStart);
  onEnterRef.current = onEnter;
  onRevealStartRef.current = onRevealStart;

  const triggerLightwave = (normX: number, normY: number) => {
    if (clickStartMsRef.current !== null) return;
    clickOriginRef.current = { x: normX, y: normY };
    clickStartMsRef.current = performance.now();
    // Mount & paint the portfolio immediately behind the opaque black/gray canvas so it shows up instantaneously!
    if (!revealFiredRef.current) {
      revealFiredRef.current = true;
      onRevealStartRef.current?.();
    }
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onEnterRef.current();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        triggerLightwave(0.5, 0.5);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const hasFloatFbo = Boolean(gl.getExtension("EXT_color_buffer_float"));
    const hdrEncode = hasFloatFbo ? 0.0 : 1.0;

    let progScene: WebGLProgram;
    let progAscii: WebGLProgram;
    let progBright: WebGLProgram;
    let progBlur: WebGLProgram;
    let progComp: WebGLProgram;

    try {
      progScene = createProgram(gl, VERT_SRC, SCENE_FRAG_SRC);
      progAscii = createProgram(gl, VERT_SRC, ASCII_FRAG_SRC);
      progBright = createProgram(gl, VERT_SRC, BRIGHT_FRAG_SRC);
      progBlur = createProgram(gl, VERT_SRC, BLUR_FRAG_SRC);
      progComp = createProgram(gl, VERT_SRC, COMPOSITE_FRAG_SRC);
    } catch (err) {
      console.error("WebGL2 shader init error:", err);
      return;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const glyphTex = createGlyphAtlas(gl);

    const uScene = {
      res: gl.getUniformLocation(progScene, "uRes"),
      time: gl.getUniformLocation(progScene, "uTime"),
      mouse: gl.getUniformLocation(progScene, "uMouse"),
      hdrEncode: gl.getUniformLocation(progScene, "uHdrEncode"),
    };
    const uAscii = {
      scene: gl.getUniformLocation(progAscii, "uScene"),
      glyphAtlas: gl.getUniformLocation(progAscii, "uGlyphAtlas"),
      res: gl.getUniformLocation(progAscii, "uRes"),
      grid: gl.getUniformLocation(progAscii, "uGrid"),
      glyphCnt: gl.getUniformLocation(progAscii, "uGlyphCnt"),
      hdrEncode: gl.getUniformLocation(progAscii, "uHdrEncode"),
      clickPos: gl.getUniformLocation(progAscii, "uClickPos"),
      clickTime: gl.getUniformLocation(progAscii, "uClickTime"),
      pixelSize: gl.getUniformLocation(progAscii, "uPixelSize"),
    };
    const uBright = {
      tex: gl.getUniformLocation(progBright, "uTex"),
      texel: gl.getUniformLocation(progBright, "uTexel"),
      hdrEncode: gl.getUniformLocation(progBright, "uHdrEncode"),
    };
    const uBlur = {
      tex: gl.getUniformLocation(progBlur, "uTex"),
      dir: gl.getUniformLocation(progBlur, "uDir"),
      hdrEncode: gl.getUniformLocation(progBlur, "uHdrEncode"),
    };
    const uComp = {
      ascii: gl.getUniformLocation(progComp, "uAscii"),
      bloomTight: gl.getUniformLocation(progComp, "uBloomTight"),
      bloomWide: gl.getUniformLocation(progComp, "uBloomWide"),
      res: gl.getUniformLocation(progComp, "uRes"),
      time: gl.getUniformLocation(progComp, "uTime"),
      mouse: gl.getUniformLocation(progComp, "uMouse"),
      hdrEncode: gl.getUniformLocation(progComp, "uHdrEncode"),
      clickPos: gl.getUniformLocation(progComp, "uClickPos"),
      clickTime: gl.getUniformLocation(progComp, "uClickTime"),
      pixelSize: gl.getUniformLocation(progComp, "uPixelSize"),
    };

    let rtScene: RenderTarget | null = null;
    let rtAscii: RenderTarget | null = null;
    let rtBloomA: RenderTarget | null = null;
    let rtBloomB: RenderTarget | null = null;
    let rtWideA: RenderTarget | null = null;
    let rtWideB: RenderTarget | null = null;

    let canvasW = 1;
    let canvasH = 1;
    let currentDpr = 1;
    let cols = 195;
    let rows = 76;

    const allocateTargets = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(1, Math.floor(rect.width));
      const cssH = Math.max(1, Math.floor(rect.height));
      // Crisp full HD / Retina resolution for razor-sharp terminal characters
      const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
      currentDpr = dpr;
      const w = Math.max(2, Math.floor(cssW * dpr));
      const h = Math.max(2, Math.floor(cssH * dpr));

      if (w === canvasW && h === canvasH && rtScene) return;
      canvasW = w;
      canvasH = h;
      canvas.width = w;
      canvas.height = h;

      // Fine HD terminal character density (~5.4px x 8.0px CSS cells -> crisp high-definition terminal!)
      const cellCssW = cssW < 640 ? 4.6 : 5.4;
      const cellCssH = cellCssW * 1.48;
      cols = Math.max(96, Math.min(340, Math.round(cssW / cellCssW)));
      rows = Math.max(54, Math.min(195, Math.round(cssH / cellCssH)));

      deleteTarget(gl, rtScene);
      deleteTarget(gl, rtAscii);
      deleteTarget(gl, rtBloomA);
      deleteTarget(gl, rtBloomB);
      deleteTarget(gl, rtWideA);
      deleteTarget(gl, rtWideB);

      const sceneScale = Math.min(1.0, 1920 / w);
      const sw = Math.max(2, Math.round(w * sceneScale));
      const sh = Math.max(2, Math.round(h * sceneScale));

      const bw = Math.max(2, Math.round(w * 0.5));
      const bh = Math.max(2, Math.round(h * 0.5));
      const ww = Math.max(2, Math.round(w * 0.25));
      const wh = Math.max(2, Math.round(h * 0.25));

      rtScene = createTarget(gl, sw, sh, hasFloatFbo);
      rtAscii = createTarget(gl, w, h, hasFloatFbo);
      rtBloomA = createTarget(gl, bw, bh, hasFloatFbo);
      rtBloomB = createTarget(gl, bw, bh, hasFloatFbo);
      rtWideA = createTarget(gl, ww, wh, hasFloatFbo);
      rtWideB = createTarget(gl, ww, wh, hasFloatFbo);
    };

    allocateTargets();

    const ro = new ResizeObserver(() => allocateTargets());
    ro.observe(canvas);

    const params = new URLSearchParams(window.location.search);
    const timeOffset = Number(params.get("t")) || 0;
    const initMx = params.has("mx") ? Number(params.get("mx")) : 0.5;
    const initMy = params.has("my") ? Number(params.get("my")) : 0.5;
    mouseTargetRef.current = { x: initMx, y: initMy };

    let rafId = 0;
    const startMs = performance.now();
    let smoothMouseX = initMx;
    let smoothMouseY = initMy;

    const renderFrame = (nowMs: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (document.hidden || !rtScene || !rtAscii || !rtBloomA || !rtBloomB || !rtWideA || !rtWideB) {
        return;
      }

      const elapsed = (nowMs - startMs) * 0.001 + timeOffset;
      smoothMouseX += (mouseTargetRef.current.x - smoothMouseX) * 0.075;
      smoothMouseY += (mouseTargetRef.current.y - smoothMouseY) * 0.075;

      const clickElapsed =
        clickStartMsRef.current !== null ? (nowMs - clickStartMsRef.current) * 0.001 : -1.0;

      // Switch wrapper backdrop transparent the exact millisecond the Bayer dither wave starts opening!
      if (clickElapsed >= REVEAL_START_SEC && wrapperRef.current && wrapperRef.current.style.backgroundColor !== "transparent") {
        wrapperRef.current.style.backgroundColor = "transparent";
        wrapperRef.current.style.pointerEvents = "none";
      }

      if (clickElapsed >= ENTER_DONE_SEC && !enterFiredRef.current) {
        enterFiredRef.current = true;
        onEnterRef.current();
        return;
      }

      const pixelSize = Math.max(2.0, 3.0 * currentDpr);

      // ── Pass 1: Wide Far-View Photographic Tian Shan Scene ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, rtScene.fbo);
      gl.viewport(0, 0, rtScene.w, rtScene.h);
      gl.useProgram(progScene);
      gl.uniform2f(uScene.res, rtScene.w, rtScene.h);
      gl.uniform1f(uScene.time, elapsed);
      gl.uniform2f(uScene.mouse, smoothMouseX, smoothMouseY);
      gl.uniform1f(uScene.hdrEncode, hdrEncode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ── Pass 2: High-Density Luminous HDR ASCII Matrix + 3px Pixel Lightwave ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, rtAscii.fbo);
      gl.viewport(0, 0, rtAscii.w, rtAscii.h);
      gl.useProgram(progAscii);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtScene.tex);
      gl.uniform1i(uAscii.scene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, glyphTex);
      gl.uniform1i(uAscii.glyphAtlas, 1);
      gl.uniform2f(uAscii.res, rtAscii.w, rtAscii.h);
      gl.uniform2f(uAscii.grid, cols, rows);
      gl.uniform1f(uAscii.glyphCnt, ASCII_RAMP.length);
      gl.uniform1f(uAscii.hdrEncode, hdrEncode);
      gl.uniform2f(uAscii.clickPos, clickOriginRef.current.x, clickOriginRef.current.y);
      gl.uniform1f(uAscii.clickTime, clickElapsed);
      gl.uniform1f(uAscii.pixelSize, pixelSize);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ── Pass 3: Refined HDR Bright-Pass ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, rtBloomA.fbo);
      gl.viewport(0, 0, rtBloomA.w, rtBloomA.h);
      gl.useProgram(progBright);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtAscii.tex);
      gl.uniform1i(uBright.tex, 0);
      gl.uniform2f(uBright.texel, 1.0 / rtAscii.w, 1.0 / rtAscii.h);
      gl.uniform1f(uBright.hdrEncode, hdrEncode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ── Pass 4a: Tight Specular Bloom (1/2 Res) ──
      gl.useProgram(progBlur);
      gl.uniform1f(uBlur.hdrEncode, hdrEncode);

      gl.bindFramebuffer(gl.FRAMEBUFFER, rtBloomB.fbo);
      gl.viewport(0, 0, rtBloomB.w, rtBloomB.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtBloomA.tex);
      gl.uniform1i(uBlur.tex, 0);
      gl.uniform2f(uBlur.dir, 1.3 / rtBloomA.w, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, rtBloomA.fbo);
      gl.viewport(0, 0, rtBloomA.w, rtBloomA.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtBloomB.tex);
      gl.uniform2f(uBlur.dir, 0.0, 1.3 / rtBloomA.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ── Pass 4b: Wide Atmospheric HDR Halation (1/4 Res) ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, rtWideA.fbo);
      gl.viewport(0, 0, rtWideA.w, rtWideA.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtBloomA.tex);
      gl.uniform2f(uBlur.dir, 2.2 / rtWideA.w, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, rtWideB.fbo);
      gl.viewport(0, 0, rtWideB.w, rtWideB.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtWideA.tex);
      gl.uniform2f(uBlur.dir, 0.0, 2.2 / rtWideA.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ── Pass 5: Final HDR Composite + 3px Bayer Dither Wave Reveal ──
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvasW, canvasH);
      if (clickElapsed >= REVEAL_START_SEC) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.useProgram(progComp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtAscii.tex);
      gl.uniform1i(uComp.ascii, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, rtBloomA.tex);
      gl.uniform1i(uComp.bloomTight, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, rtWideB.tex);
      gl.uniform1i(uComp.bloomWide, 2);
      gl.uniform2f(uComp.res, canvasW, canvasH);
      gl.uniform1f(uComp.time, elapsed);
      gl.uniform2f(uComp.mouse, smoothMouseX, smoothMouseY);
      gl.uniform1f(uComp.hdrEncode, hdrEncode);
      gl.uniform2f(uComp.clickPos, clickOriginRef.current.x, clickOriginRef.current.y);
      gl.uniform1f(uComp.clickTime, clickElapsed);
      gl.uniform1f(uComp.pixelSize, pixelSize);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      deleteTarget(gl, rtScene);
      deleteTarget(gl, rtAscii);
      deleteTarget(gl, rtBloomA);
      deleteTarget(gl, rtBloomB);
      deleteTarget(gl, rtWideA);
      deleteTarget(gl, rtWideB);
      gl.deleteTexture(glyphTex);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(progScene);
      gl.deleteProgram(progAscii);
      gl.deleteProgram(progBright);
      gl.deleteProgram(progBlur);
      gl.deleteProgram(progComp);
    };
  }, []);

  return (
    <div
      ref={wrapperRef}
      className="fixed inset-0 z-50 w-screen h-screen bg-[#050505] select-none cursor-pointer overflow-hidden"
      onClick={(e) => {
        const nx = e.clientX / Math.max(1, window.innerWidth);
        const ny = 1.0 - e.clientY / Math.max(1, window.innerHeight);
        triggerLightwave(nx, ny);
      }}
      onMouseMove={(e) => {
        mouseTargetRef.current.x = e.clientX / Math.max(1, window.innerWidth);
        mouseTargetRef.current.y = 1.0 - e.clientY / Math.max(1, window.innerHeight);
      }}
      onMouseLeave={() => {
        mouseTargetRef.current.x = 0.5;
        mouseTargetRef.current.y = 0.5;
      }}
      role="button"
      tabIndex={0}
      aria-label="Enter Portfolio"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};

export default JailooAscii;
