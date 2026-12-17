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

/* Device-local accessibility preferences; no account data is stored. */
(() => {
  const key = 'beta-epsilon-text-size';
  const sizes = ['100','115','130'];
  let size = '100';
  try { const saved = localStorage.getItem(key); if (sizes.includes(saved)) size = saved; } catch (_) {}
  const panel = document.createElement('details');
  panel.className = 'be-accessibility';
  panel.innerHTML = `<summary>Accessibility settings</summary><div class="be-accessibility-content"><label for="be-text-size">Text size</label><select id="be-text-size"><option value="100">Normal</option><option value="115">Large</option><option value="130">Extra large</option></select><button type="button" class="be-reset-size">Reset text size</button><details><summary>Help and frequently asked questions</summary><p>Use your browser zoom or the text size setting to make text easier to read. Use Tab to navigate and Enter or Space to activate controls.</p><p>Forgot your password? Open the <a href="/alumni/portal/">alumni portal</a>, enter your email and select Forgot password.</p><p>Portal access requires chapter approval. For assistance, <a href="mailto:osuslb@gmail.com">contact chapter support</a>.</p></details></div>`;
  const select = panel.querySelector('select');
  function apply(value) { size = sizes.includes(value) ? value : '100'; document.documentElement.dataset.beTextSize = size; select.value = size; try { localStorage.setItem(key,size); } catch (_) {} }
  select.addEventListener('change', () => apply(select.value));
  panel.querySelector('.be-reset-size').addEventListener('click', () => apply('100'));
  const main = document.querySelector('main');
  if (main) { if (!main.id) main.id = 'main'; if (!main.hasAttribute('tabindex')) main.tabIndex = -1; } 
  const footer = document.querySelector('body > footer, footer.site-footer, footer.footer');
  if (footer) footer.before(panel);
  else document.body.append(panel);
  if (main && !document.querySelector('a[href="#'+main.id+'"]')) { const skip = document.createElement('a'); skip.className='be-skip'; skip.href='#'+main.id; skip.textContent='Skip to content'; document.body.prepend(skip); }
  apply(size);
  document.querySelectorAll('input[type="password"]').forEach((input,i) => {
    const button = document.createElement('button'); button.type='button'; button.className='be-password-toggle';
    if (!input.id) input.id='be-password-'+i;
    button.setAttribute('aria-controls',input.id); button.setAttribute('aria-pressed','false'); button.textContent='Show password';
    const label = input.closest('label');
    // Keep the original submit button first in DOM order for existing auth scripts.
    const submit = input.form && input.form.querySelector('button[type=submit],button:not([type]),input[type=submit]');
    if (submit) submit.after(button); else (label || input).after(button);
    button.addEventListener('click', () => { const show=input.type==='password'; input.type=show?'text':'password'; button.textContent=show?'Hide password':'Show password'; button.setAttribute('aria-pressed',String(show)); });
    if(input.form) input.form.addEventListener('reset',()=>{input.type='password';button.textContent='Show password';button.setAttribute('aria-pressed','false');});
  });
})();
