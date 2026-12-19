# More Dogs and Hats Implementation Plan

> **For agentic workers:** Modeling tasks are delegated to GPT 6.3 Astra; the rest runs in the main session.

**Goal:** 12 smooth, jointed Dogs and 22 smooth hats, all playable.

**Architecture:** `assets/source/riders/smooth.py` holds the shared smooth Blender kit. Each model is one `assets/source/<id>/<rev>/build.py` that writes the FBX, `thumb.png` and `meta.json`. `ArtSync` copies the newest revision to Unity. Perks are data in the catalog plus small hooks in the Rep, ledger and Upgrade code.

**Tech Stack:** Blender Python, Unity 6, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-more-dogs-and-hats-design.md`

## Global Constraints

- No perk changes watts, the Plan or a Pass.
- Sockets, joints and coordinates: `assets/source/riders/README.md`.
- Dog ≤ 14,000 triangles; hat ≤ 4,000.
- The skull at `socket_head` and the neck at `socket_neck` are the same size on every Dog, so every accessory fits. Breeds differ in muzzle, ears, body, coat and tail.

## Review Focus

- A Pug redraw leaves the old preview or choice selected: both must clear.
- The Collie's 4 cards on a 360 pt phone: all must be readable and tappable.
- A joint turned to its limit opens a hole in the neck or shoulder.
- Tall or enclosed hats (Wizard Hat, Astronaut Helmet) clip ears or the muzzle.
- The same Offer returns after a redraw: it should differ from the one refused.

## Tasks

- [ ] **1. Smooth kit and first two Dogs (Astra, alone).** `riders/smooth.py`; `dog-terrier/v4`, `dog-greyhound/v4` with joints; thumbs for the four v3 accessories; `fit` mixes old and new parts; README updated. Check: poses at joint limits show no holes.
- [ ] **2. Models (Astra, in parallel after 1).** A: Corgi v2, Husky v2, Saint Bernard v1. B: Dalmatian v2, Whippet v2, Border Collie v1. C: Dachshund, Bulldog, Pug, Shiba v1. D: the ten older hats v2. E: the ten new hats v1. Check: lineup render of each, then hats on narrow- and wide-eared Dogs.
- [ ] **3. Perks and catalog (main session, alongside 1 and 2).** `catalog.ts`: 6 Dogs, 10 hats. Test first: lost-Challenge double Rep, Riding Rep +50%, cap ×2.5, 4-card Offer, redraw differs from the refused Offer.
- [ ] **4. Signature moves (main session).** `SignatureMoves.cs` and `signatures.ts`; extend the Unity tests to all 12 Dogs.
- [ ] **5. Integrate.** `itemArt.ts`, `ArtSync.Sync`, app and Unity tests, every Dog × hat pair rendered and looked at, web build played.
- [ ] **6. Review** the whole branch, then commit.
