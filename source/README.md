# Learning path

The component is the `<main class="journey">` block, plus `path.css`, `path.js`, and `assets/`. `path.css` styles only the inside of `.journey`. The font is named Journey Inter so it does not merge with an Inter already on the host page.

## What to change

- Keep `class="journey"` and `data-journey`.
- Point the final button `href` at the course.
- Loop lessons as `li.path-station` inside `.path-stations`. The script reads that list once, when the page loads. Cards inserted later are ignored.
- `data-current` is the lesson shown when motion is reduced, counting from 1. A missing or invalid value falls back to the first lesson.
- There are four fixed hints. The lesson count is not fixed. The script sets `--n` and `--i` and redraws the lower path from the measured cards. The SVG in the HTML is only the picture shown before the script runs.
- On a wide screen the stage is 840px and cards alternate left and right, 120px apart. Under 840px the cards flow. A long translation can overflow that 120px step.
- Parallax uses the first 600px of the scrollport. If the journey is not at the top of the ELS panel, that motion starts too early.
- `data-a11y-motion="on"` stops the CSS scroll effects only when it is set on `<html>`. The script also honours it on any ancestor of the block.
- The marker follows the nearest scrolling ancestor. CSS scroll timelines use that same scrollport.

## What CSS does

Scroll-driven animations cover everything that can follow the scroll position directly:

- Parallax of the sky, plus a slow sideways drift of the clouds.
- Reveal of hints, cards, and pins. These play backwards when scrolling up.
- Highlight and zoom of the lesson near the centre of the viewport.
- Sea colour and text colour, tied to the lesson heading.
- The dotted stroke. It is a `clip-path` on `--journey-drawn`, driven by the stage’s view timeline. The visible end sits about 28vh below the viewport centre and retracts on the way back. Without scroll timelines, or with reduced motion, the whole path stays visible.

On a wide screen the card positions are CSS too. `--i` is the lesson index, starting at 0, and each card sits 120px below the previous one, alternating left and right. `--n` is how many lessons there are. Past the sixth, the sea, the stage, and the button grow by 120px per extra lesson. The script only writes those two numbers. It does not place the cards.

## What stays in JavaScript, and why

`path.js` measures the pins, builds the curve, and moves the orange marker. That stays in script for two reasons.

**The marker has to stay on the real curve, at the vertical centre of the screen, with a short lag.** CSS `offset-path` moves by distance along the path, not by vertical position, so the dot would drift off the centre line. It also has no inertia, and a frozen path misses the cards when the text wraps, the user zooms, or the layout goes narrow. The script rebuilds the lower path from the measured cards and eases the marker over 110ms.

**In reduced motion mode (`@media (prefers-reduced-motion)`) the marker has to sit on one lesson.** `data-current` picks it, with a fallback to the first lesson, and the horizontal position still comes from the measured curve. Doing this in CSS would need one rule per lesson. A bad `data-current` would have nowhere to go, and browsers without anchor positioning would leave the marker on the placeholder written in the HTML.
