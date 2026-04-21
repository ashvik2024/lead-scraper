import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// ── Animated counter ──────────────────────────────────────────────────────────
function Counter({ end, suffix = '', duration = 2000 }) {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const started = useRef(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true;
        const start = performance.now();
        const tick = (now) => {
          const p = Math.min((now - start) / duration, 1);
          const ease = 1 - Math.pow(1 - p, 3);
          setCount(Math.round(ease * end));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    }, { threshold: 0.5 });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [end, duration]);

  return <span ref={ref}>{count.toLocaleString()}{suffix}</span>;
}

// ── Section fade-in on scroll ──────────────────────────────────────────────────
function FadeIn({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold: 0.1 });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ${className} ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
      }`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

// ── Feature card ───────────────────────────────────────────────────────────────
const features = [
  {
    icon: '🔍',
    title: 'Smart Email Extraction',
    desc: 'Decodes Cloudflare obfuscation, [at] patterns, Unicode lookalikes — finds every email hidden on a page.',
    gradient: 'from-blue-500/10 to-blue-600/5',
    border: 'hover:border-blue-500/30',
  },
  {
    icon: '⚡',
    title: 'Real-Time Progress',
    desc: 'Watch leads appear as they\'re found. Live SSE stream shows each URL processed in real time.',
    gradient: 'from-violet-500/10 to-violet-600/5',
    border: 'hover:border-violet-500/30',
  },
  {
    icon: '🎯',
    title: 'Lead Scoring',
    desc: 'Every lead scored 0–100 based on email quality, name, phone, and company completeness.',
    gradient: 'from-emerald-500/10 to-emerald-600/5',
    border: 'hover:border-emerald-500/30',
  },
  {
    icon: '📊',
    title: 'Google Sheets Sync',
    desc: 'Auto-append leads to your spreadsheet in real time as they\'re discovered. No manual export needed.',
    gradient: 'from-green-500/10 to-green-600/5',
    border: 'hover:border-green-500/30',
  },
  {
    icon: '📁',
    title: 'One-Click CSV Export',
    desc: 'Download Name, Email, Phone, WhatsApp, Company, Website and Score — per job or all at once.',
    gradient: 'from-amber-500/10 to-amber-600/5',
    border: 'hover:border-amber-500/30',
  },
  {
    icon: '🔒',
    title: 'Private by Default',
    desc: 'Every user\'s data is completely isolated. No sharing, no leaks — your leads are yours alone.',
    gradient: 'from-rose-500/10 to-rose-600/5',
    border: 'hover:border-rose-500/30',
  },
];

const steps = [
  {
    n: '01',
    title: 'Paste your URLs',
    desc: 'Drop in a list of website URLs — one per line. Supports any domain, any niche, any size.',
    icon: '📋',
  },
  {
    n: '02',
    title: 'We extract everything',
    desc: 'Our crawler visits each page, decodes obfuscated emails, and pulls names, phones, and companies.',
    icon: '🤖',
  },
  {
    n: '03',
    title: 'Export your leads',
    desc: 'Download a clean CSV or sync directly to Google Sheets. Your data, ready to act on.',
    icon: '🚀',
  },
];

const stats = [
  { value: 1000000, suffix: '+', label: 'Contacts Extracted' },
  { value: 99,      suffix: '.9%', label: 'Uptime Guaranteed' },
  { value: 10,      suffix: 'x', label: 'Faster Than Manual' },
  { value: 100,     suffix: '%', label: 'Free Forever' },
];

// ── Dashboard preview mockup ───────────────────────────────────────────────────
function DashboardPreview() {
  return (
    <div className="relative w-full max-w-2xl mx-auto">
      {/* Glow behind */}
      <div className="absolute inset-0 -m-8 blur-2xl" style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.2) 0%, transparent 70%)' }} />

      <div className="relative glass rounded-2xl border border-gray-700/50 overflow-hidden shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center gap-2 px-4 py-3 bg-gray-900/80 border-b border-gray-800">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-red-500/60" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/60" />
            <div className="w-3 h-3 rounded-full bg-green-500/60" />
          </div>
          <div className="flex-1 text-center">
            <div className="inline-block px-3 py-1 bg-gray-800 rounded-md text-xs text-gray-400">
              app.contactfinder.io/dashboard
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 bg-gray-950/80">
          {/* Stats row */}
          <div className="grid grid-cols-4 gap-3">
            {[
              { label: 'Total Leads', value: '2,847', color: 'text-blue-400' },
              { label: 'Jobs Run', value: '38', color: 'text-violet-400' },
              { label: 'Active Jobs', value: '1', color: 'text-amber-400' },
              { label: 'Avg Score', value: '72/100', color: 'text-green-400' },
            ].map(s => (
              <div key={s.label} className="bg-gray-900 rounded-xl border border-gray-800 p-3">
                <p className="text-xs text-gray-500 mb-1">{s.label}</p>
                <p className={`text-base font-bold ${s.color}`}>{s.value}</p>
              </div>
            ))}
          </div>

          {/* Job rows */}
          <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-gray-800 text-xs font-semibold text-gray-400">Recent Jobs</div>
            {[
              { name: 'Shopify Freelancers — April', leads: 84, status: 'completed', pct: 100 },
              { name: 'WordPress Agency Leads', leads: 31, status: 'running', pct: 62 },
              { name: 'Etsy Sellers USA', leads: 0, status: 'pending', pct: 0 },
            ].map((job, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-gray-800/50 last:border-0">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-gray-200 truncate">{job.name}</p>
                  <div className="mt-1 w-32 bg-gray-800 rounded-full h-1">
                    <div
                      className={`h-1 rounded-full ${job.status === 'running' ? 'bg-blue-500 animate-pulse' : job.status === 'completed' ? 'bg-green-500' : 'bg-gray-600'}`}
                      style={{ width: `${job.pct}%` }}
                    />
                  </div>
                </div>
                <span className={`text-xs font-semibold ${job.status === 'completed' ? 'text-green-400' : job.status === 'running' ? 'text-blue-400' : 'text-gray-500'}`}>
                  {job.leads} leads
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Navbar ─────────────────────────────────────────────────────────────────────
function Navbar({ user }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handler);
    return () => window.removeEventListener('scroll', handler);
  }, []);

  return (
    <header className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
      scrolled ? 'glass border-b border-gray-800/50 shadow-xl shadow-black/20' : 'bg-transparent'
    }`}>
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-sm transition-transform group-hover:scale-105">
            🔍
          </div>
          <span className="font-bold text-white text-lg tracking-tight">Contact Finder</span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6">
          {[
            { href: '#features', label: 'Features' },
            { href: '#how-it-works', label: 'How it works' },
            { href: '#stats', label: 'Why us' },
          ].map(({ href, label }) => (
            <a key={href} href={href}
              className="text-sm text-gray-400 hover:text-white transition-colors font-medium"
            >
              {label}
            </a>
          ))}
        </nav>

        {/* CTAs */}
        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <Link to="/dashboard" className="btn-primary text-sm py-2">
              Go to Dashboard →
            </Link>
          ) : (
            <>
              <Link to="/login" className="text-sm text-gray-400 hover:text-white font-medium transition-colors px-3 py-2">
                Sign in
              </Link>
              <Link to="/register" className="btn-primary text-sm py-2">
                Get Started Free
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button className="md:hidden text-gray-400 hover:text-white" onClick={() => setMobileOpen(o => !o)}>
          <div className="space-y-1.5">
            <div className={`w-5 h-0.5 bg-current transition-all ${mobileOpen ? 'rotate-45 translate-y-2' : ''}`} />
            <div className={`w-5 h-0.5 bg-current transition-all ${mobileOpen ? 'opacity-0' : ''}`} />
            <div className={`w-5 h-0.5 bg-current transition-all ${mobileOpen ? '-rotate-45 -translate-y-2' : ''}`} />
          </div>
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden glass border-t border-gray-800/50 px-6 py-4 space-y-3">
          {[
            { href: '#features', label: 'Features' },
            { href: '#how-it-works', label: 'How it works' },
          ].map(({ href, label }) => (
            <a key={href} href={href} className="block text-gray-300 hover:text-white py-2 font-medium" onClick={() => setMobileOpen(false)}>
              {label}
            </a>
          ))}
          <div className="pt-2 space-y-2">
            <Link to="/login" className="block text-center btn-secondary w-full">Sign in</Link>
            <Link to="/register" className="block text-center btn-primary w-full">Get Started Free</Link>
          </div>
        </div>
      )}
    </header>
  );
}

// ── Landing page ───────────────────────────────────────────────────────────────
export default function Landing() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 overflow-x-hidden">
      <Navbar user={user} />

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-24 px-6 overflow-hidden">
        {/* Background gradient orbs */}
        <div className="absolute top-20 left-1/4 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none animate-float" />
        <div className="absolute top-40 right-1/4 w-80 h-80 bg-violet-600/10 rounded-full blur-3xl pointer-events-none animate-float-slow" />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full h-px bg-gradient-to-r from-transparent via-gray-700 to-transparent" />

        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16 animate-slide-up">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              Lead extraction at scale — free forever
            </div>

            <h1 className="text-5xl md:text-7xl font-black text-white leading-[1.05] tracking-tight mb-6">
              Find Business Contacts
              <br />
              <span className="gradient-text">from Any Website</span>
            </h1>

            <p className="text-xl text-gray-400 max-w-2xl mx-auto leading-relaxed mb-10">
              Paste a list of URLs. We crawl every page, decode obfuscated emails, and extract names, phones, and companies — automatically.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/register"
                className="btn-primary text-base px-8 py-3.5 rounded-2xl shadow-xl shadow-blue-600/25 hover:shadow-blue-500/40 hover:scale-105 transition-all"
              >
                Start for Free →
              </Link>
              <Link
                to="/login"
                className="btn-secondary text-base px-8 py-3.5 rounded-2xl"
              >
                Sign In
              </Link>
            </div>

            {/* Social proof */}
            <div className="flex items-center justify-center gap-6 mt-10 text-sm text-gray-500">
              <span className="flex items-center gap-1.5">
                <span className="text-green-400">✓</span> No credit card
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-green-400">✓</span> Private data
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-green-400">✓</span> Instant setup
              </span>
            </div>
          </div>

          {/* Dashboard preview */}
          <FadeIn delay={200}>
            <DashboardPreview />
          </FadeIn>
        </div>
      </section>

      {/* ── Stats ─────────────────────────────────────────────────────── */}
      <section id="stats" className="py-20 px-6 border-y border-gray-800/50">
        <div className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {stats.map((s, i) => (
            <FadeIn key={s.label} delay={i * 100}>
              <div>
                <p className="text-4xl font-black text-white mb-1">
                  <Counter end={s.value} suffix={s.suffix} />
                </p>
                <p className="text-sm text-gray-500 font-medium">{s.label}</p>
              </div>
            </FadeIn>
          ))}
        </div>
      </section>

      {/* ── Features ──────────────────────────────────────────────────── */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <div className="text-center mb-16">
              <p className="text-blue-400 font-semibold text-sm uppercase tracking-widest mb-3">Features</p>
              <h2 className="text-4xl md:text-5xl font-black text-white mb-4 tracking-tight">
                Everything you need to
                <br />
                <span className="gradient-text">generate quality leads</span>
              </h2>
              <p className="text-gray-400 text-lg max-w-xl mx-auto">
                Built for outreach professionals who need real contact data — fast.
              </p>
            </div>
          </FadeIn>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f, i) => (
              <FadeIn key={f.title} delay={i * 80}>
                <div className={`relative group p-6 rounded-2xl bg-gradient-to-br ${f.gradient} border border-gray-800 ${f.border} transition-all duration-300 hover:shadow-xl hover:shadow-black/30 hover:-translate-y-1 cursor-default`}>
                  <div className="text-3xl mb-4">{f.icon}</div>
                  <h3 className="text-white font-semibold text-lg mb-2">{f.title}</h3>
                  <p className="text-gray-400 text-sm leading-relaxed">{f.desc}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ──────────────────────────────────────────────── */}
      <section id="how-it-works" className="py-24 px-6 bg-gray-900/30">
        <div className="max-w-4xl mx-auto">
          <FadeIn>
            <div className="text-center mb-16">
              <p className="text-violet-400 font-semibold text-sm uppercase tracking-widest mb-3">How it works</p>
              <h2 className="text-4xl md:text-5xl font-black text-white tracking-tight">
                From URLs to leads
                <br />
                <span className="gradient-text">in 3 simple steps</span>
              </h2>
            </div>
          </FadeIn>

          <div className="space-y-6">
            {steps.map((step, i) => (
              <FadeIn key={step.n} delay={i * 120}>
                <div className="flex items-start gap-6 p-6 rounded-2xl bg-gray-900 border border-gray-800 hover:border-gray-700 transition-colors">
                  <div className="shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600/20 to-violet-600/20 border border-blue-500/20 flex items-center justify-center text-2xl">
                    {step.icon}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-baseline gap-3 mb-1">
                      <span className="text-xs font-black text-blue-500 tracking-widest">{step.n}</span>
                      <h3 className="text-white font-semibold text-lg">{step.title}</h3>
                    </div>
                    <p className="text-gray-400 text-sm leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final CTA ─────────────────────────────────────────────────── */}
      <section className="py-24 px-6">
        <div className="max-w-3xl mx-auto">
          <FadeIn>
            <div className="relative overflow-hidden rounded-3xl p-12 text-center bg-gradient-to-br from-blue-900/40 via-gray-900 to-violet-900/30 border border-blue-800/30">
              {/* Orbs */}
              <div className="absolute top-0 left-0 w-64 h-64 bg-blue-600/10 rounded-full blur-3xl" />
              <div className="absolute bottom-0 right-0 w-64 h-64 bg-violet-600/10 rounded-full blur-3xl" />

              <div className="relative">
                <h2 className="text-4xl md:text-5xl font-black text-white mb-4 tracking-tight">
                  Start extracting leads
                  <br />
                  <span className="gradient-text">in 60 seconds</span>
                </h2>
                <p className="text-gray-400 text-lg mb-8 max-w-lg mx-auto">
                  Create a free account, paste your URLs, and watch the leads roll in.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                  <Link
                    to="/register"
                    className="btn-primary text-base px-10 py-4 rounded-2xl shadow-xl shadow-blue-600/30 hover:shadow-blue-500/40 hover:scale-105 transition-all font-bold"
                  >
                    Create Free Account →
                  </Link>
                  <Link to="/login" className="text-sm text-gray-400 hover:text-white transition-colors">
                    Already have an account? Sign in
                  </Link>
                </div>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ── Footer ────────────────────────────────────────────────────── */}
      <footer className="border-t border-gray-800 py-8 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-gray-500">
          <div className="flex items-center gap-2">
            <span className="text-lg">🔍</span>
            <span className="font-semibold text-gray-400">Contact Finder</span>
          </div>
          <p>© {new Date().getFullYear()} Contact Finder. Built for scale.</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-gray-300 transition-colors">Sign in</Link>
            <Link to="/register" className="hover:text-gray-300 transition-colors">Get started</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
