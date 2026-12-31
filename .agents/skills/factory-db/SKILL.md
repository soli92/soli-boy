---
name: factory-db
description: "Interroga i database PostgreSQL degli ambienti del registro (capability opt-in db_access) partendo da ambiente e servizio, schema, tabella o funzionalità, con le credenziali del file env configurato. Letture validate e read-only lato server; ambienti in read_only_envs mai scritti; scrittura spenta per default (db_access.write.enabled) e, se accesa, solo dopo dry-run, token e gate umano."
---

Dalla radice del repository leggi AGENTS.md e .codex/FACTORY.md.
Segui .claude/commands/db.md con gli argomenti forniti dopo il nome della skill.
Rispetta gli opt-in, i limiti del ruolo e le autorizzazioni della richiesta.
