// Small extras for the client portal. Everything still works without this file.
document.documentElement.classList.add('js');

addEventListener('DOMContentLoaded', () => {
  // Show the files someone picked, with thumbnails for photos. Drag and drop lights up the zone.
  document.querySelectorAll('input[type=file]').forEach((input) => {
    const zone = input.closest('.drop, .attach');
    const list = input.form && input.form.querySelector('[data-picked]');
    if (zone) {
      ['dragenter', 'dragover'].forEach((t) => input.addEventListener(t, () => zone.classList.add('is-over')));
      ['dragleave', 'drop'].forEach((t) => input.addEventListener(t, () => zone.classList.remove('is-over')));
    }
    if (!list) return;
    input.addEventListener('change', () => {
      list.querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
      list.replaceChildren(...Array.from(input.files).map((file) => {
        const li = document.createElement('li');
        if (file.type.startsWith('image/')) {
          const img = document.createElement('img');
          img.src = URL.createObjectURL(file);
          img.alt = '';
          li.append(img);
        } else {
          li.classList.add('is-doc');
        }
        const name = document.createElement('span');
        name.textContent = file.name;
        li.append(name);
        return li;
      }));
      if (zone) zone.classList.toggle('has-files', input.files.length > 0);
    });
  });

  // One press sends once: the button shows it's working and can't be pressed twice.
  document.querySelectorAll('form').forEach((form) => form.addEventListener('submit', (event) => {
    const button = form.querySelector('button[type=submit]');
    if (!button) return;
    if (button.classList.contains('is-busy')) { event.preventDefault(); return; }
    button.classList.add('is-busy');
  }));

  // Ctrl or Cmd + Enter sends a message.
  document.querySelectorAll('textarea').forEach((area) => area.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && area.form) area.form.requestSubmit();
  }));
});

// Coming back with the back button: buttons work again.
addEventListener('pageshow', (event) => {
  if (event.persisted) document.querySelectorAll('.is-busy').forEach((b) => b.classList.remove('is-busy'));
});
