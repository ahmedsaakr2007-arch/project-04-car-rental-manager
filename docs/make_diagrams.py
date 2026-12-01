"""Regenerate the four Drivo diagrams (needs Graphviz `dot` and matplotlib).

    python docs/make_diagrams.py
"""

from __future__ import annotations

import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = "DejaVu Sans"
HEAD = f'bgcolor="white"; node [fontname="{FONT}", fontsize=11]; edge [fontname="{FONT}", fontsize=9, color="#54657a"];'

USE_CASE = f"""digraph usecase {{ rankdir=LR; {HEAD}
  renter [label="Renter", shape=box, style="rounded,filled", fillcolor="#ebe7ff"];
  desk [label="Fleet desk", shape=box, style="rounded,filled", fillcolor="#d9fbef"];
  node [shape=ellipse, style=filled, fillcolor="white", color="#593bfb"];
  r1 [label="Search cars and map"]; r2 [label="Quote and book"]; r3 [label="Extend or cancel a trip"]; r4 [label="Review a finished trip"]; r5 [label="Message the desk"];
  d1 [label="Fleet calendar"]; d2 [label="Pick up and return"]; d3 [label="Counter booking"]; d4 [label="Maintenance and damages"]; d5 [label="Pricing, seasons, promos"]; d6 [label="Reports"];
  renter -> r1; renter -> r2; renter -> r3; renter -> r4; renter -> r5;
  desk -> d1; desk -> d2; desk -> d3; desk -> d4; desk -> d5; desk -> d6; desk -> r5;
}}"""

DATA_FLOW = f"""digraph dfd {{ rankdir=LR; {HEAD}
  renter [label="Renter", shape=box]; desk [label="Fleet desk", shape=box];
  web [label="Browser app\\n(HTML, CSS, JS)", shape=ellipse, style=filled, fillcolor="#ebe7ff"];
  api [label="JSON API\\n(54 actions)", shape=ellipse, style=filled, fillcolor="#d9fbef"];
  hub [label="DriveHub\\nrules R1-R20", shape=ellipse, style=filled, fillcolor="#fff1cc"];
  db [label="SQLite\\n18 tables", shape=cylinder, style=filled, fillcolor="#e0f2fe"];
  renter -> web [label="dates, choices"]; desk -> web [label="pick-up, return"]; web -> api [label="fetch"]; api -> hub [label="call"]; hub -> db [label="SQL"]; db -> hub; hub -> api; api -> web [label="JSON"];
}}"""

ACTIVITY = f"""digraph act {{ rankdir=TB; {HEAD} node [shape=box, style="rounded,filled", fillcolor="white", color="#593bfb"];
  subgraph cluster_r {{ label="Renter"; style=filled; fillcolor="#f4f2ff"; a1 [label="Pick dates and a car"]; a2 [label="Choose plan and extras"]; a3 [label="Pay the 20% deposit"]; a7 [label="Rate the trip"]; }}
  subgraph cluster_s {{ label="System"; style=filled; fillcolor="#effcf7"; b1 [label="Check R1-R4: free car, valid licence"]; b2 [label="Price: season, weekend, promo, tier"]; b3 [label="Create booking and payment"]; b6 [label="Charge late, fuel, km, damage fees"]; }}
  subgraph cluster_d {{ label="Fleet desk"; style=filled; fillcolor="#fff8e6"; c1 [label="Pick-up check (fuel, km, clean)"]; c2 [label="Return check and settle balance"]; }}
  a1 -> b1 -> b2 -> a2 -> a3 -> b3 -> c1 -> c2 -> b6 -> a7;
}}"""


def render_dot(name: str, src: str) -> None:
    path = os.path.join(HERE, name + ".dot")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(src)
    subprocess.run(["dot", "-Tpng", "-Gdpi=130", path, "-o", os.path.join(HERE, name + ".png")], check=True)


def sequence() -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    actors = ["Renter", "Browser", "API", "DriveHub", "SQLite"]
    msgs = [(0, 1, "choose dates and car"), (1, 2, "POST /api/quote"), (2, 3, "quote()"), (3, 4, "overlap + price queries"), (4, 3, "rows"), (3, 2, "lines and total"),
            (2, 1, "JSON"), (0, 1, "confirm"), (1, 2, "POST /api/book"), (2, 3, "book()"), (3, 4, "INSERT booking, deposit"), (3, 2, "booking"), (2, 1, "JSON"), (1, 0, "ticket page")]
    fig, ax = plt.subplots(figsize=(11, 7))
    for i, a in enumerate(actors):
        ax.text(i, 0.3, a, ha="center", fontsize=11, bbox=dict(boxstyle="round", fc="#ebe7ff", ec="#593bfb"))
        ax.plot([i, i], [0, -len(msgs) - 0.5], color="#9ca3af", lw=1, ls="--")
    for n, (a, b, t) in enumerate(msgs):
        y = -n - 0.5
        ax.annotate("", xy=(b, y), xytext=(a, y), arrowprops=dict(arrowstyle="->", color="#593bfb"))
        ax.text((a + b) / 2, y + 0.1, t, ha="center", fontsize=9)
    ax.set_xlim(-0.5, 4.5)
    ax.set_ylim(-len(msgs) - 1, 1)
    ax.axis("off")
    fig.savefig(os.path.join(HERE, "03-sequence-diagram.png"), dpi=130, bbox_inches="tight")


if __name__ == "__main__":
    render_dot("01-use-case-diagram", USE_CASE)
    render_dot("02-activity-diagram", ACTIVITY)
    render_dot("04-data-flow-diagram", DATA_FLOW)
    sequence()
