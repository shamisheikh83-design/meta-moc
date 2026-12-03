# Visits permissions, filter persistence, and salesman labels

## Plan
- Enforce `visit.create` before opening either visit-recording flow, and enforce `visit.delete` both when rendering and when handling History deletion.
- Keep the selected salesman IDs in the Visits parent so switching app tabs does not reset them; preserve existing initial all-selected behavior.
- Show the recorded salesman in Dashboard recent visits and Shops visit summaries, while retaining per-visit salesman names in visit-date details and History.
- Add focused permission tests, run existing Visits and access-control tests, and verify the preview build and the affected user flows.

## Technical details
- Reuse the existing `allowed()` permission helper and shared Visits state; do not change the data model or access roles.
- History deletion must also re-check permission in its callback so hidden controls are not the only guard.
