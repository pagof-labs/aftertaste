<script>
import { toCssVariables } from "../../../../../common/game-style.js";

// A small game with a style, which can be unsaved: see story-style.js in the engine
let { style, title = "" } = $props();

const variables = $derived(Object.entries(toCssVariables(style)));
const setVariables = (node) => {
  // not in the style attribute as a text, so that no value can add other rules
  for (const [name, value] of variables) node.style.setProperty(name, value);
};
</script>

<style>
.game-page {
  background-color: var(--game-page);
  font-family: var(--game-font);
  font-size: var(--game-font-size);
  line-height: var(--game-line-height);
  padding: 10px;
}

.game-frame {
  background-color: var(--game-background);
  border: 12px solid var(--game-frame);
  color: var(--game-text);
}

.game-status-line {
  background-color: var(--game-status-background);
  color: var(--game-status-text);
  display: flex;
  justify-content: space-between;
  padding: 2px 10px;
}

.game-picture {
  border-bottom: 1px solid var(--game-text);
  padding: 5px;
}

.game-picture svg {
  background-color: var(--game-picture-background);
  display: block;
  height: 90px;
  margin: auto;
  width: 160px;
}

.game-picture path {
  fill: none;
  stroke: var(--game-picture-lines);
  stroke-width: 1.5;
}

.game-texts {
  overflow-wrap: anywhere;
  padding: 6px 10px;
}

.game-texts p {
  margin: 0;
}

.game-separator {
  font-family: var(--game-fixed-font);
  font-size: var(--game-fixed-font-size);
  overflow: hidden;
  white-space: nowrap;
}
</style>

<div class="game-page rounded" role="group" aria-label="Preview of the game" {@attach setVariables}>
  <div class="game-frame">
    <div class="game-status-line"><span>{title || "Title"}</span><span>Score: 5</span></div>
    <div class="game-picture">
      <svg viewBox="0 0 160 90" aria-hidden="true">
        <path d="M0 70H160M40 70V35L65 15L90 35V70M58 70V50H72V70M105 70V45M105 45L95 55M105 45L115 55M105 35L97 45M105 35L113 45" />
      </svg>
    </div>
    <div class="game-texts">
      <p style:color="var(--game-pages)">You wake up, and the night is not over yet.</p>
      <p class="game-separator" style:color="var(--game-highlight)" aria-hidden="true">{"~ ".repeat(62)}</p>
      <p style:color="var(--game-description)">You are in front of a small house. You see: a key.</p>
      <p>&gt; take key</p>
      <p style:color="var(--game-success)">You take the key.</p>
      <p>&gt; dance</p>
      <p style:color="var(--game-error)">I don't know how to "dance".</p>
      <p style:color="var(--game-highlight)">(Press ENTER to continue)</p>
      <p>Your action: look</p>
    </div>
  </div>
</div>
