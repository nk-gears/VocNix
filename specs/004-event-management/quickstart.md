# Quickstart: Event Management

## Prerequisites

- `002-platform-foundation-auth`, `001-org-management`, `003-tenant-onboarding` already set up.
- A Tenant Admin account with an existing organization.

## Setup

```bash
cd api
npx supabase db push   # applies this feature's migration (signup_event RPC, if added)
npm run dev

cd ../web
npm run dev
```

Log in as a Tenant Admin; the sidebar now includes "Events" and "Create Event."

## Validation scenarios

1. **Create event with languages (User Story 1, SC-001, SC-002)**
   - Create an event with a title, date/time, and 2 target languages; confirm it appears in the
     events list as Upcoming with `languageCount: 2`.
   - On a Basic-plan org already at its 1-active-event limit, attempt to create another; confirm
     `403 PLAN_LIMIT_EXCEEDED`.
   - Attempt to select more target languages than the plan's per-event limit; confirm
     rejection.
   - Attempt creation with zero target languages; confirm rejection (FR-004).

2. **View events list (User Story 2, SC-003, SC-004)**
   - Confirm upcoming/live/ended events all appear together with correct status labels.
   - Filter by a status; confirm only matching events show.
   - Confirm a second organization's events never appear in this organization's list.

3. **End an event (User Story 3, SC-005)**
   - End a live/upcoming event; confirm its status becomes Ended and its rooms become inactive.
   - End it again; confirm a clear no-op (`noop: true`), not an error.

4. **Translator-restriction toggle (User Story 4)**
   - Create an event with "only assigned translator can broadcast" enabled; confirm the event
     detail reflects `onlyAssignedTranslatorCanBroadcast: true`. Full enforcement is verified
     once `M6` exists, not here.

5. **Read-only/suspended gating (FR-010)**
   - On a read-only (lapsed-trial) or suspended organization, attempt to create or end an
     event; confirm rejection with the status-appropriate message from `003-tenant-onboarding`.

See `contracts/events-api.md` for exact request/response shapes and `data-model.md` for the
room-creation and status-transition rules.
