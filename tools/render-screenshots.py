#!/usr/bin/env python3
"""Render BotArena screenshots (1280x800) from real engine state.

No browser is available in this workspace, so the screens are drawn with
Pillow using the exact duel/leaderboard/comparison data the app's own
engine (game/engine.js + game/bots.js) computes for the shown seeds.
"""
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "screenshots"
W, H = 1280, 800
BG = (13, 18, 32)
PANEL = (29, 39, 69)
PANEL2 = (22, 30, 51)
INK = (238, 242, 255)
MUTED = (159, 176, 216)
LINE = (44, 58, 99)
ACCENT = (255, 179, 64)
COL_A = (57, 208, 255)
COL_B = (255, 107, 157)
GOOD = (61, 220, 151)
FD = "/usr/share/fonts/truetype/dejavu/"


def font(size, bold=True, mono=False):
    name = "DejaVuSansMono-Bold.ttf" if mono else (
        "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")
    return ImageFont.truetype(FD + name, size)


def engine_state():
    code = """
import { runDuel, computeLeaderboard, compareVersions } from './game/engine.js';
import { BUILTIN_BOTS, botById } from './game/bots.js';
const duel = runDuel('arena-1', botById('taktik-v2'), botById('marge'));
const league = computeLeaderboard(BUILTIN_BOTS, ['arena-1','arena-2','arena-3']);
const compare = compareVersions(botById('taktik-v1'), botById('taktik-v2'),
  ['sprint','marge','zufall-fix'].map(botById), ['arena-1','arena-2']);
console.log(JSON.stringify({ duel, league, compare }));
"""
    raw = subprocess.run(["node", "--input-type=module", "-e", code],
                         cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(raw.stdout)


def canvas(title, subtitle):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([36, 28, 104, 96], 16, fill=COL_A)
    d.text((48, 44), "BA", font=font(34), fill=(13, 18, 32))
    d.text((124, 30), title, font=font(44), fill=INK)
    d.text((126, 82), subtitle, font=font(21, bold=False), fill=MUTED)
    tabs = ["Arena", "Replay", "Leaderboard", "Version compare", "Developer"]
    x = 505
    for tab in tabs:
        w = 22 + len(tab) * 10
        active = tab.lower() in title.lower() or (title == "BotArena" and tab == "Arena")
        d.rounded_rectangle([x, 40, x + w, 86], 10,
                            fill=ACCENT if active else PANEL, outline=LINE)
        d.text((x + 13, 51), tab, font=font(17), fill=(35, 22, 0) if active else INK)
        x += w + 10
        if x > 1180:
            break
    return img, d


def panel(d, box):
    d.rounded_rectangle(box, 18, fill=PANEL2, outline=LINE, width=2)


def seedbar(d, y, seed, hash_):
    panel(d, [36, y, 1244, y + 92])
    d.text((60, y + 14), "SEED", font=font(20), fill=MUTED)
    d.text((150, y + 8), seed, font=font(48, mono=True), fill=ACCENT)
    d.text((470, y + 14), "DUEL LOG HASH", font=font(20), fill=MUTED)
    d.text((700, y + 8), hash_, font=font(48, mono=True), fill=ACCENT)


def bot_card(d, x, name, blurb, score, cap, bid, color, winner):
    panel(d, [x, 300, x + 360, 640])
    if winner:
        d.rounded_rectangle([x, 300, x + 360, 640], 18, outline=GOOD, width=5)
    d.text((x + 28, 322), name, font=font(38), fill=INK)
    d.text((x + 28, 372), blurb[:38], font=font(19, bold=False), fill=MUTED)
    d.text((x + 28, 404), str(score), font=font(96), fill=color)
    d.text((x + 28, 516), f"Capacity {cap} / 24", font=font(22), fill=MUTED)
    d.rounded_rectangle([x + 28, 550, x + 332, 572], 11, fill=(11, 16, 32))
    d.rounded_rectangle([x + 28, 550, x + 28 + int(304 * cap / 24), 572], 11, fill=color)
    d.text((x + 28, 588), f"Bid  {bid}", font=font(30, mono=True), fill=INK)


def shot_arena(state):
    duel = state["duel"]
    steps = duel["playings"][0] + duel["playings"][1]
    cur = steps[17]
    img, d = canvas("BotArena", "Sealed-bid delivery duels · deterministic replays")
    d.text((36, 128), "Bot A: Taktik v2      Bot B: Marge      Seed: arena-1      ▶ Play   ⏮ Back   Step ⏭",
           font=font(24), fill=INK)
    seedbar(d, 176, duel["seed"], duel["hash"])
    score_a = sum(s["earned"] for s in steps[:18] if s["winner"] == "taktik-v2")
    score_b = sum(s["earned"] for s in steps[:18] if s["winner"] == "marge")
    bot_card(d, 36, "Taktik v2", "Skips thin margins, spends late", score_a,
             cur["capacityAfter"]["taktik-v2"], cur["bids"]["taktik-v2"], COL_A,
             cur["winner"] == "taktik-v2")
    bot_card(d, 884, "Marge", "Bids for margin, near 70% ceiling", score_b,
             cur["capacityAfter"]["marge"], cur["bids"]["marge"], COL_B,
             cur["winner"] == "marge")
    panel(d, [420, 300, 860, 640])
    d.text((452, 326), "PLAYING 1 · SEAT PRIORITY: TAKTIK V2", font=font(19), fill=ACCENT)
    d.text((452, 362), f"Order {cur['index'] + 1} · size {cur['size']}", font=font(44), fill=INK)
    d.text((452, 430), f"ceiling {cur['ceiling']} · cost {cur['cost']}",
           font=font(24, mono=True), fill=MUTED)
    d.text((452, 464), f"bids {cur['bids']['taktik-v2']} vs {cur['bids']['marge']}",
           font=font(24, mono=True), fill=MUTED)
    winner = "Taktik v2" if cur["winner"] == "taktik-v2" else "Marge" if cur["winner"] else "Nobody"
    d.text((452, 492), f"{winner} wins +{cur['earned']}" if cur["winner"] else "Nobody wins",
           font=font(36), fill=GOOD)
    d.text((452, 548), cur["reason"][:46], font=font(21, bold=False), fill=MUTED)
    d.text((36, 664), "Order track — both playings, seats swapped in playing 2",
           font=font(22), fill=MUTED)
    for i, s in enumerate(steps):
        x = 36 + (i % 15) * 81
        y = 700 + (i // 15) * 24
        color = COL_A if s["winner"] == "taktik-v2" else COL_B if s["winner"] == "marge" else LINE
        if i >= 18:
            color = (11, 16, 32)
        d.rounded_rectangle([x, y, x + 68, y + 18], 6, fill=color, outline=LINE)
    img.save(OUT / "1-arena.png")


def shot_replay(state):
    duel = state["duel"]
    steps = duel["playings"][0] + duel["playings"][1]
    img, d = canvas("Replay", "Reopen any finished duel from its seed, step order by order")
    seedbar(d, 128, duel["seed"], duel["hash"])
    panel(d, [36, 248, 1244, 756])
    d.text((60, 268), "Step 24 / 60 · totals "
           f"{duel['totals']['taktik-v2']} – {duel['totals']['marge']} · "
           f"winner: {'Taktik v2' if duel['winner'] == 'taktik-v2' else duel['winner']}",
           font=font(28), fill=INK)
    d.rounded_rectangle([60, 322, 1220, 340], 9, fill=(11, 16, 32))
    d.rounded_rectangle([60, 322, 60 + int(1160 * 24 / 60), 340], 9, fill=ACCENT)
    y = 362
    for i in range(14, 26):
        s = steps[i]
        winner = "Taktik v2" if s["winner"] == "taktik-v2" else "Marge" if s["winner"] else "nobody"
        color = INK if i == 23 else MUTED
        d.text((60, y), f"P{s['playing']} #{s['index'] + 1} size {s['size']} ceiling {s['ceiling']}"
               f" · bids {s['bids']['taktik-v2'] or 'pass'} vs {s['bids']['marge'] or 'pass'} → {winner}"
               f"{' +' + str(s['earned']) if s['winner'] else ''}  ({s['reason'][:34]})",
               font=font(20, bold=(i == 23), mono=True), fill=color)
        y += 32
    img.save(OUT / "2-replay.png")


def shot_leaderboard(state):
    img, d = canvas("Leaderboard", "Round-robin of all built-in bots · seeds arena-1, arena-2, arena-3")
    panel(d, [36, 140, 1244, 740])
    cols = [(60, "#"), (120, "Bot"), (430, "Played"), (560, "W"), (640, "D"),
            (720, "L"), (820, "League points"), (1060, "Avg score")]
    for x, label in cols:
        d.text((x, 168), label.upper(), font=font(20), fill=MUTED)
    y = 222
    for i, row in enumerate(state["league"]):
        if i == 0:
            d.rounded_rectangle([52, y - 8, 1228, y + 58], 12, fill=(35, 48, 84))
        vals = [str(i + 1), row["name"], str(row["played"]), str(row["wins"]),
                str(row["draws"]), str(row["losses"]), str(row["points"]),
                f"{row['avgScore']:.1f}"]
        for (x, _), val in zip(cols, vals):
            d.text((x, y), val, font=font(34), fill=ACCENT if i == 0 else INK)
        y += 78
    d.text((60, y + 6), "League points: 3 per win, 1 per draw. Each duel plays both seat orders.",
           font=font(22, bold=False), fill=MUTED)
    img.save(OUT / "3-leaderboard.png")


def shot_compare(state):
    cmp_ = state["compare"]
    img, d = canvas("Compare", "Taktik v1 (X) vs Taktik v2 (Y) · same opponents, same seeds")
    panel(d, [36, 140, 1244, 756])
    d.text((60, 162), f"Total X {cmp_['totalX']} · Total Y {cmp_['totalY']} · "
           f"difference +{cmp_['diff']} for Y over {len(cmp_['rows'])} duels",
           font=font(34), fill=GOOD)
    cols = [(60, "Opponent"), (330, "Seed"), (520, "X score"), (680, "Y score"),
            (840, "Diff"), (980, "X"), (1080, "Y")]
    for x, label in cols:
        d.text((x, 228), label.upper(), font=font(19), fill=MUTED)
    y = 266
    for row in cmp_["rows"]:
        vals = [row["opponent"], row["seed"], str(row["scoreX"]), str(row["scoreY"]),
                f"+{row['diff']}" if row["diff"] >= 0 else str(row["diff"]),
                row["winnerX"], row["winnerY"]]
        for (x, _), val in zip(cols, vals):
            d.text((x, y), val, font=font(27), fill=INK)
        y += 40
    d.text((60, y + 12), f"Orders where the result changed: {len(cmp_['changedOrders'])} "
           "(first ones below)", font=font(26), fill=ACCENT)
    y += 58
    for c in cmp_["changedOrders"][:4]:
        d.text((60, y), f"vs {c['opponent']} · {c['seed']} · P{c['playing']} order {c['order']}"
               f" size {c['size']} ceiling {c['ceiling']} · X bid {c['bidX']} → {c['winnerX']}"
               f" · Y bid {c['bidY']} → {c['winnerY']}",
               font=font(19, mono=True), fill=MUTED)
        y += 34
    img.save(OUT / "4-compare.png")


def main():
    OUT.mkdir(exist_ok=True)
    state = engine_state()
    shot_arena(state)
    shot_replay(state)
    shot_leaderboard(state)
    shot_compare(state)
    for path in sorted(OUT.glob("*.png")):
        print(path.name, path.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
