# Pull request screenshots

Every clone downloads every file ever committed here, so a file a PR adds or changes must be:

- a JPEG (`.jpg`, `.jpeg`) or WebP (`.webp`) image
- under 100 KB (100,000 bytes)

CI's `check` job fails otherwise. No PNG or video. Files already here stay as they are, because
merged PRs link to them.

To convert a screenshot on macOS, 800 pixels on its longest side:

```sh
sips -s format jpeg -s formatOptions 60 -Z 800 shot.png --out .github/pr-evidence/shot.jpg
```

Leave out `-Z 800` for a smaller image, which it would enlarge. If the result is still too big, lower
`800` or `60`. To check before pushing, commit and run:

```sh
node tooling/pr-evidence.js
```

If it fails, take the file out of the commit that added it (`git commit --amend` or a rebase). Deleting
it in a later commit passes the check but can leave it in the history for good.
