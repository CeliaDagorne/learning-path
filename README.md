# Learning path

[Live demo](https://learning-path-test.vercel.app/)

The component consists of the `.journey` block in `index.html`, `path.css`, `path.js` and the `assets` folder. No external dependencies.

## CSS

Most animations use native CSS scroll-driven animations (`scroll()` and `view()`).

- Sun and cloud parallax
- Progressive reveal of cards and waypoints
- SVG path drawing
- Background and text colour transitions
- Marker pulse and card highlighting styles

The layout is responsive using container queries, with a breakpoint at 840px.

## JavaScript

Most of the animations are handled in CSS. JavaScript is used where we need to calculate positions based on the actual content or keep track of the marker's position.

- **Generating the SVG path** — CSS can animate an existing path, but it can't automatically draw a curve connecting elements based on their actual positions. Since the number of lessons and their positions can change, the path needs to be calculated dynamically.

- **Moving the marker** — CSS `offset-path` moves an element based on the distance travelled along a curve. Here, we need the marker to follow the vertical scroll position, regardless of how much the path curves. JavaScript also allows the marker to smoothly catch up when scrolling stops.

- **Highlighting the active lesson** — the active card depends on which lesson is closest to the marker. Since the marker moves with a slight delay, its position doesn't always match the scroll position.

JavaScript also provides a fallback for browsers that don't support CSS scroll-driven animations.

## ELS integration

- Keep the `.journey` class and `data-journey` attribute on the root element.
- The component supports internal scrolling within a fixed-height container.
- The four introductory steps are fixed. Lessons can be generated dynamically by looping over `li.path-station` inside `.path-stations`.
- The script automatically calculates the lesson count on initialization and redraws the path on resize. Lessons must be rendered before initialization.
- Replace the placeholder links on the lesson cards and the final CTA with the corresponding ELS navigation.
- On desktop, lessons are spaced 120px apart. Keep this in mind for longer translations.
