import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@asa/auth";
import { MeetRoom } from "@/components/meetings/meet-room";

export default async function MeetLinkPage({
  params,
}: {
  params: Promise<{ link: string }>;
}) {
  const { link } = await params;
  const jar = await cookies();
  const signedIn = Boolean(jar.get(SESSION_COOKIE)?.value);
  return <MeetRoom link={link} initiallySignedIn={signedIn} />;
}
