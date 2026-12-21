import * as React from "react";
import { View } from "react-native";
import type { BgUploadLab } from "@/lib/video/bg-upload-lab/use-bg-upload-lab";
import { TEST_FILE_SIZES_MB } from "@/lib/video/bg-upload-lab/lab-files";
import { formatLabLogLine, formatLabTime } from "@/lib/video/bg-upload-lab/lab-log";
import { formatMb, formatPercent, formatRate } from "@/lib/video/bg-upload-lab/lab-format";
import { LabButton, LabLine, LabNote, LabRow, LabSection } from "./lab-ui";

/** Sections of the background upload lab (bead jits-oibe.4). */

export function FileSection({ lab }: { lab: BgUploadLab }) {
  const busy = lab.busy !== null;
  return (
    <LabSection title="1. File" testID="lab-file">
      <LabLine testID="lab-file-current">
        {lab.file ? `${lab.file.name} · ${formatMb(lab.file.bytes)} · ${lab.file.source}` : "No file yet"}
      </LabLine>
      {lab.generating ? (
        <LabLine>{`Writing ${lab.generating.writtenMb} / ${lab.generating.sizeMb} MB`}</LabLine>
      ) : null}
      <LabButton label="Pick a video" onPress={() => void lab.pickVideo()} disabled={busy} testID="lab-pick" />
      <LabRow>
        {TEST_FILE_SIZES_MB.map((size) => (
          <View key={size} className="flex-1">
            <LabButton
              label={`Generate ${size} MB`}
              onPress={() => void lab.generate(size)}
              disabled={busy}
              testID={`lab-generate-${size}`}
            />
          </View>
        ))}
      </LabRow>
      <LabButton
        label="Delete local test files"
        onPress={() => void lab.deleteLocalFiles()}
        disabled={busy}
        testID="lab-delete-files"
      />
    </LabSection>
  );
}

export function TransportSection({ lab }: { lab: BgUploadLab }) {
  const pending = lab.attempts.filter((a) => !a.deleted).length;
  return (
    <LabSection title="2. Transport only" testID="lab-transport">
      <LabNote>
        One background PUT to a signed upload URL in your own match folder. No match video row is written.
      </LabNote>
      <LabButton
        label={lab.wifiOnly ? "Network: Wi-Fi only" : "Network: any (cellular allowed)"}
        onPress={() => lab.setWifiOnly(!lab.wifiOnly)}
        disabled={lab.busy !== null}
        testID="lab-network"
      />
      <LabButton
        label="Start background upload"
        primary
        onPress={() => void lab.startTransport()}
        disabled={!lab.file || lab.busy !== null}
        busy={lab.busy === "start"}
        testID="lab-start"
      />
      <LabButton
        label={`Delete test objects (${pending})`}
        onPress={() => void lab.deleteTestObjects()}
        disabled={pending === 0 || lab.busy !== null}
        testID="lab-delete-objects"
      />
    </LabSection>
  );
}

export function SessionSection({ lab }: { lab: BgUploadLab }) {
  return (
    <LabSection title="3. Session" testID="lab-session">
      <LabLine testID="lab-session-id">{lab.sessionIdentifier ?? "-"}</LabLine>
      <LabLine>{`Other tasks in the session (not the lab's): ${lab.foreignUploadCount}`}</LabLine>
      {lab.uploads.length === 0 ? <LabLine>No lab tasks</LabLine> : null}
      {lab.uploads.map((u) => {
        const p = lab.progress[u.id];
        const sent = p?.bytesSent ?? u.bytesSent;
        const total = p?.bytesTotal ?? u.bytesTotal;
        return (
          <View key={u.id} className="gap-1">
            <LabLine>{`${u.id} · ${u.state}`}</LabLine>
            <LabLine>{`${formatMb(sent)} / ${formatMb(total)} · ${formatPercent(sent, total)} · ${formatRate(p?.rateBps ?? null)}`}</LabLine>
            <LabButton label={`Cancel ${u.id}`} onPress={() => void lab.cancel(u.id)} disabled={lab.busy !== null} />
          </View>
        );
      })}
      <LabButton label="Refresh" onPress={() => void lab.refresh()} disabled={lab.busy !== null} testID="lab-refresh" />
    </LabSection>
  );
}

export function FinishedSection({ lab }: { lab: BgUploadLab }) {
  return (
    <LabSection title="4. Finished (peek)" testID="lab-finished">
      {lab.finished.length === 0 ? <LabLine>No stored completions</LabLine> : null}
      {lab.finished.map((c) => (
        <View key={`${c.id}-${c.finishedAt}`} className="gap-1">
          <LabLine>{`${c.id} · HTTP ${c.httpStatus ?? "-"} · at ${formatLabTime(c.finishedAt)}`}</LabLine>
          <LabLine>
            {`cancelled ${String(c.cancelled)} · reason ${c.cancelReason ?? "-"} · ${c.errorDomain ?? ""} ${c.errorCode ?? ""}`}
          </LabLine>
          {c.error ? <LabLine>{c.error}</LabLine> : null}
          {c.responseBody ? <LabLine>{c.responseBody.slice(0, 300)}</LabLine> : null}
        </View>
      ))}
      <LabButton
        label="Acknowledge finished"
        onPress={() => void lab.acknowledgeFinished()}
        disabled={lab.finished.length === 0 || lab.busy !== null}
        testID="lab-ack"
      />
    </LabSection>
  );
}

export function TimelineSection({ lab }: { lab: BgUploadLab }) {
  const states = lab.log.filter((e) => e.kind === "appstate" || e.kind === "open").slice(-30);
  return (
    <LabSection title="5. App state timeline" testID="lab-timeline">
      {states.length === 0 ? <LabLine>Nothing yet</LabLine> : null}
      {states.map((e, i) => (
        <LabLine key={`${e.t}-${i}`}>
          {`${formatLabTime(e.t)} [${e.pid}] ${e.kind === "open" ? `open (${String(e.appState)})` : String(e.state)}`}
        </LabLine>
      ))}
    </LabSection>
  );
}

export function LogSection({ lab }: { lab: BgUploadLab }) {
  return (
    <LabSection title="6. Log (on disk, newest first)" testID="lab-log">
      <LabButton
        label="Share or copy log"
        onPress={() => void lab.shareLogText()}
        disabled={lab.busy !== null}
        testID="lab-share-log"
      />
      <LabButton label="Clear log" onPress={lab.clearLog} disabled={lab.busy !== null} testID="lab-clear-log" />
      {lab.log
        .slice(-60)
        .reverse()
        .map((e, i) => (
          <LabLine key={`${e.t}-${i}`}>{formatLabLogLine(e)}</LabLine>
        ))}
    </LabSection>
  );
}
