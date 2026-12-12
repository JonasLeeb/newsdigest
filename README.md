# Daily Digest — a personal Ground News

A GitHub Action fetches 37 German + English feeds every 3 hours and groups the
articles into stories with a multilingual embedding model, so German and English
coverage of the same event lands in one story. It then labels each story with
left/center/right coverage, Germany relevance and blindspots, and publishes a
mobile web app to GitHub Pages.

## Setup (≈10 min)

1. Create a new GitHub repo, e.g. `newsdigest`, and push this folder to it.
   GitHub Pages needs a **public** repo on a free account (private works with Pro).
2. In the repo, go to **Settings → Pages → Source: GitHub Actions**.
3. Under **Actions → digest → Run workflow**, start the first run. It takes about 3–4 min
   because of the model download; later runs take about 1–2 min.
4. On the iPhone, open `https://<your-user>.github.io/newsdigest/` in **Safari**,
   then tap **Share → Add to Home Screen**. It opens full screen, like an app.

After that it updates on its own, and the ~06:17 run is your morning digest.

## Tune it (do this after 1–2 days of data)

```bash
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
git fetch origin data                      # the Action's data lives on the `data` branch
git restore --source=origin/data -- data site/archive   # -> data/articles.json.gz + archive
python -m newsdigest inspect               # prints the clusters
python -m newsdigest inspect --threshold 0.35   # stricter: try 0.35–0.50
python -m newsdigest build && open site/index.html
```

- **Unrelated articles merged** → lower `distance_threshold` in `config.yaml`.
- **The same event split into several stories** → raise it.
- **Bias labels** → edit `lean` in `sources.yaml`. They're starting values, so treat them as your own.
- **Add an outlet** → add one line to `sources.yaml`. Add `scope: de` for a domestic-news feed.
- **A feed shows "feed failed" in the Action log** → the URL changed. Fix it or delete the line.

## Files
| | |
|---|---|
| `sources.yaml` | outlets, bias, factuality, owner, feed URL |
| `config.yaml` | time window, clustering threshold, digest sizes, Germany keywords |
| `newsdigest/fetch.py` | RSS → rolling store `data/articles.json.gz` (72 h) |
| `newsdigest/cluster.py` | multilingual embeddings + agglomerative clustering |
| `newsdigest/analyze.py` | coverage, blindspots, Germany flag, ranking |
| `newsdigest/render.py` | `site/data/stories.json` + daily `site/archive/*.json` |
| `static/` | the app: `index.html`, `app.js`, `app.css`, `sw.js` (offline), icons |
| `data` branch | bot output: article store, feed status, radar state, `site/archive/`. One commit, replaced every run, so the repo doesn't grow |
| `tests/make_sample.py` | fictional offline test data (`--backend tfidf` needs no model) |

## App
Tabs: **Today** (top stories, archive picker), **Germany** (all German stories, topic filter),
**Blindspots** (missed by right / left), **Explore** (search + filters: region, topic, coverage,
language, number of sources, sort). Tap a story for coverage breakdown, factuality and all sources.
*Today → Sources & feed status* shows which feeds are working. Works offline with the last data.

## Next (weekend 3)
LLM framing comparison per story, morning push notification, "my bias" reading tracker.

## AI progress tab
A public tab listing what AI has actually achieved: solved problems, discoveries, records, first deployments.

- Each run checks AI articles from the feeds plus Google News searches (`config.yaml → ai_progress`).
  Claude (`claude -p`, model `ai_progress.model`) keeps only concrete achievements and rejects launches, funding and opinion pieces.
- Each achievement carries a **status**: claimed, peer-reviewed, verified, in use, disputed or refuted. It follows the newest
  report, so a claim can later turn verified or disputed. Earlier statuses are shown under *Status changes*.
- The first run (and any change to `queries`) looks back `backfill_days` (120) to fill the list.
- State: `data/ai_state.json` on the `data` branch. Output: `site/data/ai.json`. Needs `CLAUDE_CODE_OAUTH_TOKEN`.
  Without it, the last list is still published.
- Run only this step locally: `python -m newsdigest ai`.

## Private Radar
A hidden tab for your own narrow topics (e.g. "new lidar sensors"). Unlock it on your phone by
long-pressing the **Today** title (or opening `#unlock`) and entering the passphrase.

- Topics are edited in the app and stored encrypted in `radar/topics.enc` (AES-256-GCM, PBKDF2).
- Each run: matches from the news feeds + Google News + arXiv → Claude (`claude -p`, model in
  `config.yaml → radar.model`) keeps only real events and groups them → encrypted `site/data/radar.enc`.
- Secrets: `RADAR_PASSPHRASE`, `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`).
- Logs never contain topic names. Without Claude it falls back to keyword matching.
- **Saving:** tap **☆ Save** on a radar event or on any story (when the radar is unlocked). Saved items
  appear under **Radar → Saved** as snapshots, so they stay after the event leaves the feed. They live
  on the device and, with a GitHub token, are synced into the encrypted `radar/topics.enc` (`saved`).
