import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';

export default function CampaignBanner() {
  return (
    <section
      aria-label="Special seasonal offer"
      className="group relative flex min-h-[300px] items-stretch overflow-hidden rounded-2xl bg-[#f0ece8] shadow-sm transition-shadow duration-500 hover:shadow-[0_24px_50px_-24px_rgba(93,0,150,0.35)] md:min-h-[400px]"
    >
      {/* Image — right side, full height, slow zoom on hover */}
      <div className="absolute right-0 top-0 h-full w-[70%] overflow-hidden md:w-[65%]">
        <img
          src="/campaign.jpg"
          alt="Everyday style campaign"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-[center_top] transition-transform duration-[1200ms] ease-out group-hover:scale-105"
        />
      </div>

      {/* Scrim — keeps text readable on every screen size */}
      <div
        className="pointer-events-none absolute inset-0 md:hidden"
        style={{ background: 'linear-gradient(90deg, #f0ece8 0%, rgba(240,236,232,0.94) 38%, rgba(240,236,232,0.55) 65%, rgba(240,236,232,0.1) 100%)' }}
      />
      <div
        className="pointer-events-none absolute inset-0 hidden md:block"
        style={{ background: 'linear-gradient(90deg, #f0ece8 0%, #f0ece8 30%, rgba(240,236,232,0.85) 48%, rgba(240,236,232,0.3) 62%, transparent 75%)' }}
      />

      {/* Text content */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative z-10 flex w-[78%] flex-col justify-center gap-2 p-5 sm:w-[62%] md:w-[55%] md:p-14"
      >
        <span className="text-xs font-bold uppercase tracking-[0.25em] text-sale">Special Seasonal Offer</span>
        <h2 className="font-display text-3xl font-extrabold leading-[1.05] tracking-tight text-primary-deep sm:text-4xl md:text-5xl lg:text-6xl">
          EVERYDAY<br />STYLE
        </h2>
        <p className="text-base font-semibold text-foreground/80 md:text-xl">Discover More, Love More</p>
        <p className="text-sm text-foreground/80 md:text-base">
          Save up to{' '}
          <span className="rounded-md bg-sale px-2 py-0.5 font-display text-base font-bold text-white md:text-xl">20% OFF</span>
        </p>
        <Link
          to="/category/fashion-lifestyle"
          className="mt-3 flex h-11 w-fit items-center gap-2 rounded-full bg-sale px-7 text-sm font-bold text-white shadow-[0_14px_34px_-14px_rgba(211,23,16,0.6)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-primary focus-visible:bg-primary"
        >
          Shop Now <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
        </Link>
      </motion.div>
    </section>
  );
}
