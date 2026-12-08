import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Button } from "@/components/arc/button/button";
import { Markdown } from "@/components/Markdown";
import { texts } from "@/i18n";
import type { Release } from "./changelog";
import styles from "./WhatsNew.module.css";

const t = texts({
  en: {
    title: (v: string) => `What's new in version ${v}`,
    updated: (from: string) => `OpenDoo was updated from version ${from}.`,
    coming: "Here's what the update brings.",
    version: (v: string) => `Version ${v}`,
    ok: "Got it",
    notNow: "Not now",
  },
  "pt-BR": {
    title: (v: string) => `Novidades da versão ${v}`,
    updated: (from: string) => `O OpenDoo foi atualizado da versão ${from}.`,
    coming: "Veja o que a atualização traz.",
    version: (v: string) => `Versão ${v}`,
    ok: "Entendi",
    notNow: "Agora não",
  },
  es: {
    title: (v: string) => `Novedades de la versión ${v}`,
    updated: (from: string) => `OpenDoo se actualizó desde la versión ${from}.`,
    coming: "Esto es lo que trae la actualización.",
    version: (v: string) => `Versión ${v}`,
    ok: "Entendido",
    notNow: "Ahora no",
  },
});

export function WhatsNew({
  open,
  onOpenChange,
  version,
  from,
  releases,
  action,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  version: string;
  from?: string;
  releases: Release[];
  action?: { label: string; onClick: () => void };
}) {
  const s = t();
  const many = releases.length > 1;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={s.title(version)} description={from ? s.updated(from) : s.coming} className={styles.dialog}>
        <div className={styles.body}>
          {releases.map(release => (
            <section key={release.version} className={styles.release}>
              {many && <h3 className={styles.version}>{s.version(release.version)}</h3>}
              <Markdown text={release.notes} />
            </section>
          ))}
        </div>
        <div className={styles.foot}>
          {action ? (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                {s.notNow}
              </Button>
              <Button
                onClick={() => {
                  onOpenChange(false);
                  action.onClick();
                }}
              >
                {action.label}
              </Button>
            </>
          ) : (
            <Button onClick={() => onOpenChange(false)}>{s.ok}</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
