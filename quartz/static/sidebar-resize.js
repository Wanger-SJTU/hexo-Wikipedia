// Draggable left and right sidebar widths, persisted per browser.
(() => {
  const DEFAULTS = { left: 280, right: 300 };
  const MINS = { left: 240, right: 260 };
  const MAXS = { left: 420, right: 420 };
  const KEYS = { left: "hexwiki:left-width", right: "hexwiki:right-width" };
  const root = document.documentElement;
  const desktop = window.matchMedia("(min-width: 1001px)");
  const widths = { ...DEFAULTS };

  for (const side of ["left", "right"]) {
    try {
      const saved = Number(localStorage.getItem(KEYS[side]));
      if (saved >= MINS[side] && saved <= MAXS[side]) widths[side] = saved;
    } catch (_) {}
  }

  function maxFor(side) {
    const other = widths[side === "left" ? "right" : "left"];
    // Compact viewports allow a narrower reading column so both rails stay useful.
    const minCenter = window.innerWidth < 1300 ? 420 : 520;
    return Math.max(MINS[side], Math.min(MAXS[side], window.innerWidth - other - minCenter - 36));
  }

  function apply(side, value) {
    const limit = maxFor(side);
    widths[side] = Math.round(Math.min(limit, Math.max(MINS[side], value)));
    root.style.setProperty("--hw-" + side + "-width", widths[side] + "px");
    const handle = document.querySelector(".sidebar-resizer--" + side);
    if (handle) handle.setAttribute("aria-valuenow", String(widths[side]));
  }

  function save(side) {
    try {
      localStorage.setItem(KEYS[side], String(widths[side]));
    } catch (_) {}
  }

  function makeHandle(side) {
    let handle = document.querySelector(".sidebar-resizer--" + side);
    if (handle) return handle;

    handle = document.createElement("div");
    handle.className = "sidebar-resizer sidebar-resizer--" + side;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("aria-label", side === "left" ? "调整左侧目录宽度" : "调整右侧信息栏宽度");
    handle.setAttribute("aria-valuemin", String(MINS[side]));
    handle.setAttribute("aria-valuemax", String(maxFor(side)));
    handle.setAttribute("tabindex", "0");
    handle.title = "拖动调整宽度，双击重置";

    handle.addEventListener("pointerdown", (event) => {
      if (!desktop.matches || event.button !== 0) return;
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = widths[side];
      document.body.classList.add("sidebar-resizing");
      handle.setPointerCapture?.(event.pointerId);

      const move = (e) => {
        const delta = e.clientX - startX;
        apply(side, side === "left" ? startWidth + delta : startWidth - delta);
      };
      const stop = () => {
        document.body.classList.remove("sidebar-resizing");
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", stop);
        save(side);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", stop, { once: true });
    });

    handle.addEventListener("dblclick", () => {
      apply(side, DEFAULTS[side]);
      save(side);
    });

    handle.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 16 : -16;
      apply(side, widths[side] + (side === "left" ? step : -step));
      save(side);
    });

    document.body.appendChild(handle);
    return handle;
  }

  apply("left", widths.left);
  apply("right", widths.right);
  makeHandle("left");
  makeHandle("right");

  document.addEventListener("nav", () => {
    setTimeout(() => {
      makeHandle("left");
      makeHandle("right");
    }, 0);
  });

  desktop.addEventListener?.("change", () => {
    if (!desktop.matches) {
      root.style.removeProperty("--hw-left-width");
      root.style.removeProperty("--hw-right-width");
    } else {
      apply("left", widths.left);
      apply("right", widths.right);
    }
  });
})();
