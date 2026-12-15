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

I kept JavaScript for the parts that couldn't be reliably handled with CSS alone.

- **SVG path generation** — the path is calculated from the actual positions of the waypoints, allowing for different lesson counts and content heights on mobile.
- **Marker movement** — CSS `offset-path` follows the distance along a curve, whereas the marker needs to follow the vertical scroll position with a slight inertia.
- **Active lesson** — determined by the waypoint closest to the marker.

JavaScript also provides a fallback for browsers without support for CSS scroll-driven animations.

## ELS integration

- Keep the `.journey` class and `data-journey` attribute on the root element.
- The component supports internal scrolling within a fixed-height container.
- The four introductory steps are fixed. Lessons can be generated dynamically by looping over `li.path-station` inside `.path-stations`.
- The script automatically calculates the lesson count on initialization and redraws the path on resize. Lessons must be rendered before initialization.
- Replace the placeholder links on the lesson cards and the final CTA with the corresponding ELS navigation.
- On desktop, lessons are spaced 120px apart. Keep this in mind for longer translations.
