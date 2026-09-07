# QUICKSTART — soli-multi-agents-factory

From zero to **first TSK done** in 30 minutes. No need to read `PATTERN.md`.

## Prerequisites

- [Claude Code](https://claude.ai/code) with Anthropic API key configured.
- Git and Python 3.11+.

## Step 1: Clone + configure (~3 min)

```bash
git clone https://github.com/soli92/soli-multi-agents-factory.git my-factory
cd my-factory
```

Verify `factory.config.yaml` (or create from scratch with minimal fields):

```yaml
topology: knowledge-only   # or full-stack-agents for BE/FE dev-agents
routing:
  docs: agent
code_path: "."
```

> Recommended starter config: [`factory.starter.config.yaml`](factory.starter.config.yaml) — 5 core capabilities
> preconfigured (Pipeline L1→L5, Central Model Registry, Parallel Scheduler, Token Ledger, CQRL).
> Copy as `factory.config.yaml` and adapt `topology`, `code_path`, `stack`.

**Expected output**: `cat factory.config.yaml` shows `topology:` and `routing:`.

## Step 2: First ingest raw/ → wiki/ (~5 min)

```bash
cp ~/mio-documento.pdf raw/2026-07-20-mio-documento.pdf
```

In Claude Code, run in sequence:

```
/sync-docs
wiki-keeper: ingest raw/2026-07-20-mio-documento.pdf
```

**Expected output**: new file in `wiki/concepts/` or `wiki/synthesis/` with `status: draft`.

## Step 3: Create your first US + TSK (~5 min)

```bash
mkdir -p management/kanban/EP-001-primo-ep/US-001-prima-us
```

Create `management/kanban/EP-001-primo-ep/US-001-prima-us/TSK-001.md`:

```markdown
---
id: TSK-001
us: US-001
ep: EP-001
title: "Write an example wiki page"
layer: docs
consumer: agent
estimate: S
status: todo
depends_on: []
code_path: ["wiki/concepts/esempio.md"]
sprint: 1
---
Write `wiki/concepts/esempio.md` with frontmatter `status: draft`
and a descriptive paragraph about the project domain.
```

**Expected output**: `grep "^status:" TSK-001.md` → `status: todo`.

## Step 4: Run the TSK with /dev (~10 min)

```
/dev TSK-001
```

The agent: reads the TSK → sets `in-progress` → produces the artifact → closes with
`status: done` + entry in `wiki/log.md`.

**Expected output**: message with path of the produced file and `status: done` in the TSK.

## Step 5: Verify done (~2 min)

```bash
grep "^status:" management/kanban/EP-001-primo-ep/US-001-prima-us/TSK-001.md
# expected: status: done
ls wiki/concepts/esempio.md   # must exist
```

Then health check in Claude Code:

```
/lint
```

**Expected output**: report with no ERROR.

## Next steps

| Command | What it does |
|---|---|
| `/run` | Project status + automatic dispatch of ready TSKs |
| `/query <question>` | Query the wiki in natural language |
| `/heal` | Fix mechanical ERRORs from the lint report |

- Full contract: [`PATTERN.md`](PATTERN.md).
- Advanced runbooks: [`wiki/runbooks/`](wiki/runbooks/).
- Opt-in capabilities (voice, wiki-search, tavola rotonda): comment/uncomment blocks in `factory.config.yaml`.
