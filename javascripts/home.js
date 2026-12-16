// Day/night toggle (same behaviour and storage key as the original page) and the PhD progress counter.
(function () {
  const root = document.documentElement;
  const toggle = document.querySelector(".tdnn"), moon = document.querySelector(".moon");
  function apply(theme) {
    root.setAttribute("data-theme", theme);
    moon.classList.toggle("sun", theme !== "dark");
    toggle.classList.toggle("day", theme !== "dark");
  }
  apply(localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  toggle.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    localStorage.setItem("theme", next);
    apply(next);
  });

  const start = new Date("2024-10-01"), end = new Date("2028-10-01");
  const txt = document.getElementById("phd"), bar = document.getElementById("phd-bar");
  setInterval(() => {
    const p = Math.max(0, Math.min(100, ((Date.now() - start) / (end - start)) * 100));
    if (txt) txt.textContent = p.toFixed(8) + "%";
    if (bar) bar.style.width = p + "%";
  }, 10);
})();
