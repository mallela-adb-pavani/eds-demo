const PROFILE_KEY = 'fashionhub-profile';
const ORDERS_KEY = 'fashionhub-orders';
const ADDRESSES_KEY = 'fashionhub-addresses';

const DEFAULT_PROFILE = Object.freeze({
  name: 'FashionHub Shopper',
  email: 'shopper@example.com',
  phone: '',
});

export function getAccountProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem(PROFILE_KEY));
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
      return { ...DEFAULT_PROFILE };
    }

    return {
      name: typeof profile.name === 'string' && profile.name.trim()
        ? profile.name.trim()
        : DEFAULT_PROFILE.name,
      email: typeof profile.email === 'string' && profile.email.trim()
        ? profile.email.trim()
        : DEFAULT_PROFILE.email,
      phone: typeof profile.phone === 'string' ? profile.phone.trim() : '',
    };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to read the saved account profile', error);
    return { ...DEFAULT_PROFILE };
  }
}

function getItemCount(items) {
  return items.reduce((count, item) => count + (Number(item.qty) || 1), 0);
}

function normalizeAddress(address) {
  if (!address || typeof address !== 'object' || Array.isArray(address)) return null;
  const normalized = {
    id: String(address.id || '').trim(),
    label: String(address.label || 'Home').trim(),
    fullName: String(address.fullName || '').trim(),
    phone: String(address.phone || '').trim(),
    addressLine1: String(address.addressLine1 || '').trim(),
    addressLine2: String(address.addressLine2 || '').trim(),
    city: String(address.city || '').trim(),
    state: String(address.state || '').trim(),
    postalCode: String(address.postalCode || '').trim(),
    isDefault: Boolean(address.isDefault),
  };
  const requiredFields = [
    normalized.id,
    normalized.fullName,
    normalized.phone,
    normalized.addressLine1,
    normalized.city,
    normalized.state,
    normalized.postalCode,
  ];
  return requiredFields.every(Boolean) ? normalized : null;
}

export function getAccountAddresses() {
  try {
    const addresses = JSON.parse(localStorage.getItem(ADDRESSES_KEY));
    if (!Array.isArray(addresses)) return [];
    const validAddresses = addresses.map(normalizeAddress).filter(Boolean);
    const defaultIndex = validAddresses.findIndex((address) => address.isDefault);
    return validAddresses.map((address, index) => ({
      ...address,
      isDefault: defaultIndex < 0 ? index === 0 : index === defaultIndex,
    }));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to read saved addresses', error);
    return [];
  }
}

export function saveAccountAddresses(addresses) {
  if (!Array.isArray(addresses)) {
    throw new TypeError('Addresses must be an array');
  }
  const normalized = addresses.map(normalizeAddress);
  if (normalized.some((address) => !address)) {
    throw new TypeError('Each address must include its required fields');
  }

  const defaultIndex = normalized.findIndex((address) => address.isDefault);
  const savedAddresses = normalized.map((address, index) => ({
    ...address,
    isDefault: defaultIndex < 0 ? index === 0 : index === defaultIndex,
  }));
  localStorage.setItem(ADDRESSES_KEY, JSON.stringify(savedAddresses));
  return savedAddresses;
}

export function createAccountAddressId() {
  return `address-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function formatAccountAddress(address) {
  if (!address) return '';
  const cityState = [address.city, address.state].filter(Boolean).join(', ');
  return [
    address.addressLine1,
    address.addressLine2,
    cityState,
    address.postalCode,
  ].filter(Boolean).join(', ');
}

export function getAccountOrders() {
  try {
    const storedOrders = JSON.parse(localStorage.getItem(ORDERS_KEY));
    if (!Array.isArray(storedOrders)) return [];

    return storedOrders
      .filter((order) => order && typeof order === 'object' && !Array.isArray(order))
      .map((order) => {
        const items = Array.isArray(order.items)
          ? order.items.filter((item) => item && typeof item === 'object' && !Array.isArray(item))
          : [];
        const storedCount = Number(order.itemsCount);
        const total = Number(order.total);
        const deliveryAddress = normalizeAddress(order.deliveryAddress);

        return {
          orderId: String(order.orderId || '—'),
          date: String(order.date || ''),
          status: typeof order.status === 'string' && order.status.trim()
            ? order.status.trim()
            : 'Placed',
          total: Number.isFinite(total) ? Math.max(0, total) : 0,
          itemsCount: Number.isFinite(storedCount) && storedCount >= 0
            ? Math.floor(storedCount)
            : getItemCount(items),
          items,
          deliveryAddress,
        };
      });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Unable to read saved account orders', error);
    return [];
  }
}

export function formatAccountDate(value) {
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) {
    return date.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  return String(value || '').trim() || 'Date unavailable';
}

export function formatAccountINR(value) {
  const amount = Number(value);
  return `₹${Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0)).toLocaleString('en-IN')}`;
}
