export default defineNuxtPlugin(() => {
  document.addEventListener(
    "wheel",
    () => {
      const element = document.activeElement;
      if (element instanceof HTMLInputElement && element.type === "number") {
        element.blur();
      }
    },
    { passive: true, capture: true },
  );
});
