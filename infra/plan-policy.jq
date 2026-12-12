# The import path must never make a remote resource change. Normal applies
# can create or update but must not delete, replace or forget anything.
.complete == true and .errored == false and
((.deferred_changes // []) | length == 0) and
((.action_invocations // []) | length == 0) and
all(.resource_changes[];
  if .mode == "data" then
    (.change.actions == ["read"] or .change.actions == ["no-op"])
  else
    .mode == "managed" and
    (.change.actions == ["no-op"] or
      ($operation == "apply" and (.change.actions == ["create"] or .change.actions == ["update"])))
  end
) and
(if $operation == "import" then
  any(.resource_changes[]; .mode == "managed" and .change.importing != null)
else
  $operation == "apply" and all(.resource_changes[]; .change.importing == null)
end)
