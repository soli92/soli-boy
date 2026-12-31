import { cn } from "@/lib/utils";
import markUrl from "../../assets/soliboy-mark.svg";

/**
 * Logo Soli-boy. La scritta è testo e non fa parte dell'SVG: così prende il
 * colore del tema e resta leggibile anche in quelli chiari.
 */
export function Logo({ wordmark = true, className }: { wordmark?: boolean; className?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img className={cn("sb-logo size-9", className)} src={markUrl} alt="Soli-boy" />
      {wordmark && (
        <span aria-hidden="true" className="sd-type-title-large font-bold text-on-surface">
          Soli-boy
        </span>
      )}
    </span>
  );
}
