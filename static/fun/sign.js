/* FREE PLAY hub sign: the loose tube (the A) drops out for a moment every 10 to 25 seconds.
   The power-on is CSS only (sign.css); without this file the sign is simply lit. */
(() => {
  const loose = document.getElementById("sign-loose");
  if (!loose || !loose.animate) return;

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const STEPS = [1, 0.2, 1, 0, 0, 0.75, 0.1, 1, 1];
  const frames = STEPS.map((opacity) => ({ opacity, easing: "step-end" }));
  let timer = 0;

  function flicker() {
    const onScreen = loose.getBoundingClientRect().bottom > 0;
    if (onScreen) loose.animate(frames, { duration: 420 });
    wait();
  }

  // Also the visibility and motion-setting handler: it drops the pending flicker and only books another
  // while the tab is showing and motion is allowed.
  function wait() {
    clearTimeout(timer);
    if (document.hidden || calm.matches) return;
    timer = setTimeout(flicker, 10000 + Math.random() * 15000);
  }

  document.addEventListener("visibilitychange", wait);
  if (calm.addEventListener) calm.addEventListener("change", wait);
  wait();
})();
