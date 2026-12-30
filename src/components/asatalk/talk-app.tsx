"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { talkApi } from "@/lib/talk/api";
import { primeAudio } from "@/lib/talk/sounds";
import type { User } from "@/lib/types";
import type { AsaEntry } from "@/lib/v4/character-machine";
import { useTalkStore } from "@/stores/talk-store";
import { PilotLogin } from "@/components/pilot/pilot-login";
import { PilotWorkspace } from "@/components/pilot/pilot-workspace";
import { AsaMark } from "@/components/v4/asa-icons";

export function TalkApp({
  joinRef,
  entry = "talk",
}: {
  joinRef?: string;
  entry?: AsaEntry;
} = {}) {
  const qc = useQueryClient();
  const { user, setUser, setSettings } = useTalkStore();
  const [ready, setReady] = useState(false);

  const boot = useCallback(async () => {
    try {
      const me = await talkApi.me();
      setUser(me.user);
      setSettings(me.settings ?? {});
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }, [setUser, setSettings]);

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    const unlock = () => primeAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const onLogin = useCallback(
    async (u: User) => {
      qc.clear();
      setUser(u);
      await boot();
    },
    [qc, setUser, boot],
  );

  const onLogout = useCallback(async () => {
    await talkApi.logoutAll().catch(() => ({ user: null }));
    qc.clear();
    setUser(null);
  }, [qc, setUser]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F7EFE6]">
        <AsaMark size={44} />
        <span className="text-xs font-medium text-[#6E7A7B]">asa</span>
      </div>
    );
  }

  if (!user) {
    return <PilotLogin onLogin={onLogin} />;
  }

  return (
    <PilotWorkspace
      user={user}
      onLogout={() => void onLogout()}
      joinRef={joinRef}
      initialEntry={entry}
    />
  );
}
