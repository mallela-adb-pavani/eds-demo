import { getMetadata } from '../../scripts/aem.js';
import { getProducts, normalizeProduct, searchProducts } from '../../scripts/products.js';
import { loadFragment } from '../fragment/fragment.js';

const CART_KEY = 'fashionhub-cart';
const WISHLIST_KEY = 'fashionhub-wishlist';

// media query match that indicates mobile/tablet width
const isDesktop = window.matchMedia('(min-width: 1100px)');

function normalizeToolLinks(navTools) {
  const toolRoutes = [
    { pattern: /\bprofile\b|\baccount\b/i, label: 'My Account', href: '/account' },
    { pattern: /wishlist/i, label: 'Wishlist', href: '/wishlist' },
    { pattern: /\bbag\b|\bcart\b/i, label: 'Bag', href: '/cart' },
    { pattern: /search/i, label: 'Search products', href: '/search' },
  ];

  navTools.querySelectorAll('.default-content-wrapper > p').forEach((entry) => {
    const text = entry.textContent.trim();
    const route = toolRoutes.find((item) => item.pattern.test(text));
    if (!route) return;
    const existingLink = entry.querySelector('a');
    if (existingLink) {
      if (route.href === '/account') {
        existingLink.href = route.href;
        existingLink.textContent = route.label;
      }
      return;
    }
    const link = document.createElement('a');
    link.href = route.href;
    link.textContent = route.label;
    entry.replaceChildren(link);
  });
}

function getCartCount() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY)) || [];
    return Array.isArray(cart)
      ? cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0)
      : 0;
  } catch {
    return 0;
  }
}

function getCartItems() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY));
    return Array.isArray(cart) ? cart : [];
  } catch {
    return [];
  }
}

function getWishlistCount() {
  try {
    const wishlist = JSON.parse(localStorage.getItem(WISHLIST_KEY));
    return Array.isArray(wishlist) ? wishlist.length : 0;
  } catch {
    return 0;
  }
}

function initWishlistBadge(nav) {
  const wishlistLink = [...nav.querySelectorAll('a')].find(
    (a) => /\/wishlist\b/i.test(a.getAttribute('href') || '') || /\bwishlist\b/i.test(a.textContent),
  );
  if (!wishlistLink) return;

  wishlistLink.href = '/wishlist';
  wishlistLink.classList.add('nav-wishlist-link');
  const badge = document.createElement('span');
  badge.className = 'nav-wishlist-badge';
  badge.setAttribute('aria-live', 'polite');
  wishlistLink.append(badge);

  const syncBadge = () => {
    const count = getWishlistCount();
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.hidden = count === 0;
  };

  syncBadge();
  window.addEventListener('fashionhub:wishlist-updated', syncBadge);
  window.addEventListener('storage', (event) => {
    if (event.key === WISHLIST_KEY) syncBadge();
  });
}

function initBagBadge(nav) {
  const bagLink = [...nav.querySelectorAll('a')].find(
    (a) => /\/cart\b/i.test(a.getAttribute('href') || '') || /\bbag\b/i.test(a.textContent),
  );
  if (!bagLink) return;

  bagLink.href = '/cart';
  bagLink.classList.add('nav-bag-link');
  const wrapper = document.createElement('div');
  wrapper.className = 'nav-bag-wrapper';
  const bagContainer = bagLink.closest('p') || bagLink;
  bagContainer.replaceWith(wrapper);

  const badge = document.createElement('span');
  badge.className = 'nav-bag-badge';
  badge.setAttribute('aria-live', 'polite');
  bagLink.append(badge);

  const miniCart = document.createElement('div');
  miniCart.className = 'nav-mini-cart';
  miniCart.setAttribute('role', 'region');
  miniCart.setAttribute('aria-label', 'Mini cart');
  wrapper.append(bagLink, miniCart);

  const renderMiniCart = () => {
    const cart = getCartItems();
    miniCart.replaceChildren();
    miniCart.hidden = !cart.length;
    if (!cart.length) return;

    const count = cart.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    const total = cart.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1),
      0,
    );
    const heading = document.createElement('p');
    heading.className = 'nav-mini-cart-title';
    heading.textContent = `${count} ${count === 1 ? 'item' : 'items'} in your bag`;
    const items = document.createElement('ul');
    items.className = 'nav-mini-cart-items';
    cart.slice(-3).reverse().forEach((item) => {
      const row = document.createElement('li');
      if (item.image) {
        const image = document.createElement('img');
        image.src = item.image;
        image.alt = '';
        image.loading = 'lazy';
        row.append(image);
      }
      const details = document.createElement('span');
      details.className = 'nav-mini-cart-details';
      const name = document.createElement('strong');
      name.textContent = item.name || 'Product';
      const meta = document.createElement('span');
      meta.textContent = `Size ${item.size || '—'} · Qty ${Number(item.qty) || 1}`;
      details.append(name, meta);
      const price = document.createElement('strong');
      price.className = 'nav-mini-cart-price';
      price.textContent = `₹${Math.round(Number(item.price) || 0).toLocaleString('en-IN')}`;
      row.append(details, price);
      items.append(row);
    });
    const totalLine = document.createElement('p');
    totalLine.className = 'nav-mini-cart-total';
    totalLine.textContent = `Subtotal: ₹${Math.round(total).toLocaleString('en-IN')}`;
    const viewBag = document.createElement('a');
    viewBag.href = '/cart';
    viewBag.textContent = 'VIEW BAG';
    miniCart.append(heading, items, totalLine, viewBag);
  };

  const syncBadge = () => {
    const count = getCartCount();
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.hidden = count === 0;
    renderMiniCart();
  };

  syncBadge();
  window.addEventListener('fashionhub:cart-updated', syncBadge);
  window.addEventListener('storage', (e) => {
    if (e.key === CART_KEY) syncBadge();
  });
}

/**
 * Closes the mobile nav menu on Escape
 * @param {KeyboardEvent} e keydown event
 */
function closeOnEscape(e) {
  if (e.code !== 'Escape' || isDesktop.matches) return;
  const nav = document.getElementById('nav');
  // eslint-disable-next-line no-use-before-define
  toggleMenu(nav);
  nav.querySelector('.nav-hamburger button').focus();
}

/**
 * Closes the nav menu (mobile) when focus leaves the nav
 * @param {FocusEvent} e focusout event
 */
function closeOnFocusLost(e) {
  const nav = e.currentTarget;
  if (!nav.contains(e.relatedTarget) && !isDesktop.matches) {
    // eslint-disable-next-line no-use-before-define
    toggleMenu(nav, false);
  }
}

/**
 * Toggles the entire nav
 * @param {Element} nav The container element
 * @param {*} forceExpanded Optional param to force nav expand behavior when not null
 */
function toggleMenu(nav, forceExpanded = null) {
  const expanded = forceExpanded !== null ? !forceExpanded : nav.getAttribute('aria-expanded') === 'true';
  const button = nav.querySelector('.nav-hamburger button');
  document.body.style.overflowY = (expanded || isDesktop.matches) ? '' : 'hidden';
  // the desktop nav is always expanded, so aria-expanded only applies to the mobile menu
  if (isDesktop.matches) nav.removeAttribute('aria-expanded');
  else nav.setAttribute('aria-expanded', expanded ? 'false' : 'true');
  button.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');

  // enable menu collapse on escape keypress
  if (!expanded || isDesktop.matches) {
    // collapse menu on escape press
    window.addEventListener('keydown', closeOnEscape);
    // collapse menu on focus lost
    nav.addEventListener('focusout', closeOnFocusLost);
  } else {
    window.removeEventListener('keydown', closeOnEscape);
    nav.removeEventListener('focusout', closeOnFocusLost);
  }
}

/**
 * loads and decorates the header, mainly the nav
 * @param {Element} block The header block element
 */
export default async function decorate(block) {
  // load nav as fragment
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : '/nav';
  const fragment = await loadFragment(navPath);

  // decorate nav DOM
  block.textContent = '';
  const nav = document.createElement('nav');
  nav.id = 'nav';
  while (fragment.firstElementChild) nav.append(fragment.firstElementChild);

  const classes = ['brand', 'sections', 'tools'];
  classes.forEach((c, i) => {
    const section = nav.children[i];
    if (section) section.classList.add(`nav-${c}`);
  });

  const navBrand = nav.querySelector('.nav-brand');
  const brandLink = navBrand.querySelector('.button');
  if (brandLink) {
    brandLink.className = '';
    brandLink.closest('.button-container').className = '';
  }

  const navSections = nav.querySelector('.nav-sections');
  if (navSections) {
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    navSections.querySelectorAll(':scope .default-content-wrapper > ul > li').forEach((navSection) => {
      const subList = navSection.querySelector(':scope > ul');
      if (!subList) return;
      navSection.classList.add('nav-drop');
      const sectionLink = navSection.querySelector(':scope > p > a, :scope > a');
      const sectionLabel = sectionLink ? sectionLink.textContent.trim() : 'category';
      subList.querySelectorAll(':scope > li').forEach((item) => {
        if (item.querySelector('a')) return;
        const label = item.textContent.trim();
        if (!label || !sectionLink) return;
        const link = document.createElement('a');
        link.href = sectionLink.href;
        link.textContent = label;
        link.setAttribute('aria-label', `Browse ${label} in ${sectionLabel}`);
        item.replaceChildren(link);
      });

      if (sectionLink) {
        const sectionPath = new URL(sectionLink.href).pathname.replace(/\/+$/, '') || '/';
        if (sectionPath === currentPath) {
          navSection.classList.add('nav-current');
          sectionLink.setAttribute('aria-current', 'page');
        }
      }
    });
  }

  const navTools = nav.querySelector('.nav-tools');
  if (navTools) {
    normalizeToolLinks(navTools);
    const toolIcons = {
      profile: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 21v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="7" r="4"/></svg>',
      wishlist: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 20.5l-1.45-1.32C5.4 14.36 2 11.28 2 7.5A5.5 5.5 0 0 1 7.5 2c1.74 0 3.41.81 4.5 2.09A6 6 0 0 1 16.5 2 5.5 5.5 0 0 1 22 7.5c0 3.78-3.4 6.86-8.55 11.69L12 20.5z" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      bag: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 7h12l1 14H5L6 7z" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 10V6a3 3 0 0 1 6 0v4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      cart: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 7h12l1 14H5L6 7z" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 10V6a3 3 0 0 1 6 0v4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      search: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5" stroke-linecap="round"/></svg>',
    };

    const getToolIcon = (text, href = '') => {
      const value = `${text} ${href}`.toLowerCase();
      if (value.includes('profile') || value.includes('account')) return toolIcons.profile;
      if (value.includes('wishlist')) return toolIcons.wishlist;
      if (value.includes('bag') || value.includes('cart')) return toolIcons.bag;
      return '';
    };

    const searchLink = [...navTools.querySelectorAll('a')].find((a) => /search/i.test(a.textContent) || /\/search|query-index/i.test(a.getAttribute('href') || ''));
    if (searchLink) {
      const searchContainer = searchLink.closest('p, li') || searchLink;
      const wrapper = document.createElement('div');
      wrapper.className = 'nav-tools-search';
      wrapper.innerHTML = `
        <form class="nav-search-form" action="/search" role="search">
          <span class="nav-search-icon">${toolIcons.search}</span>
          <input type="search" name="q" placeholder="Search products, brands and categories" aria-label="Search products" autocomplete="off" />
        </form>
        <div class="nav-search-suggestions" hidden></div>
      `;

      const form = wrapper.querySelector('.nav-search-form');
      const input = wrapper.querySelector('input');
      const suggestions = wrapper.querySelector('.nav-search-suggestions');
      let productsPromise;

      const renderSuggestions = (items, query, error = false) => {
        suggestions.replaceChildren();
        if (!query) {
          suggestions.hidden = true;
          return;
        }
        suggestions.hidden = false;
        if (error || !items.length) {
          const message = document.createElement('p');
          message.className = 'nav-search-message';
          message.textContent = error ? 'Search is temporarily unavailable.' : 'No products found.';
          suggestions.append(message);
          return;
        }

        items.slice(0, 8).forEach((item) => {
          const link = document.createElement('a');
          link.href = item.url;
          link.className = 'nav-search-suggestion';
          link.textContent = item.brand ? `${item.brand} · ${item.name}` : item.name;
          suggestions.append(link);
        });
      };

      const loadProducts = () => {
        if (!productsPromise) {
          productsPromise = getProducts()
            .then((rows) => rows.map(normalizeProduct).filter(Boolean))
            .catch((error) => {
              productsPromise = null;
              throw error;
            });
        }
        return productsPromise;
      };

      input.addEventListener('input', async () => {
        const q = input.value.toLowerCase().trim();
        if (!q) {
          renderSuggestions([], '');
          return;
        }
        try {
          const data = await loadProducts();
          if (q !== input.value.toLowerCase().trim()) return;
          renderSuggestions(searchProducts(data, q), q);
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Unable to load search suggestions', error);
          renderSuggestions([], q, true);
        }
      });

      form.addEventListener('submit', (e) => {
        if (!input.value.trim()) e.preventDefault();
      });

      document.addEventListener('click', (e) => {
        if (!wrapper.contains(e.target)) {
          suggestions.hidden = true;
        }
      });

      if (searchContainer.tagName === 'LI') {
        const list = searchContainer.closest('ul');
        const siblings = [...list.children].filter((item) => item !== searchContainer);
        list.before(wrapper);
        searchContainer.remove();
        if (!siblings.length) list.remove();
      } else {
        searchContainer.replaceWith(wrapper);
      }
    }

    navTools.querySelectorAll('a').forEach((a) => {
      if (a.closest('.nav-tools-search')) return;
      const label = a.textContent.trim();
      const icon = getToolIcon(label, a.getAttribute('href') || '');
      if (!icon) return;
      a.classList.add('nav-tool-link');
      a.innerHTML = `<span class="nav-tool-icon">${icon}</span><span class="nav-tool-label">${label}</span>`;
    });

    initBagBadge(navTools);
    initWishlistBadge(navTools);
  }

  // hamburger for mobile
  const hamburger = document.createElement('div');
  hamburger.classList.add('nav-hamburger');
  hamburger.innerHTML = `<button type="button" aria-controls="nav" aria-label="Open navigation">
      <span class="nav-hamburger-icon"></span>
    </button>`;
  hamburger.addEventListener('click', () => toggleMenu(nav));
  nav.prepend(hamburger);
  nav.setAttribute('aria-expanded', 'false');
  // prevent mobile nav behavior on window resize
  toggleMenu(nav, isDesktop.matches);
  isDesktop.addEventListener('change', () => toggleMenu(nav, isDesktop.matches));

  const navWrapper = document.createElement('div');
  navWrapper.className = 'nav-wrapper';
  navWrapper.append(nav);
  block.append(navWrapper);
}
