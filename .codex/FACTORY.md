# Factory per Codex

Apri la radice del repository in una sessione Codex che carica le istruzioni di progetto.
Le skill sono in `.agents/skills/` e i profili in `.codex/agents/`.
Per vedere tutti i nomi esegui `ls .agents/skills .codex/agents`.

| Richiesta | Effetto |
|---|---|
| `$factory-onboarding` | Orientamento e task iniziali |
| `$factory-run l3` | Dashboard con nota in memoria episodica |
| `$factory-query --ephemeral Come funziona il salvataggio?` | Consultazione della wiki senza persistenza |
| `$factory-dev TSK-011 fe` | Sviluppo del task indicato se idoneo |
| `$factory-protocol state-scan` | Applicazione di un protocollo per nome |

## Esecuzione

1. Leggi `factory.config.yaml` per topologia, percorsi, routing e opt-in. Consulta le
   sezioni pertinenti di `PATTERN.md`. Usa il filesystem condiviso come fonte di stato.
2. Leggi il comando in `.claude/commands/`, il ruolo in `.claude/agents/` e solo i
   protocolli richiamati in `.claude/skills/`. Risolvi i percorsi dalla radice o,
   per i link Markdown relativi, dal documento sorgente. I file di riferimento
   restano di sola lettura durante le operazioni della Factory.
3. Interpreta `$ARGUMENTS` come dati della richiesta. Mantieni i flag, le condizioni
   di arresto e i limiti di scrittura. Usa gli strumenti Codex disponibili per
   Read/Glob/Grep, patch per Edit/Write, shell per Bash e il piano per TodoWrite.
   Usa il modello della sessione. Non importare impostazioni o permessi di altri client.
4. Per Agent/Task applica il profilo corrispondente in sequenza. Delega solo se
   richiesto esplicitamente e supportato. Se è obbligatorio un revisore indipendente
   e manca, segnala il controllo in sospeso. Evita scritture concorrenti sulla wiki.
5. Verifica gli artefatti e riporta controlli eseguiti, esiti e blocchi. Rispetta
   dry-run ed ephemeral. Per servizi esterni controlla strumenti e autorizzazioni
   prima di agire. Non pubblicare né eseguire operazioni VCS senza autorizzazione.

## Compatibilità e manutenzione

La maturità è parziale. Le regole Cursor sui ruoli rimandano agli equivalenti
della Factory di riferimento. Gli hook Stop/SessionEnd, la barra di stato,
il canale voce e il conteggio token specifici dei client richiedono supporto
del runtime. Usa solo dati di utilizzo effettivamente disponibili per Codex.
Se mancano, indica il dato come indisponibile. Evita di attribuire a Codex
sessioni Claude o Cursor. Le integrazioni MCP dipendono dal client configurato.

Dopo un aggiornamento della Factory esegui `python3 .codex/sync.py` con Python
3.11+ dalla radice. Il generatore riscrive le skill e i profili derivati.
Controlla le voci obsolete segnalate e le differenze Git prima di rimuoverle.
Con `python3 .codex/sync.py --check` verifichi la sincronizzazione senza scrivere.
Riavvia la sessione per aggiornare il catalogo.
