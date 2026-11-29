import type { SVGProps } from "react";

/**
 * 品牌标记：一方朱印收住一管横笛，笛尾三声余波渐隐，印上一轮淡月——
 * 月是故乡明，笛声正在远去，而这里是收藏它的地方。
 * 站头、登录页与 favicon 共用同一图形，保证品牌意象一致。
 */
export function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      focusable="false"
      aria-hidden="true"
      {...props}
    >
      {/* 印面：右下收笔留一方小缺口，取刻印随手之势 */}
      <path d="M12 0H52Q64 0 64 12V60Q64 64 60 64H12Q0 64 0 52V12Q0 0 12 0Z" fill="#a44733" />
      {/* 淡月：月是故乡明 */}
      <circle cx="18" cy="18.5" r="2.4" fill="#fbf5e9" opacity="0.62" />
      {/* 余音：三重弧线自笛尾散出，由实而虚 */}
      <g fill="none" stroke="#fbf5e9" strokeLinecap="round">
        <path d="M44.4 34.4A5 5 0 0 1 44.4 43.6" strokeWidth="2.8" />
        <path d="M44.4 29.4A10 10 0 0 1 44.4 48.6" strokeWidth="2.3" opacity="0.62" />
        <path d="M44.4 24.4A15 15 0 0 1 44.4 53.6" strokeWidth="1.9" opacity="0.32" />
      </g>
      {/* 横笛：贯穿印面，吹口在左，笛孔渐小作远近 */}
      <rect x="9" y="35.4" width="36.4" height="7.2" rx="3.6" fill="#fbf5e9" />
      <ellipse cx="13.9" cy="39" rx="2.2" ry="1.4" fill="#a44733" />
      <g fill="#a44733">
        <circle cx="19.6" cy="39" r="1.9" />
        <circle cx="24.9" cy="39" r="1.82" />
        <circle cx="30.1" cy="39" r="1.74" />
        <circle cx="35" cy="39" r="1.66" />
        <circle cx="39.4" cy="39" r="1.58" />
      </g>
    </svg>
  );
}
