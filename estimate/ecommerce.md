# Ecommerce
**This document defines how to create high-quality Ecommerce modules**

## How to estimate and compose modules
Ecommerce is built around the catalogue. How products are modelled, which variants exist, and which attributes each carries decides everything downstream: the product pages, the filters, the feed, the checkout itself. Identify the catalogue as the foundational module and quote it as explicit scope: the customer who cannot describe their variants cannot be quoted a checkout against them, so freeze variants and attributes at a design gateway. On top of the catalogue, compose the minimum viable shop that can take an order end-to-end: product detail pages, cart, checkout with an external payment provider, and the order notification set. Additional modules then stack to reach 100% of the scope and beyond: promotions and discount rules, product feed generation for advertising, and a checkout optimisation pass once real order volume exists.

The product page is where the sale is decided: gallery, variant selection, price, availability, shipping expectations, and returns, with consistency between what a listing promises and what the page states — this is a hard requirement on every advertising surface, and it is where commerce and advertising quotes meet. The checkout is where the quote's worth is decided: the dominant fixable abandonment reasons are extra costs revealed too late, forced account creation, and a process too long or complicated. Quote against them — show shipping cost and delivery dates early, keep guest checkout the default path with account creation offered after the order, cut the form to what fulfilment needs (a good flow runs to roughly a dozen form elements, where the average store asks for twenty-plus), keep the order summary visible throughout, and offer the wallet payments the market expects beside the card form. Payments always run through an external payment provider, integrated through a Cloud API handler, never a platform-native payment system: the provider's fees are the customer's relationship, and the quote covers the integration and the checkout flow around it. Every order confirmation, shipping update, and exception message rides the notification relay: quote the notification set explicitly, because the customer judges the shop by the silence or noise after payment.

To design a custom module, scope the rules the customer actually operates. A promotions engine quoted but unused is cost without value: quote the two or three rule shapes the shop really runs. The product feed is the bridge to every shopping surface: the catalogue's data, structured and fresh, feeding the merchant platforms, with availability and price matching the site exactly or the listings disapprove.

Currently, the best approach for e-commerce is the following. Consider that when defining modules:
- Shopify for B2C
- WooCommerce or Magento for B2B
- Walde as external integration to either WooCommerce or Shopify


For market reference prices for shop modules by Italian zone, filter the market dataset in `market-data.md`.

## Sizing modules
Consider the following information when sizing a module:

- Catalogue size and complexity, number of products, variants, and attributes, as the structure changes the effort of everything downstream
- Content readiness, product copy and photography are usually the customer's to supply, from turnkey (customer provides everything) to fully generative (agency has to do everything)
- Cart and checkout rules the shop actually operates (minimum order, cross-sells), to be confirmed before the build
- Payment provider status, whether the customer already has an account or starts from scratch
- Number of promotion rule shapes to implement, and whether the customer operates them today
- Expected order volume, as a checkout optimisation pass requires volume to measure against

## Common challenges
The following challenges are frequently encountered in Ecommerce projects and should be considered when evaluating risks:

- The catalogue structure changes the effort of everything downstream; if variants and attributes are not frozen at the gateway, rework propagates
- Product content (copy, photography) is usually the customer's to supply and commonly delays launch
- The payment provider's review process and the customer's account setup sit outside the build's control and can extend the timeline
- Notification deliverability depends on the customer's domain records; the setup needs their DNS access, and the customer may not be tech-savvy
- Cart rules (minimum order, cross-sells) look small and argue long
- Promotion rule combinatorics grow fast: the customer asks for an engine when they run two rules
- Price or availability drift between the site and the feed becomes disapprovals downstream on every advertising surface

## Common base modules
The following modules are good suggestions that answer most of the requests for Ecommerce, although new/different ones may be needed, or these may need adaptations.

- Product catalogue modelled and loaded (variants and attributes frozen at the design gateway)
- Product detail pages (gallery, variant selection, price, availability, shipping expectations, returns)
- Cart
- Checkout with external payment provider (guest checkout by default, wallet payments, early shipping costs)
- Order notification relay (confirmation, shipping, and exception messages)
- Promotions and discount rules (the two or three rule shapes the shop actually runs, not an engine)
- Product feed generation for advertising (the prerequisite of every shopping campaign)
- Checkout optimisation pass (requires order volume to measure; time it after launch, not before)

## Opportunity hints
Based on the modules selected, evaluate these hints to consider if more opportunities can be added. Refer to `opportunity.md` for more details.

- A shop with no product feed silently caps every advertising ambition: propose the feed module, framed by the revenue it protects
- A checkout with no wallet payments pays the abandonment tax on mobile
- An order flow with no exception notifications grows the customer's support burden with every sale
