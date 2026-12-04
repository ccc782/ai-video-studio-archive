import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence, Audio, Img, staticFile } from "@edigent/motion";

export default function Comp() {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 12 } });
  const x = interpolate(f, [0, durationInFrames], [120, 900]);
  return (
    <AbsoluteFill style={{ background: "linear-gradient(135deg,#0b1020,#1b2a5e)" }}>
      <div style={{
        position: "absolute", left: x, top: 260,
        fontSize: 90, color: "#ffd166",
        transform: `scale(${0.6 + pop * 0.6})`,
        fontFamily: "sans-serif", fontWeight: 800,
      }}>Edigent 2.0.6</div>
      <div style={{ position: "absolute", left: 120, top: 420, fontSize: 44, color: "#e6f1ff" }}>
        frame {f} / {durationInFrames}
      </div>
      <Sequence from={30} durationInFrames={45}>
        <Img src={staticFile("tutorial/tomato.png")}
             style={{ position: "absolute", left: 700, top: 500, width: 180, height: 180 }} />
      </Sequence>
      <Audio src={staticFile("tutorial/sfx/ding.mp3")} volume={0.6} />
    </AbsoluteFill>
  );
}
