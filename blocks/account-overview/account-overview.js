import { getAccountOrders, getAccountProfile } from '../../scripts/account.js';

function addText(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function addLink(parent, href, label, className) {
  const link = document.createElement('a');
  link.href = href;
  link.className = className;
  link.textContent = label;
  parent.append(link);
  return link;
}

export default function decorate(block) {
  const profile = getAccountProfile();
  const orderCount = getAccountOrders().length;
  const main = block.closest('main');
  const hasPageHeading = main
    && [...main.querySelectorAll('h1')].some((pageHeading) => !block.contains(pageHeading));
  block.replaceChildren();

  if (!hasPageHeading) addText(block, 'h1', 'account-overview-title', 'My Account');
  const intro = addText(
    block,
    'p',
    'account-overview-intro',
    'Your account details and shopping activity, all in one place.',
  );
  const layout = document.createElement('div');
  layout.className = 'account-overview-layout';

  const profileCard = document.createElement('section');
  profileCard.className = 'account-overview-card account-overview-profile';
  addText(profileCard, 'h2', 'account-overview-card-title', 'Profile');
  addText(profileCard, 'p', 'account-overview-name', profile.name);
  addText(profileCard, 'p', 'account-overview-email', profile.email);
  if (profile.phone) addText(profileCard, 'p', 'account-overview-phone', profile.phone);
  addText(
    profileCard,
    'p',
    'account-overview-demo-note',
    'Demo profile only. No sign-in or authentication is used.',
  );
  addLink(profileCard, '/profile', 'EDIT PROFILE DETAILS', 'account-overview-edit');

  const linksCard = document.createElement('nav');
  linksCard.className = 'account-overview-card account-overview-links';
  linksCard.setAttribute('aria-label', 'Account links');
  addText(linksCard, 'h2', 'account-overview-card-title', 'Your account');
  addLink(
    linksCard,
    '/account/orders',
    `VIEW ORDERS (${orderCount})`,
    'account-overview-link account-overview-orders-link',
  );
  addLink(
    linksCard,
    '/account#account-addresses',
    'MANAGE ADDRESSES',
    'account-overview-link',
  );
  addLink(linksCard, '/cart', 'VIEW YOUR BAG', 'account-overview-link');
  addLink(linksCard, '/wishlist', 'VIEW YOUR WISHLIST', 'account-overview-link');

  layout.append(profileCard, linksCard);
  block.append(intro, layout);
}
