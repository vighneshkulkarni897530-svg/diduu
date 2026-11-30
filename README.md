# diduu

# ✨ Living ASCII Portrait Showcase & Dedication

An interactive, animated living ASCII portrait collection and celebration dedication, crafted with pure HTML5 Canvas, modern CSS, and high-performance vanilla JavaScript. 

It transforms high-resolution couple photographs into a rich, full-color, living ASCII experience featuring realistic eye blinking, cursor gaze tracking, sinusoidal hair & braid physics, 4 distinct opening animations, and an automated glassmorphic sister dedication screen.

---

## 📸 The 4 Featured Couple Portraits (144 × 144 HD ASCII)

1. **Park Sunlight (Solar Radial Bloom)** – Outdoor sunlit portrait seated on lush green grass; navy button-up shirt and radiant pink floral dress with a dark braid draped over the shoulder.
2. **Cozy Close-up (Matrix Cascade Rain Stream)** – Intimate close-up selfie; warm smile, headphones around neck, sacred thread on wrist, and gentle chin rest.
3. **Grace & Glow (Constellation Spiral)** – Elegant back-to-back studio pose; peach button-up shirt and ornate royal purple dress with shimmering silver/gold zari embroidery under a warm glowing room sconce.
4. **Golden Hour Ride (Kinetic Velocity Sweep)** – Scenic train journey selfie; vibrant canary yellow kurti, flowing braid, and rich maroon button-up shirt with bright joyful smiles.

---

## 💖 Sister Dedication Screen

Upon completing the 4th portrait showcase, the engine automatically transitions to a heartfelt dedication screen:
- **Title**: *To My Dearest Sister 💖*
- **Ambient Celebration**: Delicate floating hearts and sparkles (`♥`, `❤`, `✨`, `✦`, `★`) drifting upward across the screen.
- **Interactive Controls**:
  - **Replay Video ↺**: Restarts the cinematic showcase from Portrait 1.
  - **Personalize ✎**: Edit the title, message, and sign-off inline; changes automatically persist in `localStorage`.
  - **Shortcut**: Press <kbd>M</kbd> anytime to toggle the message, or <kbd>Spacebar</kbd> to pause/resume playback.

---

## 🌌 Interactive Features & Controls

| Action | Control | Description |
|---|---|---|
| **Dedicated Sister Message** | `M` or Button | Displays the heartfelt sister dedication card with floating hearts |
| **Switch Portrait** | `1`, `2`, `3`, `4` | Instantly switches between the 4 couple portraits with unique opening animations |
| **Previous / Next** | `←` / `→` (Arrow Keys) | Navigates through the portrait collection |
| **Replay Radial Reveal** | `R` | Replays the opening animation from the beginning |
| **Pause / Resume** | `Spacebar` | Pauses or resumes playback and physics |
| **Interactive Cursor** | Mouse Move / Click | Generates spring-damper displacement waves and glowing shockwave ripples |
| **Living Eyes** | Automatic | Independent blinking and cursor gaze tracking for both subjects |
| **Flowing Hair & Braids** | Automatic | Multi-harmonic wave physics reacting to wind drafts and motion |

---

## 🚀 Running the Project

### Instant Launch (Windows)
Double-click `run.bat` or open `index.html` directly in any web browser (Chrome, Edge, Firefox, Brave, Safari). No installation, Node.js server, or internet connection required.

### GitHub Pages
Deploy directly by enabling GitHub Pages in your repository settings:
`Settings -> Pages -> Deploy from branch -> main / (root)`

---

## 📁 Repository Structure

```text
├── index.html                   # HTML5 canvas container & sister dedication modal
├── styles.css                   # Glassmorphic dark theme, animations & responsive styling
├── wallpaper.js                 # 60 FPS animation engine & interaction physics
├── portrait-data.js             # High-definition (144x144, 20,736 cells) ASCII datasets
├── run.bat                      # One-click desktop launcher
├── assets/                      # Source couple photographs
│   ├── couple_1_park.jpg
│   ├── couple_2_closeup.jpg
│   ├── couple_3_standing.jpg
│   └── couple_4_train.jpg
└── tools/                       # Dataset generator & tone mapping scripts
    └── build_couple_data.py
```
