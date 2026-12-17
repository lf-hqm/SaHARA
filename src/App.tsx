import React, { useCallback, useEffect, useState } from 'react';
import { api, type AuthResponse } from './lib/apiClient';
import {
  TRANSLATIONS,
  getInitialLocale,
  persistLocale,
  type Locale,
} from './shared/i18n';
import {
  hasSeenBrandIntroInSession,
  prefersReducedMotionNow,
  shouldPlayBrandIntro,
} from './shared/motion';
import type {
  Company,
  GraduateProfile,
  HealthResponse,
  PublicUser,
  UserRole,
} from './shared/types';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { GraduateWizard } from './components/GraduateWizard';
import { GraduatePortal } from './components/GraduatePortal';
import { CareerCentrePortal } from './components/CareerCentrePortal';
import { EmployerPortal } from './components/EmployerPortal';
import { ProductTour } from './components/ProductTour';
import { BrandIntroOverlay } from './components/BrandIntroOverlay';
import { LoadingPanel } from './components/SharedUI';

type AppView = 'landing' | 'auth' | 'wizard' | 'portal';

const DEFAULT_HEALTH: HealthResponse = {
  ok: true,
  storage_mode: 'demo_memory',
  storage_label: 'Demo Mode — Sample Data Only',
  is_demo_mode: true,
  version: '2.0.0',
};

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => getInitialLocale());
  const [booting, setBooting] = useState(true);
  const [health, setHealth] = useState<HealthResponse>(DEFAULT_HEALTH);
  const [view, setView] = useState<AppView>('landing');
  const [authInitialRole, setAuthInitialRole] = useState<UserRole | undefined>(undefined);
  const [authFocusDemo, setAuthFocusDemo] = useState(false);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [profile, setProfile] = useState<GraduateProfile | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  // First-visit cinematic branding screen: plays once per browser session on public landing only
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isAutostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    return shouldPlayBrandIntro({
      hasSeenInSession: hasSeenBrandIntroInSession(),
      prefersReducedMotion: prefersReducedMotionNow(),
      isAutostart,
      isAuthenticated: false,
    });
  });

  // Coordinates homepage hero entrance smoothly with Stage 3 of the intro reveal
  const [landingEntranceReady, setLandingEntranceReady] = useState<boolean>(() => !showIntro);
  // Track user-initiated view transitions so initial intro -> landing handoff never double-fades
  const [animateViewTransition, setAnimateViewTransition] = useState(false);

  const navigateToView = useCallback((nextView: AppView) => {
    setAnimateViewTransition(true);
    setView(nextView);
  }, []);

  const handleIntroRevealStart = useCallback(() => {
    setLandingEntranceReady(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    setLandingEntranceReady(true);
  }, []);

  useEffect(() => {
    persistLocale(locale);
  }, [locale]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [healthRes, meRes] = await Promise.all([api.getHealth(), api.getMe()]);
        if (!active) return;
        setHealth(healthRes);
        if (meRes.user) {
          setUser(meRes.user);
          setProfile(meRes.profile || null);
          setCompany(meRes.company || null);
          setView('portal');
          setShowIntro(false);
          setLandingEntranceReady(true);
        } else {
          // Support ?autostart=1 for fast automated demo entry when needed
          const params = new URLSearchParams(window.location.search);
          if (params.get('autostart') === '1' && healthRes.is_demo_mode) {
            const demoRes = await api.enterDemo('graduate');
            if (!active) return;
            setUser(demoRes.user);
            setProfile(demoRes.profile || null);
            setCompany(demoRes.company || null);
            setView('portal');
            setShowIntro(false);
            setLandingEntranceReady(true);
          }
        }
      } catch {
        // Keep landing accessible even if health check briefly fails
      } finally {
        if (active) setBooting(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = (auth: AuthResponse) => {
    setUser(auth.user);
    setProfile(auth.profile || null);
    setCompany(auth.company || null);
    navigateToView('portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setProfile(null);
    setCompany(null);
    setTourOpen(false);
    navigateToView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (booting && !showIntro) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-6">
        <div className="w-full max-w-md">
          <LoadingPanel label={TRANSLATIONS[locale].sharedUi.startingApp} locale={locale} />
        </div>
      </div>
    );
  }

  return (
    <>
      {showIntro && (
        <BrandIntroOverlay
          onRevealStart={handleIntroRevealStart}
          onComplete={handleIntroComplete}
        />
      )}

      {!booting && (
        <div key={view} className={animateViewTransition ? 'sahara-page-enter' : ''}>
          {view === 'landing' && (
            <LandingPage
              locale={locale}
              onLocaleChange={setLocale}
              isDemoMode={health.is_demo_mode}
              entranceReady={landingEntranceReady}
              onStartGraduateSignup={() => {
                navigateToView('wizard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenAuth={(initialRole, focusDemo) => {
                setAuthInitialRole(initialRole);
                setAuthFocusDemo(Boolean(focusDemo));
                navigateToView('auth');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {view === 'auth' && (
            <AuthView
              locale={locale}
              onLocaleChange={setLocale}
              isDemoMode={health.is_demo_mode}
              initialRole={authInitialRole}
              focusDemo={authFocusDemo}
              onBackHome={() => navigateToView('landing')}
              onStartGraduateWizard={() => {
                navigateToView('wizard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAuthenticated={handleAuthenticated}
            />
          )}

          {view === 'wizard' && (
            <GraduateWizard
              locale={locale}
              onLocaleChange={setLocale}
              isDemoMode={health.is_demo_mode}
              onCancel={() => navigateToView('landing')}
              onComplete={handleAuthenticated}
            />
          )}

          {view === 'portal' && user && (
            <>
              {user.role === 'graduate' && (
                <GraduatePortal
                  user={user}
                  initialProfile={profile}
                  health={health}
                  locale={locale}
                  onLocaleChange={setLocale}
                  onOpenTour={() => setTourOpen(true)}
                  onLogout={handleLogout}
                />
              )}
              {user.role === 'cedec_admin' && (
                <CareerCentrePortal
                  user={user}
                  health={health}
                  locale={locale}
                  onLocaleChange={setLocale}
                  onOpenTour={() => setTourOpen(true)}
                  onLogout={handleLogout}
                />
              )}
              {user.role === 'employer' && (
                <EmployerPortal
                  user={user}
                  initialCompany={company}
                  health={health}
                  locale={locale}
                  onLocaleChange={setLocale}
                  onOpenTour={() => setTourOpen(true)}
                  onLogout={handleLogout}
                />
              )}

              <ProductTour
                role={user.role}
                locale={locale}
                open={tourOpen}
                onClose={() => setTourOpen(false)}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}
