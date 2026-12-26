(() => {
  const hero = document.querySelector(".landing-hero");
  if (!hero) return;

  const tablist = hero.querySelector(".landing-tabs");
  const tabs = [...tablist.querySelectorAll("[data-hero-tab]")];
  const panels = tabs.map(tab => document.getElementById(tab.dataset.heroTab));

  tablist.setAttribute("role", "tablist");
  tabs.forEach((tab, index) => {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panels[index].id);
    panels[index].setAttribute("role", "tabpanel");
    panels[index].setAttribute("aria-labelledby", tab.id);
    panels[index].tabIndex = 0;
  });

  let activeIndex = 0;
  function select(index, moveFocus = false) {
    const changed = index !== activeIndex;
    activeIndex = index;
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[i].setAttribute("aria-hidden", String(!active));
      panels[i].inert = !active;
    });
    if (moveFocus) tabs[index].focus();
    if (changed) {
      try {
        window.goatcounter?.count?.({
          path: `hero-tab/home/${document.documentElement.lang}/${index === 0 ? "apps" : "worksheets"}`,
          title: "Home hero tab",
          event: true,
        });
      } catch { /* Analytics must not affect navigation. */ }
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", event => {
      if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      select(index);
    });
    tab.addEventListener("keydown", event => {
      const next = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next !== undefined) {
        event.preventDefault();
        select(next, true);
      } else if (event.key === " ") {
        event.preventDefault();
        select(index);
      }
    });
  });

  select(0);
})();
