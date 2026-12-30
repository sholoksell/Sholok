// Shared by the storefront and the admin preview. Keep the two copies identical:
//   Sub Web/src/components/topslider/
//   Sub Web/ecommerce_admin/src/components/topslider/
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Gift, Heart, ShoppingBag, Sparkles, Star, Tag, Zap } from 'lucide-react';
import './TopSlider.css';

const ICONS = { 'arrow-right': ArrowRight, 'shopping-bag': ShoppingBag, sparkles: Sparkles, tag: Tag, heart: Heart, star: Star, zap: Zap, gift: Gift };

function Button({ button, language, onNavigate, tabIndex }) {
  const Icon = ICONS[button.icon];
  const label = (language === 'bn' && button.textBn) || button.text;
  const outline = button.style === 'outline';
  const internal = button.link?.startsWith('/') && button.target !== 'new';
  return (
    <a
      className="ts-cta"
      href={button.link || '#'}
      target={button.target === 'new' ? '_blank' : undefined}
      rel={button.target === 'new' ? 'noopener noreferrer' : undefined}
      tabIndex={tabIndex}
      onClick={(e) => {
        if (onNavigate === false) { e.preventDefault(); return; }
        if (!onNavigate || !internal || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        onNavigate(button.link);
      }}
      style={{
        '--ts-bg': outline ? 'rgba(255,255,255,.7)' : button.backgroundColor,
        '--ts-fg': button.textColor,
        '--ts-hover-bg': button.hoverBackgroundColor,
        '--ts-hover-fg': button.hoverTextColor,
        borderColor: outline ? button.backgroundColor : 'transparent',
      }}
    >
      {Icon && button.iconPosition === 'left' && <Icon size={16} aria-hidden="true" />}
      <span>{label}</span>
      {Icon && button.iconPosition === 'right' && <Icon size={16} aria-hidden="true" />}
    </a>
  );
}

export function TopSlide({ slide, language = 'en', active = true, load = true, eager = false, forceMobile, onNavigate }) {
  const [broken, setBroken] = useState({});
  useEffect(() => setBroken({}), [slide.desktopImage, slide.mobileImage]);
  const say = (key) => (language === 'bn' && slide[`${key}Bn`]) || slide[key];

  const mobileImage = broken.mobile ? '' : slide.mobileImage;
  // forceMobile is set by the preview; on the live page the browser picks via <source media>.
  const src = forceMobile ? mobileImage || slide.desktopImage : slide.desktopImage;
  const anim = (name) => (active && name && name !== 'none' ? ` ts-anim ts-anim-${name}` : '');
  const buttons = (slide.buttons || []).filter((b) => b.enabled && b.text);

  return (
    <div
      className={`ts-slide ts-h-${slide.textAlign} ts-v-${slide.verticalAlign}${mobileImage ? ' ts-has-mobile' : ''}`}
      style={{
        backgroundColor: slide.backgroundColor,
        '--ts-duration': `${slide.animationDuration}ms`,
        '--ts-delay': `${slide.animationDelay}ms`,
        '--ts-heading': `${slide.headingFontSize}px`,
        '--ts-sub': `${slide.subheadingFontSize}px`,
      }}
    >
      {load && src && !broken.desktop && (
        <picture>
          {forceMobile === undefined && mobileImage && <source media="(max-width: 767px)" srcSet={mobileImage} />}
          <img
            key={src}
            className="ts-image"
            src={src}
            alt={slide.altText || say('heading') || ''}
            loading={eager ? 'eager' : 'lazy'}
            fetchpriority={eager ? 'high' : 'auto'}
            style={{ objectFit: slide.imageFit, objectPosition: slide.focalPoint }}
            onError={(e) => {
              const usedMobile = mobileImage && e.currentTarget.currentSrc.endsWith(mobileImage);
              setBroken((b) => ({ ...b, [usedMobile ? 'mobile' : 'desktop']: true }));
            }}
          />
        </picture>
      )}
      {slide.overlayEnabled && (
        <div className="ts-layer" style={{ backgroundColor: slide.overlayColor, opacity: slide.overlayOpacity / 100 }} />
      )}
      {/* small screens without their own artwork: keep the text readable over the desktop image */}
      <div className="ts-layer ts-scrim" />
      <div className="ts-body">
        <div className="ts-text" style={{ maxWidth: slide.textMaxWidth }}>
          {say('tagline') && (
            <span className={`ts-tagline${anim(slide.textAnimation)}`}
              style={slide.taglineColor?.toUpperCase() === '#FFFFFF'
                ? { color: '#fff', background: '#D31710' }
                : { color: slide.taglineColor, background: `${slide.taglineColor}1f` }}>
              {say('tagline')}
            </span>
          )}
          <h2 className={`ts-heading${anim(slide.textAnimation)}`} style={{ color: slide.headingColor }}>{say('heading')}</h2>
          {say('subheading') && <p className={`ts-sub${anim(slide.textAnimation)}`} style={{ color: slide.subheadingColor }}>{say('subheading')}</p>}
          {say('description') && <p className={`ts-desc${anim(slide.textAnimation)}`} style={{ color: slide.subheadingColor }}>{say('description')}</p>}
          {buttons.length > 0 && (
            <div className={`ts-buttons${anim(slide.buttonAnimation)} ts-late`}>
              {buttons.map((b, i) => (
                <Button key={i} button={b} language={language} onNavigate={onNavigate} tabIndex={active ? 0 : -1} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TopSlider({ slides, settings, language = 'en', onNavigate, forceMobile, className = '' }) {
  const [state, setState] = useState({ current: 0, previous: 0 });
  const [hovered, setHovered] = useState(false);
  const [touched, setTouched] = useState(false);
  const [focused, setFocused] = useState(false);
  const touchX = useRef(null);
  const touchTimer = useRef(null);
  const count = slides.length;
  const current = Math.min(state.current, Math.max(0, count - 1));
  const loop = settings.infiniteLoop;

  const go = useCallback((n) => {
    setState((s) => {
      if (!count) return s;
      const next = loop ? (n + count) % count : Math.max(0, Math.min(count - 1, n));
      return next === s.current ? s : { current: next, previous: s.current };
    });
  }, [count, loop]);

  useEffect(() => {
    if (!settings.autoplay || count < 2 || hovered || touched || focused) return undefined;
    if (!loop && current === count - 1) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setTimeout(() => go(current + 1), settings.autoplayInterval * 1000);
    return () => clearTimeout(timer);
  }, [settings.autoplay, settings.autoplayInterval, count, hovered, touched, focused, loop, current, go]);

  useEffect(() => () => clearTimeout(touchTimer.current), []);

  if (!count) return null;
  const sliding = (settings.transition === 'per-slide' ? slides[current].transition : settings.transition) === 'slide';
  const distance = (i) => {
    let d = i - current;
    if (loop && d > count / 2) d -= count;
    if (loop && d < -count / 2) d += count;
    return d;
  };

  return (
    <section
      className={`ts-root ${className}`}
      aria-roledescription="carousel"
      aria-label="Featured offers"
      data-current={current}
      // mouse only: a tap also fires mouseenter and would leave autoplay stuck
      onPointerEnter={(e) => e.pointerType === 'mouse' && settings.pauseOnHover && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
      onFocus={(e) => e.target.matches(':focus-visible') && setFocused(true)}
      onBlur={() => setFocused(false)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
        if (settings.pauseOnTouch) { clearTimeout(touchTimer.current); setTouched(true); }
      }}
      onTouchEnd={(e) => {
        if (settings.pauseOnTouch) touchTimer.current = setTimeout(() => setTouched(false), 10000);
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      {slides.map((slide, i) => {
        const active = i === current;
        const moving = active || i === state.previous;
        const near = Math.abs(distance(i)) <= 1 || moving;
        return (
          <div
            key={slide.id ?? i}
            className="ts-frame"
            aria-hidden={!active}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            style={{
              opacity: sliding ? 1 : active ? 1 : 0,
              transform: sliding ? `translateX(${active ? 0 : Math.sign(distance(i) || 1) * 100}%)` : 'none',
              visibility: sliding && !moving ? 'hidden' : 'visible',
              pointerEvents: active ? 'auto' : 'none',
              zIndex: active ? 2 : 1,
              transitionDuration: `${settings.transitionSpeed}ms`,
            }}
          >
            <TopSlide slide={slide} language={language} active={active} load={near} eager={i === 0} forceMobile={forceMobile} onNavigate={onNavigate} />
          </div>
        );
      })}

      {count > 1 && settings.showArrows && (
        <>
          <button type="button" className="ts-arrow ts-prev" aria-label="Previous slide" disabled={!loop && current === 0} onClick={() => go(current - 1)}>
            <ChevronLeft size={20} />
          </button>
          <button type="button" className="ts-arrow ts-next" aria-label="Next slide" disabled={!loop && current === count - 1} onClick={() => go(current + 1)}>
            <ChevronRight size={20} />
          </button>
        </>
      )}
      {count > 1 && settings.showDots && (
        <div className="ts-dots">
          {slides.map((slide, i) => (
            <button key={slide.id ?? i} type="button" className={i === current ? 'ts-dot ts-dot-on' : 'ts-dot'}
              aria-label={`Go to slide ${i + 1}`} aria-current={i === current} onClick={() => go(i)} />
          ))}
        </div>
      )}
    </section>
  );
}
