import { Suspense } from "react";
import { TalkApp } from "@/components/asatalk/talk-app";

export default async function MeetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={null}>
      <TalkApp entry="meet" joinRef={slug} />
    </Suspense>
  );
}
