"""Cookie Tin: make a single offline gift. Only Python's standard library is needed."""
import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import unicodedata
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OVEN = ROOT / "oven"


def read(name):
    return (OVEN / name).read_text(encoding="utf-8")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fields(value, allowed, where):
    require(isinstance(value, dict), where + " 应为 JSON 对象")
    extra = set(value).difference(allowed.split())
    require(not extra, where + " 有未知字段：" + ", ".join(sorted(extra)))


def choice(value, options, where):
    require(isinstance(value, str) and value in options, where + " 可选 " + " / ".join(options))
    return value


def words(value, limit, where, multiline=False):
    require(isinstance(value, str), where + " 应为文本")
    if multiline:
        value = value.replace("\r\n", "\n").replace("\r", "\n")
    visible = re.sub(r"[\s\u200d\ufe0e\ufe0f]", "", value)
    forbidden = re.search(r"[\u200b\u200c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]", value)
    controls = any(unicodedata.category(c) in ("Cc", "Cs", "Zl", "Zp")
                   for c in value if not (multiline and c == "\n"))
    require(visible and len(value) <= limit and not forbidden and not controls,
            f"{where} 请提供 1–{limit} 字有效文本")
    return value


def drawing(value, label, closed=False):
    require(isinstance(value, str) and len(value) <= 2048 and
            re.fullmatch(r"\s*[Mm][\s0-9eE.,+\-MmLlHhVvCcSsQqTtZz]+", value),
            label + " 只支持 SVG 路径 M L H V C S Q T Z，不含标签")
    if closed:
        require(value.rstrip().lower().endswith("z") and value.lower().count("m") == 1,
                label + " 须为单个闭合轮廓（M…Z）")


def preflight(data, catalog):
    # Do not try to reimplement the SVG parser or solve geometry in Python.
    # The bundled worker runs the same design() validation as the Node CLI.
    fields(data, "scene paper tin finish palette postmark cookies prints card", "配方")
    for key, options in (("scene", catalog["scenes"]), ("paper", catalog["papers"]),
                         ("finish", catalog["finishes"]), ("tin", ["round", "square"])):
        if key in data:
            choice(data[key], options, key)
    require("scene" not in data or data.get("paper", "christmas") == "christmas", "scene 与日常 paper 不能同时使用")
    cookies = data.get("cookies")
    require(isinstance(cookies, list) and 1 <= len(cookies) <= catalog["maxCookies"], "cookies 请提供 1–9 块饼干")
    card = data.get("card")
    fields(card, "to from text style font emblem", "card")
    choice(card.get("font", "ink"), catalog["fonts"], "card.font")
    choice(card.get("style", "seal"), catalog["styles"], "card.style")
    emblem = card.get("emblem", 1)
    require(type(emblem) in (int, float) and 1 <= emblem <= len(cookies) and int(emblem) == emblem,
            "card.emblem 请填主角序号（从 1 开始）")
    chars = words(data.get("postmark", "COOKIE TIN"), 20, "postmark")
    for key in ("to", "from", "text"):
        chars += words(card.get(key), 1800 if key == "text" else 32, "card." + key, key == "text")
    palette = data.get("palette", catalog["doughs"])
    if "palette" in data:
        require(isinstance(palette, list) and 3 <= len(palette) <= 5 and
                all(v in catalog["doughs"] for v in palette) and len(set(palette)) == len(palette),
                "palette 请选 3–5 种不同面团")
    used = set()
    for index, item in enumerate(cookies):
        label = f"cookies[{index}]"
        cookie = {"shape": item} if isinstance(item, str) else item
        fields(cookie, "shape d strokes dough x y size angle secret", label)
        require(("shape" in cookie) != ("d" in cookie), label + " 请在 shape 与 d 中选一个")
        if "shape" in cookie:
            choice(cookie["shape"], catalog["shapes"], label + ".shape")
        else:
            drawing(cookie["d"], label + ".d", True)
        if "secret" in cookie:
            chars += words(cookie["secret"], 32, label + ".secret", True)
        if "dough" in cookie:
            used.add(choice(cookie["dough"], palette, label + ".dough"))
        require(("x" in cookie) == ("y" in cookie), label + " 请同时写 x 和 y")
        for key, lo, hi in (("x", 0, 160), ("y", 0, 160), ("angle", -360, 360), ("size", 15, 125)):
            v = cookie.get(key, lo)
            require(type(v) in (int, float) and lo <= v <= hi and math.isfinite(v), f"{label}.{key} 须为 {lo}–{hi}")
        strokes = cookie.get("strokes", [])
        require(isinstance(strokes, list) and len(strokes) <= 8, label + " 最多 8 条压花")
        for i, path in enumerate(strokes):
            drawing(path, f"{label}.strokes[{i}]")
    require(len(used) <= 5, "同一盒最多 5 种面团")
    prints = data.get("prints", [])
    require(isinstance(prints, list) and len(prints) <= catalog["maxPrints"], "prints 最多 20 幅")
    for i, path in enumerate(prints):
        drawing(path, f"prints[{i}]")
    return chars


def assemble(args, catalog):
    path = args.recipe
    require(path.is_file() and path.stat().st_size <= 32768, "请提供不超过 32 KiB 的配方")
    require(re.fullmatch(r"[\w-]{1,60}\.json", path.name), "配方文件名请用字母、汉字、数字、短横或下划线及 .json")
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    require(isinstance(data, dict), "配方应为 JSON 对象")
    seasonal = (args.christmas or args.scene) and "scene" not in data and data.get("paper") != "christmas"
    if seasonal:
        data["paper"] = "christmas"
    if args.scene:
        data["scene"] = args.scene
    chars = preflight(data, catalog)
    paper = data.get("paper", "linen")
    scene = data.get("scene", "morning" if paper == "christmas" else "plain")
    sheet = read(scene + ".template.html")
    font = json.loads(read(data["card"].get("font", "ink") + ".json"))
    needed = set(chars + font["controls"])
    css = font["css"] + "".join(rule for letters, rule in font["blocks"] if not needed.isdisjoint(letters))
    # Only the inert parcel contains user data. Insert it last, once.
    payload = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).replace("<", r"\u003c")
    content = ('<style>' + css + '</style><script id="tin-layout" type="text/plain">' + read("layout.js")
               + '</script><script id="parcel" type="application/json">' + payload + '</script>')
    notices = font["notices"] + "\n\n" + catalog["clipper"]
    sheet = sheet.replace("__TIN_GROUND__", catalog["backgrounds"].get(paper, ""))
    sheet = sheet.replace("__TIN_NOTICES__", escape(notices, quote=False)).replace("<!--TIN_CONTENT-->", content, 1)
    suffix = "-" + scene if args.scene else "-christmas" if seasonal else ""
    output = args.out or Path("dist", "Gifts", "tin-" + path.stem + suffix)
    if output.suffix.lower() != ".html":
        output = output / "Cookie-Tin.html"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(sheet.encode("utf-8"))
    print("配方基础检查通过。浏览器首次打开时离线排版、补边、检查几何；当前尚未验证立体造型。")
    print(output.resolve())


def main():
    catalog = json.loads(read("catalog.json"))
    parser = argparse.ArgumentParser(description="Cookie Tin · 免安装制作离线 3D 曲奇。默认优先使用现有 Node 18+。")
    parser.add_argument("recipe", type=Path, help="UTF-8 JSON 配方")
    parser.add_argument("--out", "-o", type=Path, help="输出目录或单个 .html 路径")
    parser.add_argument("--scene", help=" / ".join(catalog["scenes"]))
    parser.add_argument("--christmas", action="store_true", help="未指定场景时用圣诞清晨")
    parser.add_argument("--browser", action="store_true", help="仅使用 Python 标准库，打开时再排版")
    args = parser.parse_args()
    node = None if args.browser else shutil.which("node")
    if node:
        try:
            version = subprocess.run([node, "--version"], capture_output=True, timeout=5, check=True)
            major = int(version.stdout.lstrip(b"v").split(b".")[0])
        except (OSError, ValueError, subprocess.SubprocessError):
            major = 0
        if major >= 18:
            # Never turn a real geometry or validation error into an unchecked gift.
            return subprocess.call([node, str(ROOT / "bake.cjs"), *sys.argv[1:]])
    assemble(args, catalog)
    return 0


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if not stream.isatty():
            stream.reconfigure(encoding="utf-8", errors="backslashreplace")
    try:
        sys.exit(main())
    except (OSError, ValueError, RecursionError) as exc:
        sys.exit("Cookie Tin: " + str(exc))
