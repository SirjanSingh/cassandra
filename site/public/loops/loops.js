// Cassandra website loops: hero background + feature-card videos.
// Markup: <video class="loop" data-loop="name" ...> (see snippet.html).
//  - hero:    data-wide / data-tall give the 16x9 and 9x16 base paths (no extension)
//  - feature: data-src gives the base path (no extension); lazy-loaded near the viewport
// Sources are only attached when motion is allowed, so prefers-reduced-motion
// (and Save-Data) users get the jpg poster and download no video at all.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const tall = matchMedia("(max-width: 860px) and (max-aspect-ratio: 4/5)");
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const motionOK = () => !reduce.matches && !saveData;

  function base(v) {
    return v.dataset.src || (tall.matches ? v.dataset.tall : v.dataset.wide);
  }

  function setPoster(v) {
    const b = base(v);
    if (b) v.poster = b + "." + (v.dataset.posterExt || "jpg");
  }

  function attach(v) {
    const b = base(v);
    if (!b || v.dataset.attached === b) return;
    v.dataset.attached = b;
    v.querySelectorAll("source").forEach((s) => s.remove());
    for (const [ext, type] of [["webm", "video/webm"], ["mp4", "video/mp4"]]) {
      const s = document.createElement("source");
      s.src = b + "." + ext;
      s.type = type;
      v.appendChild(s);
    }
    // if the files aren't there (yet), mark the frame instead of showing a broken video
    const last = v.querySelector('source[type="video/mp4"]');
    last.addEventListener("error", () => v.parentElement.classList.add("is-missing"), { once: true });
    v.parentElement.classList.remove("is-missing");
    v.load();
  }

  function detach(v) {
    if (!v.dataset.attached) return;
    v.pause();
    delete v.dataset.attached;
    v.querySelectorAll("source").forEach((s) => s.remove());
    v.removeAttribute("src");
    v.load(); // back to the poster
  }

  function play(v) {
    const p = v.play();
    if (p && p.catch) p.catch(() => {}); // low-power mode etc.: the poster stays
  }

  const videos = [...document.querySelectorAll("video.loop")];
  const visible = new WeakMap();

  // Play only while on screen; attach lazily ~one screen ahead.
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target;
        visible.set(v, e.isIntersecting);
        if (!motionOK()) continue;
        if (e.isIntersecting) {
          attach(v);
          play(v);
        } else if (v.dataset.attached) {
          v.pause();
        }
      }
    },
    { rootMargin: "50% 0px" }
  );

  function refresh() {
    for (const v of videos) {
      setPoster(v);
      if (!motionOK()) detach(v);
      else if (v.dataset.loop === "hero" || visible.get(v)) {
        attach(v);
        play(v);
      }
    }
  }

  for (const v of videos) {
    v.muted = true; // some browsers ignore the attribute when set by markup alone
    v.playsInline = true;
    setPoster(v);
    if (motionOK() && v.dataset.loop === "hero") {
      attach(v); // above the fold: start right away
      play(v);
    }
    io.observe(v);
  }
  reduce.addEventListener("change", refresh);
  tall.addEventListener("change", refresh); // rotate / resize between hero crops
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) videos.forEach((v) => v.pause());
    else if (motionOK()) videos.forEach((v) => visible.get(v) && v.dataset.attached && play(v));
  });
})();
