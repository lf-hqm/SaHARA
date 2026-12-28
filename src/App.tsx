import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, type AuthResponse } from './lib/apiClient';
import {
  TRANSLATIONS,
  getInitialLocale,
  localizeErrorMessage,
  persistLocale,
  type Locale,
} from './shared/i18n';
import {
  hasSeenBrandIntroInSession,
  prefersReducedMotionNow,
  shouldPlayBrandIntro,
} from './shared/motion';
import {
  clearDemoWorkspaceEpoch,
  getOrCreateDemoWorkspaceEpoch,
  readTourPreference,
  resetDemoWorkspaceEpoch,
  shouldAutoStartTour,
  writeTourPreference,
  type TourPersistenceContext,
} from './shared/tour';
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
import {
  ProductTour,
  type PortalTourState,
  type TourNavigationRequest,
} from './components/ProductTour';
import { BrandIntroOverlay } from './components/BrandIntroOverlay';
import { DemoRoleModal } from './components/DemoRoleModal';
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
  const [demoWorkspaceEpoch, setDemoWorkspaceEpoch] = useState<string>(() =>
    getOrCreateDemoWorkspaceEpoch()
  );
  const [portalTourMeta, setPortalTourMeta] = useState<{
    role: UserRole;
    ready: boolean;
    activeTab: string;
    hasActiveModal: boolean;
    hasUnsavedChanges: boolean;
  } | null>(null);
  const portalNavigateRef = useRef<((req: TourNavigationRequest) => void) | null>(null);

  // Reusable Demo Role Selection Modal + Isolated Demo Workspace controls
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoModalInitialRole, setDemoModalInitialRole] = useState<UserRole>('graduate');
  const [demoVersion, setDemoVersion] = useState(0);
  const [demoBusy, setDemoBusy] = useState(false);
  const demoBusyRef = useRef(false);
  const [demoNoticeKey, setDemoNoticeKey] = useState<'resetDone' | 'resetError' | 'switchError' | null>(null);
  const demoNotice = demoNoticeKey ? TRANSLATIONS[locale].demoBar[demoNoticeKey] : '';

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
        const [healthSettled, meSettled] = await Promise.allSettled([
          api.getHealth(),
          api.getMe(),
        ]);
        if (!active) return;

        const healthRes =
          healthSettled.status === 'fulfilled' ? healthSettled.value : DEFAULT_HEALTH;
        setHealth(healthRes);

        const meRes = meSettled.status === 'fulfilled' ? meSettled.value : null;
        if (meRes?.user) {
          if (meRes.user.is_demo) {
            setDemoWorkspaceEpoch(getOrCreateDemoWorkspaceEpoch());
          }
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
            setDemoWorkspaceEpoch(getOrCreateDemoWorkspaceEpoch());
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

  const handlePortalTourStateChange = useCallback((state: PortalTourState) => {
    portalNavigateRef.current = state.navigate;
    setPortalTourMeta((prev) => {
      if (
        prev &&
        prev.role === state.role &&
        prev.ready === state.ready &&
        prev.activeTab === state.activeTab &&
        prev.hasActiveModal === state.hasActiveModal &&
        prev.hasUnsavedChanges === state.hasUnsavedChanges
      ) {
        return prev;
      }
      return {
        role: state.role,
        ready: state.ready,
        activeTab: state.activeTab,
        hasActiveModal: state.hasActiveModal,
        hasUnsavedChanges: state.hasUnsavedChanges,
      };
    });
  }, []);

  const buildCurrentTourContext = useCallback((): TourPersistenceContext | null => {
    if (!user) return null;
    return {
      role: user.role,
      isDemo: Boolean(user.is_demo),
      userId: user.id,
      demoWorkspaceEpoch: user.is_demo ? demoWorkspaceEpoch : null,
    };
  }, [user, demoWorkspaceEpoch]);

  // Automatically start role-specific onboarding once portal data & DOM are ready
  useEffect(() => {
    if (!user || tourOpen || !portalTourMeta) return;
    const context = buildCurrentTourContext();
    if (!context) return;

    const shouldStart = shouldAutoStartTour({
      isPortalView: view === 'portal',
      isBooting: booting,
      isIntroVisible: showIntro,
      isDemoModalOpen: demoModalOpen,
      portalReady: portalTourMeta.ready,
      portalRoleMatchesUser: portalTourMeta.role === user.role,
      hasActiveModal: portalTourMeta.hasActiveModal,
      hasUnsavedChanges: portalTourMeta.hasUnsavedChanges,
      preference: readTourPreference(context),
    });

    if (!shouldStart) return;

    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    view,
    user,
    booting,
    showIntro,
    demoModalOpen,
    portalTourMeta,
    tourOpen,
    buildCurrentTourContext,
  ]);

  const handleTourSkipOrDismiss = useCallback(() => {
    const context = buildCurrentTourContext();
    if (context) {
      writeTourPreference(context, 'skipped');
    }
    setTourOpen(false);
  }, [buildCurrentTourContext]);

  const handleTourFinish = useCallback(() => {
    const context = buildCurrentTourContext();
    if (context) {
      writeTourPreference(context, 'completed');
    }
    setTourOpen(false);
  }, [buildCurrentTourContext]);

  const handleTourNavigateStep = useCallback((req: TourNavigationRequest) => {
    portalNavigateRef.current?.(req);
  }, []);

  const handleOpenDemoModal = useCallback((initialRole?: UserRole) => {
    setDemoModalInitialRole(initialRole || 'graduate');
    setDemoModalOpen(true);
  }, []);

  const handleAuthenticated = (auth: AuthResponse) => {
    if (auth.user?.is_demo) {
      setDemoWorkspaceEpoch(resetDemoWorkspaceEpoch());
    }
    setTourOpen(false);
    setPortalTourMeta(null);
    portalNavigateRef.current = null;
    setUser(auth.user);
    setProfile(auth.profile || null);
    setCompany(auth.company || null);
    setDemoNoticeKey(null);
    setDemoVersion((v) => v + 1);
    navigateToView('portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchDemoRole = async (
    nextRole: UserRole
  ): Promise<{ ok: boolean; error?: string; expired?: boolean }> => {
    if (!user?.is_demo || demoBusyRef.current) {
      return { ok: false };
    }
    demoBusyRef.current = true;
    setDemoBusy(true);
    setDemoNoticeKey(null);
    try {
      const auth = await api.switchDemoRole(nextRole);
      setTourOpen(false);
      setPortalTourMeta(null);
      portalNavigateRef.current = null;
      setUser(auth.user);
      setProfile(auth.profile || null);
      setCompany(auth.company || null);
      setDemoVersion((v) => v + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return { ok: true };
    } catch (err) {
      setDemoNoticeKey('switchError');
      const expired = err instanceof ApiError && err.status === 401;
      const error =
        err instanceof ApiError
          ? localizeErrorMessage(err.message, locale)
          : TRANSLATIONS[locale].demoBar.switchError;
      return { ok: false, error, expired };
    } finally {
      demoBusyRef.current = false;
      setDemoBusy(false);
    }
  };

  const handleResetDemo = async (): Promise<{ ok: boolean; error?: string; expired?: boolean }> => {
    if (!user?.is_demo || demoBusyRef.current) {
      return { ok: false };
    }
    demoBusyRef.current = true;
    setDemoBusy(true);
    setDemoNoticeKey(null);
    try {
      const res = await api.resetDemoData();
      setTourOpen(false);
      setPortalTourMeta(null);
      portalNavigateRef.current = null;
      setUser(res.user);
      setProfile(res.profile || null);
      setCompany(res.company || null);
      setDemoVersion((v) => v + 1);
      setDemoNoticeKey('resetDone');
      return { ok: true };
    } catch (err) {
      setDemoNoticeKey('resetError');
      const expired = err instanceof ApiError && err.status === 401;
      const error =
        err instanceof ApiError
          ? localizeErrorMessage(err.message, locale)
          : TRANSLATIONS[locale].demoBar.resetError;
      return { ok: false, error, expired };
    } finally {
      demoBusyRef.current = false;
      setDemoBusy(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    clearDemoWorkspaceEpoch();
    setUser(null);
    setProfile(null);
    setCompany(null);
    setTourOpen(false);
    setPortalTourMeta(null);
    portalNavigateRef.current = null;
    setDemoNoticeKey(null);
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
              onOpenDemoModal={() => handleOpenDemoModal('graduate')}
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
              onOpenDemoModal={handleOpenDemoModal}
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
                  key={`${user.id}-${demoVersion}`}
                  user={user}
                  initialProfile={profile}
                  health={health}
                  locale={locale}
                  onLocaleChange={setLocale}
                  onOpenTour={() => setTourOpen(true)}
                  onTourStateChange={handlePortalTourStateChange}
                  onLogout={handleLogout}
                  onSwitchDemoRole={user.is_demo ? handleSwitchDemoRole : undefined}
                  onResetDemo={user.is_demo ? handleResetDemo : undefined}
                  demoVersion={demoVersion}
                  demoBusy={demoBusy}
                  demoNotice={demoNotice}
                  onDismissDemoNotice={() => setDemoNoticeKey(null)}
                />
              )}
              {user.role === 'cedec_admin' && (
                <CareerCentrePortal
                  key={`${user.id}-${demoVersion}`}
                  user={user}
                  health={health}
                  locale={locale}
                  onLocaleChange={setLocale}
                  onOpenTour={() => setTourOpen(true)}
                  onTourStateChange={handlePortalTourStateChange}
                  onLogout={handleLogout}
                  onSwitchDemoRole={user.is_demo ? handleSwitchDemoRole : undefined}
                  onResetDemo={user.is_demo ? handleResetDemo : undefined}
                  demoBusy={demoBusy}
                  demoNotice={demoNotice}
                  onDismissDemoNotice={() => setDemoNoticeKey(null)}
                />
              )}
              {user.role === 'employer' && (
                <EmployerPortal
                  key={`${user.id}-${demoVersion}`}
                  user={user}
                  initialCompany={company}
                  health={health}
                  locale={locale}
                  onLocaleChange={setLocale}
                  onOpenTour={() => setTourOpen(true)}
                  onTourStateChange={handlePortalTourStateChange}
                  onLogout={handleLogout}
                  onSwitchDemoRole={user.is_demo ? handleSwitchDemoRole : undefined}
                  onResetDemo={user.is_demo ? handleResetDemo : undefined}
                  demoBusy={demoBusy}
                  demoNotice={demoNotice}
                  onDismissDemoNotice={() => setDemoNoticeKey(null)}
                />
              )}

              <ProductTour
                role={user.role}
                locale={locale}
                onLocaleChange={setLocale}
                open={tourOpen}
                activeTab={portalTourMeta?.activeTab}
                hasUnsavedChanges={portalTourMeta?.hasUnsavedChanges}
                onNavigateStep={handleTourNavigateStep}
                onSkip={handleTourSkipOrDismiss}
                onFinish={handleTourFinish}
                onClose={handleTourSkipOrDismiss}
              />
            </>
          )}
        </div>
      )}

      <DemoRoleModal
        open={demoModalOpen}
        locale={locale}
        initialRole={demoModalInitialRole}
        onClose={() => setDemoModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </>
  );
}
