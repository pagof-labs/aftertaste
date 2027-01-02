<script>
import { onMount, setContext, tick, untrack } from "svelte";
import { Background, ControlButton, Controls, NodeToolbar, Panel, SvelteFlow, useSvelteFlow } from "@xyflow/svelte";
import ExitEdge from "./ExitEdge.svelte";
import LocationNode from "./LocationNode.svelte";
import MapSearch from "./MapSearch.svelte";
import EntityButton from "../EntityButton.svelte";
import { BOX, getBadgePlace, GRID, LAYER_SHIFT } from "./map-geometry.js";
import {
  getHighlight,
  getStatusColor,
  getVerbs,
  getVisibility,
  groupExits,
  isConnectionShown,
  isLoop,
  NEUTRAL_COLOR,
  OPPOSITES,
  pairExits,
} from "./map-model.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import { mapFocus } from "./map-focus.svelte.js";
import { getBadgeTooltip, replaceTitles, tooltip } from "./tooltip.js";
import { createReactivePreference } from "../preferences-reactive.js";
import * as preferences from "../../../../../common/preferences.js";

let {
  map, // see story-map.js
  searchRows, // see entity-search.js
  size, // of the container: 0 if the tab is hidden
  open = (id, type) => {}, // the form of a location, or of a "character" or a "thing"
  move = async (positions) => true, // by id. False if they were not saved
  moveToLayer = async (id, layers) => true, // the same
  exitForm, // a snippet: (location, direction, close, goTo)
} = $props();

const MAX_DISTANCE = 3; // the distant layers which are visible because an exit leads there are all together
// From the bottom: the boxes of the layers below, the connections of the current one, its boxes, and those of the layers
// above. The connections with another layer are also over the boxes of the current one, faded
const getNodeZ = (distance) => (distance + MAX_DISTANCE) * 3 + 1;
const EDGE_Z = getNodeZ(0) - 1;
const OVER_Z = getNodeZ(0) + 1;
// With room for the panel at the top right, and for the buttons under it
const FIT_VIEW = { maxZoom: 1, padding: { top: "110px", right: "60px", bottom: "30px", left: "30px" } };
const SEARCH_MARGINS = 125; // the space above the buttons of the map, and some under the popover
const MAX_ZOOM = 3;
const FOCUS_WIDTH = 0.12; // of a box which is shown at the beginning or from outside the map, as a part of the width of the window
const nodeTypes = { location: LocationNode };
const edgeTypes = { exit: ExitEdge };

const { fitView, getViewport, getZoom, setCenter } = useSvelteFlow();

const getFocusZoom = () => Math.min(MAX_ZOOM, (window.innerWidth * FOCUS_WIDTH) / BOX.width);

/** The view with a location in the center. Only for the beginning: later goTo does it */
function getViewportOf({ x, y }) {
  const zoom = getFocusZoom();
  return {
    x: size.width / 2 - (x * GRID + BOX.width / 2) * zoom,
    y: size.height / 2 - (y * GRID + BOX.height / 2) * zoom,
    zoom,
  };
}

// The map starts from the location of the main character, or shows everything if there is none
const initialViewport = untrack(() => {
  const start = map.locations.find(({ id }) => id === map.startId);
  return start && getViewportOf(start);
});

let firstFit; // a promise: the library fits the view after the map is mounted
onMount(() => {
  if (!initialViewport) firstFit = fitView(FIT_VIEW);
});

const locations = $derived(map.locations);
const locationsById = $derived(new Map(locations.map((location) => [location.id, location])));
const groups = $derived(groupExits(locations, map.exits));
const connections = $derived(pairExits(groups));
const layers = $derived(locations.map(({ layer }) => layer));
const lowest = $derived(Math.min(...layers));
const highest = $derived(Math.max(...layers));
const ground = $derived(locationsById.get(map.startId)?.layer ?? 0);

let chosenLayer = $state(untrack(() => ground));
// the last location of a layer can be deleted
const currentLayer = $derived(Math.max(lowest, Math.min(highest, chosenLayer)));
let showOthers = $state(true);

let isSearchOpen = $state(false);
let search = $state(); // the component, while it is open
let searchQuery = $state(""); // it stays when the popover is closed

const DISTANT_LAYERS = "builder.show-distant-layers";
// Read at once, because the view can be fitted to the first boxes
let showDistant = $state(preferences.get(DISTANT_LAYERS, false) === true);
const showDistantPref = createReactivePreference(DISTANT_LAYERS, false, (value) => (showDistant = value === true));
onMount(() => {
  showDistantPref.setup();
  return () => showDistantPref.cleanup();
});

const view = $state({
  highlight: null,
  menu: null, // the open one: the id of its location, and on which side of the box it is
  toggleMenu,
  // the open list of the things or of the characters of a location: its id, their type, and whether it is above or below the box
  list: null,
  toggleList,
  edit,
  exit: null, // the one in the form: the id of its location, its direction, and where the form is
  toggleExit,
  follow,
  // the location whose box is flashing, the ids of the exits which do the same, and the ms before they fade
  flash: null, // { id, exits, delay }
  hoverStatus: (id, status) => (view.highlight = getHighlight(groups, id, status)),
  hoverExit: ({ id, from, to }) => (view.highlight = { from, hovered: id, exits: null, locations: new Set([to]) }),
  leave: () => (view.highlight = null),
});
setContext("location-map", view);

const getName = (id) => locationsById.get(id).name;
/** Without the start, which is where the line is */
const getShortLabel = ({ direction, to }) => `${direction} to ${getName(to)}`;
const getExitLabel = (exit) => `${getName(exit.from)} ${getShortLabel(exit)}`;
/** How many layers a location is above the current one: negative if it is below */
const getDistance = (id) =>
  Math.max(-MAX_DISTANCE, Math.min(MAX_DISTANCE, locationsById.get(id).layer - currentLayer));

const isInAllStatuses = ({ colors }) => colors[0] === NEUTRAL_COLOR;
const getStatusLabels = ({ statuses }, ids) =>
  statuses.filter(({ id }) => ids.includes(id)).map(({ label }) => label).join(", ");

/** The badges with the verbs, next to the spots */
const getBadges = (location, verbs) =>
  [...verbs]
    .map(([direction, items]) => {
      const loops = groups.filter(
        (group) => group.from === location.id && group.direction === direction && isLoop(group)
      );
      return {
        direction,
        ...getBadgePlace(
          direction,
          Math.max(0, ...loops.map(({ colors }) => colors.length)),
          getStubs(location, direction).length > 0
        ),
        items: items.map(({ verb, statuses, colors, exits }) => {
          const isAlways = isInAllStatuses({ colors });
          return {
            verb,
            exits,
            colors: isAlways ? [] : colors,
            label: `${direction} requires ${verb}` + (isAlways ? "" : ` (${getStatusLabels(location, statuses)})`),
          };
        }),
      };
    });

/** The exits up and down which lead to another layer. Each has a line for each status, as the others, or only one */
const getStubs = ({ id }, direction) => {
  let count = 0; // the lines of all the exits are side by side
  return groups
    .filter((group) => group.isStub && group.from === id && group.direction === direction)
    .map((group) => ({
      exit: group,
      // as a line which has no way back
      isOneWay: !groups.some(({ from, to }) => from === group.to && to === group.from),
      label: getShortLabel(group),
      lines: group.colors.map((color, index) => ({
        color,
        status: isInAllStatuses(group) ? null : group.statuses[index],
        index: count++,
      })),
    }));
};

let nodes = $state.raw([]);
let edges = $state.raw([]);
update(); // the library can fit the boxes which it has at the beginning
$effect(update);

/** Shows the locations and the exits as they are now, in the current layer */
function update() {
  const visibility = getVisibility(locations, groups, currentLayer, showOthers ? (showDistant ? 2 : 1) : 0);
  const previous = new Map(untrack(() => nodes).map((node) => [node.id, node]));
  nodes = locations.map((location) => {
    const { id, name, isProtected, x, y, statuses, characters, things, carriers } = location;
    const state = visibility.get(id);
    const distance = getDistance(id);
    const isMovable = state === "current" && !liveMode.isOn;
    const verbs = getVerbs(location, map.exits);
    return {
      ...previous.get(id), // what the library has measured
      id,
      type: "location",
      ...BOX,
      position: { x: x * GRID + distance * LAYER_SHIFT.x, y: y * GRID + distance * LAYER_SHIFT.y },
      hidden: state === "hidden",
      draggable: isMovable,
      selectable: isMovable,
      selected: isMovable && Boolean(previous.get(id)?.selected),
      zIndex: getNodeZ(distance),
      class: ["location-" + state, distance > 0 && "location-above", distance < 0 && "location-below"],
      data: {
        name,
        isProtected,
        characters,
        things,
        carriers,
        statuses: statuses.map((status) => ({ ...status, color: getStatusColor(location, status.id) })),
        stubs: ["up", "down"].map((direction) => ({ direction, items: getStubs(location, direction) })),
        badges: getBadges(location, verbs),
        directions: new Set(groups.filter(({ from }) => from === id).map(({ direction }) => direction)),
      },
    };
  });
  edges = connections.flatMap((connection) => {
    const { id, exit, wayBack } = connection;
    const isShown = isConnectionShown(connection, visibility);
    const isBetweenLayers = locationsById.get(exit.from).layer !== locationsById.get(exit.to).layer;
    const edge = {
      id,
      type: "exit",
      source: exit.from,
      sourceHandle: exit.direction,
      target: exit.to,
      targetHandle: isLoop(exit) ? exit.direction : (wayBack?.direction ?? OPPOSITES[exit.direction]),
      ariaLabel:
        getExitLabel(exit) +
        (wayBack ? `, and back ${wayBack.direction}` : ""),
      data: {
        exit,
        wayBack,
        label: getShortLabel(exit),
        wayBackLabel: wayBack && getShortLabel(wayBack),
        isActive: true, // whether the mouse can be used on it
        markedEnds: isBetweenLayers ? [exit.from, exit.to].filter((end) => getDistance(end) !== 0) : [],
      },
      hidden: !isShown,
      zIndex: EDGE_Z,
    };
    if (!isShown || !isBetweenLayers) return [edge];
    return [edge, { ...edge, id: `${id}-over`, ariaLabel: null, data: { ...edge.data, isActive: false }, zIndex: OVER_Z, class: "exit-over" }];
  });
}

function showLayer(layer) {
  chosenLayer = layer;
  view.leave();
  closeMenu();
  closeList();
  closeExit();
  closeSearch();
}

/** Shows the layer of a location, with the location in the center */
function goTo(id, { zoom = getZoom(), duration = 300 } = {}) {
  const location = locationsById.get(id);
  if (!location) return;
  const { x, y, layer } = location;
  showLayer(layer);
  setCenter(x * GRID + BOX.width / 2, y * GRID + BOX.height / 2, { zoom, duration });
}

/** As goTo, for what the user chose to see: its box flashes, and fades after the movement */
function goToAndFlash(id, { duration = 300, exits = [], ...options } = {}) {
  if (!locationsById.has(id)) return;
  goTo(id, { duration, ...options });
  view.flash = { id, exits: new Set(exits), delay: duration };
}

/** As goToAndFlash, for "Go to" of the form of a location: without the movement, which would hide the flash */
const focus = (id) => goToAndFlash(id, { zoom: getFocusZoom(), duration: 0 });

/** Goes where an exit leads: its line flashes too. That of a stub is hidden there, so its way back does it instead */
function follow(exit) {
  const connection = connections.find((item) => item.exit.id === exit.id || item.wayBack?.id === exit.id);
  const exits = connection ? [connection.exit] : groups.filter(({ from, to }) => from === exit.to && to === exit.from);
  goToAndFlash(exit.to, { exits: exits.map(({ id }) => id) });
}

/** Where the box of a location of the current layer is in the container, in pixels */
function getRectangle({ x, y }) {
  const viewport = getViewport();
  const left = x * GRID * viewport.zoom + viewport.x;
  const top = y * GRID * viewport.zoom + viewport.y;
  return { left, top, right: left + BOX.width * viewport.zoom, bottom: top + BOX.height * viewport.zoom };
}

function isInView(location) {
  if (location.layer !== currentLayer) return false;
  const { left, top, right, bottom } = getRectangle(location);
  return left >= 0 && top >= 0 && right <= size.width && bottom <= size.height;
}

/** On which side of a box its menu and its form open: towards the center, because the container hides what overflows */
function getPlacement(id) {
  const { left, top, right, bottom } = getRectangle(locationsById.get(id));
  return {
    position: top + bottom > size.height ? "top" : "bottom",
    align: left + right > size.width ? "end" : "start",
  };
}

function toggleMenu(id) {
  if (view.menu?.id === id) return closeMenu();
  closeList();
  closeExit();
  closeSearch();
  view.menu = { id, ...getPlacement(id) };
}

/** The list of the things or of the characters of a location: the type is "thing" or "character" */
function toggleList(id, type) {
  if (view.list?.id === id && view.list.type === type) return closeList();
  closeMenu();
  closeExit();
  closeSearch();
  view.list = { id, type, position: getPlacement(id).position };
}

/** The form of an exit stays open while the user moves the map, to look for the other location */
function toggleExit(id, direction) {
  closeMenu();
  closeList();
  if (view.exit?.id === id && view.exit.direction === direction) return closeExit();
  closeSearch();
  view.exit = { id, direction, ...getPlacement(id) };
}

function closeExit() {
  view.exit = null;
}

function closeMenu() {
  view.menu = null;
}

function closeList() {
  view.list = null;
}

function closeSearch() {
  isSearchOpen = false;
}

function toggleSearch() {
  if (isSearchOpen) return closeSearch();
  closeMenu();
  closeList();
  closeExit();
  isSearchOpen = true;
}

// The location can be deleted while its menu is open
const isMenuVisible = $derived(!liveMode.isOn && locationsById.get(view.menu?.id)?.layer === currentLayer);
// What it contains can be deleted, or go elsewhere in the game which the builder is showing
const openList = $derived.by(() => {
  const location = locationsById.get(view.list?.id);
  if (location?.layer !== currentLayer) return null;
  const { type } = view.list;
  const items = location[`${type}s`];
  const carriers = type === "thing" ? location.carriers : [];
  // as the button which opens it, there is no list for the main character alone
  return carriers.length > 0 || items.some(({ isMain }) => !isMain)
    ? { type, items, carriers, name: location.name }
    : null;
});
// None or one. The items of a list keep their values while they are removed: the form still reads them when it closes
const exitForms = $derived.by(() => {
  const location = locationsById.get(view.exit?.id);
  return location?.layer === currentLayer ? [{ ...view.exit, location }] : [];
});

function handlePointerDown({ target }) {
  // the buttons close what they have opened
  if (view.menu && !target.closest?.(".location-menu, .menu-button")) closeMenu();
  if (view.list && !target.closest?.(".list-popover, .list-button")) closeList();
  if (isSearchOpen && !target.closest?.(".map-search, .search-button")) closeSearch();
}

function handleKeydown(event) {
  // Escape can also cancel what the user is composing, e.g. in Japanese
  if (event.key !== "Escape" || event.isComposing) return;
  if (isSearchOpen) {
    event.preventDefault(); // the browser would clear the text
    if (search.goBack()) return;
  }
  closeSearch();
  closeMenu();
  closeList();
  closeExit();
  clearSelection();
}

function edit(id, type) {
  closeMenu();
  closeList();
  closeExit();
  closeSearch();
  open(id, type);
}

/** The map follows the location, which is usually in the same place of the other layer */
async function changeLayer(layers) {
  const { id } = view.menu;
  closeMenu();
  if (!(await moveToLayer(id, layers))) return;
  await tick();
  const location = locationsById.get(id);
  if (!location) return;
  showLayer(location.layer);
  if (!isInView(location)) goTo(id);
}

// A location which was just created is brought into view, when the map is visible
const known = new Set(untrack(() => locations).map(({ id }) => id));
$effect(() => {
  if (!size.width) return;
  const created = locations.filter(({ id }) => !known.has(id)).at(-1);
  for (const { id } of locations) known.add(id);
  if (!created) return;
  untrack(async () => {
    await tick();
    // the library reads its new size after the tab is shown
    requestAnimationFrame(() => {
      if (locationsById.has(created.id) && !isInView(created)) goTo(created.id);
    });
  });
});

// A location which was asked from outside, when the map is visible
$effect(() => {
  const { request } = mapFocus;
  if (!request || !size.width) return;
  mapFocus.request = null;
  untrack(async () => {
    await Promise.all([tick(), firstFit]);
    // as above
    requestAnimationFrame(() => focus(request.id));
  });
});

/** As "Fit View", but without the faded boxes of the other layers */
const fitLayer = () =>
  fitView({ ...FIT_VIEW, nodes: locations.filter(({ layer }) => layer === currentLayer).map(({ id }) => ({ id })) });

/** The boxes are selected only with the rectangle which Shift draws, to drag them together */
function clearSelection() {
  if (nodes.some(({ selected }) => selected)) nodes = nodes.map((node) => ({ ...node, selected: false }));
}

// The library selects the box which was clicked, but only after this
const handleNodeClick = () => queueMicrotask(clearSelection);

// One box, or those which are selected. Only those of the current layer can be dragged, and they are not shifted
async function handleDragStop({ nodes: dragged }) {
  const moved = dragged
    .map(({ id, position }) => [id, { x: Math.round(position.x / GRID), y: Math.round(position.y / GRID) }])
    .filter(([id, { x, y }]) => {
      const old = locationsById.get(id);
      return old && (x !== old.x || y !== old.y);
    });
  if (moved.length === 0) return;
  if (!(await move(Object.fromEntries(moved)))) update(); // they go back
}
</script>

<style>
.list-popover {
  max-height: 200px;
  max-width: 420px;
  overflow-y: auto;
  width: max-content;
}
.list-item {
  max-width: 100%;
  min-width: 0;
}
/* A badge with the badges of what is inside. The colors are those of EntityButton.svelte */
.item-group {
  --light-color: hsl(22 100% 66%);
  background-color: hsl(22 100% 12%);
  border: 1px solid color-mix(in srgb, var(--light-color) 50%, transparent);
  border-radius: var(--bs-border-radius-sm);
  max-width: 100%;
  padding-right: 4px;
}
.item-group[data-type="character"] {
  --light-color: hsl(195 100% 71%);
  background-color: hsl(195 100% 10%);
}
/* or they would not be distinct from the badge around them */
.item-group > .list-item:not(:first-child) :global(.btn-entity) {
  border-color: hsl(22 100% 66% / 50%);
}
.item-group > .list-item:not(:first-child) :global(.btn-entity[data-type="variable"]) {
  border-color: hsl(150 75% 72% / 50%);
}
.list-item.is-invisible {
  opacity: 0.5;
}
.list-item :global(.btn-entity) {
  display: block;
  margin: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* A horizontal diamond, as a layer seen from the side */
.layer-icon {
  display: flex;
  transform: rotate(90deg);
}
/* Darker than the map, to separate them from the boxes and the lines which are behind them */
:global(.svelte-flow__panel .map-tools) {
  box-shadow: 0 0 14px 6px rgb(0 0 0 / 85%);
}
/* The library does it only for its own icons */
:global(.svelte-flow__controls-button:disabled .bi) {
  opacity: 0.4;
}
:global(.location-adjacent) {
  opacity: 0.22;
}
:global(.location-distant) {
  opacity: 0.1;
}
/* The rectangle which selects the boxes, and the one around them */
:global(.location-map .svelte-flow) {
  --xy-selection-background-color: rgb(13 110 253 / 12%);
  --xy-selection-border: 1px dashed #6ea8fe;
}
:global(.svelte-flow__selection-wrapper) {
  cursor: grab;
}
:global(.svelte-flow__node.selected .location-box) {
  border-color: #6ea8fe !important;
}
/* From the lowest layer to the highest one, they are more and more visible */
:global(.location-above.location-adjacent) {
  opacity: 0.34;
}
:global(.location-above.location-distant) {
  opacity: 0.46;
}
:global(:is(.location-adjacent, .location-distant)) {
  pointer-events: none !important;
}
:global(:is(.location-adjacent, .location-distant) :is(.status, .stubs, .spot, .verbs, .menu-button, .list-button)) {
  display: none !important;
}
:global(:is(.location-adjacent, .location-distant):has(.connected)) {
  opacity: 1;
}
/* They would cover the boxes of the layers below */
:global(:is(.location-adjacent, .location-distant) .location-box) {
  background-color: transparent !important;
}
/* What is highlighted is over all the layers: the connections, the box where they start, and those where they lead. A
   connection under the mouse is below its boxes, or it would cover their spots. For up and down see LocationNode.svelte */
:global(.svelte-flow__edge-wrapper:has(.exit:hover)) {
  z-index: 101 !important;
}
:global(.svelte-flow__node:has(.highlight-start)) {
  z-index: 102 !important;
}
:global(.svelte-flow__node:has(.connected)) {
  z-index: 103 !important;
}
:global(.svelte-flow__edge-wrapper:has(.exit.highlighted)) {
  z-index: 104 !important;
}
/* The top of the boxes below is often covered */
:global(.location-below .location-box) {
  justify-content: flex-end !important;
}
/* Of the boxes, and of the lines, which are thin: theirs is larger than they are */
@keyframes -global-map-flash {
  from {
    opacity: 0.5;
  }
  to {
    opacity: 0;
  }
}
:global(.flash-line) {
  animation: map-flash 1500ms ease-out both;
  pointer-events: none;
}
:global(.flash-line :is(path, circle)) {
  fill: none;
  stroke: #fff;
  stroke-width: 10px !important;
}
/* As the spots of the boxes */
:global(.end-mark) {
  fill: #6c757d;
  pointer-events: none;
}
/* lighter also where it is faded, over the boxes, or it would not be visible */
:global(:is(.end-mark.reached, .exit-over .end-mark)) {
  fill: #f8f9fa;
}
:global(.exit-over) {
  opacity: 0.25;
  pointer-events: none;
}
</style>

<!-- In the capture phase, because the library stops some events -->
<svelte:window
  onpointerdowncapture={handlePointerDown}
  onkeydown={handleKeydown}
/>

<SvelteFlow
  bind:nodes
  bind:edges
  {nodeTypes}
  {edgeTypes}
  class="dark"
  connectionMode="loose"
  zIndexMode="manual"
  nodesConnectable={false}
  nodesFocusable={false}
  edgesFocusable={false}
  elementsSelectable={!liveMode.isOn}
  defaultEdgeOptions={{ selectable: false }}
  selectionKey="Shift"
  multiSelectionKey={null}
  selectNodesOnDrag={false}
  disableKeyboardA11y
  deleteKey={null}
  minZoom={0.2}
  maxZoom={MAX_ZOOM}
  snapGrid={[GRID, GRID]}
  nodeDragThreshold={5}
  {initialViewport}
  fitView={!initialViewport}
  fitViewOptions={FIT_VIEW}
  onnodeclick={handleNodeClick}
  onnodedragstop={handleDragStop}
  onselectionclick={clearSelection}
>
  <Background gap={GRID} />
  <!-- Outside the boxes, or it would be zoomed with them and covered by those of the layers above -->
  {#if isMenuVisible}
    <NodeToolbar nodeId={view.menu.id} position={view.menu.position} align={view.menu.align} offset={4} isVisible>
      <ul class="location-menu dropdown-menu show position-static">
        <li>
          <button class="dropdown-item" type="button" onclick={() => changeLayer(1)}
            ><i class="bi bi-arrow-up me-2" aria-hidden="true"></i>Move up one layer</button
          >
        </li>
        <li>
          <button class="dropdown-item" type="button" onclick={() => changeLayer(-1)}
            ><i class="bi bi-arrow-down me-2" aria-hidden="true"></i>Move down one layer</button
          >
        </li>
      </ul>
    </NodeToolbar>
  {/if}
  {#if openList}
    {#snippet listItem(item, type)}
      <span class={["list-item", { "is-invisible": item.isInvisible }]} {@attach tooltip(getBadgeTooltip(item))}>
        <EntityButton
          entity={{ id: item.id, name: item.name, protected: item.isProtected, container: item.container }}
          entityType={type}
          isMain={item.isMain}
          title={null}
          onclick={() => edit(item.id, type)}
        />
      </span>
    {/snippet}
    {#snippet listBadge(item, type)}
      {#if item.things?.length > 0}
        <div
          class="item-group d-flex flex-row flex-wrap align-items-center gap-1 p-1"
          data-type={type}
          role="group"
          aria-label={item.name}
        >
          {@render listItem(item, type)}
          {#each item.things as inner (`${inner.type} ${inner.id}`)}
            {@render listBadge(inner, inner.type ?? "thing")}
          {/each}
        </div>
      {:else}
        {@render listItem(item, type)}
      {/if}
    {/snippet}
    <NodeToolbar nodeId={view.list.id} position={view.list.position} align="center" offset={4} isVisible>
      <!-- nowheel: the wheel scrolls it, instead of zooming the map -->
      <div
        class="list-popover nowheel popover position-static d-flex flex-row flex-wrap align-items-center gap-1 p-2"
        role="dialog"
        aria-label="{openList.type === 'thing' ? 'Things' : 'Characters'} in {openList.name}"
      >
        {#each openList.items as item (`${item.type ?? openList.type} ${item.id}`)}
          {@render listBadge(item, item.type ?? openList.type)}
        {/each}
        {#each openList.carriers as character (`character ${character.id}`)}
          {@render listBadge(character, "character")}
        {/each}
      </div>
    </NodeToolbar>
  {/if}
  {#each exitForms as { id, direction, position, align, location } (`${id} ${direction}`)}
    <NodeToolbar nodeId={id} {position} {align} offset={14} isVisible>
      {@render exitForm(location, direction, closeExit, goToAndFlash)}
    </NodeToolbar>
  {/each}
  <!-- The map can be dragged also from the empty space next to the buttons -->
  <Panel position="top-right" class="d-flex flex-column align-items-end gap-2 pe-none">
    <div class="map-tools bg-dark border rounded p-2 pe-auto">
      <div class="d-flex align-items-center gap-2">
        <button
          class="btn btn-sm btn-outline-light"
          aria-label="Layer above"
          disabled={currentLayer === highest}
          onclick={() => showLayer(currentLayer + 1)}><i class="bi bi-arrow-up"></i></button
        >
        <button
          class="btn btn-sm btn-outline-light"
          aria-label="Layer below"
          disabled={currentLayer === lowest}
          onclick={() => showLayer(currentLayer - 1)}><i class="bi bi-arrow-down"></i></button
        >
        <span data-testid="map-layer">Layer {currentLayer - ground}</span>
      </div>
      <div class="form-check form-switch mb-0 mt-2">
        <input
          class="form-check-input"
          type="checkbox"
          role="switch"
          id="mapOtherLayers"
          bind:checked={showOthers}
        />
        <label class="form-check-label" for="mapOtherLayers">Other layers</label>
      </div>
    </div>
    <div class="position-relative">
      <Controls
        class="map-tools position-static m-0 pe-auto"
        showLock={false}
        fitViewOptions={FIT_VIEW}
        {@attach replaceTitles}
      >
        <ControlButton onclick={fitLayer} title="Fit Layer" aria-label="Fit Layer"><i class="bi bi-suit-diamond layer-icon"></i></ControlButton>
        <!-- The icon is that of EntityIcon, without its margin. In a debugging session, it goes where the game is -->
        <ControlButton
          onclick={() => focus(map.mainCharacterLocationId)}
          disabled={map.mainCharacterLocationId === null}
          title="Center on Main Character"
          aria-label="Center on Main Character"><i class="bi bi-person-arms-up" aria-hidden="true"></i></ControlButton
        >
        <ControlButton
          class="search-button"
          onclick={toggleSearch}
          title="Search"
          aria-label="Search"
          aria-expanded={isSearchOpen}><i class="bi bi-search" aria-hidden="true"></i></ControlButton
        >
      </Controls>
      {#if isSearchOpen}
        <MapSearch
          bind:this={search}
          rows={searchRows}
          bind:query={searchQuery}
          maxHeight={size.height - SEARCH_MARGINS}
          isOnMap={(id) => locationsById.has(id)}
          goTo={focus}
          {edit}
        />
      {/if}
    </div>
  </Panel>
</SvelteFlow>
