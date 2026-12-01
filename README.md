# MortaliTREE website

The public, interactive page for **MortaliTREE: counting every tree killed by wildfires**, built from the 2026 Stanford Sustainability Accelerator proposal.

This repository holds **only the website**: HTML, CSS, JavaScript, figures and aggregated Castle Fire cell counts. The tree-detection and tree-matching code lives elsewhere and is not part of this repository.

Live site: https://philroberge.github.io/MortaliTREE/

## What's on the page

- **Hero**: the 2020 Castle Fire map fills in square by square while the counter climbs to 912,116 trees counted and 649,455 killed.
- **The problem**: the Q3 framing, with the smoke, exposure and emissions figures and their sources.
- **Castle Fire explorer**: mortality per 600 m or 300 m square. Drag the divider to compare with the MTBS burn-severity map, and point at any square to see its trees.
- **Validation**: share of trees killed by MTBS severity class (60% low, 82% moderate, 93% high).
- **How it works**: find every tree, find it again (2020/2022 swipe), count the dead.
- **Scaling up**: Castle Fire → California 2020 (with a progress bar) → the world.
- **Who needs it, Team, Sources.**

## Updating numbers

Progress on California's 2020 season is in `assets/js/site-config.js`:

```js
california2020: { firesDone: 44, firesTotal: 489, treesCounted: 4400000, asOf: "October 2026" }
```

Edit those values, commit and push; the page updates within a minute or two.

Text lives in `index.html`; styling in `assets/css/style.css`; behaviour in `assets/js/main.js`.

## Structure

```
index.html                  the page
assets/css/style.css        styles (palette and type follow the one-pager)
assets/js/site-config.js    numbers to update
assets/js/main.js           hero animation, explorer, swipe dividers, embed messaging
assets/img/                 figures exported from the proposal one-pager
data/castle_600m.json       Castle Fire counts per 600 m cell (qx, qy, n_pre, n_dead)
data/castle_300m.json       same, 300 m cells
data/*.csv                  the same counts as CSV, linked from the Sources section
embed/squarespace-embed.html  snippet to paste into Squarespace
```

Cell coordinates `qx, qy` are cell indices (x east, y north); the map extent is the 600 m grid plus one cell of margin, matching the proposal figures, so the MTBS image lines up underneath.

## Hosting on GitHub Pages

1. Repository **Settings → Pages**.
2. **Source: Deploy from a branch**, branch **main**, folder **/ (root)**. Save.
3. The site appears at `https://philroberge.github.io/MortaliTREE/` after a minute or two.

## Adding it to Squarespace

1. In Squarespace, **Pages → +** and add a blank page (put it under *Not linked* if it should not appear in the menu). Set its URL slug, e.g. `/mortalitree`.
2. Add a section, make it **full width**, and add a **Code block**.
3. Paste the contents of `embed/squarespace-embed.html`.

When embedded, the page hides its own top menu and reports its height to Squarespace so there is a single scrollbar. Scripts in Code blocks need a Squarespace plan that allows JavaScript; without it the frame keeps a fixed height and scrolls inside itself.

## Using mortalitree.com

To serve the site at its own domain instead:

1. Register `mortalitree.com`.
2. Add a file named `CNAME` at the root of this repository containing `mortalitree.com`.
3. At the domain's DNS settings add `A` records for `@` pointing to `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, and a `CNAME` record for `www` pointing to `philroberge.github.io`.
4. In **Settings → Pages**, enter the custom domain and tick **Enforce HTTPS** once available.
5. In the Squarespace snippet, change the iframe `src` and `ORIGIN` to `https://mortalitree.com`.

## Local preview

```
python3 -m http.server 8000
```

then open http://localhost:8000 (the map data loads with `fetch`, which does not work from `file://`).

## Credits

Philippe Roberge, Rob Jackson, Stace Maples, Evan Robert and So Hirota, Stanford University. Imagery: USDA NAIP. Burn severity: MTBS. Crown detection model: DeepForest (Weinstein et al. 2020).
