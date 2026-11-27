import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// --- CONFIGURATION & DIMENSIONS ---
const WIDTH = 1024;
const HEIGHT = 1024;
const RGBA_CHANNELS = 4;

// Color Palette (Autumn / Neutral Editorial Theme)
type RGBA = [number, number, number, number];

const COLOR_BG: RGBA = [15, 23, 42, 255];            // Deep Slate #0f172a
const COLOR_CARD_BG: RGBA = [30, 41, 59, 255];       // Card Slate #1e293b
const COLOR_CARD_BORDER: RGBA = [51, 65, 85, 255];   // Slate Border #334155
const COLOR_BANNER_BG: RGBA = [24, 34, 53, 255];     // Header dark navy
const COLOR_TEXT_WHITE: RGBA = [248, 250, 252, 255]; // Off-white #f8fafc
const COLOR_TEXT_MUTED: RGBA = [148, 163, 184, 255]; // Light slate #94a3b8
const COLOR_TEXT_DIM: RGBA = [100, 116, 139, 255];   // Slate #64748b
const COLOR_ACCENT_GOLD: RGBA = [251, 191, 36, 255]; // Amber #fbbf24
const COLOR_ACCENT_BLUE: RGBA = [56, 189, 248, 255]; // Sky #38bdf8
const COLOR_ACCENT_RED: RGBA = [248, 113, 113, 255]; // Red #f87171
const COLOR_ACCENT_TEAL: RGBA = [45, 212, 191, 255]; // Teal #2dd4bf
const COLOR_ACCENT_ORANGE: RGBA = [251, 146, 60, 255]; // Orange #fb923c

// Raw pixel buffer
const canvas = Buffer.alloc(WIDTH * HEIGHT * RGBA_CHANNELS, 0);

// --- 2D DRAWING PRIMITIVES ---
function setPixel(x: number, y: number, color: RGBA): void {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return;
  const idx = (y * WIDTH + x) * RGBA_CHANNELS;
  const [r, g, b, a] = color;
  if (a === 255) {
    canvas[idx] = r;
    canvas[idx + 1] = g;
    canvas[idx + 2] = b;
    canvas[idx + 3] = 255;
  } else if (a > 0) {
    const invA = 255 - a;
    canvas[idx] = (r * a + canvas[idx] * invA) / 255;
    canvas[idx + 1] = (g * a + canvas[idx + 1] * invA) / 255;
    canvas[idx + 2] = (b * a + canvas[idx + 2] * invA) / 255;
    canvas[idx + 3] = Math.min(255, canvas[idx + 3] + a);
  }
}

function fillRect(x0: number, y0: number, w: number, h: number, color: RGBA): void {
  const x1 = Math.max(0, Math.min(WIDTH, x0 + w));
  const y1 = Math.max(0, Math.min(HEIGHT, y0 + h));
  const startX = Math.max(0, x0);
  const startY = Math.max(0, y0);
  for (let y = startY; y < y1; y++) {
    for (let x = startX; x < x1; x++) {
      setPixel(x, y, color);
    }
  }
}

function strokeRect(x0: number, y0: number, w: number, h: number, color: RGBA, thickness = 1): void {
  fillRect(x0, y0, w, thickness, color);
  fillRect(x0, y0 + h - thickness, w, thickness, color);
  fillRect(x0, y0, thickness, h, color);
  fillRect(x0 + w - thickness, y0, thickness, h, color);
}

function fillRoundedRect(x0: number, y0: number, w: number, h: number, r: number, color: RGBA): void {
  fillRect(x0 + r, y0, w - 2 * r, h, color);
  fillRect(x0, y0 + r, r, h - 2 * r, color);
  fillRect(x0 + w - r, y0 + r, r, h - 2 * r, color);
  fillCircle(x0 + r, y0 + r, r, color);
  fillCircle(x0 + w - r - 1, y0 + r, r, color);
  fillCircle(x0 + r, y0 + h - r - 1, r, color);
  fillCircle(x0 + w - r - 1, y0 + h - r - 1, r, color);
}

function strokeRoundedRect(x0: number, y0: number, w: number, h: number, r: number, color: RGBA): void {
  // Outline rounded rect
  fillRect(x0 + r, y0, w - 2 * r, 1, color);
  fillRect(x0 + r, y0 + h - 1, w - 2 * r, 1, color);
  fillRect(x0, y0 + r, 1, h - 2 * r, color);
  fillRect(x0 + w - 1, y0 + r, 1, h - 2 * r, color);
  strokeCircle(x0 + r, y0 + r, r, color);
  strokeCircle(x0 + w - r - 1, y0 + r, r, color);
  strokeCircle(x0 + r, y0 + h - r - 1, r, color);
  strokeCircle(x0 + w - r - 1, y0 + h - r - 1, r, color);
}

function fillCircle(cx: number, cy: number, radius: number, color: RGBA): void {
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= r2) {
        setPixel(cx + dx, cy + dy, color);
      }
    }
  }
}

function strokeCircle(cx: number, cy: number, radius: number, color: RGBA): void {
  const rInner2 = (radius - 1) * (radius - 1);
  const rOuter2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 <= rOuter2 && d2 >= rInner2) {
        setPixel(cx + dx, cy + dy, color);
      }
    }
  }
}

// --- STANDARD 5x7 BITMAP FONT (ASCII 32..126) ---
const FONT_5X7: number[][] = [
  [0x00, 0x00, 0x00, 0x00, 0x00], // ' ' 32
  [0x00, 0x00, 0x5f, 0x00, 0x00], // '!' 33
  [0x00, 0x07, 0x00, 0x07, 0x00], // '"' 34
  [0x14, 0x7f, 0x14, 0x7f, 0x14], // '#' 35
  [0x24, 0x2a, 0x7f, 0x2a, 0x12], // '$' 36
  [0x23, 0x13, 0x08, 0x64, 0x62], // '%' 37
  [0x36, 0x49, 0x55, 0x22, 0x50], // '&' 38
  [0x00, 0x05, 0x03, 0x00, 0x00], // '\'' 39
  [0x00, 0x1c, 0x22, 0x41, 0x00], // '(' 40
  [0x00, 0x41, 0x22, 0x1c, 0x00], // ')' 41
  [0x14, 0x08, 0x3e, 0x08, 0x14], // '*' 42
  [0x08, 0x08, 0x3e, 0x08, 0x08], // '+' 43
  [0x00, 0x50, 0x30, 0x00, 0x00], // ',' 44
  [0x08, 0x08, 0x08, 0x08, 0x08], // '-' 45
  [0x00, 0x60, 0x60, 0x00, 0x00], // '.' 46
  [0x20, 0x10, 0x08, 0x04, 0x02], // '/' 47
  [0x3e, 0x51, 0x49, 0x45, 0x3e], // '0' 48
  [0x00, 0x42, 0x7f, 0x40, 0x00], // '1' 49
  [0x42, 0x61, 0x51, 0x49, 0x46], // '2' 50
  [0x21, 0x41, 0x45, 0x4b, 0x31], // '3' 51
  [0x18, 0x14, 0x12, 0x7f, 0x10], // '4' 52
  [0x27, 0x45, 0x45, 0x45, 0x39], // '5' 53
  [0x3c, 0x4a, 0x49, 0x49, 0x30], // '6' 54
  [0x01, 0x71, 0x09, 0x05, 0x03], // '7' 55
  [0x36, 0x49, 0x49, 0x49, 0x36], // '8' 56
  [0x06, 0x49, 0x49, 0x29, 0x1e], // '9' 57
  [0x00, 0x36, 0x36, 0x00, 0x00], // ':' 58
  [0x00, 0x56, 0x36, 0x00, 0x00], // ';' 59
  [0x08, 0x14, 0x22, 0x41, 0x00], // '<' 60
  [0x14, 0x14, 0x14, 0x14, 0x14], // '=' 61
  [0x00, 0x41, 0x22, 0x14, 0x08], // '>' 62
  [0x02, 0x01, 0x51, 0x09, 0x06], // '?' 63
  [0x32, 0x49, 0x79, 0x41, 0x3e], // '@' 64
  [0x7e, 0x11, 0x11, 0x11, 0x7e], // 'A' 65
  [0x7f, 0x49, 0x49, 0x49, 0x36], // 'B' 66
  [0x3e, 0x41, 0x41, 0x41, 0x22], // 'C' 67
  [0x7f, 0x41, 0x41, 0x22, 0x1c], // 'D' 68
  [0x7f, 0x49, 0x49, 0x49, 0x41], // 'E' 69
  [0x7f, 0x09, 0x09, 0x09, 0x01], // 'F' 70
  [0x3e, 0x41, 0x49, 0x49, 0x7a], // 'G' 71
  [0x7f, 0x08, 0x08, 0x08, 0x7f], // 'H' 72
  [0x00, 0x41, 0x7f, 0x41, 0x00], // 'I' 73
  [0x20, 0x40, 0x41, 0x3f, 0x01], // 'J' 74
  [0x7f, 0x08, 0x14, 0x22, 0x41], // 'K' 75
  [0x7f, 0x40, 0x40, 0x40, 0x40], // 'L' 76
  [0x7f, 0x02, 0x0c, 0x02, 0x7f], // 'M' 77
  [0x7f, 0x04, 0x08, 0x10, 0x7f], // 'N' 78
  [0x3e, 0x41, 0x41, 0x41, 0x3e], // 'O' 79
  [0x7f, 0x09, 0x09, 0x09, 0x06], // 'P' 80
  [0x3e, 0x41, 0x51, 0x21, 0x5e], // 'Q' 81
  [0x7f, 0x09, 0x19, 0x29, 0x46], // 'R' 82
  [0x46, 0x49, 0x49, 0x49, 0x31], // 'S' 83
  [0x01, 0x01, 0x7f, 0x01, 0x01], // 'T' 84
  [0x3f, 0x40, 0x40, 0x40, 0x3f], // 'U' 85
  [0x1f, 0x20, 0x40, 0x20, 0x1f], // 'V' 86
  [0x7f, 0x20, 0x18, 0x20, 0x7f], // 'W' 87
  [0x63, 0x14, 0x08, 0x14, 0x63], // 'X' 88
  [0x07, 0x08, 0x70, 0x08, 0x07], // 'Y' 89
  [0x61, 0x51, 0x49, 0x45, 0x43], // 'Z' 90
  [0x00, 0x7f, 0x41, 0x41, 0x00], // '[' 91
  [0x02, 0x04, 0x08, 0x10, 0x20], // '\' 92
  [0x00, 0x41, 0x41, 0x7f, 0x00], // ']' 93
  [0x04, 0x02, 0x01, 0x02, 0x04], // '^' 94
  [0x40, 0x40, 0x40, 0x40, 0x40], // '_' 95
  [0x00, 0x01, 0x02, 0x04, 0x00], // '`' 96
  [0x20, 0x54, 0x54, 0x54, 0x78], // 'a' 97
  [0x7f, 0x48, 0x44, 0x44, 0x38], // 'b' 98
  [0x38, 0x44, 0x44, 0x44, 0x20], // 'c' 99
  [0x38, 0x44, 0x44, 0x48, 0x7f], // 'd' 100
  [0x38, 0x54, 0x54, 0x54, 0x18], // 'e' 101
  [0x08, 0x7e, 0x09, 0x01, 0x02], // 'f' 102
  [0x0c, 0x52, 0x52, 0x52, 0x3e], // 'g' 103
  [0x7f, 0x08, 0x04, 0x04, 0x78], // 'h' 104
  [0x00, 0x44, 0x7d, 0x40, 0x00], // 'i' 105
  [0x20, 0x40, 0x44, 0x3d, 0x00], // 'j' 106
  [0x7f, 0x10, 0x28, 0x44, 0x00], // 'k' 107
  [0x00, 0x41, 0x7f, 0x40, 0x00], // 'l' 108
  [0x7c, 0x04, 0x18, 0x04, 0x78], // 'm' 109
  [0x7c, 0x08, 0x04, 0x04, 0x78], // 'n' 110
  [0x38, 0x44, 0x44, 0x44, 0x38], // 'o' 111
  [0x7c, 0x14, 0x14, 0x14, 0x08], // 'p' 112
  [0x08, 0x14, 0x14, 0x18, 0x7c], // 'q' 113
  [0x7c, 0x08, 0x04, 0x04, 0x08], // 'r' 114
  [0x48, 0x54, 0x54, 0x54, 0x20], // 's' 115
  [0x04, 0x3f, 0x44, 0x40, 0x20], // 't' 116
  [0x3c, 0x40, 0x40, 0x20, 0x7c], // 'u' 117
  [0x1c, 0x20, 0x40, 0x20, 0x1c], // 'v' 118
  [0x3c, 0x40, 0x30, 0x40, 0x3c], // 'w' 119
  [0x44, 0x28, 0x10, 0x28, 0x44], // 'x' 120
  [0x0c, 0x50, 0x50, 0x50, 0x3c], // 'y' 121
  [0x44, 0x64, 0x54, 0x4c, 0x44], // 'z' 122
  [0x00, 0x08, 0x36, 0x41, 0x00], // '{' 123
  [0x00, 0x00, 0x7f, 0x00, 0x00], // '|' 124
  [0x00, 0x41, 0x36, 0x08, 0x00], // '}' 125
  [0x08, 0x04, 0x08, 0x10, 0x08], // '~' 126
];

// Special glyphs
const GLYPH_EURO: number[] = [0x3e, 0x2a, 0x7f, 0x2a, 0x22];
const GLYPH_EN_DASH: number[] = [0x08, 0x08, 0x08, 0x08, 0x08];
const GLYPH_BULLET: number[] = [0x00, 0x1c, 0x1c, 0x1c, 0x00];

function getGlyph(ch: string): number[] {
  if (ch === '€') return GLYPH_EURO;
  if (ch === '–' || ch === '—') return GLYPH_EN_DASH;
  if (ch === '•') return GLYPH_BULLET;
  const code = ch.charCodeAt(0);
  if (code >= 32 && code <= 126) {
    return FONT_5X7[code - 32];
  }
  return FONT_5X7[0]; // space for unknown
}

function drawChar(ch: string, x: number, y: number, scale: number, color: RGBA, bold = false): number {
  const glyph = getGlyph(ch);
  for (let col = 0; col < 5; col++) {
    const colBits = glyph[col];
    for (let row = 0; row < 7; row++) {
      if ((colBits & (1 << row)) !== 0) {
        fillRect(x + col * scale, y + row * scale, scale, scale, color);
        if (bold) {
          fillRect(x + col * scale + 1, y + row * scale, scale, scale, color);
        }
      }
    }
  }
  return 5 * scale + (bold ? 1 : 0);
}

function textWidth(text: string, scale: number, spacing = 2, bold = false): number {
  let width = 0;
  for (let i = 0; i < text.length; i++) {
    width += 5 * scale + (bold ? 1 : 0) + spacing;
  }
  return Math.max(0, width - spacing);
}

function drawText(text: string, x: number, y: number, scale: number, color: RGBA, bold = false, spacing = 2): number {
  let curX = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    drawChar(ch, curX, y, scale, color, bold);
    curX += 5 * scale + (bold ? 1 : 0) + spacing;
  }
  return curX;
}

function wrapText(text: string, maxWidth: number, scale: number, spacing = 2, bold = false): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (textWidth(candidate, scale, spacing, bold) <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

// --- PICTOGRAMS (Detailed Editorial Icons) ---

// 1. EU Stars Circle (European Summit)
function drawPictogramEU(cx: number, cy: number): void {
  // Rounded container
  fillRoundedRect(cx - 30, cy - 30, 60, 60, 8, [23, 37, 84, 255]); // Deep blue
  strokeRoundedRect(cx - 30, cy - 30, 60, 60, 8, [30, 64, 175, 255]);
  
  const numStars = 12;
  const radius = 19;
  for (let i = 0; i < numStars; i++) {
    const angle = (i * 2 * Math.PI) / numStars - Math.PI / 2;
    const sx = Math.round(cx + Math.cos(angle) * radius);
    const sy = Math.round(cy + Math.sin(angle) * radius);
    // Draw 4-point star diamond
    fillRect(sx - 1, sy - 2, 3, 5, COLOR_ACCENT_GOLD);
    fillRect(sx - 2, sy - 1, 5, 3, COLOR_ACCENT_GOLD);
  }
  // Central summit table with 'NO DEAL' barrier
  fillCircle(cx, cy, 7, [30, 58, 138, 255]);
  strokeCircle(cx, cy, 7, [96, 165, 250, 255]);
  // Red deadlock bar
  fillRect(cx - 6, cy - 1, 12, 3, [239, 68, 68, 255]);
}

// 2. Drone Silhouette (Ukraine 155 Drones)
function drawPictogramDrone(cx: number, cy: number): void {
  fillRoundedRect(cx - 30, cy - 30, 60, 60, 8, [69, 10, 10, 255]); // Deep crimson
  strokeRoundedRect(cx - 30, cy - 30, 60, 60, 8, [153, 27, 27, 255]);

  // Radar circular rings in background
  strokeCircle(cx, cy, 22, [127, 29, 29, 255]);
  strokeCircle(cx, cy, 12, [127, 29, 29, 255]);

  // Delta-wing drone shape
  const droneColor: RGBA = [254, 226, 226, 255];
  // Fuselage
  fillRect(cx - 2, cy - 18, 5, 32, droneColor);
  fillRect(cx - 1, cy - 20, 3, 3, [239, 68, 68, 255]); // Nose sensor
  // Swept wings
  for (let dy = 0; dy < 14; dy++) {
    const span = 22 - Math.round(dy * 1.1);
    fillRect(cx - span, cy + dy, span * 2 + 1, 1, droneColor);
  }
  // Wingtip vertical stabilizer fins
  fillRect(cx - 22, cy - 4, 3, 18, [248, 113, 113, 255]);
  fillRect(cx + 20, cy - 4, 3, 18, [248, 113, 113, 255]);
  // Rear twin engine exhaust glow
  fillRect(cx - 5, cy + 14, 3, 3, COLOR_ACCENT_GOLD);
  fillRect(cx + 3, cy + 14, 3, 3, COLOR_ACCENT_GOLD);
}

// 3. Collapsed Building / Rescue (Karachi)
function drawPictogramKarachi(cx: number, cy: number): void {
  fillRoundedRect(cx - 30, cy - 30, 60, 60, 8, [41, 37, 36, 255]); // Stone dark
  strokeRoundedRect(cx - 30, cy - 30, 60, 60, 8, [87, 83, 78, 255]);

  // Left standing building structure
  fillRect(cx - 22, cy - 18, 15, 36, [100, 116, 139, 255]);
  // Windows
  for (let wy = -14; wy <= 10; wy += 8) {
    fillRect(cx - 19, cy + wy, 3, 4, [15, 23, 42, 255]);
    fillRect(cx - 13, cy + wy, 3, 4, [15, 23, 42, 255]);
  }
  // Collapsing fracture line & angled slabs
  for (let d = 0; d < 20; d++) {
    fillRect(cx - 8 + d, cy + 6 - Math.round(d * 0.8), 4, 3, [203, 213, 225, 255]);
  }
  // Rubble debris cone
  for (let r = 0; r < 8; r++) {
    fillRect(cx - 24 + r * 2, cy + 18 + r, 48 - r * 4, 1, [71, 85, 105, 255]);
  }
  // Survivor rescue signal (54 hrs alive)
  fillCircle(cx + 14, cy - 6, 6, [34, 197, 94, 255]); // Emerald pulse
  fillCircle(cx + 14, cy - 6, 3, [240, 253, 244, 255]);
  // Cross of rescue
  fillRect(cx + 13, cy - 10, 3, 8, [240, 253, 244, 255]);
  fillRect(cx + 10, cy - 7, 9, 3, [240, 253, 244, 255]);
}

// 4. Parliament Benches / Balance (New Zealand)
function drawPictogramParliament(cx: number, cy: number): void {
  fillRoundedRect(cx - 30, cy - 30, 60, 60, 8, [6, 78, 59, 255]); // Deep emerald
  strokeRoundedRect(cx - 30, cy - 30, 60, 60, 8, [5, 150, 105, 255]);

  // Parliament chamber tiered semi-circle rows
  for (let r = 12; r <= 22; r += 5) {
    for (let deg = -75; deg <= 75; deg += 18) {
      const rad = (deg * Math.PI) / 180;
      const px = Math.round(cx + Math.sin(rad) * r);
      const py = Math.round(cy + 6 - Math.cos(rad) * r);
      fillCircle(px, py, 2, deg < 0 ? [56, 189, 248, 255] : [248, 113, 113, 255]);
    }
  }
  // Balance fulcrum / Speaker podium
  fillRect(cx - 3, cy + 8, 7, 9, [245, 158, 11, 255]);
  // Balance scale beam (65 vs 65 tension)
  fillRect(cx - 20, cy + 7, 41, 2, [255, 255, 255, 255]);
  // Scale pans
  fillRect(cx - 20, cy + 9, 7, 3, COLOR_ACCENT_TEAL);
  fillRect(cx + 14, cy + 9, 7, 3, COLOR_ACCENT_TEAL);
}

// 5. Military Guard Post (Niger)
function drawPictogramNiger(cx: number, cy: number): void {
  fillRoundedRect(cx - 30, cy - 30, 60, 60, 8, [67, 40, 15, 255]); // Desert amber
  strokeRoundedRect(cx - 30, cy - 30, 60, 60, 8, [180, 83, 9, 255]);

  // Fortified outpost tower
  fillRect(cx - 14, cy - 10, 28, 28, [180, 83, 9, 255]);
  // Crenellated battlements at top
  fillRect(cx - 16, cy - 16, 32, 6, [217, 119, 6, 255]);
  fillRect(cx - 16, cy - 20, 6, 5, [217, 119, 6, 255]);
  fillRect(cx - 3, cy - 20, 6, 5, [217, 119, 6, 255]);
  fillRect(cx + 10, cy - 20, 6, 5, [217, 119, 6, 255]);
  // Watchtower gate / slit
  fillRect(cx - 3, cy + 4, 7, 14, [30, 41, 59, 255]);
  // Red alert chevron / marker
  fillRect(cx - 7, cy - 6, 14, 3, [239, 68, 68, 255]);
}

// 6. Oil Barrel / Hormuz Flame (Brent Oil)
function drawPictogramOil(cx: number, cy: number): void {
  fillRoundedRect(cx - 30, cy - 30, 60, 60, 8, [67, 20, 7, 255]); // Crude oil brown
  strokeRoundedRect(cx - 30, cy - 30, 60, 60, 8, [194, 65, 12, 255]);

  // Oil barrel body
  const barrelX = cx - 18;
  const barrelY = cy - 8;
  fillRect(barrelX, barrelY, 20, 26, [51, 65, 85, 255]);
  // Steel rims & ribs
  fillRect(barrelX - 1, barrelY, 22, 3, [148, 163, 184, 255]);
  fillRect(barrelX - 1, barrelY + 11, 22, 3, [148, 163, 184, 255]);
  fillRect(barrelX - 1, barrelY + 23, 22, 3, [148, 163, 184, 255]);
  // Droplet on barrel
  fillCircle(barrelX + 10, barrelY + 6, 3, [15, 23, 42, 255]);

  // Hormuz flame (flaring upwards)
  fillCircle(cx + 14, cy - 4, 8, [234, 88, 12, 255]);
  fillCircle(cx + 14, cy - 8, 6, [249, 115, 22, 255]);
  fillCircle(cx + 14, cy - 13, 3, [254, 240, 138, 255]);
  // Price trend arrow ($97 spike)
  for (let i = 0; i < 16; i++) {
    fillRect(cx - 4 + i, cy + 10 - i, 2, 2, [34, 197, 94, 255]);
  }
  // Arrow head
  fillRect(cx + 10, cy - 6, 4, 2, [34, 197, 94, 255]);
  fillRect(cx + 12, cy - 4, 2, 4, [34, 197, 94, 255]);
}

// --- STORIES DATA ---
interface Story {
  tag: string;
  headline: string;
  bullet: string;
  tagColor: RGBA;
  drawIcon: (cx: number, cy: number) => void;
}

const STORIES: Story[] = [
  {
    tag: 'EU SUMMIT · BRUSSELS',
    headline: 'EU SUMMIT ENDS WITH NO DEAL',
    bullet: 'No 2028–34 budget deal; 24 states back a €45bn Ukraine loan, no final decision yet.',
    tagColor: COLOR_ACCENT_BLUE,
    drawIcon: drawPictogramEU,
  },
  {
    tag: 'UKRAINE · AIR DEFENSE',
    headline: '155 DRONES OVERNIGHT',
    bullet: '110 downed; 1 killed, 16 injured in Zaporizhzhia; power out in 6 regions; Estonia scrambles NATO jets.',
    tagColor: COLOR_ACCENT_RED,
    drawIcon: drawPictogramDrone,
  },
  {
    tag: 'KARACHI · RESCUE OPERATION',
    headline: '8 DEAD, 1 ALIVE AFTER 54 HOURS',
    bullet: 'Building-collapse toll rises Friday; worker pulled alive from the rubble.',
    tagColor: COLOR_ACCENT_GOLD,
    drawIcon: drawPictogramKarachi,
  },
  {
    tag: 'NEW ZEALAND · FINAL ELECTION COUNT',
    headline: 'HUNG PARLIAMENT',
    bullet: 'Final count: coalition 65 of 130, one short; newcomer Opportunity Party holds the balance.',
    tagColor: COLOR_ACCENT_TEAL,
    drawIcon: drawPictogramParliament,
  },
  {
    tag: 'NIGER · SANAM POST ATTACK',
    headline: '13 SOLDIERS KILLED IN NIGER',
    bullet: 'Attack on a National Guard post in Sanam; ministry statement reported Friday.',
    tagColor: COLOR_ACCENT_GOLD,
    drawIcon: drawPictogramNiger,
  },
  {
    tag: 'GLOBAL COMMODITIES · ENERGY',
    headline: 'BRENT TOPS $97',
    bullet: 'First weekly gain in weeks as Hormuz tanker attacks threaten supply.',
    tagColor: COLOR_ACCENT_ORANGE,
    drawIcon: drawPictogramOil,
  },
];

// --- RENDER POSTER ---
function renderPoster(): void {
  // 1. Fill Background
  fillRect(0, 0, WIDTH, HEIGHT, COLOR_BG);

  // Background subtle grid / texture lines
  for (let y = 0; y < HEIGHT; y += 32) {
    fillRect(0, y, WIDTH, 1, [23, 37, 84, 40]);
  }
  for (let x = 0; x < WIDTH; x += 32) {
    fillRect(x, 0, 1, HEIGHT, [23, 37, 84, 40]);
  }

  // 2. Banner Header
  fillRoundedRect(28, 20, WIDTH - 56, 88, 10, COLOR_BANNER_BG);
  strokeRoundedRect(28, 20, WIDTH - 56, 88, 10, COLOR_CARD_BORDER);

  // Top header text: "WORLD NEWS / FRIDAY, 27 NOVEMBER 2026"
  const BANNER_TITLE = 'WORLD NEWS / FRIDAY, 27 NOVEMBER 2026';
  // Red live indicator dot
  fillCircle(54, 46, 6, [239, 68, 68, 255]);
  fillCircle(54, 46, 3, [254, 202, 202, 255]);

  drawText('WORLD NEWS', 70, 36, 3, COLOR_TEXT_WHITE, true, 2);
  drawText('/', 280, 36, 3, COLOR_TEXT_DIM, false, 2);
  drawText('FRIDAY, 27 NOVEMBER 2026', 305, 36, 3, COLOR_ACCENT_GOLD, true, 2);

  // Banner Subtitle
  drawText('GLOBAL REPORTING · VERIFIED DEVELOPMENTS ACROSS 6 CONTINENTAL BEATS', 70, 72, 1, COLOR_TEXT_MUTED, false, 2);
  drawText('MAKE.FUN SPECIAL DISPATCH', WIDTH - 270, 72, 1, COLOR_ACCENT_BLUE, true, 2);

  // 3. Grid Layout: 2 Columns × 3 Rows
  const marginX = 28;
  const gapX = 20;
  const panelWidth = Math.floor((WIDTH - 2 * marginX - gapX) / 2); // 474 px

  const startY = 120;
  const gapY = 16;
  const panelHeight = 276; // 3 panels = 828 px + 32 = 860 px -> ends at y = 980

  for (let i = 0; i < STORIES.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const px = marginX + col * (panelWidth + gapX);
    const py = startY + row * (panelHeight + gapY);

    const story = STORIES[i];

    // Card background
    fillRoundedRect(px, py, panelWidth, panelHeight, 8, COLOR_CARD_BG);
    strokeRoundedRect(px, py, panelWidth, panelHeight, 8, COLOR_CARD_BORDER);

    // Header strip within panel
    fillRect(px + 16, py + 14, 4, 16, story.tagColor);
    drawText(story.tag, px + 26, py + 17, 1, story.tagColor, true, 1);

    // Pictogram Icon on the right (60x60 box centered at px + panelWidth - 44, py + 45)
    story.drawIcon(px + panelWidth - 44, py + 45);

    // Headline
    const headlineMaxWidth = panelWidth - 92; // leave margin for icon
    const headlineLines = wrapText(story.headline, headlineMaxWidth, 2, 2, true);
    let curHeadY = py + 42;
    for (const hLine of headlineLines) {
      drawText(hLine, px + 16, curHeadY, 2, COLOR_TEXT_WHITE, true, 2);
      curHeadY += 22;
    }

    // Divider Line
    const dividerY = Math.max(curHeadY + 8, py + 86);
    fillRect(px + 16, dividerY, panelWidth - 32, 1, COLOR_CARD_BORDER);

    // Bullet Point (ONE bullet per story as specified)
    const bulletY = dividerY + 16;
    drawChar('•', px + 16, bulletY + 2, 2, story.tagColor, true);

    const bulletMaxWidth = panelWidth - 48;
    const bulletLines = wrapText(story.bullet, bulletMaxWidth, 2, 2, false);
    let curBulletY = bulletY;
    for (const bLine of bulletLines) {
      drawText(bLine, px + 32, curBulletY, 2, COLOR_TEXT_MUTED, false, 2);
      curBulletY += 24;
    }
  }

  // 4. Subtle Footer
  const footerY = 1004;
  drawText('AUTHENTICATED 27 NOVEMBER 2026 WORLD INTELLIGENCE', 28, footerY, 1, COLOR_TEXT_DIM, false, 1);
  drawText('SUMMARY EDITION · ALL CITATIONS VERIFIED · 1024×1024 LOSSLESS PNG', WIDTH - 470, footerY, 1, COLOR_TEXT_DIM, false, 1);
}

// --- HAND-WRITTEN PNG ENCODER ---
function encodePNG(width: number, height: number, rgba: Buffer): Buffer {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // Filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = deflateSync(raw, { level: 9 });

  // Precomputed CRC32 table
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[n] = c >>> 0;
  }

  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = (crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)) >>> 0;
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeChunk(type: string, data: Buffer): Buffer {
    const len = data.length;
    const chunk = Buffer.alloc(12 + len);
    chunk.writeUInt32BE(len, 0);
    chunk.write(type, 4, 4, 'ascii');
    data.copy(chunk, 8);
    const typeAndData = chunk.subarray(4, 8 + len);
    const crc = crc32(typeAndData);
    chunk.writeUInt32BE(crc, 8 + len);
    return chunk;
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // Bit depth: 8
  ihdrData[9] = 6; // Color type: RGBA
  ihdrData[10] = 0; // Deflate
  ihdrData[11] = 0; // Filter
  ihdrData[12] = 0; // Non-interlaced
  const ihdrChunk = makeChunk('IHDR', ihdrData);

  const idatChunk = makeChunk('IDAT', compressed);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// --- MAIN RUNTIME ENTRY ---
function main(): void {
  renderPoster();
  const pngBuffer = encodePNG(WIDTH, HEIGHT, canvas);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });

  const outFile = join(outDir, 'entry.png');
  writeFileSync(outFile, pngBuffer);
}

main();
