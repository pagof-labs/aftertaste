<script>
import EntityIcon from "./EntityIcon.svelte";
import { dataMap } from "../../../core/db/data-map.svelte.js";
import { isMainCharacter } from "./utils.js";
import { isScoreVariable } from "../../../../../aftertaste/brew/engine/utils/variable-names.js";

let {
  entity,
  onclick = () => {},
  label = entity => entity.name || entity.text || '',
  entityType = null,
  isMain = isMainCharacter(entityType, entity, dataMap.get("story")), // to be given if the entity has not its real name
  draggable = false,
  title = undefined // null for none: by default, it says if the entity is reserved or protected
} = $props();

const stateTitle = $derived(entity.reserved ? 'reserved word' : (entity.protected ? 'protected entity' : null));

// The variables which every story has
const isPredefined = $derived(
  entityType === "automatic-variable" || (entityType === "variable" && isScoreVariable(entity.name ?? ""))
);

const displayLabel = $derived(typeof label === 'function' ? label(entity) : label);
const handleClick = () => {
  onclick(entity);
};

let isDragging = $state(false);
let hasDragged = $state(false);

function handleDragStart(event) {
  // Only allow dragging folderable entities (locations, things, characters)
  if (!entityType || !['location', 'thing', 'character'].includes(entityType)) {
    event.preventDefault();
    return;
  }
  
  isDragging = true;
  hasDragged = false;
  
  // Store entity data in the drag event
  const dragData = {
    entityType: entityType,
    entity: entity
  };
  
  event.dataTransfer.setData('application/json', JSON.stringify(dragData));
  event.dataTransfer.effectAllowed = 'move';
}

function handleDragEnd() {
  isDragging = false;
  // Reset hasDragged after a short delay to allow drop to complete
  setTimeout(() => {
    hasDragged = false;
  }, 100);
}

function handleDrag() {
  hasDragged = true;
}
</script>

<style>
    /* The type gives the colors, and a protected entity has the same ones with a yellow text. The light color is that of the
       text, and of the background while the mouse is over the button: there the text is always black, to be readable */
    .btn-entity {
        --hue: 75; /* lime: the locations */
        --saturation: 100%;
        --light: 71%;
        --dark: 10%;
        --light-color: hsl(var(--hue) var(--saturation) var(--light));
        --dark-color: hsl(var(--hue) var(--saturation) var(--dark));
        --text-color: var(--light-color);
        margin: 1px;
    }

    .btn-entity[data-type="thing"] { /* orange */
        --hue: 22;
        --light: 66%;
        --dark: 12%;
    }

    .btn-entity[data-type="character"] { /* light blue */
        --hue: 195;
    }

    .btn-entity[data-type="word"] { /* indigo */
        --hue: 245;
        --light: 80%;
        --dark: 18%;
    }

    .btn-entity[data-type="text-group"] { /* indigo, darker than the words */
        --hue: 245;
        --saturation: 45%;
        --light: 68%;
        --dark: 10%;
    }

    .btn-entity[data-type="variable"],
    .btn-entity[data-type="automatic-variable"] { /* green */
        --hue: 150;
        --saturation: 75%;
        --light: 72%;
        --dark: 14%;
    }

    /* the same green, duller */
    .btn-entity.predefined {
        --saturation: 25%;
        --light: 56%;
        --dark: 10%;
    }

    .btn-entity.protected {
        --text-color: #ffd60a;
    }

    /* gray, also if it is protected */
    .btn-entity.reserved {
        --saturation: 0%;
        --light: 72%;
        --dark: 20%;
        --text-color: var(--light-color);
    }

    .btn-entity:not(:hover) {
        background-color: var(--dark-color);
        color: var(--text-color);
    }

    .btn-entity:hover {
        background-color: var(--light-color);
        color: black;
    }

    .btn-entity.dragging {
        opacity: 0.5;
        cursor: grabbing;
    }

    .btn-entity[draggable="true"] {
        cursor: grab;
    }

    .btn-entity[draggable="true"]:active {
        cursor: grabbing;
    }
</style>
<button 
  class="btn btn-sm btn-dark btn-entity {entity.reserved ? 'reserved' : (entity.protected ? 'protected' : '')} {isPredefined ? 'predefined' : ''} {isDragging ? 'dragging' : ''}"
  data-id={entity.id}
  data-type={entityType}
  draggable={draggable && entityType && ['location', 'thing', 'character'].includes(entityType)}
  ondragstart={handleDragStart}
  ondrag={handleDrag}
  ondragend={handleDragEnd}
  onclick={(e) => {
    // Prevent click if we just dragged
    if (!hasDragged) {
      handleClick();
    }
  }}
  title={title === undefined ? stateTitle : title}>
  <EntityIcon type={entityType} {isMain} isContainer={Boolean(entity.container)} />{displayLabel}
</button>

