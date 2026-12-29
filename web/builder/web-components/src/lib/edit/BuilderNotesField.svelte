<script>
// The notes of the author about an entity. The game ignores them, so they can be edited also if the entity is protected
let {
  id, // of the textarea
  value = $bindable("")
} = $props();
</script>

<div class="col-12 mt-2">
    <div class="form-floating mb-2">
        <textarea
            class="form-control"
            {id}
            bind:value
            placeholder="Builder notes"
            style="min-height: 200px;"></textarea>
        <label for={id}>Builder notes</label>
    </div>
</div>
