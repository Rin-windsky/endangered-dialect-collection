"use client";

import { useEffect, useState } from "react";

/**
 * 水墨晕开 · 拨云见日转场：trigger 自增播放一次。
 * 云幕自中心开洞外扩，墨团同起中心、边晕大边向四周迁徙淡去。
 */
export function InkWash({ trigger, reducedMotion }: { trigger: number; reducedMotion: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (reducedMotion || trigger === 0) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 1900);
    return () => clearTimeout(timer);
  }, [trigger, reducedMotion]);

  if (!visible) return null;

  return (
    <div className="ink-wash" key={trigger} aria-hidden="true">
      <svg className="ink-wash-defs" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="ink-organic" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.016" numOctaves="3" seed="7" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="120" />
          </filter>
        </defs>
      </svg>
      <div className="ink-veil" />
      <div className="ink-cloud ink-cloud-a" />
      <div className="ink-cloud ink-cloud-b" />
      <i className="ink-blot blot-a" />
      <i className="ink-blot blot-b" />
      <i className="ink-blot blot-c" />
      <i className="ink-blot blot-d" />
    </div>
  );
}