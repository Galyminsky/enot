// Native disclosures keep navigation operable even before this enhancement loads.
(() => {
  const header = document.querySelector(".site-header");
  if (!header) return;

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || event.target.closest?.("dialog[open]")) return;
    const disclosure = event.target.closest?.(".shell-disclosure[open]")
      ?? header.querySelector(".shell-disclosure[open]");
    if (!disclosure) return;

    disclosure.open = false;
    disclosure.querySelector("summary").focus();
    event.preventDefault();
  });

  document.addEventListener("pointerdown", event => {
    for (const disclosure of header.querySelectorAll(".shell-disclosure[open]")) {
      if (!disclosure.contains(event.target)) disclosure.open = false;
    }
  });

  matchMedia("(min-width: 64rem)").addEventListener("change", () => {
    for (const disclosure of header.querySelectorAll(".shell-disclosure[open]")) disclosure.open = false;
  });

  const footerGrid = document.querySelector(".footer-inner");
  if (footerGrid) {
    const protectedActions = [...document.querySelectorAll('main a:is([data-goatcounter-click^="google-play/"], [data-goatcounter-click^="apk/"]).button')];
    const keepFooterClear = () => {
      const footerArea = footerGrid.getBoundingClientRect();
      const actionAreas = protectedActions.map(element => element.getBoundingClientRect());
      for (const control of document.querySelectorAll(".enot-support-fab, .site-back-top")) {
        const box = control.getBoundingClientRect();
        const areas = control.matches(".enot-support-fab") ? [footerArea, ...actionAreas] : [footerArea];
        const covered = getComputedStyle(control).position === "fixed"
          && areas.some(content => content.width > 0 && content.height > 0
            && box.left < content.right && box.right > content.left
            && box.top < content.bottom && box.bottom > content.top);
        control.classList.toggle("footer-control-covered", covered);
      }
    };
    window.addEventListener("scroll", keepFooterClear, {passive: true});
    window.addEventListener("resize", keepFooterClear);
    window.addEventListener("load", keepFooterClear, {once: true});
    // Content can reflow without a window resize (font scaling, fonts, disclosures).
    const layoutObserver = new ResizeObserver(keepFooterClear);
    layoutObserver.observe(document.body);
    layoutObserver.observe(footerGrid);
    keepFooterClear();
  }
})();
