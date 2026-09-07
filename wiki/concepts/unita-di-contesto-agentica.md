---
type: concept
title: "Unità di contesto agentica"
status: approved
related: [specie-skill-agente-flotta, pattern-dispatch-a-b-c, EP-060]
pattern_version: "2.41"
created: 2026-09-04
---

# Unità di contesto agentica

Un file markdown il cui frontmatter `description`/`name` è un **trigger** e
il cui corpo è **contesto garantito**: entra in finestra ogni volta che
l'unità si attiva. Tutto ciò che sta in `references/` è **contesto opzionale**:
letto solo se l'agente decide di leggerlo.

Rifattorizzare significa spostare contenuto dal garantito all'opzionale — e
ogni spostamento sbagliato degrada la modalità operativa in modo silenzioso:
l'agente crede di seguire le istruzioni mentre ne ignora pezzi.

[^src: raw/refactor-agent-skills/SKILL.md §Principio]

## Perché il concetto conta

La distinzione garantito/opzionale è l'asse portante di qualunque intervento
di refactoring su skill e agenti. Non si tratta di dimensione del file, ma di
**posizione epistemica del contenuto** rispetto all'agente che lo usa.

Un contenuto nel corpo è sempre disponibile, a costo fisso per ogni
attivazione. Un contenuto in `references/` esiste solo se c'è un trigger
vincolante che lo porta in finestra nel momento giusto, e se l'agente ha
lo strumento `Read` e il path risolve dalla sua working directory.

Senza questa distinzione, qualunque decisione di "dove mettere le cose"
è arbitraria — e qualunque refactor è reversione mascherata.

## Struttura dell'unità

```
<unità>.md
├── frontmatter  ← trigger di attivazione e contratto esterno (V-3)
├── corpo        ← contesto GARANTITO (sempre in finestra)
│   ├── scopo e principio
│   ├── vincoli e policy (V-1)
│   ├── sequenza fasi + gate fail-closed (V-1)
│   └── trigger di lettura verso le foglie (V-2)
└── references/  ← contesto OPZIONALE (letto solo se triggerato)
    ├── foglia-A.md
    └── foglia-B.md
```

La regola pratica: se ignorare una sezione produrrebbe output *non conforme*
(non solo meno ricco), quella sezione è spina dorsale — classe A, nel corpo.
Se ignorarla in un ramo che non la riguarda non cambia l'output, è dettaglio
consultivo — classe B, in `references/`.

[^src: raw/refactor-agent-skills/references/criteri-di-taglio.md §Tassonomia dei contenuti]

## Forme di fallimento

| Difetto | Effetto |
|---|---|
| Unità sovradimensionata | token waste + degrado di aderenza: troppo contesto forzato in ogni turno |
| Contenuto vincolante migrato in foglia non letta | agente non conforme senza segnale esplicito di errore |
| Trigger decorativo ("vedi anche...") | foglia ignorata sotto pressione di contesto |
| Catena di foglie | ogni foglia dipende da un'altra, il costo di orientamento supera il risparmio |

[^src: raw/refactor-agent-skills/references/criteri-di-taglio.md §Anti-pattern]

## Soglie di intervento

| Righe corpo | Verdetto |
|---|---|
| oltre 500 | refactor raccomandato |
| 300–500 con contenuto misto | valutare: procedure operative mescolate a dettaglio consultivo |
| fino a 300 | non intervenire — riferisci il verdetto e fermati, salvo richiesta esplicita |

Obiettivo post-refactor: corpo entro 250 righe; foglie da 50 a 250 righe
ciascuna. Le soglie si applicano *file per file* su una flotta: non è una
soglia aggregata.

[^src: raw/refactor-agent-skills/SKILL.md §Soglie di intervento]

## Relazioni con gli altri concetti

- **Specie**: le unità di contesto si presentano in tre varianti con
  ruoli distinti — vedere [[specie-skill-agente-flotta]].
- **Dispatch**: la meccanica con cui un'unità viene invocata determina
  quali foglie può leggere a runtime — vedere [[pattern-dispatch-a-b-c]].
