---
type: concept
title: "Pattern di dispatch A/B/C (V-9)"
status: approved
related: [unita-di-contesto-agentica, specie-skill-agente-flotta, EP-060]
pattern_version: "2.41"
created: 2026-09-04
---

# Pattern di dispatch A / B / C

Come viene realmente invocato un sotto-agente. Determina la **sicurezza V-9**
(foglie esterne ammesse o pericolose) — il vincolo più insidioso quando si
tocca un'[[unita-di-contesto-agentica]] di tipo agente.

La meccanica di dispatch non si deduce dal percorso del file: si scopre
leggendo l'indice di flotta e i corpi degli orchestratori. I tre pattern
ricorrenti sono A, B e C.

[^src: raw/refactor-agent-skills/references/topologia-e-dispatch.md §Passo 3]

## Pattern A — Sottoagente registrato via `Task(subagent_type=...)`

L'orchestratore invoca l'agente per **nome**; la piattaforma carica la
definizione completa (frontmatter + corpo). Con lo strumento `Read`
disponibile, l'agente può leggere le proprie foglie se i path risolvono
dalla sua working directory.

**Implicazione V-9**: le foglie esterne sono **ammesse**, purché il trigger
sia vincolante (V-2) e i path risolvano per il subagent (non solo per
l'orchestratore).

**Questa factory usa Pattern A** — rischio V-9 near-zero.

[^src: raw/refactor-agent-skills/references/topologia-e-dispatch.md §Passo 3]

## Pattern B — Dispatch per iniezione del corpo

L'orchestratore fa `Read(".../<agente>.md")`, estrae il **corpo** (tutto
ciò che segue il frontmatter di chiusura) e lo passa come
`Task(prompt="<corpo>\n\n<compito>")`. Il subagent riceve **solo il corpo**:
non vede il frontmatter, non "è" quell'agente, e non seguirà una foglia
esterna a meno che il corpo non contenga un trigger vincolante *e* il
subagent abbia `Read` *e* il path risolva dalla sua working directory.

**Implicazione V-9**: le foglie esterne sono **pericolose**. Il contenuto
vincolante resta nel corpo o viaggia nel prompt di Task (è l'orchestratore
a fare la divulgazione progressiva, non il subagent). Migrare contenuto
vincolante in una foglia su un agente dispatchato per iniezione è la forma
più insidiosa di degradare la modalità operativa: l'agente non segnala
errore, opera semplicemente senza quella regola.

[^src: raw/refactor-agent-skills/references/topologia-e-dispatch.md §La regola V-9]

## Pattern C — Unità autonoma (nessun dispatch)

Skill o agente invocati direttamente dall'utente o dalla piattaforma. Le
foglie esterne si comportano come in una skill normale: ammesse con trigger
vincolante (V-2) e path verificato.

## Tavola riepilogativa

| Pattern | Meccanica | Foglie esterne | Nota |
|---|---|---|---|
| **A** | `Task(subagent_type=<nome>)` | Ammesse con trigger vincolante + path verificato | Questa factory |
| **B** | `Read` corpo → `Task(prompt=<corpo>)` | Pericolose; preferire contenuto nel corpo o path `.claude/`-ancorato | V-9 critico |
| **C** | Invocazione diretta | Ammesse con trigger vincolante | Come una skill |

[^src: raw/refactor-agent-skills/references/topologia-e-dispatch.md §Passo 3]

## Implicazione operativa (V-9)

Prima di spostare contenuto di un agente in una foglia esterna:

1. Con quale meccanica è dispatchato? A, B o C?
2. Se B e il contenuto governa *come* opera — **resta nel corpo** o viaggia
   nel prompt di Task; non in una foglia.
3. Se A o C — foglia ammessa con trigger vincolante (V-2) e path verificato
   per chi la legge.

Il gate G11 lo verifica meccanicamente: per un agente che l'indice descrive
come dispatchato per iniezione, ogni foglia citata dal corpo deve avere un
path `.claude/`-ancorato. Una foglia citata solo con path agent-relative è
irraggiungibile e G11 fallisce — indipendentemente dalla cartella.

[^src: raw/refactor-agent-skills/references/topologia-e-dispatch.md §La regola V-9]

## Come rilevare la meccanica di dispatch

Non assumere. Cercare nell'indice di flotta (AGENTS.md, README, CLAUDE.md)
e nei corpi degli orchestratori:

- `Task(subagent_type="<nome>")` → Pattern A
- `Read("<agente>.md")` seguito da `Task(prompt=<contenuto>)` → Pattern B
- invocazione utente / piattaforma senza intermediari → Pattern C

Se il rilevamento è ambiguo, trattare come Pattern B (fail-closed): è la
scelta conservativa che non degrada la modalità operativa.

[^src: raw/refactor-agent-skills/references/topologia-e-dispatch.md §Cosa registrare a fine Fase 0]
