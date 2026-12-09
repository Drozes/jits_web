/**
 * DEV-ONLY (native spikes, slice N). Spike 1, audible cues while expo-camera
 * records (plan section 6). Owner steps: `tks-handoff/NATIVE-SPIKES.md`.
 */
import * as React from "react";
import { View } from "react-native";
import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import type { Candidate } from "./cue-players";
import { useCueRun, type RunOptions } from "./use-cue-run";
import { sendToMac } from "./spike-files";
import { Btn, Choice, LogLines, Mono, Section } from "./spike-ui";

const LENGTHS = [
  { label: "20 s match", value: 20_000 },
  { label: "3 min match", value: 180_000 },
  { label: "10 min match", value: 600_000 },
];

export function AudioCueSpike({ helperBase }: { helperBase: string }) {
  const cameraRef = React.useRef<CameraView | null>(null);
  const [camPerm, requestCam] = useCameraPermissions();
  const [micPerm, requestMic] = useMicrophonePermissions();
  const [candidate, setCandidate] = React.useState<Candidate>("expo-av");
  const [matchMs, setMatchMs] = React.useState(20_000);
  const [reapply, setReapply] = React.useState<"on" | "off">("on");
  const [hapticsOn, setHapticsOn] = React.useState<"on" | "off">("on");
  const [sent, setSent] = React.useState<string | null>(null);
  const run = useCueRun(cameraRef);
  const opts: RunOptions = { candidate, matchMs, reapplyAfterStart: reapply === "on", hapticsOn: hapticsOn === "on" };
  const cameraMounted = ["camera", "ready", "recording", "saving"].includes(run.phase);
  const busy = ["preparing", "recording", "saving"].includes(run.phase);

  async function send() {
    if (!run.result) return;
    setSent("sending...");
    try {
      const codes: number[] = [];
      if (run.result.videoUri) codes.push(await sendToMac(helperBase, run.result.videoUri));
      codes.push(await sendToMac(helperBase, run.result.logUri));
      setSent(`sent, HTTP ${codes.join(", ")}`);
    } catch (err) {
      setSent(`send failed: ${String(err)}`);
    }
  }

  return (
    <Section title="1. Audible cues while recording">
      {!camPerm?.granted || !micPerm?.granted ? (
        <Btn label="Allow camera and microphone" onPress={() => void requestCam().then(() => requestMic())} />
      ) : null}
      <Mono>Candidate</Mono>
      <Choice<Candidate>
        options={[
          { label: "A expo-av", value: "expo-av" },
          { label: "B expo-video", value: "expo-video" },
          { label: "Control (no sound)", value: "control" },
        ]}
        value={candidate}
        onChange={setCandidate}
      />
      <Mono>Match length</Mono>
      <Choice<number> options={LENGTHS} value={matchMs} onChange={setMatchMs} />
      <Mono>A only: set the mode again after recording starts</Mono>
      <Choice options={[{ label: "On", value: "on" }, { label: "Off", value: "off" }]} value={reapply} onChange={setReapply} />
      <Mono>Shipped haptics with each cue</Mono>
      <Choice options={[{ label: "On", value: "on" }, { label: "Off", value: "off" }]} value={hapticsOn} onChange={setHapticsOn} />
      <Btn testID="spike-prepare" label="Step 1: Prepare (sets audio, then mounts the camera)" disabled={busy} onPress={() => void run.prepare(opts)} />
      <Btn testID="spike-start" label="Step 2: Start recording run" disabled={run.phase !== "ready"} onPress={() => void run.start(opts)} />
      {cameraMounted ? (
        <View style={{ height: 220, marginBottom: 8, overflow: "hidden", borderRadius: 4 }}>
          <CameraView ref={cameraRef} mode="video" facing="back" videoQuality="720p" style={{ flex: 1 }} onCameraReady={run.onCameraReady} />
        </View>
      ) : null}
      <Mono>phase: {run.phase}</Mono>
      {run.result ? (
        <View style={{ marginBottom: 8 }}>
          <Mono>run {run.result.runId}</Mono>
          <Mono>video {run.result.videoUri ?? "none"}</Mono>
          <Btn label="Step 3: Send video and log to the Mac" onPress={() => void send()} />
          {sent ? <Mono>{sent}</Mono> : null}
        </View>
      ) : null}
      <LogLines lines={run.lines} />
    </Section>
  );
}
