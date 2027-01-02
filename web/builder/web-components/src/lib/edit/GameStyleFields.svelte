<script module>
import {
  DEFAULT_FONT,
  DEFAULT_THEME,
  FONTS,
  THEMES,
} from "../../../../../../aftertaste/brew/engine/utils/story-style.js";

/** All the fields of a style, also those which are missing because they have the default value */
export const toStyleFields = (style) => ({
  font: style?.font ?? DEFAULT_FONT,
  theme: style?.theme ?? DEFAULT_THEME,
  ownTheme: style?.ownTheme ?? null, // instead of the ready-made one
  images: style?.images ?? "pixels",
});
</script>

<script>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import { ownThemes } from "../../../../core/own-themes.svelte.js";
import { getThemeKey } from "../../../../core/theme-files.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { themeManager } from "../themes/theme-manager.svelte.js";
import GamePreview from "./GamePreview.svelte";

// How the story looks in the game. The form of the story saves it
let {
  fields = $bindable(),
  title = "",
  otherImages = 0 // how many images of the story are not SVG
} = $props();

const toOptions = (themes) => themes.map((theme) => ({ key: getThemeKey(theme), theme }));
const ownOptions = $derived(toOptions(ownThemes.list));
// Those which are only in the story: the chosen one, and the saved one, which the user can choose again
const storyOptions = $derived.by(() => {
  const themes = [fields.ownTheme, dataMap.get("story")?.style?.ownTheme].filter(Boolean);
  return toOptions(themes).filter(
    ({ key }, index, options) =>
      !ownOptions.some((own) => own.key === key) && options.findIndex((other) => other.key === key) === index
  );
});
const selectedKey = $derived(fields.ownTheme ? getThemeKey(fields.ownTheme) : fields.theme);

/** Uses a theme of the author, or a ready-made one if it is an id. The form has a copy, which the user can save in the story */
const chooseTheme = (theme) => {
  const isOwn = typeof theme !== "string";
  fields.theme = isOwn ? DEFAULT_THEME : theme;
  fields.ownTheme = isOwn ? { name: theme.name, colors: { ...theme.colors } } : null;
};
const handleThemeChange = ({ currentTarget: { value } }) =>
  chooseTheme([...ownOptions, ...storyOptions].find(({ key }) => key === value)?.theme ?? value);

const manageThemes = ({ currentTarget }) =>
  themeManager.open({
    opener: currentTarget,
    title,
    getStyle: () => fields,
    getStoryThemes: () => storyOptions.map(({ theme }) => theme),
    useLabel: "Use in the story",
    canUse: () => !liveMode.isOn,
    onUse: chooseTheme,
    // the form follows its theme, unless the story has an older copy
    onChange: (before, after) => {
      if (after && !liveMode.isOn && fields.ownTheme && getThemeKey(fields.ownTheme) === getThemeKey(before)) chooseTheme(after);
    },
  });
</script>

{#snippet themeGroup(label, options)}
  {#if options.length > 0}
    <optgroup {label}>
      {#each options as { key, theme } (key)}
        <option value={key}>{theme.name}</option>
      {/each}
    </optgroup>
  {/if}
{/snippet}

<div class="mb-3"><GamePreview style={fields} {title} /></div>
<ReadOnlyWhileLive>
  <div class="form-floating mb-2">
    <select class="form-select" id="style-font" aria-describedby="style-font-hint" bind:value={fields.font}>
      {#each Object.entries(FONTS) as [id, { label }] (id)}
        <option value={id}>{label}</option>
      {/each}
    </select>
    <label for="style-font">Font</label>
  </div>
  <div class="small text-muted mb-2" id="style-font-hint">
    The fonts which are not in pixels are those of the device of the player: if it does not have one, it uses a similar one.
  </div>
</ReadOnlyWhileLive>
<!-- not in ReadOnlyWhileLive, which would disable the button too: the themes are not a part of the story -->
<div class="input-group mb-2">
  <div class="form-floating">
    <select
      class="form-select"
      id="style-theme"
      disabled={liveMode.isOn}
      value={selectedKey}
      onchange={handleThemeChange}>
      <!-- Not in an each block of the groups, which does not show the options added later -->
      {@render themeGroup("My themes", ownOptions)}
      {@render themeGroup("Only in this story", storyOptions)}
      <optgroup label="Ready-made">
        {#each Object.entries(THEMES) as [id, { label }] (id)}
          <option value={id}>{label}</option>
        {/each}
      </optgroup>
    </select>
    <label for="style-theme">Color theme</label>
  </div>
  <button type="button" class="btn btn-outline-primary" onclick={manageThemes}>Manage themes</button>
</div>
<ReadOnlyWhileLive>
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
</ReadOnlyWhileLive>
