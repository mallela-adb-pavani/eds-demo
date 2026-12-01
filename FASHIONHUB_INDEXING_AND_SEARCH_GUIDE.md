# FashionHub Indexing and Search Guide

This guide explains how product pages become searchable products in FashionHub, how the header suggestions and Search page use the index, and how to diagnose missing or duplicated products.

## 1. Overview

FashionHub does not query DA directly from the browser and does not use a hosted search engine. The flow is:

1. Product pages and their metadata are authored in DA.
2. Pages are published.
3. EDS Index Admin selects published pages and extracts configured properties from their rendered metadata.
4. EDS serves the result as `/query-index.json`.
5. Browser JavaScript fetches that JSON, converts valid product records into a common product shape, and filters it for category or search results.

```text
DA product page + Metadata
            |
            | publish
            v
EDS page indexing configuration
            |
            | extract configured properties
            v
      /query-index.json
            |
            | fetch once per page runtime
            v
   scripts/products.js
      /             \
category pages     Search UI
                   /       \
            Header hints   /search?q=...
```

The browser performs search against the product records returned in the index. The index is the published data feed, not a server-side search API.

## 2. DA Product Page and Metadata

### Product page URL

Create one page for each product. The current convention is:

```text
/products/<category>/<product-slug>
```

Examples:

```text
/products/men/adidas-jacket
/products/kids/kids-dino-tshirt
/products/beauty/hydrating-face-serum
```

The page path is included in the index as `path`. The product slug should be a short, stable final segment such as `kids-dino-tshirt`, not a whole path.

### Metadata fields

Add a DA Metadata table to each product page. The storefront requires a supported category and positive price. The other fields enrich the card, PDP, and search experience.

| Metadata name | Example | Importance and use |
|---|---|---|
| `title` | `H&M Kids Dino T-Shirt` | Product display name; search matches it. |
| `description` | `Fun dinosaur-print tee for little explorers.` | Product details and search matching. |
| `category` | `kids` | Required. Must be `men`, `women`, `kids`, or `beauty`; category pages filter on it. |
| `price` | `699` | Required. Must parse to a number greater than zero or the record is ignored. |
| `slug` | `kids-dino-tshirt` | Recommended stable product ID. If not indexed, code derives the last path segment. |
| `brand` | `H&M` | Optional display and search field. |
| `mrp` | `999` | Optional original price; enables MRP and savings display. |
| `discount` | `30` | Optional explicit discount percentage; otherwise it can be calculated from MRP and price. |
| `rating` | `4.5` | Optional rating displayed on product cards/PDP. |
| `ratingCount` | `142` | Optional review count associated with the rating. |
| `sizes` | `2-3Y, 4-5Y, 6-7Y` | Optional variant list used on PDP and product actions. |
| `image` | `/media_<asset-id>.jpg` | Optional product image. Use a valid published media URL/path. |
| `image2` | `/media_<other-asset-id>.jpg` | Optional second PDP image. |

Use the **Metadata** block/section in DA for indexable metadata. Visible content in a `product-detail` block is not automatically equivalent to page metadata. Product imagery in the visible block and the `image` metadata value serve different purposes: the first displays on that authored page; the second supplies an image URL to the indexed product record.

The index supplies `path`; do not create a `path` metadata field.

## 3. Index Admin Configuration

Open the site's Index Admin configuration and edit the index.

| Index setting | Recommended value |
|---|---|
| Name | `products` |
| Target | `/query-index.json` |
| Include | `/products/**` |
| Exclude | Keep the site's fragment/draft exclusions and `**/*.json` exclusion. |

`/products/**` includes all nested category/product URLs. Do not put product page URLs in **Properties**: page path patterns belong in **Include**. Properties describe fields to extract from each included page.

### Index property rows

Each property row has a property name, selector configuration, type, and extraction value. Use the DA-rendered `<head>` metadata as the extraction source. The UI may suggest selectors based on the property name; confirm the generated selector is correct before saving.

| Property | Typical selector |
|---|---|
| `title` | `meta[property="og:title"]` |
| `description` | `meta[property="og:description"]` |
| `image` | `meta[property="og:image"]` |
| `category` | `meta[name="category"]` |
| `price` | `meta[name="price"]` |
| `slug` | `meta[name="slug"]` |
| `brand` | `meta[name="brand"]` |
| `mrp` | `meta[name="mrp"]` |
| `discount` | `meta[name="discount"]` |
| `rating` | `meta[name="rating"]` |
| `ratingCount` | `meta[name="rating-count"]` |
| `sizes` | `meta[name="sizes"]` |
| `image2` | `meta[name="image2"]` |

For regular metadata values, the Index Admin **Select First** field should target the meta element, and the value expression should return its content (the UI normally suggests `attribute(el, "content")`). Use the `image` property row to index `og:image`, not a guessed filesystem path.

### Save, publish, and reindex

1. Save the index configuration.
2. Publish the product pages and referenced image assets.
3. Click **Reindex** for the index.
4. Open `/query-index.json` and confirm product entries contain at least `path`, `category`, and `price`.
5. Check that the values are correct before testing category or search pages.

Only published pages are part of the live index. Saving DA content without publishing it will not make it appear in the live product catalog.

### Important distinction: legacy YAML and active Index Admin

The repository contains an untracked `helix-query.yaml` file. It is a legacy/local reference, not the live Index Admin configuration. Its properties currently do not fully describe the fields observed in `/query-index.json`. Treat the Index Admin configuration as authoritative for the published site; editing the legacy file does not update the live index.

## 4. How the Code Loads and Normalizes Products

### Shared source: `scripts/products.js`

`getProducts()` requests:

```text
/query-index.json
```

It caches the fetch promise in the JavaScript module for the current page runtime. Multiple blocks using the helper on the same page reuse the request. The promise is cleared if the request or JSON validation fails, allowing a later call to retry.

The response may be an array or an object whose `data` property is an array. A malformed response produces an error; product grids and search show an error state rather than treating the failure as an empty catalog.

`normalizeProduct()` maps a raw index row into the storefront product shape:

```text
id, slug, category, brand, name, price, priceText, mrp, mrpText,
discount, rating, ratingCount, description, sizes, images, image,
path, url
```

Normalization details:

- Field names are read case-insensitively and with spaces, hyphens, or underscores ignored.
- `title` becomes the product name; `name` is accepted as an alternative.
- If `slug` is absent, the last segment of `path` is used.
- Category is trimmed and lowercased.
- Price values are parsed to a number.
- Rows without a product slug, one of the four supported categories, or a positive price are excluded.
- Sizes may be supplied as an array or a comma/newline/slash-separated string.
- Product URLs are generated as `/product?id=<slug>`.
- A small set of legacy `/images/...` values has local media fallbacks in the shared helper; new DA content should use valid published media URLs instead.

Product cards, category lists, search results, header suggestions, and the query-index PDP all use this shared product representation.

## 5. Category Product Lists

`blocks/product-list/product-list.js` gets the last segment of the current route as the category. For example, `/kids` filters to products whose normalized `category` is `kids`. It delegates loading and rendering to `renderProductCards()` in `scripts/products.js`.

The Product Grid block can use a category token authored in the block or infer it from the route. Both blocks ultimately:

1. Load the shared index.
2. Normalize its rows.
3. Keep products matching the category (or all products for an all-products view).
4. Render cards with image, title, price, optional MRP/discount, and optional rating.

If a category page is empty, check these items in order:

1. Does the page route end in the expected category?
2. Is the product page published?
3. Does its indexed record have the exact lowercase category value?
4. Is price present and greater than zero?
5. Has the index been reindexed after publishing?

## 6. Search Mechanism

### Header autocomplete

The shared header reads its authored `/nav` fragment and replaces the Search link with a search form. In `blocks/header/header.js`:

1. Every non-empty input value is trimmed and lowercased.
2. The header loads product records through `getProducts()` and normalizes them.
3. It calls `searchProducts(products, query)`.
4. It displays up to eight matching suggestions.
5. Selecting a suggestion opens `/product?id=<slug>`.
6. Submitting a non-empty query uses the form action `/search`, producing a URL such as `/search?q=nike`.
7. Clicking outside the search wrapper closes the suggestions.

The header keeps a local reference to its products promise, while `scripts/products.js` also shares the module-level request promise. Requests are therefore reused during the page lifetime after a successful load.

There is no debounce in the current input handler: each input event starts or uses the asynchronous lookup. A stale response is ignored if the user has since changed the query.

### Search results page

`blocks/search/search.js` renders the `/search` page:

1. It reads the initial `q` parameter from the URL.
2. It creates a GET form with an input named `q`.
3. On initial page load and every input event, it gets and normalizes the shared product list.
4. It renders matching product cards, an empty-query prompt, a no-results message, or an explicit error message.
5. A monotonically increasing request ID prevents a slow response for an older query from replacing results for the latest query.

Typing updates results in place. Submitting the form also produces a shareable URL, for example:

```text
/search?q=nike
/search?q=kids%20t-shirt
```

### Matching rules

`searchProducts()` lives in `scripts/products.js`. It:

- Trims the query, lowercases it, and splits it into words on whitespace.
- Searches the combined product `name`, `brand`, `slug`, `category`, and `description`.
- Requires **every query word** to occur somewhere in that combined text.
- Returns no results for a blank query.

For example, `kids dino` can match a product if `kids` and `dino` both occur across its searchable fields. It is a simple substring match: it does not rank results, correct spelling, use synonyms, search images/prices/ratings, or call a remote search service.

Search quality depends on which properties the index actually returns. If `brand` is absent from an indexed row, searching for that brand cannot match through the brand field, even when DA has a brand value that was not configured for extraction.

## 7. PDP Routing

Product cards and search suggestions currently link to the shared PDP route:

```text
/product?id=<slug>
```

`blocks/pdp/pdp.js` loads normalized products and matches the requested ID against the product ID/slug or indexed path. When there is no `id` query parameter, it retains an authored-DOM fallback for the standalone authored PDP content.

The card URL is not the same as the authored product page path. A record can have:

```text
path: /products/men/adidas-jacket
url:  /product?id=adidas-jacket
```

That is expected in the current implementation.

## 8. Current Index Snapshot and Known Data Issues

At the time this guide was prepared, the local preview returned 21 rows, with these fields:

```text
path, lastModified, title, description, image, category, price, sizes
```

Seventeen rows looked like products (positive price and a supported category): four beauty, four men, four women, and five kids. The extra kids row is a duplicate dungaree page:

```text
/products/kids-denim-dungaree
/products/kids/kids-denim-dungaree
```

Both have the same title and product values, so the current renderer displays both. The normalizer does not deduplicate products. Unpublish or remove the old duplicate page from the live index, then reindex. The correct page to retain should follow the current `/products/<category>/<slug>` naming convention.

The current index snapshot does not contain `brand`, `mrp`, `discount`, `rating`, `ratingCount`, or an explicit `slug` column. Consequences:

- Brand-specific search only works after `brand` is included in the index.
- MRP/discount/rating display depends on the corresponding fields being configured and present.
- Slugs are currently derived from the indexed path.
- Category pages still work because category and price are present.

The snapshot may change as DA pages are published and the index is reconfigured. Recheck `/query-index.json` rather than assuming a saved DA Metadata value has been indexed.

## 9. Troubleshooting Checklist

### Product does not appear anywhere

- Open the product's published `.plain.html` route and confirm it returns successfully.
- Verify its metadata is in DA page Metadata, not only visible block text.
- Confirm `category` is exactly one of `men`, `women`, `kids`, `beauty`.
- Confirm `price` is numeric and positive.
- Confirm `/products/**` includes the product path.
- Publish the page, save Index Admin changes, and reindex.
- Inspect the matching JSON row in `/query-index.json`.

### Product appears in the wrong category

Check the indexed `category` value, spelling, and capitalization. The code lowercases category values but does not infer a category from the path.

### Product appears twice

Search the index for duplicate paths/titles. Separate old and new DA URLs can both be indexed. The storefront currently renders both rows; it does not deduplicate by title or slug.

### Search finds a title but not its brand

Check that `brand` is an actual field in the query-index response. Adding it to DA Metadata is not sufficient if Index Admin does not extract it into the JSON.

### Image is missing

Use a published media asset URL. Confirm the URL opens directly, use it for the visible product image, and set the indexed `image` metadata to the corresponding valid URL. Publish both asset and page, then reindex.

### Index changes do not appear

Confirm the page is published, the correct Index Admin entry targets `/query-index.json`, and **Reindex** completed. The repository's legacy `helix-query.yaml` does not update the active Index Admin configuration.

## 10. Files Involved

| File | Responsibility |
|---|---|
| `scripts/products.js` | Fetches/caches the query index, normalizes products, matches search terms, creates product cards, and renders category grids. |
| `blocks/header/header.js` | Creates header search input, autocomplete suggestions, and search submission behavior. |
| `blocks/search/search.js` | Reads `q`, updates results as the user types, and renders search states/results. |
| `blocks/product-list/product-list.js` | Infers category from the current route and invokes the shared product renderer. |
| `blocks/product-grid/product-grid.js` | Resolves an authored or route-based category and invokes the shared product renderer. |
| `blocks/pdp/pdp.js` | Resolves product IDs/paths for the shared product detail page; keeps authored fallback behavior. |
| `helix-query.yaml` | Legacy local config reference; not the source of truth for live Index Admin. |

## 11. Demo Walkthrough

1. Open a category such as `/kids` and show cards sourced from `/query-index.json`.
2. Open `/query-index.json` in another tab to show the indexed product fields and `path`.
3. Use the header field to type `dino`; show the suggestion and select it.
4. On the PDP, point out that the URL uses `/product?id=<slug>` while the index record keeps its authored path.
5. Return to the header, submit `kids dino`, and show `/search?q=kids%20dino`.
6. Explain that all filtering happens in browser JavaScript against the cached index response; no remote full-text search engine is involved.
7. Show the DA page metadata and explain: publish page, configure extracted fields in Index Admin, then reindex.

### Short demo explanation

> “DA is our content source. EDS publishes product pages and indexes selected metadata into `/query-index.json`. Shared JavaScript fetches that index once for the current page, validates and normalizes the product records, and then the category list, autocomplete, and Search page reuse the same data. This keeps content changes authorable while the rendering and search behavior stay in reusable frontend code.”
