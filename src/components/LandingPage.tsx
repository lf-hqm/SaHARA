import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  GraduationCap,
  Lock,
  Menu,
  PlayCircle,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { TRANSLATIONS, type Locale } from '../shared/i18n';
import { computeHeroParallaxOffset, prefersReducedMotionNow } from '../shared/motion';
import type { UserRole } from '../shared/types';
import { LanguageToggle, SaharaBrandMark, SocialMediaLinks } from './SharedUI';
import { ScrollReveal } from './ScrollReveal';
import heroCampusImg from '../assets/images/sahara_hero_campus_1797362364242.jpg';

interface LandingPageProps {
  locale: Locale;
  onLocaleChange: (loc: Locale) => void;
  isDemoMode: boolean;
  entranceReady?: boolean;
  onStartGraduateSignup: () => void;
  onOpenAuth: (initialRole?: UserRole, focusDemo?: boolean) => void;
  onOpenDemoModal: () => void;
}

function CardPhoto({
  src,
  alt,
  fallbackIcon: FallbackIcon,
  delayMs = 0,
}: {
  src: string;
  alt: string;
  fallbackIcon: React.ComponentType<{ className?: string }>;
  delayMs?: number;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex aspect-[16/10] w-full items-center justify-center bg-[#0D2942] text-[#7BE3DA]">
        <FallbackIcon className="h-10 w-10 opacity-80" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="aspect-[16/10] w-full overflow-hidden bg-[#0D2942]">
      <ScrollReveal variant="image" delayMs={delayMs} className="h-full w-full">
        <img
          src={src}
          alt={alt}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
        />
      </ScrollReveal>
    </div>
  );
}

export function LandingPage({
  locale,
  onLocaleChange,
  isDemoMode,
  entranceReady = true,
  onStartGraduateSignup,
  onOpenAuth,
  onOpenDemoModal,
}: LandingPageProps) {
  const t = TRANSLATIONS[locale];
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [heroAnimated, setHeroAnimated] = useState<boolean>(
    () => entranceReady && prefersReducedMotionNow()
  );
  const heroParallaxRef = useRef<HTMLDivElement | null>(null);

  // Trigger coordinated homepage entrance cleanly once entranceReady becomes true
  useEffect(() => {
    if (!entranceReady) return;
    if (prefersReducedMotionNow()) {
      setHeroAnimated(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      setHeroAnimated(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [entranceReady]);

  // Lightweight desktop-only hero parallax (disabled on mobile/tablet and reduced motion)
  useEffect(() => {
    if (prefersReducedMotionNow()) return;
    let rafId = 0;

    const updateParallax = () => {
      rafId = 0;
      const el = heroParallaxRef.current;
      if (!el) return;
      const offset = computeHeroParallaxOffset(
        window.scrollY,
        window.innerWidth,
        prefersReducedMotionNow()
      );
      el.style.transform = offset > 0 ? `translate3d(0, ${offset}px, 0)` : 'none';
    };

    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateParallax);
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    updateParallax();

    return () => {
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const faqItems = [
    { q: t.faq.q1, a: t.faq.a1 },
    { q: t.faq.q2, a: t.faq.a2 },
    { q: t.faq.q3, a: t.faq.a3 },
    { q: t.faq.q4, a: t.faq.a4 },
    { q: t.faq.q5, a: t.faq.a5 },
    { q: t.faq.q6, a: t.faq.a6 },
    { q: t.faq.q7, a: t.faq.a7 },
  ];

  const readyClass = heroAnimated ? 'is-ready' : '';

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#102536]">
      {/* Clean White Top Navigation Header */}
      <header
        className={`sticky top-0 z-30 border-b border-[#DFE5EB] bg-white/95 backdrop-blur-sm sahara-header-enter ${readyClass}`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 px-2.5 py-3 sm:gap-4 sm:px-6 sm:py-3.5 lg:gap-3 lg:px-5 xl:gap-4 xl:px-8">
          <SaharaBrandMark
            locale={locale}
            size="sm"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          />

          <nav
            aria-label={t.nav.primaryAria}
            className="hidden items-center gap-3 xl:gap-6 text-[13px] xl:text-sm font-medium text-[#607080] lg:flex"
          >
            <a href="#home" className="sahara-nav-link hover:text-[#008278] whitespace-nowrap shrink-0">
              {t.nav.home}
            </a>
            <a
              href="#how-it-works"
              className="sahara-nav-link hover:text-[#008278] whitespace-nowrap shrink-0"
            >
              {t.nav.howItWorks}
            </a>
            <a
              href="#for-graduates"
              className="sahara-nav-link hover:text-[#008278] whitespace-nowrap shrink-0"
            >
              {t.nav.forGraduates}
            </a>
            <a
              href="#for-career-centres"
              className="sahara-nav-link hover:text-[#008278] whitespace-nowrap shrink-0"
            >
              {t.nav.forCareerCentres}
            </a>
            <a
              href="#for-employers"
              className="sahara-nav-link hover:text-[#008278] whitespace-nowrap shrink-0"
            >
              {t.nav.forEmployers}
            </a>
            <a href="#faq" className="sahara-nav-link hover:text-[#008278] whitespace-nowrap shrink-0">
              {t.nav.faqShort}
            </a>
          </nav>

          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            <LanguageToggle locale={locale} onLocaleChange={onLocaleChange} compact />
            <button
              type="button"
              onClick={() => onOpenAuth(undefined, false)}
              className="sahara-btn-interactive inline-flex min-h-10 sm:min-h-11 items-center justify-center rounded-[10px] bg-[#008278] px-2.5 sm:px-4 xl:px-5 py-2 text-xs sm:text-sm font-semibold text-white shadow-2xs hover:bg-[#006B63] hover:shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.signIn}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.openMenu}
              aria-expanded={mobileMenuOpen}
              className="sahara-btn-interactive inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-lg border border-[#DFE5EB] bg-white text-[#102536] hover:bg-[#F5F7FA] lg:hidden cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <nav
            aria-label={t.nav.mobileAria}
            className="sahara-dropdown-enter border-t border-[#DFE5EB] bg-white px-4 py-3 lg:hidden"
          >
            <div className="flex flex-col gap-1 text-base font-medium text-[#102536]">
              {[
                { href: '#home', label: t.nav.home },
                { href: '#how-it-works', label: t.nav.howItWorks },
                { href: '#for-graduates', label: t.nav.forGraduates },
                { href: '#for-career-centres', label: t.nav.forCareerCentres },
                { href: '#for-employers', label: t.nav.forEmployers },
                { href: '#faq', label: t.nav.faq },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-lg px-3 py-2 transition-colors duration-150 hover:bg-[#E6F7F5] hover:text-[#0D2942]"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main id="home">
        {/* Photography-Led Dark Navy Hero Section */}
        <section className="relative overflow-hidden bg-[#081F33] text-white">
          {/* Background Campus Photography + Subtle Scale & Desktop Parallax */}
          {!heroImgFailed && (
            <div
              ref={heroParallaxRef}
              aria-hidden="true"
              className="pointer-events-none absolute -top-4 inset-x-0 -bottom-4 will-change-transform"
            >
              <img
                src={heroCampusImg}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className={`h-full w-full object-cover object-[72%_25%] sm:object-[74%_28%] sahara-hero-photo ${readyClass}`}
              />
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#081F33] via-[#081F33]/92 to-[#081F33]/68 lg:from-[#081F33] lg:via-[#081F33]/80 lg:via-50% lg:to-[#081F33]/12"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#081F33]/80 via-transparent to-[#081F33]/35 lg:from-[#081F33]/45"
          />

          <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pb-24 sm:pt-14 lg:px-8 lg:pb-28 lg:pt-20">
            <div className="max-w-2xl">
              <div className="sahara-hero-mask">
                <p
                  style={{ transitionDelay: '40ms' }}
                  className={`text-sm font-semibold tracking-wide text-[#FFB703] sahara-hero-item ${readyClass}`}
                >
                  {t.hero.kicker}
                </p>
              </div>

              <div className="sahara-hero-mask mt-4">
                <h1
                  style={{ transitionDelay: '100ms' }}
                  className={`text-[2rem] font-bold leading-[1.15] tracking-tight text-white sm:text-[2.625rem] lg:text-[3rem] lg:leading-[1.1] sahara-hero-item ${readyClass}`}
                >
                  {t.hero.headline}
                </h1>
              </div>

              <p
                style={{ transitionDelay: '190ms' }}
                className={`mt-5 max-w-xl text-base leading-relaxed text-[#E2EBF3] sm:text-lg sahara-hero-item ${readyClass}`}
              >
                {t.hero.subtitle}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
                <div
                  style={{ transitionDelay: '260ms' }}
                  className={`w-full sm:w-auto sahara-hero-item ${readyClass}`}
                >
                  <button
                    type="button"
                    onClick={onStartGraduateSignup}
                    className="sahara-btn-interactive inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] bg-[#008278] px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-[#00998D] hover:shadow-md cursor-pointer"
                  >
                    <span>{t.hero.primaryCta}</span>
                    <ArrowRight className="sahara-icon-shift h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
                <div
                  style={{ transitionDelay: '320ms' }}
                  className={`w-full sm:w-auto sahara-hero-item ${readyClass}`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenAuth(undefined, false)}
                    className="sahara-btn-interactive inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] border border-white/35 bg-white/10 px-6 py-3 text-base font-semibold text-white backdrop-blur-xs hover:bg-white/20 hover:border-white/50 cursor-pointer"
                  >
                    <span>{t.hero.secondaryCtaLive}</span>
                  </button>
                </div>
                <div
                  style={{ transitionDelay: '380ms' }}
                  className={`w-full sm:w-auto sahara-hero-item ${readyClass}`}
                >
                  <button
                    type="button"
                    onClick={onOpenDemoModal}
                    className="sahara-btn-interactive inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] border border-[#FFB703] bg-[#FFB703]/12 px-6 py-3 text-base font-semibold text-[#FFD166] backdrop-blur-xs hover:border-[#FFD166] hover:bg-[#FFB703]/22 hover:text-white cursor-pointer"
                  >
                    <PlayCircle className="h-4 w-4 shrink-0 text-[#FFB703]" aria-hidden="true" />
                    <span>{t.hero.tryLiveDemo}</span>
                  </button>
                </div>
              </div>

              <div
                style={{ transitionDelay: '430ms' }}
                className={`mt-6 flex items-start gap-2.5 text-sm text-[#D6E3EE] sahara-hero-fade ${readyClass}`}
              >
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#6CE0D7]"
                  aria-hidden="true"
                />
                <span>{t.hero.privacyNote}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Overlapping Institutional Referral Workflow Bridge Card */}
        <section
          aria-label={t.workflowBridge.regionAria}
          className="relative z-10 mx-auto -mt-10 max-w-7xl px-4 sm:px-6 lg:-mt-12 lg:px-8"
        >
          <div
            style={{ transitionDelay: '260ms' }}
            className={`overflow-hidden rounded-2xl border border-[#DFE5EB] bg-white shadow-md sahara-hero-item ${readyClass}`}
          >
            <div className="grid divide-y divide-[#DFE5EB] md:grid-cols-3 md:divide-x md:divide-y-0">
              <div
                style={{ transitionDelay: '300ms' }}
                className={`flex items-start gap-4 p-5 sm:p-6 sahara-hero-item ${readyClass}`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E6F7F5] text-[#008278]">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#0D2942]">
                    {t.workflowBridge.card1Title}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#607080]">
                    {t.workflowBridge.card1Desc}
                  </p>
                </div>
              </div>

              <div
                style={{ transitionDelay: '380ms' }}
                className={`flex items-start gap-4 p-5 sm:p-6 sahara-hero-item ${readyClass}`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF8E6] text-[#B7791F]">
                  <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#0D2942]">
                    {t.workflowBridge.card2Title}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#607080]">
                    {t.workflowBridge.card2Desc}
                  </p>
                </div>
              </div>

              <div
                style={{ transitionDelay: '460ms' }}
                className={`flex items-start gap-4 p-5 sm:p-6 sahara-hero-item ${readyClass}`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EBF1F8] text-[#0D2942]">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#0D2942]">
                    {t.workflowBridge.card3Title}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#607080]">
                    {t.workflowBridge.card3Desc}
                  </p>
                </div>
              </div>
            </div>
            <div className="border-t border-[#DFE5EB] bg-[#F5F7FA] px-5 py-3 text-xs font-medium text-[#607080] sm:px-6 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#0D2942] font-semibold">
                {t.workflowBridge.footerLeft}
              </span>
              <span>
                {isDemoMode
                  ? t.workflowBridge.footerRightDemo
                  : t.workflowBridge.footerRightLive}
              </span>
            </div>
          </div>
        </section>

        {/* Three Photography-Backed Role Cards */}
        <section className="bg-white py-16 mt-12 border-y border-[#DFE5EB] lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <ScrollReveal className="max-w-3xl">
              <p className="text-sm font-semibold text-[#008278]">{t.roles.kicker}</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0D2942] sm:text-[1.875rem]">
                {t.roles.sectionTitle}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#607080]">
                {t.roles.sectionSubtitle}
              </p>
            </ScrollReveal>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {/* Graduate Card */}
              <ScrollReveal
                as="article"
                id="for-graduates"
                delayMs={0}
                className="group sahara-card-interactive flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DFE5EB] bg-white shadow-2xs"
              >
                <div>
                  <CardPhoto
                    src="/assets/aistudio/image_ab684a8c.png"
                    alt={t.roles.graduateImgAlt}
                    fallbackIcon={GraduationCap}
                    delayMs={40}
                  />
                  <div className="p-6">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F7F5] text-[#008278]">
                        <GraduationCap className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="text-lg font-bold text-[#0D2942]">{t.roles.graduateTitle}</h3>
                    </div>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#607080]">
                      {t.roles.graduateDesc}
                    </p>
                    <ul className="mt-4 space-y-2 text-sm text-[#607080]">
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <span>{t.roles.graduateBullet1}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <span>{t.roles.graduateBullet2}</span>
                      </li>
                    </ul>
                  </div>
                </div>
                <div className="border-t border-[#DFE5EB] bg-[#F5F7FA]/60 px-6 py-4">
                  <button
                    type="button"
                    onClick={onStartGraduateSignup}
                    className="sahara-btn-interactive inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#008278] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                  >
                    <span>{t.roles.graduateCta}</span>
                    <ArrowRight className="sahara-icon-shift h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </ScrollReveal>

              {/* Career Centre Card */}
              <ScrollReveal
                as="article"
                id="for-career-centres"
                delayMs={80}
                className="group sahara-card-interactive flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DFE5EB] bg-white shadow-2xs"
              >
                <div>
                  <CardPhoto
                    src="/assets/aistudio/image_3ef3cb08.png"
                    alt={t.roles.careerCentreImgAlt}
                    fallbackIcon={Users}
                    delayMs={120}
                  />
                  <div className="p-6">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF1F8] text-[#0D2942]">
                        <Users className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="text-lg font-bold text-[#0D2942]">
                        {t.roles.careerCentreTitle}
                      </h3>
                    </div>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#607080]">
                      {t.roles.careerCentreDesc}
                    </p>
                    <ul className="mt-4 space-y-2 text-sm text-[#607080]">
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <span>{t.roles.careerCentreBullet1}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <span>{t.roles.careerCentreBullet2}</span>
                      </li>
                    </ul>
                  </div>
                </div>
                <div className="border-t border-[#DFE5EB] bg-[#F5F7FA]/60 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('cedec_admin', isDemoMode)}
                    className="sahara-btn-interactive inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-[#0D2942]/25 bg-white px-4 py-2.5 text-sm font-semibold text-[#0D2942] hover:border-[#008278] hover:bg-[#E6F7F5] cursor-pointer"
                  >
                    <span>
                      {isDemoMode ? t.roles.careerCentreCtaDemo : t.roles.careerCentreCtaLive}
                    </span>
                    <ArrowRight
                      className="sahara-icon-shift h-4 w-4 shrink-0 text-[#008278]"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </ScrollReveal>

              {/* Employer Card */}
              <ScrollReveal
                as="article"
                id="for-employers"
                delayMs={160}
                className="group sahara-card-interactive flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DFE5EB] bg-white shadow-2xs"
              >
                <div>
                  <CardPhoto
                    src="/assets/aistudio/image_92e2ff54.png"
                    alt={t.roles.employerImgAlt}
                    fallbackIcon={Building2}
                    delayMs={200}
                  />
                  <div className="p-6">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF8E6] text-[#B7791F]">
                        <Building2 className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="text-lg font-bold text-[#0D2942]">{t.roles.employerTitle}</h3>
                    </div>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#607080]">
                      {t.roles.employerDesc}
                    </p>
                    <ul className="mt-4 space-y-2 text-sm text-[#607080]">
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <span>{t.roles.employerBullet1}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#008278]"
                          aria-hidden="true"
                        />
                        <span>{t.roles.employerBullet2}</span>
                      </li>
                    </ul>
                  </div>
                </div>
                <div className="border-t border-[#DFE5EB] bg-[#F5F7FA]/60 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('employer', isDemoMode)}
                    className="sahara-btn-interactive inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-[#0D2942]/25 bg-white px-4 py-2.5 text-sm font-semibold text-[#0D2942] hover:border-[#008278] hover:bg-[#E6F7F5] cursor-pointer"
                  >
                    <span>
                      {isDemoMode ? t.roles.employerCtaDemo : t.roles.employerCtaLive}
                    </span>
                    <ArrowRight
                      className="sahara-icon-shift h-4 w-4 shrink-0 text-[#008278]"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </ScrollReveal>
            </div>

            <ScrollReveal variant="fade" delayMs={180}>
              <p className="mt-5 text-xs text-[#607080]">{t.roles.photoNote}</p>
            </ScrollReveal>
          </div>
        </section>

        {/* How It Works (3 Clear Steps) + Dark Navy Privacy Commitment */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <ScrollReveal className="max-w-2xl">
            <p className="text-sm font-semibold text-[#008278]">{t.steps.kicker}</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0D2942] sm:text-[1.875rem]">
              {t.steps.title}
            </h2>
          </ScrollReveal>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              { num: '01', title: t.steps.step1Title, desc: t.steps.step1Desc },
              { num: '02', title: t.steps.step2Title, desc: t.steps.step2Desc },
              { num: '03', title: t.steps.step3Title, desc: t.steps.step3Desc },
            ].map((step, idx) => (
              <ScrollReveal
                key={step.num}
                delayMs={idx * 80}
                className="rounded-2xl border border-[#DFE5EB] bg-white p-6 shadow-2xs"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F7F5] font-mono text-sm font-semibold text-[#008278] tabular-nums">
                  {step.num}
                </span>
                <h3 className="mt-4 text-lg font-bold text-[#0D2942]">{step.title}</h3>
                <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#607080]">
                  {step.desc}
                </p>
              </ScrollReveal>
            ))}
          </div>

          {/* Dark Navy Institutional Privacy & Student Safety Card */}
          <ScrollReveal
            delayMs={80}
            className="mt-12 overflow-hidden rounded-2xl bg-[#0D2942] p-6 text-white shadow-sm sm:p-8 lg:p-10"
          >
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#FFB703]">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.privacyCard.kicker}</span>
                </div>
                <h3 className="mt-2.5 text-xl font-bold text-white sm:text-2xl">
                  {t.privacyCard.title}
                </h3>
                <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#D6E3EE]">
                  {t.privacyCard.body}
                </p>
              </div>
              <div className="rounded-xl border border-[#173B56] bg-[#081F33]/80 p-5 text-sm lg:col-span-4">
                <p className="font-semibold text-[#7BE3DA]">{t.privacyCard.complementsTitle}</p>
                <p className="mt-2 leading-relaxed text-[#D6E3EE]">
                  {t.privacyCard.complementsList}
                </p>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* Compact FAQ */}
        <section id="faq" className="border-t border-[#DFE5EB] bg-white py-16 lg:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <ScrollReveal>
              <p className="text-sm font-semibold text-[#008278]">{t.faq.kicker}</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0D2942] sm:text-[1.875rem]">
                {t.faq.title}
              </h2>
              <p className="mt-2 text-base text-[#607080]">{t.faq.subtitle}</p>
            </ScrollReveal>

            <ScrollReveal
              delayMs={80}
              className="mt-8 divide-y divide-[#DFE5EB] border-y border-[#DFE5EB]"
            >
              {faqItems.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex min-h-12 w-full items-center justify-between gap-4 py-4 text-left text-base font-semibold text-[#0D2942] hover:text-[#008278] transition-colors duration-150 cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isOpen ? 'rotate-180 text-[#008278]' : 'text-[#607080]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <div
                      className="sahara-faq-content"
                      data-open={isOpen ? 'true' : 'false'}
                      aria-hidden={!isOpen}
                    >
                      <div className="sahara-faq-inner">
                        <p className="pb-4 pr-2 text-sm leading-relaxed text-[#607080] sm:pr-8 sm:text-base">
                          {item.a}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </ScrollReveal>
          </div>
        </section>
      </main>

      {/* Dark Navy Institutional Footer */}
      <ScrollReveal as="footer" variant="fade" className="border-t border-[#173B56] bg-[#081F33] py-12 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <SaharaBrandMark locale={locale} size="md" showSubtitle variant="dark" />
              <p className="text-sm font-medium text-[#7BE3DA]">{t.brandTagline}</p>
              <p className="text-xs text-[#B8C7D6]">{t.footer.credit}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#D6E3EE]">
              <button
                type="button"
                onClick={onStartGraduateSignup}
                className="sahara-btn-interactive inline-flex min-h-11 items-center rounded-lg bg-[#008278] px-4 py-2 font-semibold text-white hover:bg-[#00998D] cursor-pointer"
              >
                {t.hero.primaryCta}
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth(undefined, false)}
                className="inline-flex min-h-11 items-center px-2 font-medium text-[#E2EBF3] transition-colors duration-150 hover:text-white hover:underline cursor-pointer"
              >
                {t.nav.signIn}
              </button>
            </div>
          </div>
          <div className="mt-8 flex flex-col gap-3 border-t border-[#173B56] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#7BE3DA]">
                {t.social.connectHeading}
              </p>
              <p className="mt-0.5 text-xs text-[#B8C7D6]">{t.social.connectSubtext}</p>
            </div>
            <SocialMediaLinks locale={locale} placement="landing_footer" variant="dark" />
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
