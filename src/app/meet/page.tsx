import { Suspense } from "react";
import { TalkApp } from "@/components/asatalk/talk-app";

export default function MeetEntryPage() {
  return (
    <Suspense fallback={null}>
      <TalkApp entry="meet" />
    </Suspense>
  );
}
