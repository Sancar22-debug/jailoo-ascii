# 🏔️ Jailoo ASCII

**A real-time 60 FPS WebGL2 HDR ASCII landscape of Kyrgyzstan's Tian Shan mountains, alpine lake, and traditional Kyrgyz *Boz Üy* (yurt).**

Zero external runtime dependencies. Pure procedural GLSL ES 3.00 shaders, 5-pass HDR bloom & ACES filmic tone mapping, full 24-hour day-to-night cycle, spatial 3D mouse parallax, and a 3px ordered 8×8 Bayer dither reveal transition.

<p align="center">
  <img src="./assets/preview.gif" alt="Jailoo ASCII — Full Day-to-Night Cycle Demo" width="100%" />
</p>

> 🎬 **Full HD Video:** [assets/jailoo-demo.mp4](./assets/jailoo-demo.mp4)

<p align="center">
  <img src="./assets/day.png" alt="Tian Shan Alpine Day" width="49%" />
  <img src="./assets/night.png" alt="Tian Shan Starry Night & Glowing Boz Uy" width="49%" />
</p>

---

## ✨ Features

- **Locked 60 FPS WebGL2 5-Pass HDR Pipeline**
  - Renders an internal linear-HDR procedural landscape (`RGBA16F` half-float FBOs with automatic `RGBA8` 4× HDR fallback) through a crisp HD monospace ASCII glyph atlas, Karis-weighted bright-pass extraction, dual-scale separable Gaussian bloom, and ACES filmic tone mapping.
- **Authentic Kyrgyz *Boz Üy* (Yurt)**
  - Procedural curved wool-felt dome (`uuk`) with crisscrossing braided ropes (`arqan`), traditional black-on-ivory Kyrgyz *oymo* ornamental borders (`tegirich`), hanging tassels, crimson wooden door frame (`bosogo`), rolled felt door flap (`kiyiz eshik`), and open arched wooden `tunduk` crown with gentle rising hearth smoke.
- **Full Seamless 24-Hour Alpine Cycle**
  - Smoothly transitions through **Alpine Day → Golden Hour & Sunset Alpenglow → Deep Starry Midnight → Rose Dawn → Day**, featuring sculpted snow-capped Tian Shan peaks, glassy mirror lake reflections, soaring mountain birds, crisp pinpoint stars, a slender silver crescent moon, quiet falling stars, and a cozy flickering night hearth inside the Boz Üy.
- **Subtle 8-Layer Spatial 3D Mouse Parallax**
  - Cohesive all-axis (left/right + up/down) depth parallax across sky, clouds, back glaciers, main Tian Shan peaks, valley foothills, sweeping golden slopes, grassy shore & yurt, and perspective-foreshortened lake water.
- **3px Ordered 8×8 Bayer Dither Transition**
  - Clicking anywhere sweeps the terminal into pure monochrome black & gray and expands a crisp 3px ordered Bayer dither radial wave from the exact click coordinate.

---

## 🚀 Quick Start

### 1. Run Standalone (Zero Dependencies)

Just serve [`index.html`](./index.html) with any static server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in any modern browser.

**Optional URL parameters:**
- `?t=0` — Start at Alpine Day
- `?t=16` — Start at Sunset Alpenglow
- `?t=25` — Start at Deep Starry Night

### 2. Use as a React Component

Copy [`src/JailooAscii.tsx`](./src/JailooAscii.tsx) into your React / Next.js / Vite project (zero extra npm dependencies required):

```tsx
import { useState } from "react";
import JailooAscii from "./JailooAscii";

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const [siteReady, setSiteReady] = useState(false);

  return (
    <>
      {showIntro && (
        <JailooAscii
          onRevealStart={() => setSiteReady(true)}
          onEnter={() => setShowIntro(false)}
        />
      )}
      {siteReady && <main>Your App Content</main>}
    </>
  );
}
```

---

## 🧩 Shader Pipeline Architecture

| Pass | Target | Purpose |
| :--- | :--- | :--- |
| **Pass 1** | `rtScene` (`RGBA16F`) | Procedural Tian Shan peaks, valley slopes, sky/stars/moon/meteors, Kyrgyz Boz Üy, wind & water reflections |
| **Pass 2** | `rtAscii` (`RGBA16F`) | High-density HD terminal ASCII glyph mapping (` .,:;-~=+*x#%&@$`) + monochrome click sweep |
| **Pass 3** | `rtBloomA` (½ res) | Karis-weighted soft-knee HDR bright-pass extraction + subtle horizontal anamorphic gleam |
| **Pass 4** | `rtBloomA/B`, `rtWideA/B` | Dual-scale separable 9-tap Gaussian bloom (tight specular sparkle + wide atmospheric halation) |
| **Pass 5** | Screen (Canvas) | HDR composite, ACES filmic tone mapping, sRGB gamma & 3px 8×8 Bayer dither radial reveal |

---

## 📄 License

MIT License — see [LICENSE](./LICENSE). Created by **Sanzhar Ilichbekov** inspired by the Tian Shan highlands of Kyrgyzstan.
