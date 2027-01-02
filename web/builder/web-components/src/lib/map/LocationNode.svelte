<script>
import { getContext } from "svelte";
import { Handle, ViewportPortal } from "@xyflow/svelte";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import EntityButton from "../EntityButton.svelte";
import { BOX, createEndMark, createLineArrow, createStubs, getSpot, toPath, toPoints, VECTORS } from "./map-geometry.js";
import { isHighlighted, NEUTRAL_COLOR } from "./map-model.js";
import { limitStatuses } from "./status-chips.js";
import { getBadgeTooltip, tooltip } from "./tooltip.js";

let { id, data, positionAbsoluteX, positionAbsoluteY } = $props();

const view = getContext("location-map");

// The library knows only the 4 sides. It does not matter for the corners: the curves use the direction
const getSide = ({ x, y }) => (y < 0 ? "top" : y > 0 ? "bottom" : x < 0 ? "left" : "right");
const spots = Object.entries(VECTORS).map(([direction, vector]) => ({
  direction,
  side: getSide(vector),
  outward: { x: Math.sign(vector.x), y: Math.sign(vector.y) },
  ...getSpot(direction),
}));

const mainCharacter = $derived(data.characters.find(({ isMain }) => isMain));
const hasThings = $derived(data.things.length > 0 || data.carriers.length > 0);
// The main character alone needs no list: the box already shows them
const hasOtherCharacters = $derived(data.characters.some(({ isMain }) => !isMain));
const hasBadges = $derived(data.characters.length > 0 || hasThings);
const chips = $derived(limitStatuses(data.statuses, hasBadges));

/** The name only if it is cut: otherwise it would repeat what is there */
const getNameTooltip = ({ firstElementChild: { scrollWidth, clientWidth } }) =>
  [scrollWidth > clientWidth && data.name, data.isProtected && "protected entity"].filter(Boolean).join(" - ");

const getSpotLabel = (direction) =>
  `${liveMode.isOn ? "See" : data.directions.has(direction) ? "Edit" : "Add"} exit ${direction}`;

/** The color of the status of this location which is under the mouse */
const hoveredColor = $derived(
  view.highlight?.from === id ? data.statuses.find((status) => status.id === view.highlight.status)?.color : undefined
);

const getStubState = (exit, status) => {
  if (!view.highlight?.exits) return "";
  return isHighlighted(view.highlight, exit, status) ? "highlighted" : "dimmed";
};

/** Whether a line of an exit up or down is also drawn over the box where it leads, which covers it */
const isRaised = (exit, status) =>
  view.highlight?.from === id &&
  (view.highlight.hovered === exit.id || isHighlighted(view.highlight, exit, status));

const isVerbDimmed = ({ exits }) =>
  Boolean(view.highlight?.exits) && !exits.some((exit) => isHighlighted(view.highlight, exit, exit.status));
</script>

<style>
.location-box {
  background-color: #202020;
  border: var(--line-width) solid #6c757d;
  border-radius: 0;
  color: #f8f9fa;
  cursor: grab;
  padding: 8px 8px;
}
:global(.svelte-flow__node.dragging) .location-box {
  cursor: grabbing;
}
/* Over the whole box, which goes back to its colors */
.flash {
  animation: map-flash 1500ms ease-out both; /* see LocationMapCanvas.svelte */
  background-color: #fff;
  inset: 0;
  pointer-events: none;
  position: absolute;
}
.location-name {
  min-width: 0;
}
:is(.location-name, .character) :global(.btn-entity) {
  display: block;
  margin: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.menu-button {
  background: none;
  border: 0;
  color: inherit;
  line-height: 1;
  opacity: 0.7;
  padding: 4px;
}
.menu-button:is(:hover, [aria-expanded="true"]) {
  opacity: 1;
}
/* The colors are those of the things and of the characters in EntityButton.svelte */
.list-button {
  --light-color: hsl(22 100% 66%);
  --dark-color: hsl(22 100% 12%);
  background-color: var(--dark-color);
  color: var(--light-color);
  flex-shrink: 0;
}
.list-button[data-type="character"] {
  --light-color: hsl(195 100% 71%);
  --dark-color: hsl(195 100% 10%);
}
.list-button:is(:hover, [aria-expanded="true"]) {
  background-color: var(--light-color);
  color: #000;
}
.connected {
  border-color: #f8f9fa;
}
.status {
  background: none;
  border: 1px solid var(--status-color);
  border-radius: 8px;
  color: var(--status-color);
  font-size: 10px;
  line-height: 14px;
  max-width: 100%;
  overflow: hidden;
  padding: 0 5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* In the game which the builder is showing */
.status.current,
.status:hover {
  background-color: var(--status-color);
  color: #000;
}
.badges {
  margin-top: 2px; /* there is only the room for two rows of statuses */
}
.character {
  display: flex;
  min-width: 0;
}
.stubs {
  height: 1px;
  overflow: visible;
  pointer-events: none;
  position: absolute;
  width: 1px;
}
.stub {
  cursor: pointer;
  outline: none;
  pointer-events: all;
}
.stub-line path {
  fill: none;
  stroke: var(--status-color);
  stroke-width: var(--line-width);
}
.stub-line polygon {
  fill: var(--status-color);
}
.stub-line.dimmed {
  opacity: 0.2;
}
.stub:is(:hover, :focus-visible) path,
.stub-line.highlighted path {
  stroke-width: var(--highlight-width);
}
.raised-stubs {
  pointer-events: none;
  position: absolute;
  z-index: 104; /* over the highlighted boxes: see LocationMapCanvas.svelte */
}
/* Larger than what is visible, to be easy to click */
.spot {
  align-items: center;
  background: none;
  border: 0;
  display: flex;
  height: 16px;
  justify-content: center;
  padding: 0;
  position: absolute;
  transform: translate(-50%, -50%);
  width: 16px;
}
.spot-mark {
  align-items: center;
  background-color: #6c757d;
  color: #000;
  display: flex;
  font-size: 12px;
  height: 6px;
  justify-content: center;
  line-height: 1;
  width: 6px;
}
.spot-mark i {
  display: none;
}
/* As the border */
.connected ~ .spot .spot-mark {
  background-color: #f8f9fa;
}
/* After the rules of .connected: an exit can lead to its own location */
.location-box.status-hovered {
  background-color: color-mix(in srgb, var(--hovered-color) 20%, #202020);
  border-color: var(--hovered-color);
}
.status-hovered ~ .spot .spot-mark {
  background-color: var(--hovered-color);
}
.spot:is(:hover, :focus-visible, [aria-expanded="true"]) .spot-mark {
  background-color: #f8f9fa;
  height: 14px;
  width: 14px;
}
.spot:is(:hover, :focus-visible, [aria-expanded="true"]) i {
  display: block;
}
.verbs {
  display: flex;
  flex-direction: column;
  gap: 2px;
  position: absolute;
}
.verb {
  align-items: center;
  background-color: #343a40;
  border: 1px solid #6c757d;
  border-radius: 4px;
  color: #f8f9fa;
  cursor: default;
  display: flex;
  font-size: 10px;
  gap: 2px;
  line-height: 14px;
  max-width: 60px;
  padding: 0 3px;
}
.verb.dimmed {
  opacity: 0.2;
}
.verb-status {
  background-color: var(--status-color);
  border-radius: 50%;
  flex-shrink: 0;
  height: 5px;
  width: 5px;
}
/* A point, or the curves would start next to the spot */
:global(.svelte-flow__handle.location-spot) {
  border: 0;
  height: 1px;
  min-height: 0;
  min-width: 0;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, -50%);
  width: 1px;
}
</style>

{#snippet listButton(type, label, icon, isShown)}
  {#if isShown}
    <button
      class="list-button btn btn-sm nodrag"
      type="button"
      data-type={type}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={view.list?.id === id && view.list.type === type}
      {@attach tooltip(label)}
      onclick={() => view.toggleList(id, type)}><i class="bi bi-{icon}" aria-hidden="true"></i></button
    >
  {/if}
{/snippet}

<div
  class={[
    "location-box d-flex flex-column justify-content-between",
    { connected: view.highlight?.locations.has(id), "highlight-start": view.highlight?.from === id, "status-hovered": hoveredColor },
  ]}
  style:--hovered-color={hoveredColor}
  style:width="{BOX.width}px"
  style:height="{BOX.height}px"
>
  <div>
    <div class="d-flex align-items-start">
      <!-- The box can be dragged from here too: the library prevents the click after it -->
      <div class="location-name" {@attach tooltip(getNameTooltip)}>
        <EntityButton
          entity={{ id, name: data.name, protected: data.isProtected }}
          entityType="location"
          title={null}
          onclick={() => view.edit(id)}
        />
      </div>
      <div class="d-flex align-items-center flex-shrink-0 ms-auto ps-1">
        {#if !liveMode.isOn}
          <button
            class="menu-button nodrag"
            type="button"
            aria-label="Location menu"
            aria-haspopup="true"
            aria-expanded={view.menu?.id === id}
            onclick={() => view.toggleMenu(id)}><i class="bi bi-three-dots-vertical"></i></button
          >
        {/if}
      </div>
    </div>
    {#if hasBadges}
      <div class="badges d-flex align-items-center gap-1">
        {@render listButton("thing", "Things", "boxes", hasThings)}
        {@render listButton("character", "Characters", "people-fill", hasOtherCharacters)}
        {#if mainCharacter}
          <span class="character" {@attach tooltip(getBadgeTooltip(mainCharacter))}>
            <EntityButton
              entity={{ id: mainCharacter.id, name: mainCharacter.name, protected: mainCharacter.isProtected }}
              entityType="character"
              isMain
              title={null}
              onclick={() => view.edit(mainCharacter.id, "character")}
            />
          </span>
        {/if}
      </div>
    {/if}
  </div>
  <div class="d-flex flex-wrap gap-1">
    {#each chips.shown as status (status.id)}
      <span
        class={["status", { current: status.isCurrent }]}
        aria-current={status.isCurrent ? "true" : undefined}
        style:--status-color={status.color}
        role="note"
        onpointerenter={() => view.hoverStatus(id, status.id)}
        onpointerleave={() => view.leave()}>{status.label}</span
      >
    {/each}
    {#if chips.hidden.length > 0}
      <span
        class="status"
        style:--status-color={NEUTRAL_COLOR}
        role="note"
        {@attach tooltip(chips.hidden.map(({ label }) => label).join(", "))}>+{chips.hidden.length}</span
      >
    {/if}
  </div>
</div>
{#key view.flash}
  {#if view.flash?.id === id}
    <div class="flash" style:animation-delay="{view.flash.delay}ms" onanimationend={() => (view.flash = null)}></div>
  {/if}
{/key}
{#snippet stubLine({ line }, { color }, isOneWay, state)}
  <g class={["stub-line", state]} style:--status-color={color}>
    <path d={line.map(toPath).join(" ")} />
    {#if isOneWay}
      <polygon points={toPoints(createLineArrow(line, state === "highlighted"))} />
    {/if}
  </g>
{/snippet}
{#snippet stubEnd({ line: [, { 3: end }] }, isReached)}
  <rect class={["end-mark", { reached: isReached }]} {...createEndMark(end)} />
{/snippet}
{#each data.stubs as { direction, items } (direction)}
  {const spot = $derived(getSpot(direction))}
  {const shapes = $derived(createStubs(direction, items.flatMap(({ lines }) => lines).length))}
  <svg class="stubs nodrag" style:left="{spot.x}px" style:top="{spot.y}px">
    {#each items as { exit, label, isOneWay, lines } (exit.id)}
      <g
        class="stub"
        role="button"
        tabindex="0"
        aria-label={label}
        {@attach tooltip(label)}
        onclick={() => view.follow(exit)}
        onkeydown={({ key }) => key === "Enter" && view.follow(exit)}
        onpointerenter={() => view.hoverExit(exit)}
        onpointerleave={() => view.leave()}
      >
        {#each lines as line (line.index)}
          {@render stubLine(shapes[line.index], line, isOneWay, getStubState(exit, line.status))}
          <rect {...shapes[line.index].area} fill="transparent" />
        {/each}
      </g>
    {/each}
    {#key view.flash}
      {#each items.filter(({ exit }) => view.flash?.exits.has(exit.id)) as { exit, lines } (exit.id)}
        <g class="flash-line" style:animation-delay="{view.flash.delay}ms">
          {#each lines as { index } (index)}
            <path d={shapes[index].line.map(toPath).join(" ")} />
          {/each}
        </g>
      {/each}
    {/key}
    <!-- one: the lines are together there -->
    {#if shapes.length > 0}
      {@render stubEnd(shapes[0], items.some(({ exit }) => view.highlight?.locations.has(exit.to)))}
    {/if}
  </svg>
  {const raised = $derived(
    items.flatMap(({ exit, isOneWay, lines }) =>
      lines.filter(({ status }) => isRaised(exit, status)).map((line) => ({ line, isOneWay }))
    )
  )}
  {#if raised.length > 0}
    <ViewportPortal target="front">
      <div class="raised-stubs" style:left="{positionAbsoluteX}px" style:top="{positionAbsoluteY}px" aria-hidden="true">
        <svg class="stubs" style:left="{spot.x}px" style:top="{spot.y}px">
          {#each raised as { line, isOneWay } (line.index)}
            {@render stubLine(shapes[line.index], line, isOneWay, "highlighted")}
          {/each}
          {@render stubEnd(shapes[0], true)}
        </svg>
      </div>
    </ViewportPortal>
  {/if}
{/each}
{#each spots as { direction, side, outward, x, y } (direction)}
  <!-- In the middle of the border, which is inside the box -->
  <button
    class="spot nodrag"
    type="button"
    style:--hovered-color={hoveredColor}
    style:left="calc({x}px - {outward.x} * var(--line-width) / 2)"
    style:top="calc({y}px - {outward.y} * var(--line-width) / 2)"
    aria-label={getSpotLabel(direction)}
    disabled={liveMode.isOn && !data.directions.has(direction)}
    {@attach tooltip(getSpotLabel(direction))}
    aria-haspopup="dialog"
    aria-expanded={view.exit?.id === id && view.exit.direction === direction}
    onclick={() => view.toggleExit(id, direction)}
    ><span class="spot-mark"
      ><i class="bi {liveMode.isOn ? 'bi-eye' : data.directions.has(direction) ? 'bi-pencil' : 'bi-plus'}" aria-hidden="true"></i></span
    ></button
  >
  <Handle
    type="source"
    id={direction}
    position={side}
    class="location-spot"
    style="left: {x}px; top: {y}px; right: auto; bottom: auto;"
  />
{/each}
<!-- After the spots, or they would be over the badges -->
{#each data.badges as { direction, x, y, shiftX, shiftY, items } (direction)}
  <div
    class="verbs nodrag"
    style:left="{x}px"
    style:top="{y}px"
    style:transform="translate({shiftX * 100}%, {shiftY * 100}%)"
    style:align-items={shiftX === 0 ? "flex-start" : shiftX === -1 ? "flex-end" : "center"}
  >
    {#each items as item (item.verb)}
      <span class={["verb", { dimmed: isVerbDimmed(item) }]} role="note" aria-label={item.label} {@attach tooltip(item.label)}>
        <span class="text-truncate">{item.verb}</span>
        {#each item.colors as color, index (index)}
          <span class="verb-status" style:--status-color={color}></span>
        {/each}
      </span>
    {/each}
  </div>
{/each}
