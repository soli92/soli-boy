---
name: factory-security-scan
description: "Esegue sugli code_paths del cliente gli oracoli deterministici di sicurezza (semgrep, trivy config, osv-scanner offline, gitleaks sulla storia) e scrive un report a campi enumerati. Opt-in security_scan.enabled, letto dall'ancora: a flag spento lo dice ed esce senza verifiche. PASS non significa codice sicuro; l'accettazione di un rischio resta un gate umano."
---

Dalla radice del repository leggi AGENTS.md e .codex/FACTORY.md.
Segui .claude/commands/security-scan.md con gli argomenti forniti dopo il nome della skill.
Rispetta gli opt-in, i limiti del ruolo e le autorizzazioni della richiesta.
