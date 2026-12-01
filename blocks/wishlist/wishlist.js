const CART_KEY = 'fashionhub-cart';
const WISHLIST_KEY = 'fashionhub-wishlist';

function readStore(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`Unable to read ${key}`, error);
    return [];
  }
}

function writeStore(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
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

function formatINR(amount) {
  return `₹${Math.max(0, Math.round(Number(amount) || 0)).toLocaleString('en-IN')}`;
}

function makeButton(text, className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  return button;
}

export default function decorate(block) {
  function render() {
    const items = readStore(WISHLIST_KEY);
    block.replaceChildren();

    const heading = document.createElement('div');
    heading.className = 'wishlist-heading';
    const title = document.createElement('h1');
    title.textContent = 'My Wishlist';
    const count = document.createElement('p');
    count.textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
    heading.append(title, count);
    block.append(heading);

    const status = document.createElement('p');
    status.className = 'wishlist-message';
    status.setAttribute('aria-live', 'polite');

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'wishlist-empty';
      const message = document.createElement('p');
      message.textContent = 'Your wishlist is empty. Save items you love and find them here.';
      const shopLink = document.createElement('a');
      shopLink.className = 'wishlist-shop-link';
      shopLink.href = '/women';
      shopLink.textContent = 'EXPLORE PRODUCTS';
      empty.append(message, shopLink);
      block.append(empty, status);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'wishlist-grid';

    items.forEach((item, index) => {
      const card = document.createElement('article');
      card.className = 'wishlist-card';

      const media = document.createElement('a');
      media.className = 'wishlist-media';
      media.href = item.url || `/product?id=${encodeURIComponent(item.id || '')}`;
      if (item.image) {
        const image = document.createElement('img');
        image.src = item.image;
        image.alt = item.name || 'Saved product';
        image.loading = 'lazy';
        media.append(image);
      } else {
        media.textContent = 'Product image unavailable';
      }

      const details = document.createElement('div');
      details.className = 'wishlist-details';
      const name = document.createElement('h2');
      name.textContent = item.name || 'Product';

      const price = document.createElement('div');
      price.className = 'wishlist-price';
      const currentPrice = document.createElement('strong');
      currentPrice.textContent = formatINR(item.price);
      price.append(currentPrice);
      if (Number(item.mrp) > Number(item.price)) {
        const mrp = document.createElement('del');
        mrp.textContent = formatINR(item.mrp);
        price.append(mrp);
      }

      const sizeLabel = document.createElement('label');
      sizeLabel.className = 'wishlist-size-label';
      sizeLabel.textContent = 'Size';
      const sizeSelect = document.createElement('select');
      sizeSelect.setAttribute('aria-label', `Size for ${item.name || 'product'}`);
      const sizes = (Array.isArray(item.sizes)
        ? item.sizes
        : String(item.sizes || '').split(/[,\n/]+/))
        .map((size) => String(size).trim())
        .filter(Boolean);
      if (!sizes.length) sizes.push(item.size || 'One Size');
      sizes.forEach((size) => {
        const option = document.createElement('option');
        option.value = size;
        option.textContent = size;
        option.selected = item.size === size;
        sizeSelect.append(option);
      });
      sizeLabel.append(sizeSelect);

      const actions = document.createElement('div');
      actions.className = 'wishlist-actions';
      const addButton = makeButton('MOVE TO BAG', 'wishlist-add-button');
      const removeButton = makeButton('REMOVE', 'wishlist-remove-button');
      addButton.addEventListener('click', () => {
        const selectedSize = sizeSelect.value;
        const cart = readStore(CART_KEY);
        const existing = cart.find((entry) => entry.id === item.id && entry.size === selectedSize);
        if (existing) {
          existing.qty = (Number(existing.qty) || 1) + 1;
        } else {
          cart.push({ ...item, size: selectedSize, qty: 1 });
        }
        if (!writeStore(CART_KEY, cart)) {
          status.textContent = 'This item could not be moved to your bag. Please try again.';
          return;
        }
        const remainingItems = items.filter((_, itemIndex) => itemIndex !== index);
        if (!writeStore(WISHLIST_KEY, remainingItems)) {
          status.textContent = 'The item was added to your bag but could not be removed from your wishlist.';
          return;
        }
        window.location.assign('/cart');
      });
      removeButton.addEventListener('click', () => {
        const remainingItems = items.filter((_, itemIndex) => itemIndex !== index);
        if (writeStore(WISHLIST_KEY, remainingItems)) render();
        else status.textContent = 'This item could not be removed. Please try again.';
      });

      actions.append(addButton, removeButton);
      details.append(name, price, sizeLabel, actions);
      card.append(media, details);
      grid.append(card);
    });

    block.append(grid, status);
  }

  render();
}
