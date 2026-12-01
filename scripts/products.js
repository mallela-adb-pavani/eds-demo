let productsPromise;

const PRODUCT_CATEGORIES = new Set(['men', 'women', 'kids', 'beauty']);

// Product image metadata may refer to local paths that are not published assets.
const PRODUCT_IMAGE_FALLBACKS = {
  'nike-tshirt': './media_1bb093776a4914d78ec10e46841876bb0773a0dc6.jpg?width=750&format=jpg&optimize=medium',
  'levis-jeans': './media_1fd9fb143240f80ee3f33e7d1093c17526f431dc2.jpg?width=750&format=jpg&optimize=medium',
  'puma-sneakers': './media_1a26f08ef1cceff11b89bb8a2377ca6f033d91b58.jpg?width=750&format=jpg&optimize=medium',
  'adidas-jacket': './media_1a4347077512e6d7422c7c08c608d0b4f424c8110.jpg?width=750&format=jpg&optimize=medium',
  'floral-summer-dress': './media_1f5c27c9edc439613f2a571ea71b61fece3a822c3.png?width=750&format=png&optimize=medium',
  'classic-black-blazer': './media_13ff5b960f1375d3a78cf69ac019cb60eedcca582.png?width=750&format=png&optimize=medium',
  'ethnic-kurti-set': './media_1a3df2d19ffe99d32497f56ddbdcd352a1ea6b96b.png?width=750&format=png&optimize=medium',
  'elegant-red-top': './media_1cf0bfcaa232568d03bb1a94d4ab0e9f90b63db3d.png?width=750&format=png&optimize=medium',
  'kids-dino-tshirt': './media_1e27aedae321b61f79adb6ae62df1b4cc80a75643.png?width=750&format=png&optimize=medium',
  'kids-pink-frock': './media_1a6137e62f51df48cc411a0d0925aca5116be0aa3.png?width=750&format=png&optimize=medium',
  'kids-denim-dungaree': './media_10709888464b55fc57a506cf92d19ab2d5d285710.png?width=750&format=png&optimize=medium',
  'kids-kurta-set': './media_17365ae2e084552f7956172419ac753b66dcd8eed.png?width=750&format=png&optimize=medium',
  'hydrating-face-serum': './media_1f40703053bbc9e8d730a2099c637a40e276ab9f1.jpg?width=750&format=jpg&optimize=medium',
  'matte-lipstick-set': './media_17a3f57ccfd3adcd3608fd48335ecdf812fae0022.jpg?width=750&format=jpg&optimize=medium',
  'premium-perfume': './media_162ee7fb650aed67ccb007f737fca28d15d676d0b.jpg?width=750&format=jpg&optimize=medium',
  'complete-makeup-kit': './media_1a2200f962541c81ea0a332bf0d3fda69afdd1b08.jpg?width=750&format=jpg&optimize=medium',
};

function readField(row, ...names) {
  const normalizeKey = (key) => key.toLowerCase().replace(/[\s_-]/g, '');
  const fields = Object.keys(row);
  const key = names
    .map((name) => fields.find((field) => normalizeKey(field) === normalizeKey(name)))
    .find(Boolean);
  return key && row[key] !== null && row[key] !== undefined ? row[key] : '';
}

export function normalizeProductPath(value) {
  const path = String(value || '').trim();
  if (!path) return '';

  try {
    return new URL(path, window.location.origin).pathname
      .replace(/\/+$/, '')
      .replace(/\.html?$/i, '') || '/';
  } catch {
    return path.split(/[?#]/)[0].replace(/\/+$/, '').replace(/\.html?$/i, '');
  }
}

function normalizeSlug(value, path) {
  const source = String(value || '').trim() || normalizeProductPath(path);
  const segment = source.split(/[/?#]/).filter(Boolean).pop() || '';
  let slug = segment;
  try {
    slug = decodeURIComponent(segment);
  } catch {
    // Keep the original segment if it contains invalid URL encoding.
  }
  return slug.replace(/\.html?$/i, '').trim().toLowerCase();
}

export function parseAmount(value) {
  const amount = Number(String(value || '').replace(/,/g, '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(amount) ? amount : 0;
}

export function formatINR(value) {
  return `₹${parseAmount(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function getDiscountPercent(product) {
  const discount = parseAmount(product.discount);
  if (discount > 0) return discount;
  if (product.mrp > product.price && product.mrp) {
    return Math.round(((product.mrp - product.price) / product.mrp) * 100);
  }
  return 0;
}

export function getProductUrl(slug, category, path) {
  const productPath = normalizeProductPath(path);
  const categoryPrefix = `/products/${category}/`;
  if (productPath.toLowerCase().startsWith(categoryPrefix)
    && normalizeSlug('', productPath) === slug.toLowerCase()) {
    return productPath;
  }
  if (category && slug) {
    return `${categoryPrefix}${encodeURIComponent(slug)}`;
  }
  return `/product?id=${encodeURIComponent(slug)}`;
}

export function searchProducts(products, query) {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/)
    .filter(Boolean);
  if (!terms.length) return [];

  return products.filter((product) => {
    const searchableText = [
      product.name,
      product.brand,
      product.slug,
      product.category,
      product.description,
    ].join(' ').toLowerCase();
    return terms.every((term) => searchableText.includes(term));
  });
}

export function resolveProductImage(source) {
  const image = String(source || '').trim();
  if (!image) return '';
  return new URL(image, `${window.location.origin}/`).href;
}

export function normalizeProduct(row) {
  if (!row || typeof row !== 'object') return null;

  const path = normalizeProductPath(readField(row, 'path', 'url'));
  const slug = normalizeSlug(readField(row, 'slug', 'id'), path);
  const category = String(readField(row, 'category')).trim().toLowerCase();
  const price = parseAmount(readField(row, 'price'));
  if (!slug || !PRODUCT_CATEGORIES.has(category) || price <= 0) return null;

  const name = String(readField(row, 'title', 'name')).trim() || slug;
  const brand = String(readField(row, 'brand')).trim();
  const mrp = parseAmount(readField(row, 'mrp'));
  const sizesValue = readField(row, 'sizes');
  const sizes = (Array.isArray(sizesValue) ? sizesValue : String(sizesValue || '').split(/[,\n/]+/))
    .map((size) => String(size).trim())
    .filter(Boolean);
  const image = String(readField(row, 'image')).trim();
  const imageSource = /\/images\//i.test(image) ? PRODUCT_IMAGE_FALLBACKS[slug] || image : image;
  const images = [imageSource, readField(row, 'image2')]
    .map((imageValue) => resolveProductImage(imageValue))
    .filter(Boolean)
    .map((src, index) => ({ src, alt: `${name}${index ? ` - view ${index + 1}` : ''}` }));

  return {
    id: slug,
    slug,
    category,
    brand,
    name,
    price,
    priceText: formatINR(price),
    mrp,
    mrpText: mrp ? formatINR(mrp) : '',
    discount: String(readField(row, 'discount')).replace(/%/g, '').trim(),
    rating: String(readField(row, 'rating')).trim(),
    ratingCount: String(readField(row, 'ratingCount')).trim(),
    description: String(readField(row, 'description')).trim(),
    sizes,
    images,
    image: images.length ? images[0].src : '',
    path,
    url: getProductUrl(slug, category, path),
  };
}

export function getProducts() {
  if (!productsPromise) {
    productsPromise = fetch('/query-index.json')
      .then((response) => {
        if (!response.ok) throw new Error(`Product query-index request failed (${response.status})`);
        return response.json();
      })
      .then((index) => {
        const rows = Array.isArray(index) ? index : index && index.data;
        if (!Array.isArray(rows)) throw new Error('Product query-index does not contain a data array');
        const products = new Map();
        rows.forEach((row) => {
          const product = normalizeProduct(row);
          if (!product) return;

          const key = `${product.category}/${product.slug}`;
          const existing = products.get(key);
          const canonicalPath = `/products/${product.category}/${product.slug}`;
          const isCanonicalPath = product.path.toLowerCase() === canonicalPath;
          const existingIsCanonical = existing
            && existing.product.path.toLowerCase() === canonicalPath;
          if (!existing || (isCanonicalPath && !existingIsCanonical)) {
            products.set(key, { row, product });
          }
        });
        return [...products.values()].map(({ row }) => row);
      })
      .catch((error) => {
        productsPromise = null;
        throw error;
      });
  }
  return productsPromise;
}

export function createProductCard(product) {
  const card = document.createElement('article');
  card.className = 'commerce-product-card';

  const link = document.createElement('a');
  link.className = 'commerce-product-card-link';
  link.href = product.url;

  const media = document.createElement('div');
  media.className = 'commerce-product-card-media';
  if (product.image) {
    const image = document.createElement('img');
    image.src = product.image;
    image.alt = product.images.length ? product.images[0].alt : product.name;
    image.loading = 'lazy';
    media.append(image);
  } else {
    media.classList.add('commerce-product-card-placeholder');
    media.textContent = 'Image unavailable';
  }

  const details = document.createElement('div');
  details.className = 'commerce-product-card-details';

  if (product.brand) {
    const brand = document.createElement('p');
    brand.className = 'commerce-product-card-brand';
    brand.textContent = product.brand;
    details.append(brand);
  }

  const title = document.createElement('h3');
  title.className = 'commerce-product-card-title';
  title.textContent = product.name;
  details.append(title);

  const pricing = document.createElement('div');
  pricing.className = 'commerce-product-card-pricing';

  const currentPrice = document.createElement('strong');
  currentPrice.textContent = product.priceText;
  pricing.append(currentPrice);

  if (product.mrp > product.price) {
    const mrp = document.createElement('del');
    mrp.textContent = product.mrpText;
    pricing.append(mrp);
  }

  const discount = getDiscountPercent(product);
  if (discount) {
    const discountLabel = document.createElement('span');
    discountLabel.className = 'commerce-product-card-discount';
    discountLabel.textContent = `${discount}% OFF`;
    pricing.append(discountLabel);
  }
  details.append(pricing);

  if (product.rating) {
    const rating = document.createElement('p');
    rating.className = 'commerce-product-card-rating';
    rating.textContent = `${product.rating} ★${product.ratingCount ? ` | ${product.ratingCount}` : ''}`;
    details.append(rating);
  }

  link.append(media, details);
  card.append(link);
  return card;
}

export async function renderProductCards(block, category) {
  const message = document.createElement('p');
  message.className = 'product-grid-message';
  message.setAttribute('role', 'status');
  message.textContent = 'Loading products…';
  block.replaceChildren(message);

  try {
    const products = (await getProducts())
      .map(normalizeProduct)
      .filter((product) => product && (category === 'all' || product.category === category));

    if (!products.length) {
      message.textContent = 'No products found in this category yet.';
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'product-grid-list';
    products.forEach((product) => grid.append(createProductCard(product)));
    block.replaceChildren(grid);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to load products for the product grid', error);
    message.className = 'product-grid-message product-grid-error';
    message.setAttribute('role', 'alert');
    message.textContent = 'Products could not be loaded. Please try again later.';
  }
}
