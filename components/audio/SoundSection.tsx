"use client";

import { useRef, useState } from "react";
import type { MediaType, SubtitleSegment, VisualType } from "@/lib/types";
import { usePlayback } from "@/lib/providers/playback-provider";
import { AudioPlayer, type AudioPlayerHandle } from "./AudioPlayer";
import { VideoPlayer, type VideoPlayerHandle } from "./VideoPlayer";
import { SubtitleTrack } from "./SubtitleTrack";
import { VisualStage } from "./VisualStage";

export function SoundSection({
  audioUrl,
  mediaType,
  duration,
  title,
  subtitles,
  visualType,
  visualUrl,
}: {
  audioUrl: string;
  mediaType: MediaType;
  duration: number | null;
  title: string;
  subtitles: SubtitleSegment[];
  visualType: VisualType | null;
  visualUrl: string | null;
}) {
  const audioRef = useRef<AudioPlayerHandle | null>(null);
  const videoRef = useRef<VideoPlayerHandle | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const playback = usePlayback();
  const isVideo = mediaType === "video";

  return (
    <div className="sound-section">
      {visualType && visualUrl ? (
        <VisualStage type={visualType} url={visualUrl} alt={`${title} 主视觉`} variant="detail" className="sound-visual" />
      ) : null}
      <div className="sound-player-wrap">
        {isVideo ? (
          <VideoPlayer
            ref={videoRef}
            src={audioUrl}
            onPlayStart={() => playback.stop()}
            onTimeUpdate={setCurrentTime}
            onPlayingChange={setPlaying}
          />
        ) : (
          <AudioPlayer
            ref={audioRef}
            audioUrl={audioUrl}
            durationHint={duration}
            title={title}
            onPlayStart={() => playback.stop()}
            onTimeUpdate={setCurrentTime}
            onPlayingChange={setPlaying}
          />
        )}
        <SubtitleTrack
          segments={subtitles}
          currentTime={currentTime}
          playing={playing}
          onSeek={(seconds) => {
            (isVideo ? videoRef.current : audioRef.current)?.seekTo(seconds);
            setCurrentTime(seconds);
          }}
        />
      </div>
    </div>
  );
}