const DEFAULT_SLIDE_LINKS = [
  { href: '/women', label: 'Shop festive styles' },
  { href: '/men', label: "Shop men's athleisure" },
  { href: '/women', label: "Shop women's new-season styles" },
  { href: '/beauty', label: 'Shop beauty products' },
];

function deferSlideImages(slide) {
  const picture = slide.querySelector('.carousel-slide-image picture');
  if (!picture) return;

  picture.querySelectorAll('source[srcset]').forEach((source) => {
    source.dataset.srcset = source.getAttribute('srcset');
    source.removeAttribute('srcset');
  });

  const image = picture.querySelector('img');
  if (!image) return;
  if (image.hasAttribute('src')) {
    image.dataset.src = image.getAttribute('src');
    image.removeAttribute('src');
  }
  if (image.hasAttribute('srcset')) {
    image.dataset.srcset = image.getAttribute('srcset');
    image.removeAttribute('srcset');
  }
  image.loading = 'lazy';
  picture.dataset.deferred = 'true';
}

function loadSlideImages(slide) {
  const picture = slide.querySelector('.carousel-slide-image picture');
  if (!picture || picture.dataset.deferred !== 'true') return;

  picture.querySelectorAll('source[data-srcset]').forEach((source) => {
    source.setAttribute('srcset', source.dataset.srcset);
    delete source.dataset.srcset;
  });

  const image = picture.querySelector('img');
  if (image) {
    image.loading = 'eager';
    if (image.dataset.srcset) {
      image.setAttribute('srcset', image.dataset.srcset);
      delete image.dataset.srcset;
    }
    if (image.dataset.src) {
      image.setAttribute('src', image.dataset.src);
      delete image.dataset.src;
    }
  }
  delete picture.dataset.deferred;
}

function updateActiveSlide(slide) {
  const block = slide.closest('.carousel');
  const slideIndex = Number(slide.dataset.slideIndex);
  const slides = [...block.querySelectorAll('.carousel-slide')];

  block.dataset.activeSlide = slideIndex;
  loadSlideImages(slide);
  const nextSlide = slides[(slideIndex + 1) % slides.length];
  if (nextSlide && nextSlide !== slide) loadSlideImages(nextSlide);

  slides.forEach((item, index) => {
    item.setAttribute('aria-hidden', index !== slideIndex);

    item.querySelectorAll('a').forEach((link) => {
      if (index !== slideIndex) {
        link.setAttribute('tabindex', '-1');
      } else {
        link.removeAttribute('tabindex');
      }
    });
  });
}

function showSlide(block, slideIndex = 0) {
  const slides = [...block.querySelectorAll('.carousel-slide')];

  if (!slides.length) return;

  let index = slideIndex;

  if (index < 0) {
    index = slides.length - 1;
  }

  if (index >= slides.length) {
    index = 0;
  }

  const activeSlide = slides[index];

  updateActiveSlide(activeSlide);

  block.querySelector('.carousel-slides').scrollTo({
    left: activeSlide.offsetLeft,
    behavior: 'smooth',
  });
}

function observeSlides(block) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          updateActiveSlide(entry.target);
        }
      });
    },
    {
      threshold: 0.6,
    },
  );

  block.querySelectorAll('.carousel-slide').forEach((slide) => {
    observer.observe(slide);
  });
}

function createSlide(row, slideIndex, slideCount, carouselId) {
  const slide = document.createElement('li');

  slide.classList.add('carousel-slide');
  slide.setAttribute('role', 'group');
  slide.setAttribute('aria-roledescription', 'slide');
  slide.setAttribute('aria-label', `Slide ${slideIndex + 1} of ${slideCount}`);
  slide.dataset.slideIndex = slideIndex;

  slide.id = `carousel-${carouselId}-slide-${slideIndex}`;

  row.querySelectorAll(':scope > div').forEach((column, index) => {
    const hasContent = column.textContent.trim()
      || column.querySelector('img, picture, video, iframe, canvas, svg');
    if (!hasContent) return;

    column.classList.add(
      `carousel-slide-${index === 0 ? 'image' : 'content'}`,
    );

    slide.append(column);
  });

  const image = slide.querySelector('.carousel-slide-image img');
  if (slideIndex === 0 && image) {
    image.loading = 'eager';
    image.fetchPriority = 'high';
  } else {
    deferSlideImages(slide);
  }

  return slide;
}

function makeSlideImageClickable(slide, slideIndex) {
  const picture = slide.querySelector('.carousel-slide-image picture');
  if (!picture) return;

  const authoredImageLink = picture.closest('a[href]');
  const authoredContentLink = slide.querySelector('.carousel-slide-content a[href]');
  const fallback = DEFAULT_SLIDE_LINKS[slideIndex];
  const href = authoredImageLink?.href || authoredContentLink?.href || fallback?.href;

  if (!href) return;

  const link = authoredImageLink || document.createElement('a');
  if (!authoredImageLink) {
    picture.replaceWith(link);
    link.append(picture);
  }

  link.classList.add('carousel-slide-image-link');
  link.href = href;
  if (!link.textContent.trim() && !picture.querySelector('img')?.alt) {
    link.setAttribute(
      'aria-label',
      authoredContentLink?.textContent.trim() || fallback?.label || 'Shop this collection',
    );
  }
}

let carouselId = 0;

export default function decorate(block) {
  carouselId += 1;

  block.id = `carousel-${carouselId}`;

  const rows = [...block.querySelectorAll(':scope > div')];

  block.setAttribute('role', 'region');

  block.setAttribute(
    'aria-roledescription',
    'Carousel',
  );
  block.setAttribute('aria-label', 'Featured collections and promotions');

  const container = document.createElement('div');
  container.classList.add('carousel-slides-container');

  const slidesWrapper = document.createElement('ul');
  slidesWrapper.classList.add('carousel-slides');

  rows.forEach((row, index) => {
    const slide = createSlide(row, index, rows.length, carouselId);
    makeSlideImageClickable(slide, index);
    slidesWrapper.append(slide);

    row.remove();
  });

  container.append(slidesWrapper);

  block.innerHTML = '';
  block.append(container);

  block.dataset.activeSlide = 0;
  observeSlides(block);

  const firstSlide = block.querySelector('.carousel-slide');

  if (firstSlide) {
    updateActiveSlide(firstSlide);
  }

  const slides = block.querySelectorAll('.carousel-slide');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let autoplay;

  const stopAutoplay = () => {
    window.clearInterval(autoplay);
    autoplay = undefined;
  };

  const startAutoplay = () => {
    stopAutoplay();
    if (reducedMotion.matches || slides.length < 2) return;
    autoplay = window.setInterval(() => {
      showSlide(block, Number(block.dataset.activeSlide) + 1);
    }, 5000);
  };

  block.addEventListener('pointerenter', stopAutoplay, { once: true });
  block.addEventListener('pointerdown', stopAutoplay, { once: true });
  block.addEventListener('focusin', stopAutoplay, { once: true });
  reducedMotion.addEventListener('change', startAutoplay);
  startAutoplay();
}
