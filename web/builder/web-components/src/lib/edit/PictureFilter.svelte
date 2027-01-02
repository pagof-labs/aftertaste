<script>
import { resolveStyle } from "../../../../../../aftertaste/brew/engine/utils/story-style.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";

// The filter of the images which the game draws with pixels: covers with the color of the lines only the pixels which are
// exactly black, as the game does
const color = $derived(resolveStyle(dataMap.get("story")?.style).colors.pictureLines);
const channels = $derived([1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255));
</script>

<svg width="0" height="0" style="position: absolute" aria-hidden="true">
  <filter id="blackLines" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <!-- the color, with alpha = alpha - 255 * (red + green + blue) -->
    <feColorMatrix
      type="matrix"
      result="lines"
      values="{channels.map((value) => `0 0 0 0 ${value}`).join('  ')}  -255 -255 -255 1 0" />
    <feMerge>
      <feMergeNode in="SourceGraphic" />
      <feMergeNode in="lines" />
    </feMerge>
  </filter>
</svg>
