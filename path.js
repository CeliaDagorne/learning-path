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
// On a wide screen it stops 40px above the button. On a narrow screen the
// button sits under the last card, so the marker finishes level with it.
// It follows the scrollport: the journey itself, or the nearest scrolling ancestor.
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

  let viewport = root;
  while (viewport && viewport !== document.body && viewport !== document.documentElement) {
    if (/auto|scroll/.test(getComputedStyle(viewport).overflowY)) break;
    viewport = viewport.parentElement;
  }
  if (!viewport || viewport === document.body || viewport === document.documentElement) viewport = null;
  if (viewport === root) root.classList.add('is-scrollport');
  // iPhone browsers are WebKit. They report scroll timelines as supported, then
  // never advance them, so the whole journey stays on the first frame.
  const appleTouch = navigator.maxTouchPoints > 0 && /Apple/.test(navigator.vendor);
  const scrollTimelines = !appleTouch && getComputedStyle(root).getPropertyValue('--journey-scroll-timeline').trim() === 'on';
  if (scrollTimelines) root.classList.remove('no-scroll-timeline');
  else root.classList.add('no-scroll-timeline');
  const sun = root.querySelector('.path-sun');
  const clouds = root.querySelector('.path-clouds');
  const scrollport = viewport || document.scrollingElement;
  // Positions in the scroll content. Scrolling does not change them.
  let curve, end, narrow, stageY = 0, journeyOffset = 0, stageHeight = 1;
  let position, target, current, pending = false, dirty = true, rendering = false, routed = false, lastTime, renderedAt = 0;
  let placed = '', drawn = '', shifted = '';

  function layout() {
    narrow = root.clientWidth < 840;
    for (const {pin} of items) pin.style.marginLeft = "";
    for (const item of items) {
      item.top = item.el.offsetTop;
      item.x = item.el.offsetLeft + item.pin.offsetLeft;
      item.y = item.top + item.pin.offsetTop;
    }
    const buttonTop = button.offsetTop;
    const buttonHeight = button.offsetHeight;
    const height = viewport ? viewport.clientHeight : innerHeight;
    const origin = viewport ? viewport.getBoundingClientRect().top + viewport.clientTop : 0;
    const scrollTop = scrollport.scrollTop;
    stageY = scrollTop + stage.getBoundingClientRect().top - origin;
    journeyOffset = viewport === root ? 0 : scrollTop + root.getBoundingClientRect().top - origin;
    stageHeight = stage.offsetHeight || 1;
    const maxScroll = Math.max(0, scrollport.scrollHeight - height);
    const coords = ({x, y}) => [x, y];
    const lastHint = hints.at(-1);
    const joint = narrow
      ? [lessons[0].x, (lastHint.y + lessons[0].y) / 2]
      : [453, 1578.5];
    const finish = [button.offsetLeft, buttonTop + buttonHeight / 2];
    const buttonY = narrow ? finish[1] : buttonTop - 40;
    if (narrow) finish[0] = joint[0];
    const upperD = narrow
      ? connect([[joint[0], 16], ...hints.map(coords), joint], true)
      : desktopCurve;
    const lowerD = connect([joint, ...lessons.map(coords), finish], narrow);
    curve = indexPath(upperD + ' ' + lowerD);
    end = Math.min(curve.last, buttonY);
    const start = Math.max(0, stageY + curve.first - height / 2);
    const stop = Math.min(maxScroll, stageY + end - height / 2);
    const span = Math.max(0, stop - start);
    const pathSpan = end - curve.first;
    upper.setAttribute('d', upperD);
    lower.setAttribute('d', lowerD);
    for (const lesson of lessons) {
      const fraction = pathSpan <= 0 ? 1 : clamp((lesson.y - curve.first) / pathSpan);
      const aligned = start + fraction * span;
      lesson.el.style.scrollMarginBlockStart = Math.max(0, stageY + lesson.top - aligned) + 'px';
    }
    for (const {pin, x, y} of items) {
      pin.style.marginLeft = (curve.at(y) - x) + 'px';
    }
    position = undefined;
    dirty = false;
  }

  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(time => {
      pending = false;
      // A scroll on iPhone may already have painted this frame.
      if (appleTouch && time - renderedAt < 8) {
        if (position !== undefined && Math.abs(target - position) >= 0.5) schedule();
        return;
      }
      render(time);
    });
  }

  // One frame reads the latest scroll position. iOS does not run that frame
  // while a finger is down, so the scroll event paints instead, still once per frame.
  function followScroll() {
    if (rendering) return;
    const now = performance.now();
    if (appleTouch && now - renderedAt >= 8) {
      render(now);
      return;
    }
    schedule();
  }

  function render(time) {
    if (rendering) return;
    rendering = true;
    if (dirty) layout();
    if (!(curve.last > curve.first)) {
      rendering = false;
      return;
    }
    renderedAt = time;
    const scrollTop = scrollport.scrollTop;
    const height = viewport ? viewport.clientHeight : innerHeight;
    const maxScroll = Math.max(0, scrollport.scrollHeight - height);
    const start = Math.max(0, stageY + curve.first - height / 2);
    const stop = Math.min(maxScroll, stageY + end - height / 2);
    const fraction = stop <= start ? 1 : clamp((scrollTop - start) / (stop - start));
    target = curve.first + fraction * (end - curve.first);

    // Time-based smoothing gives the same lag on 60 and 120 Hz screens.
    const dt = Math.min(32, time - (lastTime ?? time - 16));
    lastTime = time;
    position ??= target;
    position += (target - position) * (1 - Math.exp(-dt / 110));
    if (Math.abs(target - position) < 0.5) position = target;
    else schedule();
    const transform = `translate(${curve.at(position)}px, ${position}px)`;
    if (transform !== placed) {
      placed = transform;
      marker.style.transform = transform;
    }
    if (!scrollTimelines) {
      const nextDrawn = Math.max(0, Math.min(100, position / stageHeight * 100)) + '%';
      if (nextDrawn !== drawn) {
        drawn = nextDrawn;
        route.style.setProperty('--journey-drawn', nextDrawn);
      }
      // Same 600px run as the CSS parallax, from the journey's place in this scrollport.
      const drift = Math.min(1, Math.max(0, (scrollTop - journeyOffset) / 600));
      const shift = `0 ${168 * drift}px`;
      if (shift !== shifted) {
        shifted = shift;
        if (sun) sun.style.translate = shift;
        if (clouds) clouds.style.translate = `0 ${72 * drift}px`;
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
    if (!routed) {
      root.classList.add('has-route');
      routed = true;
    }
    rendering = false;
  }

  if (!scrollTimelines) {
    root.classList.add('no-scroll-timeline');
    // Shown while the element meets the scrollport, inset 8% at the top and bottom.
    // Leaving that band removes is-shown, so scrolling back up hides the element again.
    // viewport is the journey, a nested ELS scroller, or null when the page scrolls.
    const shown = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle('is-shown', entry.isIntersecting);
    }, { root: viewport, rootMargin: '-8% 0px -8% 0px', threshold: 0 });
    root.querySelectorAll('.path-reveal, .path-pin').forEach(el => shown.observe(el));
  }

  const resize = new ResizeObserver(() => { dirty = true; schedule(); });
  [root, stage, ...items.map(item => item.el)].forEach(el => resize.observe(el));
  // Scroll does not bubble. window covers the standalone page. The journey
  // or a nested ELS container only reports its own scroll, including on iOS.
  window.addEventListener('scroll', followScroll, { passive: true });
  if (viewport) viewport.addEventListener('scroll', followScroll, { passive: true });
  window.addEventListener('resize', schedule);
  schedule();
}

document.querySelectorAll('[data-journey]').forEach(initJourney);
