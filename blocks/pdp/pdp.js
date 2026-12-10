import {
  createProductCard,
  getProducts,
  normalizeProduct,
  normalizeProductPath,
} from '../../scripts/products.js';

const CART_KEY = 'fashionhub-cart';
const WISHLIST_KEY = 'fashionhub-wishlist';

function readStorage(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (key === CART_KEY) {
      window.dispatchEvent(new CustomEvent('fashionhub:cart-updated'));
    } else if (key === WISHLIST_KEY) {
      window.dispatchEvent(new CustomEvent('fashionhub:wishlist-updated'));
    }
    return true;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`Unable to save ${key}`, error);
    return false;
  }
}

function parsePrice(text) {
  const match = String(text).replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

function getProductData(block) {
  const images = [...block.querySelectorAll('img')]
    .map((img) => ({
      src: img.currentSrc || img.src,
      alt: img.alt,
    }))
    .filter((item) => Boolean(item.src));

  const text = block.textContent || '';
  const nameEl = block.querySelector('h1, h2, h3') || block.querySelector('p, h4, strong');
  const name = nameEl ? nameEl.textContent.trim() : 'Product';

  const prices = [...text.matchAll(/₹\s*[\d,]+(?:\.\d{1,2})?/g)].map((match) => match[0]);
  const priceText = prices[0] || '₹0';
  const price = parsePrice(priceText);
  const mrpText = prices[1] || '';
  const mrp = parsePrice(mrpText);

  const discountMatch = text.match(/(\d{1,2})\s*%\s*off/i);
  const ratingMatch = text.match(/\b([0-5](?:\.\d)?)\s*(?:★|star|stars)?\s*[|·-]\s*([\d,.]+k?)\s*ratings?/i);

  const sizeMatch = text.match(/Sizes?\s*:\s*([A-Z0-9,\s/]+)/i);
  const sizes = sizeMatch
    ? sizeMatch[1].split(/[,\s/]+/).map((s) => s.trim()).filter(Boolean)
    : ['S', 'M', 'L', 'XL'];

  const paragraphs = [...block.querySelectorAll('p')]
    .map((p) => (p.innerText || p.textContent).replace(/\s+/g, ' ').trim())
    .filter((p) => p
      && !/^sizes?\s*:/i.test(p)
      && !/^seller\s*:/i.test(p)
      && !/^inclusive of all taxes$/i.test(p)
      && !/^₹\s*[\d,]+/i.test(p)
      && !/^MRP\s*₹/i.test(p)
      && !/^\d{1,2}\s*%\s*off$/i.test(p)
      && !/^select size\b/i.test(p)
      && !/^delivery options\b/i.test(p)
      && !/^✓/.test(p)
      && !/\b[0-5](?:\.\d)?\s*[|·-]\s*[\d,.]+k?\s*ratings?\b/i.test(p)
      && p !== name
      && p !== priceText
      && p !== mrpText);

  const description = paragraphs[0] || 'Premium quality fashion pick from FashionHub.';

  const id = window.location.pathname.replace(/\//g, '-').replace(/^-|-$/g, '')
    || name.toLowerCase().replace(/\s+/g, '-');

  return {
    id,
    name,
    brand: 'FashionHub',
    category: '',
    price,
    priceText,
    mrpText,
    mrp,
    discount: discountMatch ? discountMatch[1] : '',
    rating: ratingMatch ? ratingMatch[1] : '',
    ratingCount: ratingMatch ? ratingMatch[2] : '',
    description,
    sizes,
    images,
    image: images.length ? images[0].src : '',
    url: window.location.pathname,
  };
}

function getAuthoredProductSections(block, description) {
  return [...block.querySelectorAll('h4')].map((heading) => {
    const section = {
      title: heading.textContent.trim(),
      paragraphs: [],
      lists: [],
    };
    let sibling = heading.nextElementSibling;

    while (sibling && sibling.tagName !== 'H4') {
      if (sibling.tagName === 'P') {
        const text = (sibling.innerText || sibling.textContent).replace(/\s+/g, ' ').trim();
        if (text && text !== description) section.paragraphs.push(text);
      } else if (sibling.matches('ul, ol')) {
        const items = [...sibling.querySelectorAll('li')]
          .map((item) => item.textContent.trim())
          .filter(Boolean);
        if (items.length) section.lists.push({ ordered: sibling.tagName === 'OL', items });
      }
      sibling = sibling.nextElementSibling;
    }

    return section;
  }).filter((section) => section.paragraphs.length || section.lists.length);
}

function appendAuthoredProductSections(block, sections) {
  if (!sections.length) return;

  const container = document.createElement('div');
  container.className = 'pdp-product-info';

  sections.forEach((sectionData) => {
    const section = document.createElement('section');
    section.className = 'pdp-info-section';

    const heading = document.createElement('h2');
    heading.textContent = sectionData.title;
    section.append(heading);

    sectionData.paragraphs.forEach((text) => {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      section.append(paragraph);
    });

    sectionData.lists.forEach((listData) => {
      const list = document.createElement(listData.ordered ? 'ol' : 'ul');
      listData.items.forEach((text) => {
        const item = document.createElement('li');
        item.textContent = text;
        list.append(item);
      });
      section.append(list);
    });

    container.append(section);
  });

  block.append(container);
}

async function appendRelatedProducts(block, product, rows) {
  const section = document.createElement('section');
  section.className = 'pdp-related';

  const heading = document.createElement('h2');
  heading.textContent = 'Related Products';
  section.append(heading);

  const grid = document.createElement('div');
  grid.className = 'pdp-related-grid';

  try {
    const productRows = rows || await getProducts();
    const normalized = productRows.map(normalizeProduct).filter(Boolean);
    const currentProduct = normalized.find(
      (item) => item.id.toLowerCase() === String(product.id).toLowerCase(),
    );
    const category = product.category || (currentProduct && currentProduct.category);
    const related = category
      ? normalized.filter((item) => item.category === category
        && item.id.toLowerCase() !== String(product.id).toLowerCase()).slice(0, 4)
      : [];

    if (related.length) {
      related.forEach((item) => grid.append(createProductCard(item)));
      section.append(grid);
    } else {
      const message = document.createElement('p');
      message.className = 'pdp-related-message';
      message.textContent = 'No related products found.';
      section.append(message);
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to load related products', error);
    const message = document.createElement('p');
    message.className = 'pdp-related-message pdp-related-error';
    message.setAttribute('role', 'alert');
    message.textContent = 'Related products could not be loaded.';
    section.append(message);
  }

  block.append(section);
}

export default async function decorate(block) {
  const search = new URLSearchParams(window.location.search);
  const requestedId = search.get('id');
  const hasProductId = requestedId !== null;
  const isProductPage = normalizeProductPath(window.location.pathname)
    .toLowerCase()
    .startsWith('/products/');
  const usesIndexedProduct = hasProductId || isProductPage;
  let productRows = null;
  let product;

  if (usesIndexedProduct) {
    try {
      productRows = await getProducts();
      const requestedProduct = hasProductId ? requestedId : window.location.pathname;
      const requestedPath = normalizeProductPath(requestedProduct).toLowerCase();
      const requestedSlug = requestedPath.split('/').filter(Boolean).pop() || '';
      const row = productRows.find((item) => {
        const productRow = normalizeProduct(item);
        if (!productRow) return false;
        if (isProductPage) return productRow.path.toLowerCase() === requestedPath;
        return productRow.id.toLowerCase() === requestedSlug
          || productRow.id.toLowerCase() === requestedId.trim().toLowerCase()
          || productRow.path.toLowerCase() === requestedPath;
      });
      if (!row) throw new Error(`No product found for path "${requestedPath}"`);
      product = normalizeProduct(row);
      if (!product) throw new Error(`Product at "${requestedPath}" is missing a slug`);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Unable to load the requested product', error);
      const message = document.createElement('p');
      message.className = 'pdp-error';
      message.setAttribute('role', 'alert');
      message.textContent = 'This product could not be loaded. Please try again later.';
      block.replaceChildren(message);
      return;
    }
  } else {
    product = getProductData(block);
  }

  const authoredSections = usesIndexedProduct
    ? []
    : getAuthoredProductSections(block, product.description);
  block.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'pdp-wrapper';

  const gallery = document.createElement('div');
  gallery.className = 'pdp-gallery';
  if (product.images.length === 1) gallery.classList.add('pdp-gallery-single');

  product.images.forEach((image, index) => {
    const media = document.createElement('div');
    media.className = 'pdp-media';
    const img = document.createElement('img');
    img.src = image.src;
    img.alt = image.alt || `${product.name} - view ${index + 1}`;
    img.loading = index < 2 ? 'eager' : 'lazy';
    media.append(img);
    gallery.append(media);
  });

  const details = document.createElement('div');
  details.className = 'pdp-details';

  const brand = document.createElement('p');
  brand.className = 'pdp-brand';
  brand.textContent = product.brand || 'FashionHub';

  const title = document.createElement('h1');
  title.textContent = product.name;
  details.append(brand, title);

  if (product.rating) {
    const rating = document.createElement('p');
    rating.className = 'pdp-rating';
    const score = document.createElement('strong');
    score.append(document.createTextNode(`${product.rating} `));
    const star = document.createElement('span');
    star.setAttribute('aria-hidden', 'true');
    star.textContent = '★';
    score.append(star);
    rating.append(score);
    if (product.ratingCount) {
      const count = document.createElement('span');
      count.textContent = `${product.ratingCount} Ratings`;
      rating.append(count);
    }
    details.append(rating);
  }

  const price = document.createElement('div');
  price.className = 'pdp-price';
  const currentPrice = document.createElement('strong');
  currentPrice.textContent = product.priceText;
  price.append(currentPrice);

  if (product.mrpText) {
    const mrp = document.createElement('del');
    mrp.textContent = product.mrpText;
    price.append(mrp);
  }

  if (product.discount) {
    const discount = document.createElement('span');
    discount.className = 'pdp-discount';
    discount.textContent = `(${product.discount}% OFF)`;
    price.append(discount);
  } else if (product.mrp > product.price && product.mrp) {
    const discount = document.createElement('span');
    discount.className = 'pdp-discount';
    discount.textContent = `(${Math.round(((product.mrp - product.price) / product.mrp) * 100)}% OFF)`;
    price.append(discount);
  }
  details.append(price);

  const taxNote = document.createElement('p');
  taxNote.className = 'pdp-tax-note';
  taxNote.textContent = 'Inclusive of all taxes';
  details.append(taxNote);

  const description = document.createElement('p');
  description.className = 'pdp-description';
  description.textContent = product.description;
  details.append(description);

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'button primary pdp-add';
  addBtn.disabled = true;
  addBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l1 13H5L6 8Zm3 0V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Add to Bag';

  const msg = document.createElement('p');
  msg.className = 'pdp-message';
  msg.setAttribute('aria-live', 'polite');

  const sizeWrap = document.createElement('div');
  sizeWrap.className = 'pdp-sizes';

  const sizeHeader = document.createElement('div');
  sizeHeader.className = 'pdp-size-header';
  sizeHeader.innerHTML = '<p class="pdp-label">Select Size</p><button class="pdp-size-guide" type="button" aria-expanded="false">Size Guide ›</button>';

  const sizeGuide = document.createElement('p');
  sizeGuide.className = 'pdp-size-guide-content';
  sizeGuide.hidden = true;
  sizeGuide.textContent = `Available sizes: ${product.sizes.join(', ')}. Choose your usual size for a comfortable fit.`;

  sizeHeader.querySelector('.pdp-size-guide').addEventListener('click', (event) => {
    const button = event.currentTarget;
    const expanded = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!expanded));
    sizeGuide.hidden = expanded;
  });

  const sizeOptions = document.createElement('div');
  sizeOptions.className = 'pdp-size-options';
  let selectedSize = '';
  const isSelectedItemInBag = () => {
    const bagItems = readStorage(CART_KEY).filter((item) => item.id === product.id);
    return selectedSize
      ? bagItems.some((item) => item.size === selectedSize)
      : bagItems.length > 0;
  };
  const updateAddButton = () => {
    const isInBag = isSelectedItemInBag();
    addBtn.disabled = !isInBag && !selectedSize;
    addBtn.setAttribute('aria-label', isInBag ? 'Go to bag' : 'Add to bag');
    addBtn.innerHTML = isInBag
      ? '<span>Go to Bag</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l1 13H5L6 8Zm3 0V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Add to Bag';
  };

  updateAddButton();

  product.sizes.forEach((size) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pdp-size';
    btn.setAttribute('aria-label', `Select size ${size}`);
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = size;
    btn.addEventListener('click', () => {
      selectedSize = size;
      sizeOptions.querySelectorAll('.pdp-size').forEach((b) => {
        b.classList.remove('selected');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('selected');
      btn.setAttribute('aria-pressed', 'true');
      updateAddButton();
      msg.textContent = `Size ${size} selected.`;
    });
    sizeOptions.append(btn);
  });
  if (!product.sizes.length) {
    const unavailable = document.createElement('p');
    unavailable.className = 'pdp-size-unavailable';
    unavailable.textContent = 'Size options are unavailable for this product.';
    sizeOptions.append(unavailable);
  }
  sizeWrap.append(sizeHeader, sizeGuide, sizeOptions);

  const actions = document.createElement('div');
  actions.className = 'pdp-actions';

  const initialWishlist = readStorage(WISHLIST_KEY);
  const isInitiallyWishlisted = initialWishlist.some((item) => item.id === product.id);

  const wishlistBtn = document.createElement('button');
  wishlistBtn.type = 'button';
  wishlistBtn.className = 'pdp-wishlist';
  wishlistBtn.setAttribute('aria-pressed', String(isInitiallyWishlisted));
  wishlistBtn.innerHTML = isInitiallyWishlisted
    ? '<span aria-hidden="true">♥</span> Wishlisted'
    : '<span aria-hidden="true">♡</span> Wishlist';

  wishlistBtn.addEventListener('click', () => {
    const wishlist = readStorage(WISHLIST_KEY);
    const existsIndex = wishlist.findIndex((item) => item.id === product.id);
    const added = existsIndex === -1;

    if (added) {
      wishlist.push({
        id: product.id,
        brand: product.brand,
        category: product.category,
        name: product.name,
        price: product.price,
        priceText: product.priceText,
        mrp: product.mrp || 0,
        image: product.image,
        sizes: product.sizes,
        url: product.url,
      });
    } else {
      wishlist.splice(existsIndex, 1);
    }

    if (!writeStorage(WISHLIST_KEY, wishlist)) {
      msg.textContent = 'Your wishlist could not be updated. Please try again.';
      return;
    }
    wishlistBtn.setAttribute('aria-pressed', String(added));
    wishlistBtn.innerHTML = added
      ? '<span aria-hidden="true">♥</span> Wishlisted'
      : '<span aria-hidden="true">♡</span> Wishlist';
  });

  addBtn.addEventListener('click', () => {
    if (isSelectedItemInBag()) {
      window.location.assign('/cart');
      return;
    }
    if (!selectedSize) {
      msg.textContent = 'Please select a size before adding this item to your bag.';
      return;
    }
    const cart = readStorage(CART_KEY);
    const existing = cart.find((item) => item.id === product.id && item.size === selectedSize);
    if (existing) {
      existing.qty = (Number(existing.qty) || 1) + 1;
      if (!existing.mrp && product.mrp) existing.mrp = product.mrp;
    } else {
      cart.push({
        id: product.id,
        brand: product.brand,
        category: product.category,
        name: product.name,
        price: product.price,
        priceText: product.priceText,
        mrp: product.mrp || 0,
        image: product.image,
        sizes: product.sizes,
        size: selectedSize,
        qty: 1,
        url: product.url,
      });
    }
    if (!writeStorage(CART_KEY, cart)) {
      msg.textContent = 'This item could not be added to your bag. Please try again.';
      return;
    }
    updateAddButton();
    msg.textContent = `Added to your bag in size ${selectedSize}.`;
  });

  window.addEventListener('fashionhub:cart-updated', updateAddButton);
  window.addEventListener('storage', (event) => {
    if (event.key === CART_KEY) updateAddButton();
  });

  actions.append(addBtn, wishlistBtn);

  const seller = document.createElement('p');
  seller.className = 'pdp-seller';
  seller.innerHTML = '<strong>Seller:</strong> FashionHub';

  details.append(sizeWrap, actions, msg, seller);
  wrapper.append(gallery, details);
  block.append(wrapper);
  appendAuthoredProductSections(block, authoredSections);
  await appendRelatedProducts(block, product, productRows);
}
