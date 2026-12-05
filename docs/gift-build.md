# Building the private gift bundle

The public build (what is in this repo and what `npm run build` makes) contains no letter text and no likeness of Anh or Son.
The gift build is the same app plus a few private files that only Son has. Nothing private is ever committed.

## What is private, and how each piece reaches the page

| Piece | Where it lives | How the page gets it |
| --- | --- | --- |
| The letter (title, greeting, paragraphs, sign-off, vouchers) | One JSON file Son writes | Fetched at runtime from a private https URL in the page hash (`#letter=`), or read from a gitignored local file for a local-only gift build |
| Anh and Son character files (stylised likeness) | `chars_base.glb`, `anims.glb` made from Son's reference photos | Hosted in the private build's `models/` folder, replacing the public stand-ins of the same name |
| Framed photo texture on the counter (gift only) | One image | Not wired in yet (the frame shows a plain cream print). When it is added it will be loaded the same way as the character files: a private file at a fixed name |

Role play (Thử vai) needs nothing private: names and role words come from `src/content/staff.json` and `roles.json`, the labels are plain text over the scene, and no role-play state is saved anywhere except the name-label and assist-delay settings. The post hats from the character build (§2) are the only art role play relies on, and the public stand-ins already have them.

Nothing in `src/` or `public/` is ever edited with private content. Private files stay in the folder `private/` (git ignores it) or on the private host.

## 1. The letter file

Shape (all fields required, strings only; this is the exact shape `src/story/giftLetter.ts` accepts):

```json
{
  "title": "...",
  "greeting": "...",
  "paragraphs": ["...", "..."],
  "signOff": "...",
  "vouchers": ["...", "..."]
}
```

Anything else (a missing field, a number where a string belongs) is ignored and the mailbox shows the neutral line "Thư được giao riêng cho Anh." instead of the letter.

### Option A: private URL in the link (recommended)

1. Save the file as `private/letter.json`.
2. Put it on a private https host that Son controls, for example a private bucket object, a password-protected page or an unlisted file on his own server. The host must send `Access-Control-Allow-Origin` for the gift site (or `*`), because the page fetches it with `fetch` (no cookies, no referrer, no cache).
3. Build the link: the gift page URL, then `#letter=`, then the letter URL encoded:

   ```sh
   node -e 'console.log("https://GIFT-SITE/#letter=" + encodeURIComponent(process.argv[1]))' "https://PRIVATE-HOST/letter.json"
   ```

   A hash is never sent to a server, so the letter URL does not appear in the gift host's logs.
4. If the gift site uses a Content-Security-Policy, add the private host to `connect-src`. If it is not allowed, the fetch is blocked and the mailbox quietly shows the neutral line. That is the safe failure.

Only https URLs are accepted. An `http:` or malformed value is ignored.

### Option B: local file (local gift builds only)

Copy the file to `src/story/giftLetter.local.json` before running `npm run build`. The name matches `*.local` in `.gitignore`, so git never sees it. This bakes the letter into that one build, so such a build must never be published: use Option A for anything hosted publicly, and delete the file afterwards.

## 2. Character and photo files

1. Make `chars_base.glb` and `anims.glb` with the same node, bone and material names as the public ones (`npm run assets:validate` checks the names; see `spec/tasks/M7.md`). A private `chars_base.glb` must also carry the post hats `SM_prop_hat_cook`, `SM_prop_scarf_cook` and `SM_prop_cap_front` (attach extras with an `H` entry on `socket_head`, built by `tools/blender/build_characters.py`), and Anh's look must not bake a headscarf in. The public stand-ins are in `public/models/`.
2. Optimise them the way the public models are (`tools/gltf/optimize.sh`). The script writes a compressed file and an uncompressed twin in `plain/`. The twin is what loads when a strict Content-Security-Policy blocks WebAssembly, so ship both.
3. Put the files in `private/models/` (and the twins in `private/models/plain/`).

## 3. Building and hosting

The build uses relative URLs, so it works from any folder of any host:

```sh
npm ci
npx vite build --base ./           # output in dist/
rm -rf gift && cp -r dist gift
cp private/models/*.glb gift/models/                                      # overrides the stand-ins
mkdir -p gift/models/plain && cp private/models/plain/*.glb gift/models/plain/
```

Upload `gift/` to the private host. Do not put `private/letter.json` into it: with Option A the letter lives in a separate place on purpose, so the page bundle can be inspected or re-deployed without the letter ever being in it.

If the host runs a strict Content-Security-Policy, the app copes with this one (tested in headless Chromium, served from a sub-path):

```
default-src 'self'; script-src 'self'; connect-src 'self' blob: https://PRIVATE-HOST https://fonts.googleapis.com https://fonts.gstatic.com;
worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:
```

What happens when parts of it are blocked: WebAssembly blocked means walking falls back to straight lines and the models load from `models/plain/`; workers blocked means the simulation runs on the main thread; the weather request blocked means the weather card stays quiet. The scene still plays.

## 4. Verify the public build contains none of it

Run these on the **public** build output (`dist/` from a clean checkout, without Option B's file) before every public deploy:

```sh
# 1. no private files in the output
find dist \( -iname '*letter*' -o -iname '*.local*' -o -iname 'private*' \)      # expect: nothing

# 2. no letter words. Put three or four distinctive words or short phrases from the letter in a file that is NOT in the repo
#    (one per line), then:
grep -rIiF -f ~/letter-words.txt dist                                            # expect: nothing

# 3. the character files are the public stand-ins (compare with the repo)
for f in chars_base anims; do cmp dist/models/$f.glb public/models/$f.glb; done  # expect: no output

# 4. the git tree is clean of private material
git ls-files | grep -iE 'letter.*\.json|\.local'                                 # expect: nothing (giftLetter.ts is code, not the letter)
git status --short --ignored | grep -E 'private|giftLetter.local'                # expect: only ignored (!!) entries
```

`tests/e2e/build.spec.ts` (run with `npm run e2e`) repeats check 1, the OpenStreetMap credit and the CREDITS.md check automatically on a fresh build. `tests/giftLetter.test.ts` covers the loader: a bad hash, a non-https URL, a malformed file and a failing fetch all end in the neutral line.

## 5. Before sending the link

- Open the link on a phone and tap the mailbox: the letter should appear. Then open the same site without `#letter=`: the neutral line should appear.
- Sound starts muted and only after the first tap; the volume and mute switches are under Cài đặt (Settings).
- Ghi công (Credits), under Cài đặt, lists the OpenStreetMap credit and every third-party library.

## 6. v6 additions

Sơn's curly hair, the new props (bánh mì bench, drink bar, casita) and the hug and cheek-kiss clips come from the same scripts as the other characters (`tools/blender/build_characters.py` and friends), so a private likeness build keeps them; nothing new in v6 is private, and nothing in v6 reads or ships the private letter file.
