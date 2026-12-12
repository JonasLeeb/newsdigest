"""CLI:  python -m newsdigest [fetch|build|run|inspect]

fetch    pull all feeds into data/articles.json.gz
build    cluster the last window_hours and write site/
run      fetch + build (what the GitHub Action does)
inspect  print clusters to the terminal, for tuning distance_threshold
radar    run only the private topic radar (needs RADAR_PASSPHRASE)
ai       run only the public AI-progress list (needs Claude)
"""
from __future__ import annotations

import argparse
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yaml

from .analyze import build_stories, select_digest
import json

from .cluster import cluster, encode, topic_vectors
from .radar import run_radar
from .aiprogress import run_ai
from .fetch import fetch_all, load_sources, load_store
from .render import render

ROOT = Path(__file__).resolve().parent.parent
STORE = ROOT / "data" / "articles.json.gz"


def recent(store: dict, hours: int) -> list[dict]:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    return [a for a in store.values() if datetime.fromisoformat(a["published"]) >= cutoff]


def main() -> None:
    p = argparse.ArgumentParser(prog="newsdigest")
    p.add_argument("cmd", choices=["fetch", "build", "run", "inspect", "radar", "ai"])
    p.add_argument("--backend", choices=["embedding", "tfidf"], help="override clustering backend")
    p.add_argument("--threshold", type=float, help="override distance threshold")
    args = p.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    cfg = yaml.safe_load((ROOT / "config.yaml").read_text(encoding="utf-8"))
    if args.backend:
        cfg["clustering"]["backend"] = args.backend
    if args.threshold is not None:
        key = "distance_threshold" if cfg["clustering"]["backend"] == "embedding" else "tfidf_distance_threshold"
        cfg["clustering"][key] = args.threshold

    sources = load_sources(ROOT / "sources.yaml")
    if args.cmd in ("fetch", "run"):
        store = fetch_all(sources, STORE, cfg["keep_hours"])
    else:
        store = load_store(STORE)
    if args.cmd == "fetch":
        return

    articles = recent(store, cfg["window_hours"])
    clusters, X = cluster(articles, cfg["clustering"])
    topics = topic_vectors(cfg.get("topics", {}), cfg["clustering"])
    stories = build_stories(articles, clusters, X, cfg, topics)

    if args.cmd == "inspect":
        for s in stories[:40]:
            if s["n_articles"] < 2:
                continue
            flags = " ".join(f for f, on in [("DE", s["germany"]), (f"BLIND-{s['blindspot']}", s["blindspot"]),
                                              (s["topic"] or "", s["topic"])] if on)
            print(f"\n[{s['n_outlets']} outlets  L{s['coverage']['L']} C{s['coverage']['C']} R{s['coverage']['R']}  {flags}]")
            for a in s["articles"]:
                print(f"   {a['lean']:+d} {a['outlet'][:18]:18} {a['title'][:95]}")
        return

    if args.cmd == "ai":  # AI-progress list only (uses the same article window)
        run_ai(ROOT, articles, cfg)
        return

    if args.cmd == "radar":  # radar only (uses the same article window)
        emb = cfg["clustering"]["backend"] == "embedding"
        run_radar(ROOT, articles, X if emb else None, (lambda t: encode(t, cfg["clustering"])) if emb else None, cfg)
        return

    status_file = STORE.parent / "feed_status.json"
    status = json.loads(status_file.read_text()) if status_file.exists() else {}
    out = render(stories, select_digest(stories, cfg), articles, sources, status, ROOT / "site", ROOT / "static")
    logging.info("wrote %s", out)
    if args.cmd == "run":
        emb = cfg["clustering"]["backend"] == "embedding"
        try:  # the radar must never break the public digest
            run_radar(ROOT, articles, X if emb else None, (lambda t: encode(t, cfg["clustering"])) if emb else None, cfg)
        except BaseException as e:  # noqa: BLE001 - includes SystemExit from a wrong passphrase
            logging.error("radar failed: %s", str(e)[:300])
        try:  # nor must the AI-progress list
            run_ai(ROOT, articles, cfg)
        except Exception as e:  # noqa: BLE001
            logging.error("AI progress failed: %s", str(e)[:300])


if __name__ == "__main__":
    main()
