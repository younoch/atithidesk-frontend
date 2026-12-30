# COORDINATION.md: Frontend and Backend Log

Temporary working file for coordination between the frontend and backend repositories. Keep identical copies in both repositories once both exist. This log is not an API contract; the owning backend documentation and OpenAPI specification define delivered behavior.

## Rules

1. **Identical copies.** Copy every change to the counterpart repository in the same working session. Check the copies with `diff` when both repositories are available.
2. **Closed rows are removed.** Add rows and update statuses. Remove a row once it is `done`, `declined` or `superseded` and its substance lives in the owning project documentation. Open and accepted rows stay. Never renumber or reorder; IDs only go up (next: F→B-42, B→F-57).
3. **IDs.** `B→F-nn` means backend to frontend; `F→B-nn` means frontend to backend.
4. **Types.** *Request/Demand* means the receiver should do it. *Recommendation* may be declined with a reason. *Question* needs an answer. *Notice* announces a change.
5. **Status.** `open` → `accepted` → `done`; or `declined` (reason in Note), `superseded` (say by which ID). The receiver sets the status; the sender may reopen.
6. **Contract changes.** The backend updates its progress documentation first, then adds a Notice here. The frontend never builds on a Notice alone.
7. **Done means moved.** When a row is done and its substance lives in the owning project's documentation, mark it `done`, put the reference in Ref, and remove it with the next edit.
8. **Owner decisions.** Product and scope decisions belong in the owning project's documentation, not in this log.

## Backend → Frontend

| ID | Date | Type | Item | Status | Ref / Note |
| --- | --- | --- | --- | --- | --- |

## Frontend → Backend

| ID | Date | Type | Item | Status | Ref / Note |
| --- | --- | --- | --- | --- | --- |
