import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Facebook, Instagram, Youtube, MapPin, Mail, Phone, Clock, ChevronDown } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

// Column heading + links. Collapsible on phones, always open from md up.
const FooterColumn = ({ title, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <nav aria-label={title} className="border-b border-white/20 md:border-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[48px] w-full items-center justify-between text-left text-sm font-bold uppercase tracking-wider md:mb-3 md:min-h-0 md:cursor-default"
      >
        {title}
        <ChevronDown className={`h-4 w-4 transition-transform duration-200 md:hidden ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div className={`${open ? 'block' : 'hidden'} pb-3 md:block md:pb-0`}>{children}</div>
    </nav>
  );
};

const Footer = () => {
  const { t } = useLanguage();
  const { pathname } = useLocation();

  const cols = [
    {
      title: t('aboutUs') || 'About Sholok',
      links: [
        { label: t('aboutUs') || 'About Us', to: '/about' },
        { label: t('contactUs') || 'Contact Us', to: '/contact' },
      ],
    },
    {
      title: t('customerService') || 'Customer Service',
      links: [
        { label: t('helpLine') || 'Help Center', to: '/help' },
        { label: t('shippingInfo') || 'Shipping Information', to: '/shipping' },
        { label: t('returnPolicy') || 'Returns and Refunds', to: '/return-policy' },
        { label: t('faq') || 'FAQs', to: '/faq' },
      ],
    },
    {
      title: 'Shopping',
      links: [
        { label: 'Shop All', to: '/categories' },
        { label: 'New Arrivals', to: '/discover' },
        { label: 'Flash Sales', to: '/flash-sales' },
        { label: 'Trending Items', to: '/offers' },
        { label: t('deliveryAreas') || 'Delivery Areas', to: '/delivery-areas' },
      ],
    },
    {
      title: 'Seller Information',
      links: [
        { label: t('sellOnSholok') || 'Become a Seller', to: '/vendor/apply' },
        { label: t('privacyPolicy') || 'Privacy Policy', to: '/privacy-policy' },
        { label: t('termsConditions') || 'Terms & Conditions', to: '/terms' },
      ],
    },
  ];

  const social = [
    { Icon: Facebook, name: 'Facebook', href: 'https://www.facebook.com/' },
    { Icon: Instagram, name: 'Instagram', href: 'https://www.instagram.com/' },
    { Icon: Youtube, name: 'YouTube', href: 'https://www.youtube.com/' },
  ];

  return (
    <footer className="mt-12 text-white" style={{ backgroundColor: '#D31710' }}>
      <div className="container mx-auto py-10 md:py-12">
        <div className="grid grid-cols-1 gap-x-8 gap-y-8 md:grid-cols-4 lg:grid-cols-6 lg:gap-x-10">
          {/* Brand column */}
          <div className="md:col-span-4 lg:col-span-2">
            <p className="font-logo text-3xl leading-none">SHOLOK</p>
            <p className="mt-4 max-w-xs text-sm leading-6 text-white/85">
              Fashion, beauty, home and everyday essentials — discover more and love more, all in one place.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm">
              <li>
                <a href="tel:+8801716509407" className="flex items-center gap-2.5 text-white/90 hover:text-white hover:underline">
                  <Phone className="h-4 w-4 flex-shrink-0" aria-hidden="true" /> +8801716509407
                </a>
              </li>
              <li>
                <a href="mailto:support@sholok.com" className="flex items-center gap-2.5 break-all text-white/90 hover:text-white hover:underline">
                  <Mail className="h-4 w-4 flex-shrink-0" aria-hidden="true" /> support@sholok.com
                </a>
              </li>
              <li className="flex items-start gap-2.5 text-white/90">
                <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
                <span>123 Shopping Street, Dhaka 1000, Bangladesh</span>
              </li>
              <li className="flex items-center gap-2.5 text-white/90">
                <Clock className="h-4 w-4 flex-shrink-0" aria-hidden="true" /> Every day, 10 AM – 8 PM
              </li>
            </ul>
            <div className="mt-5 flex gap-2">
              {social.map(({ Icon, name, href }) => (
                <a
                  key={name}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={name}
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/40 transition-colors duration-200 hover:bg-white hover:text-sale"
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          {/* Link columns */}
          {cols.map((col) => (
            <FooterColumn key={col.title} title={col.title}>
              <ul className="space-y-1 text-sm">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to} className="inline-block py-1 text-white/90 transition-colors hover:text-white hover:underline">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </FooterColumn>
          ))}
        </div>

        {/* Payment methods */}
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-white/20 pt-6">
          <span className="text-sm font-bold uppercase tracking-wider">We Accept</span>
          <div className="flex flex-wrap gap-2">
            {(pathname === '/checkout' ? ['Cash on Delivery'] : ['Cash on Delivery', 'bKash', 'Nagad', 'Card / Online']).map((m) => (
              <span key={m} className="rounded-md bg-white px-2.5 py-1 text-xs font-bold text-sale">{m}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/25">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-2 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-xs text-white/85">
          <span>© {new Date().getFullYear()} Sholok Shopping. All rights reserved.</span>
          <span>Made with care in Bangladesh</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
