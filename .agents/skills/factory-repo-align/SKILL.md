---
name: factory-repo-align
description: "Verifica se il lavoro locale e' gia' sul remote, per tutti i vcs.mode di PATTERN §15 (monorepo, submodule, sibling, external). Zero mutazione: usa solo git ls-remote. Verdetto per target: aligned | diverged | unverified. Per diverged distingue avanti (commit locali non pushati) da indietro (remote avanti). Funziona anche a repo_align.enabled: false (on_explicit: true)."
---

Dalla radice del repository leggi AGENTS.md e .codex/FACTORY.md.
Segui .claude/commands/repo-align.md con gli argomenti forniti dopo il nome della skill.
Rispetta gli opt-in, i limiti del ruolo e le autorizzazioni della richiesta.
