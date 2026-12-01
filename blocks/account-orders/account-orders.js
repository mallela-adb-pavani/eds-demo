import {
  formatAccountAddress,
  formatAccountDate,
  formatAccountINR,
  getAccountOrders,
} from '../../scripts/account.js';

function addText(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderOrderItems(order, parent) {
  if (!order.items.length) {
    addText(parent, 'p', 'account-orders-no-items', 'Item details are unavailable for this order.');
    return;
  }

  const details = document.createElement('details');
  details.className = 'account-orders-items';
  const summary = addText(
    details,
    'summary',
    '',
    `View ${order.itemsCount} ${order.itemsCount === 1 ? 'item' : 'items'}`,
  );
  summary.setAttribute('aria-label', `View items for order ${order.orderId}`);
  const list = document.createElement('ul');
  order.items.forEach((item) => {
    const quantity = Number(item.qty) || 1;
    const description = `${item.name || 'Product'} · Size ${item.size || '—'} · Qty ${quantity}`;
    addText(list, 'li', '', description);
  });
  details.append(list);
  parent.append(details);
}

export default function decorate(block) {
  const orders = getAccountOrders();
  const main = block.closest('main');
  const hasPageHeading = main
    && [...main.querySelectorAll('h1')].some((pageHeading) => !block.contains(pageHeading));
  block.replaceChildren();

  if (!hasPageHeading) addText(block, 'h1', 'account-orders-title', 'My Orders');
  const intro = addText(
    block,
    'p',
    'account-orders-intro',
    'Orders placed in this demo are saved in this browser.',
  );
  const backLink = document.createElement('a');
  backLink.className = 'account-orders-back';
  backLink.href = '/account';
  backLink.textContent = 'BACK TO MY ACCOUNT';
  block.append(intro, backLink);

  if (!orders.length) {
    const empty = document.createElement('section');
    empty.className = 'account-orders-empty';
    addText(empty, 'h2', '', 'No orders yet');
    addText(empty, 'p', '', 'Your orders will appear here after you place one.');
    const shopLink = document.createElement('a');
    shopLink.href = '/women';
    shopLink.textContent = 'EXPLORE PRODUCTS';
    empty.append(shopLink);
    block.append(empty);
    return;
  }

  const orderList = document.createElement('div');
  orderList.className = 'account-orders-list';
  orders.forEach((order) => {
    const card = document.createElement('article');
    card.className = 'account-orders-card';

    const header = document.createElement('div');
    header.className = 'account-orders-card-header';
    addText(header, 'h2', 'account-orders-id', `Order #${order.orderId}`);
    addText(header, 'span', 'account-orders-status', order.status);

    const metadata = document.createElement('div');
    metadata.className = 'account-orders-meta';
    const date = addText(metadata, 'time', '', formatAccountDate(order.date));
    const parsedDate = new Date(order.date);
    if (!Number.isNaN(parsedDate.getTime())) date.dateTime = parsedDate.toISOString();
    addText(
      metadata,
      'span',
      '',
      `${order.itemsCount} ${order.itemsCount === 1 ? 'item' : 'items'}`,
    );

    addText(
      card,
      'p',
      'account-orders-total',
      `Total: ${formatAccountINR(order.total)}`,
    );
    if (order.deliveryAddress) {
      const deliveryAddress = document.createElement('address');
      deliveryAddress.className = 'account-orders-delivery-address';
      addText(
        deliveryAddress,
        'strong',
        '',
        `Delivered to ${order.deliveryAddress.fullName}`,
      );
      addText(deliveryAddress, 'span', '', formatAccountAddress(order.deliveryAddress));
      card.append(deliveryAddress);
    }
    card.prepend(header, metadata);
    renderOrderItems(order, card);
    orderList.append(card);
  });
  block.append(orderList);
}
