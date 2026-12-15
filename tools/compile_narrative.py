from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


ID = r"[A-Za-z][A-Za-z0-9_]*"
SPEAKERS = {"Майкл", "Официантка", "Кристин", "Посетитель", "Бобби", "Боб", "Мужчина в кепке", "Игорь", "Чак", "Парень", "Девушка", "Неизвестный мужчина", "Джек", "Мэг"}
REFS = {
    "blocks": re.compile(r'<<story(?:Text|Page) "(' + ID + r')"|\b(?:storySteps|roadResponse)\("(' + ID + r')"'),
    "labels": re.compile(r'<<story(?:Link|Label) "(' + ID + r')"|\blabel\("(' + ID + r')"|\["(Item_\w+)", "Inspect\w+"\]'),
}


class NarrativeError(Exception):
    pass


def fail(path: Path, line: int, message: str):
    raise NarrativeError(f"{path}:{line}: {message}")


def parse(path: Path, data: dict, origins: dict):
    block = None
    screens = []
    screen = []
    terminal = None
    after_separator = False

    def flush_screen(line: int):
        if not screen or not any(text.strip() for _, text in screen):
            fail(path, line, "пустой экран между разделителями")
        text = "\n".join(text for _, text in screen).strip()
        speaker = None
        match = re.match(r"^([^:\n]{1,35})(?<!\\):(?: +|(?=\n))", text)
        if match:
            speaker = match[1]
            if speaker not in SPEAKERS:
                fail(path, next(n for n, value in screen if value.strip()), f"неизвестный говорящий «{speaker}»")
            text = text[match.end():].lstrip("\n")
        if not text.strip():
            fail(path, line, "после имени говорящего ожидается текст")
        italic = text.startswith("*") and text.endswith("*") and len(text) > 2
        screens.append({"speaker": speaker, "text": (text[1:-1] if italic else text).replace(r"\:", ":"), "italic": italic})
        screen.clear()

    def flush_block(line: int):
        if block is None:
            return
        if after_separator:
            fail(path, line, "после разделителя --- ожидается текст экрана")
        if screen:
            flush_screen(line)
        if not screens and terminal != "empty":
            fail(path, line, f"блок «{block}» пуст")
        data["blocks"][block] = {
            "steps": screens.copy(),
            "terminal": None if terminal == "empty" else terminal,
        }
        screens.clear()

    def register(key: str, line: int):
        if key in origins:
            old_path, old_line = origins[key]
            fail(path, line, f"идентификатор «{key}» уже определён: {old_path}:{old_line}")
        origins[key] = (path, line)

    for number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        if line.lstrip().startswith("<!--"):
            if not re.fullmatch(r"<!--[^\n]*?-->\s*", line.lstrip()):
                fail(path, number, "комментарий должен целиком помещаться в одну строку: <!-- ... -->")
            continue
        if line.startswith("## "):
            flush_block(number)
            block = line[3:].strip()
            if not re.fullmatch(ID, block):
                fail(path, number, "после ## ожидается идентификатор из латиницы, цифр и подчёркиваний")
            register(block, number)
            terminal = None
        elif line.startswith("# ") and block is None:
            continue
        elif line.startswith("@option "):
            flush_block(number)
            block = None
            match = re.fullmatch(r"@option (" + ID + r"): (.+)", line)
            if not match or not match[2].strip():
                fail(path, number, "вариант записывается как @option identifier: Текст")
            key, text = match.groups()
            register(key, number)
            data["labels"][key] = text
        elif not line.strip():
            if block is not None and screen and screen[-1][1].strip() and not terminal:
                screen.append((number, ""))
        elif block is None:
            fail(path, number, "текст должен быть внутри блока с заголовком ##")
        elif terminal:
            fail(path, number, "после завершающей директивы должен начинаться новый блок")
        elif line == "---":
            flush_screen(number)
            after_separator = True
        elif line in ("@choices", "@end"):
            flush_screen(number)
            terminal = line[1:]
        elif line == "@empty":
            if screen or screens or after_separator:
                fail(path, number, "@empty допустима только в блоке без экранов")
            terminal = "empty"
        elif line.startswith(("@", "#", "---")):
            fail(path, number, "неизвестная директива или неверный разделитель")
        else:
            screen.append((number, line))
            after_separator = False
    flush_block(number if 'number' in locals() else 1)


def validate_sources(source_dir: Path, data: dict):
    passages = {}
    files = sorted(source_dir.rglob("*.twee"))
    for path in files:
        for number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
            match = re.match(r"^:: ([^ [{]+)", line)
            if match:
                key = match[1]
                if key in passages:
                    fail(path, number, f"повторяющийся пассаж «{key}»")
                passages[key] = path

    link = re.compile(r'<<storyLink "' + ID + r'" "(' + ID + r')" "(?:choice|next|leave)">>')
    targets = re.compile(r'<<(?:goto|include) "(' + ID + r')"|\b(?:passage|entry|nextScene): \'(' + ID + r')\'')
    for path in files:
        for number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
            for kind, pattern in REFS.items():
                for match in pattern.finditer(line):
                    key = next(value for value in match.groups() if value is not None)
                    if key not in data[kind]:
                        fail(path, number, f"отсутствует {'блок' if kind == 'blocks' else 'вариант или подпись'} «{key}»")
            if line.count('<<storyLink ') != len(list(link.finditer(line))):
                fail(path, number, 'storyLink ожидает идентификатор, целевой пассаж и тип choice, next или leave')
            for match in [*link.finditer(line), *targets.finditer(line)]:
                target = next(value for value in match.groups() if value is not None)
                if target not in passages:
                    fail(path, number, f"переход в неизвестный пассаж «{target}»")


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("narrative", type=Path)
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    data = {"blocks": {}, "labels": {}}
    origins = {}
    archived = {"story/introduction.md", "story/prologue.md"}
    try:
        for path in sorted(args.narrative.rglob("*.md")):
            if path.name != "README.md" and path.relative_to(args.narrative).as_posix() not in archived:
                parse(path, data, origins)
        validate_sources(args.source, data)
    except (NarrativeError, UnicodeError) as error:
        cli.exit(1, f"{error}\n")
    args.output.write_text("window.WestcoastNarrative = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
