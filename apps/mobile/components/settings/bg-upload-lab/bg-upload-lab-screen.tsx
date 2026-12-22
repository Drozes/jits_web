import * as React from "react";
import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";
import { useBgUploadLab } from "@/lib/video/bg-upload-lab/use-bg-upload-lab";
import { LabLine, LabNote, LabSection } from "./lab-ui";
import { FileSection, FinishedSection, LogSection, SessionSection, TimelineSection, TransportSection } from "./lab-sections";

/**
 * Staff-only background upload lab (bead jits-oibe.4): proves the
 * `EloBackgroundUpload` native session on a real iPhone. Rendered only by
 * `app/(app)/settings/bg-upload-lab.tsx` after its staff gate.
 */
export function BgUploadLabScreen({ athleteId }: { athleteId: string | null }) {
  const lab = useBgUploadLab(athleteId);
  return (
    <>
      <AppHeader title="Background upload lab" back />
      <PageContainer noTabBar contentContainerStyle={{ paddingTop: 24, gap: 16 }}>
        {lab.available ? (
          <>
            <LabNote>
              Staff only. Uploads go to your own match folder and nothing else in the app sees them. Delete the
              test objects when you are done.
            </LabNote>
            {lab.error ? (
              <LabSection title="Last error" testID="lab-error">
                <LabLine>{lab.error}</LabLine>
              </LabSection>
            ) : null}
            {lab.notice ? (
              <LabSection title="Last delete" testID="lab-notice">
                <LabLine>{lab.notice}</LabLine>
              </LabSection>
            ) : null}
            <FileSection lab={lab} />
            <TransportSection lab={lab} />
            <SessionSection lab={lab} />
            <FinishedSection lab={lab} />
            <TimelineSection lab={lab} />
            <LogSection lab={lab} />
          </>
        ) : (
          <LabSection title="Background upload" testID="lab-unavailable">
            <LabLine>Not available on this build</LabLine>
          </LabSection>
        )}
      </PageContainer>
    </>
  );
}
