---
name: factory-storage
description: "Legge gli oggetti dei bucket S3-compatibili degli ambienti del registro (capability opt-in object_storage_access) con le credenziali del file env configurato: elenco, metadati, download, link pre-firmati e rinnovo. TLS verificato per default; ambienti in read_only_envs mai scritti; scrittura (upload, delete) spenta per default (object_storage_access.write.enabled) e, se accesa, solo dopo dry-run, token e gate umano. Alias: /minio."
---

Dalla radice del repository leggi AGENTS.md e .codex/FACTORY.md.
Segui .claude/commands/storage.md con gli argomenti forniti dopo il nome della skill.
Rispetta gli opt-in, i limiti del ruolo e le autorizzazioni della richiesta.
