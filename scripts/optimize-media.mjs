// 部署用媒体压缩：视频转 VP9、图片重采样、音频降码率。
// 输出到 .deploy/mock，保留 public/ 原始文件不动。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "public", "mock");
const OUT = path.join(ROOT, ".deploy", "mock");

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const VIDEO_EXT = new Set([".webm", ".mp4"]);
const AUDIO_EXT = new Set([".mp3", ".m4a", ".wav"]);

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

async function optimizeImage(src, dest) {
  const ext = path.extname(src).toLowerCase();
  let pipeline = sharp(src).rotate().resize({ width: 1600, withoutEnlargement: true });
  if (ext === ".jpg" || ext === ".jpeg") pipeline = pipeline.jpeg({ quality: 78, mozjpeg: true });
  else if (ext === ".webp") pipeline = pipeline.webp({ quality: 76 });
  else pipeline = pipeline.png({ compressionLevel: 9 });
  await pipeline.toFile(dest);
}

function optimizeVideo(src, dest) {
  execFileSync(ffmpeg, [
    "-y", "-i", src,
    "-t", "15",
    "-vf", "scale='min(854,iw)':-2,fps=24",
    "-c:v", "libvpx-vp9", "-crf", "44", "-b:v", "0",
    "-deadline", "good", "-cpu-used", "5", "-row-mt", "1",
    "-an",
    dest,
  ], { stdio: "ignore" });
}

function optimizeAudio(src, dest) {
  const ext = path.extname(src).toLowerCase();
  if (ext === ".wav") {
    fs.copyFileSync(src, dest);
    return;
  }
  const args = ["-y", "-i", src, "-ac", "1"];
  if (ext === ".m4a") args.push("-c:a", "aac", "-b:a", "64k");
  else args.push("-c:a", "libmp3lame", "-b:a", "64k");
  args.push(dest);
  execFileSync(ffmpeg, args, { stdio: "ignore" });
}

async function run() {
  const mb = (bytes) => `${(bytes / 1048576).toFixed(1)}MB`;
  let before = 0;
  let after = 0;

  for (const dirName of ["audio", "visuals"]) {
    const srcDir = path.join(SRC, dirName);
    const outDir = path.join(OUT, dirName);
    ensureDir(outDir);
    for (const file of fs.readdirSync(srcDir)) {
      const src = path.join(srcDir, file);
      if (!fs.statSync(src).isFile()) continue;
      const dest = path.join(outDir, file);
      const ext = path.extname(file).toLowerCase();
      before += fs.statSync(src).size;
      if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs) {
        after += fs.statSync(dest).size;
        continue;
      }
      const label = `${dirName}/${file}`;
      if (IMAGE_EXT.has(ext)) await optimizeImage(src, dest);
      else if (VIDEO_EXT.has(ext)) optimizeVideo(src, dest);
      else if (AUDIO_EXT.has(ext)) optimizeAudio(src, dest);
      else fs.copyFileSync(src, dest);
      after += fs.statSync(dest).size;
      console.log(`ok ${label} -> ${mb(fs.statSync(dest).size)}`);
    }
  }

  console.log(`total ${mb(before)} -> ${mb(after)}`);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
