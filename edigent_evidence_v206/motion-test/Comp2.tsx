import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence, Video, staticFile, Audio } from "@edigent/motion";

export default function Comp() {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const pop = spring({ frame: f - 10, fps, config: { damping: 14 } });
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {/* 真实视频作为底：走 /vframe 取帧 */}
      <Video src={staticFile("tutorial/main720.mp4")} startFrom={0}
             style={{ position: "absolute", left: 0, top: 0, width: 1280, height: 720 }} />
      <Sequence from={10} durationInFrames={60}>
        <div style={{
          position: "absolute", left: 90, top: 470,
          padding: "14px 26px", borderRadius: 12,
          background: "rgba(0,0,0,.62)",
          color: "#ffe066", fontSize: 62, fontWeight: 800,
          fontFamily: "sans-serif",
          transform: `scale(${0.3 + pop * 0.7})`, transformOrigin: "left center",
          opacity: Math.min(1, pop * 2),
        }}>真实视频帧 + 花字</div>
      </Sequence>
      <div style={{ position: "absolute", right: 20, top: 16, color: "#7ef", fontSize: 26 }}>
        f{f} · {fps}fps
      </div>
      <Audio src={staticFile("tutorial/narration.mp3")} volume={0.8} />
    </AbsoluteFill>
  );
}
