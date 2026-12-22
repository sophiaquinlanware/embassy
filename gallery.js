// The gallery inside the house: square tiles, three across, on black.
// Films play silently in their tile; click any tile to see it full size.
// The list of what to show is in media.js.

(() => {
  // The pictures are shuffled into a new order on every visit.
  const items = (window.EMBASSY_MEDIA || []).slice();
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  const cfg = window.EMBASSY;
  const grid = document.getElementById("grid");
  const viewer = document.getElementById("viewer");
  const stage = document.getElementById("viewer-stage");

  // If there is nothing to show yet, say so quietly.
  if (!items.length && !cfg.video && !cfg.youtube) {
    document.getElementById("film-note").hidden = false;
  }

  items.forEach((item, index) => {
    const li = document.createElement("li");
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile";
    tile.setAttribute("aria-label", item.kind === "video" ? "Play film" : "View photo");
    let media;
    if (item.kind === "video") {
      media = document.createElement("video");
      media.muted = true;
      media.loop = true;
      media.playsInline = true;
      media.preload = "metadata";
    } else {
      media = document.createElement("img");
      media.loading = "lazy";
      media.alt = item.alt || "";
    }
    media.src = item.src;
    tile.appendChild(media);
    tile.addEventListener("click", () => open(index));
    li.appendChild(tile);
    grid.appendChild(li);
  });

  // Films only play while they are on screen.
  const watch = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting) e.target.play().catch(() => {});
      else e.target.pause();
    }
  }, { threshold: 0.25 });
  grid.querySelectorAll("video").forEach(v => watch.observe(v));

  function open(index) {
    const item = items[index];
    stage.replaceChildren();
    let media;
    if (item.kind === "video") {
      media = document.createElement("video");
      media.controls = true;
      media.autoplay = true;
      media.loop = true;
      media.playsInline = true;
    } else {
      media = document.createElement("img");
      media.alt = item.alt || "";
    }
    media.src = item.src;
    stage.appendChild(media);
    viewer.showModal();
  }

  function close() {
    stage.replaceChildren();            // also stops a playing film
    if (viewer.open) viewer.close();
  }
  document.getElementById("viewer-close").addEventListener("click", close);
  viewer.addEventListener("click", e => { if (e.target === viewer) close(); });
  viewer.addEventListener("close", () => stage.replaceChildren());
})();
