<script>
import { getContext } from "svelte";
import DirectionForm from './DirectionForm.svelte';
import InheritanceBadge from './InheritanceBadge.svelte';
import { PENDING_CHANGES } from './pending-changes.svelte.js';

let {
  statusId = null,
  locations = [],
  words = []
} = $props();

// Provided by the location form, which saves the changes
const pendingChanges = getContext(PENDING_CHANGES);

// Map direction names to direction word texts
const DIRECTION_MAP = {
  'NW': 'northwest',
  'N': 'north',
  'NE': 'northeast',
  'W': 'west',
  'E': 'east',
  'SW': 'southwest',
  'S': 'south',
  'SE': 'southeast',
  'U': 'up',
  'D': 'down'
};

// Filter words for verbs (action types)
// Only show "primary" verbs (not referencing a Canonical word)
// Primary words have CanonicalId === id, while words referencing another canonical have CanonicalId !== id
let verbs = $derived(
  words.filter(word => 
    word.type === '_d_action' && word.CanonicalId === word.id
  )
);

const findDirectionWord = (name) => words.find(w => w.type === 'direction' && w.text === DIRECTION_MAP[name]);

// The target location, verb and feedback of each direction, including the unsaved changes
let values = $derived.by(() => {
  return Object.fromEntries(
    Object.keys(DIRECTION_MAP).map(name => {
      const directionWord = findDirectionWord(name);
      const value = directionWord && pendingChanges.getDirection(statusId, directionWord.id);
      return [name, {
        locationId: value?.locationId ? String(value.locationId) : '',
        verbId: value?.verbId ? String(value.verbId) : '',
        feedback: value?.feedback ?? '',
        canHaveFeedback: pendingChanges.canDirectionHaveFeedback(value?.locationId, value?.verbId),
        state: value?.state,
        inherited: value?.inherited
      }];
    })
  );
});

const handleDirectionChange = (name, locationId, verbId, negated, feedback) => {
  const directionWord = findDirectionWord(name);
  if (!statusId || !directionWord) return;
  pendingChanges.setDirection(
    statusId,
    directionWord.id,
    locationId ? Number(locationId) : null,
    verbId ? Number(verbId) : null,
    negated,
    feedback
  );
};
</script>

{#snippet direction(name, label = name, align = '')}
  <div class="small text-muted {align} mb-1">
    <span class="position-relative">
      {label}
      <!-- out of the flow next to a centered label, which stays in the center -->
      <span class={align === 'text-center' && 'position-absolute top-50 start-100 translate-middle-y ms-1'}>
        <InheritanceBadge state={values[name].state} noun="{DIRECTION_MAP[name]} exit" />
      </span>
    </span>
  </div>
  <DirectionForm
    directionName={name}
    locationId={values[name].locationId}
    verbId={values[name].verbId}
    feedback={values[name].feedback}
    canHaveFeedback={values[name].canHaveFeedback}
    state={values[name].state}
    inherited={values[name].inherited}
    isError={Boolean(values[name].verbId && !values[name].locationId)}
    {locations}
    newLocations={pendingChanges.newLocations}
    {verbs}
    onCreateLocation={pendingChanges.createLocation}
    onRenameLocation={pendingChanges.renameLocation}
    onChange={(...values) => handleDirectionChange(name, ...values)}
  />
{/snippet}

<div class="container-fluid">
  {#if statusId}
  <div class="row">
    <div class="col-4 mb-2 px-0">
      {@render direction('NW')}
    </div>
    <div class="col-4 mb-2 px-0">
      {@render direction('N', 'N', 'text-center')}
    </div>
    <div class="col-4 mb-2 px-0">
      {@render direction('NE', 'NE', 'text-end')}
    </div>
    <div class="col-4 mb-2 px-0 d-flex flex-column justify-content-center">
      {@render direction('W')}
    </div>
    <div class="col-4 mb-2 px-0">
      {@render direction('U', 'UP', 'text-center')}
      {@render direction('D', 'DOWN', 'text-center')}
    </div>
    <div class="col-4 mb-2 px-0 d-flex flex-column justify-content-center">
      {@render direction('E', 'E', 'text-end')}
    </div>
    <div class="col-4 mb-2 px-0">
      {@render direction('SW')}
    </div>
    <div class="col-4 mb-2 px-0">
      {@render direction('S', 'S', 'text-center')}
    </div>
    <div class="col-4 mb-2 px-0">
      {@render direction('SE', 'SE', 'text-end')}
    </div>
  </div>
  {/if}
</div>
