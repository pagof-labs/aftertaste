<script>
import { consequenceTypes } from "../../../../../../aftertaste/brew/engine/adb/consequence-types.js";
import { hasPlaceholder } from "../../../../../../aftertaste/brew/engine/utils/variable-names.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import EntityLinks from "./EntityLinks.svelte";

// What uses a variable: the entities with consequences which change it or have a condition on it, and the status line
let {
  name,
  isUser, // (row) => boolean: whether a consequence uses the variable
  openEntity = (type, entity) => {}
} = $props();

const OWNERS = { location: "LocationId", thing: "ThingId", character: "CharacterId" };
const users = $derived(
  Object.entries(OWNERS)
    .map(([type, ownerId]) => {
      const statusIds = new Set(
        consequenceTypes
          .filter(({ owner }) => owner === type)
          .flatMap((consequence) =>
            (dataMap.get(consequence.type) ?? []).filter(isUser).map((row) => row[consequence.ownerColumn])
          )
      );
      const ids = new Set((dataMap.get(`${type}-status`) ?? []).filter(({ id }) => statusIds.has(id)).map((s) => s[ownerId]));
      return { type, entities: (dataMap.get(type) ?? []).filter(({ id }) => ids.has(id)) };
    })
    .filter(({ entities }) => entities.length > 0)
);

const isInStatusLine = $derived(
  Object.values(dataMap.get("story")?.statusLine ?? {}).some((text) => hasPlaceholder(text, name))
);
</script>

{#each users as { type, entities } (type)}
  <EntityLinks title="Used by the {type}s" {type} {entities} {openEntity} />
{:else}
  <div class="small text-muted mt-2">No consequence uses this variable</div>
{/each}
{#if isInStatusLine}
  <div class="small text-muted mt-2">Used by the status line of the story</div>
{/if}
