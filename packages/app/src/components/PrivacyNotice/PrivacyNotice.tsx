// TSK-069 (US-033) — Privacy policy on-device: informativa utente.
// TSK-152 (US-098, EP-020) — Migrazione da classi solids (`sd-card`/`sb-sec`) a
// primitive shadcn/ui (Card per la sezione, Alert per il banner di primo avvio).
// Il contratto pubblico (props, testid, aria-labelledby, testi esportati)
// resta invariato: cambia solo il markup di rendering.
//
// - `variant="banner"` (default): avviso di primo avvio finché l'utente non clicca
//   "Ho capito". Sta nella fascia bassa della shell, nel flusso: non copre mai
//   comandi o contenuti. `role="region"`, non "alert": non è urgente.
//
// - `variant="section"`: sezione informativa SEMPRE consultabile in Settings
//   e nella tab Info & Privacy. Non dismissibile, niente call-to-action.
//
// Il contenuto testuale (`PRIVACY_NOTICE_*`, `PRIVACY_ACK_LABEL`) è esportato
// per i test e per garantire stabilità delle stringhe (assertion verbatim).
// Citazioni delle fonti (R.2 zero invenzione) — invarianti ADR-002 §Conseguenze
// e US-033 §Business Rules: nessun dato lascia il dispositivo, nessun invio a
// server esterni, nessun account, nessun tracking/analytics/telemetria.

import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const HEADING = "Privacy: tutto resta sul tuo dispositivo";

/**
 * Punti dell'informativa. Ogni voce riflette un comportamento REALE dell'app
 * (ADR-002 §Conseguenze, US-033 §Business Rules). Esportati per i test.
 */
export const PRIVACY_NOTICE_POINTS: ReadonlyArray<string> = [
  "Tutti i tuoi dati (ROM, salvataggi, configurazioni) restano sul tuo dispositivo.",
  "Nessun file viene inviato a server esterni.",
  "Non è richiesto alcun account: l'app funziona offline.",
  "Nessun tracking, analytics o telemetria.",
];

/**
 * Etichetta del pulsante di dismissione del banner di primo avvio.
 * Esportata per i test (assertion sul `getByRole('button', {name})`).
 */
export const PRIVACY_ACK_LABEL = "Ho capito";

export type PrivacyNoticeVariant = "banner" | "section";

export interface PrivacyNoticeProps {
  /**
   * Variante di rendering. Default `"banner"`: banner di primo avvio
   * dismissibile. `"section"`: sezione SEMPRE consultabile in Settings.
   */
  variant?: PrivacyNoticeVariant;
  /**
   * Invocata quando l'utente clicca "Ho capito" sul banner. Ignorata se
   * `variant="section"` (la sezione di Settings non è dismissibile).
   *
   * Il componente è UI-only: la persistenza dell'ack è di competenza del
   * chiamante (App.tsx via `usePrivacyAck`).
   */
  onAcknowledge?: () => void;
  /** Classi aggiuntive opzionali. */
  className?: string;
  /**
   * Quando `true`, sopprime l'intestazione interna (CardHeader o AlertTitle).
   * Usato da Settings quando il `<summary>` del `<details>` accordion già
   * fornisce il titolo "Privacy" — evita il doppio header.
   */
  headingHidden?: boolean;
}

/** Lista dei punti privacy (markup condiviso fra banner e sezione). */
function PointList({ className }: { className?: string }): ReactElement {
  return (
    <ul
      className={cn("m-0 grid list-none gap-x-6 gap-y-1 p-0", className)}
      aria-label="Punti informativa privacy"
    >
      {PRIVACY_NOTICE_POINTS.map((p) => (
        <li key={p} className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{p}</span>
        </li>
      ))}
    </ul>
  );
}

export function PrivacyNotice({
  variant = "banner",
  onAcknowledge,
  className,
  headingHidden = false,
}: PrivacyNoticeProps): ReactElement {
  // ID stabile per il legame `aria-labelledby`. Distinto fra varianti così
  // banner + sezione possono coesistere nella stessa pagina senza id duplicati.
  const headingId = `sb-privacy-heading-${variant}`;

  if (variant === "section") {
    // Sezione informativa: Card con header opzionale + contenuto.
    return (
      <Card
        className={className}
        aria-labelledby={headingHidden ? undefined : headingId}
        data-testid="sb-privacy-section"
      >
        {!headingHidden && (
          <CardHeader>
            {/* h2 semantico esplicito: CardTitle in shadcn è un <div>,
                ma qui il livello di heading conta (screen reader outline). */}
            <h2
              id={headingId}
              className="sd-type-title-large m-0"
            >
              {HEADING}
            </h2>
          </CardHeader>
        )}
        <CardContent className={cn("flex flex-col gap-4 text-on-surface-variant", headingHidden && "pt-4")}>
          <PointList className="gap-y-2" />
          <p className="m-0" role="note">
            Questa app è progettata per funzionare interamente sul tuo
            dispositivo. Nessuna parte dei tuoi dati di gioco viene condivisa
            con noi o con terze parti.
          </p>
        </CardContent>
      </Card>
    );
  }

  // variant === "banner"
  // Alert con role="region" override: l'informativa è statica, non un
  // annuncio urgente (che sarebbe role="alert", il default di shadcn Alert).
  return (
    <Alert
      role="region"
      aria-labelledby={headingHidden ? undefined : headingId}
      data-testid="sb-privacy-banner"
      className={cn(
        "max-h-[45dvh] overflow-y-auto rounded-none border-0 border-b border-outline-variant bg-surface-container-high px-4 py-3 medium:px-6",
        className,
      )}
    >
      {!headingHidden && (
        <AlertTitle id={headingId}>{HEADING}</AlertTitle>
      )}
      <AlertDescription className="flex flex-col gap-3 medium:flex-row medium:items-end medium:justify-between">
        <PointList className="sd-type-body-small expanded:grid-cols-2" />
        <Button
          type="button"
          className="h-11 shrink-0"
          onClick={() => onAcknowledge?.()}
        >
          {PRIVACY_ACK_LABEL}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
