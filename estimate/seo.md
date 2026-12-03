# Search visibility (SEO)
**This document defines how to create high-quality SEO modules**

## How to estimate and compose modules
SEO on a statically hosted site starts from a technical foundation, and a static site starts ahead: prebuilt pages served from a CDN mean fast responses, stable markup, and no rendering lottery for crawlers. The foundational module is the technical audit and remediation, and its work is completeness, not rescue: a sitemap that reflects the real page inventory (generated from the content model, excluding what must stay out), robots rules that point to it, canonical tags on every page, and title and description templates per page type with the brand suffix kept short enough not to truncate. One bad template default reproduces across hundreds of pages, so the audit checks the template, not one example URL. Core Web Vitals are the performance chapter of SEO: the same thresholds the web guide quotes — LCP within 2.5 seconds, INP within 200 milliseconds, CLS under 0.1, at the 75th percentile — with images carrying explicit dimensions, modern formats, and fonts that do not shift layout. Quote the pass when the audit fails them.

On that foundation, compose the visibility work as structured data and content clusters. Structured data is JSON-LD generated from the content model and present in the served HTML, never client-injected after load: Organization and WebSite site-wide, Article or BlogPosting on editorial pages with a real `dateModified` from the content's own timestamps (never the build time), Product with Offer on shop pages, BreadcrumbList everywhere depth exists, FAQPage where the content genuinely answers questions, and the LocalBusiness subtype for local presence. Fewer complete types beat every type half-filled, and validation belongs in the build, because invalid markup is silently ignored. Pages win for topics, not keywords: a pillar page per theme, supporting pages that answer the sub-questions, and internal links that make the hierarchy legible to crawler and reader alike. The cluster plan maps onto the content model — a custom format per content type, its fields deciding the markup — so quote the content structure and the cluster plan together. Where the customer's market rewards it, quote the E-E-A-T work in the places it is checkable: named authors with profiles and stated expertise, honest about what is original, and content updated substantively on a cadence (a date bump with no change is a false signal that erodes trust). For a physical business, the Google Business Profile and the site's own LocalBusiness markup are one module, with NAP (name, address, phone) consistent between the profile and the site.

For market reference prices for SEO work by Italian zone, filter the market dataset in `market-data.md`.

## Sizing modules
Consider the following information when sizing a module:

- Page inventory size and template count, as template-level fixes propagate everywhere at the next build
- Content model state, whether the existing types carry the fields the markup and the clusters need
- Content production capacity, as clusters compound only on a publishing cadence
- Market competitiveness, how demanding the vertical is on authority and freshness
- Local presence, whether a physical business stands behind the site

## Common challenges
The following challenges are frequently encountered in SEO projects and should be considered when evaluating risks:

- Rankings follow relevance and patience: the first movements typically trail the publishing cadence by months, while the customer often expects sooner
- Markup must track the content model as it evolves; a format change can silently invalidate a type
- Third-party scripts the customer later adds can undo the Core Web Vitals gains
- Review responses and profile freshness are ongoing habits the customer must operate once the setup hands them over
- Content quality and originality are usually the customer's to supply; thin material limits every other module
- Reporting drifts without an agreed tracked cluster set, and a rank screenshot is not a report

## Common base modules
The following modules are good suggestions that answer most of the requests for SEO, although new/different ones may be needed, or these may need adaptations.

- Technical SEO audit and remediation (sitemap, robots, canonicals, title and description templates)
- Structured data implementation (JSON-LD from the content model, validated in the build)
- Content cluster plan and production (pillar pages with supporting pages, typically on a monthly cadence)
- Local SEO setup (Google Business Profile and site-side LocalBusiness markup as one module)
- Core Web Vitals pass (LCP 2.5s, INP 200ms, CLS 0.1 at the 75th percentile)
- Monthly reporting and iteration (movement on the tracked cluster set, wins, losses, and next month's work)

## Opportunity hints
Based on the modules selected, evaluate these hints to consider if more opportunities can be added. Refer to `opportunity.md` for more details.

- A content plan with no structured data beneath it stays invisible for the rich results it deserves
- A shop with Product markup missing competes against listings that carry it
- A local business with no profile discipline loses the map pack it could own
