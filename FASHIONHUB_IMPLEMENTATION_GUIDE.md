# FashionHub Implementation Guide

This guide describes the code and DA content currently present in this workspace. Routes and product data were checked in the local EDS preview; where an intended page is not currently published, that is called out rather than assumed.

## 1. Executive Overview & Tech Stack

### What FashionHub is

FashionHub is a fashion storefront demo built with Adobe Edge Delivery Services (EDS). Document Authoring (DA) supplies page content, shared fragments, and product pages with searchable metadata. EDS turns authored tables into block markup; small JavaScript modules decorate those blocks in the browser.

The project demonstrates product discovery, a product detail page, a browser-local bag and wishlist, an account area, saved delivery addresses, and a payment-free checkout. It is a front-end demo: there is no authentication service, payment gateway, inventory service, or server-side order database.

### Stack at a glance

| Layer | What it does here |
| --- | --- |
| Adobe EDS | Serves pages quickly and loads a block's JavaScript and CSS on demand. |
| Document Authoring (`da.live`) | Authors pages, the `/nav` and `/footer` fragments, and each product page with its metadata. |
| `/query-index.json` | The published page index. Product entries need product metadata such as category, price, slug, brand, and image. |
| Vanilla ES modules | `scripts/` contains shared helpers; each block has its own JavaScript module. No application framework or build step is configured. |
| Modular CSS | Global tokens and layout live in `styles/`; block styles live beside their block JavaScript in `blocks/<name>/`. |
| Browser storage | `localStorage` stores demo shopping/account data. `sessionStorage` carries the current checkout selection and confirmation between page loads in the same tab. |

### High-level architecture

```mermaid
flowchart LR
  DA["DA pages and fragments"] -->|"published .plain.html"| EDS["EDS scripts.js + aem.js"]
  ProductPages["DA product pages + metadata"] -->|"/query-index.json"| Products["scripts/products.js"]
  EDS --> Blocks["Block JS + block CSS"]
  Products --> Catalog["Product List / Product Grid / Search / PDP"]
  Blocks --> Catalog
  Catalog -->|bag and wishlist actions| Local["Browser localStorage"]
  Local -->|custom events and storage events| Header["Header badges and mini-cart"]
  Local --> Account["Account profile, addresses, orders"]
  Cart["Cart block"] -->|"selected IDs and totals"| Session["sessionStorage"]
  Session --> Checkout["Checkout block"]
  Checkout -->|order snapshot, remove ordered items| Local
```

### Important boundaries

- DA owns page routes and authored content. Adding a block in code does **not** create a DA page or publish it.
- Product entries are read from `/query-index.json`; the fetch promise is cached for the current page runtime, not persisted in browser storage.
- `localStorage` is scoped to the current browser and site origin. It is suitable for a demo, not a real customer account.
- The checkout deliberately collects no payment details. An order is a local demo record.
- The repo has no `fstab.yaml`. That file is retired in this project; current EDS configuration is managed through `tools.aem.live`.

## 2. End-to-End User & Data Flow (Step-by-Step)

### 1. Navigation & Search (`/nav`)

1. EDS creates the shared `header` block. `blocks/header/header.js` loads the `/nav` document as a fragment; the current fragment has separate brand, category-navigation, and tools sections.
2. The header turns the category links into navigation, including nested category links where the fragment provides them. On desktop, submenus open on hover or keyboard focus; in the expanded touch menu, subcategory links remain visible because touch screens do not have hover. The primary destinations include `/men`, `/women`, `/kids`, and `/beauty`.
3. Tool labels are normalized to the demo routes: Search, My Account (`/account`), Wishlist (`/wishlist`), and Bag (`/cart`).
4. The search field suggests up to eight products while the shopper types. Submitting a non-empty query opens `/search?q=<query>`.
5. The bag badge sums item quantities. The wishlist badge counts saved products. The bag hover/focus mini-cart previews up to three recent items and a subtotal. Both badges listen for in-tab `fashionhub:*-updated` events and cross-tab `storage` events.

### 2. Catalog & Category Grids

1. The current `/men`, `/women`, `/kids`, and `/beauty` pages author a `Product List` block. Their current DA markup still links to `/products.json`; update those authored links to `/query-index.json`. The block infers its category from the page path.
2. `blocks/product-list/product-list.js` calls `renderProductCards()` in `scripts/products.js`. The alternate `Product Grid` block accepts a category token (`men`, `women`, `kids`, `beauty`, or `all`) and otherwise infers the category from the URL.
3. `getProducts()` requests `/query-index.json` once per page runtime. It accepts either a top-level array or `{ data: [...] }`, normalizes index fields, derives a missing slug from `path`, and drops rows without a supported product category and positive price.
4. The shared card renderer shows brand, product title, current price, MRP, discount, rating, and a lazy-loaded image. Each card links to `/product?id=<slug>`.
5. Search uses the same feed and searches product name, brand, slug, category, and description. Every word in the query must match somewhere in those combined fields. `/search?q=nike` is a working example.

### 3. Product Detail Page (`/product?id=<slug>`)

1. The PDP reads `id` from the URL and matches a normalized slug or indexed product path. For example, `/product?id=nike-tshirt` matches the `nike-tshirt` entry in `/query-index.json`.
2. The block renders the product's image gallery, title, rating, price, MRP, discount, description, available sizes, and related products.
3. Add to Bag is disabled until a size is selected. Adding an item stores its product data, selected size, and quantity in `fashionhub-cart`. If the same product and size already exist, quantity increases.
4. After adding, the button changes to **Go to Bag** and remains on the PDP. Selecting that button opens `/cart`.
5. Wishlist toggles the product in `fashionhub-wishlist` and updates the header badge. It does not require a size.
6. `/nike-tshirt` is also present as an authored-DOM PDP fallback. When there is no `?id=`, the PDP parses its authored title, price, description, rating, sizes, and images without requiring an index entry.

### 4. Shopping Bag (`/cart`) & Wishlist

**Bag**

- `fashionhub-cart` is an array of product snapshots. Items include an ID/slug, name, brand/category, price and MRP, image, available sizes, selected size, quantity, and product URL.
- The Cart block supports per-item selection, select-all, size and quantity changes, remove, and moving one item to the wishlist. It updates totals from selected items only.
- The displayed total is based on selling price × quantity, minus an eligible coupon, plus an optional donation and platform fee. MRP savings are shown separately.
- The Cart block tries `/coupons.json`; if the request fails, its demo coupon list includes `FASHION400` and `FIRST200`. Cart-authored config can override the default fee, return text, donation text/amounts, and policy links.
- Continue to Checkout stores selected cart indexes and computed coupon/donation/fee values in `sessionStorage` under `fashionhub-checkout-selection`, then opens `/checkout`.

**Wishlist**

- `fashionhub-wishlist` is an array of saved product snapshots.
- Each card can choose an available size, move that single product to the bag, or remove it. Moving an item updates both storage arrays and opens `/cart`.
- PDP, Cart, Wishlist, and the header use `fashionhub:wishlist-updated` and `fashionhub:cart-updated` events to synchronize the visible counts within the page.

### 5. Account & Saved Addresses (`/account` & `/account/orders`)

- `/account` currently authors both `Account Overview` and `Account Addresses`.
- The overview uses `fashionhub-profile` when present; otherwise it shows a static demo profile. Its shortcuts link to orders, profile editing, addresses, bag, and wishlist.
- `/profile` is the browser-local profile editor. It saves name, email, and phone to `fashionhub-profile` and also shows recent order records. It is not authentication.
- The address book stores an array in `fashionhub-addresses`. Each valid address has an ID, label, name, phone, address line(s), city, state, postal code, and default flag. Add, edit, remove, and set-default actions run in the current browser.
- `/account/orders` uses `Account Orders` to read `fashionhub-orders`, normalize legacy records, display status/date/total/count and delivery address, and expand item details when available.

### 6. Checkout & Order Placement (`/checkout`)

1. Checkout reads the cart and, when available, the selected item indexes and adjusted totals from `fashionhub-checkout-selection`.
2. It selects the saved default address initially and presents the other saved addresses as a radio group. With no valid saved address, Place Order is disabled and Checkout links back to `/account#account-addresses`.
3. Place Order re-reads the cart and selected address, creates a demo order ID, and adds an order snapshot to `fashionhub-orders`. The snapshot includes order ID, date, status, item list, item count, total, and the delivery-address snapshot.
4. Only the ordered items are removed from `fashionhub-cart`. Checkout dispatches the cart update event, stores the current confirmation in `sessionStorage` as `fashionhub-last-order`, and clears `fashionhub-checkout-selection`.
5. The shopper stays on `/checkout` and sees the confirmation. **View My Orders** displays order history in the checkout block; `/account/orders` is the separate account-history page. No payment is taken.

### Browser storage reference

| Storage key | Storage type | Contents |
| --- | --- | --- |
| `fashionhub-cart` | `localStorage` | Bag item snapshots, selected sizes, quantities. |
| `fashionhub-wishlist` | `localStorage` | Saved product snapshots. |
| `fashionhub-profile` | `localStorage` | Demo profile: name, email, phone. |
| `fashionhub-addresses` | `localStorage` | Saved addresses and default-address flag. |
| `fashionhub-orders` | `localStorage` | Order history and delivery-address snapshots. |
| `fashionhub-checkout-selection` | `sessionStorage` | Selected cart indexes, coupon discount, donation, platform fee. |
| `fashionhub-last-order` | `sessionStorage` | Most recent order confirmation for the current tab. |

## 3. Document Authoring (DA) & Query-Index Setup

### Product pages and query-index metadata

Create one DA-authored page per product, then publish the page and the `/query-index` configuration. EDS exposes indexed pages at `/query-index.json`. The query-index configuration must include the product metadata columns below; the default page index does not automatically contain all custom product fields.

Use a DA **Metadata** table like this on every product page:

```text
| Metadata | |
| Title | Nike Dri-FIT Running T-Shirt |
| Description | Lightweight performance t-shirt designed for comfort and movement. |
| slug | nike-tshirt |
| category | men |
| brand | Nike |
| price | 1299 |
| mrp | 1999 |
| discount | 35 |
| rating | 4.5 |
| ratingCount | 123 |
| sizes | S, M, L, XL |
| image | /media_nike-tshirt.jpg |
```

The field reference is:

| Metadata field | Example | Required/use |
| --- | --- | --- |
| `Title` | `Nike Dri-FIT Running T-Shirt` | Shopper-facing product name and index title. |
| `Description` | `Lightweight performance t-shirt designed for comfort and movement.` | Used for search and PDP content. |
| `slug` | `nike-tshirt` | Recommended stable product ID. If omitted, code derives it from the indexed page path. |
| `category` | `men` | Required. Use `men`, `women`, `kids`, or `beauty`; category blocks filter on this value. |
| `brand` | `Nike` | Required for display/search; may be blank if not applicable. |
| `price` | `1299` | Required positive selling price; numeric or currency-formatted values are accepted. |
| `mrp` | `1999` | Optional original price, displayed when greater than `price`. |
| `discount` | `35` | Optional percentage; calculated from MRP and price when omitted. |
| `rating` | `4.5` | Optional product rating. |
| `ratingCount` | `123` | Optional count; text values such as `1.1k` are supported. |
| `sizes` | `S, M, L, XL` | Optional comma-, slash-, or newline-separated variants. |
| `image` | `/media_...jpg` | Published media path or URL for the primary product image. |
| `image2` | `/media_...-back.jpg` | Optional secondary image. |

Add these custom fields as columns in the `/query-index` configuration so each JSON record contains them along with the standard `title`, `description`, and `path` fields. `path` is supplied by the index and identifies the authored page. Keep `slug` stable: it becomes the normalized product ID and the PDP query value (`/product?id=<slug>`), and is stored in bag, wishlist, and order snapshots.

The current local `/query-index.json` only contains basic page records and has no product `category` or `price` fields, so the new product filter correctly ignores those records. The old `/products.json` still returns 16 sheet rows, but the storefront code no longer reads it. Product listings will populate after the product pages and index columns are authored and published. Image paths beginning `/images/` still have known-media fallbacks for compatibility; prefer valid published media URLs in new metadata.

### Current DA pages and block tables

These are the routes and authored blocks observed in the local preview. The `header` and `footer` are shared shell blocks; they load fragments rather than being authored as ordinary page tables.

| DA path | Authored content / block table | Local preview status and notes |
| --- | --- | --- |
| `/` | `Carousel`, `Cards`, `Cards` | Working homepage. The current page uses a carousel and card sections. |
| `/nav` | Three fragment sections: brand, category navigation, tools | Loaded by the shared header; tools include Search, My Account, Wishlist, and Bag. |
| `/footer` | `Columns` | Loaded by the shared footer. Use columns for brand, shop, support, and legal links. |
| `/men` | `Product List` | The block filters query-index product entries by `men`; the current DA link still needs migration from `/products.json` to `/query-index.json`. |
| `/women` | `Product List` | Filters query-index product entries by `women`; update the current DA data link to `/query-index.json`. |
| `/kids` | `Product List` | Filters query-index product entries by `kids`; update the current DA data link to `/query-index.json`. |
| `/beauty` | `Product List` | Filters query-index product entries by `beauty`; update the current DA data link to `/query-index.json`. |
| `/new-arrivals` | Intended: `Product Grid` with `all`, or `Product List` | **Not currently authored/published in local preview (404).** Create the DA page before using this route in a demo. |
| `/product` | `PDP` | Resolves `?id=<slug>` or an indexed product path from `/query-index.json`; requires product metadata to be added to the index. |
| `/nike-tshirt` | `PDP` | Authored-DOM fallback for the Nike product when no `?id=` is provided. |
| `/search` | `Search` | Reads `q` from the URL and searches valid product entries from `/query-index.json`. |
| `/cart` | `Cart`, then `Columns` help section | Working. |
| `/checkout` | `Checkout` | Working. |
| `/wishlist` | `Wishlist` | Working. |
| `/account` | `Account Overview`, `Account Addresses` | Working. |
| `/account/orders` | `Account Orders` | Working. |
| `/profile` | `Profile` | Working browser-local profile editor and recent order summary. |

The live `.plain.html` routes and `/query-index.json` response are the final source of truth. The current category pages use `Product List`, `/new-arrivals` is not present, and product metadata/index publishing remains a DA task.

### DA publishing reminders

- Author and publish the page/table in DA, then preview the `.plain.html` response before investigating block code. The local EDS page code decorates authored markup; it does not create missing DA pages.
- Update each `Product List` authored link from `/products.json` to `/query-index.json`; the block infers category from the route.
- Add one DA page per product and its `slug`, `category`, `brand`, `price`, and other product Metadata fields. Add those fields as columns to the `/query-index` configuration.
- Publish product pages and the `/query-index` configuration, then verify `/query-index.json` has product records with `path`, `category`, and positive `price` before testing product cards, search, or PDP.
- A `Product Grid` page can use a category token (`men`, `women`, `kids`, `beauty`, `all`) as the cell content.
- A PDP table on `/product` can be empty for the query-index-driven `?id=` route. Keep `/nike-tshirt` if you want to demonstrate the authored-DOM fallback.
- Publish content through DA/Sidekick. Merging code to `main` and publishing content are separate operations.

## 4. Codebase Walkthrough: JavaScript & CSS Overview

### Repository map

```text
blocks/
  account-addresses/ account-orders/ account-overview/
  cards/ carousel/ cart/ checkout/ columns/ footer/ fragment/
  header/ hero/ pdp/ product-grid/ product-list/ profile/
  search/ widget/ wishlist/
scripts/
  account.js       Demo profile/address/order helpers
  aem.js           EDS runtime helpers (vendored; do not edit)
  consent-check.js Consent demo bootstrap
  consented.js     Placeholder for consent-gated integrations
  products.js      Query-index normalization, search, cards, grid render
  scripts.js       EDS page startup and decoration orchestration
styles/
  styles.css       Global tokens, typography, base styles, site layout
  fonts.css        Local Roboto and Roboto Condensed faces
  lazy-styles.css  Post-LCP style entry point
fonts/             Local WOFF2 font files
icons/             SVG icons
head.html          CSP, viewport, script and stylesheet entry points
query-index.json   EDS query-index data file
404.html           EDS not-found page
```

There is no `fstab.yaml` in this repository. `package.json` provides lint scripts but no build or test script. `.hlxignore` excludes Markdown files (`*.md`) from delivery, so the implementation guide and other docs are not served as storefront pages.

### Shared utilities and EDS startup

- **`scripts/scripts.js`** loads the EDS runtime, sets the document language/theme, decorates icons and sections, prepares blocks, and decorates authored button links. Its `buildAutoBlocks()` turns `/fragments/...` links into fragments and `/widgets/...` links into widget blocks before ordinary block decoration. It loads the first section early, then the remaining sections, header, footer, fonts, and consent code.
- **`scripts/aem.js`** is the EDS boilerplate runtime. It reads block configuration, creates optimized pictures, wraps section markup, imports `/blocks/<name>/<name>.js` and its CSS, and loads sections/fragments. It also contains RUM support. Do not edit this vendored file for FashionHub behavior.
- **`scripts/products.js`** fetches `/query-index.json`, caches the request promise in memory, normalizes indexed page metadata into products, derives missing slugs from page paths, rejects non-product entries, resolves image paths, creates product cards, searches products, and renders category grids.
- **`scripts/account.js`** owns the shared demo profile, address, and order model. It validates/normalizes address fields, enforces one default address in saved data, and formats addresses, dates, and INR values.
- **`scripts/consent-check.js` / `scripts/consented.js`** are a small consent demo. Consent defaults to declined; a `?consent=accept` query can load the placeholder consented module.
- **`styles/styles.css`** defines typography, theme variables (`--text-color`, `--link-color`, `--accent-color`, and others), global sections, and base buttons. **`styles/fonts.css`** loads the local fonts. **`styles/lazy-styles.css`** is a post-LCP extension point.

### Block-by-block JavaScript and CSS

`Authored table` describes the table name in DA when the block is authored directly. Header/footer and auto-blocked fragment/widget entries are created by the EDS shell or links instead.

| Block | Authored table | JavaScript behavior | CSS layout and responsive pattern |
| --- | --- | --- | --- |
| `account-addresses` | `Account Addresses` | Add/edit/remove addresses, set a default, validate/save through `scripts/account.js`; status/error messages are announced. | Auto-fit address cards; two-column form fields collapse to one at 600px. |
| `account-orders` | `Account Orders` | Reads normalized orders, delivery-address snapshots, and item details; item lists expand with `<details>`. | Order cards; metadata/header rows wrap; compact padding and title at 760px and below. |
| `account-overview` | `Account Overview` | Shows the mock profile and links to orders, profile, addresses, bag, and wishlist. | Two-column profile/links layout becomes one column at 760px. |
| `cards` | `Cards` (variants include `Cards (brands)` and `Cards (offers)`) | Converts authored rows into list cards, optimizes pictures, and makes home feature cards link to known destinations. | Responsive auto-fill card grid; card/variant styling is scoped to `.cards`. |
| `carousel` | `Carousel` | Converts authored rows to named slide groups; gives the first banner high fetch priority; defers later banner images until they are active or next; hides inactive-slide links from keyboard focus; stops autoplay on pointer/focus interaction and honors reduced-motion preferences. | Full-width horizontal slides; scroll behavior becomes non-smooth for reduced-motion users; content adjusts at 600px and above. |
| `cart` | `Cart` | Renders bag items, selection, size/quantity, coupons, donation, totals, removal, move-one-to-wishlist, and checkout selection. | One-column mobile layout; bag and summary columns at 900px and above. |
| `checkout` | `Checkout` | Reads selected bag items/address, computes the review total, creates order snapshots, clears only ordered items, and renders confirmation/history. | Stacked item/summary sections until 900px, then a two-column layout. |
| `columns` | `Columns` (variants such as `Columns (promo)`) | Adds a column-count class and marks picture-only columns for styling. | Flex/card columns; multi-column treatment at 900px and above. |
| `footer` | Site shell; `/footer` content uses `Columns` | Loads and inserts the `/footer` fragment (or the `footer` metadata path). | One footer column on narrow screens, two from 600px, four from 900px. |
| `fragment` | Auto-created from a `/fragments/...` link | Fetches the fragment's `.plain.html`, fixes relative media paths, decorates its blocks, and inserts its sections. | Minimal block CSS; layout comes from fragment content and its blocks. |
| `header` | Site shell; `/nav` is fragment content | Loads `/nav`, normalizes tool routes, provides hover/focus desktop submenus and a touch menu, adds live product suggestions, bag mini-cart, and bag/wishlist counters. | Compact menu below 1100px; desktop navigation at/above 1100px. |
| `hero` | `Hero` | No custom JavaScript (the module is an empty EDS block stub); EDS still loads the block stylesheet. | Full-bleed image with cover crop, dark overlay, and centered white text. |
| `pdp` | `PDP` | Resolves `?id=` against query-index metadata or parses authored fallback content; handles size selection, size guide, Add/Go to Bag, wishlist, and related products. | Mobile stacked layout; gallery/details split at 900px; additional stacking rules below 600px and 380px. |
| `product-grid` | `Product Grid` | Reads an authored category token or route, then calls the shared product-card renderer. | Four columns, three at 1000px, two at 700px, one at 360px and below. |
| `product-list` | `Product List` | Infers category from the current path and renders matching query-index product entries. | Same 4/3/2/1 responsive grid pattern as Product Grid. |
| `profile` | `Profile` | Saves demo name/email/phone, shows up to ten local orders, and provides shopping shortcuts. | Two-column account/shortcuts view collapses below 760px; form and order cards wrap. |
| `search` | `Search` | Reads `q`, searches the shared product feed as the query changes, and announces results/errors. | Four-column result grid, then three at 1000px, two at 700px, and one at 360px. |
| `widget` | Auto-created from a `/widgets/...` link | Fetches a widget's HTML/CSS/JS from its `/widgets/` path and decorates it. | Widget-specific styles are loaded dynamically; the local widget CSS is only a placeholder. |
| `wishlist` | `Wishlist` | Lists saved products, supports size choice, moves one product to the bag, and removes items. | Auto-fill product-card grid; single-column adjustment at 600px and below. |

Most block styles are scoped by their block class. Global `styles/styles.css` supplies shared typography, spacing, buttons, and theme tokens; several legacy project-wide selectors also affect page headings and cards.

### Files reviewed for cleanup

No additional file was deleted during this cleanup review. No repository file was confirmed safe to remove:

- `product-grid/` is not used by the currently observed category pages, but it is a supported alternate authoring block documented for category/all-product views.
- `widget/` is not used by the current visible routes, but `scripts.js` can create it from widget links.
- `hero/hero.js` is empty, but the EDS loader expects a module path when it encounters a Hero block.
- `/query-index.json` supplies both EDS page-index records and the product metadata consumed by the storefront. Product normalization filters out index records without a supported category and positive price.
- `scripts/consented.js` is a placeholder, but `consent-check.js` imports it when consent is granted.

The current Git worktree already marks `AGENTS.md`, `CAPSTONE_PLAN.md`, `CLAUDE.md`, `CODE_OF_CONDUCT.md`, and `CONTRIBUTING.md` as deleted. This review did not make or undo those changes. `FASHIONHUB_DA_CONTENT.md` remains available for DA instructions. Markdown is excluded from delivery by `.hlxignore`, so this guide is for download/review rather than a storefront route.

## 5. Step-by-Step Live Demo Script (Presenter Walkthrough)

**Target length: about six minutes.** Use the local preview at `http://localhost:3000` or the published preview URL for your branch. Ensure the browser has at least one product in the bag and one saved delivery address before the checkout segment. Avoid `/new-arrivals` until that DA page is created; it currently returns 404 locally.

| Time | Route and actions | Presenter narration |
| --- | --- | --- |
| 0:00–0:40 | Open `/`. Point out the campaign carousel and category cards. Use the header to open `/men`. | “The page layout and navigation are authored in DA. EDS turns those authored sections into blocks and loads only the matching block code.” |
| 0:40–1:20 | On `/men`, type `nike` into the header search. Choose the Nike suggestion, or open `/search?q=nike`. | “The product list and search share the same query-index data. Product content can change in DA without rewriting the card component.” |
| 1:20–2:20 | Open `/product?id=nike-tshirt`. Choose a size such as `M`; optionally select Wishlist, then use `/wishlist` to show the saved card. Return to the PDP and select the same size, then click **Add to Bag**. Point out that the button changes to **Go to Bag** without navigating away. Click it. | “The slug connects the indexed product metadata to the PDP. Size is required for the bag, and browser events update the header badge.” |
| 2:20–3:00 | On `/cart`, change quantity or remove an item. If desired, demonstrate **Move to Wishlist** on one item and reopen the wishlist. | “Bag and wishlist are separate browser-local arrays. Each item action updates only that item; totals respond to selected quantities and options.” |
| 3:00–4:00 | Open `/account`. In **Saved addresses**, choose **Add a new address**, fill the required fields, set it as default, and save. | “The account and address book are a front-end demo. The saved address is local to this browser and is used by checkout.” |
| 4:00–5:20 | Return to `/cart`, continue to checkout, confirm the address, then choose **Place Order**. | “Checkout reviews the selected items, adds a delivery-address snapshot to the order, removes only those items from the bag, and collects no payment.” |
| 5:20–6:00 | Show the confirmation, then open `/account/orders`. Expand an order's item details. | “The same order record drives the account history. No server or login is involved, so it remains in this browser only.” |

### Talking points

1. **Fast to author:** DA owns the page structure and content; block tables let authors assemble pages without hand-writing HTML.
2. **Fast to update:** product pages and their metadata are authored in DA and indexed in `/query-index.json`, while rendering behavior stays in reusable JavaScript modules.
3. **Small and modular:** EDS loads each block's JavaScript and CSS separately. The project uses vanilla ES modules and needs no application build step.
4. **Clear demo boundary:** local storage makes the shopping journey easy to demonstrate, but real authentication, shared customer data, inventory, and payments would require backend services.

## 6. Implementation Trace, File Changes & Demo Q&A

This section is a project walkthrough rather than a claim that every file listed was edited in one change. The file-status summary reflects the working tree at the time this guide was updated; some files were already modified by earlier FashionHub work.

### Implementation sequence

| Step | What was implemented | Main files | What to show or verify |
| --- | --- | --- | --- |
| 1. Inspect content and routes | Check authored `.plain.html`, `/query-index.json`, existing block names, and live routes before assuming how a page is built. Keep page structure in DA. | `/index.plain.html`, `/nav.plain.html`, category `.plain.html` routes, `/query-index.json` | Compare the DA table with the block that runs in the browser. A missing DA block/page is an authoring task, not something a code route should silently invent. |
| 2. Establish the EDS shell | Load shared navigation/footer fragments, decorate sections and authored block tables, and load each block's JavaScript/CSS on demand. | `head.html`, `scripts/scripts.js`, `scripts/aem.js` (EDS runtime; do not edit), `blocks/fragment/`, `blocks/header/`, `blocks/footer/` | Show that a DA fragment can be reused across pages and that a block's code is separate from the authored content. |
| 3. Connect the product catalog | Fetch and normalize `/query-index.json`; derive a missing slug from `path`, validate product metadata, and normalize prices, sizes, images, and search fields. | `scripts/products.js` | Inspect an indexed product record and then a matching product card. The `slug` remains the stable identity even if a title changes. |
| 4. Build the home and category experience | Render DA card rows, map known home card titles to internal routes, and use Product List/Product Grid blocks for query-index-backed category views. The Office wear card now points to `/men`. | `blocks/cards/`, `blocks/carousel/`, `blocks/product-list/`, `blocks/product-grid/` | Open `/`, then `/men` or `/women`; select a card and confirm its internal route. |
| 5. Add search | Build live suggestions in the shared header and search results from the same cached product feed. Search reads `q` from the URL and checks product title, brand, slug, category, and description. | `blocks/header/header.js`, `blocks/search/`, `scripts/products.js` | Type `nike` in the header, select a suggestion, then try `/search?q=nike`. Confirm an empty or failed search has a visible/announced message. |
| 6. Add product detail and variants | Resolve `?id=<slug>` or a product path to one normalized query-index entry, show product detail and related products, require a size before adding, and change the action to Go to Bag after the first add. | `blocks/pdp/`, `scripts/products.js` | Open `/product?id=nike-tshirt`, choose a size, add the product, and verify that the page stays open and the selected size is saved. |
| 7. Implement bag and wishlist | Persist product snapshots, quantities and selected sizes; support item-level removal/move actions; keep the header counters synchronized with custom events. | `blocks/cart/`, `blocks/wishlist/`, `blocks/header/`, `blocks/pdp/` | Move one item from a multi-item bag and confirm the other bag items stay there. Check both header counters. |
| 8. Implement checkout and orders | Pass selected cart indexes and adjustments through the current tab, select a saved address, save an order snapshot, remove only ordered items, and render confirmation/order history. No payment is taken. | `blocks/checkout/`, `blocks/cart/`, `blocks/account-orders/`, `scripts/account.js` | Place a demo order and verify its items, total and delivery-address snapshot in `/account/orders`. |
| 9. Implement account and address book | Store a demo profile, multiple saved addresses, one default address, and browser-local order history. | `blocks/account-overview/`, `blocks/account-addresses/`, `blocks/account-orders/`, `blocks/profile/`, `scripts/account.js` | Save an address, make it default, and confirm checkout uses it. Explain that this is not sign-in. |
| 10. Refine responsive and accessible behavior | Use block-scoped responsive CSS, focus-visible states, meaningful control names, named carousel/slide semantics, and reduced-motion behavior. | Block CSS/JS listed below, `styles/styles.css`, `blocks/header/`, `blocks/carousel/` | Try keyboard focus, a narrow viewport, a touch menu, and a reduced-motion browser setting. |
| 11. Optimize initial carousel loading | Give the first hero image high fetch priority and defer other banner image sources until a slide becomes active or next. Stop autoplay on user interaction and when reduced motion is requested. | `blocks/carousel/carousel.js`, `blocks/carousel/carousel.css` | In a 375px preview, the first two banners load initially; later banners load as navigation reaches them. |
| 12. Validate code and content separately | Run targeted lint/whitespace checks and test browser behavior. Publish code and DA content independently. | `package.json`, changed block files, product pages, `/query-index` configuration | Remember that a green code check does not publish a product page or index change. |

### File-by-file implementation map

The files below explain where the storefront behavior lives. The `Added` or `Customized` labels refer to the current worktree's FashionHub implementation; shared EDS runtime files are identified separately.

| File or folder | Status/type | Responsibility |
| --- | --- | --- |
| `scripts/products.js` | Added shared module | Fetch/cache/normalize query-index records; format price and discount; resolve media; search; render shared cards. |
| `scripts/account.js` | Added shared module | Normalize and persist the mock profile, saved addresses, and order records; format INR/date/address output. |
| `blocks/cards/cards.js` | Customized | Turn authored cards into list markup; map known homepage titles (including Office wear → `/men`) to internal destinations. |
| `blocks/cards/cards.css` | Customized | Responsive cards, image sizing, stretched clickable-card link and visible focus treatment. |
| `blocks/carousel/carousel.js` | Customized | Create slide groups, accessible labels, active-slide/focus state, high-priority first image, deferred later images, user-interaction pause and reduced-motion gate. |
| `blocks/carousel/carousel.css` | Customized | Full-width responsive banner layout and reduced-motion scroll behavior. |
| `blocks/header/header.js` | Customized | Load `/nav`; normalize account/search/wishlist/bag routes; live search suggestions; badges; mini-cart; desktop hover/focus dropdowns and mobile menu. |
| `blocks/header/header.css` | Customized | Brand/navigation layout, compact mobile menu, dropdown presentation, badges, search suggestions and mini-cart styling. |
| `blocks/product-list/product-list.js` / `.css` | Added block | Infer category from route and render matching query-index product cards with responsive layout. |
| `blocks/product-grid/product-grid.js` / `.css` | Added block | Render an authored category token or all products from the shared catalog helper. |
| `blocks/search/search.js` / `.css` | Customized | Read `q`, search the product feed, render results and announce result/loading/error states responsively. |
| `blocks/pdp/pdp.js` / `.css` | Customized | Query-index slug/path lookup plus authored fallback; gallery, pricing, sizes, Add/Go to Bag, wishlist, and related products. |
| `blocks/cart/cart.js` / `.css` | Customized | Cart snapshots, item selection, size/quantity, coupons, totals, item-level actions, and checkout handoff. |
| `blocks/wishlist/wishlist.js` / `.css` | Added block | Render saved product snapshots; choose size, move one item to bag, remove an item, and update storage events. |
| `blocks/checkout/checkout.js` / `.css` | Customized | Review selected items/address, compute totals, place demo order, preserve unselected cart items, confirm and show order history. |
| `blocks/account-overview/account-overview.js` / `.css` | Added block | Show profile summary and account destinations. |
| `blocks/account-addresses/account-addresses.js` / `.css` | Added block | Validate and manage address records, edit/remove entries, set the default, and report status accessibly. |
| `blocks/account-orders/account-orders.js` / `.css` | Added block | Render local order history and expandable item details, including delivery-address snapshots. |
| `blocks/profile/profile.js` / `.css` | Added block | Edit demo profile information and show recent locally stored orders. |
| `blocks/columns/` | EDS/shared block | Render standard DA columns and promo variations used by authored page sections. |
| `blocks/fragment/` | EDS/shared block | Load and decorate DA fragments such as shared header/footer content. |
| `blocks/footer/` | EDS/shared block | Load the `/footer` fragment and apply responsive footer layout. |
| `blocks/hero/`, `blocks/widget/` | EDS-supported blocks | Keep because authored pages or auto-blocking can require them even if the current homepage does not show them. |
| `scripts/scripts.js`, `scripts/aem.js`, `head.html` | EDS bootstrap/runtime | Start page decoration and dynamic block loading. `aem.js` is vendored and must not be changed for FashionHub features. |
| `styles/styles.css`, `styles/fonts.css`, `styles/lazy-styles.css` | Shared styles | Global tokens/base layout, local font loading, and the post-LCP stylesheet extension point. |
| `query-index.json` | EDS resource | Provides indexed page metadata; configured product metadata also powers the product catalog. |
| `FASHIONHUB_IMPLEMENTATION_GUIDE.md` | This deliverable | Architecture, implementation trace, presenter notes and Q&A. `.hlxignore` excludes Markdown from storefront delivery. |

### Concepts explained for the demo

#### EDS, DA, and blocks

- **EDS (Edge Delivery Services)** serves authored documents and lets the browser load only the code needed for the blocks on a page.
- **DA (Document Authoring)** is where page sections, links, fragments, product pages, and their Metadata tables are authored. The page source is content; JavaScript decorates it after delivery.
- **A block** is a reusable content component. A DA table named `Product List` becomes a `.product-list` block; EDS loads `blocks/product-list/product-list.js` and its CSS.
- **`.plain.html`** is a useful diagnostic view of authored page structure before JavaScript decoration. If the block is missing there, changing block CSS will not add it.
- **Fragments** let the same navigation or footer document appear across many routes.

#### Product data and routing

- Product pages are authored individually; `/query-index.json` is the published metadata index consumed by product blocks.
- `slug` is a stable key connecting one row to its detail URL, cart entry, wishlist entry, and order snapshot.
- The browser fetches and normalizes product data once per page runtime; product cards, search and PDP reuse the normalized shape.
- A URL such as `/product?id=nike-tshirt` carries the slug as a query parameter. It does not create a new authored page for every product.

#### Browser-local state

- `localStorage` is persistent for the browser profile and site origin. It stores the demo's cart, wishlist, profile, addresses and orders.
- `sessionStorage` is scoped to the current tab session and carries checkout selection/confirmation values.
- A custom event such as `fashionhub:cart-updated` tells other components on the same page to refresh immediately. The browser `storage` event handles changes from another tab.
- This is not a backend database: clearing site data removes the demo state, and another device/browser does not see it.

#### Responsive design, accessibility and performance

- Block-scoped CSS breakpoints change columns and controls for phone, tablet and desktop widths without requiring a CSS build step.
- Keyboard users can move through links and actions; `:focus-visible` styles make the active control apparent.
- ARIA labels, live status messages and carousel slide names expose purpose/state to assistive technology; reduced-motion preference disables carousel autoplay and smooth scrolling.
- The first carousel banner is promoted for fetch priority. Later banners are only requested as they become active or next, reducing competition during the initial page load.
- A Lighthouse score is a measurement, not a code guarantee. The shared screenshot showed Performance 95 and Accessibility 100 before these latest carousel changes. The current carousel behavior was checked in the local browser, but Lighthouse was not rerun, so do not present a new score as measured.

### Presenter Q&A

| Question | Demo-ready answer |
| --- | --- |
| What is the main idea behind FashionHub? | It is a storefront demo showing how authored EDS content, indexed product pages, reusable blocks and browser storage can work together. |
| Where do page titles and page sections come from? | DA-authored documents and fragments. The code decorates those structures; it should not silently invent missing pages. |
| How is product information added? | Author a product page and its Metadata table, include the product fields in the `/query-index` configuration, publish both, and verify the record in `/query-index.json`. |
| Why is the slug important? | It is the stable product key used by product links, PDP lookup, cart/wishlist records and order snapshots. |
| How does search work? | The header suggests products while typing; the Search page reads `q` and filters the same product feed by title, brand, slug, category and description. |
| Why must a shopper choose a size? | Size is a product variant. The selected size is saved with the cart entry so the bag and order show what was chosen. |
| Does Add to Bag navigate immediately? | No. It confirms the add by changing to Go to Bag; choosing Go to Bag then opens the cart. |
| Can the shopper move one item to wishlist? | Yes. The cart's item-level action moves only that product, while the other cart items remain. |
| Is checkout connected to a payment provider? | No. It creates a demo order snapshot only and does not collect card details or take payment. |
| Where does the order history live? | In the browser's `fashionhub-orders` localStorage record. It is not shared with a server or another browser. |
| How are addresses used? | The shopper saves addresses in the account area; checkout starts with the default address and saves the chosen address into the order snapshot. |
| Why is this not a real customer account? | There is no authentication or server-side profile. The profile is a mock browser-local record for a front-end demonstration. |
| What if a route returns 404? | Check whether the page was authored and published in DA, then inspect its `.plain.html`; code alone does not publish a route. `/new-arrivals` was 404 in the last local route check. |
| Why does a score change between Lighthouse runs? | Lab scores vary with cache state, CPU/network throttling, browser version and local preview overhead. Compare runs with the same device settings and do not promise exactly 100. |
| What is the practical difference between `localStorage` and `sessionStorage` here? | Cart/profile/address/order data survives browser restarts until site data is cleared; checkout handoff values are temporary to the current tab session. |
| How do code and content get published? | They are separate: merge/publish the code through the project workflow, and publish product pages and the `/query-index` configuration through DA/Sidekick. |

### Cleanup result and handoff notes

- No additional files were removed because every inspected candidate is either referenced by the EDS loader, used by a supported feature, or retained for an alternate DA authoring path.
- The current working tree already contains deletions for `AGENTS.md`, `CAPSTONE_PLAN.md`, `CLAUDE.md`, `CODE_OF_CONDUCT.md`, and `CONTRIBUTING.md`. They were left untouched; review `git status` before committing so those existing deletions are intentional.
- Before a stakeholder demo, confirm `/new-arrivals` is authored if you plan to show it, replace any invalid product media values in DA, and seed a product/address in the browser used for the demo.
