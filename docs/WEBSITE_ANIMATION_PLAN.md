# Website animation plan: a living scene, not moving text

*Written 2026-12-08. Branch `website-prototype`. Plan only, nothing built yet.*

## 1. What went wrong, in one paragraph

The site today animates **text**: words rise in, a pen strikes a word, numbers count up, marks
draw themselves. That is motion, but it is not what Sirjan meant. The reference he means is the
**NexGen Pickleball Club page** we built on 1 to 4 Dec (he remembered it as "badminton /
nextgendaily"). That page has a **drawn world that is alive**:

- **Load sequence:** the floodlights flicker and strike on, string-light bulbs pop on one by one.
- **A looping action:** two players rally; the ball follows a real arc with bounces and shadows,
  arms swing on the beat.
- **Ambient life:** the string lights sway, the skyline drifts as you scroll.
- **It answers back:** tap the court and a ring appears where you tapped and the rally speeds up
  for two seconds. Each section drawing (PS5, cafe) reacts to a tap: the controller rumbles,
  steam puffs.
- **Section vignettes:** every section has its own small living drawing, not just text.
- **Cheap:** all SVG and CSS keyframes, paused when off screen, about 80 KB total, no WebGL.

That "vibe" (a little world you want to poke) is the target. Everything below is about getting it.

## 2. The world: the night copy desk

Keep the concept the site already owns (paper = what the bot said, dark ink panel = what the tool
returned, red = correction, marker yellow = the true value) and turn it into a **drawn scene**:
a fact-checker's desk at night, under one lamp.

**Hero scene (one loop, about 12 s):**
1. **Load:** the room is dark. The desk lamp clicks on with a short flicker (the floodlight
   strike), its cone of light lands on the desk. Dust drifts in the beam.
2. **Slips arrive:** a slip of paper (a bot reply) slides out of a small chat machine on the left.
   Beside it, a dark receipt (the tool output) prints out of a second slot, line by line.
3. **The check:** the loupe glides over the slip, then over the receipt. Matching values get a
   quick yellow marker swipe.
4. **The catch:** on a wrong slip, the red pen dips in, strikes **"FedEx"**, writes **"UPS"** in
   the margin, and a stamp thumps **Flagged**. The slip drops into a red tray; good slips slide to
   the out tray.
5. Repeat with the three real cases already on the page (FedEx vs UPS, "cancelled" vs 503,
   "€80" with no tool call) plus one correct reply. No new numbers, no new claims.

**Ambient:** the lamp cord sways a little, the machine's paper ribbon twitches, the city window
behind the desk has a few lights that go on and off.

**Tap / click:** a red ring where you tap; the desk speeds up for two seconds. Tapping a slip that
is still in flight flags it early with the stamp.

## 3. Section vignettes (one small living drawing each)

| Section | Drawing | What it does | On tap |
|---|---|---|---|
| Problem (3 cases) | each case card gets its own slip + receipt pair | the wrong word is struck only after the receipt's value lights up | replays that case |
| Action check | a "Done" button wired to a tool that sparks and fails | button says done, the cable fizzles, red X | sparks again |
| Tool-call rule | a calendar page "Monday" with an empty tool tray | the page flips, the tray stays empty, red ? stamp | flips again |
| Numbers and times | "€80" on a slip, a magnifier searching a receipt | the lens scans, finds nothing, number circled red | rescans |
| Claim by claim | a sentence that splits into separate claim strips | strips peel apart, one goes red | splits again |
| Benchmark | two jars filling with 88 beads, one per bad answer | 38 red beads fall in one jar, 8 in the other, from the real EVIDENCE.md figures | shakes the jars |
| Footer | the desk edge and the lamp, lights going off | as you reach the bottom, the lamp clicks off and the city window stays lit | lamp back on |

## 4. How it is built (copy the pickleball recipe)

- **Inline SVG + CSS keyframes**, one shared timeline per scene, `container-type: size` so it
  scales. Small TS only for taps, pausing off screen (IntersectionObserver adds `.off`) and the
  speed-up (`getAnimations().updatePlaybackRate`).
- **Drawn by hand in SVG**, one stroke weight, flat fills from the existing tokens, so it works in
  both Paper and Ink themes. Slip text uses the real page fonts.
- **Reduced motion:** every scene shows a single, finished frame (the flagged slip on the desk).
- **Budget:** hero under 60 KB, all scenes together under 150 KB. Lighthouse mobile stays 90+.

## 5. What happens to the existing work

| File | Decision |
|---|---|
| `src/hero3d.ts`, three.js, `public/models/loupe.glb` | **Retire from the hero** (recommended). The 3D loupe becomes a drawn loupe inside the scene. Alternative: keep the 3D loupe and put the drawn desk around it, but that keeps 146 KB of three.js and two visual languages. **Sirjan's call.** |
| `src/motion/pen.ts` (pen geometry) | **Keep.** The pressure pen is good; the scene's red pen and stamps reuse it. |
| `src/motion/story.ts` / `story.css` | **Rework.** The strikes move into the case vignettes; the "marks drawing themselves" next to headings go. |
| `src/motion/proof.ts` / `proof.css` | **Rework.** Report sheet motion stays; the tick track becomes the bead jars. |
| `src/sound.ts` | Keep, off by default (stamp thump, lamp click). |

The V1 plan's rule "nothing loops except the hero" is **dropped**: vignettes may loop gently while
on screen (that is what makes it feel alive), and stop off screen.

## 6. Order of work, with a stop after step 1

1. **Hero scene only.** Build it, record a short clip at 1440 and 390 wide, show Sirjan.
   **Stop here until he says yes.** This is the gate that stops another session going the wrong way.
2. Problem-case vignettes and the four check drawings (one subagent each, max 2 at once, separate
   worktrees, they own separate files).
3. Benchmark jars and the footer lamp.
4. QA: `python site/scripts/qa/check.py` passes, homepage stays under 750 words, tells scan clean,
   reduced-motion frame checked, Lighthouse mobile 90+. Screenshots before and after.

Standing rules: no em dashes, no emoji icons, no purple, no pulsing dots, no nested cards, no
invented numbers, no scroll-jacking, commits authored by Sirjan only and only when he asks.

## 7. Questions for Sirjan

1. **Is the night copy desk the right world?** (Alternative worlds if not: a sorting office where
   answers ride a conveyor past an inspector; or a switchboard where each answer is a plugged
   call traced back to its source.)
2. **The 3D loupe:** retire it for a fully drawn hero (recommended), or keep it inside the scene?
3. **Night by default?** The pickleball page's mood came from being a night scene. The desk reads
   best in the Ink theme with the lamp on; Paper theme would be the same desk by daylight.
