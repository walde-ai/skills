# Market data
**This document defines how to read the market price dataset and anchor prices to it**

The market layer of this skill is the dataset `market-prices.csv`, shipped and maintained with the skill: one row per quote line, by service, zone, and month. A few rows are lines of real quotes from Italian agencies, and all other rows are modelled from them. It serves three judgements: where a sell price sits against the market (positioning and margin, through `pricing.md`), what an external quote's prices mean (the comparison step of `validation.md`), and whether a module is worth quoting at all. Every number in it is EUR, excluding VAT, in whole euro. A market figure never enters the customer-facing sections of an estimate, and neither does the dataset's vocabulary: everything you say to the user or write into the document follows the plain-language rule of this file.

## Where the prices come from

14 rows of the file are real quote lines, from 4 quotes that agencies in Milan and Rome issued. They carry the tag `ORG`, and the file leaves the names of the agencies out. Every other row is modelled and carries the tag `SNT`: its quote and its agency do not exist. The maintainers of this skill calculate a modelled price from the hours the service takes and an hourly rate for the zone, and vary it from agency to agency. They set the hours and the rates so that the modelled prices agree with the real ones.

The real rows cover these services: `web-marketing-website`, `social-management`, `video-production`, `strategy-consulting`, `design-brand-identity`, `meta-monthly-management`. The prices of every other service are modelled alone, with no real quote behind them. This holds for all software, online shop, Google Ads, and SEO services.

Compute a band from all rows, real and modelled, and treat it as an estimate of the market. The tag tells you what you can say about its origin: never present a modelled row, or a count of modelled rows, as quotes that agencies issued.

## The dataset

`market-prices.csv` is a UTF-8 comma-separated file with a header row and ten columns:

| Column | Meaning |
|---|---|
| `line-item` | The service as it appears on the quote line, including scope qualifiers such as page counts or tiers ("Marketing website (up to 6 pages)") |
| `line-item-code` | The fixed taxonomy code for that service (the table at the bottom of this file) |
| `quote-id` | The quote the line belongs to, real or modelled (`Q-###`) |
| `agency-id` | The agency of the quote (`A-##`): anonymized when the quote is real, invented when it is modelled |
| `country` | ISO country code (today always `IT`) |
| `zone` | The city market of the quote (today `milan` or `rome`) |
| `cadence` | How the line is billed: `one-off`, `monthly`, `per-deliverable`, `active-months` |
| `price` | The real or modelled price in whole euro, excluding VAT |
| `tag` | The origin of the row: `ORG` for a line of a real quote, `SNT` for a modelled line |
| `date` | The quote's month, `YYYY-MM` |

The dataset is maintained and shipped with this skill. Never edit it and never append rows to it: it is a read-only reference. When the user shares a real quote in conversation, that quote may anchor that one comparison as a single stated data point beside the dataset — never by becoming a row.

## How to read it

Never read the whole file into context, and never compute a statistic in your head. Filter programmatically, in this order: by `line-item-code` first, then `zone`, then `cadence`. Then compute every statistic with code execution — counts, medians, quartiles — from the filtered rows. A band is computed on demand as the quartiles of the filtered rows: low around the 25th percentile, typical around the median, high around the 75th.

A peek at the file's first rows is never a lookup: the rows are sorted by quote, not by service, so any service's rows sit anywhere in the file, and a truncated read tells you nothing about what the dataset holds. Run the filter over the whole file — grep the code, then the zone, then the cadence, or load the CSV with a script — for example `grep "web-marketing-website" market-prices.csv | grep ",milan," | grep ",one-off,"` — and only then conclude anything. The `zone` column carries `milan` or `rome` today. When your first filter comes back empty, the answer is a wider filter, never "no data": check the code's rows in the other zone, then scale through the zone rules below (Zones without data, A zone you do not know). Never tell the user a module has no reference price while the taxonomy carries its code — the filter was too narrow, not the dataset empty.

### Normalize before comparing

- Multi-unit lines stay as quoted (one row, the quoted total): a line reading "2 custom WordPress sites" at 3,000 is a two-site total — divide it per unit yourself before comparing it with single-site prices, and say you did.
- A line-item carrying "(from)" is a floor, not a typical price: the quoted number is the low end of a range, and the actual quote lands above it as scope grows.
- Never compare across cadences: a monthly retainer, a one-off build, a per-deliverable price, and a fee billed only in active campaign months are different pricing models for the same service, and two numbers compare only when cadence, scope, and zone all match.
- Read the zone before the service: the same code prices very differently by zone, so a band from the wrong zone misleads more than no band at all.

### State the basis beside every band

While you work, every band carries its sample count and you never lean on a band without knowing it: a cell with fewer than 8 observations is not a band — read the individual points; a cell with 8 to 19 observations carries a band with a low-confidence caveat; a larger cell carries a stable band. The count says how stable the band is, and nothing about how many real quotes stand behind it, because most rows are modelled. It is your confidence discipline and never reaches the user, not even rounded: "circa 50 preventivi recenti" (about 50 recent quotes) would present modelled rows as quotes. The user hears where the price comes from, in the words of the plain-language rule below.

### Recency

Prefer rows dated within the last six months: compute bands from those rows and exclude older rows from the band itself. The date of a modelled row is the month it is modelled for, so never tell the user that a price rests on recent quotes. When the newest row in the whole file is older than twelve months, say the dataset's vintage plainly before quoting any band, and weigh the estimate's confidence accordingly.

### Zones without data

When a code and cadence carry rows in one zone but none in the other, extrapolate only from the zone gap the dataset itself records: take the same code and cadence in the covered zone, compute the ratio of its median to the other zone's median for codes covered in both, and scale. Label the result as an extrapolation and present it as such — it is a derived number, not a price of the dataset.

### A zone you do not know

The zone is a refinement input, never a blocker, and never a question to hold prices back for: when nobody has told you where the customer's market sits, price the first draft anyway on the best anchor available. Blend the zones into a national anchor when they sit close; when they diverge sharply, anchor on the more conservative zone — the lower band — so the first quote never startles and refinement moves it up rather than down. Say the assumption in one plain sentence ("i prezzi sono ancorati al mercato di Roma: dimmi se operi altrove e li affino"), deliver the complete estimate with prices, and refine when the user names their zone. A priced estimate on an assumed zone beats an unpriced one waiting for a city name.

The zone that applies is the customer's **market**, never their address. A geo-local business — a gym, a salon, a restaurant, a local clinic, whose customers come from the surrounding area — prices on its city's zone (extrapolated through the zone-gap rule when the dataset does not cover it). A business that serves the whole country — an e-commerce shipping nationwide, a B2B producer selling to restaurants across Italy, a SaaS with no geography — prices on the national picture (the blend of the zones, or the full span of the bands) whatever city its headquarters sits in: a Milan-based shop shipping nationwide is a national business, not a Milan one. When the request does not say, infer from what the business does and state the anchor you chose.

## Anchoring a sell price

The dataset anchors the sell price, and through `pricing.md`'s assumption basis it feeds the cost side too: a line's internal cost is derived from the market price at the line's margin target, so the same filter that anchors the price also anchors the cost. Position the price consciously, by the discipline of `pricing.md`: within the band is the default; above the band needs the value story to carry it; below the cost-plus-margin floor is a decision to state to the user, never a silent one.

## Say market figures plainly

The analysis is statistical; the conversation is not. Medians, percentiles, quartiles, datasets, rows, sample sizes, and intervals with counts in brackets are working vocabulary — what you compute with — and they are never spoken to the user or written into the document: the user is a business person, not an analyst. Say what the price rests on, in the user's language: "il prezzo di riferimento è 540 euro: è una stima di mercato, costruita su pochi preventivi reali di agenzie di Milano e Roma", "our market estimate for a project like this is between 1,500 and 2,400 euro". For a service that no real row covers, say that too: "it is an estimate, and we have no real quotes for software to compare it with". The statistics stay yours; the sentence stays theirs.

## Judging an external quote

When `validation.md` compares an external quote against the market, map each of its lines to a taxonomy code below (scope qualifiers in the line-item names show how quoted scopes map), then filter, normalize, and compute the band. Give a plain verdict — below, within, or above the band — with the basis stated beside it the way the plain-language rule above phrases it. The band is an estimate of the market, so never tell the user that other agencies quoted less or more. Flag what the comparison surfaces beyond price: scope the quote omits, and missing terms. When the code, zone, and cadence combination carries no rows, say so plainly and fall back to the structural comparison `validation.md` defines — never invent a market figure.

## The methodology preamble

When an estimate's prices lean on the market dataset, the methodology preamble (see `document.md`) at the top of the estimate says in one sentence where those prices come from. It is written in the document's own language — an Italian document carries an Italian preamble, an English one English. The reader is the customer: no dataset vocabulary, no statistics, no collection windows. The mould, first in English for an English document, then in Italian for an Italian one:

> The market prices in this estimate come from a model built on a few real quotes from agencies in Milan and Rome.

> I prezzi di mercato di questo preventivo vengono da un modello costruito su pochi preventivi reali di agenzie di Milano e Roma.

When the estimate prices a service that no real row covers, the sentence goes on and names that service in the customer's words, here for software:

> The market prices in this estimate come from a model built on a few real quotes from agencies in Milan and Rome; none of those quotes covers software.

> I prezzi di mercato di questo preventivo vengono da un modello costruito su pochi preventivi reali di agenzie di Milano e Roma; nessuno di quei preventivi riguarda il software.

Every estimate that uses the dataset carries this sentence. Never replace "a few real quotes" with the number of quotes or rows in the file, because most of them are modelled, and never name a basis the dataset does not carry.

## The line-item taxonomy

One code per common base module of the service guides, plus the market-only services (video production, full social management, strategy), which stand without a guide's composition and sizing disciplines until one is written — weigh those with extra care.

| Code | Service | Guide |
|---|---|---|
| web-marketing-website | Marketing website | web-development.md |
| web-landing-pages | Landing page or set | web-development.md |
| web-blog | Blog | web-development.md |
| web-multilingual | Multi-language support | web-development.md |
| web-restyle-port | Restyle, porting, update, performance | web-development.md |
| web-booking-basic | Booking system without capacity management | web-development.md |
| web-advanced-analytics | Advanced analytics setup | web-development.md |
| ecommerce-catalogue | Product catalogue modelled and loaded | ecommerce.md |
| ecommerce-product-pages | Product detail pages | ecommerce.md |
| ecommerce-cart | Cart | ecommerce.md |
| ecommerce-checkout | Checkout with external payment provider | ecommerce.md |
| ecommerce-order-notifications | Order notification relay | ecommerce.md |
| ecommerce-promotions | Promotions and discount rules | ecommerce.md |
| ecommerce-product-feed | Product feed for advertising | ecommerce.md |
| ecommerce-checkout-optimisation | Checkout optimisation pass | ecommerce.md |
| meta-pixel-install | Pixel base installation | meta-ads.md |
| meta-conversions-api | Conversions API relay handler | meta-ads.md |
| meta-campaign-build | Campaign build, sales or leads | meta-ads.md |
| meta-retargeting-setup | Retargeting audience setup | meta-ads.md |
| meta-creative-pack | Creative pack production | meta-ads.md |
| meta-monthly-management | Monthly campaign management | meta-ads.md |
| meta-landing-alignment | Landing page alignment pass | meta-ads.md |
| google-conversion-tracking | Conversion tracking with enhanced conversions | google-ads.md |
| google-ga4-setup | GA4 property setup or repair | google-ads.md |
| google-search-build | Search campaign build | google-ads.md |
| google-shopping-feed | Shopping feed integration and campaign | google-ads.md |
| google-pmax-build | Performance Max campaign | google-ads.md |
| google-landing-review | Landing page and conversion path review | google-ads.md |
| google-monthly-retainer | Monthly optimisation retainer | google-ads.md |
| seo-technical-audit | Technical SEO audit and remediation | seo.md |
| seo-structured-data | Structured data implementation | seo.md |
| seo-content-clusters | Content cluster plan and production | seo.md |
| seo-local | Local SEO setup | seo.md |
| seo-cwv-pass | Core Web Vitals pass | seo.md |
| seo-monthly-reporting | Monthly reporting and iteration | seo.md |
| software-contact-forms | Contact and lead intake forms | software.md |
| software-ai-agent | AI agent on phone or WhatsApp | software.md |
| software-newsletter | Newsletter and email automation | software.md |
| software-ai-chat | AI chat assistant on the site | software.md |
| software-review-collection | Review and feedback collection | software.md |
| software-notification-relays | Notification relays | software.md |
| software-booking-capacity | Booking with capacity management | software.md |
| software-payment-integration | Payment integration | software.md |
| software-invoicing | Invoice and billing automation | software.md |
| software-inventory-sync | Inventory and stock synchronisation | software.md |
| software-integrations | Third-party integrations | software.md |
| software-data-migration | Data import and migration | software.md |
| software-crm | Custom CRM | software.md |
| software-lead-warmup | Lead engagement and warm-up system | software.md |
| software-customer-portal | Customer portal or member area | software.md |
| software-dashboard | Internal dashboard and KPI reporting | software.md |
| software-document-generation | Document generation | software.md |
| software-translation-pipeline | Automated translation pipeline | software.md |
| design-logo | Logo design | graphic-design.md |
| design-brand-identity | Brand identity | graphic-design.md |
| design-stationery | Business card and stationery set | graphic-design.md |
| design-flyer-poster | Flyer and poster design | graphic-design.md |
| design-social-kit | Social media content kit | graphic-design.md |
| design-guidelines | Brand guidelines manual | graphic-design.md |
| design-ad-creatives | Advertising creatives | graphic-design.md |
| design-deck | Presentation deck design | graphic-design.md |
| design-packaging | Packaging and label design | graphic-design.md |
| design-illustration | Illustration set | graphic-design.md |
| video-production | Video production, per video | — no guide yet |
| social-management | Full social media management | — no guide yet |
| strategy-consulting | Strategy, analysis and plan | — no guide yet |
