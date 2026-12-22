// Hiện dần khi cuộn + nhãn chạy theo con trỏ + nút về đầu trang.
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
}), { rootMargin: "0px 0px -8% 0px" });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

if (matchMedia("(hover:hover) and (pointer:fine)").matches) {
  const c = document.createElement("div");
  c.className = "cursor";
  c.setAttribute("aria-hidden", "true");
  c.append(document.createElement("span"));
  document.body.append(c);
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
  const step = () => {
    x += (tx - x) * 0.2; y += (ty - y) * 0.2;
    c.style.transform = `translate(${x}px,${y}px)`;
    raf = Math.hypot(tx - x, ty - y) > 0.1 ? requestAnimationFrame(step) : 0;
  };
  addEventListener("pointermove", (e) => {
    tx = e.clientX; ty = e.clientY;
    const t = e.target.closest?.("[data-cursor]");
    if (t) c.firstChild.textContent = t.dataset.cursor + " ↗";
    c.classList.toggle("on", !!t);
    raf ||= requestAnimationFrame(step);
  });
  addEventListener("click", () => c.classList.remove("on"));
}

const top = document.querySelector("[data-top]");
if (top) {
  const f = () => top.classList.toggle("show", scrollY > innerHeight * 0.8);
  addEventListener("scroll", f, { passive: true });
  top.addEventListener("click", () => scrollTo({ top: 0 }));
  f();
}
