import { loadCSS } from '../../scripts/aem.js';
import decoratePdp from '../pdp/pdp.js';

export default async function decorate(block) {
  block.classList.add('pdp');
  await loadCSS(new URL('../pdp/pdp.css', import.meta.url).href);
  await decoratePdp(block);
}
