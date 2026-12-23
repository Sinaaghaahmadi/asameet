"use client";

/**
 * Asatalk root: restores the cookie session, renders onboarding or the shell,
 * and wires multi-account switching. Everything under /talk mounts here.
 */
import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { talkApi } from "@/lib/talk/api";
import { primeAudio } from "@/lib/talk/sounds";
import type { User } from "@/lib/types";
import { useTalkStore } from "@/stores/talk-store";
import { PilotLogin } from "@/components/pilot/pilot-login";
import { PilotWorkspace } from "@/components/pilot/pilot-workspace";

export function TalkApp({ joinRef }: { joinRef?: string } = {}) {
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
      <div className="pilot-root flex min-h-dvh items-center justify-center">
        <div className="pilot-logo" aria-hidden="true">
          آ
        </div>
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
    />
  );
}
