# Thumbnail Lab — build & publish kit

Everything needed to rebuild and publish the site **from your own computer**. Nothing here depends on
the devserver.

Companion site to the paper *Summarize or Tease: How Thumbnails Represent Videos and Shape Viewing Decisions* (under review; author names withheld for blind review).

## Requirements

- **python3** (3.8 or newer) — macOS already has it
- **ffmpeg** — `brew install ffmpeg`

Nothing to `pip install`. The build uses only the Python standard library; `scripts/npyread.py` reads the
`.npz` files without numpy.

## Build

```bash
bash build.sh
```

That rebuilds `site/`, strips the non-public fields into `publish/`, and writes `docs/` — the folder
GitHub Pages serves. Takes a minute or two, mostly ffmpeg making the sprite sheets.

## Blind review: keeping the site anonymous

The paper is under blind review, so the published site must not identify the authors. Three separate
leaks, all handled or avoidable:

**1. The page source.** `site/index.html` keeps a commented-out cite box naming both authors and an
email address. A comment is invisible on the page but plain text in View Source. `make_deploy.py`
strips all HTML comments from the published copy and then asserts that no author name, affiliation or
email survives — the build fails rather than publishing one. The block stays in `site/index.html`, so
after acceptance you can restore it by deleting that section of `make_deploy.py`.

**2. Commit metadata.** Every commit records `user.name` and `user.email`, and they are public in the
repo's history. Set a neutral identity **for this repo only** before the first commit:

```bash
git config user.name  "Thumbnail Lab"
git config user.email "thumbnail-lab@users.noreply.github.com"
```

If you have already committed under your real name, do not try to amend it — delete `.git` and start
again. Nothing is lost; only `docs/` is tracked.

**3. The URL.** `https://<username>.github.io/...` exposes your account, and the TinyURL does not hide
it: the redirect lands in the address bar. Publish under a **free GitHub organisation** with a neutral
name instead. Naming the repo `<org>.github.io` gives a clean `https://<org>.github.io/` with no
username in it.

Keep your org membership private (GitHub's default): Organisation → People → your row → Private.

This reduces risk; it is not a guarantee. A determined reviewer could still correlate timing or other
public signals. If that matters, Cloudflare Pages publishes `<project>.pages.dev` with no repo and no
account name in the URL at all — see the Cloudflare notes in the project documentation.

## Publish (first time)

```bash
git config user.name  "Thumbnail Lab"          # before the first commit, see above
git config user.email "thumbnail-lab@users.noreply.github.com"
git init -b main
git add .
git commit -m "Thumbnail Lab companion site"
git remote add origin https://github.com/<org>/<org>.github.io.git
git push -u origin main
```

Then on GitHub: **Settings → Pages → Source: Deploy from a branch → Branch `main`, Folder `/docs` → Save.**

Your site: `https://<username>.github.io/<repo>/`

The repo name becomes part of the URL, so choose it deliberately. All asset paths in the site are
relative, so the `/<repo>/` subpath works correctly.

## Publish (every time after)

```bash
bash build.sh
git add -A && git commit -m "update site" && git push
```

Live in a minute or two.

## What gets committed

**Only `docs/`**, plus this README and `.gitignore`. Everything else is gitignored:

| Not committed | Why |
|---|---|
| `inputs/` | predictions, candidate features, the source `.mp4` videos |
| `scripts/`, `build.sh` | the generator: picking rules and the model's hazard coefficients |
| `site/`, `publish/` | working copies of the build |

On a **public** repo everything you commit is world-readable, and unlike Cloudflare there is no
build-output-directory setting to catch a mistake. `.gitignore` is that protection — read it before
changing it. After your first push, check on GitHub that only `docs/`, `README.md` and `.gitignore` are
there.

Keep this whole folder somewhere safe: the repo deliberately does not contain the inputs, so the repo
alone cannot rebuild the site.

## Editing

**Page text** — edit `site/index.html` directly. It is hand-maintained and `build_site.py` never
overwrites it, so your wording survives rebuilds. Bump the `?v=` number on a changed asset so browsers
reload it.

**Which videos appear, and their order** — `inputs/videos.csv`, one row per video, keyed by YouTube id.
Delete a row to remove a video. Only the 40 videos the paper scored can be added; the site cannot
predict for a new video.

**Recommendation rules** — near the top of `scripts/build_site.py`:
`NEAR` (how close a frame must be to stand in for another objective's pick), `NEAR_T_DUP`,
`KEEP_STRICT` (videos exempt from substitution — Safari, to match the paper's Figure 6), and
`DARK_YHIGH` (frames too dark to be thumbnails). These choose between near-equal frames; they do not
change the model.

**Captions** come from the paper's LLaVA-Video-72B scene descriptions in
`inputs/scene_descriptions.csv`, looked up by the frame's time.

After any change: `bash build.sh`, then commit and push.

## Updating to a new model fit

Replace `inputs/cf_features.npz` and `inputs/holdout_shocks.npz` with the new
`candidate_features.npz` and `holdout_predictions.npz` from the replication package, then rebuild.
`inputs/paper_estimates.json` holds the Table 6 coefficients used in the on-page explanations; regenerate
it with `python3 scripts/extract_paper_estimates.py <paper>.tex inputs/paper_estimates.json` when the
paper changes. The `.tex` is deliberately **not** in this kit — keep it out, especially on a public repo.

## Contents

    build.sh                 build everything
    scripts/build_site.py    the generator (stdlib + ffmpeg)
    scripts/npyread.py       .npz reader, no numpy
    scripts/make_deploy.py   strips non-public fields into publish/
    scripts/extract_paper_estimates.py   paper .tex -> paper_estimates.json
    inputs/                  predictions, features, scene table, videos.csv, 24 .mp4 files
    site/                    the built site; index.html is hand-maintained
    docs/                    what GitHub Pages serves (generated)
