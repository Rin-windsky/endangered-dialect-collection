"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";

export type VideoPlayerHandle = {
  seekTo: (seconds: number) => void;
};

type Props = {
  src: string;
  onPlayStart?: () => void;
  onTimeUpdate?: (time: number) => void;
  onPlayingChange?: (playing: boolean) => void;
};

export const VideoPlayer = forwardRef<VideoPlayerHandle, Props>(function VideoPlayer(
  { src, onPlayStart, onTimeUpdate, onPlayingChange },
  ref,
) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    return () => {
      videoRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    setError(false);
  }, [src, attempt]);

  useImperativeHandle(ref, () => ({
    seekTo: (seconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.currentTime = Math.max(0, Math.min(seconds, video.duration || seconds));
      onTimeUpdate?.(video.currentTime);
    },
  }));

  if (!src) {
    return (
      <div className="player player-error" role="alert">
        <Icon name="alert" size={20} />
        <span>视频暂不可用</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="video-content-error" role="alert">
        <span>视频加载失败，请重试</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setError(false);
            setAttempt((value) => value + 1);
          }}
        >
          <Icon name="refresh" size={14} />
          重试
        </button>
      </div>
    );
  }

  return (
    <div className="video-content">
      <video
        ref={videoRef}
        key={`${src}-${attempt}`}
        src={src}
        controls
        playsInline
        preload="metadata"
        onPlay={() => {
          onPlayStart?.();
          onPlayingChange?.(true);
        }}
        onPause={() => onPlayingChange?.(false)}
        onEnded={() => {
          onPlayingChange?.(false);
          onTimeUpdate?.(0);
        }}
        onTimeUpdate={(event) => onTimeUpdate?.(event.currentTarget.currentTime)}
        onError={() => {
          setError(true);
          onPlayingChange?.(false);
        }}
      />
    </div>
  );
});