import {
  formatAccountAddress,
  getAccountAddresses,
} from '../../scripts/account.js';

const CART_KEY = 'fashionhub-cart';
const ORDERS_KEY = 'fashionhub-orders';
const CHECKOUT_KEY = 'fashionhub-checkout-selection';
const LAST_ORDER_KEY = 'fashionhub-last-order';

function readArray(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function readCheckoutSelection() {
  try {
    const value = JSON.parse(sessionStorage.getItem(CHECKOUT_KEY));
    return value && Array.isArray(value.selectedIds) ? value : null;
  } catch {
    return null;
  }
}

function formatINR(amount) {
  return `₹${Math.max(0, Math.round(Number(amount) || 0)).toLocaleString('en-IN')}`;
}

function addText(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function formatOrderDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '') : date.toLocaleDateString('en-IN');
}

function renderOrders(block, onBack) {
  const orders = readArray(localStorage, ORDERS_KEY);
  block.replaceChildren();

  const section = document.createElement('section');
  section.className = 'checkout-orders';
  addText(section, 'h1', '', 'My Orders');
  addText(section, 'p', 'checkout-orders-intro', 'Your recent orders are listed below.');

  if (!orders.length) {
    addText(section, 'p', 'checkout-orders-empty', 'No orders found.');
  } else {
    const list = document.createElement('div');
    list.className = 'checkout-orders-list';
    orders.forEach((order) => {
      const card = document.createElement('article');
      card.className = 'checkout-history-order';
      const header = document.createElement('div');
      header.className = 'checkout-history-order-header';
      addText(header, 'strong', '', `Order #${order.orderId || '—'}`);
      const orderDate = addText(header, 'time', '', formatOrderDate(order.date));
      orderDate.dateTime = String(order.date || '');
      card.append(header);
      addText(
        card,
        'p',
        'checkout-history-order-total',
        `Total: ${formatINR(order.total)}`,
      );
      if (order.deliveryAddress) {
        const address = document.createElement('address');
        address.className = 'checkout-history-order-address';
        addText(address, 'strong', '', `Delivering to ${order.deliveryAddress.fullName}`);
        addText(address, 'span', '', formatAccountAddress(order.deliveryAddress));
        card.append(address);
      }

      const items = document.createElement('ul');
      items.className = 'checkout-history-items';
      (Array.isArray(order.items) ? order.items : []).forEach((item) => {
        addText(
          items,
          'li',
          '',
          `${item.name || 'Product'} · Size ${item.size || '—'} · Qty ${Number(item.qty) || 1}`,
        );
      });
      card.append(items);
      list.append(card);
    });
    section.append(list);
  }

  const actions = document.createElement('div');
  actions.className = 'checkout-actions';
  const backButton = document.createElement('button');
  backButton.type = 'button';
  backButton.textContent = 'BACK TO ORDER CONFIRMATION';
  backButton.addEventListener('click', onBack);
  const shopLink = document.createElement('a');
  shopLink.href = '/';
  shopLink.textContent = 'CONTINUE SHOPPING';
  actions.append(backButton, shopLink);
  section.append(actions);
  block.append(section);
}

function renderConfirmation(block, order) {
  block.replaceChildren();
  const confirmation = document.createElement('section');
  confirmation.className = 'checkout-confirmation';
  addText(confirmation, 'div', 'checkout-success-mark', '✓');
  addText(confirmation, 'h1', '', 'Order placed successfully');
  addText(confirmation, 'p', '', `Order ID: ${order.orderId}`);
  addText(
    confirmation,
    'p',
    '',
    `${order.itemCount} ${order.itemCount === 1 ? 'item' : 'items'} · ${formatINR(order.total)}`,
  );
  if (order.deliveryAddress) {
    const deliveryAddress = document.createElement('address');
    deliveryAddress.className = 'checkout-confirmation-address';
    addText(deliveryAddress, 'strong', '', `Delivering to ${order.deliveryAddress.fullName}`);
    addText(deliveryAddress, 'span', '', formatAccountAddress(order.deliveryAddress));
    confirmation.append(deliveryAddress);
  }
  const actions = document.createElement('div');
  actions.className = 'checkout-actions';
  const viewOrders = document.createElement('button');
  viewOrders.type = 'button';
  viewOrders.textContent = 'VIEW MY ORDERS';
  viewOrders.addEventListener('click', () => {
    renderOrders(block, () => renderConfirmation(block, order));
  });
  const shopLink = document.createElement('a');
  shopLink.href = '/';
  shopLink.textContent = 'CONTINUE SHOPPING';
  actions.append(viewOrders, shopLink);
  confirmation.append(actions);
  block.append(confirmation);
}

export default function decorate(block) {
  let cart = readArray(localStorage, CART_KEY);
  const selection = readCheckoutSelection();
  const selectedIds = new Set(
    selection
      ? selection.selectedIds.filter((index) => Number.isInteger(index))
      : cart.map((_, i) => i),
  );
  const selectedItems = cart.filter((_, index) => selectedIds.has(index));
  const addresses = getAccountAddresses();

  if (!selectedItems.length) {
    let lastOrder;
    try {
      lastOrder = JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY));
    } catch {
      lastOrder = null;
    }
    if (lastOrder) {
      renderConfirmation(block, lastOrder);
      return;
    }
    block.replaceChildren();
    const empty = document.createElement('section');
    empty.className = 'checkout-empty';
    addText(empty, 'h1', '', 'Your bag is empty');
    addText(empty, 'p', '', 'Add products to your bag before reviewing your order.');
    const shopLink = document.createElement('a');
    shopLink.href = '/women';
    shopLink.textContent = 'CONTINUE SHOPPING';
    empty.append(shopLink);
    block.append(empty);
    return;
  }

  const totalSelling = selectedItems.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1),
    0,
  );
  const totalMrp = selectedItems.reduce((sum, item) => {
    const sellingPrice = Number(item.price) || 0;
    const mrp = Number(item.mrp) > sellingPrice
      ? Number(item.mrp)
      : Math.round(sellingPrice * 1.35);
    return sum + mrp * (Number(item.qty) || 1);
  }, 0);
  const discount = Math.max(0, totalMrp - totalSelling);
  const couponDiscount = Math.min(Number(selection && selection.couponDiscount) || 0, totalSelling);
  const donation = Number(selection && selection.donation) || 0;
  const platformFee = Number(selection && selection.platformFee) || 0;
  const total = Math.max(0, totalSelling - couponDiscount + donation + platformFee);

  block.replaceChildren();
  const layout = document.createElement('div');
  layout.className = 'checkout-layout';
  const itemsSection = document.createElement('section');
  itemsSection.className = 'checkout-items';
  addText(itemsSection, 'h1', '', 'Review your order');
  selectedItems.forEach((item) => {
    const row = document.createElement('article');
    row.className = 'checkout-order-item';
    if (item.image) {
      const image = document.createElement('img');
      image.src = item.image;
      image.alt = item.name || 'Product';
      row.append(image);
    }
    const details = document.createElement('div');
    details.className = 'checkout-order-details';
    addText(details, 'h2', '', item.name || 'Product');
    addText(details, 'p', '', `Size: ${item.size || '—'} · Qty: ${Number(item.qty) || 1}`);
    addText(
      details,
      'strong',
      '',
      formatINR((Number(item.price) || 0) * (Number(item.qty) || 1)),
    );
    row.append(details);
    itemsSection.append(row);
  });

  const deliverySection = document.createElement('section');
  deliverySection.className = 'checkout-delivery-addresses';
  addText(deliverySection, 'h2', '', 'Delivery address');
  const deliveryError = addText(deliverySection, 'p', 'checkout-address-error', '');
  deliveryError.setAttribute('role', 'alert');
  deliveryError.setAttribute('aria-live', 'polite');
  if (!addresses.length) {
    addText(
      deliverySection,
      'p',
      'checkout-address-empty',
      'Add a delivery address to your account before placing this order.',
    );
    const addAddressLink = document.createElement('a');
    addAddressLink.href = '/account#account-addresses';
    addAddressLink.textContent = 'ADD A DELIVERY ADDRESS';
    deliverySection.append(addAddressLink);
  } else {
    const fieldset = document.createElement('fieldset');
    const legend = addText(fieldset, 'legend', '', 'Choose where to deliver');
    legend.className = 'checkout-address-legend';
    const selectedAddress = addresses.find((address) => address.isDefault) || addresses[0];
    addresses.forEach((address) => {
      const label = document.createElement('label');
      label.className = 'checkout-address-option';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'checkout-address';
      radio.value = address.id;
      radio.checked = address.id === selectedAddress.id;
      radio.required = true;
      const details = document.createElement('span');
      details.className = 'checkout-address-option-details';
      const name = document.createElement('strong');
      name.textContent = `${address.label} · ${address.fullName}${address.isDefault ? ' · Default' : ''}`;
      const postalAddress = document.createElement('span');
      postalAddress.textContent = formatAccountAddress(address);
      const phone = document.createElement('span');
      phone.textContent = address.phone;
      details.append(name, postalAddress, phone);
      label.append(radio, details);
      fieldset.append(label);
    });
    deliverySection.append(fieldset);
  }
  itemsSection.append(deliverySection);

  const backLink = document.createElement('a');
  backLink.className = 'checkout-back-link';
  backLink.href = '/cart';
  backLink.textContent = '← BACK TO BAG';
  itemsSection.append(backLink);

  const summary = document.createElement('aside');
  summary.className = 'checkout-summary';
  addText(summary, 'h2', '', 'Order Summary');
  const line = (label, amount, className = '') => {
    const row = document.createElement('p');
    row.className = `checkout-summary-line ${className}`.trim();
    addText(row, 'span', '', label);
    addText(row, 'span', '', amount);
    summary.append(row);
  };
  line(`Items (${selectedItems.length})`, formatINR(totalSelling));
  line('Total MRP', formatINR(totalMrp));
  line('Discount on MRP', `- ${formatINR(discount)}`, 'checkout-discount');
  if (couponDiscount) line('Coupon discount', `- ${formatINR(couponDiscount)}`, 'checkout-discount');
  if (donation) line('Donation', formatINR(donation));
  if (platformFee) line('Platform fee', formatINR(platformFee));
  line('Total amount', formatINR(total), 'checkout-total');
  addText(summary, 'p', 'checkout-demo-note', 'Demo checkout: no payment details are collected.');
  const placeOrder = document.createElement('button');
  placeOrder.type = 'button';
  placeOrder.className = 'checkout-place-order';
  placeOrder.textContent = 'PLACE ORDER';
  placeOrder.disabled = addresses.length === 0;
  summary.append(placeOrder);
  layout.append(itemsSection, summary);
  block.append(layout);

  placeOrder.addEventListener('click', () => {
    cart = readArray(localStorage, CART_KEY);
    const orderedItems = cart.filter((_, index) => selectedIds.has(index));
    if (!orderedItems.length) {
      block.replaceChildren();
      const empty = document.createElement('section');
      empty.className = 'checkout-empty';
      addText(empty, 'h1', '', 'Your bag is empty');
      addText(empty, 'p', '', 'Add products to your bag before reviewing your order.');
      block.append(empty);
      return;
    }

    const selectedAddressInput = itemsSection.querySelector('input[name="checkout-address"]:checked');
    const deliveryAddress = getAccountAddresses().find(
      (address) => address.id === (selectedAddressInput && selectedAddressInput.value),
    );
    if (!deliveryAddress) {
      deliveryError.textContent = 'Choose a saved delivery address before placing your order.';
      return;
    }

    const orderId = `FH${Date.now().toString().slice(-6)}`;
    const itemsCount = orderedItems.reduce(
      (count, item) => count + (Number(item.qty) || 1),
      0,
    );
    const orders = readArray(localStorage, ORDERS_KEY);
    orders.unshift({
      orderId,
      date: new Date().toISOString(),
      status: 'Placed',
      items: orderedItems,
      itemsCount,
      total,
      deliveryAddress,
    });
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    localStorage.setItem(
      CART_KEY,
      JSON.stringify(cart.filter((_, index) => !selectedIds.has(index))),
    );
    window.dispatchEvent(new CustomEvent('fashionhub:cart-updated'));
    const order = {
      orderId,
      total,
      itemCount: itemsCount,
      deliveryAddress,
    };
    sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
    sessionStorage.removeItem(CHECKOUT_KEY);
    renderConfirmation(block, order);
  });
}
