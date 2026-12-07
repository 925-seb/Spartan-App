// US-01 AC4: picking an 11th interest shows "Choose up to 10 interests" and changes nothing.
document.addEventListener("DOMContentLoaded", () => {
  const form = document.querySelector("[data-interest-form]");
  if (!form) return;
  const max = Number(form.dataset.max || 10);
  const boxes = [...form.querySelectorAll('input[name="interests"]')];
  const count = form.querySelector("[data-count]");
  const err = form.querySelector("[data-live-error]");
  const show = (msg) => { err.textContent = msg; err.classList.toggle("hidden", !msg); };
  const update = () => { count.textContent = boxes.filter((b) => b.checked).length; };
  boxes.forEach((b) => b.addEventListener("change", () => {
    if (b.checked && boxes.filter((x) => x.checked).length > max) {
      b.checked = false;
      show("Choose up to 10 interests");
    } else show("");
    update();
  }));
  form.addEventListener("submit", (e) => {
    if (!boxes.some((b) => b.checked)) { e.preventDefault(); show("Add at least one interest so we can match you"); }
  });
});
