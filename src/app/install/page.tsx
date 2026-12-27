"use client";

import Link from "next/link";
import { Download, Monitor, Smartphone } from "lucide-react";
import { usePwaInstall } from "@/components/shared/pwa-install-provider";
import { PageHeader } from "@/components/site/page-header";
import { SiteChrome } from "@/components/site/site-chrome";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

const PLATFORMS = [
  { key: "ios", Icon: Smartphone },
  { key: "android", Icon: Smartphone },
  { key: "desktop", Icon: Monitor },
] as const;

export default function InstallPage() {
  const t = useT();
  const { canInstall, installed, install } = usePwaInstall();

  return (
    <SiteChrome>
      <PageHeader title={t("pwa.installTitle")} subtitle={t("pwa.installDesc")} />

      <section className="mx-auto max-w-3xl space-y-4 px-4 pb-20">
        <div className="flex flex-wrap items-center justify-center gap-3 pb-3">
          {canInstall && (
            <Button onClick={install}>
              <Download className="size-4" aria-hidden="true" />
              {t("pwa.installTitle")}
            </Button>
          )}
          <Button variant={canInstall ? "glass" : "default"} asChild>
            <Link href="/?login=1">{t("pwa.open")}</Link>
          </Button>
        </div>

        {installed && <p className="text-center text-sm text-muted-foreground" role="status">{t("pwa.installed")}</p>}

        {PLATFORMS.map(({ key, Icon }) => (
          <article key={key} className="glass-card flex items-start gap-4 p-5">
            <Icon className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="font-bold">{t(`pwa.${key}`)}</h2>
              <p className="mt-2 leading-8 text-muted-foreground">{t(`pwa.${key}Steps`)}</p>
            </div>
          </article>
        ))}
      </section>
    </SiteChrome>
  );
}
