# Google advertising
**This document defines how to create high-quality Google Advertising modules**

## How to estimate and compose modules
Google advertising is built on measurement before campaigns, always. The foundational module is never the campaign: it is sitewide tagging with enhanced conversions — the first-party data (hashed email and phone from the conversion) that recovers the conversions the cookie loses and feeds the bidding system. Enhanced conversions for web and for leads merged into a single setting in 2026, and uploads that used to ride the Google Ads API now ride the Data Manager API: quote the unified setup, verified with the account's diagnostics report, and in the EEA and UK put Consent Mode in the foundation rather than the retrofits. The GA4 property is the measurement spine — which queries landed, which journeys converted, what audiences the campaigns can use — so quote GA4 setup or repair beside the conversion tracking: one without the other answers half the customer's questions.

On that foundation, compose the campaigns the goal actually needs. Search is the durable shape: tightly themed ad groups, exact and phrase match carrying the known converters, broad match reserved for the budget that can supervise it, and a negative keyword list that grows every month from the search terms report. Match types are guardrails, not goals — relevance and Quality Score decide the click price — so quote the landing page and conversion path review beside the campaign builds, as page relevance is half of that price. Performance Max serves scale, and it needs the same conversion goal as the rest of the account, an accurate Merchant Center feed for retail, audience signals (past purchasers, high-value segments) as hints, and all asset slots filled (headlines, descriptions, images, video — video can be generated where the customer has none). It needs real conversion volume to perform, roughly fifty conversions a month per campaign as the working floor: quote PMax where the account's data supports it, and say so where it does not. Shopping runs on the feed: Merchant Center approval, GTINs where they exist (retailers who add correct GTINs see materially higher clickthrough), prices and availability that match the site exactly, and titles structured the way people search — the feed module in the ecommerce guide is the prerequisite, and the shopping campaign is its audience.

Quote the structure build and the ongoing optimisation as separate modules: the second is where the monthly retainer earns, reporting cost per result and conversion value, never impressions, and evaluating on complete data once the attribution lag settles. Keep measurement that serves one service line inside that line's module — call tracking for the campaigns rides with the campaign and landing-page module, or the management retainer — rather than standing as a module of its own; only sitewide measurement that everything shares is the foundation.

For market reference prices for search and shopping campaigns by Italian zone, filter the market dataset in `market-data.md`.

## Sizing modules
Consider the following information when sizing a module:

- Conversion volume the account can realistically generate, as a campaign needs roughly fifty conversions a month to learn
- Measurement readiness, whether tagging, enhanced conversions, and Consent Mode already exist and verify
- Feed readiness for Shopping and PMax, as the ecommerce feed module is the prerequisite
- Ad budget the customer can sustain, as PMax and broad match only perform under budgets that can supervise them
- Creative asset readiness, as headlines, descriptions, images, and video must fill every asset slot

## Common challenges
The following challenges are frequently encountered in Google Advertising projects and should be considered when evaluating risks:

- Customer data terms must be accepted in the account before enhanced conversions activate; the acceptance step and the customer's account setup sit outside the build's control
- Historical GA4 data cannot be repaired retroactively; the earlier the property is correct, the more the account learns
- Conversions arrive with lag, a week's delay is common, so data evaluated too early misleads both the agency and the customer
- A budget below the conversion-volume floor means the campaign cannot learn, delaying results the customer expects sooner
- The customer may not have a good idea on the cost, budget, or time/duration requirements
- Judging the optimisation retainer inside the first four weeks measures the learning phase, not the work

## Common base modules
The following modules are good suggestions that answer most of the requests for Google Advertising, although new/different ones may be needed, or these may need adaptations.

- Conversion tracking with enhanced conversions (verified with the account's diagnostics report)
- GA4 property setup or repair
- Search campaign build (themed ad groups, match types as guardrails, seed negatives)
- Shopping feed integration and campaign (requires the ecommerce feed module)
- Performance Max campaign (only where conversion volume supports the learning floor)
- Landing page and conversion path review
- Monthly optimisation retainer (negative-keyword hygiene, bidding, reporting on cost per result)

## Opportunity hints
Based on the modules selected, evaluate these hints to consider if more opportunities can be added. Refer to `opportunity.md` for more details.

- A shop running Shopping with no feed module quoted discovers the prerequisite inside the campaign budget
- Landing pages and analytics may benefit from a custom CRM or a lead engagement and warm-up system when lead generation is the goal
