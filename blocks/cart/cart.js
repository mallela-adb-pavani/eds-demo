const CART_KEY = 'fashionhub-cart';
const WISHLIST_KEY = 'fashionhub-wishlist';
const CHECKOUT_KEY = 'fashionhub-checkout-selection';

function readStore(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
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

function formatINR(num) {
  return `₹${Math.max(0, Math.round(num)).toLocaleString('en-IN')}`;
}

function parseBlockConfig(block) {
  const config = {
    deliveryText: 'Check delivery time & services',
    platformFee: 23,
    returnText: '7 days return available',
    donationTitle: 'SUPPORT TRANSFORMATIVE SOCIAL WORK IN INDIA',
    donationAmounts: [10, 20, 50, 100],
    termsLink: '/terms',
    privacyLink: '/privacy-policy',
  };

  [...block.querySelectorAll('p, div')].forEach((el) => {
    const txt = el.textContent.trim();
    if (/^Platform Fee:/i.test(txt)) config.platformFee = Number(txt.split(':')[1]) || 23;
    if (/^Return Policy:/i.test(txt)) config.returnText = txt.split(':').slice(1).join(':').trim();
    if (/^Donation Title:/i.test(txt)) config.donationTitle = txt.split(':').slice(1).join(':').trim();
    if (/^Donation Amounts:/i.test(txt)) {
      config.donationAmounts = txt.split(':')[1].split(',').map((n) => Number(n.trim())).filter(Boolean);
    }
    if (/^Terms Link:/i.test(txt)) config.termsLink = txt.split(':').slice(1).join(':').trim();
    if (/^Privacy Link:/i.test(txt)) config.privacyLink = txt.split(':').slice(1).join(':').trim();
  });

  return config;
}

async function fetchCoupons() {
  try {
    const resp = await fetch('/coupons.json');
    if (!resp.ok) throw new Error('No coupons sheet');
    const json = await resp.json();
    return (json.data || []).map((row) => ({
      code: String(row.code || '').trim().toUpperCase(),
      discount: Number(row.discount) || 0,
      minOrder: Number(row.minOrder) || 0,
      description: row.description || '',
    }));
  } catch {
    return [
      {
        code: 'FASHION400', discount: 400, minOrder: 999, description: 'Flat ₹400 OFF on orders ₹999+',
      },
      {
        code: 'FIRST200', discount: 200, minOrder: 499, description: '₹200 OFF on orders ₹499+',
      },
    ];
  }
}

export default async function decorate(block) {
  const config = parseBlockConfig(block);
  const coupons = await fetchCoupons();

  const state = {
    pincode: '',
    pincodeMsg: '',
    selectedIds: new Set(readStore(CART_KEY).map((_, i) => i)),
    appliedCoupon: null,
    showCouponInput: false,
    donationEnabled: false,
    donationAmount: config.donationAmounts[0] || 10,
  };

  function render() {
    const cart = readStore(CART_KEY);
    block.innerHTML = '';

    // 1. Cart and checkout progress
    const stepper = document.createElement('div');
    stepper.className = 'chk-stepper-bar';
    stepper.innerHTML = `
      <div class="chk-steps">
        <span class="active">BAG</span>
        <span class="chk-line"></span>
        <span>CHECKOUT</span>
      </div>
      <div class="chk-secure">
        <span class="chk-shield">✓</span>
        <span>ORDER REVIEW</span>
      </div>
    `;
    block.append(stepper);

    if (!cart.length) {
      block.innerHTML += `
        <div class="chk-empty">
          <h2>Hey, it feels so light!</h2>
          <p>There is nothing in your bag. Let's add some items.</p>
          <a href="/wishlist" class="chk-outline-btn">ADD ITEMS FROM WISHLIST</a>
        </div>
      `;
      return;
    }

    // Calculate totals for selected items
    const activeItems = cart.filter((_, idx) => state.selectedIds.has(idx));
    const totalSelling = activeItems.reduce(
      (sum, item) => sum + (item.price || 0) * (item.qty || 1),
      0,
    );
    const totalMrp = activeItems.reduce((sum, item) => {
      const mrp = item.mrp && item.mrp > item.price
        ? item.mrp
        : Math.round((item.price || 0) * 1.35);
      return sum + mrp * (item.qty || 1);
    }, 0);
    const mrpDiscount = Math.max(0, totalMrp - totalSelling);

    let couponDiscount = 0;
    if (state.appliedCoupon && totalSelling >= state.appliedCoupon.minOrder) {
      couponDiscount = state.appliedCoupon.discount;
    }

    const donation = state.donationEnabled && activeItems.length ? state.donationAmount : 0;
    const platformFee = activeItems.length ? config.platformFee : 0;
    const finalTotal = Math.max(0, totalSelling - couponDiscount + donation + platformFee);

    const container = document.createElement('div');
    container.className = 'chk-container';

    // LEFT COLUMN
    const leftCol = document.createElement('div');
    leftCol.className = 'chk-left';
    const actionMessage = document.createElement('p');
    actionMessage.className = 'chk-action-message';
    actionMessage.setAttribute('role', 'status');
    actionMessage.setAttribute('aria-live', 'polite');

    const moveItemsToWishlist = (indices) => {
      if (indices.size !== 1) return;
      const itemsToMove = cart.filter((_, index) => indices.has(index));
      if (!itemsToMove.length) return;

      const wishlist = readStore(WISHLIST_KEY);
      itemsToMove.forEach((item) => {
        if (!wishlist.some((savedItem) => savedItem.id === item.id)) wishlist.push(item);
      });
      if (!writeStore(WISHLIST_KEY, wishlist)) {
        actionMessage.textContent = 'Items could not be moved to your wishlist. Please try again.';
        return;
      }

      const remaining = cart.filter((_, index) => !indices.has(index));
      if (!writeStore(CART_KEY, remaining)) {
        actionMessage.textContent = 'Items were saved to your wishlist but could not be removed from your bag.';
        return;
      }
      state.selectedIds = new Set(remaining.map((_, index) => index));
      render();
    };

    const pinBox = document.createElement('div');
    pinBox.className = 'chk-pin-box';
    pinBox.innerHTML = `
        <div>
          <strong>${state.pincode ? `Deliver to: ${state.pincode}` : config.deliveryText}</strong>
          ${state.pincodeMsg ? `<p class="chk-pin-msg">${state.pincodeMsg}</p>` : ''}
        </div>
        <div class="chk-pin-actions">
          <input type="text" maxlength="6" placeholder="Pin Code" value="${state.pincode}" aria-label="Pin Code">
          <button type="button" class="chk-outline-btn">ENTER PIN CODE</button>
        </div>
      `;
    pinBox.querySelector('button').addEventListener('click', () => {
      const val = pinBox.querySelector('input').value.trim();
      if (/^\d{6}$/.test(val)) {
        state.pincode = val;
        state.pincodeMsg = 'Delivery available within 2–3 business days.';
      } else {
        state.pincodeMsg = 'Please enter a valid 6-digit Indian pincode.';
      }
      render();
    });
    leftCol.append(pinBox);

    // Selection action bar for bulk cart actions.
    const selectBar = document.createElement('div');
    selectBar.className = 'chk-select-bar';
    const allSelected = cart.length > 0 && state.selectedIds.size === cart.length;
    selectBar.innerHTML = `
        <label class="chk-checkbox-label">
          <input type="checkbox" ${allSelected ? 'checked' : ''}>
          <span>${state.selectedIds.size}/${cart.length} ITEMS SELECTED</span>
        </label>
        <div class="chk-bulk-actions">
          <button type="button" class="chk-link-btn" data-action="remove">REMOVE</button>
        </div>
      `;

    selectBar.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
      if (e.target.checked) {
        state.selectedIds = new Set(cart.map((_, i) => i));
      } else {
        state.selectedIds.clear();
      }
      render();
    });

    selectBar.querySelector('[data-action="remove"]').addEventListener('click', () => {
      const remaining = cart.filter((_, i) => !state.selectedIds.has(i));
      writeStore(CART_KEY, remaining);
      state.selectedIds = new Set(remaining.map((_, i) => i));
      render();
    });

    leftCol.append(selectBar, actionMessage);

    // Individual Item Cards
    cart.forEach((item, idx) => {
      const itemMrp = item.mrp && item.mrp > item.price ? item.mrp : Math.round(item.price * 1.35);
      const itemOff = itemMrp - item.price;
      const card = document.createElement('div');
      card.className = 'chk-item-card';
      card.innerHTML = `
          <div class="chk-item-media">
            <input type="checkbox" class="chk-item-check" ${state.selectedIds.has(idx) ? 'checked' : ''} aria-label="Select ${item.name}">
            <a href="${item.url || '#'}"><img src="${item.image || ''}" alt="${item.name}"></a>
          </div>
          <div class="chk-item-body">
            <button type="button" class="chk-item-close" aria-label="Remove ${item.name}">✕</button>
            <p class="chk-item-brand">FashionHub</p>
            <h3 class="chk-item-title"><a href="${item.url || '#'}">${item.name}</a></h3>
            <p class="chk-item-seller">Sold by: FashionHub Official</p>
            <div class="chk-item-selectors">
              <label>Size:
                <select class="chk-size-select">
                  ${['S', 'M', 'L', 'XL'].map((s) => `<option value="${s}" ${item.size === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </label>
              <label>Qty:
                <select class="chk-qty-select">
                  ${[1, 2, 3, 4, 5].map((q) => `<option value="${q}" ${item.qty === q ? 'selected' : ''}>${q}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="chk-item-pricing">
              <strong>${formatINR(item.price * item.qty)}</strong>
              <del>${formatINR(itemMrp * item.qty)}</del>
              <span class="chk-item-off">${formatINR(itemOff * item.qty)} OFF</span>
            </div>
            <p class="chk-item-return">↺ <strong>${config.returnText}</strong></p>
          </div>
        `;

      const savedSizes = Array.isArray(item.sizes)
        ? item.sizes.map((size) => String(size).trim()).filter(Boolean)
        : [];
      const availableSizes = savedSizes.length ? savedSizes : ['S', 'M', 'L', 'XL'];
      if (item.size && !availableSizes.includes(String(item.size))) {
        availableSizes.push(String(item.size));
      }
      const sizeSelect = card.querySelector('.chk-size-select');
      sizeSelect.replaceChildren(...availableSizes.map((size) => {
        const option = document.createElement('option');
        option.value = size;
        option.textContent = size;
        option.selected = size === item.size;
        return option;
      }));

      card.querySelector('.chk-item-check').addEventListener('change', (e) => {
        if (e.target.checked) state.selectedIds.add(idx);
        else state.selectedIds.delete(idx);
        render();
      });

      const removeItem = () => {
        const remaining = cart.filter((_, index) => index !== idx);
        if (!writeStore(CART_KEY, remaining)) {
          actionMessage.textContent = 'This item could not be removed from your bag. Please try again.';
          return;
        }
        state.selectedIds = new Set(remaining.map((_, i) => i));
        render();
      };
      card.querySelector('.chk-item-close').addEventListener('click', removeItem);

      const itemActions = document.createElement('div');
      itemActions.className = 'chk-item-actions';
      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'chk-item-action chk-item-remove';
      removeButton.textContent = 'REMOVE';
      removeButton.setAttribute('aria-label', `Remove ${item.name} from bag`);
      removeButton.addEventListener('click', removeItem);
      const moveButton = document.createElement('button');
      moveButton.type = 'button';
      moveButton.className = 'chk-item-action chk-item-wishlist';
      moveButton.textContent = 'MOVE TO WISHLIST';
      moveButton.setAttribute('aria-label', `Move ${item.name} to wishlist`);
      moveButton.addEventListener('click', () => moveItemsToWishlist(new Set([idx])));
      itemActions.append(removeButton, moveButton);
      card.querySelector('.chk-item-seller').after(itemActions);

      card.querySelector('.chk-size-select').addEventListener('change', (e) => {
        cart[idx].size = e.target.value;
        writeStore(CART_KEY, cart);
        render();
      });

      card.querySelector('.chk-qty-select').addEventListener('change', (e) => {
        cart[idx].qty = Number(e.target.value);
        writeStore(CART_KEY, cart);
        render();
      });

      leftCol.append(card);
    });

    // RIGHT COLUMN (Coupons + Donation + Price Details + CTA)
    const rightCol = document.createElement('aside');
    rightCol.className = 'chk-right';
    rightCol.innerHTML = `
      <div class="chk-box">
        <p class="chk-box-label">COUPONS</p>
        <div class="chk-coupon-row">
          <span>🏷️ <strong>${state.appliedCoupon ? `${state.appliedCoupon.code} Applied` : 'Apply Coupons'}</strong></span>
          <button type="button" class="chk-outline-btn" id="toggle-coupon">${state.appliedCoupon ? 'REMOVE' : 'APPLY'}</button>
        </div>
        ${state.showCouponInput && !state.appliedCoupon ? `
          <div class="chk-coupon-drawer">
            <div class="chk-coupon-input-row">
              <input type="text" id="coupon-code-input" placeholder="Enter coupon code">
              <button type="button" class="chk-outline-btn" id="apply-code-btn">CHECK</button>
            </div>
            <div class="chk-coupon-list">
              ${coupons.map((c) => `
                <div class="chk-coupon-pill">
                  <div><strong>${c.code}</strong><p>${c.description}</p></div>
                  <button type="button" class="chk-link-btn" data-code="${c.code}">APPLY</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="chk-box">
        <p class="chk-box-label">${config.donationTitle}</p>
        <label class="chk-checkbox-label" style="margin-bottom:12px;">
          <input type="checkbox" id="donate-check" ${state.donationEnabled ? 'checked' : ''}>
          <span>Donate and make a difference</span>
        </label>
        <div class="chk-donation-pills">
          ${config.donationAmounts.map((amt) => `
            <button type="button" class="chk-pill ${state.donationEnabled && state.donationAmount === amt ? 'selected' : ''}" data-amt="${amt}">₹${amt}</button>
          `).join('')}
        </div>
      </div>

      <div class="chk-box chk-price-details">
        <p class="chk-box-label">PRICE DETAILS (${activeItems.length} Item${activeItems.length === 1 ? '' : 's'})</p>
        <div class="chk-price-line"><span>Total MRP</span><span>${formatINR(totalMrp)}</span></div>
        <div class="chk-price-line green"><span>Discount on MRP</span><span>- ${formatINR(mrpDiscount)}</span></div>
        <div class="chk-price-line ${couponDiscount ? 'green' : 'pink'}">
          <span>Coupon Discount</span>
          <span>${couponDiscount ? `- ${formatINR(couponDiscount)}` : 'Apply Coupon'}</span>
        </div>
        ${donation ? `<div class="chk-price-line"><span>Social Work Donation</span><span>${formatINR(donation)}</span></div>` : ''}
        <div class="chk-price-line"><span>Platform Fee</span><span>${formatINR(platformFee)}</span></div>
        <hr>
        <div class="chk-price-total"><span>Total Amount</span><span>${formatINR(finalTotal)}</span></div>
        <p class="chk-legal">By placing the order, you agree to FashionHub's <a href="${config.termsLink}">Terms of Use</a> and <a href="${config.privacyLink}">Privacy Policy</a></p>
        <button type="button" class="chk-primary-btn" id="main-cta-btn" ${!activeItems.length ? 'disabled' : ''}>
          CONTINUE TO CHECKOUT
        </button>
      </div>
    `;

    // Coupon interactions
    rightCol.querySelector('#toggle-coupon').addEventListener('click', () => {
      if (state.appliedCoupon) {
        state.appliedCoupon = null;
      } else {
        state.showCouponInput = !state.showCouponInput;
      }
      render();
    });

    rightCol.querySelectorAll('[data-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = coupons.find((c) => c.code === btn.dataset.code);
        if (found) {
          state.appliedCoupon = found;
          state.showCouponInput = false;
          render();
        }
      });
    });

    const checkBtn = rightCol.querySelector('#apply-code-btn');
    if (checkBtn) {
      checkBtn.addEventListener('click', () => {
        const entered = rightCol.querySelector('#coupon-code-input').value.trim().toUpperCase();
        const found = coupons.find((c) => c.code === entered);
        if (found) {
          state.appliedCoupon = found;
          state.showCouponInput = false;
          render();
        }
      });
    }

    // Donation interactions
    rightCol.querySelector('#donate-check').addEventListener('change', (e) => {
      state.donationEnabled = e.target.checked;
      render();
    });

    rightCol.querySelectorAll('.chk-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.donationEnabled = true;
        state.donationAmount = Number(pill.dataset.amt);
        render();
      });
    });

    // Continue to the separate order-review page without collecting payment details.
    rightCol.querySelector('#main-cta-btn').addEventListener('click', () => {
      const selectedIds = [...state.selectedIds].filter((index) => index < cart.length);
      if (!selectedIds.length) return;
      sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify({
        selectedIds,
        couponDiscount,
        donation,
        platformFee,
      }));
      sessionStorage.removeItem('fashionhub-last-order');
      window.location.assign('/checkout');
    });

    container.append(leftCol, rightCol);
    block.append(container);
  }

  render();
}
