/**
 * DEV-ONLY (native spikes, slice N). Spike 2, background upload, and what
 * `isBackgroundUploadSupported()` would answer on this phone.
 */
import * as React from "react";
import { View } from "react-native";
import { supabase } from "@/lib/supabase/client";
import {
  BACKGROUND_UPLOAD_SPIKE_PASSED,
  hasNativeBackgroundUploadTask,
  isBackgroundUploadSupported,
  readBackgroundUploadOff,
} from "@/lib/video/upload-capabilities";
import { useBgUploadRun, type UploadMode } from "./use-bg-upload-run";
import { Btn, Choice, LogLines, Mono, Section } from "./spike-ui";

const MB = 1024 * 1024;

function Capability() {
  const [off, setOff] = React.useState<string>("not read");
  return (
    <View style={{ marginBottom: 10 }}>
      <Mono>native uploadTaskStartAsync: {String(hasNativeBackgroundUploadTask())}</Mono>
      <Mono>BACKGROUND_UPLOAD_SPIKE_PASSED: {String(BACKGROUND_UPLOAD_SPIKE_PASSED)}</Mono>
      <Mono>kill switch match_background_upload_off: {off}</Mono>
      <Mono>isBackgroundUploadSupported(): {String(isBackgroundUploadSupported())}</Mono>
      <Btn label="Read the kill switch" onPress={() => void readBackgroundUploadOff(supabase).then((v) => setOff(String(v)))} />
    </View>
  );
}

export function BgUploadSpike({ helperBase }: { helperBase: string }) {
  const [sizeMb, setSizeMb] = React.useState(500);
  const [mode, setMode] = React.useState<UploadMode>("relay");
  const run = useBgUploadRun();
  const log = run.log;
  const last = log?.progress[log.progress.length - 1];
  const lines = (log?.events ?? []).slice(-20).map((e) => `${new Date(e.at).toISOString().slice(11, 19)} ${e.msg}`);

  return (
    <Section title="2. Background upload (iOS, one PUT)">
      <Capability />
      <Mono>Test file size</Mono>
      <Choice<number> options={[{ label: "500 MB", value: 500 }, { label: "50 MB", value: 50 }]} value={sizeMb} onChange={setSizeMb} />
      <Mono>Path (relay: through the Mac at a capped rate; direct: straight to storage)</Mono>
      <Choice<UploadMode> options={[{ label: "Relay", value: "relay" }, { label: "Direct", value: "direct" }]} value={mode} onChange={setMode} />
      <Btn testID="bg-fetch" label="Step 1: Get the test file from the Mac" disabled={run.busy} onPress={() => void run.fetchFile(helperBase, sizeMb * MB, mode)} />
      <Btn testID="bg-upload" label="Step 2: Start background upload, then lock the phone" disabled={run.busy || !log?.file?.md5} onPress={() => void run.upload()} />
      <Btn testID="bg-report" label="Step 3: Send this run's log to the Mac" disabled={!log} onPress={() => void run.report()} />
      {log ? <Mono>run {log.runId}</Mono> : null}
      {last ? <Mono>sent {Math.round(last.sent / MB)} of {Math.round(last.total / MB)} MB</Mono> : null}
      {log?.result ? <Mono>result HTTP {log.result.status}</Mono> : null}
      <LogLines lines={lines} />
    </Section>
  );
}
