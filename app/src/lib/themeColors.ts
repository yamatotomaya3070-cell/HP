// 任意のブランドカラーから、テンプレが使う配色一式（CSS変数）を導く純関数。
// 事業所は「黄色」「水色」「#e91e63」など1〜2色を伝えるだけでよく、
// 濃淡（ボタンのホバー色・背景の淡色・ヒーローのグラデーション）はここで自動計算する。

import { HEX_COLOR, type SiteData } from "./siteData.js";

type Rgb = [number, number, number];

/** 白文字を載せる主色の最低コントラスト比。 */
const MIN_CONTRAST = 3;

function toRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: Rgb): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** 白(amount>0)または黒(amount<0)へ寄せる。amount は 0〜1。 */
export function mix(hex: string, amount: number): string {
  const [r, g, b] = toRgb(hex);
  const target = amount >= 0 ? 255 : 0;
  const t = Math.abs(amount);
  return toHex([r + (target - r) * t, g + (target - g) * t, b + (target - b) * t]);
}

/** 相対輝度（WCAG）。 */
function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * 白背景に白文字ボタンを載せても読めるよう、明るすぎる色（黄色など）は
 * 文字色として使える濃さまで自動で沈める（太字ボタン基準＝コントラスト比 3.0。WCAG 大きい文字の基準）。
 */
export function readablePrimary(hex: string): string {
  let color = hex;
  for (let i = 0; i < 12 && (1.05 / (luminance(color) + 0.05)) < MIN_CONTRAST; i += 1) {
    color = mix(color, -0.08);
  }
  return color;
}

/** 任意色指定があれば CSS 変数を返す（無ければ null＝プリセットのCSSを使う）。 */
export function themeStyleVars(theme: SiteData["theme"]): Record<string, string> | null {
  const base = theme.primary && HEX_COLOR.test(theme.primary) ? theme.primary : null;
  const accentRaw = theme.accent && HEX_COLOR.test(theme.accent) ? theme.accent : null;
  if (!base && !accentRaw) return null;

  const vars: Record<string, string> = {};
  if (base) {
    const primary = readablePrimary(base);
    vars["--primary"] = primary;
    vars["--primary-strong"] = mix(primary, -0.22);
    vars["--tint"] = mix(base, 0.88);
    vars["--hero-a"] = mix(base, 0.92);
    vars["--hero-b"] = mix(base, 0.8);
  }
  const accent = accentRaw ?? (base ? mix(base, 0.25) : null);
  if (accent) {
    vars["--accent"] = accent;
    if (!base) vars["--hero-b"] = mix(accent, 0.82);
  }
  return vars;
}

/** 書体指定 → font-family。 */
export function fontFamily(font: SiteData["theme"]["font"]): string | null {
  switch (font) {
    case "rounded":
      return '"Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", "Zen Maru Gothic", "Yu Gothic", Meiryo, sans-serif';
    case "mincho":
      return '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
    default:
      return null;
  }
}
