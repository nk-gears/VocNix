# VocNix — Product & Technical Specification

**Real-Time Audio Translation Platform**
Version 1.0 — June 2026
Drafted by: Nirmal Kumar (through AI assistant)

> This document merges the original Product Proposal with the follow-up technical notes (tech stack, entities, roles) into a single reference spec.

---

## 1. What Is VocNix?

VocNix is a subscription-based platform that enables organizations to stream live human-interpreted audio to their audience in real time — through a simple browser link, with no app installation required.

A human translator speaks into their device microphone. Their voice is streamed instantly to any number of listeners who open a shared link on their phone or computer. The listener taps Play and hears the translation in their chosen language.

---

## 2. The Problem

Organizations running multilingual events — churches, conferences, NGOs, retreats — currently face two options:

- **Rent physical interpretation equipment** (receivers, headsets, transmitters) — expensive ($5–15 per listener per day), requires setup, and is unavailable for smaller venues.
- **Use no interpretation at all** — excluding non-native speakers from full participation.

There is no affordable, zero-hardware solution that a non-technical organizer can set up in minutes.

---

## 3. The Solution

VocNix provides:

- A **dashboard** where an organization creates and manages translation events
- A **translator link** — shared privately with the human interpreter for each language
- An **audience link** — shared publicly with attendees to listen in their chosen language

The entire setup takes under five minutes. No hardware. No app. No technical expertise needed.

---

## 4. Target Customers

| Segment | Example | Typical Need |
| --- | --- | --- |
| Religious organizations | Churches, mosques, temples with multilingual congregations | Weekly services in 2–3 languages |
| Conference organizers | Professional conferences with international attendees | 1–2 day events with multiple sessions |
| NGOs & non-profits | Aid organizations, community groups | Occasional multilingual events |
| Corporate teams | Companies with global offices | Training sessions, all-hands meetings |
| Government & public bodies | Municipal councils, public hearings | Mandated accessibility requirements |

---

## 5. How It Works — User Journey

### For the Organization Admin

1. Signs up for a VocNix account (3-day free trial, no credit card required)
2. Creates an event — enters name, date, location, and selects translation languages
3. Receives two types of links per language:
   - **Translator Link** — private, password protected
   - **Audience Link** — public, safe to share on WhatsApp, email, or print as QR code
4. Shares links with the relevant people before the event
5. Monitors live listener count and translation minutes from the dashboard

### For the Translator

1. Opens their Translator Link on any device with a microphone
2. Enters their unique password for that language and event
3. Presses **Start Translating** — their voice streams live to all listeners
4. Can **Pause** (mutes their audio without disconnecting — listeners hear silence) and **Resume** at any time
5. Sees a live count of how many people are listening

### For the Audience

1. Opens the Audience Link (received via WhatsApp, email, printed QR code, etc.)
2. Selects their preferred language on the page
3. Taps **Play** — immediately hears the live translation
4. No sign-up, no download, no account needed

---

## 6. Subscription Plans

### Basic — $29/month

- 1 active event at a time
- 1 translation language per event
- 120 translation minutes per month
- Unlimited listeners
- 30-day event history
- Email support

### Pro — $89/month

- 5 active events simultaneously
- Up to 5 translation languages per event
- 600 translation minutes per month
- Unlimited listeners
- 12-month event history
- Priority email support
- Custom organization logo on pages

### Enterprise — Contact Sales

- Unlimited events and languages
- Unlimited translation minutes
- White-label branding
- Dedicated support with SLA
- Custom contract and pricing

### Trial

- All new accounts receive a **3-day free trial** on the Basic plan
- No credit card required to start the trial
- Credit card required to continue after the trial period ends
- Account becomes read-only (no new events) if no subscription is taken after trial

---

## 7. Roles & Responsibilities

Two views of the role model exist in source material: a **business/product view** (§7.1, from the proposal) and an **implementation-oriented entity view** (§7.2, from the technical notes). They describe largely the same actors; differences are called out explicitly since they are open items to reconcile.

### 7.1 Product View

**Super Admin (Platform Owner)**
- Views all organizations on the platform
- Monitors overall usage and active events across the platform
- Manages billing and subscription status for each organization
- Can suspend, reactivate, or manually change any organization's plan
- Can extend a trial period for specific organizations
- Has visibility into monthly recurring revenue and usage trends

**Tenant Admin (Organization)**
- Registers and manages the organization's account
- Creates and manages events
- Generates and distributes translator and audience links
- Resets translator passwords if needed
- Views usage dashboard — minutes consumed, events run, active listeners
- Manages subscription and billing details

**Translator**
- Receives a private link with a password (shared by the Tenant Admin)
- Accesses the translation page via that password — no account needed
- Starts, pauses, and resumes audio translation during the event
- Cannot access any other part of the platform

**Audience / Listener**
- Receives a public audience link (no password, no account required)
- Selects language and listens to live translation
- Cannot interact or broadcast — listen-only access

### 7.2 Technical/Entity View (from implementation notes)

- **Users**
  - **Super Admin** — Onboards new organizations (orgs, colleges, offices)
  - **Organization Admin** — Manages users of type "Event Admin" and "Translator"
  - **Event Co-ordinator/Admin** — Manages events:
    - Event Title, Event Date, Event Time
    - Generates Audience Link + QR code
    - Generates Translator Link (e.g. `http://link.com/?room=tamil`)
    - Assigns Translator (an email is sent to the translator)
    - Toggle: "Only Logged in Translator can Translate" (Yes/No)
    - Public link for Audience
  - **Event Translators**
    - Log in to a virtual room
    - Start Broadcasting
    - Pause Broadcasting (no audio sent to audience)
    - End Broadcasting
    - *Additional/future features:* Record Event, Pause Recording, Recording Completed → MP3 final file
  - **Participants/Audience**
    - Opens the link, sees available languages
    - Selects a language
    - Clicks Listen, with a Stop Audio option

> **Note:** The technical notes introduce an "Event Co-ordinator/Admin" role and per-translator login/assignment (with email invite + optional "only assigned translator can broadcast" restriction) that is more granular than the proposal's Tenant Admin/Translator split. This should be reconciled during design: e.g. is "Event Co-ordinator" a permission scoped under Tenant Admin, or a distinct role? The recording feature is explicitly out of scope for V1 (see §10) but is listed as a desired *future* addition for translators.

---

## 8. Key Features

### Event Management

- Create events with name, date, and location
- Add multiple translation languages to a single event
- View all events (upcoming, live, past) in one list
- End an event from the dashboard (stops all active rooms)

### Link Management

- Each language gets a unique, securely encoded translator link and audience link
- Audience links can be displayed as QR codes for easy in-venue sharing
- Translator passwords can be reset per language without affecting the audience link
- Links are safely encoded — room names and organization details are not visible in the URL

### Translator Controls

- Password-protected page — only the right person can broadcast
- Pause and Resume button — pausing mutes the audio without dropping the connection
- Live listener count displayed on screen
- Active session timer showing minutes translated

### Usage Dashboard (Tenant Admin)

- Minutes used this month vs. plan limit (visual progress bar)
- Number of active events right now vs. plan limit
- History of past events with minutes consumed per event
- Warning alert when 90% of monthly minutes are used
- Translation is automatically stopped if the monthly limit is reached, with a notification

### Billing & Subscription

- View current plan and renewal date
- Upgrade or downgrade plan at any time
- Download past invoices
- Cancel subscription (account remains active until end of billing period)

### Super Admin Overview

- List of all organizations with plan, status, and usage
- Ability to impersonate a Tenant Admin for support purposes
- Platform-wide usage summary (total minutes served, active rooms right now)
- Revenue summary (monthly recurring revenue, new signups, cancellations)

---

## 9. Link Security Model

| Link Type | Who Uses It | How It's Protected |
| --- | --- | --- |
| **Audience Link** | Listeners (public) | Safely encoded — no sensitive info visible; anyone with the link can listen (by design) |
| **Translator Link** | Human interpreters (private) | Safely encoded + requires a password to access the broadcast page |

- Audience links are designed to be freely shared — on social media, WhatsApp, printed flyers, QR codes
- Translator links should only be shared directly with the assigned interpreter
- All links have an expiry tied to the event date (+ 24 hours grace period)
- Links can be regenerated by the Tenant Admin at any time, immediately invalidating previous links

> Implementation notes add an optional per-event toggle — "Only Logged in Translator can Translate" — implying translator links may optionally require an authenticated/assigned translator account rather than (or in addition to) a shared password. Reconcile with the password-only model above.

---

## 10. What Is NOT Included (Out of Scope for V1)

- AI or machine translation — VocNix uses human translators only
- Video streaming — audio only
- Recording or playback of translated sessions *(see §7.2 — flagged as a possible future translator feature)*
- Audience chat or Q&A features
- Translator-to-translator handover (relay interpretation)
- Mobile apps (iOS/Android) — browser only
- SMS or phone dial-in access

These may be considered for future versions based on customer demand.

---

## 11. Success Metrics

| Metric | Target (Month 12) |
| --- | --- |
| Paying customers | 250 |
| Monthly Recurring Revenue | $9,500 |
| Average minutes used per customer/month | 80 min |
| Trial-to-paid conversion rate | 30% |
| Monthly churn rate | < 3% |
| Support tickets per customer/month | < 0.5 |

---

## 12. Go-to-Market Summary

### Phase 1 — Private Beta (Months 1–2)

- Onboard 5–10 pilot organizations (churches, NGOs, small conferences)
- Offer free access in exchange for feedback and a testimonial
- Validate that the onboarding flow and pricing resonate with real users

### Phase 2 — Public Launch (Month 3)

- Launch publicly with a simple marketing website (features, pricing, sign-up)
- Announce via social media, relevant online communities (church tech groups, conference planning forums), and direct email outreach to target organizations
- Goal: 30–50 sign-ups in launch week

### Phase 3 — Steady Growth (Months 4–12)

- Referral program for existing customers (one free month for each referral)
- Partnership with church AV consultants and event tech providers (referral commission)
- Content marketing targeting search terms like "live interpretation without equipment" and "multilingual church service technology"
- Annual plan promotion (2 months free, equivalent to 20% discount)

---

## 13. Technology Stack (from implementation notes)

- **Backend:** Node.js
- **Frontend:** Vue.js
- **Database:** Supabase (Free tier)
- **Realtime audio transport:** WebRTC and WebSockets
- **Media/SFU platform:** LiveKit (self-hosted)

---

## 14. Open Decisions for Stakeholder Sign-Off

1. **Plan limits:** Are the proposed minute caps (120/month Basic, 600/month Pro) appropriate based on expected usage patterns of target customers?
2. **Overage policy:** Should translation hard-stop when the monthly limit is reached, or should overages be billed at a per-minute rate? (Hard stop is simpler; overage billing generates more revenue.)
3. **Listener link expiry:** Should audience links expire 24 hours after the event, or should they remain permanently valid? Should this be configurable per event?
4. **Trial credit card requirement:** Require a card upfront (higher friction, lower trial abuse) or after trial ends (more sign-ups, more churn risk)?
5. **Brand name confirmation:** VocNix is proposed — does this resonate with the target market and is the domain/trademark available?
6. **Role model reconciliation:** Is "Event Co-ordinator/Admin" a distinct role from "Tenant Admin," or a permission subset? (See §7.2.)
7. **Translator auth model:** Password-only per translator link, vs. an optional "logged-in translator" requirement per event? (See §9.)
8. **Recording feature:** Confirmed out of scope for V1 (§10), but noted as a desired near-term follow-up (§7.2) — should it be prioritized for V1.1?

---

*Document prepared: June 2026*
*Intended audience: Business Analyst, Product Owner, Stakeholders, Engineering*
*Source: "VocNix — Product Proposal.md" (product proposal + appended technical notes)*
