"""Generate Codex entry points from the reference Factory adapter (Python 3.11+)."""
import argparse
import json
from pathlib import Path
import re
import tomllib

ROOT = Path(__file__).resolve().parents[1]
SKILLS = Path(".agents/skills")
AGENTS = Path(".codex/agents")
EXTRA = {
    "onboarding": "Presenta la Factory, i task iniziali e il percorso di onboarding.",
    "complexity-budget": "Verifica il budget di complessità del progetto.",
    "pattern-view": "Filtra il PATTERN per profilo di adozione.",
    "session-analysis": "Analizza una sessione se la funzionalità è abilitata.",
}


def quote(value):
    return json.dumps(value, ensure_ascii=False)


def description(path):
    if path.stem in EXTRA:
        return EXTRA[path.stem]
    lines = path.read_text().splitlines()
    for i, line in enumerate(lines):
        if line.startswith("description:"):
            value = line.partition(":")[2].strip()
            if value in (">-", ">", "|", "|-"):
                value = lines[i + 1].strip()
            return value.strip('"').replace("<", "(").replace(">", ")")[:500]
    raise ValueError(path)


def skill(name, desc, instruction):
    folder = SKILLS / name
    yield folder / "SKILL.md", f"""---
name: {name}
description: {quote(desc)}
---

Dalla radice del repository leggi AGENTS.md e .codex/FACTORY.md.
{instruction}
Rispetta gli opt-in, i limiti del ruolo e le autorizzazioni della richiesta.
"""
    yield folder / "agents/openai.yaml", "policy:\n  allow_implicit_invocation: false\n"


def generate():
    for path in sorted(Path(".claude/commands").glob("*.md")):
        name = path.stem
        yield from skill("factory-" + name, description(path),
                         f"Segui {path} con gli argomenti forniti dopo il nome della skill.")
    yield from skill("factory-protocol", "Applica per nome un protocollo della Factory.",
                     "Seleziona il protocollo tra i file .md in .claude/skills/ per nome esatto. "
                     "Se manca il nome, elenca i protocolli. Leggi il file scelto e applicalo al compito.")
    for path in sorted(Path(".claude/agents").glob("*.md")):
        name = path.stem
        instructions = (f"Assumi il ruolo {name}. Dalla radice leggi AGENTS.md, .codex/FACTORY.md "
                        f"e {path}. Segui i protocolli indicati entro il perimetro del ruolo. "
                        "Riporta prove, file modificati e blocchi al coordinatore.")
        content = (f'name = "{name}"\ndescription = {quote(description(path))}\n'
                   f'developer_instructions = {quote(instructions)}\n')
        if name == "consistency-checker":
            content += 'sandbox_mode = "read-only"\n'
        tomllib.loads(content)
        yield AGENTS / (name + ".toml"), content


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    expected = dict(generate())
    errors = []
    for path, content in expected.items():
        if path.is_file() and path.read_text() == content:
            continue
        if args.check:
            errors.append(str(path))
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content)
    for path in [*SKILLS.glob("factory-*/SKILL.md"), *AGENTS.glob("*.toml")]:
        if path not in expected and ".codex/FACTORY.md" in path.read_text():
            errors.append(f"Verificare voce obsoleta {path}")
    if errors:
        raise SystemExit("\n".join(errors))
    print(sum(p.name == "SKILL.md" for p in expected), "skill,",
          sum(p.suffix == ".toml" for p in expected), "ruoli")


if __name__ == "__main__":
    import os
    os.chdir(ROOT)
    main()
