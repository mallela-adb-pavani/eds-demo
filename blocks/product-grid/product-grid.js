import { renderProductCards } from '../../scripts/products.js';

const CATEGORIES = new Set(['men', 'women', 'kids', 'beauty', 'all']);

function getCategory(block) {
  const authoredTokens = (block.textContent || '').toLowerCase().match(/[a-z]+/g) || [];
  const authoredCategory = authoredTokens.find((token) => CATEGORIES.has(token));
  if (authoredCategory) return authoredCategory;

  const path = window.location.pathname.split('/').filter(Boolean).pop()?.toLowerCase() || 'all';
  if (path === 'new-arrivals') return 'all';
  return CATEGORIES.has(path) ? path : 'all';
}

export default async function decorate(block) {
  await renderProductCards(block, getCategory(block));
}
