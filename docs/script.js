document.addEventListener('DOMContentLoaded', () => {
  const buttons = document.querySelectorAll('.wtab');
  const bodies = {
    apps: document.getElementById('wtab-apps'),
    trash: document.getElementById('wtab-trash'),
    monitor: document.getElementById('wtab-monitor'),
  };

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-wtab');
      buttons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      Object.values(bodies).forEach((el) => el?.classList.add('hidden'));
      bodies[target]?.classList.remove('hidden');
    });
  });
});
