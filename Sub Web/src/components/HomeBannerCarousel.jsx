import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import TopSlider from '@/components/topslider/TopSlider';
import { useLanguage } from '@/contexts/LanguageContext';

// Same box as before the slider became admin-managed: do not change these classes.
const FRAME = 'rounded-xl min-h-[280px] md:min-h-[600px] flex-1';

// Shown only when the slider API cannot be reached, so the homepage is never blank.
const fallbackSlide = (id, tagline, heading, subheading, image, link) => ({
  id, tagline, heading, subheading, desktopImage: image, mobileImage: '', altText: heading,
  focalPoint: 'center', imageFit: 'contain', backgroundColor: '#f3e8ff', overlayEnabled: false,
  textAlign: 'left', verticalAlign: 'center', headingColor: '#3B0764', taglineColor: '#D31710',
  subheadingColor: '#374151', headingFontSize: 52, subheadingFontSize: 16, textMaxWidth: 520,
  transition: 'fade', textAnimation: 'none', buttonAnimation: 'none', animationDuration: 0, animationDelay: 0,
  buttons: [{ enabled: true, text: 'Shop Now', link, icon: 'arrow-right', iconPosition: 'right', style: 'primary',
    backgroundColor: '#5D0096', textColor: '#FFFFFF', hoverBackgroundColor: '#45006F', hoverTextColor: '#FFFFFF', target: 'same' }],
});

const FALLBACK = {
  settings: { enabled: true, autoplay: true, autoplayInterval: 6, transitionSpeed: 700, transition: 'fade',
    showArrows: true, showDots: true, pauseOnHover: true, pauseOnTouch: true, infiniteLoop: true },
  slides: [
    fallbackSlide('f1', 'New Season Edit', 'Discover Your Everyday Style', 'Fresh silhouettes and easy favourites for every day of the week.',
      '/uploads/supreme-digital-lawn-vol-01.jpg', '/category/womens-clothing'),
    fallbackSlide('f2', 'Top Picks', 'Style, Beauty & More — All in One Place', 'Curated collections to suit every taste and occasion.',
      '/uploads/supreme-digital-lawn-vol-01-3.jpg', '/category/beauty-makeup'),
  ],
};

export default function HomeBannerCarousel() {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    let live = true;
    fetch('/api/top-slider/public')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json) => { if (live) setData(json); })
      .catch(() => { if (live) setData(FALLBACK); });
    return () => { live = false; };
  }, []);

  if (!data) return <div className={`${FRAME} bg-gray-100 animate-pulse`} aria-busy="true" />;
  // Slider switched off or nothing published: the area is left out.
  if (!data.settings.enabled || !data.slides.length) return null;

  return (
    <TopSlider className={FRAME} slides={data.slides} settings={data.settings} language={language}
      onNavigate={(to) => navigate(to)} />
  );
}
