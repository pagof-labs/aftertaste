<script>
import { getContext } from "svelte";
import {
  createCurve,
  createEndMark,
  createLineArrow,
  createLoop,
  createLoopArrow,
  separate,
  toPath,
  toPoints,
} from "./map-geometry.js";
import { isHighlighted, isLoop } from "./map-model.js";
import { tooltip } from "./tooltip.js";

let { sourceX, sourceY, targetX, targetY, sourceHandleId, targetHandleId, data } = $props();

const view = getContext("location-map");

const source = $derived({ x: sourceX, y: sourceY });
const curve = $derived(createCurve(source, sourceHandleId, { x: targetX, y: targetY }, targetHandleId));
// Each half belongs to the exit which leaves from its side. A one-way exit has both
const sections = $derived(
  data.wayBack
    ? [
        { exit: data.exit, label: data.label, parts: [curve[0]] },
        { exit: data.wayBack, label: data.wayBackLabel, parts: [curve[1]] },
      ]
    : [{ exit: data.exit, label: data.label, parts: curve }]
);

// The ends on another layer
const marks = $derived(
  [
    { id: data.exit.from, point: source, direction: sourceHandleId },
    { id: data.exit.to, point: { x: targetX, y: targetY }, direction: targetHandleId },
  ].filter(({ id }) => data.markedEnds.includes(id))
);

const loops = $derived(
  data.exit.colors.map((color, index) => ({ color, loop: createLoop(source, sourceHandleId, index) }))
);

const getState = ({ id }) => {
  if (!view.highlight?.exits) return "";
  return view.highlight.exits.has(id) ? "highlighted" : "dimmed";
};

// Of the lines of the hovered location, only that of the hovered status is highlighted. The arrows are wider with it
const isActive = (exit, index) =>
  isHighlighted(view.highlight, exit, exit.colors.length > 1 ? exit.statuses[index] : null);
const isOtherStatus = (exit, index) => getState(exit) === "highlighted" && !isActive(exit, index);
</script>

<style>
path,
circle {
  fill: none;
  stroke-width: var(--line-width);
}
.highlighted :is(path, circle) {
  stroke-width: var(--highlight-width);
}
.highlighted :is(path, circle).dimmed {
  stroke-width: var(--line-width);
}
.dimmed {
  opacity: 0.2;
}
.exit:hover :is(path, circle) {
  stroke-width: var(--highlight-width);
}
/* A click gives it the focus, which would draw a rectangle */
.exit [role="button"] {
  outline: none;
}
/* Easier to reach than the line */
.exit .area {
  cursor: pointer;
  pointer-events: stroke;
  stroke: transparent;
  stroke-width: 14px !important;
}
</style>

<!-- The part of a line which the mouse can use: it leads where its exit does, so the half near a location goes to the other -->
{#snippet area(exit, label, shapes)}
  {#if data.isActive}
    <g
      role="button"
      tabindex="-1"
      aria-label={label}
      {@attach tooltip(label, { isAtPointer: true })}
      onclick={() => view.follow(exit)}
      onkeydown={({ key }) => key === "Enter" && view.follow(exit)}
      onpointerenter={() => view.hoverExit(exit)}
      onpointerleave={() => view.leave()}
    >
      {@render shapes()}
    </g>
  {/if}
{/snippet}

{#key view.flash}
  {#if view.flash?.exits.has(data.exit.id)}
    <g class="flash-line" style:animation-delay="{view.flash.delay}ms">
      {#if isLoop(data.exit)}
        {#each loops as { loop }, index (index)}
          <circle cx={loop.x} cy={loop.y} r={loop.radius} />
        {/each}
      {:else}
        {#each sections as { exit, parts }, section (section)}
          {#each separate(parts, exit.colors.length) as line, index (index)}
            <path d={line.map(toPath).join(" ")} />
          {/each}
        {/each}
      {/if}
    </g>
  {/if}
{/key}

{#if isLoop(data.exit)}
  <g class={["exit", getState(data.exit)]}>
    {#each loops as { color, loop }, index (index)}
      <circle cx={loop.x} cy={loop.y} r={loop.radius} stroke={color} class={{ dimmed: isOtherStatus(data.exit, index) }} />
      <polygon
        points={toPoints(createLoopArrow(loop, sourceHandleId, isActive(data.exit, index)))}
        fill={color}
        class={{ dimmed: isOtherStatus(data.exit, index) }}
      />
    {/each}
    {#snippet circles()}
      {#each loops as { loop }, index (index)}
        <circle class="area" cx={loop.x} cy={loop.y} r={loop.radius} />
      {/each}
    {/snippet}
    {@render area(data.exit, data.label, circles)}
  </g>
{:else}
  {#each sections as { exit, label, parts }, section (section)}
    {const lines = $derived(separate(parts, exit.colors.length))}
    <g class={["exit", getState(exit)]}>
      <!-- a line for each status -->
      {#each lines as line, index (index)}
        <path d={line.map(toPath).join(" ")} stroke={exit.colors[index]} class={{ dimmed: isOtherStatus(exit, index) }} />
        {#if !data.wayBack}
          <polygon
            points={toPoints(createLineArrow(line, isActive(exit, index)))}
            fill={exit.colors[index]}
            class={{ dimmed: isOtherStatus(exit, index) }}
          />
        {/if}
      {/each}
      {#snippet paths()}
        {#each lines as line, index (index)}
          <path class="area" d={line.map(toPath).join(" ")} />
        {/each}
      {/snippet}
      {@render area(exit, label, paths)}
    </g>
  {/each}
  {#each marks as { id, point, direction } (id)}
    <rect class={["end-mark", { reached: view.highlight?.locations.has(id) }]} {...createEndMark(point, direction)} />
  {/each}
{/if}
