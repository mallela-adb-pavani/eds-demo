import {
  createProductCard,
  getProducts,
  normalizeProduct,
  searchProducts,
} from '../../scripts/products.js';

export default async function decorate(block) {
  const initialQuery = new URLSearchParams(window.location.search).get('q') || '';
  block.replaceChildren();

  const wrapper = document.createElement('div');
  wrapper.className = 'fashion-search';

  const heading = document.createElement('h1');
  heading.textContent = 'Search products';

  const form = document.createElement('form');
  form.className = 'fashion-search-form';
  form.action = '/search';
  form.method = 'get';

  const input = document.createElement('input');
  input.type = 'search';
  input.name = 'q';
  input.value = initialQuery;
  input.placeholder = 'Search products, brands and categories';
  input.setAttribute('aria-label', 'Search products, brands and categories');
  form.append(input);

  const results = document.createElement('div');
  results.className = 'search-results';
  results.setAttribute('role', 'region');
  results.setAttribute('aria-label', 'Search results');
  results.setAttribute('aria-live', 'polite');

  wrapper.append(heading, form, results);
  block.append(wrapper);

  let latestSearch = 0;
  const renderResults = async (query) => {
    const requestId = latestSearch + 1;
    latestSearch = requestId;
    const normalizedQuery = query.trim();
    results.replaceChildren();
    results.setAttribute('role', 'region');

    if (!normalizedQuery) {
      results.textContent = 'Enter a product name, brand, or category to search.';
      return;
    }

    try {
      const rows = await getProducts();
      if (requestId !== latestSearch) return;

      const products = rows.map(normalizeProduct).filter(Boolean);
      const matches = searchProducts(products, normalizedQuery);
      if (!matches.length) {
        results.textContent = 'No products found. Try another search.';
        return;
      }

      const grid = document.createElement('div');
      grid.className = 'search-results-grid';
      matches.forEach((product) => grid.append(createProductCard(product)));
      results.replaceChildren(grid);
    } catch (error) {
      if (requestId !== latestSearch) return;
      // eslint-disable-next-line no-console
      console.error('Unable to search the product catalog', error);
      results.textContent = 'Search is temporarily unavailable. Please try again later.';
      results.setAttribute('role', 'alert');
    }
  };

  input.addEventListener('input', () => renderResults(input.value));
  await renderResults(initialQuery);
}
