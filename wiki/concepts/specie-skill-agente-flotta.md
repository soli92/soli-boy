---
type: concept
title: "Specie: Skill / Agente / Indice di flotta"
status: approved
related: [unita-di-contesto-agentica, pattern-dispatch-a-b-c, EP-060]
pattern_version: "2.41"
created: 2026-09-04
---

# Specie di unità di contesto

Tre varianti della stessa struttura — l'[[unita-di-contesto-agentica]] —
con la stessa disciplina di taglio ma diverso ruolo, trigger e tipo di
fallimento quando mal fogliata.

[^src: raw/refactor-agent-skills/SKILL.md §Principio]

## Tavola delle specie

| Specie | Trigger (frontmatter) | Corpo garantito | Fallimento tipico |
|---|---|---|---|
| **Skill** (`SKILL.md`) | `description` | istruzioni operative | agente non conforme |
| **Agente / sotto-agente** | `description` | prompt di sistema dell'agente | agente non conforme *o* mis-routing |
| **Indice di flotta** (`AGENTS.md` o equivalente) | — (non triggerato direttamente) | mappa team, membership, grafo handoff | dispatch rotto, handoff irrisolti |

[^src: raw/refactor-agent-skills/SKILL.md §Principio]

## Discriminatori di rilevamento

La specie si rileva dal frontmatter e dal ruolo, **non dal percorso sul disco**.
Il percorso è un indizio, non una prova: non tutti i progetti usano `agents/`,
`specialists/`, o `AGENTS.md`. La struttura si scopre in Fase 0, non si assume.

| Indizio | Specie probabile |
|---|---|
| `name: SKILL.md` alla radice di una cartella con `references/`/`scripts/` | skill |
| frontmatter con `description` + `tools`/`model`/`maxTurns` | agente / sotto-agente |
| nessun frontmatter, contenuto = elenco team/membri/handoff/regole | indice di flotta |
| `description` che dice "invoked by ... via Task", "not user-invokable" | sotto-agente nascosto |

[^src: raw/refactor-agent-skills/references/topologia-e-dispatch.md §Passo 1]

## Spina dorsale per specie

La disciplina di taglio (Classe A / Classe B) è identica per tutte le specie;
cambia **che cosa** costituisce la spina dorsale:

- **Skill**: frontmatter, principio, vincoli e policy, sequenza fasi con gate,
  enunciati dei vocabolari chiusi, trigger di lettura.
- **Agente / sotto-agente**: identità operativa, confini d'azione
  (read-only vs state-changing), contratto di output strutturato all'handoff.
- **Indice di flotta**: mappa dei team, membership, grafo degli handoff,
  standard di affidabilità condivisi. Non migrare in foglia nemmeno una
  voce di handoff: è la spina dorsale della *flotta*.

In tutti i casi: se l'agente ignorasse la sezione, produrrebbe output
*non conforme* — allora è spina dorsale (Classe A, resta nel corpo).

[^src: raw/refactor-agent-skills/references/criteri-di-taglio.md §Classe A — Spina dorsale]

## Perché la distinzione conta per il refactoring

La specie determina il gate applicabile e il vincolo dominante:

- Su una **skill** il vincolo critico è V-1 (istruzioni operative nel corpo)
  + V-2 (trigger vincolanti).
- Su un **agente** si aggiunge V-9 (sicurezza di dispatch): le foglie esterne
  possono essere inaccessibili a runtime a seconda della meccanica di dispatch
  — vedere [[pattern-dispatch-a-b-c]].
- Su un **indice di flotta** entrano i gate di grafo G9–G11 (ogni nome-agente,
  handoff e path deve risolvere dopo il refactor).

La differenza rispetto al refactoring di documentazione: un documento mal
fogliato produce una risposta meno ricca; un'unità di contesto mal fogliata
produce un'unità *non conforme*; una flotta mal fogliata rompe i legami
tra unità.

[^src: raw/refactor-agent-skills/SKILL.md §Principio]

## Caso flotta

Quando il target è una flotta (più di un'unità in scope), la soglia di
intervento si applica *file per file*: si rifattorizzano le unità sopra
soglia, si lasciano stare le altre. La spina dorsale della flotta —
membership, handoff, instradamento — non migra mai in foglia: è la garanzia
di routing dell'intero sistema.

[^src: raw/refactor-agent-skills/SKILL.md §Vincoli non negoziabili]
