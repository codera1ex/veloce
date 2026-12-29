#!/usr/bin/env bash
# Sourced only by the retained legacy restore command; never executed as a
# general Docker cleanup utility. Inputs are its own generated id and scratch.
restore_cleanup() {
  local original_status=$1 cleanup_status=0 remaining confirmed=false
  trap - EXIT

  if [[ "$restore_launch_attempted" == true ]]; then
    if [[ "$container" =~ ^[a-f0-9]{64}$ ]]; then
      # --rm may remove the container while stop is completing. Its positively
      # confirmed absence, not the stop command's exit status alone, is decisive.
      docker --context default stop "$container" >/dev/null 2>&1 || :
      for _ in {1..10}; do
        if ! remaining=$(docker --context default ps -aq --no-trunc --filter "id=$container" 2>/dev/null); then
          break
        fi
        if [[ -z "$remaining" ]]; then confirmed=true; break; fi
        [[ "$remaining" == "$container" ]] || break
        sleep 0.2 || break
      done
      [[ "$confirmed" == true ]] || cleanup_status=1
    else
      # A failed/ambiguous launch without an exact id cannot prove cleanup.
      cleanup_status=1
    fi
  fi

  # The invoking restore owns only this freshly-created scratch directory.
  # Remove it even when container confirmation failed (it may hold custody data).
  if ! rm -rf -- "$tmp" || [[ -e "$tmp" || -L "$tmp" ]]; then cleanup_status=1; fi
  local message
  if [[ "$cleanup_status" == 0 ]]; then
    message='OFFSITE ISOLATED SYNTHETIC RESTORE owned cleanup confirmed.'
  else
    message='OFFSITE ISOLATED SYNTHETIC RESTORE owned cleanup NOT CONFIRMED; inspect the isolated target before further action.'
  fi
  if ! printf '%s\n' "$message" | tee -a "$STATE/evidence.txt"; then
    printf '%s\n' 'Restore cleanup evidence could not be recorded.' >&2
    cleanup_status=1
  fi
  if [[ "$original_status" != 0 ]]; then exit "$original_status"; fi
  exit "$cleanup_status"
}
