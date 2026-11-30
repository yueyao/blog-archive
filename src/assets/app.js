(() => {
  const input = document.getElementById('search');
  if (!input) return;

  const checkbox = document.getElementById('only-posts');
  const hint = document.getElementById('result-hint');
  const defaultHint = hint ? hint.textContent : '';
  const chips = Array.from(document.querySelectorAll('.chip'));
  const entries = Array.from(document.querySelectorAll('.entry'));
  const root = document.querySelector('.site-brand')?.getAttribute('href') || './';
  let activeTag = '';
  let indexPromise = null;
  let indexByKey = new Map();

  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(`${root}search-index.json`)
        .then((response) => response.json())
        .then((items) => {
          indexByKey = new Map(items.map((item) => [item.url, item]));
          apply();
        })
        .catch(() => []);
    }
    return indexPromise;
  }

  function apply() {
    const query = input.value.trim().toLowerCase();
    const postsOnly = Boolean(checkbox && checkbox.checked);
    let visible = 0;

    entries.forEach((entry) => {
      const tags = (entry.dataset.tags || '').split('|').filter(Boolean);
      const tagOk = !activeTag || tags.includes(activeTag);
      const typeOk = !postsOnly || entry.dataset.type === '博文';
      let textOk = true;

      if (query) {
        const item = indexByKey.get(entry.dataset.key) || {};
        const haystack = [item.title, item.summary, item.text, (item.tags || []).join(' ')]
          .join(' ')
          .toLowerCase();
        textOk = haystack.includes(query);
      }

      const matched = tagOk && typeOk && textOk;
      entry.hidden = !matched;
      if (matched) visible += 1;
    });

    if (hint) {
      hint.textContent = query || activeTag || postsOnly
        ? `匹配 ${visible} 篇`
        : defaultHint;
    }
  }

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      activeTag = chip.dataset.tag || '';
      chips.forEach((other) => other.classList.toggle('active', other === chip));
      apply();
    });
  });

  let timer = null;
  input.addEventListener('input', () => {
    if (input.value.trim()) loadIndex();
    window.clearTimeout(timer);
    timer = window.setTimeout(apply, 120);
  });

  if (checkbox) checkbox.addEventListener('change', apply);

  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    event.preventDefault();
    input.focus();
  });
})();
