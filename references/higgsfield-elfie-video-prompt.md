# Higgsfield — Elfie on the mantel (2 references)

Canon: `references/elf-character-sheet.md`. If anything here disagrees with that sheet, the sheet wins.

## Cast mapping
| Reference | Is | Locks |
|---|---|---|
| **Reference 1** | **Elfie**: the character sheet `assets-raw/elfie-sheet.png` (front view left, back view right, face close-up top). Build it first with `python3 scripts/make_elfie_sheet.py`. | Face, hat, ears, outfit colours, candy-cane tights, chibi proportions |
| **Reference 2** | **The set**: the family's own fireplace, `assets-raw/elf-background.jpg` (1600×1200, 4:3). | Everything except Elfie |

**What Reference 2 actually shows** (it is a real photo, not a painting). A pale chimney breast in soft evening lamplight. A chunky pale-oak beam forms the mantel. A fresh pine garland with pine cones, red berries and a deep-red ribbon bow runs along the top of the beam. A gold star stocking holder stands at each end. Two red felt stockings hang below: the left one has a reindeer, and the right one has a snowman and a green cuff that reads "LET IT SNOW". A large white-framed mirror above the mantel reflects a ceiling pendant lamp. A black wood-burning stove sits in the recess below, with its door shut. The edge of a grey lampshade shows on the far right. The brief described a painted cabin with a tree, a window and an open fire. None of those are in the plate, so the prompt describes the real photo. Otherwise the model will "fix" the room to match the text.

## Files to upload
| Order | File | Path | Role |
|---|---|---|---|
| 1 | `elfie-sheet.png` | `assets-raw/elfie-sheet.png` | Reference 1: character identity (the only Elfie reference; do **not** also upload the raw toy photos) |
| 2 | `elf-background.jpg` | `assets-raw/elf-background.jpg` | Reference 2: background / start frame, kept as is |

## Settings
- **Model:** **Kling 4.5 Preview** (in the Higgsfield model list). **You have two free generations — spend #1 on a full take, keep #2 for the fix, not for experimenting.**
- **Reference images:** both go in the reference-images area, in this order — **1 `elfie-sheet.png`, 2 `elf-background.jpg`**.
- **Aspect:** **16:9** (Kling has no 4:3; the mantel sits in the middle band of the plate, so the crop only trims ceiling and floor).
- **Duration:** **10 s** if offered (the line is ~4.5 s of speech plus the wave). If only **5 s** is available, use the **Short variant** below instead.
- **Shot:** one continuous shot, no cuts.
- **Voice / dialogue:** if Kling 4.5 Preview shows a dialogue or voice field, enter the line there (bright, friendly young elf, **English accent**). If there is no speech field, keep the visual prompt as written — wave, then talk to camera — and add the voice with a **lip-sync pass** afterwards; do not burn the second free generation on audio.
- **Creativity / motion strength:** medium. If the room drifts, drop it one step (see failure modes).

## Final prompt
```
Elfie the Elf from Reference 1, a small chibi cartoon boy elf, sits on the top of the chunky pale-oak mantel beam in Reference 2, in the centre of the shelf just in front of the pine garland, between and above the two red stockings, with his legs dangling over the front edge of the beam and his curled green boots swinging gently. He is about twice the height of the gold star stocking holders. He matches Reference 1 exactly in every frame: fair peachy skin, warm brown hair, pointed ears sticking out sideways, simple dark dot eyes, a small smile and rosy cheeks, a leaf-green tunic with a dark brown belt and pale gold buckle, red-and-white candy-cane striped tights, green curled-toe boots, and a tall pointed green hat with a drooping tip, red trim and a red pom-pom. He stays a flat, softly shaded storybook cartoon, as if a picture-book elf has come to life inside the real room, and a soft warm amber glow lights his face from below like gentle firelight. The background is otherwise exactly as in Reference 2: the same mantel, garland, gold stars, stockings, white-framed mirror, wood-burning stove, wall colour and lamplight, unchanged and photographic. Elfie waves hello with one hand and the tip of his hat wobbles, then he looks straight into the camera and speaks with natural lip-sync in a bright, friendly young elf voice with an English accent, slowly and clearly for small children: "Hi Clemmie! Hi Teddy! Father Christmas needs your help — let's save Christmas!" Clemmie is said "CLEM-ee" and Teddy is said "TED-ee". The camera makes one gentle, slow push-in towards him with no cuts, and the mood is soft, warm and cosy. There are no other characters, no added text, no subtitles, no logos and no style drift.
```

## Short variant (~40 words)
```
Elfie from Reference 1 sits on the oak mantel in Reference 2, legs dangling above the stockings, warm glow on his face. Room unchanged. He waves, then says to camera in a bright English elf voice: "Hi Clemmie! Hi Teddy! Father Christmas needs your help — let's save Christmas!" Slow push-in, one shot.
```

## Failure modes, one fix each
| Failure | Fix |
|---|---|
| **Elfie is on the floor, the sofa or the stove instead of the mantel** | Set Reference 2 as the **start frame / first frame** if the model has that slot, not just as a style reference, and open the prompt with the placement sentence ("sits on the top of the chunky pale-oak mantel beam…, legs dangling over the front edge"). |
| **Background restyled** (painted, turned into a cabin, a tree or fire added, mirror removed) | Remove every word describing a scene that isn't in the photo. Keep the "exactly as in Reference 2… unchanged and photographic" sentence. If it still drifts, lower the motion / creativity strength by one step. |
| **Elfie's face or outfit drifts from the sheet** (red felt suit, plain tights, no ears, realistic doll face) | Upload **only** `elfie-sheet.png` as the character reference. The raw toy photos pull it back towards the red felt doll. If the model has a character-reference weight, raise it. Regenerate the sheet with `--force` if the sheet itself is off-canon. |
| **Names garbled in the audio** ("Clammy", "Clemmy", "Freddy") | Put the sound-it-out spelling in the **voice / dialogue field only**: `"Hi Clem-ee! Hi Ted-ee! …"`. Never put it in captions or on-screen text. Keep the exclamation marks so each name gets its own beat. |
| **Extra characters appear** (Santa, a second elf, a reindeer coming out of the stocking art) | Say "Elfie is the only character" and move "Father Christmas" so it appears only inside the quoted dialogue. If Santa still appears, change the line to "…Santa needs your help…" for that take only. |

## Before you keep a take
- [ ] Passes the 8-point identity checklist in `elf-character-sheet.md`
- [ ] Sitting on the mantel beam, not standing on it and not floating in front of it
- [ ] The room matches the photo (the stockings' own "LET IT SNOW" lettering is fine; no *added* text)
- [ ] Both names are clear, and "Clemmie" is said CLEM-ee
- [ ] One shot with a smooth push-in
