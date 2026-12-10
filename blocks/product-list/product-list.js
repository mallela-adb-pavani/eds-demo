import { renderProductCards } from '../../scripts/products.js';

function getCategory() {
  const path = window.location.pathname.split('/').filter(Boolean).pop()?.toLowerCase() || 'all';
  return path === 'new-arrivals' ? 'all' : path;
}

export default async function decorate(block) {
  await renderProductCards(block, getCategory());
}
