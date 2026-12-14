# Scroll fix for "What Cassandra checks", as tested

`clock-CrEwBUHU.js` is the exact built file that was tested on a Vercel preview on 14 Dec 2026
(phone 500x900, tablet 820x992 and laptop 1280x800, all passing). It is a drop-in replacement
for `assets/clock-CrEwBUHU.js` in the deploy of 10 Dec 2026, whose source is newer than this
branch (different headline and #how copy).

The same change in source form is `site/src/scene/clock.ts`. Build from source once the newer
site source is merged; this file is only for reference. Nothing here went to production.
