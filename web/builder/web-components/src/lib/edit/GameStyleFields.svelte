<script module>
import {
  DEFAULT_FONT,
  DEFAULT_THEME,
  FONTS,
  THEMES,
  THEME_PARTS,
} from "../../../../../../aftertaste/brew/engine/utils/story-style.js";

/** All the fields of a style, also those which are missing because they have the default value */
export const toStyleFields = (style) => ({
  font: style?.font ?? DEFAULT_FONT,
  theme: style?.theme ?? DEFAULT_THEME,
  colors: { ...style?.colors },
  images: style?.images ?? "pixels",
});
</script>

<script>
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import GamePreview from "./GamePreview.svelte";

// How the story looks in the game. The form of the story saves it
let {
  fields = $bindable(),
  title = "",
  otherImages = 0 // how many images of the story are not SVG
} = $props();

const themeColors = $derived(THEMES[fields.theme].colors);
const isChanged = (part) => part in fields.colors && fields.colors[part] !== themeColors[part];
const hasChanges = $derived(Object.keys(THEME_PARTS).some(isChanged));

const resetColor = (part) => {
  const { [part]: removed, ...others } = fields.colors;
  fields.colors = others;
};
</script>

<style>
.colors {
  display: grid;
  gap: 4px 20px;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
}

.color {
  align-items: center;
  display: flex;
  gap: 8px;
  min-height: 31px;
}

.color input {
  flex: none;
  padding: 3px;
  width: 42px;
}

.color label {
  flex: 1;
}
</style>

<ReadOnlyWhileLive>
  <div class="row">
    <div class="col-6">
      <div class="form-floating mb-2">
        <select class="form-select" id="style-font" bind:value={fields.font}>
          {#each Object.entries(FONTS) as [id, { label }] (id)}
            <option value={id}>{label}</option>
          {/each}
        </select>
        <label for="style-font">Font</label>
      </div>
    </div>
    <div class="col-6">
      <div class="form-floating mb-2">
        <select class="form-select" id="style-theme" bind:value={fields.theme}>
          {#each Object.entries(THEMES) as [id, { label }] (id)}
            <option value={id}>{label}</option>
          {/each}
        </select>
        <label for="style-theme">Theme</label>
      </div>
    </div>
    <div class="col-12">
      <div class="form-floating mb-2">
        <select class="form-select" id="style-images" aria-describedby="style-images-hint" bind:value={fields.images}>
          <option value="pixels">SVG, drawn with pixels</option>
          <option value="original">As they are: PNG, JPG, GIF, WebP, BMP or SVG</option>
        </select>
        <label for="style-images">Images</label>
      </div>
      <div class="small text-muted mb-2" id="style-images-hint">
        {#if fields.images === "original"}
          The background of the pictures is behind what is transparent, and the black lines stay black.
        {:else}
          Only the outlines are drawn, and the black ones have the color of the theme.
        {/if}
      </div>
      {#if fields.images === "pixels" && otherImages > 0}
        <div class="small text-warning mb-2">
          {otherImages === 1 ? "1 image is not SVG: it is" : `${otherImages} images are not SVG: they are`} still shown as in the
          file.
        </div>
      {/if}
    </div>
  </div>
  <div class="colors mb-2" role="group" aria-label="Colors">
    {#each Object.entries(THEME_PARTS) as [part, label] (part)}
      <div class="color">
        <input
          type="color"
          class="form-control form-control-sm form-control-color"
          id="style-{part}"
          value={fields.colors[part] ?? themeColors[part]}
          oninput={(event) => (fields.colors = { ...fields.colors, [part]: event.currentTarget.value })}>
        <label for="style-{part}" class={[isChanged(part) && "fw-bold"]}>{label}</label>
        {#if isChanged(part)}
          <button
            type="button"
            class="btn btn-sm btn-outline-secondary"
            title="Use the color of the theme"
            aria-label="Use the color of the theme: {label}"
            onclick={() => resetColor(part)}><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i></button>
        {/if}
      </div>
    {/each}
  </div>
  <button
    type="button"
    class="btn btn-sm btn-outline-secondary mb-2"
    disabled={!hasChanges}
    onclick={() => (fields.colors = {})}>Use all the colors of the theme</button>
  <div class="small text-muted mb-2">
    The colors which you change stay as they are if you choose another theme. The fonts which are not in pixels are those of the
    device of the player: if it does not have one, it uses a similar one.
  </div>
</ReadOnlyWhileLive>
<GamePreview style={fields} {title} />
