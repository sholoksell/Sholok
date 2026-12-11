import Header from '@/components/portal/Header';
import { useLanguage } from '@/contexts/LanguageContext';
import { Mail, MessageCircle, Phone, FileText, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { useState } from 'react';

const faqs = [
  {
    q: 'How do I search for products?',
    a: 'Use the search bar at the top of the page. You can search in English, Bangla, or Banglish. Try searching for "phone", "মোবাইল", or "jama".',
  },
  {
    q: 'How do I create an account?',
    a: 'Click the "Register" button in the top navigation. Fill in your details and verify your email to get started.',
  },
  {
    q: 'How do I track my orders?',
    a: 'Go to Orders in the navigation menu. You can view the status of all your past and current orders there.',
  },
  {
    q: 'What payment methods are accepted?',
    a: 'Sholok accepts bKash, Nagad, Rocket, credit/debit cards, and cash on delivery for eligible orders.',
  },
  {
    q: 'How do I return a product?',
    a: 'Contact our support team within 7 days of delivery. Products must be unused and in original packaging.',
  },
  {
    q: 'Is my personal data safe?',
    a: 'Yes. Sholok uses industry-standard encryption to protect your personal and payment information.',
  },
  {
    q: 'How do I sell on Sholok (Smart Store)?',
    a: 'Sign up for a seller account through the Smart Store section. You can list your products and manage orders directly from your dashboard.',
  },
];

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border last:border-0">
      <button
        className="w-full flex items-center justify-between py-4 text-left font-medium hover:text-primary transition-colors"
        onClick={() => setOpen(!open)}
      >
        <span>{q}</span>
        {open ? <ChevronUp className="h-4 w-4 flex-shrink-0" /> : <ChevronDown className="h-4 w-4 flex-shrink-0" />}
      </button>
      {open && <p className="pb-4 text-muted-foreground text-sm leading-relaxed">{a}</p>}
    </div>
  );
}

const Help = () => {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const filtered = faqs.filter(
    f => f.q.toLowerCase().includes(search.toLowerCase()) || f.a.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background">
      <Header />

      {/* Hero */}
      <div className="bg-primary/5 border-b border-border py-12 text-center px-4">
        <h1 className="text-3xl md:text-4xl font-bold mb-3">Help &amp; Support</h1>
        <p className="text-muted-foreground mb-6 max-w-md mx-auto">
          Find answers, get in touch, or browse our FAQs.
        </p>
        <div className="relative max-w-sm mx-auto">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search help articles…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 rounded-full border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-10">
        {/* Contact cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
          {[
            { icon: MessageCircle, label: 'Live Chat', desc: 'Chat with us in real-time', action: '#' },
            { icon: Mail, label: 'Email Support', desc: 'support@sholok.com', action: 'mailto:support@sholok.com' },
            { icon: Phone, label: 'Phone', desc: '+880 1700-000000', action: 'tel:+8801700000000' },
          ].map(({ icon: Icon, label, desc, action }) => (
            <a
              key={label}
              href={action}
              className="flex flex-col items-center gap-2 p-6 rounded-xl border border-border hover:border-primary/40 hover:bg-primary/5 transition-colors text-center"
            >
              <div className="p-3 rounded-full bg-primary/10">
                <Icon className="h-5 w-5 text-primary" />
              </div>
              <span className="font-semibold">{label}</span>
              <span className="text-xs text-muted-foreground">{desc}</span>
            </a>
          ))}
        </div>

        {/* FAQ */}
        <div className="mb-4 flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-bold">Frequently Asked Questions</h2>
        </div>
        <div className="rounded-xl border border-border px-4">
          {filtered.length > 0
            ? filtered.map(f => <FaqItem key={f.q} q={f.q} a={f.a} />)
            : <p className="py-8 text-center text-muted-foreground">No results for "{search}"</p>}
        </div>
      </div>
    </div>
  );
};

export default Help;
