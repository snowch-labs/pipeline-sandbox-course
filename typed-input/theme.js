// Applies the learner's saved theme before the page is drawn, so a reload does
// not flash the other theme. It reads the same key as the course shell does.
// This page has no Theme button, so it normally follows the device.
(function () {
  // Lesson pages show some parts only after a run. Without scripts they show them all.
  document.documentElement.classList.add('has-scripts');
  try {
    var key = new URL('./', document.currentScript.src).pathname + ':header-theme';
    var theme = sessionStorage.getItem(key) || localStorage.getItem(key);
    if (theme === 'dark' || theme === 'light') {
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    }
  } catch (error) {
    // Without storage the page follows the device theme.
  }
})();
