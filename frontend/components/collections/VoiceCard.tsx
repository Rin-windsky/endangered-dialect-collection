"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import type { ItemDetail } from "@/lib/types";
import {
  CONTENT_TYPE_LABEL,
  SITE_FULL_NAME,
  SITE_SLOGAN,
  formatDuration,
} from "@/lib/constants";
import {
  buildMountainPath,
  firstNote,
  monthOf,
  placeholderAmplitude,
  sanitizeFileName,
  solarTermLabel,
  wrapText,
} from "@/lib/voice-card";
import { useToast } from "@/lib/providers/toast-provider";
import { htmlHref } from "@/lib/route-params";
import { DialogShell } from "@/components/ui/Modal";

const CARD_WIDTH = 720;
const CARD_HEIGHT = 780;
const SERIF =
  '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", "Times New Roman", serif';

const CONTENT_X = 44;
const CONTENT_RIGHT = 676;
const CONTENT_WIDTH = CONTENT_RIGHT - CONTENT_X;

function creditName(item: ItemDetail) {
  return item.submitterCredit.mode === "nickname" && item.submitterCredit.name
    ? item.submitterCredit.name
    : "匿名";
}

function VoiceCardSvg({
  item,
  qrDataUrl,
  svgRef,
  leaf = false,
  amplitude,
}: {
  item: ItemDetail;
  qrDataUrl: string | null;
  svgRef: RefObject<SVGSVGElement | null>;
  leaf?: boolean;
  amplitude?: number[];
}) {
  const rawId = useId();
  const defsId = `vc-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const titleLines = wrapText(item.title, 17, 2);
  const summaryLines = wrapText(item.summary, 36.5, 2);
  const noteText =
    firstNote(item.cultureContext, 2, 96) ||
    item.translationZh?.trim() ||
    item.summary;
  const noteLines = wrapText(noteText, 38, 2);
  const category = [
    item.language?.name,
    item.region.name,
    CONTENT_TYPE_LABEL[item.contentType],
  ]
    .filter(Boolean)
    .join(" · ");

  const titleBaseY = 150;
  const titleLineHeight = 44;
  const summaryLineHeight = 31;
  const summaryBaseY = titleBaseY + (titleLines.length - 1) * titleLineHeight + 40;
  const noteLabelBaseY = summaryBaseY + (summaryLines.length - 1) * summaryLineHeight + 32;
  const noteBodyBaseY = noteLabelBaseY + 25;
  const noteBodyLineHeight = 28;
  const noteEndY = noteBodyBaseY + (noteLines.length - 1) * noteBodyLineHeight;

  const categoryY = 108;
  const titleY = titleBaseY;
  const summaryY = summaryBaseY;
  const noteLabelY = noteLabelBaseY;
  const noteBodyY = noteBodyBaseY;
  const noteRuleEndY = noteEndY + 8;

  const mountainHeight = 88;
  const middleHeight = 170;
  const qrY = 575;
  const bandTop = noteEndY + 22;
  const bandBottom = qrY - 20;
  const mountainY = Math.max(
    bandTop,
    Math.min(
      bandBottom - middleHeight,
      Math.round((bandTop + bandBottom - middleHeight) / 2),
    ),
  );
  const captionY = mountainY + 102;
  const metaDividerY = mountainY + 120;
  const collectionY = mountainY + 144;
  const solarY = mountainY + 170;

  const mountainPath = buildMountainPath(
    amplitude?.length ? amplitude : placeholderAmplitude(item.id),
    CONTENT_WIDTH,
    mountainHeight,
  );

  return (
    <svg
      ref={svgRef}
      className="voice-card-svg"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}
      width={CARD_WIDTH}
      height={CARD_HEIGHT}
      role="img"
      aria-label={`${item.title}的方言声音卡`}
    >
      <title>{`${item.title} · 声音卡`}</title>
      <defs>
        <clipPath id={`${defsId}-clip`}>
          <rect width={CARD_WIDTH} height={CARD_HEIGHT} rx={6} />
        </clipPath>
        <pattern
          id={`${defsId}-grain`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 5.5H6"
            stroke="#463a2c"
            strokeOpacity={0.025}
            strokeWidth={0.6}
          />
        </pattern>
        <linearGradient
          id={`${defsId}-mountain`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop offset="0" stopColor="#4a4238" stopOpacity={0.22} />
          <stop offset="1" stopColor="#4a4238" stopOpacity={0.04} />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${defsId}-clip)`}>
        <rect width={CARD_WIDTH} height={CARD_HEIGHT} fill="#f7f1e3" />
        <rect
          width={CARD_WIDTH}
          height={CARD_HEIGHT}
          fill={`url(#${defsId}-grain)`}
        />
      </g>

      <rect
        x={0.5}
        y={0.5}
        width={CARD_WIDTH - 1}
        height={CARD_HEIGHT - 1}
        rx={6}
        fill="none"
        stroke="#463a2c"
        strokeOpacity={0.16}
        strokeWidth={1}
      />

      <text
        x={CONTENT_X}
        y={52}
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={16}
        letterSpacing={2.88}
      >
        {SITE_FULL_NAME}
      </text>

      <rect x={646} y={32} width={30} height={30} rx={2} fill="#a44733" />
      <text
        x={661}
        y={45}
        textAnchor="middle"
        fill="#ffffff"
        fontFamily={SERIF}
        fontSize={12}
        fontWeight={600}
      >
        乡
      </text>
      <text
        x={661}
        y={59}
        textAnchor="middle"
        fill="#ffffff"
        fontFamily={SERIF}
        fontSize={12}
        fontWeight={600}
      >
        音
      </text>

      <line
        x1={CONTENT_X}
        y1={78}
        x2={CONTENT_RIGHT}
        y2={78}
        stroke="#463a2c"
        strokeOpacity={0.12}
      />

      <text
        x={CONTENT_X}
        y={categoryY}
        fill="#4a4238"
        fontFamily={SERIF}
        fontSize={16}
        letterSpacing={1.6}
      >
        {category}
      </text>

      {titleLines.map((line, index) => (
        <text
          key={`${line}-${index}`}
          x={CONTENT_X}
          y={titleY + index * titleLineHeight}
          fill="#26221c"
          fontFamily={SERIF}
          fontSize={35}
          fontWeight={900}
          letterSpacing={1.4}
        >
          {line}
        </text>
      ))}

      {summaryLines.map((line, index) => (
        <text
          key={`${line}-${index}`}
          x={CONTENT_X}
          y={summaryY + index * summaryLineHeight}
          fill="#4a4238"
          fontFamily={SERIF}
          fontSize={17}
        >
          {line}
        </text>
      ))}

      {noteLines.length ? (
        <>
          <line
            x1={CONTENT_X}
            y1={noteLabelY - 12}
            x2={CONTENT_X}
            y2={noteRuleEndY}
            stroke="#a44733"
            strokeWidth={2}
          />
          <text
            x={CONTENT_X + 14}
            y={noteLabelY}
            fill="#a44733"
            fontFamily={SERIF}
            fontSize={13}
            letterSpacing={0.78}
          >
            案源笔记
          </text>
          {noteLines.map((line, index) => (
            <text
              key={`${line}-${index}`}
              x={CONTENT_X + 14}
              y={noteBodyY + index * noteBodyLineHeight}
              fill="#5a5148"
              fontFamily={SERIF}
              fontSize={16}
            >
              {line}
            </text>
          ))}
        </>
      ) : null}

      <svg
        x={CONTENT_X}
        y={mountainY}
        width={CONTENT_WIDTH}
        height={mountainHeight}
        viewBox={`0 0 ${CONTENT_WIDTH} ${mountainHeight}`}
        aria-hidden="true"
      >
        <path d={mountainPath} fill={`url(#${defsId}-mountain)`} />
        <path
          d={mountainPath}
          fill="none"
          stroke="#463a2c"
          strokeOpacity={0.35}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
      </svg>

      <text
        x={CONTENT_X}
        y={captionY}
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={13}
        letterSpacing={1.04}
      >
        录音原声
      </text>
      <text
        x={CONTENT_RIGHT}
        y={captionY}
        textAnchor="end"
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={13}
        letterSpacing={0.4}
      >
        {item.durationSeconds ? formatDuration(item.durationSeconds) : "时长未知"}
      </text>

      <line
        x1={CONTENT_X}
        y1={metaDividerY}
        x2={CONTENT_RIGHT}
        y2={metaDividerY}
        stroke="#463a2c"
        strokeOpacity={0.12}
      />

      <text
        x={CONTENT_X}
        y={collectionY}
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={15}
        letterSpacing={0.4}
      >
        讲述者 · {creditName(item)}
      </text>
      <text
        x={CONTENT_RIGHT}
        y={collectionY}
        textAnchor="end"
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={15}
        letterSpacing={0.4}
      >
        收录于 {monthOf(item.publishedAt)}
      </text>

      <path
        d={`M44 ${solarY - 10}H54V${solarY - 4}H48V${solarY}H44Z`}
        fill="none"
        stroke="#8c8172"
        strokeWidth={1}
      />
      <text
        x={62}
        y={solarY}
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={13}
        letterSpacing={0.4}
      >
        录于{solarTermLabel(item.publishedAt)}
      </text>

      {leaf ? (
        <>
          <g transform="translate(548 592) rotate(-12 28 36)">
            <path
              d="M28 2C46 16 52 38 46 58C40 70 28 72 28 72C28 72 16 70 10 58C4 38 10 16 28 2Z"
              fill="#8a7358"
              fillOpacity={0.12}
              stroke="#8a7358"
              strokeOpacity={0.28}
              strokeWidth={1}
            />
            <path
              d="M28 8V66"
              fill="none"
              stroke="#8a7358"
              strokeOpacity={0.28}
              strokeWidth={1}
            />
            <path
              d="M28 24C20 28 15 34 12 42M28 36C36 40 41 46 44 54M28 24C36 28 41 34 44 42M28 36C20 40 15 46 12 54"
              fill="none"
              stroke="#8a7358"
              strokeOpacity={0.24}
              strokeWidth={1}
            />
          </g>
          <text
            x={548}
            y={680}
            fill="#8c8172"
            fontFamily={SERIF}
            fontSize={11}
            letterSpacing={0.3}
          >
            采集地 · 福州
          </text>
        </>
      ) : null}

      <rect
        x={43.5}
        y={qrY - 0.5}
        width={81}
        height={81}
        fill="#ffffff"
        stroke="#463a2c"
        strokeOpacity={0.15}
        strokeWidth={1}
      />
      {qrDataUrl ? (
        <image
          href={qrDataUrl}
          x={44}
          y={qrY}
          width={80}
          height={80}
          preserveAspectRatio="xMidYMid meet"
          style={{ imageRendering: "pixelated" }}
        />
      ) : (
        <text
          x={84}
          y={qrY + 45}
          textAnchor="middle"
          fill="#8c8172"
          fontFamily={SERIF}
          fontSize={11}
        >
          载入中…
        </text>
      )}

      <text
        x={148}
        y={qrY + 32}
        fill="#4a4238"
        fontFamily={SERIF}
        fontSize={16}
        fontWeight={500}
        letterSpacing={0.4}
      >
        扫码听原声
      </text>
      <text
        x={148}
        y={qrY + 60}
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={13}
        letterSpacing={0.78}
      >
        {SITE_FULL_NAME}
      </text>

      <text
        x={CARD_WIDTH / 2}
        y={738}
        textAnchor="middle"
        fill="#8c8172"
        fontFamily={SERIF}
        fontSize={13}
        letterSpacing={2.6}
      >
        {SITE_SLOGAN}
      </text>
    </svg>
  );
}

export function VoiceCardDialog({
  item,
  onClose,
  leaf = false,
  amplitude,
}: {
  item: ItemDetail;
  onClose: () => void;
  leaf?: boolean;
  amplitude?: number[];
}) {
  const { toast } = useToast();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [shareUrl, setShareUrl] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setShareUrl(`${window.location.origin}${htmlHref("/collections/detail")}?id=${encodeURIComponent(item.id)}`);
  }, [item.id]);

  useEffect(() => {
    if (!shareUrl) return;
    let active = true;
    import("qrcode")
      .then(({ toDataURL }) =>
        toDataURL(shareUrl, {
          errorCorrectionLevel: "M",
          margin: 2,
          width: 288,
          color: { dark: "#000000", light: "#ffffff" },
        }),
      )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [shareUrl]);

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast("链接已复制", "success");
    } catch {
      toast("复制失败，请手动复制地址栏链接", "error");
    }
  };

  const saveImage = async () => {
    const svg = svgRef.current;
    if (!svg || saving) return;
    setSaving(true);
    const objectUrl = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(svg)], {
        type: "image/svg+xml;charset=utf-8",
      }),
    );
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("card render failed"));
        image.src = objectUrl;
      });

      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = CARD_WIDTH * scale;
      canvas.height = CARD_HEIGHT * scale;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("canvas unavailable");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("image export failed");

      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = `${sanitizeFileName(`乡音声音卡-${item.title}`) || "乡音声音卡"}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
      toast("声音卡已保存", "success");
    } catch {
      toast("保存失败，请稍后重试", "error");
    } finally {
      URL.revokeObjectURL(objectUrl);
      setSaving(false);
    }
  };

  return (
    <DialogShell
      className="voice-card-dialog"
      title="声音卡"
      description="一张干净的田野采集记录卡。二维码指向这件收藏，扫码即可听到原声。"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={copyLink} disabled={!shareUrl}>
            复制链接
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={saveImage}
            disabled={!qrDataUrl || saving}
          >
            {saving ? "保存中…" : "保存图片"}
          </button>
        </>
      }
    >
      <div className="voice-card-preview">
        <VoiceCardSvg
          item={item}
          qrDataUrl={qrDataUrl}
          svgRef={svgRef}
          leaf={leaf}
          amplitude={amplitude}
        />
      </div>
      <p className="voice-card-tip">保存后可发到相册或聊天中，图片里的二维码仍能回到这段声音。</p>
    </DialogShell>
  );
}