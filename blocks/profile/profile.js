const PROFILE_KEY = 'fashionhub-profile';
const ORDERS_KEY = 'fashionhub-orders';

function readProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem(PROFILE_KEY));
    return profile && typeof profile === 'object' && !Array.isArray(profile) ? profile : {};
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to read the saved profile', error);
    return {};
  }
}

function readOrders() {
  try {
    const orders = JSON.parse(localStorage.getItem(ORDERS_KEY));
    return Array.isArray(orders)
      ? orders.filter((order) => order && typeof order === 'object')
      : [];
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to read saved orders', error);
    return [];
  }
}

function formatOrderDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '') : date.toLocaleDateString('en-IN');
}

function formatINR(value) {
  const amount = Math.max(0, Math.round(Number(value) || 0));
  return `₹${amount.toLocaleString('en-IN')}`;
}

function createField(labelText, name, type, value) {
  const label = document.createElement('label');
  label.className = 'profile-field';
  const text = document.createElement('span');
  text.textContent = labelText;
  const input = document.createElement('input');
  input.name = name;
  input.type = type;
  input.value = value || '';
  input.autocomplete = name === 'phone' ? 'tel' : name;
  input.required = name === 'name' || name === 'email';
  label.append(text, input);
  return label;
}

function getInitials(name) {
  const initials = String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
  return initials || 'FH';
}

export default function decorate(block) {
  let profile = readProfile();
  let editing = !profile.name && !profile.email && !profile.phone;
  let messageText = '';
  let messageRole = 'status';

  function render() {
    const orders = readOrders();
    const hasProfile = Boolean(profile.name || profile.email || profile.phone);
    block.replaceChildren();

    const heading = document.createElement('h1');
    heading.className = 'profile-title';
    heading.textContent = 'My Account';

    const intro = document.createElement('p');
    intro.className = 'profile-intro';
    intro.textContent = 'Manage your contact details and review orders placed in this demo.';

    const dashboard = document.createElement('div');
    dashboard.className = 'profile-dashboard';

    const accountSection = document.createElement('section');
    accountSection.className = 'profile-card profile-account';
    const accountHeading = document.createElement('div');
    accountHeading.className = 'profile-card-heading';
    const profileHeading = document.createElement('h2');
    profileHeading.className = 'profile-section-title';
    profileHeading.textContent = editing && !hasProfile ? 'Set up your demo account' : 'Account details';
    accountHeading.append(profileHeading);

    if (!editing && hasProfile) {
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'profile-edit-button';
      editButton.textContent = 'EDIT DETAILS';
      editButton.addEventListener('click', () => {
        editing = true;
        messageText = '';
        render();
      });
      accountHeading.append(editButton);
    }
    accountSection.append(accountHeading);

    const storageNote = document.createElement('p');
    storageNote.className = 'profile-storage-note';
    storageNote.textContent = 'This is a demo account, not a sign-in. Your details are saved only in this browser.';
    accountSection.append(storageNote);

    if (hasProfile) {
      const summary = document.createElement('div');
      summary.className = 'profile-summary';
      const avatar = document.createElement('div');
      avatar.className = 'profile-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = getInitials(profile.name);
      const details = document.createElement('div');
      details.className = 'profile-summary-details';
      const name = document.createElement('h3');
      name.textContent = profile.name || 'FashionHub shopper';
      details.append(name);
      if (profile.email) {
        const email = document.createElement('p');
        email.textContent = profile.email;
        details.append(email);
      }
      if (profile.phone) {
        const phone = document.createElement('p');
        phone.textContent = profile.phone;
        details.append(phone);
      }
      summary.append(avatar, details);
      accountSection.append(summary);
    } else if (!editing) {
      const emptyProfile = document.createElement('p');
      emptyProfile.className = 'profile-empty';
      emptyProfile.textContent = 'No details saved yet. Add your name and contact information to get started.';
      accountSection.append(emptyProfile);
      const addButton = document.createElement('button');
      addButton.type = 'button';
      addButton.className = 'profile-edit-button';
      addButton.textContent = 'ADD DETAILS';
      addButton.addEventListener('click', () => {
        editing = true;
        messageText = '';
        render();
      });
      accountSection.append(addButton);
    }

    if (editing) {
      const form = document.createElement('form');
      form.className = 'profile-form';
      form.append(
        createField('Full name', 'name', 'text', profile.name),
        createField('Email address', 'email', 'email', profile.email),
        createField('Mobile number (optional)', 'phone', 'tel', profile.phone),
      );

      const actions = document.createElement('div');
      actions.className = 'profile-actions';
      const saveButton = document.createElement('button');
      saveButton.type = 'submit';
      saveButton.className = 'profile-save-button';
      saveButton.textContent = 'SAVE DETAILS';
      actions.append(saveButton);
      if (hasProfile || messageText) {
        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'profile-cancel-button';
        cancelButton.textContent = 'CANCEL';
        cancelButton.addEventListener('click', () => {
          editing = false;
          messageText = '';
          messageRole = 'status';
          render();
        });
        actions.append(cancelButton);
      }
      form.append(actions);

      const message = document.createElement('p');
      message.className = 'profile-message';
      message.setAttribute('role', messageRole);
      message.setAttribute('aria-live', 'polite');
      message.textContent = messageText;
      form.append(message);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(form);
        const updatedProfile = {
          name: String(data.get('name') || '').trim(),
          email: String(data.get('email') || '').trim(),
          phone: String(data.get('phone') || '').trim(),
        };
        try {
          localStorage.setItem(PROFILE_KEY, JSON.stringify(updatedProfile));
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Unable to save the profile', error);
          profile = updatedProfile;
          messageRole = 'alert';
          messageText = 'Your details could not be saved. Please try again.';
          render();
          return;
        }
        profile = updatedProfile;
        editing = false;
        messageRole = 'status';
        messageText = 'Your details have been saved in this browser.';
        render();
      });
      accountSection.append(form);
    } else {
      const message = document.createElement('p');
      message.className = 'profile-message';
      message.setAttribute('role', messageRole);
      message.setAttribute('aria-live', 'polite');
      message.textContent = messageText;
      accountSection.append(message);
    }

    const shortcuts = document.createElement('aside');
    shortcuts.className = 'profile-card profile-shortcuts';
    const shortcutsHeading = document.createElement('h2');
    shortcutsHeading.className = 'profile-section-title';
    shortcutsHeading.textContent = 'Quick links';
    shortcuts.append(shortcutsHeading);
    [
      { href: '/cart', label: 'View your bag' },
      { href: '/wishlist', label: 'View your wishlist' },
      { href: '/women', label: 'Continue shopping' },
    ].forEach(({ href, label }) => {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      shortcuts.append(link);
    });

    dashboard.append(accountSection, shortcuts);

    const ordersSection = document.createElement('section');
    ordersSection.className = 'profile-orders';
    ordersSection.id = 'profile-orders';
    const ordersHeader = document.createElement('div');
    ordersHeader.className = 'profile-orders-header';
    const ordersHeading = document.createElement('h2');
    ordersHeading.className = 'profile-section-title';
    ordersHeading.textContent = 'My Orders';
    const orderCount = document.createElement('span');
    orderCount.className = 'profile-order-count';
    orderCount.textContent = `${orders.length} ${orders.length === 1 ? 'order' : 'orders'}`;
    ordersHeader.append(ordersHeading, orderCount);
    ordersSection.append(ordersHeader);

    if (!orders.length) {
      const emptyOrders = document.createElement('div');
      emptyOrders.className = 'profile-orders-empty';
      const emptyText = document.createElement('p');
      emptyText.textContent = 'You have no orders yet. Orders placed in this demo will appear here.';
      const shopLink = document.createElement('a');
      shopLink.href = '/women';
      shopLink.textContent = 'EXPLORE PRODUCTS';
      emptyOrders.append(emptyText, shopLink);
      ordersSection.append(emptyOrders);
    } else {
      orders.slice(0, 10).forEach((order) => {
        const card = document.createElement('article');
        card.className = 'profile-order';
        const orderHeader = document.createElement('div');
        orderHeader.className = 'profile-order-header';
        const orderId = document.createElement('strong');
        orderId.textContent = `Order #${order.orderId || '—'}`;
        const orderDate = document.createElement('time');
        orderDate.dateTime = String(order.date || '');
        orderDate.textContent = formatOrderDate(order.date);
        orderHeader.append(orderId, orderDate);
        const orderTotal = document.createElement('p');
        orderTotal.className = 'profile-order-total';
        orderTotal.textContent = `Total: ${formatINR(order.total)}`;
        const items = document.createElement('ul');
        (Array.isArray(order.items) ? order.items : []).forEach((item) => {
          if (!item || typeof item !== 'object') return;
          const orderItem = document.createElement('li');
          orderItem.textContent = `${item.name || 'Product'} · ${item.size || '—'} × ${Number(item.qty) || 1}`;
          items.append(orderItem);
        });
        card.append(orderHeader, orderTotal, items);
        ordersSection.append(card);
      });
    }

    block.append(heading, intro, dashboard, ordersSection);
  }

  render();
}
