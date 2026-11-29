export const VOICE_CARD_WIDTH = 720;
export const VOICE_CARD_HEIGHT = 780;
export const MOUNTAIN_WIDTH = 632;
export const MOUNTAIN_HEIGHT = 88;
export const MOUNTAIN_POINTS = 64;

function hashSeed(text: string) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function placeholderAmplitude(seedText = "xiangyin"): number[] {
  const random = mulberry32(hashSeed(seedText));
  return Array.from({ length: MOUNTAIN_POINTS }, (_, index) => {
    const progress = index / (MOUNTAIN_POINTS - 1);
    const envelope = 0.35 + 0.65 * Math.sin(Math.PI * progress);
    const ridge =
      0.56 +
      0.24 * Math.sin(progress * Math.PI * 4.6 + 0.7) +
      0.14 * Math.sin(progress * Math.PI * 9.3 + 1.4) +
      (random() - 0.5) * 0.18;
    return Math.max(0.06, ridge * envelope);
  });
}

export function resampleAmplitude(amplitude: number[], points = MOUNTAIN_POINTS): number[] {
  if (!amplitude.length) return [];
  if (amplitude.length === points) return amplitude.slice();

  return Array.from({ length: points }, (_, index) => {
    const position = (index / (points - 1)) * (amplitude.length - 1);
    const left = Math.floor(position);
    const right = Math.ceil(position);
    const fraction = position - left;
    const start = Number(amplitude[left]) || 0;
    const end = Number(amplitude[right]) || 0;
    return start + (end - start) * fraction;
  });
}

function normalizeValues(values: number[]): number[] | null {
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max - min < 1e-6) return null;
  return values.map((value) => (value - min) / (max - min));
}

export function normalizeAmplitude(
  amplitude: number[],
  fallbackSeed = "xiangyin",
): number[] {
  const sampled = resampleAmplitude(amplitude);
  const normalized = normalizeValues(sampled);
  if (normalized) return normalized;

  const placeholder = resampleAmplitude(placeholderAmplitude(fallbackSeed));
  return normalizeValues(placeholder) ?? placeholder.map(() => 0.5);
}

export function buildMountainPath(
  amplitude: number[],
  width = MOUNTAIN_WIDTH,
  height = MOUNTAIN_HEIGHT,
): string {
  const values = normalizeAmplitude(amplitude);
  const step = width / (values.length - 1);
  let path = `M0 ${height}`;

  values.forEach((value, index) => {
    const x = index * step;
    const y = height - value * (height - 8);
    path += ` L${x.toFixed(2)} ${y.toFixed(2)}`;
  });

  path += ` L${width} ${height} Z`;
  return path;
}

function charWidth(char: string) {
  if (/\s/.test(char)) return 0.3;
  if (/[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(char)) return 1;
  return 0.55;
}

export function wrapText(text: string, maxEm: number, maxLines: number): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  const lines: string[] = [];
  let line = "";
  let width = 0;
  let truncated = false;

  for (const char of normalized) {
    const charSize = charWidth(char);
    if (width + charSize > maxEm && line) {
      lines.push(line.trimEnd());
      line = "";
      width = 0;
      if (lines.length === maxLines) {
        truncated = true;
        break;
      }
    }
    line += char;
    width += charSize;
  }

  if (!truncated && line.trim()) lines.push(line.trimEnd());

  for (let index = 1; index < lines.length; index += 1) {
    if (/^[，。！？、；：,.!?;:）】》」』”’…]/u.test(lines[index])) {
      lines[index - 1] += lines[index];
      lines.splice(index, 1);
      index -= 1;
    }
  }

  if (truncated && lines.length) {
    const last = lines[lines.length - 1].replace(/[，、；：,;:\s]+$/u, "");
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}

export function firstNote(text: string | null, maxSentences = 2, maxChars = 96): string {
  if (!text) return "";

  const firstParagraph = text.split(/\n+/).find((line) => line.trim()) ?? "";
  const cleaned = firstParagraph
    .replace(/[（(][^）)]{0,100}[）)]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const sentences = cleaned.match(/[^。！？!?]+[。！？!?]?/g) ?? [];
  const useful = sentences.filter(
    (sentence) =>
      !/(Wikimedia|CC0|CC BY|许可|协议|来源|本音频源自|本音频采用)/i.test(sentence),
  );
  const selected = (useful.length ? useful : sentences)
    .slice(0, maxSentences)
    .join("")
    .trim();
  const clipped = selected.length > maxChars ? `${selected.slice(0, maxChars)}…` : selected;
  return clipped;
}

export function monthOf(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}`;
}

const SOLAR_TERMS: [string, number, number][] = [
  ["小寒", 1, 5],
  ["大寒", 1, 20],
  ["立春", 2, 4],
  ["雨水", 2, 18],
  ["惊蛰", 3, 5],
  ["春分", 3, 20],
  ["清明", 4, 4],
  ["谷雨", 4, 20],
  ["立夏", 5, 5],
  ["小满", 5, 21],
  ["芒种", 6, 5],
  ["夏至", 6, 21],
  ["小暑", 7, 7],
  ["大暑", 7, 22],
  ["立秋", 8, 7],
  ["处暑", 8, 23],
  ["白露", 9, 7],
  ["秋分", 9, 23],
  ["寒露", 10, 8],
  ["霜降", 10, 23],
  ["立冬", 11, 7],
  ["小雪", 11, 22],
  ["大雪", 12, 7],
  ["冬至", 12, 21],
];

export function solarTermLabel(iso: string | null | undefined) {
  if (!iso) return "霜降";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "霜降";

  const year = date.getFullYear();
  let current = "冬至";
  for (const [name, month, day] of SOLAR_TERMS) {
    if (date.getTime() >= Date.UTC(year, month - 1, day)) current = name;
  }
  return current;
}

export function sanitizeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
}