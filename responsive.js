/* Responsive disclosures only; never changes account access or application data. */
(() => {
  function disclosure(target, label, query, closeOnAction = false) {
    if (!target) return;
    const media = window.matchMedia(query);
    if (!target.id) target.id = 'mobile-' + label.toLowerCase().replace(/[^a-z]+/g, '-') + '-panel';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mobile-disclosure';
    button.setAttribute('aria-controls', target.id);
    const text = document.createElement('span');
    text.textContent = label;
    const icon = document.createElement('span');
    icon.className = 'mobile-disclosure-icon';
    icon.setAttribute('aria-hidden', 'true');
    button.append(text, icon);
    target.before(button);
    target.classList.add('responsive-collapse');
    function setOpen(open, restoreFocus = false) {
      target.dataset.collapsed = String(!open);
      button.setAttribute('aria-expanded', String(open));
      icon.textContent = open ? '−' : '☰';
      if (restoreFocus) button.focus();
    }
    function reset() {
      const focusWasInside = target.contains(document.activeElement);
      setOpen(!media.matches, media.matches && focusWasInside);
    }
    button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
    target.addEventListener('keydown', event => {
      if (event.key === 'Escape' && media.matches) {
        event.preventDefault();
        setOpen(false, true);
      }
    });
    if (closeOnAction) target.addEventListener('click', event => {
      if (media.matches && event.target.closest('a,button')) setOpen(false, true);
    });
    if (media.addEventListener) media.addEventListener('change', reset);
    else media.addListener(reset);
    reset();
  }
  disclosure(document.querySelector('.header .header-inner > nav'), 'Menu', '(max-width: 1000px) and (hover: none) and (pointer: coarse)', true);
  disclosure(document.querySelector('.officer-page #side-nav'), 'Dashboard menu', '(max-width: 767px) and (hover: none) and (pointer: coarse)', true);
  disclosure(document.querySelector('.family-filters'), 'Tree filters', '(max-width: 767px) and (hover: none) and (pointer: coarse)');
})();
