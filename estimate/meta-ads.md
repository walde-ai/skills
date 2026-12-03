# Meta advertising
**This document defines how to create high-quality Meta Advertising modules**

## How to estimate and compose modules
Meta advertising is built on redundant measurement. The sanctioned shape has two halves: the Meta Pixel fires from the browser, and the Conversions API sends the same events from the server, so the events a browser loses (network failures, blocking, iOS consent) still arrive. On Walde the server half runs through a Cloud API handler, the platform's sanctioned integration pattern. Both halves must carry the same event name and the same event id so Meta deduplicates them, and the 48-hour deduplication window is the number the setup is verified against. Quote the two halves and their verification as the foundational module: a properly verified setup shows browser and server events both arriving, a deduplication rate in the high nineties, an Event Match Quality above 7.0 on the key events (lifted by sending hashed email, phone, and name in the server payload), and reported purchases within roughly five percent of the shop's orders. An unaudited setup is technically live and practically broken.

On that foundation, compose the campaigns following the funnel: prospecting campaigns to cold audiences, retargeting to warm (site visitors, engaged, cart abandoners), and where volume supports it a broad campaign the delivery system optimises. One objective per campaign, the conversion goal the business actually earns money on, ad sets split by audience rather than by creative whim: over-fragmentation starves every campaign's learning, so consolidate and differentiate inside asset groups. Creative is the lever that outspends targeting: hooks in the first seconds, native-feeling video, statics that carry one idea, and enough variations to let delivery find winners. Quote creative production as ongoing scope, because a campaign eats creative monthly and the account that stops feeding it decays quietly. A campaign needs roughly fifty conversion events a month at the campaign level to exit learning: start with the objective's recommended bidding and a budget the conversion volume can learn on, scale budgets gradually (large jumps re-enter learning), and report on cost per result and return, not on reach. The ad promises and the page confirms — message match, one action per page, load fast, prefill what the campaign already knows — so quote the landing page or the alignment pass whenever the quote includes campaign builds.

For market reference prices for campaign and social management by Italian zone, filter the market dataset in `market-data.md`.

## Sizing modules
Consider the following information when sizing a module:

- Conversion volume the campaign can realistically generate, as roughly fifty events a month are needed to exit learning
- Consent stance of the customer's jurisdiction, as consent gating must precede pixel firing where the law demands it
- Creative readiness and production capacity, as hooks, video, statics, and the cadence to refresh them decide performance more than targeting
- Landing page readiness, whether pages exist that match what the campaign will promise
- Audience assets, existing site traffic and customer lists to build prospecting and retargeting from

## Common challenges
The following challenges are frequently encountered in Meta Advertising projects and should be considered when evaluating risks:

- Consent gating must precede firing where the jurisdiction demands it; the customer's consent stance must be confirmed first, and platform account actions may take long if the customer is not tech-savvy
- Deduplication ids must match between browser and server events, or the conversions are counted twice or lost
- A budget below the learning threshold delays results the customer expects sooner
- Creative performance decays over weeks; a campaign set up with no refresh cadence decays quietly
- Audience windows decay as the site's traffic mix changes, and need periodic review
- Ad-to-page message match drives cost per result as much as the campaign settings do

## Common base modules
The following modules are good suggestions that answer most of the requests for Meta Advertising, although new/different ones may be needed, or these may need adaptations.

- Pixel base installation (consent-gated where the jurisdiction demands it)
- Conversions API relay handler (same event name and id as the pixel, verified against the deduplication rate)
- Campaign build, sales or leads (one objective per campaign, structured by funnel stage)
- Retargeting audience setup (site visitors, engaged, cart abandoners)
- Creative pack production (typically monthly, refreshed before the winners tire)
- Monthly campaign management (testing discipline that compounds across months)
- Landing page alignment pass (message match, one action per page)

## Opportunity hints
Based on the modules selected, evaluate these hints to consider if more opportunities can be added. Refer to `opportunity.md` for more details.

- A pixel installed with no server half quietly loses the consent-blocked events the optimisation depends on
- A campaign quote with no creative cadence is set up to decay in week six
- A leads campaign with no CRM-side conversion feedback optimises towards volume instead of quality: a custom CRM or lead engagement system closes the loop
