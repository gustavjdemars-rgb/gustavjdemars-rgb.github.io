/*
  Portfolio home page.

  1. Reads projects.json and builds the grid.
  2. Filters the grid (All, GIS, Journalism).
  3. Plays animated thumbnails only while they are on screen.
  4. Opens a project by growing it out of its thumbnail box, and closes it by
     shrinking it back. Each project has its own URL: ?project=<id>.

  The transition animates clip-path, transform and opacity with the Web
  Animations API. Browsers without it get an instant cut. Visitors who prefer
  reduced motion get a quick fade.
*/

(() => {
  'use strict';

  const DATA_URL = 'projects.json';
  const MEDIA_DIR = 'media/projects/';
  const OPEN_MS = 560;
  const CLOSE_MS = 460;
  const EASE = 'cubic-bezier(0.65, 0, 0.25, 1)';

  const CATEGORY_NAMES = { gis: 'GIS', journalism: 'Journalism' };

  const grid = document.getElementById('grid');
  const status = document.getElementById('grid-status');
  const viewer = document.getElementById('viewer');
  const cover = document.getElementById('viewer-cover');
  const stage = document.getElementById('viewer-stage');
  const closeButton = document.getElementById('close-viewer');
  const copyButton = document.getElementById('copy-link');
  const newTabLink = document.getElementById('open-new-tab');
  const pageParts = [document.getElementById('page'), document.getElementById('footer'), document.querySelector('.skip-link')];

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canAnimate = typeof Element.prototype.animate === 'function' && CSS.supports('clip-path', 'inset(1px 1px 1px 1px)');

  const state = {
    projects: [],
    byId: new Map(),
    filter: 'all',
    openId: null,
    busy: false,
    visible: new Set(),
  };

  // ---------- Helpers ----------

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'html') node.innerHTML = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of [].concat(children)) if (child) node.append(child);
    return node;
  };

  const mediaPath = (project, file) => {
    if (!file) return '';
    if (/^(https?:)?\/\//.test(file) || file.startsWith('/')) return file;
    return MEDIA_DIR + project.id + '/' + file;
  };

  // AP style dates: "Sept. 15, 2026", "June 2, 2026", "September 2026".
  const AP_MONTHS_SHORT = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  const AP_MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const apDate = (iso) => {
    if (!iso) return '';
    const [y, m, d] = String(iso).split('-').map(Number);
    if (!m) return String(y);
    if (!d) return AP_MONTHS_LONG[m - 1] + ' ' + y;
    return AP_MONTHS_SHORT[m - 1] + ' ' + d + ', ' + y;
  };

  // "QGIS, Python and MapLibre GL JS" (AP: no serial comma)
  const listText = (items) => {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  };

  const categoryList = (categories) =>
    el('ul', { class: 'cats' }, categories.map((cat) =>
      el('li', { class: 'cat cat-' + cat }, CATEGORY_NAMES[cat] || cat)));

  const projectUrl = (id) => {
    const url = new URL(location.href);
    if (id) url.searchParams.set('project', id);
    else url.searchParams.delete('project');
    url.hash = '';
    return url.pathname + url.search;
  };

  const currentProjectId = () => new URL(location.href).searchParams.get('project');

  // ---------- Grid ----------

  function sortProjects(projects) {
    // Projects with an "order" number come first, lowest first. Then GIS, then newest first.
    return projects.slice().sort((a, b) => {
      const oa = Number.isFinite(a.order) ? a.order : Infinity;
      const ob = Number.isFinite(b.order) ? b.order : Infinity;
      if (oa !== ob) return oa < ob ? -1 : 1;
      const ga = a.categories.includes('gis') ? 0 : 1;
      const gb = b.categories.includes('gis') ? 0 : 1;
      if (ga !== gb) return ga - gb;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
  }

  function thumbnailMedia(project, index) {
    const thumb = project.thumbnail || {};
    const type = thumb.type || 'image';
    const posterFile = type === 'image' ? (thumb.poster || thumb.src) : thumb.poster;
    const media = el('div', { class: 'sheet-media', 'data-type': type });
    media.append(el('img', {
      src: mediaPath(project, posterFile),
      alt: '',
      loading: index < 2 ? 'eager' : 'lazy', // the first row is visible on load
      decoding: 'async',
      width: 1200,
      height: 900,
    }));
    if (type === 'video' || type === 'html') media.dataset.src = mediaPath(project, thumb.src);
    return media;
  }

  // Small site icon for the publication in "facts.published" (same icons as the "Published in" box)
  const PUBLISHER_ICONS = {
    'Sahan Journal': 'https://i0.wp.com/sahanjournal.com/wp-content/uploads/2023/04/cropped-sahan-favicon-nobg.png?fit=64%2C64&ssl=1',
    'Minnesota Daily': 'media/mndaily-favicon.jpg',
    'Star Tribune': 'https://www.google.com/s2/favicons?domain=startribune.com&sz=64',
    'Park Bugle': 'https://parkbugle.org/wp-content/uploads/2021/04/parkbugle_fav.jpg',
    'El Minnesota de Hoy': 'https://www.elminnesotadehoy.com/wp-content/uploads/2020/01/cropped-Screen-Shot-2021-12-30-at-12.13.06-PM-192x192.png',
  };

  function publisherIcon(project) {
    const name = project.facts && project.facts.published;
    const src = name && PUBLISHER_ICONS[name];
    if (!src) return null;
    return el('img', {
      class: 'sheet-publisher', src, alt: name, title: name,
      width: 18, height: 18, referrerpolicy: 'no-referrer', loading: 'lazy',
    });
  }

  // Optional buttons shown over a thumbnail on hover, from the project's "actions" list.
  // An action with a "url" opens that page in a new tab; one without does what clicking the card does.
  function actionBubbles(project) {
    if (!Array.isArray(project.actions) || !project.actions.length) return null;
    const externalUrl = externalViewUrl(project);
    return el('div', { class: 'sheet-actions' }, project.actions.map((action) => {
      const url = action.url || externalUrl;
      return url
        ? el('a', { class: 'sheet-action', href: url, target: '_blank', rel: 'noopener', text: action.label })
        : el('a', { class: 'sheet-action', href: projectUrl(project.id), 'data-id': project.id, text: action.label });
    }));
  }

  // Sites that refuse to be shown in a frame open straight to the article in a new tab
  function externalViewUrl(project) {
    const view = project.view || {};
    return view.type === 'embed' && view.frameable === false && view.url ? view.url : null;
  }

  function renderGrid() {
    const items = state.projects.map((project, index) => {
      const year = project.date ? String(project.date).slice(0, 4) : '';
      const external = externalViewUrl(project);
      const link = el('a', {
        class: 'sheet-link',
        href: external || projectUrl(project.id),
        'data-id': project.id,
        'data-external': external ? 'true' : null,
        target: external ? '_blank' : null,
        rel: external ? 'noopener' : null,
      }, [
        // The title sits inside the frame, on white, so the frame's outer line runs around both
        el('div', { class: 'sheet-frame' }, [
          thumbnailMedia(project, index),
          el('h3', { class: 'sheet-title', text: project.title }),
        ]),
        el('div', { class: 'sheet-collar' }, [
          el('p', { class: 'sheet-meta' }, [
            publisherIcon(project),
            categoryList(project.categories),
            year ? el('span', { class: 'sheet-year', text: year }) : null,
          ]),
        ]),
      ]);
      return el('li', { class: 'sheet', 'data-id': project.id, 'data-categories': project.categories.join(' ') }, [
        link,
        actionBubbles(project),
      ]);
    });
    grid.replaceChildren(...items);

    for (const key of ['all', 'gis', 'journalism']) {
      const count = key === 'all' ? state.projects.length : state.projects.filter((p) => p.categories.includes(key)).length;
      const node = document.querySelector(`[data-count="${key}"]`);
      if (node) node.textContent = count;
    }

    grid.addEventListener('click', onGridClick);
    observeThumbnails();
  }

  function onGridClick(event) {
    const link = event.target.closest('.sheet-link, .sheet-action[data-id]');
    if (!link || link.dataset.external) return;
    // Let modified clicks open the deep link in a new tab or window.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openFromGrid(link.dataset.id);
  }

  // ---------- Filters ----------

  function setupFilters() {
    const menu = document.getElementById('filter-menu');
    const toggle = document.getElementById('filter-toggle');
    if (!menu) return;
    const boxes = [...menu.querySelectorAll('input[data-filter]')];
    const allBox = boxes.find((b) => b.dataset.filter === 'all');
    const catBoxes = boxes.filter((b) => b !== allBox);

    function sync() {
      state.filter = new Set(catBoxes.filter((b) => b.checked).map((b) => b.dataset.filter));
      allBox.checked = state.filter.size === catBoxes.length;
      allBox.indeterminate = state.filter.size > 0 && !allBox.checked;
      menu.classList.toggle('is-filtered', !allBox.checked);
      applyFilter(true);
    }

    allBox.addEventListener('change', () => {
      catBoxes.forEach((b) => { b.checked = allBox.checked; });
      sync();
    });
    catBoxes.forEach((b) => b.addEventListener('change', sync));

    // Hover opens it; a click or tap pins it open (for touch screens), and a second click closes it
    function setOpen(open) {
      menu.classList.toggle('open', open);
      menu.classList.toggle('closed', !open);
      toggle.setAttribute('aria-expanded', String(open));
    }
    toggle.addEventListener('click', () => setOpen(!menu.classList.contains('open')));
    menu.addEventListener('mouseenter', () => { menu.classList.remove('closed'); toggle.setAttribute('aria-expanded', 'true'); });
    menu.addEventListener('mouseleave', () => { if (!menu.classList.contains('open')) toggle.setAttribute('aria-expanded', 'false'); });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) { menu.classList.remove('open', 'closed'); toggle.setAttribute('aria-expanded', 'false'); } });
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { setOpen(false); toggle.focus(); }
    });

    // Size "Projects", "Filter" and the icon to match the name in the bio box
    const name = document.querySelector('.site-name');
    const bar = document.querySelector('.legend');
    if (name && bar) {
      const matchName = () => bar.style.setProperty('--name-size', getComputedStyle(name).fontSize);
      new ResizeObserver(matchName).observe(name);
      matchName();
    }

    // Nudge "Projects" right so the tail of its j hangs over a cream lozenge in the frieze below.
    // The frieze repeats every 40px from just inside its 3px border, with a lozenge centred at 16px.
    const title = document.getElementById('projects-title');
    const j = title && title.querySelector('.legend-j');
    if (j && bar) {
      const TILE = 40, LOZENGE = 16, BORDER = 3;
      const seat = () => {
        title.style.translate = '';
        const jr = j.getBoundingClientRect();
        const x = jr.left + jr.width / 2 - bar.getBoundingClientRect().left - BORDER;
        const nudge = (((LOZENGE - 6 - x) % TILE) + TILE) % TILE;
        title.style.translate = nudge ? `${nudge.toFixed(1)}px 0` : '';

        // Cut the two lines above the frieze where the j's tail passes through, with a little space either side
        const moved = j.getBoundingClientRect();
        const left = bar.getBoundingClientRect().left;
        const style = getComputedStyle(title);
        const em = parseFloat(style.fontSize);
        const spacing = parseFloat(style.letterSpacing) || 0;
        // Where the j's ink actually is at each line, relative to its letter box (letter spacing excluded),
        // measured from the rendered font in em: at the thin top line only the stem crosses; at the 4px line
        // the stem plus the start of the tail's curl. Each line gets its own cut so every line end sits GAP px from the j.
        const box = { l: moved.left - left, r: moved.right - spacing - left };
        const GAP = 5;
        const cut = (name, l, r) => {
          bar.style.setProperty(`--${name}-start`, (box.l + l * em - GAP).toFixed(1) + 'px');
          bar.style.setProperty(`--${name}-end`, (box.r + r * em + GAP).toFixed(1) + 'px');
        };
        cut('j-thin', 0.043, -0.040);
        cut('j-mid', -0.027, -0.059);
      };
      new ResizeObserver(seat).observe(bar);
      if (document.fonts) document.fonts.ready.then(seat);
    }

    state.selectAll = () => { allBox.checked = true; allBox.dispatchEvent(new Event('change')); };
  }

  function applyFilter(announce) {
    const selected = state.filter;
    const showAll = !(selected instanceof Set);
    let shown = 0;
    grid.querySelectorAll('.sheet').forEach((item) => {
      const match = showAll || item.dataset.categories.split(' ').some((c) => selected.has(c));
      item.hidden = !match;
      if (match) shown++;
    });
    if (announce) {
      const names = showAll ? [] : [...selected].map((c) => CATEGORY_NAMES[c] || c);
      const label = showAll || names.length === Object.keys(CATEGORY_NAMES).length ? 'all categories' : names.join(' and ');
      status.textContent = shown === 0
        ? 'No categories selected. Choose one in the filter menu.'
        : `Showing ${shown} ${shown === 1 ? 'project' : 'projects'} in ${label}.`;
    }
  }

  // ---------- Animated thumbnails ----------

  let observer;

  function observeThumbnails() {
    const animated = grid.querySelectorAll('.sheet-media[data-type="video"], .sheet-media[data-type="html"]');
    if (!animated.length || !('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) state.visible.add(entry.target);
        else state.visible.delete(entry.target);
        if (entry.isIntersecting) playThumb(entry.target);
        else pauseThumb(entry.target);
      }
    }, { threshold: 0.1 });
    animated.forEach((media) => observer.observe(media));
    reducedMotion.addEventListener('change', () => {
      animated.forEach((media) => (reducedMotion.matches ? stopThumb(media) : state.visible.has(media) && playThumb(media)));
    });
  }

  function playThumb(media) {
    if (reducedMotion.matches || state.openId) return;
    if (media.dataset.type === 'video') {
      let video = media.querySelector('video');
      if (!video) {
        video = el('video', { muted: true, loop: true, playsinline: true, preload: 'auto', 'aria-hidden': 'true', tabindex: '-1' });
        video.muted = true; // the attribute alone is not enough for autoplay in some browsers
        video.src = media.dataset.src;
        video.addEventListener('playing', () => media.classList.add('is-playing'));
        media.append(video);
      }
      video.play().catch(() => {});
    } else {
      let frame = media.querySelector('iframe');
      if (!frame) {
        frame = el('iframe', { src: media.dataset.src, title: '', 'aria-hidden': 'true', tabindex: '-1', scrolling: 'no' });
        frame.addEventListener('load', () => {
          media.classList.add('is-playing');
          frame.contentWindow.postMessage({ cover: state.visible.has(media) && !state.openId ? 'play' : 'pause' }, '*');
        });
        media.append(frame);
      } else {
        frame.contentWindow.postMessage({ cover: 'play' }, '*');
      }
    }
  }

  function pauseThumb(media) {
    const video = media.querySelector('video');
    if (video) video.pause();
    const frame = media.querySelector('iframe');
    if (frame && frame.contentWindow) frame.contentWindow.postMessage({ cover: 'pause' }, '*');
  }

  function stopThumb(media) {
    pauseThumb(media);
    media.classList.remove('is-playing');
  }

  const pauseAllThumbs = () => grid.querySelectorAll('.sheet-media').forEach(pauseThumb);
  const resumeVisibleThumbs = () => state.visible.forEach(playThumb);

  // ---------- Project content ----------

  function factsBox(project) {
    const facts = project.facts || {};
    const rows = [];
    const add = (term, value) => {
      if (!value || (Array.isArray(value) && !value.length)) return;
      rows.push(el('dt', { text: term }));
      if (Array.isArray(value)) rows.push(el('dd', {}, el('ul', {}, value.map((v) => el('li', { text: v })))));
      else rows.push(el('dd', { text: value }));
    };
    add('Date', apDate(project.date));
    add('Role', facts.role);
    add('Tools used', facts.tools);
    add('Data sources', facts.data);
    add('Published in', facts.published);

    const links = (project.links || []).map((link) =>
      el('li', {}, el('a', { href: link.url, target: '_blank', rel: 'noopener', text: link.label })));

    return el('aside', { class: 'facts', 'aria-label': 'Project details' }, [
      el('dl', {}, rows),
      links.length ? el('ul', { class: 'project-links' }, links) : null,
    ]);
  }

  function writeupBody(project) {
    const blocks = (project.body || []).map((block) => {
      if (typeof block === 'string') return el('p', { html: block });
      if (block.image) {
        return el('figure', {}, [
          el('img', { src: mediaPath(project, block.image), alt: block.alt || '', loading: 'lazy', decoding: 'async' }),
          block.caption ? el('figcaption', { text: block.caption }) : null,
        ]);
      }
      return null;
    });
    return el('div', { class: 'writeup-body' }, blocks);
  }

  function renderWriteup(project, linkOutUrl) {
    const thumb = project.thumbnail || {};
    const leadFile = project.lead || thumb.poster || thumb.src;
    const head = el('header', { class: 'writeup-head' }, [
      categoryList(project.categories),
      el('h2', { class: 'writeup-title', id: 'viewer-title', text: project.title }),
      el('p', { class: 'writeup-summary', text: project.summary }),
    ]);
    if (linkOutUrl) {
      head.append(el('div', { class: 'linkout' }, [
        el('a', { class: 'button', href: linkOutUrl, target: '_blank', rel: 'noopener' }, [
          'Open the project',
          el('span', { class: 'visually-hidden', text: ' (opens in a new tab)' }),
        ]),
        el('p', { class: 'linkout-note', text: 'This project opens on its own site.' }),
      ]));
    }
    return el('article', { class: 'writeup' }, [
      head,
      leadFile ? el('figure', { class: 'writeup-lead' }, el('img', { src: mediaPath(project, leadFile), alt: '', decoding: 'async' })) : null,
      el('div', { class: 'writeup-grid' }, [writeupBody(project), factsBox(project)]),
    ]);
  }

  // Fills the stage. Resolves when the content is ready to be shown.
  function renderProject(project) {
    const view = project.view || { type: 'writeup' };
    stage.replaceChildren();
    stage.classList.remove('is-embed');
    newTabLink.hidden = true;
    stage.removeAttribute('aria-busy');

    if (view.type === 'embed' && view.frameable !== false) {
      stage.classList.add('is-embed');
      newTabLink.href = view.url;
      newTabLink.hidden = false;
      const frame = el('iframe', {
        src: view.url,
        title: project.title,
        allow: 'fullscreen; geolocation',
        allowfullscreen: true,
      });
      stage.append(el('h2', { class: 'visually-hidden', id: 'viewer-title', text: project.title }), frame);
      stage.setAttribute('aria-busy', 'true');
      return new Promise((resolve) => {
        const done = () => { stage.removeAttribute('aria-busy'); resolve(); };
        frame.addEventListener('load', () => {
          forwardEscape(frame);
          done();
        }, { once: true });
        setTimeout(done, 8000);
      });
    }

    const linkOut = view.type === 'embed' ? view.url : null;
    stage.append(renderWriteup(project, linkOut));
    stage.scrollTop = 0;
    return Promise.resolve();
  }

  // Esc inside a same-origin embed still closes the project.
  function forwardEscape(frame) {
    try {
      frame.contentWindow.document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') requestClose();
      });
    } catch (error) {
      // Cross-origin frame: the close button is the way out.
    }
  }

  // ---------- Opening and closing ----------

  function boxFor(id) {
    const item = grid.querySelector(`.sheet[data-id="${CSS.escape(id)}"]`);
    if (!item || item.hidden) return null;
    return item.querySelector('.sheet-media');
  }

  // Builds the picture that grows out of the box: the current frame of a
  // playing video or canvas cover, otherwise the poster.
  function fillCover(box, project) {
    cover.replaceChildren();
    if (box && box.classList.contains('is-playing')) {
      let source = box.querySelector('video');
      if (source && source.readyState < 2) source = null;
      if (!source) {
        try {
          const frame = box.querySelector('iframe');
          source = frame && frame.contentDocument.querySelector('canvas');
        } catch (error) { /* cross-origin cover */ }
      }
      if (source) {
        const canvas = document.createElement('canvas');
        canvas.width = source.videoWidth || source.width;
        canvas.height = source.videoHeight || source.height;
        try {
          canvas.getContext('2d').drawImage(source, 0, 0);
          cover.append(canvas);
          return;
        } catch (error) { /* fall through to the poster */ }
      }
    }
    const thumb = project.thumbnail || {};
    cover.append(el('img', { src: mediaPath(project, thumb.poster || thumb.src), alt: '' }));
  }

  function geometry(rect) {
    const vw = viewer.clientWidth;
    const vh = viewer.clientHeight;
    const scale = Math.max(vw / rect.width, vh / rect.height);
    return {
      clipFrom: `inset(${rect.top}px ${vw - rect.right}px ${vh - rect.bottom}px ${rect.left}px)`,
      clipTo: 'inset(0px 0px 0px 0px)',
      coverFrom: `translate(${rect.left}px, ${rect.top}px) scale(1)`,
      coverTo: `translate(${(vw - rect.width * scale) / 2}px, ${(vh - rect.height * scale) / 2}px) scale(${scale})`,
    };
  }

  function setPageInert(inert) {
    pageParts.forEach((part) => { if (part) part.inert = inert; });
    document.documentElement.classList.toggle('viewer-open', inert);
  }

  function openFromGrid(id) {
    if (state.busy || state.openId) return;
    history.pushState({ project: id, pushed: true }, '', projectUrl(id));
    showProject(id, { animate: true });
  }

  async function showProject(id, { animate }) {
    const project = state.byId.get(id);
    if (!project) return;
    state.busy = true;
    state.openId = id;
    pauseAllThumbs();

    const box = boxFor(id);
    const motion = animate && canAnimate && !reducedMotion.matches && box;
    const ready = renderProject(project);

    setPageInert(true);
    viewer.hidden = false;
    document.title = project.title + ' | ' + baseTitle;

    if (motion) {
      const rect = box.getBoundingClientRect();
      fillCover(box, project);
      const g = geometry(rect);
      cover.style.width = rect.width + 'px';
      cover.style.height = rect.height + 'px';
      cover.hidden = false;
      stage.style.opacity = '0';
      setControlsVisible(false);
      const grow = viewer.animate([{ clipPath: g.clipFrom }, { clipPath: g.clipTo }], { duration: OPEN_MS, easing: EASE });
      cover.animate([{ transform: g.coverFrom }, { transform: g.coverTo }], { duration: OPEN_MS, easing: EASE, fill: 'forwards' });
      await grow.finished.catch(() => {});
      setControlsVisible(true);
      viewer.focus({ preventScroll: true });
      // The project is open. Close works from here, even while an embed loads.
      state.busy = false;
      const loading = waitingNote(ready);
      await ready;
      loading.remove();
      if (state.openId !== id || state.busy) return; // closed while loading
      await stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }).finished.catch(() => {});
      stage.style.opacity = '';
    } else {
      cover.replaceChildren();
      stage.style.opacity = '';
      setControlsVisible(true);
      if (animate && canAnimate && reducedMotion.matches) {
        viewer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
      }
      viewer.focus({ preventScroll: true });
    }
    state.busy = false;
  }

  function waitingNote(ready) {
    const note = el('p', { class: 'viewer-loading', role: 'status', text: 'Loading project' });
    let shown = false;
    const timer = setTimeout(() => { shown = true; viewer.append(note); }, 400);
    ready.then(() => clearTimeout(timer));
    return { remove: () => { clearTimeout(timer); if (shown) note.remove(); } };
  }

  function setControlsVisible(visible) {
    document.getElementById('viewer-controls').style.visibility = visible ? '' : 'hidden';
  }

  // Called by the close button and Esc.
  function requestClose() {
    if (!state.openId || state.busy) return;
    if (history.state && history.state.pushed) {
      history.back(); // popstate closes the project
    } else {
      history.replaceState(null, '', projectUrl(null));
      hideProject({ animate: true });
    }
  }

  async function hideProject({ animate }) {
    const id = state.openId;
    if (!id) return;
    state.busy = true;

    // Bring the box on screen so the project has somewhere to shrink into.
    let box = boxFor(id);
    if (!box && state.selectAll) {
      state.selectAll();
      box = boxFor(id);
    }
    if (box) {
      const r = box.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) box.closest('.sheet').scrollIntoView({ block: 'center', behavior: 'instant' });
    }

    const motion = animate && canAnimate && !reducedMotion.matches && box;

    if (motion) {
      const rect = box.getBoundingClientRect();
      const project = state.byId.get(id);
      fillCover(box, project);
      const g = geometry(rect);
      cover.style.width = rect.width + 'px';
      cover.style.height = rect.height + 'px';
      cover.getAnimations().forEach((a) => a.cancel());
      cover.style.transform = g.coverTo;
      setControlsVisible(false);
      await stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
      const shrink = viewer.animate([{ clipPath: g.clipTo }, { clipPath: g.clipFrom }], { duration: CLOSE_MS, easing: EASE, fill: 'forwards' });
      cover.animate([{ transform: g.coverTo }, { transform: g.coverFrom }], { duration: CLOSE_MS, easing: EASE, fill: 'forwards' });
      await shrink.finished.catch(() => {});
    } else if (animate && canAnimate && reducedMotion.matches) {
      await viewer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }).finished.catch(() => {});
    }

    viewer.hidden = true;
    viewer.getAnimations().forEach((a) => a.cancel());
    stage.getAnimations().forEach((a) => a.cancel());
    cover.getAnimations().forEach((a) => a.cancel());
    cover.style.transform = '';
    cover.replaceChildren();
    stage.replaceChildren(); // stops any embedded project
    stage.style.opacity = '';
    viewer.querySelectorAll('.viewer-loading').forEach((note) => note.remove());
    setControlsVisible(true);
    copyButton.querySelector('.control-label').textContent = 'Copy link';
    setPageInert(false);
    document.title = baseTitle;
    state.openId = null;
    state.busy = false;

    const link = grid.querySelector(`.sheet-link[data-id="${CSS.escape(id)}"]`);
    if (link && !link.closest('[hidden]')) link.focus({ preventScroll: true });
    resumeVisibleThumbs();
  }

  function onPopState() {
    const id = currentProjectId();
    if (id && state.byId.has(id)) {
      if (state.openId === id) return;
      if (state.openId) {
        // Moving between two projects in history: swap without animation.
        state.openId = null;
        showProject(id, { animate: false });
      } else {
        showProject(id, { animate: true });
      }
    } else if (state.openId) {
      hideProject({ animate: true });
    }
  }

  // ---------- Viewer controls ----------

  function setupViewer() {
    closeButton.addEventListener('click', requestClose);
    viewer.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
      }
    });
    copyButton.addEventListener('click', async () => {
      const label = copyButton.querySelector('.control-label');
      try {
        await navigator.clipboard.writeText(location.href);
        label.textContent = 'Link copied';
      } catch (error) {
        label.textContent = 'Copy failed. Use the address bar.';
      }
      copyButton.setAttribute('aria-label', label.textContent);
      announce(label.textContent);
      setTimeout(() => {
        label.textContent = 'Copy link';
        copyButton.removeAttribute('aria-label');
      }, 2500);
    });
    addEventListener('popstate', onPopState);
  }

  // A live region inside the dialog, so screen readers hear it while the page is inert.
  let liveRegion;
  function announce(message) {
    if (!liveRegion) {
      liveRegion = el('p', { class: 'visually-hidden', role: 'status' });
      viewer.append(liveRegion);
    }
    liveRegion.textContent = '';
    requestAnimationFrame(() => { liveRegion.textContent = message; });
  }

  // ---------- Home page: line the bio box up with the top of the work panel ----------

  function setupIntroAlign() {
    const page = document.querySelector('.page-split');
    const intro = page && page.querySelector('.intro');
    if (!intro) return;
    const wide = window.matchMedia('(min-width: 860px)');
    let shift = 0;

    function align() {
      if (!wide.matches) {
        shift = 0;
        intro.style.removeProperty('--intro-shift');
        intro.style.removeProperty('max-height');
        return;
      }
      // Line the top of the bio box up with the top of the grey panel behind the work
      // The intro shares a grid row with <main>, so its resting top is main's top plus its own (negative) margin.
      // Measure from <main> rather than the intro itself, because the intro moves while it is pinned.
      const main = document.getElementById('projects');
      const introTop = main.getBoundingClientRect().top + parseFloat(getComputedStyle(intro).marginTop);
      const target = grid.getBoundingClientRect().top - introTop;
      const card = intro.firstElementChild;
      const cardTop = card.getBoundingClientRect().top - intro.getBoundingClientRect().top;

      const next = Math.max(0, shift + target - cardTop);

      // Stick while scrolling only if the whole box fits above the pinned footer; otherwise scroll with the page
      const footer = document.getElementById('footer');
      const available = window.innerHeight - (footer ? footer.offsetHeight : 0);
      const neededHeight = intro.scrollHeight - shift + next;
      const fits = neededHeight <= available;
      intro.classList.toggle('no-stick', !fits);
      if (fits) intro.style.maxHeight = available + 'px';
      else intro.style.removeProperty('max-height');
      if (Math.abs(next - shift) < 1) return;
      shift = next;
      intro.style.setProperty('--intro-shift', Math.round(shift) + 'px');
    }

    let queued = false;
    function schedule() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; align(); });
    }
    new ResizeObserver(schedule).observe(grid);
    window.addEventListener('resize', schedule);
    wide.addEventListener('change', schedule);
    if (document.fonts) document.fonts.ready.then(schedule);
    schedule();
  }

  // ---------- Start ----------

  const baseTitle = document.title;

  async function start() {
    setupFilters();
    setupViewer();
    try {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(response.status + ' ' + response.statusText);
      const data = await response.json();
      state.projects = sortProjects(data.projects || []);
    } catch (error) {
      status.textContent = 'The project list could not be loaded. If you opened this file directly from your computer, run a local server instead (see README.md).';
      console.error('Could not load ' + DATA_URL, error);
      return;
    }
    state.projects.forEach((p) => state.byId.set(p.id, p));
    renderGrid();
    applyFilter(false);
    setupIntroAlign();

    const id = currentProjectId();
    if (id && state.byId.has(id)) {
      showProject(id, { animate: false });
    } else if (id) {
      history.replaceState(null, '', projectUrl(null));
      status.textContent = 'That project could not be found. Here is everything else.';
    }
  }

  start();
})();
