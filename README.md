# Learning path

CSS-only version of the journey. ELS does not run page-level JavaScript, so the component is the `.journey` block, `path.css`, and `assets/`. `path.js` is not used.

## Path

Each hint and each lesson draws one dotted curve with `::before`, from its pin to the next. The curve is as long as that item, so the pieces still meet when a card wraps onto more lines. Adding or removing a lesson is only a change to its `li` in `.path-stations`.

As the journey scrolls, each segment draws in. A small orange dot fades in beside the lesson in view. The same dot appears when that lesson’s link is focused from the keyboard.

## Without scroll animations

If scroll-driven animations are unsupported, or reduced motion is on, the whole path and every lesson stay visible. Keyboard focus still shows the orange dot.

## ELS integration

- Keep `class="journey"` on the root. That element is the scroll container: give it a height and `overflow-y: auto`.
- Do not add `path.js`.
- The four introductory steps stay as they are. Loop lessons as `li.path-station` inside `.path-stations`. Render them in the HTML; nothing measures them later.
- Replace the placeholder `href` on each lesson card and on the final button.
- On a wide screen the cards are 312px and alternate sides. A longer translation wraps inside the card, and the path follows the new height.
