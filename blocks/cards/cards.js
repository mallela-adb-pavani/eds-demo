import { createOptimizedPicture } from '../../scripts/aem.js';

const HOME_CARD_DESTINATIONS = new Map([
  ['office wear', '/men'],
  ["women's activewear", '/women'],
  ['ethnic wear', '/women'],
  ["men's activewear", '/men'],
  ["kid's wear", '/kids'],
  ['beauty & makeup', '/beauty'],
  ['nike', '/product?id=nike-tshirt'],
  ["levi's", '/product?id=levis-jeans'],
]);

function makeCardsClickable(block, list) {
  const isHomeCards = block.closest('.section.cards-container');

  list.querySelectorAll('li').forEach((card) => {
    const title = card.querySelector('.cards-card-body h2, .cards-card-body h3, .cards-card-body h4')
      ?.textContent.trim().toLowerCase();
    const destination = isHomeCards ? HOME_CARD_DESTINATIONS.get(title) : '';
    const body = card.querySelector('.cards-card-body');
    let link = body.querySelector('a[href]');

    if (!link && destination) {
      link = document.createElement('a');
      link.href = destination;
      link.setAttribute('aria-label', `Shop ${title}`);
      link.classList.add('cards-card-link-overlay');
      body.append(link);
    } else if (link && destination) {
      link.href = destination;
    }

    if (!link) return;
    link.classList.add('cards-card-link');
  });
}

export default function decorate(block) {
  /* change to ul, li */
  const ul = document.createElement('ul');
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((div) => {
      if (div.children.length === 1 && div.querySelector('picture')) div.className = 'cards-card-image';
      else div.className = 'cards-card-body';
    });
    ul.append(li);
  });
  ul.querySelectorAll('picture > img').forEach((img) => img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }])));
  block.replaceChildren(ul);
  makeCardsClickable(block, ul);
}
