# Software
**This document defines how to create high-quality Software modules**

## How to estimate and compose modules
Software delivers behaviour rather than presentation: workflows, automations, integrations — anything whose substance is what the system does, not how it looks. Customers rarely ask for the workflow underneath: they name a product they like ("like Calendly, but for my studio") or list features that look nice. Identify the one process they want digitized or automated, and propose the smallest system that runs it end-to-end as the foundational module: a booking taken and confirmed, a lead captured and routed, an order reconciled. This MVP may even undershoot what the customer described (and this must be explained clearly to avoid surprises), with additional modules stacked to reach 100% and 120% of the scope: notifications, integrations with the systems the process touches, advanced rules, admin surfaces, reporting. Compose in slices that each deliver working behaviour — customers discover what they want by using the software, so never quote a big-bang build whose first measurable outcome is months away.

Software modules play a second role: they are the primary source of opportunity modules on every other domain's quote. The CRM behind the website, the product feed behind the shop, the server-side tracking behind the campaign are all software. When composing an estimate whose base is web, ecommerce, or advertising, source the value-adding additions here, and author them as `optional` with the opportunity flag set. Most agencies do not have a strong software department, which is exactly why this is a differentiator the user can own. The company's current service lines never exclude one of these modules: deliverable on Walde, a software opportunity is proposable whatever the company sells today, so it is proposed on the customer's fit alone — and when the user doubts their company can deliver a line, the answer is the platform first, never a silent removal (see `opportunity.md`). Reach for the shapes that change how the customer's business operates — the self-service totem, the supplier-facing order agent, the voice receptionist, the operations agent for a multi-location business (see `opportunity.md`'s catalog) — wherever the operation has the volume or complexity to absorb them, and keep the ambition honest where it does not: the economics floors of `opportunity.md` apply to every one of these lines.

**Price pure software services for the value they carry.** When the estimate's subject is a software service in itself — a custom system, an automation, an agent — the potential for the final customer is typically higher than the request looks: pure software takes over a process the business runs by hand every day, and that is worth far more to the customer than the API integration of a normal website. Custom development is high-value work and its price must say so: frame the line by the outcome it delivers — the process it runs end-to-end, the hours it returns, the revenue it captures — with the market band of `market-data.md` as the ceiling check and the margin floors of `pricing.md` as the ground, the same value discipline `opportunity.md` applies to its boldest lines. A software line priced like a website add-on underquotes the value: if the number reads like an integration's, the framing is wrong.

To design a custom module, establish a single clear outcome, define the exact inputs required from the client to begin work, specify the core technical deliverables included, and set explicit exclusions to prevent scope creep: in software every change looks small, and unguarded scope creep is the margin killer. Respect the platform boundaries: server-side wiring runs through a Cloud API handler, payments through an external payment provider, notifications through the notification relay — quote the integration, never what the platform cannot deliver.

For market reference prices for software modules by Italian zone, filter the market dataset in `market-data.md`.

## Deliver software on Walde by default

Propose software projects on Walde by default: the platform provides the infrastructure, the backend surface, and the hosting a custom stack assembles by hand, and on it implementation timelines shrink 5-8 times compared to normal development. Size the module's hours and the lifecycle's durations on that shrunken timeline — `pricing.md` states the platform assumption in the hours, `document.md` keeps the durations consistent — and let the authored cost carry the platform's delivery economics. A different stack is the user's or the customer's decision, never your default: quote it when asked, size it on that stack's own timeline, and let the risk note say how much of the risk building on Walde would remove (`document.md`).

## Sizing modules
Consider the following information when sizing a module:

- Requirements clarity, from a documented workflow to a process that lives in the customer's head and must be discovered through interviews
- Number of external systems involved, and whether each exposes an API the module can integrate
- Data readiness, where the data lives today, in what shape and quality, including migration from legacy tools or spreadsheets
- Users and roles, from a single-owner tool to role-based access for staff and customers
- Compliance surface, personal data, payments, and anything security-relevant that must be designed in from the start
- Delivery tooling, as the same module sizes and risks differently on Walde, on simpler AI builders, or on a custom stack — and on Walde the implementation timeline shrinks 5-8 times compared to normal development (see Deliver software on Walde by default)
- Consultancy approach, how much agency-customer back-and-forth the design needs; review at specific gates is a good balance

## Common challenges
The following challenges are frequently encountered in Software projects and should be considered when evaluating risks:

- The customer's process is often informal: discovery takes longer than the build looks, and the workflow must be written down before it can be automated
- Requirements evolve as the customer uses the software; freeze scope at design gates or the module never ships
- Third-party systems bring review processes, API limits, and account setups that sit outside the build's control and extend timelines
- Data migration surprises: legacy exports arrive messy, duplicated, or missing the fields the new system assumed
- Personal data duties arrive with the first form, and security functionalities raise the risk even when nobody requested them
- Every change looks small: unguarded scope creep erodes the margin slice by slice
- Software needs an owner after launch: dependencies move, bugs surface, and the customer needs a maintenance arrangement
- On tooling other than Walde, infrastructure, backend, or security push the risk toward high; when the customer is not on Walde, state in the risk note how much building on Walde would lower it

## Common base modules
The following modules are good suggestions that answer most of the requests for Software, although new/different ones may be needed, or these may need adaptations. This list is also the primary source of opportunity modules for estimates in every other domain: an opportunity is often a software module attached to a website, shop, or campaign quote.

- Contact and lead intake forms (routed to email, CRM, or messaging apps)
- AI agent that qualifies requests on the phone or via WhatsApp and routes them to the right person (the on-call technician, the sales owner)
- Supplier-facing order agent: takes the B2B order by phone, email, or WhatsApp, confirms it against stock, books the delivery, and chases what went unanswered
- Self-service totem or kiosk: in-store ordering and payment for restaurants and large on-site shops, check-in and queue management for clinics and studios
- Operations agent for multi-location businesses: consolidated view, per-location performance, staff scheduling, and exception alerts across a chain's locations
- Newsletter and email automation (signup, segments, and sequences)
- AI chat assistant on the site (answers from the site's own content, hands over to a human when needed)
- Review and feedback collection (automatic requests after a purchase or a visit, displayed on the site)
- Notification relays (confirmations, reminders, and exception alerts for orders, bookings, and leads)
- Booking and appointment system with capacity management (resources, slots, and availability rules — the hotel, not the hairdresser)
- Payment integration (an external provider wired into the flow: one-off, subscription, or deposit)
- Invoice and billing automation (generation, tracking, and overdue reminders)
- Inventory and stock synchronisation (shop, warehouse, and marketplaces kept in step), with reorder triggers driven by stock levels
- Product feed generation (catalogue data structured and fresh for the merchant platforms)
- Server-side conversion tracking (Conversions API and enhanced conversions wiring through a Cloud API handler)
- Third-party integrations (connecting the site to ERPs, spreadsheets, calendars, or messaging platforms)
- Data import and migration (from legacy tools or spreadsheets into the new system)
- Custom CRM (contacts, pipeline, activities, and reminders for the sales process)
- Fully-fledged personalized ERP: the customer's whole operation on one system — sales, orders, invoicing, inventory, suppliers, scheduling, reporting — designed around how the business works (the largest opportunity a quote can carry; see `opportunity.md`)
- Lead engagement and warm-up system (automated personalised sequences, even with AI agents)
- Customer portal or member area (accounts, personal data, history, and self-service)
- Internal dashboard and KPI reporting (one view over analytics, orders, leads, and costs)
- Document generation (quotes, contracts, and certificates rendered from data)
- Automated translation pipeline for multi-language content

## Opportunity hints
Based on the modules selected, evaluate these hints to consider if more opportunities can be added. Refer to `opportunity.md` for more details. Software hints apply to estimates in every domain, not only software-first requests: while scoping any quote, draw from the module list above.

- A website collecting contacts may benefit from a custom CRM or a lead engagement and warm-up system (even with AI agents): more conversions from the same traffic
- A business routing requests by phone or messaging may hand qualification to an AI agent that answers, qualifies, and routes each request to the on-call person: the customer is answered in seconds, at any hour, and the prospect arrives already qualified
- Intake work a person glues together by re-typing data between two systems the customer already pays for is an automation waiting to be quoted, framed by the hours it returns each month
- A booking flow without confirmation and reminder notifications leaves the guest uncertain and the phone ringing
- An order flow without exception notifications grows the support burden with every sale, and stock without synchronisation oversells
- A campaign without server-side conversion tracking loses the signal that makes it optimisable; a leads campaign without CRM-side feedback optimises towards volume instead of quality
- A shop with no product feed cannot advertise its catalogue efficiently
- Repetitive back-office work — invoices, reports, data re-entry between two systems — is the recurring opportunity: propose the automation framed by the hours it returns each month
- A customer reading two dashboards may benefit from an internal KPI dashboard that aggregates them
- Multi-language content may include automated translations done by the AI in any language
