// The SVG runs downwards throughout. Cache x by vertical position on resize
// so scrolling never needs a live SVG geometry query.
// The curve is sampled from the path text. Safari returns a zero length for
// getTotalLength() until the SVG has been painted, which left the marker still.
function indexPath(d) {
  const tokens = d.match(/[MLC]|-?\d*\.?\d+/g) || [];
  const x = [];
  let i = 0, cx = 0, cy = 0;
  const fill = samples => {
    let previous = samples[0];
    for (const point of samples) {
      const y0 = Math.ceil(Math.min(previous[1], point[1]));
      const y1 = Math.floor(Math.max(previous[1], point[1]));
      for (let y = y0; y <= y1; y++) {
        const t = (y - previous[1]) / (point[1] - previous[1] || 1);
        x[y] = previous[0] + t * (point[0] - previous[0]);
      }
      previous = point;
    }
  };
  const cubic = (x1, y1, x2, y2, x3, y3) => {
    const samples = [[cx, cy]];
    const steps = Math.max(8, Math.ceil(Math.hypot(x3 - cx, y3 - cy)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      samples.push([
        u*u*u*cx + 3*u*u*t*x1 + 3*u*t*t*x2 + t*t*t*x3,
        u*u*u*cy + 3*u*u*t*y1 + 3*u*t*t*y2 + t*t*t*y3
      ]);
    }
    fill(samples);
    cx = x3;
    cy = y3;
  };
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M') { cx = +tokens[i++]; cy = +tokens[i++]; }
    else if (cmd === 'L') {
      const nx = +tokens[i++], ny = +tokens[i++];
      fill([[cx, cy], [nx, ny]]);
      cx = nx;
      cy = ny;
    } else if (cmd === 'C') {
      while (tokens[i] && !/[MLC]/.test(tokens[i])) {
        cubic(+tokens[i++], +tokens[i++], +tokens[i++], +tokens[i++], +tokens[i++], +tokens[i++]);
      }
    }
  }
  const first = x.findIndex(Number.isFinite);
  const last = x.length - 1;
  return { first, last, at(y) {
    const pos = Math.max(first, Math.min(last, y));
    const a = Math.floor(pos);
    return x[a] + (x[Math.ceil(pos)] - x[a]) * (pos - a);
  }};
}

function indexCurve(paths) {
  return indexPath(paths.map(path => path.getAttribute('d')).join(' '));
}

function connect(points, narrow) {
  const [start, ...rest] = points;
  let d = 'M' + start;
  rest.forEach(([x, y], i) => {
    const [px, py] = points[i];
    const bend = narrow ? (i % 2 ? -9 : 9) : 0;
    const dy = (y - py) * (narrow ? 1/3 : 0.62);
    d += `C${px + bend} ${py + dy} ${x - bend} ${y - dy} ${x} ${y}`;
  });
  return d;
}

const clamp = n => Math.max(0, Math.min(1, n));
// Counts the stations already in the block, sets --n and --i, and redraws the lower path.
// Cards added after this run are ignored.
// With reduced motion, the marker sits on data-current, or on the first lesson.
// It stops 40px above the button and follows the nearest scrolling ancestor.
function initJourney(root) {
  const get = name => root.querySelector('.path-' + name);
  const stage = get('stage');
  const route = get('route');
  const marker = get('marker');
  const button = get('start');
  const [upper, lower] = route.querySelectorAll('path');
  const desktopCurve = upper.getAttribute('d');
  const items = [...stage.querySelectorAll('.path-item')].map(el => ({
    el, pin: el.querySelector('.path-pin')
  }));
  const lessons = items.filter(item => item.el.matches('.path-station'));
  const hints = items.slice(0, items.length - lessons.length);
  if (!lessons.length) return;
  lessons.forEach(({el}, i) => {
    el.style.setProperty('--i', i);
  });
  root.style.setProperty('--n', lessons.length);

  let viewport = root.parentElement;
  while (viewport && viewport !== document.body && viewport !== document.documentElement) {
    if (/auto|scroll/.test(getComputedStyle(viewport).overflowY)) break;
    viewport = viewport.parentElement;
  }
  if (!viewport || viewport === document.body || viewport === document.documentElement) viewport = null;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // iPhone browsers are WebKit. They report scroll timelines as supported, then
  // never advance them, so the whole journey stays on the first frame.
  const appleTouch = navigator.maxTouchPoints > 0 && /Apple/.test(navigator.vendor);
  const scrollTimelines = !appleTouch && CSS.supports('animation-timeline', 'scroll()') && CSS.supports('animation-timeline', 'view()');
  if (scrollTimelines) root.classList.remove('no-scroll-timeline');
  else root.classList.add('no-scroll-timeline');
  const sun = root.querySelector('.path-sun');
  const clouds = root.querySelector('.path-clouds');
  let curve, end, narrow;
  let position, target, current, pending = false, dirty = true, rendering = false, lastTime;

  function layout() {
    narrow = root.clientWidth < 840;
    for (const {pin} of items) pin.style.marginLeft = "";
    for (const item of items) {
      item.x = item.el.offsetLeft + item.pin.offsetLeft;
      item.y = item.el.offsetTop + item.pin.offsetTop;
    }
    const coords = ({x, y}) => [x, y];
    const lastHint = hints.at(-1);
    const joint = narrow
      ? [lessons[0].x, (lastHint.y + lessons[0].y) / 2]
      : [453, 1578.5];
    const finish = [button.offsetLeft, button.offsetTop + button.offsetHeight / 2];
    if (narrow) finish[0] = joint[0];
    upper.setAttribute('d', narrow
      ? connect([[joint[0], 16], ...hints.map(coords), joint], true)
      : desktopCurve);
    lower.setAttribute('d', connect([joint, ...lessons.map(coords), finish], narrow));
    curve = indexCurve([upper, lower]);
    end = Math.min(curve.last, button.offsetTop - 40);
    const scrollport = viewport || document.scrollingElement;
    const height = viewport ? viewport.clientHeight : innerHeight;
    const origin = viewport ? viewport.getBoundingClientRect().top + viewport.clientTop : 0;
    const stageY = scrollport.scrollTop + stage.getBoundingClientRect().top - origin;
    const maxScroll = Math.max(0, scrollport.scrollHeight - height);
    const start = Math.max(0, stageY + curve.first - height / 2);
    const stop = Math.min(maxScroll, stageY + end - height / 2);
    const span = Math.max(0, stop - start);
    const pathSpan = end - curve.first;
    for (const lesson of lessons) {
      const fraction = pathSpan <= 0 ? 1 : clamp((lesson.y - curve.first) / pathSpan);
      const aligned = start + fraction * span;
      const margin = stageY + lesson.el.offsetTop - aligned;
      lesson.el.style.scrollMarginBlockStart = Math.max(0, margin) + 'px';
    }
    for (const {pin, x, y} of items) {
      pin.style.marginLeft = (curve.at(y) - x) + 'px';
    }
    position = undefined;
    dirty = false;
  }

  function schedule() {
    if (!pending) requestAnimationFrame(render);
    pending = true;
  }

  // A phone does not run requestAnimationFrame while a finger is dragging.
  // Updating from the scroll event itself is what keeps the marker moving.
  function followScroll() {
    if (rendering) return;
    render(performance.now());
  }

  function render(time) {
    if (rendering) return;
    rendering = true;
    pending = false;
    if (dirty) layout();
    if (!(curve.last > curve.first)) {
      rendering = false;
      return;
    }
    const scroll = viewport || document.scrollingElement;
    const height = viewport ? viewport.clientHeight : innerHeight;
    const origin = viewport ? viewport.getBoundingClientRect().top + viewport.clientTop : 0;
    const top = stage.getBoundingClientRect().top - origin;
    const start = Math.max(0, scroll.scrollTop + top + curve.first - height / 2);
    const stop = Math.min(scroll.scrollHeight - height, scroll.scrollTop + top + end - height / 2);
    const fraction = stop <= start ? 1 : clamp((scroll.scrollTop - start) / (stop - start));
    target = curve.first + fraction * (end - curve.first);
    const reduced = motion.matches || root.closest('[data-a11y-motion="on"]');

    // Time-based smoothing gives the same lag on 60 and 120 Hz screens.
    const dt = Math.min(32, time - (lastTime ?? time - 16));
    lastTime = time;
    position ??= target;
    if (reduced) {
      position = (lessons[Number(root.dataset.current) - 1] || lessons[0]).y;
    } else {
      position += (target - position) * (1 - Math.exp(-dt / 110));
      if (Math.abs(target - position) < 0.5) position = target;
      else schedule();
    }
    marker.style.transform = `translate(${curve.at(position)}px, ${position}px)`;
    if (!scrollTimelines && !reduced) {
      const span = stage.offsetHeight || 1;
      route.style.setProperty('--journey-drawn', Math.max(0, Math.min(100, position / span * 100)) + '%');
      const drift = Math.min(1, Math.max(0, scroll.scrollTop / 600));
      if (sun) sun.style.translate = `0 ${168 * drift}px`;
      if (clouds) clouds.style.translate = `0 ${72 * drift}px`;
      for (const el of root.querySelectorAll('.path-reveal, .path-pin')) {
        const rect = el.getBoundingClientRect();
        el.classList.toggle('is-shown', rect.bottom > height * 0.08 && rect.top < height * 0.92);
      }
    }
    let active = lessons[0];
    let best = Infinity;
    for (const lesson of lessons) {
      const distance = Math.abs(lesson.y - position);
      if (distance < best) { best = distance; active = lesson; }
    }
    if (active.el !== current) {
      current?.classList.remove('is-current');
      active.el.classList.add('is-current');
      current = active.el;
    }
    root.classList.add('has-route');
    rendering = false;
  }

  if (!scrollTimelines && !motion.matches) {
    root.classList.add('no-scroll-timeline');
    const shown = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle('is-shown', entry.isIntersecting);
    }, { root: viewport, threshold: 0.15 });
    root.querySelectorAll('.path-reveal, .path-pin').forEach(el => shown.observe(el));
  }

  const resize = new ResizeObserver(() => { dirty = true; schedule(); });
  [root, stage, ...items.map(item => item.el)].forEach(el => resize.observe(el));
  window.addEventListener('scroll', followScroll, { passive: true });
  document.addEventListener('scroll', followScroll, { passive: true });
  if (viewport) viewport.addEventListener('scroll', followScroll, { passive: true });
  window.visualViewport?.addEventListener('scroll', followScroll, { passive: true });
  window.visualViewport?.addEventListener('resize', followScroll, { passive: true });
  window.addEventListener('touchmove', followScroll, { passive: true });
  window.addEventListener('resize', schedule);
  motion.addEventListener('change', schedule);
  new MutationObserver(schedule).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-a11y-motion'], subtree: true
  });
  schedule();
}

document.querySelectorAll('[data-journey]').forEach(initJourney);
