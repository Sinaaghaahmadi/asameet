import { Suspense } from "react";
import { TalkApp } from "@/components/asatalk/talk-app";

export default function TalkEntryPage() {
  return (
    <Suspense fallback={null}>
      <TalkApp entry="talk" />
    </Suspense>
  );
}
