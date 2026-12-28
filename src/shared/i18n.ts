import { PROFILE_EDITOR_BM, PROFILE_EDITOR_EN } from './profileEditorI18n.ts';
import { RESUME_BUILDER_BM, RESUME_BUILDER_EN } from './resumeBuilderI18n.ts';

export type Locale = 'en' | 'bm';

export const LOCALE_STORAGE_KEY = 'sahara_locale';

export function getInitialLocale(): Locale {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === 'bm' || saved === 'en') return saved;
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return 'en';
}

export function persistLocale(locale: Locale): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
  } catch {
    // Ignore storage write errors
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale === 'bm' ? 'ms-MY' : 'en-MY';
  }
}

export function interpolate(
  template: string,
  vars?: Record<string, string | number | null | undefined>
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const val = vars[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

const EN_DICT = {
  brandTagline: 'Local Talent. Real Opportunities. Stronger Sabah.',
  brandSubtitle: 'Sabah STEM & TVET Talent',
  brandLogoAlt: 'SaHARA official logo',
  brandHomeAria: 'SaHARA Home',
  languageSelector: {
    ariaLabel: 'Language selector',
    switchToEnglish: 'Switch language to English',
    switchToBm: 'Switch language to Bahasa Melayu',
    english: 'English',
    bm: 'Bahasa Melayu',
  },
  nav: {
    primaryAria: 'Primary navigation',
    mobileAria: 'Mobile navigation',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    home: 'Home',
    howItWorks: 'How It Works',
    forGraduates: 'For Graduates/Students',
    forCareerCentres: 'Career Centre',
    forEmployers: 'For Employers',
    faq: 'Frequently Asked Questions',
    faqShort: 'FAQ',
    signIn: 'Sign In',
    getStarted: 'Get Started',
  },
  hero: {
    kicker: 'Sabah Hiring & Alignment for Ready Academics',
    headline: 'Your skills deserve the right opportunities.',
    subtitle:
      'SaHARA helps Sabah graduates and students showcase their competencies, stay connected with career centres and access institutionally vetted referrals.',
    primaryCta: 'Create Free Graduate/Student Profile',
    secondaryCta: 'Explore Interactive Demo',
    secondaryCtaLive: 'Sign In to Your Account',
    tryLiveDemo: 'Try Live Demo',
    privacyNote:
      'Privacy-first design: MyKad numbers and identity card uploads are never required.',
  },
  demoModal: {
    title: 'Experience SaHARA',
    subtitle: 'Choose a demo account to explore the platform.',
    gradTitle: 'Graduate/Student',
    gradDesc: 'Manage your competency profile, employment status and referrals.',
    officerTitle: 'Career Centre Officer',
    officerDesc: 'Manage graduate/student profiles, verify companies and create referrals.',
    employerTitle: 'Industry Employer',
    employerDesc: 'Review referred talent and submit hiring requirements.',
    launchGrad: 'Launch Graduate/Student Demo',
    launchOfficer: 'Launch Career Centre Demo',
    launchEmployer: 'Launch Employer Demo',
    launching: 'Launching demo...',
    footerNote: 'No registration required. All demo data is fictional.',
    closeAria: 'Close demo account selector',
    signInHeading: 'Just exploring SaHARA?',
    signInDesc: 'Explore any portal using fictional sample data — no account required.',
    signInBtn: 'Try a Demo Account',
  },
  demoBar: {
    bannerText:
      'Demo Mode — You are exploring fictional sample data. Changes do not affect live records.',
    switchRole: 'Switch Demo Role',
    switching: 'Switching...',
    resetData: 'Reset Demo Data',
    resetting: 'Resetting...',
    resetDone: 'Demo data has been reset to its initial fictional records.',
    exitDemo: 'Exit Demo',
    resetError: 'Unable to reset demo data right now. Please try again.',
    switchError: 'Unable to switch demo role right now. Please try again.',
  },
  workflowBridge: {
    regionAria: 'Institutional Referral Workflow',
    card1Title: 'Reusable Competency Profile',
    card1Desc:
      'Skills, final-year projects, internships, and live employment or gig-work status in one record.',
    card2Title: 'Career Centre Verification Gate',
    card2Desc:
      'Only employers with recorded institutional review and Letter of Intent (LOI) references can receive referrals.',
    card3Title: 'Traceable Direct Referrals',
    card3Desc:
      'Track progress from Referred to Placed with clear visibility for graduates, students, officers, and HR teams.',
    footerLeft: 'One structured bridge between Sabah campuses and verified employers',
    footerRightDemo:
      'Interactive sample portals are ready to explore with fictional Sabah STEM and TVET graduate and student records.',
    footerRightLive: 'Built for university and college career centres across Sabah.',
  },
  roles: {
    kicker: 'Three Connected Portals',
    sectionTitle: 'Built for Sabah’s institutional career ecosystem',
    sectionSubtitle:
      'SaHARA complements existing job portals by giving universities and colleges a clear, structured way to manage graduate and student talent and coordinate verified referrals.',
    graduateTitle: 'Graduate/Student',
    graduateDesc:
      'Build your professional profile, explore career and internship opportunities, create your resume and connect with employers.',
    graduateImgAlt:
      'Sabah university graduate in academic gown holding her degree folder and laptop on campus',
    graduateBullet1: 'Guided 5-step profile and printable résumé',
    graduateBullet2: 'Recognises freelancing and gig work in status updates',
    graduateCta: 'Create Free Graduate/Student Profile',
    careerCentreTitle: 'Career Centre',
    careerCentreDesc:
      'Manage graduate and student records, find suitable talent and coordinate verified referrals.',
    careerCentreImgAlt: 'Career Development Centre officer meeting with a graduate and employer',
    careerCentreBullet1: 'Searchable STEM & TVET Graduate/Student Directory',
    careerCentreBullet2: 'Verified company LOI workflow & CSV exports',
    careerCentreCtaDemo: 'Explore Career Centre Demo',
    careerCentreCtaLive: 'Career Centre Sign In',
    employerTitle: 'Industry Employer',
    employerDesc:
      'Receive suitable graduate and student referrals and communicate future hiring needs.',
    employerImgAlt: 'Industry employers reviewing SaHARA STEM graduate and student referrals in a boardroom',
    employerBullet1: 'Review vetted referrals and update interview progress',
    employerBullet2: 'Share upcoming hiring needs early with career centres',
    employerCtaDemo: 'Explore Employer Demo',
    employerCtaLive: 'Employer Sign In',
    photoNote:
      'Illustrative photography representing Sabah campus, STEM, TVET, and career advisory environments.',
  },
  steps: {
    kicker: 'Simple Referral Process',
    title: 'How SaHARA works in three clear steps',
    step1Title: 'Create your Graduate/Student Profile',
    step1Desc:
      'Build a reusable profile showing your education, practical skills, final-year project, and internship experience without repeating forms.',
    step2Title: 'Connect with your career centre',
    step2Desc:
      'Your university or college career centre keeps records organised and matches ready graduates and students to upcoming local roles.',
    step3Title: 'Receive relevant referrals',
    step3Desc:
      'Career officers refer suitable graduates and students directly to companies that have completed institutional review and Letter of Intent (LOI) checks.',
  },
  privacyCard: {
    kicker: 'Privacy & Student Safety Commitment',
    title: 'Your personal information stays under institutional care',
    body: 'SaHARA never asks for MyKad images, identity card numbers, or home addresses. Employer preview sharing is opt-in and turned off by default, and career centres only send referrals to companies whose background review and Letter of Intent (LOI) have been recorded.',
    complementsTitle: 'Complements existing platforms:',
    complementsList:
      'JobStreet · MYFutureJobs · SabahJobs · Hiredly · MOHE SKPG/GREaT · MyNext',
  },
  faq: {
    kicker: 'Common Questions',
    title: 'Frequently Asked Questions',
    subtitle:
      'Straightforward answers about how SaHARA supports graduates, students, career centres, and verified employers.',
    q1: 'What is SaHARA?',
    a1: 'SaHARA (Sabah Hiring & Alignment for Ready Academics) is a free career platform used by university and college career centres in Sabah. Instead of filling out repeated forms or sending files over WhatsApp, graduates and students create one profile so career officers can match them with reviewed local employers.',
    q2: 'Who can register?',
    a2: 'Current students, final-year students, recent STEM (science, technology, engineering, maths) graduates, TVET (diploma and SKM skills certificate) graduates, and alumni can create a free Graduate/Student account directly. Career centre officer and employer accounts are set up by the institution.',
    q3: 'Is Graduate/Student registration free?',
    a3: 'Yes. Creating, updating, and printing your Graduate/Student Profile and résumé on SaHARA is completely free.',
    q4: 'Do I need to upload MyKad?',
    a4: 'No. SaHARA never asks for MyKad numbers, identity card photos, or your home address. You can also register even if you are still studying, have a temporary transcript, or are waiting for convocation.',
    q5: 'How do career centre referrals work?',
    a5: 'A referral means your career centre personally recommends your profile to a reviewed company that needs your skills. Whenever a referral is sent for you, it appears in your "My Referrals" tab so you can track every step.',
    q6: 'What is a verified company?',
    a6: 'A verified company is an employer that your career centre has checked and recorded with a Letter of Intent (LOI — a simple cooperation agreement with the college or university). Verified status shows the career centre completed its check, though it does not guarantee workplace conditions.',
    q7: 'Does registration guarantee employment?',
    a7: 'No. Completing your profile helps your career centre see your skills and recommend you when suitable openings arrive, but it does not guarantee a referral or job offer. We recommend using SaHARA alongside portals like JobStreet, MYFutureJobs, SabahJobs, and Hiredly.',
  },
  footer: {
    credit:
      'Developed by KiNaTECH (Group 4) · Universiti Malaysia Sabah · KT34302 Technopreneurship',
  },
  social: {
    connectHeading: 'Connect with Us',
    connectSubtext: 'Official KiNaTECH channels · @sahara_kinatech',
    stayConnectedHeading: 'Stay Connected with SaHARA',
    stayConnectedDesc:
      'Follow our official channels for career opportunities, announcements and platform updates.',
    portalCompactDesc: 'Official SaHARA announcements and platform updates (@sahara_kinatech).',
    navAria: 'Official SaHARA social media channels',
    followTikTok: 'Follow SaHARA on TikTok (@sahara_kinatech)',
    followInstagram: 'Follow SaHARA on Instagram (@sahara_kinatech)',
    followWhatsApp: 'Follow the official SaHARA WhatsApp Channel',
  },
  gradNav: {
    home: 'Dashboard',
    homeShort: 'Dashboard',
    profile: 'My Profile',
    profileShort: 'Profile',
    status: 'Employment Status',
    statusShort: 'Status',
    referrals: 'My Referrals',
    referralsShort: 'Referrals',
    resume: 'My Résumé',
    resumeShort: 'Résumé',
    help: 'Help & Settings',
    helpShort: 'Help',
  },
  cedecNav: {
    overview: 'Overview',
    overviewShort: 'Overview',
    graduates: 'Graduates/Students',
    graduatesShort: 'Directory',
    companies: 'Verified Companies',
    companiesShort: 'Companies',
    referrals: 'Career Referrals',
    referralsShort: 'Referrals',
    requests: 'Employer Requests',
    requestsShort: 'Requests',
    reports: 'Reports',
    reportsShort: 'Reports',
    help: 'Help & Settings',
    helpShort: 'Settings',
    moreShort: 'More',
    menuShort: 'Menu',
  },
  employerNav: {
    overview: 'Overview',
    overviewShort: 'Overview',
    referrals: 'Candidate Referrals',
    referralsShort: 'Referrals',
    requests: 'Hiring Requests',
    requestsShort: 'Requests',
    phase2: 'Talent Search',
    phase2Short: 'Search',
    company: 'Company Profile',
    companyShort: 'Company',
    help: 'Help',
    helpShort: 'Help',
    moreShort: 'More',
    menuShort: 'Menu',
  },
  auth: {
    chooseRoleTitle: 'How would you like to use SaHARA?',
    chooseRoleSubtitle: 'Choose who you are first, and we will show you the right next step.',
    tryDemoTitle: 'Try SaHARA with Sample Accounts',
    tryDemoSubtitle: 'Pick any role below to look around immediately—no password needed.',
    modeTabAria: 'Choose sign in or demo mode',
    tabAccount: 'Sign In / Register',
    tabDemo: 'Interactive Demo',
    gradRoleLabel: 'Graduate/Student',
    gradRoleDesc:
      'Build your professional profile, explore career and internship opportunities, create your resume and connect with employers.',
    officerRoleLabel: 'I am a Career Centre Officer',
    officerRoleDesc:
      'Sign in with your institutional account to manage graduates and students, verify companies, and send referrals.',
    employerRoleLabel: 'I am an Industry Employer',
    employerRoleDesc:
      'Sign in with your partner account to review referrals and share upcoming hiring needs.',
    demoBannerTitle: 'Demo Mode — Sample Data Only',
    demoBannerShort: 'Sample data.',
    demoBannerDesc:
      'You are exploring SaHARA using fictional sample data stored temporarily in memory. Data may reset and must not be used for collecting real participant records.',
    demoIntroBody:
      'Explore safely with fictional Sabah student, graduate, career officer, and employer examples. Nothing you click affects real records.',
    demoGradTitle: 'Explore Graduate/Student Demo',
    demoGradWho: 'Sample student: Aisyah (Software Engineering)',
    demoGradWhat:
      'See how graduates and students update employment status, track referrals, and print a résumé.',
    demoOfficerTitle: 'Explore Career Centre Demo',
    demoOfficerWho: 'Sample officer: Dr. Thara (UMS CEDeC)',
    demoOfficerWhat:
      'Search the Graduate/Student Directory, review pending companies, send referrals, and export CSV.',
    demoEmployerTitle: 'Explore Employer Demo',
    demoEmployerWho: 'Sample partner: Kibing Solar Sabah',
    demoEmployerWhat:
      'Review referred graduates and students, update interview stages, and request upcoming talent.',
    openingPortal: 'Opening portal...',
    demoRegisterPrompt: 'Want to test creating your own graduate/student account from scratch?',
    step1Label: 'Step 1 of 2 · Select your role',
    selectRoleHint: 'Click one of the three role cards above to continue.',
    step2Label: 'Step 2 of 2 · Continue',
    gradAccessTitle: 'Graduate/Student Access',
    officerSignInTitle: 'Career Centre Officer Sign In',
    employerSignInTitle: 'Industry Employer Sign In',
    newToSaharaTitle: 'New to SaHARA?',
    newToSaharaBody:
      'Create your free Graduate/Student Profile in about 3 minutes. No MyKad upload or official transcript is required to start.',
    officerInfoDemo:
      'Officer accounts are created by your institution to keep graduate and student data protected. If you just want to try the dashboard first, switch to the Interactive Demo tab above.',
    officerInfoLive:
      'Officer accounts are created by your institution to keep graduate and student data protected. Please sign in with your institutional credentials below.',
    employerInfoDemo:
      'Employer accounts are set up by the career centre after company registration. If you want to explore how it works first, switch to the Interactive Demo tab above.',
    employerInfoLive:
      'Employer accounts are set up by the career centre after company registration. Please sign in with your partner credentials below.',
    alreadyRegistered: 'Already registered? Sign in with your email and password:',
    emailLabel: 'Email address',
    emailPlaceholder: 'name@example.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    showPasswordAria: 'Show password',
    hidePasswordAria: 'Hide password',
    signingIn: 'Signing in...',
    needHelpSigningIn: 'Need help signing in?',
    recoveryTitle: 'Sign-in & password help',
    recoveryBody:
      'Use the personal email you registered with. If you are an officer or employer and cannot access your account, contact your campus career centre administrator.',
    justExploringPrompt: 'Just exploring? Try this portal instantly with sample data:',
    persistentStorageNote:
      'Real accounts are saved securely in persistent institutional storage. Demo sessions run in an isolated workspace with fictional data.',
    errInvalidEmail: 'Please enter a valid email address.',
    errMissingPassword: 'Please enter your password to sign in.',
    errSignInFailed: 'Unable to sign in right now. Please try again.',
    errDemoFailed: 'Unable to open Demo Mode right now. Please try again.',
  },
  wizard: {
    exitShort: 'Exit',
    exitFull: 'Exit Registration',
    stepCounter: 'Step {step} of 5 · {label}',
    stepsAria: 'Registration steps',
    stepAria: 'Step {num}: {label}',
    step1: 'Basic Information',
    step2: 'Education',
    step3: 'Skills & Experience',
    step4: 'Employment & Preferences',
    step5: 'Review & Consent',
    pageTitle: 'Graduate/Student Registration',
    pageSubtitlePrefix: 'Takes about 2–3 minutes. Only fields marked with',
    pageSubtitleSuffix: 'are required right now—you can add or edit anything later.',
    s1Title: '1. Basic Information',
    s1Desc: 'Use your personal email so you keep access to SaHARA even after graduation.',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'e.g., Nur Aisyah Binti Rahman',
    personalEmailLabel: 'Personal Email',
    personalEmailPlaceholder: 'e.g., aisyah.career@gmail.com',
    createPasswordLabel: 'Create Password',
    createPasswordPlaceholder: 'At least 8 characters with letters and numbers',
    createPasswordHint: 'Use at least 8 characters with at least one letter and one number.',
    confirmPasswordLabel: 'Confirm Password',
    confirmPasswordPlaceholder: 'Re-enter your password',
    passwordsMatch: 'Passwords match.',
    showConfirmPasswordAria: 'Show confirm password',
    hideConfirmPasswordAria: 'Hide confirm password',
    phoneLabel: 'Phone Number',
    optionalTag: '(Optional)',
    phonePlaceholder: 'e.g., 013-8824190',
    phoneHint:
      'Used only by your career centre or a formally referred verified employer to arrange interviews.',
    privacyReminder:
      'Privacy reminder: Never enter your MyKad number or home address. SaHARA does not collect IC images or identity card numbers.',
    s2Title: '2. Education',
    s2Desc: 'Tell us about your university, polytechnic, or vocational training qualification.',
    stemTvetTerm: 'STEM & TVET',
    stemTvetExplain:
      'STEM covers Science, Technology, Engineering, and Mathematics. TVET covers Technical and Vocational Education and Training such as diplomas and SKM skills certificates.',
    institutionLabel: 'Institution',
    institutionPlaceholder: 'e.g., Universiti Malaysia Sabah (UMS) or Kolej Vokasional Sandakan 2',
    facultyLabel: 'Faculty or Department',
    facultyPlaceholder: 'e.g., Faculty of Computing & Informatics',
    qualificationLabel: 'Qualification Level',
    selectQualification: 'Select qualification',
    programmeLabel: 'Programme or Field of Study',
    programmePlaceholder: 'e.g., Software Engineering or Industrial Physics',
    gradYearLabel: 'Graduation Year',
    selectYear: 'Select year',
    transcriptLabel: 'Transcript Status',
    selectTranscript: 'Select transcript status',
    transcriptHint:
      'Having a temporary transcript or awaiting convocation does not prevent you from registering on SaHARA.',
    s3Title: '3. Skills & Experience',
    s3Desc:
      'Highlight practical tools, lab techniques, final-year projects, or internships so employers understand what you can do as a student or fresh graduate.',
    disciplineExamplesLabel: 'Show skill examples for discipline',
    techSkillsLabel: 'Technical Skills',
    techSkillsHelper:
      'Tap any suggested skill below or type your own and press Enter. Only add skills you have actually used.',
    fypHeading: 'Final-Year Project (Optional)',
    fypSkip: 'Skip — not part of my programme',
    fypTerm: 'Final-Year Project (FYP)',
    fypExplain:
      'A major academic or practical project completed near the end of your degree or diploma. It shows employers how you solve real problems.',
    fypTitleAria: 'Final-Year Project title',
    fypTitlePlaceholder: 'Project title (e.g., Smart Irrigation Sensor System)',
    fypSummaryAria: 'Final-Year Project short summary',
    fypSummaryPlaceholder: 'In 1–2 sentences, explain what you built, tested, or analysed.',
    internshipHeading: 'Internship / Industrial Training (Optional)',
    internshipSkip: 'Skip — no internship yet',
    internshipTerm: 'Internship / Industrial Training (OJT)',
    internshipExplain:
      'Practical workplace training completed with a company, laboratory, or workshop during your studies.',
    internshipOrgAria: 'Internship organisation',
    internshipOrgPlaceholder: 'Company or organisation name',
    internshipRoleAria: 'Internship role',
    internshipRolePlaceholder: 'Your role (e.g., Lab Trainee)',
    internshipSummaryAria: 'Internship summary',
    internshipSummaryPlaceholder: 'What practical tasks did you carry out?',
    extraSkillsToggle: 'Add practical skills, soft skills, or certificates (Optional)',
    addedCount: '{count} added',
    practicalSkillsLabel: 'Practical Skills',
    softSkillsLabel: 'Soft Skills (Communication, Teamwork)',
    certsLabel: 'Certificates & Safety Cards',
    certsHelper: 'Add safety cards, SKM levels, or technical certificates if you have them.',
    certsPlaceholder: 'e.g., CIDB Green Card, SKM Level 3',
    s4Title: '4. Employment & Career Preferences',
    s4Desc:
      'Select the option that best matches your current situation. Leave anything uncertain blank—you can update it anytime.',
    currentStatusLegend: 'Current Employment Status',
    preferredFieldLabel: 'Type of Job You Want',
    preferredFieldPlaceholder: 'e.g., Solar Technician, Software Developer',
    preferredLocationLabel: 'Preferred Work Location',
    selectLocation: 'Select location',
    availabilityLabel: 'When Can You Start?',
    selectAvailability: 'Select availability',
    careerSummaryLabel: 'Career Summary',
    careerSummaryGuidance:
      'Optional — summarise your academic focus, key skills, or the career or internship role you are preparing for (suitable for students, fresh graduates, and alumni).',
    careerSummaryPlaceholder:
      'e.g., Final-year Software Engineering student skilled in TypeScript and SQL, seeking an internship or junior developer role in Sabah.',
    charCount: '{count} / {max}',
    optionalPrefsToggle: 'Add optional details (experience, expected salary, languages, portfolio)',
    experienceLabel: 'Work / Training Experience',
    selectExperience: 'Select experience',
    salaryLabel: 'Expected Monthly Salary (RM)',
    salaryPlaceholder: 'e.g., 2800',
    salaryHint: 'Leave blank if you are unsure—this never hurts your chances.',
    languagesLabel: 'Languages Spoken',
    portfolioLabel: 'Portfolio or LinkedIn Link',
    portfolioPlaceholder: 'https://linkedin.com/in/your-name or https://github.com/your-name',
    s5Title: '5. Review & Consent',
    s5Desc: 'Check your details below. You can go back to edit any section before finishing.',
    editBtn: 'Edit',
    summaryNotSpecified: 'Not specified',
    summaryYearNotSet: 'Year not set',
    summaryNoneAdded: 'None added yet',
    summaryMarkedNa: 'Marked not applicable',
    summaryNotAdded: 'Not added yet',
    summaryNotSelected: 'Not selected yet',
    summaryNotSet: 'Not set',
    summaryTechSkills: 'Technical Skills:',
    summaryProject: 'Final-Year Project:',
    summaryInternship: 'Internship:',
    summaryStatus: 'Status:',
    summaryLocation: 'Location:',
    summaryAvailability: 'Availability:',
    summaryCareerSummary: 'Career Summary:',
    summaryInConnector: 'in',
    dataUseHeading: 'How your information is used on SaHARA',
    dataUseCollectTitle: 'What we collect:',
    dataUseCollectBody:
      'Education, skills, projects, employment status, and contact details you choose to share. Never MyKad numbers or IC images.',
    dataUseAccessTitle: 'Who can access it:',
    dataUseAccessBody:
      'Authorised career centre officers managing graduate and student talent records and referrals.',
    dataUseEmployerTitle: 'What employers receive:',
    dataUseEmployerBody:
      'Only verified companies formally referred to you by your career centre receive your contact details.',
    consent1Title: '1. Basic permission to create my profile (Required):',
    consent1Body:
      'I agree to save my profile on SaHARA so my university or college career centre can support my job search and recommend me to verified companies.',
    consent2Title:
      '2. Optional permission for partner employers to preview my skills (Off by default):',
    consent2Body:
      'Allow verified companies to browse my skills and qualification without seeing my email or phone number. You can change this anytime in Settings.',
    previousBtn: 'Previous',
    saveDraftBtn: 'Save Draft',
    continueBtn: 'Continue',
    creatingProfile: 'Creating profile...',
    completeProfileBtn: 'Complete My Profile',
    draftSavedMsg:
      'Draft saved on this browser (your password is never saved in browser storage).',
    draftSaveErr: 'Could not save draft in this browser.',
    leaveTitle: 'Leave registration?',
    leaveDesc:
      'You have unsaved changes in your profile wizard. You can save a draft first (your password is never stored) or leave without saving.',
    leaveConfirm: 'Leave Without Saving',
    leaveCancel: 'Stay Here',
    doneTitle: 'Your SaHARA profile is ready.',
    doneBody:
      'Welcome, {name}. You can update your skills, confirm your employment status, view referrals from your career centre, or print your reusable résumé at any time.',
    doneCta: 'Go to My Dashboard',
    errName: 'Please enter your full name.',
    errEmailRequired: 'Please enter your personal email address.',
    errEmail: 'Please enter a valid personal email address.',
    errPasswordRequired: 'Please create a password.',
    errPassword:
      'Please create a password with at least 8 characters, including letters and numbers.',
    errConfirmPasswordRequired: 'Please confirm your password.',
    errPasswordMismatch: 'Passwords do not match.',
    errInstitution: 'Please enter your university, polytechnic, or college name.',
    errQualification: 'Please choose your qualification level.',
    errProgramme: 'Please enter your programme or field of study.',
    errGradYear: 'Please select your graduation or expected graduation year.',
    errGradYearRange: 'Please select a valid graduation year between 1980 and 2035.',
    errExpectedSalary:
      'Please enter a whole-number monthly salary between RM 0 and RM 1,000,000.',
    errPortfolio: 'Please enter a valid portfolio web address.',
    errMaxLength: 'Please keep this field within {max} characters.',
    errConsent: 'Please review and agree to how your information will be used before finishing.',
    errSaveProfile: 'We could not save your profile right now. Please try again.',
    errMyKad: 'Please remove any MyKad or identity card number.',
  },
  gradPortal: {
    portalLabel: 'Graduate/Student Portal',
    navAria: 'Graduate/Student portal navigation',
    mobileNavAria: 'Mobile Graduate/Student navigation',
    loadingLabel: 'Loading your Graduate/Student Profile and referrals...',
    loadError: 'Could not load your Graduate/Student Dashboard. Please try again.',
    dashboardKicker: 'Graduate/Student Dashboard',
    welcomeHeading: "Welcome, {name}! Let's get your career profile ready.",
    completeProfileBtn: 'Complete My Profile',
    updateStatusBtn: 'Update Employment Status',
    guideTitle: 'New here? How SaHARA helps you in 3 steps',
    guideHideAria: 'Hide getting started guide',
    guideStep1Title: '1. Build your profile',
    guideStep1Body:
      'Add your course, skills, and project once. It automatically creates a printable résumé.',
    guideStep2Title: '2. Update your job status',
    guideStep2Body:
      'Let your career centre know whether you are actively looking, employed, or studying.',
    guideStep3Title: '3. Receive referrals',
    guideStep3Body:
      'Officers recommend you directly to verified Sabah employers and track interview progress here.',
    takeTourBtn: 'Take 1-Minute Guided Tour',
    hideGuideBtn: 'Got it, hide guide',
    kpiCompletion: 'Profile Completion',
    kpiEmployment: 'Employment Status',
    kpiUpdatedPrefix: 'Updated: {date}',
    kpiActiveReferrals: 'Active Referrals',
    kpiViewReferrals: 'View Referrals →',
    kpiLatestUpdate: 'Latest Update',
    kpiResumeReady: 'Résumé ready to print',
    checklistTitle: 'Getting Started Checklist',
    checklistSubtitle: 'Tap any incomplete step below to go directly to that section.',
    checklistReview: 'Review',
    checklistUpdate: 'Update →',
    nextActionKicker: 'Recommended Next Action',
    nextActionDoneTitle: 'Your profile is complete and up to date',
    nextActionTodoBody:
      'Completing every section helps your career centre match your skills, projects, and availability to suitable verified companies.',
    nextActionDoneBody:
      'Keep your employment status updated whenever your career situation changes, or open My Résumé to download a clean copy.',
    nextActionGoTo: 'Go to {label}',
    previewResumeBtn: 'Preview My Résumé',
    profileKicker: 'My Profile',
    profileTitle: 'My Career Profile',
    profileSubtitle:
      'Edit one short section at a time. Everything you save here automatically updates your résumé.',
    saving: 'Saving...',
    saveProfileBtn: 'Save Changes',
    profileSectionsAria: 'Profile sections',
    sec1Tab: '1. Basic & Education',
    sec2Tab: '2. Skills',
    sec3Tab: '3. Projects & Internship',
    sec4Tab: '4. Preferences',
    unsavedBannerPrefix: 'You have unsaved changes. Remember to click',
    profileSavedMsg: 'Your profile changes have been saved.',
    profileSaveErr: 'We could not save your profile right now. Please try again.',
    sec1Heading: '1. Basic Details & Education',
    phoneOptional: 'Phone Number (Optional)',
    facultySlash: 'Faculty / Department',
    programmeSlash: 'Programme / Field of Study',
    careerSummaryLabel: 'Short Career Summary (Appears on your résumé)',
    careerSummaryGuidance:
      'Summarise your academic focus, key skills, and target career or internship roles (up to 1,000 characters).',
    careerSummaryPlaceholder:
      'Two or three sentences describing your study focus and what kind of role or internship you are preparing for.',
    legacyValueTag: 'Current saved value',
    legacySummaryNotice:
      'Your saved summary currently exceeds 1,000 characters. It will remain preserved on unrelated updates; if you edit it, please shorten it to 1,000 characters or fewer.',
    sec2Heading: '2. Skills & Certificates',
    sec2Hint: 'Tap suggestions below or type a skill and press Enter.',
    disciplineExamplesAria: 'Choose discipline for skill examples',
    examplesPrefix: 'Examples: {discipline}',
    softSkillsLabel: 'Soft Skills',
    certificationsLabel: 'Certifications',
    certificationsPlaceholder: 'Add certification name',
    sec3Heading: '3. Projects & Internship Experience',
    fypCapstoneTitle: 'Final-Year Project / Capstone',
    notApplicable: 'Not applicable',
    projectTitleAria: 'Project title',
    projectTitlePlaceholder: 'Project title',
    projectDescAria: 'Project description',
    projectDescPlaceholder: 'What problem did your project solve and what tools did you use?',
    internshipOjtTitle: 'Internship / On-the-Job Training (OJT)',
    internshipCompanyAria: 'Internship company',
    internshipOrgPlaceholder: 'Organisation name',
    internshipRoleAria: 'Internship role',
    internshipRolePlaceholder: 'Role title',
    internshipSummaryAria: 'Internship summary',
    internshipSummaryPlaceholder: 'Key tasks and practical skills applied',
    sec4Heading: '4. Job Preferences',
    preferredCareerField: 'Preferred Career Field',
    selectPreferredLocation: 'Select preferred location',
    availabilityLabel: 'Availability',
    experienceLabel: 'Work / Training Experience',
    salaryOptionalLabel: 'Expected Monthly Salary (RM, Optional)',
    salaryHint: 'Leave blank if unsure—this never hurts your chances.',
    portfolioOptionalLabel: 'Portfolio or LinkedIn Link (Optional)',
    nextSectionBtn: 'Next Section →',
    previewResumeArrow: 'Preview My Résumé →',
    statusKicker: 'Employment Status',
    statusTitle: 'How is your career going?',
    statusSubtitle:
      'Keep your career centre updated in seconds. Self-employed, freelance, gig work, and family business work may count as employment where applicable.',
    lastConfirmedUpdate: 'Last confirmed update:',
    statusRadioAria: 'Current employment status',
    updatingStatus: 'Updating...',
    updateStatusSubmit: 'Save Changes',
    statusPickErr: 'Please choose the option that best reflects your current employment status.',
    statusSavedMsg: 'Your employment status has been updated.',
    statusSaveErr: 'We could not save your employment status. Please try again.',
    referralsKicker: 'My Referrals',
    referralsTitle: 'Career Centre Referrals Inbox',
    referralsSubtitle:
      'A referral means your university or college career centre personally recommends you to a verified company. Registration does not guarantee a referral or job offer.',
    referralsEmptyTitle: 'No referrals yet.',
    referralsEmptyDesc:
      'No referrals yet. Complete your profile to help your career centre understand your skills.',
    referredOn: 'Referred on {date}',
    referredBy: 'By {name}',
    careerCentreNotes: 'Career Centre Notes',
    noNotesRecorded: 'No additional notes recorded.',
    nextActionLabel: 'Next Action',
    adviceReferred:
      'Your profile has been sent. Keep your phone and email reachable in case the employer invites you for an interview.',
    adviceInterview:
      'Prepare to explain your technical skills, final-year project, and availability.',
    adviceGeneral: 'Continue keeping your profile and résumé ready.',
    resumeKicker: 'My Résumé',
    resumeTitle: 'Reusable Graduate/Student Résumé',
    resumeTipPrefix: 'Built directly from your saved profile. Tip: tap',
    resumeTipMid: ', then pick “Save as PDF” as your printer.',
    editProfileBtn: 'Edit My Profile',
    printResumeBtn: 'Print / Save as PDF',
    resumeSummaryHeading: 'Professional Summary',
    resumeEducationHeading: 'Education',
    resumeInstitutionFallback: 'Institution not specified',
    resumeCohort: 'Cohort {year}',
    resumeTranscriptPrefix: 'Transcript:',
    resumeSkillsHeading: 'Technical & Practical Skills',
    resumeLanguagesHeading: 'Languages',
    resumeTechnicalLabel: 'Technical Skills:',
    resumePracticalLabel: 'Practical Skills:',
    resumeSoftLabel: 'Soft Skills:',
    resumeLanguagesLabel: 'Languages:',
    resumeFypHeading: 'Final-Year Project',
    resumeInternshipHeading: 'Internship / Industrial Training',
    resumeCertsHeading: 'Relevant Qualifications & Certifications',
    helpKicker: 'Help & Settings',
    helpTitle: 'Privacy Preferences & Support',
    sharingEnabledMsg:
      'Masked employer preview enabled. Your email and phone remain hidden until a career centre referral.',
    sharingDisabledMsg:
      'Masked employer preview turned off. Only your career centre can view your profile.',
    sharingErrMsg: 'Could not update your sharing preference.',
    sharingCardTitle: 'Employer Preview Sharing Preference',
    sharingCardBody:
      'Choose whether verified companies exploring Talent Search may see your skills and qualification with your email and phone number hidden. Even when turned off, your career centre can still manage your record and send formal referrals.',
    sharingResumeDistinction:
      'Note: This setting controls optional masked Talent Search discovery only. Sharing a specific résumé for a referral or vacancy is always reviewed and approved separately per opportunity, and can be revoked at any time.',
    sharingCheckboxLabel: 'Allow masked preview in Employer Talent Search (optional)',
    referralsConsentTitle: 'Manage Privacy & Sharing Permissions',
    referralsConsentPreviewExplain:
      'Employer preview consent (in Help & Settings): optional masked preview in Employer Talent Search, never enabled without your choice.',
    referralsConsentResumeExplain:
      'Permission to share a specific résumé (inside each referral or application below): you review the exact résumé first, authorise sharing per opportunity, and can revoke future access anytime.',
    referralsConsentBtn: 'Open Privacy Preference in Help & Settings',
    backToReferralsBtn: 'Back to My Referrals',
    guidedHelpTitle: 'Guided Help',
    guidedHelpBody: 'Need a quick refresher on how to use the Graduate/Student Portal?',
    replayTourBtn: 'Replay Guided Tour',
    glossaryTitle: 'Plain-Language Glossary',
    glossaryLoiTerm: 'LOI (Letter of Intent)',
    glossaryLoiExplain:
      'A formal institutional cooperation record confirming that a career centre has reviewed an employer partner before sending student or graduate referrals.',
    glossaryFypTerm: 'FYP & OJT',
    glossaryFypExplain:
      'Final-Year Project (FYP) and On-the-Job Training (OJT) demonstrate practical technical ability to employers when you are starting your career.',
    activeCountAria: '{count} active',
  },
  cedecPortal: {
    portalLabel: 'Career Centre Portal',
    navAria: 'Career centre navigation',
    mobileNavAria: 'Mobile career centre navigation',
    mobileMoreAria: 'More career centre navigation',
    openMoreAria: 'Open more portal options',
    loadingLabel: 'Loading institutional graduate/student records and analytics...',
    loadError: 'Could not load career centre records. Please try again.',
    overviewKickerDemo: 'Career Centre Overview · Sample Data',
    overviewKickerLive: 'Career Centre Overview · Institutional Records',
    welcomeBack: 'Welcome back, {name}',
    btnFindGraduates: 'Find Suitable Graduates/Students',
    btnReviewCompanies: 'Review Companies',
    btnCreateReferral: 'Create Referral',
    btnDownloadReport: 'Download Report',
    guideTitle: 'Quick start · How SaHARA replaces scattered spreadsheets',
    guideHideAria: 'Hide officer quick start guide',
    guide1Title: '1. Filter graduates & students easily',
    guide1Body:
      'Open Graduate/Student Directory to search by course, year, or skill in cards or a spreadsheet table.',
    guide2Title: '2. Approve employers once',
    guide2Body:
      'Record a company’s background check & LOI under Verified Companies before referring.',
    guide3Title: '3. Send referrals & export',
    guide3Body:
      'Recommend ready graduates and students in 3 steps, or download a clean Excel-ready CSV under Reports.',
    kpiTotalGrads: 'Total Graduate Profiles',
    kpiSeeking: 'Seeking Employment',
    kpiActiveReferrals: 'Active Referrals',
    kpiAwaitingReview: 'Companies Awaiting Review',
    attentionTitle: 'What Needs Your Attention Today',
    attentionSubtitle: 'Tap any item below to jump straight to that list.',
    taskPendingCompanies: 'Approve pending companies (LOI check)',
    taskOutdatedProfiles: 'Check incomplete or outdated graduate/student profiles',
    taskEmployerRequests: 'Review incoming employer hiring requests',
    taskActiveReferrals: 'Follow up on active referrals',
    statusSummaryTitle: 'Employment & Gig-Work Status Summary',
    statusSummarySubtitle: 'Calculated from {count} recorded graduate profiles',
    showDetailsLabel:
      'Show detailed employment, cohort (2024–2027) & qualification breakdowns',
    hideDetailsLabel: 'Hide detailed employment, cohort & qualification breakdowns',
    kpiInField: 'Employed in Field',
    kpiOutsideField: 'Employed Outside Field',
    kpiSelfEmployedGig: 'Self-Employed & Gig Work',
    kpiNeedsUpdate: 'Profiles Requiring Updates',
    cohortHeading: 'Graduation Year Breakdown (2024–2027)',
    thYear: 'Year',
    thTotal: 'Total',
    thEmployed: 'Employed',
    thSeeking: 'Seeking',
    qualHeading: 'Qualification Level Breakdown',
    gradDbKicker: 'Graduate/Student Directory',
    gradDbTitle: 'Graduate/Student Directory (Replaces Scattered Spreadsheets)',
    gradDbSubtitlePrefix: 'Filter by course, graduation year, status, or skill—then click',
    gradDbSubtitleSuffix: 'to recommend a graduate or student to a verified company.',
    referWord: 'Refer',
    searchAria: 'Search graduates and students by name, programme, or skill',
    searchPlaceholder: 'Search name, programme, skill, or FYP...',
    filterYearAria: 'Filter by graduation year',
    allYears: 'All Years',
    cohortYear: 'Cohort {year}',
    filterStatusAria: 'Filter by employment status',
    allStatuses: 'All Employment Statuses',
    moreFiltersBtn: 'Filter',
    filterInstAria: 'Filter by institution',
    filterInstPlaceholder: 'Institution (e.g., UMS)',
    filterProgAria: 'Filter by programme',
    filterProgPlaceholder: 'Programme (e.g., Physics)',
    filterQualAria: 'Filter by qualification',
    allQualifications: 'All Qualifications',
    filterSkillAria: 'Filter by technical skill',
    filterSkillPlaceholder: 'Skill (e.g., Python, PLC)',
    filterLocAria: 'Filter by preferred location',
    allLocations: 'All Locations',
    filterAvailAria: 'Filter by availability',
    anyAvailability: 'Any Availability',
    showingGraduates: 'Showing {shown} of {total} graduates/students',
    displayViewAria: 'Directory display view',
    viewTable: 'Table',
    viewCards: 'Cards',
    sortAria: 'Sort graduates and students',
    sortUpdated: 'Sort: Recently Updated',
    sortName: 'Sort: Name (A–Z)',
    sortCompletion: 'Sort: Highest Completion',
    emptyGradsTitle: 'No matching graduates or students found',
    emptyGradsDesc: 'Try broadening your search terms or clearing one of the active filters.',
    thGraduate: 'Graduate/Student',
    thProgrammeYear: 'Programme & Year',
    thEmploymentStatus: 'Employment Status',
    thKeySkills: 'Key Skills',
    thProfile: 'Profile',
    thActions: 'Actions',
    yearPrefix: 'Year {year}',
    tbd: 'TBD',
    anyLocation: 'Any location',
    noneListed: 'None listed',
    noTechSkillsYet: 'No technical skills listed yet',
    programmeNotSpecified: 'Programme not specified',
    yearTbd: 'Year TBD',
    skillsLabel: 'Skills:',
    updatedPrefix: 'Updated {date}',
    btnView: 'View',
    btnViewProfile: 'View Profile',
    btnRefer: 'Refer',
    companiesKicker: 'Verified Companies & LOI Registry',
    companiesTitle: 'Verified Companies (Approved for Referrals)',
    addEmployerBtn: 'Add Employer for Review',
    loiTermTitle: 'Letter of Intent (LOI) & Student Safety',
    loiTermExplain:
      'An LOI is a formal cooperation document between your institution and an employer. Only companies with a recorded background review and genuine LOI reference can receive referrals. A verified status records that your institution completed its review; it does not imply guaranteed workplace safety.',
    addCompanyTitle: 'Register New Company (Starts as Pending Review)',
    phCompanyName: 'Company name *',
    phIndustrySector: 'Industry sector *',
    phCompanyLocation: 'Location (e.g., Sandakan) *',
    phContactPerson: 'HR / Contact person *',
    phContactEmail: 'Contact email *',
    phContactPhone: 'Contact phone (optional)',
    savePendingBtn: 'Save as Pending Review',
    companyAddedMsg:
      'Company added under Pending Review. Complete background and LOI review before referrals.',
    companyAddErr: 'Could not add company record.',
    errCompanyName: 'Please enter the company name (at least 2 characters).',
    errIndustrySector: 'Please enter the industry sector (at least 2 characters).',
    errCompanyLocation: 'Please enter the company location (at least 2 characters).',
    errContactPerson: 'Please enter the HR or contact person name.',
    errContactEmail: 'Please enter a valid contact email address.',
    companyTabsAria: 'Company verification categories',
    tabVerified: 'Verified ({count})',
    tabPending: 'Pending Review ({count})',
    tabRevoked: 'Not Approved / Revoked ({count})',
    emptyCompaniesTitle: 'No companies in {category} view',
    emptyCompaniesDesc:
      'Companies appear here once registered or reviewed by a career centre officer.',
    reviewCompanyBtn: 'Review Company',
    contactLabel: 'Contact:',
    reviewedByLabel: 'Reviewed by:',
    awaitingReview: 'Awaiting officer review',
    reviewDateLabel: 'Review date:',
    pendingBlockedNote:
      'Referrals are blocked until a career centre officer completes the background check and records a genuine LOI reference.',
    revocationReasonLabel: 'Revocation reason:',
    referralsKicker: 'Graduate/Student Referrals',
    referralsTitle: 'Send Verified Graduate/Student Referral',
    refStepHeading: 'Step {step} of 3: {title}',
    refStep1: 'Choose Graduate/Student',
    refStep2: 'Choose Verified Company & Role',
    refStep3: 'Review Sharing Details & Send',
    refOnlyApprovedNote: 'Only verified companies can receive referrals',
    refChooseGradLabel: 'Step 1: Choose a graduate or student to recommend',
    refSelectGradOption: 'Select a graduate/student...',
    refUnconfirmed: 'Unconfirmed',
    refPickCompanyLabel: '2A. Pick a verified company for {name}',
    thisGraduate: 'this candidate',
    refCompanyLocked:
      'Locked: Approve this company with an LOI under Verified Companies first.',
    refRoleLabel: '2B. Recommended Job Role',
    refRolePlaceholder: 'e.g., Junior Quality Control Technician',
    refNotesLabel: 'Why you recommend this candidate (Optional)',
    refNotesPlaceholder: 'Mention relevant skills, final-year project, or start date.',
    refReviewHeading: 'Review & Confirm Referral',
    refReviewGrad: 'Graduate/Student:',
    refReviewCompany: 'Verified Company:',
    refReviewRole: 'Recommended Role:',
    refReviewNotes: 'Notes:',
    refReviewDisclaimer:
      'Clicking Send Referral shares this candidate’s profile and contact details with {company} and updates both portals immediately.',
    refErrChooseGrad: 'Please choose a graduate or student first.',
    refErrChooseCompany: 'Please select a verified company.',
    refErrEnterRole: 'Please enter the recommended job role.',
    refSending: 'Sending...',
    refSendBtn: 'Send Referral',
    refSentBanner: 'Referral sent: {graduate} has been referred to {company} for {position}.',
    refSendErr: 'Could not send referral.',
    refStatusUpdatedBanner: 'Referral status updated to {status}.',
    refStatusUpdateErr: 'Could not update referral status.',
    refHistoryTitle: 'Referral History ({count})',
    refHistoryHint: 'Changing any status dropdown below saves automatically.',
    refEmptyTitle: 'No referrals sent yet',
    refEmptyDesc:
      'Use the guided referral form above to refer a ready graduate or student to a verified company.',
    refReferredDate: 'Referred {date}',
    refStatusAria: 'Update status for {name}',
    requestsKicker: 'Employer Requests',
    requestsTitle: 'Early Workforce Hiring Requests',
    requestsSubtitle:
      'Employers share upcoming hiring needs early so your team can identify suitable graduates and students before urgent deadlines.',
    requestsEmptyTitle: 'No employer requests yet',
    requestsEmptyDesc:
      'Incoming talent requests submitted by partner employers will appear here.',
    candidateSingular: 'candidate',
    candidatePlural: 'candidates',
    intakeDateLabel: 'Intake {date}',
    demandStatusAria: 'Update status for {title}',
    demandUpdatedBanner: 'Employer request updated to {status}.',
    demandUpdateErr: 'Could not update request status.',
    qualificationLabel: 'Qualification:',
    salaryRangeLabel: 'Salary Range:',
    languagesLabel: 'Languages:',
    searchMatchingGradsBtn: 'Search Matching Graduates/Students in Directory →',
    reportsKicker: 'Reports & Export',
    reportsTitle: 'Download Report (CSV Spreadsheet)',
    reportsSubtitle:
      'Filter the list below, then download a clean spreadsheet that opens directly in Microsoft Excel or Google Sheets (duplicate emails are removed automatically). Note: This file represents SaHARA records—not an automatic MOHE/SKPG submission.',
    allCohorts: 'All Cohorts',
    filterProgExportPlaceholder: 'Filter programme...',
    exportReadyCount: '{count} profile records ready for CSV export',
    preparingCsv: 'Preparing CSV...',
    downloadCsvBtn: 'Download Report',
    csvDownloadedMsg: 'Deduplicated institutional CSV report downloaded.',
    csvExportErr: 'Could not export CSV.',
    thCohort: 'Cohort',
    thProgramme: 'Programme',
    thQualification: 'Qualification',
    thStatusUpdated: 'Status Updated',
    helpKicker: 'Help & Settings',
    helpTitle: 'Career Centre Guide & Preferences',
    helpTourBody: 'Replay the step-by-step Career Centre overview tour.',
    helpLanguageNote:
      'Use the EN | BM language selector in the navigation bar at any time to switch between English and Bahasa Melayu.',
    drawerCloseAria: 'Close graduate/student profile',
    drawerTabOverview: 'Overview',
    drawerTabEducation: 'Education',
    drawerTabSkills: 'Skills & Projects',
    drawerTabStatus: 'Status',
    drawerTabReferrals: 'Referrals',
    drawerEmail: 'Email:',
    drawerPhone: 'Phone:',
    drawerNotProvided: 'Not provided',
    drawerPrefLoc: 'Preferred Location:',
    drawerAvail: 'Availability:',
    drawerConsent: 'Employer Preview Consent:',
    drawerOptedIn: 'Opted in (masked)',
    drawerOff: 'Off',
    drawerInst: 'Institution:',
    drawerFaculty: 'Faculty:',
    drawerTranscript: 'Transcript Status:',
    drawerFypTitle: 'Final-Year Project',
    drawerInternshipTitle: 'Internship / OJT',
    drawerLastConfirmed: 'Last confirmed: {date}',
    drawerPrefField: 'Preferred Career Field:',
    drawerExpectedSalary: 'Expected Salary:',
    drawerNotDisclosed: 'Not disclosed',
    drawerNoReferrals: 'No referrals recorded for this candidate yet.',
    drawerCloseBtn: 'Close',
    drawerReferBtn: 'Refer Candidate',
    modalChecklistKicker: 'Company Approval Checklist',
    modalReviewTitle: 'Review {company}',
    modalReviewSubtitle:
      'Complete these checks before sharing graduate/student profiles with this employer.',
    modalCloseAria: 'Close company review dialog',
    modalStep1Label: '1. Company details:',
    modalStep2Title: '2. Background review confirmed:',
    modalStep2Body:
      'I confirm that our career centre has completed institutional background checks for this employer.',
    modalStep3Label: '3. Genuine LOI or Institutional Cooperation Reference',
    modalLoiPlaceholder: 'e.g., UMS-CEDeC-LOI-2026-024',
    modalLoiHint:
      'Enter the actual signed reference number—SaHARA never auto-generates fictitious LOI codes.',
    modalOfficerLabel: 'Reviewing Career Centre Officer',
    modalStep4Label: '4. Safety & Institutional Scope Notes',
    modalNotesPlaceholder:
      'Record verified registration details and approved graduate/student role scope.',
    modalRevokeToggle: 'Need to reject or revoke this company instead?',
    modalRevokeReasonLabel: 'Reason for rejecting or revoking',
    modalRevokePlaceholder: 'e.g., Expired LOI or incomplete documentation',
    modalRevokeBtn: 'Reject / Revoke Company',
    modalApproveBtn: 'Approve for Referrals',
    revokeReasonErr: 'Please enter a clear reason before revoking or rejecting verification.',
    companyApprovedBanner: '{company} is now recorded as Verified ({loi}).',
    companyRevokedBanner:
      'Verification revoked for {company}. Referrals to this company are blocked.',
    companyUpdateErr: 'Could not update company verification status.',
    confirmApproveTitle: 'Approve {company}?',
    confirmRevokeTitle: 'Revoke verification for {company}?',
    confirmApproveDesc:
      'Confirm recording institutional verification under LOI reference "{loi}". This enables career officers to send referrals to this employer.',
    confirmRevokeDesc:
      'Revoking verification immediately blocks new referrals to this company.',
    confirmApproveBtn: 'Confirm Approval',
    confirmRevokeBtn: 'Confirm Revocation',
  },
  employerPortal: {
    portalLabel: 'Industry Employer Portal',
    navAria: 'Employer portal navigation',
    mobileNavAria: 'Mobile employer navigation',
    mobileMoreAria: 'More employer navigation',
    openMenuAria: 'Open menu and settings',
    loadingLabel: 'Loading partner referrals and hiring requests...',
    loadError: 'Could not load employer portal records. Please try again.',
    overviewKicker: 'Employer Overview',
    welcome: 'Welcome, {name}',
    btnReviewReferrals: 'Review Referrals',
    btnRequestTalent: 'Request Graduate/Student Talent',
    guideTitle: 'How hiring works on SaHARA in 2 simple steps',
    guideHideAria: 'Hide employer guide',
    guide1Title: '1. Review referred graduates & students',
    guide1BodyPrefix: 'Open',
    guide1BodySuffix:
      'to see candidates recommended by the career centre and update interview stages.',
    guide2Title: '2. Share upcoming hiring needs early',
    guide2BodyPrefix: 'Submit a role under',
    guide2BodySuffix:
      'so officers can match ready local STEM & TVET graduates and students before your intake.',
    kpiIncoming: 'Incoming Talent Referrals',
    kpiUnderReview: 'Candidates Under Review',
    kpiInterviews: 'Scheduled Interviews',
    kpiActiveRequests: 'Active Hiring Requests',
    ctaBannerTitle: 'Planning an upcoming intake?',
    ctaBannerBody:
      'Share your technical role requirements early with the career centre so officers can match ready STEM and TVET graduates and students ahead of your target start date.',
    sendRequestBtn: 'Send Request to Career Centre',
    referralsKicker: 'Graduate/Student Referrals',
    referralsTitle: 'Authorised Referrals for {company}',
    referralsSubtitle:
      'Only graduates and students formally recommended to your company appear here. Picking a new status in the dropdown saves automatically and notifies the career centre and candidate.',
    referralsEmptyTitle: 'No referrals received yet',
    referralsEmptyDesc:
      'Submit a talent request to let the career centre know what skills and roles you are hiring for.',
    recommendedFor: 'Recommended for: {position}',
    cohortReferredMeta: '{qual} in {programme} · Cohort {year} · Referred {date}',
    permittedContact: 'Permitted Contact (Authorised Referral)',
    recruitmentNoteLabel: 'Recruitment / Interview Note',
    recruitmentNotePlaceholder: 'e.g., Interview scheduled for Thursday 10 AM',
    updateProgressLabel: 'Update Recruitment Progress',
    saveModeHint:
      'Changing status saves immediately. After typing a note, click Save Changes to store it.',
    noteUnsavedHint: 'Unsaved note edit — click Save Changes to save.',
    saveNoteBtn: 'Save Changes',
    savingNote: 'Saving...',
    referralUpdatedMsg: 'Candidate progress updated to "{status}".',
    referralUpdateErr: 'Could not update referral progress.',
    requestsKicker: 'Hiring Requests',
    requestsTitle: 'Request Graduate/Student Talent',
    requestsSubtitle:
      'Share upcoming technical roles ahead of time so the career centre can identify suitable local graduates and students for your intake.',
    jobTitleLabel: 'Job Title',
    jobTitlePlaceholder: 'e.g., Junior Process Quality Technician',
    headcountLabel: 'Number of Candidates Needed',
    requiredQualLabel: 'Required Qualification',
    expectedIntakeLabel: 'Expected Intake Date',
    salaryRangeOptional: 'Salary Range (Optional)',
    salaryRangePlaceholder: 'e.g., RM 2,600 – RM 3,400',
    langReqOptional: 'Language Requirements (Optional)',
    langReqPlaceholder: 'e.g., Bahasa Melayu & English',
    techSkillsNeededLabel: 'Technical Skills',
    additionalNotesOptional: 'Additional Notes (Optional)',
    additionalNotesPlaceholder:
      'Shift schedules, site location, or whether final-year students may be considered.',
    sendingRequest: 'Sending request...',
    submitRequestBtn: 'Submit',
    errJobTitle: 'Please enter a job title for your request.',
    errHeadcount: 'Please enter a whole number between 1 and 200.',
    errRequiredQual: 'Please select the required qualification.',
    errIntakeDate: 'Please select your expected intake date.',
    requestSentBanner:
      'Your talent request has been sent. The career centre will review it and coordinate verified referrals.',
    requestSendErr: 'Could not submit your hiring request.',
    submittedRequestsTitle: 'Submitted Hiring Requests ({count})',
    neededCount: '{count} needed',
    statusPrefix: 'Status: {status}',
    requestMeta: 'Intake: {intake} · Qualification: {qual} · Submitted {date}',
    requestReviewNote:
      'The career centre reviews requests and coordinates verified referrals directly.',
    phase2Kicker: 'Talent Search · Phase 2 Preview',
    phase2Title: 'Preview of future skill-based browsing (contact details hidden)',
    phase2DescPrefix: 'For active candidates already ready for interviews, open',
    phase2DescSuffix:
      '. Below is an early preview showing only graduates and students who opted in to masked browsing—emails and phone numbers remain hidden until the career centre sends a formal referral.',
    p2SkillAria: 'Filter preview by skill',
    p2SkillPlaceholder: 'Filter by skill (e.g., Python, FTIR)',
    p2LangAria: 'Filter preview by language',
    p2LangPlaceholder: 'Filter by language (e.g., English)',
    p2SalaryAria: 'Filter preview by maximum expected salary RM',
    p2SalaryPlaceholder: 'Max expected salary (RM)',
    p2EmptyTitle: 'No consented preview profiles match those filters',
    p2EmptyDesc:
      'Adjust the preview filters or submit a talent request to the career centre.',
    p2ExpectedSalary: 'Expected Salary:',
    p2NotStated: 'Not stated',
    p2ContactHidden:
      'Identity and contact details are hidden and shared only after an authorised career centre referral.',
    companyKicker: 'Company Profile',
    industrySectorLabel: 'Industry Sector:',
    locationLabel: 'Location:',
    primaryContactLabel: 'Primary Contact:',
    reviewedByCentreLabel: 'Reviewed by Career Centre:',
    pendingReviewFallback: 'Pending Review',
    companySafetyNote:
      'Company verification and Letter of Intent (LOI) records are managed strictly by authorised career centre officers to protect students and graduates.',
    helpKicker: 'Help',
    helpTitle: 'Employer Partner Support',
    helpTourBody: 'Replay the Employer Portal guided walkthrough.',
    helpLanguageNote:
      'Use the EN | BM language selector in the navigation bar at any time to switch between English and Bahasa Melayu.',
  },
  tour: {
    stepHeader: 'Step {current} of {total}',
    welcomeHeader: 'Guided Tour · Step {current} of {total}',
    closeAria: 'Close guided tour',
    dialogAria: 'SaHARA interactive guided tour',
    progressAria: 'Guided tour progress',
    highlightedBadge: 'Highlighted section',
    unsavedNavPausedNote:
      'Navigation to another tab is paused so your unsaved edits remain safely intact.',
    helpfulNote: 'Helpful tip:',
    skipTour: 'Skip Tour',
    previous: 'Back',
    next: 'Next',
    startTour: 'Start Tour',
    finishTour: 'Finish',
    steps: {
      grad_welcome: {
        title: 'Welcome to SaHARA!',
        body: "Welcome to SaHARA! Let's explore how to build your talent profile and discover career opportunities.",
        tip: 'This quick walkthrough is instructional only—nothing is submitted or changed while you explore.',
      },
      grad_dashboard: {
        title: 'Your Graduate/Student Dashboard',
        body: 'Track your profile completion percentage, current employment status, active career centre referrals, and Getting Started checklist at a glance. Use Opportunities to save vacancies, apply and track interviews.',
        tip: 'Tap any incomplete checklist item to jump directly to the profile tab that needs attention.',
      },
      grad_personal_academic: {
        title: 'Personal & Academic Profile',
        body: 'Keep your contact information, institution, qualification level, programme, and graduation cohort up to date in one reusable record.',
        tip: 'Completing this once removes the need to re-fill repetitive forms for career centre referrals.',
      },
      grad_skills_competency: {
        title: 'Skills & Competency Profile',
        body: 'Add your technical skills, practical lab or workshop tools, soft skills, and certifications—plus Final-Year Project or internship details under the next tab—to strengthen talent matching.',
        tip: 'Use the quick suggestion tags for your discipline or type any tool you have used and press Enter.',
      },
      grad_resume: {
        title: 'Auto-Generated Résumé',
        body: 'Your saved profile automatically populates a clean, structured résumé ready for Print or Save as PDF.',
        tip: 'Any edits you save in My Profile immediately refresh your résumé layout.',
      },
      grad_referrals: {
        title: 'Career Referrals',
        body: 'Review formal job recommendations sent by your career centre to verified employers and follow every progress stage from Referred to Placed.',
        tip: 'Your email and phone number are only shared with verified companies approved by your career centre.',
      },
      grad_employment: {
        title: 'Employment Status',
        body: 'Keep your current status updated—whether seeking employment, working in or outside your field, doing freelance/gig work, or continuing studies.',
        tip: 'Accurate status updates help your career centre prioritise active job seekers and report graduate outcomes fairly.',
      },
      grad_help: {
        title: 'Help, Privacy & Tour Replay',
        body: 'Manage your optional masked employer preview preference, review key platform terms, or replay this guided tour anytime from Help & Settings or the navigation menu.',
        tip: 'You can switch between English and Bahasa Melayu at any time using the EN | BM selector.',
      },
      cedec_welcome: {
        title: 'Welcome to SaHARA!',
        body: "Welcome to SaHARA! Let's explore how to manage graduate and student talent, industry partners and career referrals.",
        tip: 'This walkthrough highlights existing institutional tools without modifying any live or demo records.',
      },
      cedec_overview: {
        title: 'Dashboard Overview',
        body: 'Monitor institutional headline metrics—total graduate profiles, active job seekers, referrals in progress, and companies awaiting verification—alongside today’s priority tasks. Open Employer Requests to compare skills and refer several candidates together.',
        tip: 'Click any item under What Needs Your Attention Today to jump straight to that queue.',
      },
      cedec_graduates: {
        title: 'Graduate/Student Directory',
        body: 'Browse registered graduates and students in a familiar spreadsheet table or switch to Card view, inspect full competency profiles, and initiate referrals directly from any row.',
        tip: 'Click View Profile on any graduate or student to inspect education, skills, projects, and referral history in a side drawer.',
      },
      cedec_search_filter: {
        title: 'Search & Filtering',
        body: 'Search graduates and students by name, programme, or skill, and combine cohort year, employment status, and More Filters (institution, qualification, location) to shortlist suitable candidates quickly.',
        tip: 'Use the Needs Update status filter to follow up with candidates whose profiles are incomplete or outdated.',
      },
      cedec_partners: {
        title: 'Industry Partners & Verification',
        body: 'Review Verified, Pending, and Revoked employers, record background checks and signed Letter of Intent (LOI) references, and approve partners before referrals are enabled.',
        tip: 'Unapproved or revoked companies are automatically blocked from receiving referrals.',
      },
      cedec_matching: {
        title: 'Employer Requests & Talent Matching',
        body: 'Review incoming employer hiring requirements—roles, headcount, required skills, and intake dates—and launch Search Matching Graduates/Students to filter matching candidates in the Graduate/Student Directory.',
        tip: 'Update request statuses as you move from Under Review to Matching In Progress and Fulfilled.',
      },
      cedec_referrals: {
        title: 'Guided Graduate/Student Referrals',
        body: 'Use the 3-step referral workflow to select a graduate or student, pick an approved company, add officer notes, and track every referral stage in the Referral Log below.',
        tip: 'Only verified employers with active approval appear in the referral selector.',
      },
      cedec_employment: {
        title: 'Employment Tracking & Reports',
        body: 'Track graduate employment and gig-work outcomes directly from the Overview breakdown chart, and open Reports to export clean, formula-safe CSV spreadsheets for Excel or Google Sheets.',
        tip: 'Self-employed, freelance, and gig work are tracked transparently alongside traditional employment.',
      },
      cedec_help: {
        title: 'Help & Tour Replay',
        body: 'Replay this guided tour whenever needed from Help & Settings, the sidebar Guided Tour button, or the mobile menu.',
        tip: 'Use the EN | BM language selector anytime to switch interface languages seamlessly.',
      },
      emp_welcome: {
        title: 'Welcome to SaHARA!',
        body: "Welcome to SaHARA! Let's explore how to manage recruitment requirements and review suitable graduate and student referrals.",
        tip: 'This walkthrough is read-only and will not submit requests or alter candidate statuses.',
      },
      emp_company: {
        title: 'Company Profile & Verification',
        body: 'View your organisation’s verified status, institutional LOI reference, industry sector, location, and primary contact on file with the career centre.',
        tip: 'Company verification is maintained by the career centre to ensure safe, trusted referrals.',
      },
      emp_requirements: {
        title: 'Recruitment Requirements',
        body: 'Submit Hiring Requests with the job title, headcount, qualification, required technical skills, and expected intake date so career officers can match ready Sabah graduates and students.',
        tip: 'Use Recruitment for advertisements and direct applications. Hiring Requests go privately to the career centre.',
      },
      emp_referrals: {
        title: 'Candidate Referrals',
        body: 'Access graduates and students formally recommended to your organisation by the career centre. You can also explore optional masked Talent Search previews from the sidebar.',
        tip: 'Only candidates formally referred to your verified company include permitted contact details.',
      },
      emp_candidate_info: {
        title: 'Authorised Candidate Information',
        body: 'Review each referred candidate’s qualifications, technical skills, Final-Year Project details, career centre notes, and permitted contact details in one structured card.',
        tip: 'If you have not received referrals yet, recommended candidates will appear here automatically once matched by the career centre.',
      },
      emp_recruitment_status: {
        title: 'Managing Recruitment Status',
        body: 'Update each candidate’s progress stage—Shortlisted, Interview Scheduled, Offer Extended, Placed, or Declined—and save brief recruitment notes to keep both the career centre and candidate informed.',
        tip: 'Avoid entering sensitive personal ID numbers such as MyKad in recruitment notes.',
      },
      emp_help: {
        title: 'Help & Tour Replay',
        body: 'Replay this Employer Portal walkthrough anytime from Help, the sidebar Guided Tour control, or the mobile menu.',
        tip: 'Switch between English and Bahasa Melayu anytime using the EN | BM language toggle.',
      },
    },
  },
  sharedUi: {
    startingApp: 'Starting SaHARA...',
    loadingRecords: 'Loading records...',
    storageDemo: 'Demo Mode — Sample Data Only',
    storageLive: 'Institutional Persistent Storage',
    verifiedLabel: 'Verified',
    revokedLabel: 'Verification Revoked',
    pendingReviewLabel: 'Pending Review',
    statusUnconfirmed: 'Status not confirmed yet',
    referralStagesAria: 'Referral progress stages',
    declinedNoticePrefix: 'Outcome recorded as',
    declinedWord: 'Declined',
    declinedNoticeSuffix:
      '. Your career centre can continue matching your profile to other verified opportunities.',
    skillPlaceholder: 'Type a skill and press Enter',
    addSkillBtn: 'Add Skill',
    selectedSkillsAria: 'Selected {label}',
    removeSkillAria: 'Remove {tag}',
    skillSuggestionsHint: 'Examples you can add if you have used them (tap to add):',
    dismissMessageAria: 'Dismiss message',
    closeConfirmAria: 'Close confirmation',
    closeDialogAria: 'Close dialog',
    pleaseWait: 'Please wait...',
  },
  common: {
    signOut: 'Sign Out',
    signOutShort: 'Sign Out',
    register: 'Register',
    replayTour: 'Guided Tour',
    backToHome: 'Back to Home',
    saveChanges: 'Save Changes',
    cancel: 'Cancel',
    submit: 'Submit',
    search: 'Search',
    filter: 'Filter',
    loading: 'Loading...',
    retry: 'Try Again',
    clearFilters: 'Clear Filters',
    downloadReport: 'Download Report',
    notRecordedYet: 'Not recorded yet',
  },
  enums: {
    employment: {
      looking: 'Seeking Employment',
      lookingTitle: 'Seeking Employment (STEM / TVET)',
      lookingDesc:
        'Actively seeking a technical, engineering, science, computing, or vocational role.',
      inField: 'Employed in Field',
      inFieldDesc:
        'Currently employed in a role related to your academic or vocational qualification.',
      outsideField: 'Employed Outside Field',
      outsideFieldDesc:
        'Currently employed in a different sector while open to relevant technical roles.',
      selfEmployedGig: 'Self-Employed / Gig Work',
      selfEmployedGigDesc:
        'Running a small business, freelancing, contract projects, or helping in a family business.',
      continuingStudies: 'Continuing Studies',
      continuingStudiesDesc:
        'Pursuing postgraduate study, advanced TVET certification, or professional training.',
      unconfirmed: 'Not Confirmed Yet',
      needsUpdate: 'Profiles Requiring Updates',
    },
    referral: {
      referred: 'Referred',
      shortlisted: 'Shortlisted',
      interviewScheduled: 'Interview Scheduled',
      offerExtended: 'Offer Extended',
      placed: 'Placed',
      declined: 'Declined',
    },
    demand: {
      submitted: 'Submitted',
      underReview: 'Pending Review',
      matchingInProgress: 'Matching In Progress',
      fulfilled: 'Fulfilled',
    },
    qualification: {
      bachelor: 'Bachelor Degree',
      tvetDiploma: 'TVET Diploma',
      skmCert: 'SKM Certificate',
      postgraduate: 'Postgraduate (Master / PhD)',
      bachelorOrDiploma: 'Bachelor Degree or TVET Diploma',
      anyStemTvet: 'Any STEM / TVET Qualification',
      unspecified: 'Unspecified',
    },
    transcript: {
      official: 'Official Transcript Available',
      provisional: 'Temporary / Provisional Transcript',
      finalYear: 'Final-Year Student (In Progress)',
    },
    availability: {
      immediate: 'Immediate',
      twoWeeks: '2 Weeks Notice',
      oneMonth: '1 Month Notice',
      afterGrad: 'After Graduation',
    },
    experience: {
      fresh: 'Fresh Graduate (No work experience yet)',
      lessThanOne: 'Less than 1 year (Internship / OJT)',
      oneToTwo: '1–2 years',
      moreThanTwo: 'More than 2 years',
    },
    location: {
      anywhereSabah: 'Anywhere in Sabah',
      relocateMalaysia: 'Willing to Relocate (Malaysia)',
    },
    discipline: {
      software: 'Software Engineering',
      dataScience: 'Data Science',
      industrialPhysics: 'Industrial Physics',
      engineering: 'Engineering',
      biotech: 'Biotechnology & Science',
      tvetTrades: 'TVET Technical Trades',
    },
  },
  profileEditor: PROFILE_EDITOR_EN,
  resumeBuilder: RESUME_BUILDER_EN,
} as const;

type DeepWiden<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
  ? readonly DeepWiden<U>[]
  : T extends Record<string, unknown>
  ? { readonly [K in keyof T]: DeepWiden<T[K]> }
  : T;

export type TranslationDictionary = DeepWiden<typeof EN_DICT>;

const BM_DICT: TranslationDictionary = {
  brandTagline: 'Bakat Tempatan. Peluang Sebenar. Sabah Lebih Kukuh.',
  brandSubtitle: 'Bakat STEM & TVET Sabah',
  brandLogoAlt: 'Logo rasmi SaHARA',
  brandHomeAria: 'Utama SaHARA',
  languageSelector: {
    ariaLabel: 'Pemilih bahasa',
    switchToEnglish: 'Tukar bahasa ke English',
    switchToBm: 'Tukar bahasa ke Bahasa Melayu',
    english: 'English',
    bm: 'Bahasa Melayu',
  },
  nav: {
    primaryAria: 'Navigasi utama',
    mobileAria: 'Navigasi mudah alih',
    openMenu: 'Buka menu',
    closeMenu: 'Tutup menu',
    home: 'Utama',
    howItWorks: 'Cara Platform Berfungsi',
    forGraduates: 'Untuk Graduan/Pelajar',
    forCareerCentres: 'Pusat Kerjaya',
    forEmployers: 'Untuk Majikan',
    faq: 'Soalan Lazim',
    faqShort: 'Soalan Lazim',
    signIn: 'Log Masuk',
    getStarted: 'Mula Sekarang',
  },
  hero: {
    kicker: 'Sabah Hiring & Alignment for Ready Academics',
    headline: 'Kemahiran anda layak mendapat peluang yang tepat.',
    subtitle:
      'SaHARA membantu graduan dan pelajar Sabah menonjolkan kompetensi mereka, kekal berhubung dengan pusat kerjaya dan menerima rujukan kepada syarikat yang telah disahkan oleh institusi.',
    primaryCta: 'Daftar Profil Graduan/Pelajar Percuma',
    secondaryCta: 'Terokai Demo Interaktif',
    secondaryCtaLive: 'Log Masuk ke Akaun Anda',
    tryLiveDemo: 'Cuba Demo Interaktif',
    privacyNote:
      'Reka bentuk utamakan privasi: Nombor MyKad dan muat naik kad pengenalan tidak diperlukan.',
  },
  demoModal: {
    title: 'Terokai SaHARA',
    subtitle: 'Pilih akaun demo untuk meneroka platform ini.',
    gradTitle: 'Graduan/Pelajar',
    gradDesc: 'Urus profil kompetensi, status pekerjaan dan rujukan anda.',
    officerTitle: 'Pegawai Pusat Kerjaya',
    officerDesc: 'Urus profil graduan/pelajar, sahkan syarikat dan cipta rujukan.',
    employerTitle: 'Majikan Industri',
    employerDesc: 'Semak bakat yang dirujuk dan hantar keperluan pengambilan.',
    launchGrad: 'Mulakan Demo Graduan/Pelajar',
    launchOfficer: 'Mulakan Demo Pusat Kerjaya',
    launchEmployer: 'Mulakan Demo Majikan',
    launching: 'Memulakan demo...',
    footerNote: 'Tiada pendaftaran diperlukan. Semua data demo adalah rekaan.',
    closeAria: 'Tutup pemilih akaun demo',
    signInHeading: 'Ingin meneroka SaHARA?',
    signInDesc: 'Terokai mana-mana portal menggunakan data contoh rekaan — tiada akaun diperlukan.',
    signInBtn: 'Cuba Akaun Demo',
  },
  demoBar: {
    bannerText:
      'Mod Demo — Anda sedang meneroka data contoh rekaan. Perubahan tidak menjejaskan rekod sebenar.',
    switchRole: 'Tukar Peranan Demo',
    switching: 'Menukar...',
    resetData: 'Tetapkan Semula Data Demo',
    resetting: 'Menetapkan semula...',
    resetDone: 'Data demo telah ditetapkan semula kepada rekod rekaan asal.',
    exitDemo: 'Keluar daripada Demo',
    resetError: 'Tidak dapat menetapkan semula data demo buat masa ini. Sila cuba semula.',
    switchError: 'Tidak dapat menukar peranan demo buat masa ini. Sila cuba semula.',
  },
  workflowBridge: {
    regionAria: 'Aliran Kerja Rujukan Institusi',
    card1Title: 'Profil Kompetensi Boleh Guna Semula',
    card1Desc:
      'Kemahiran, projek tahun akhir, latihan industri serta status pekerjaan atau kerja gig terkini dalam satu rekod.',
    card2Title: 'Pengesahan oleh Pusat Kerjaya',
    card2Desc:
      'Hanya majikan yang mempunyai rekod semakan institusi dan rujukan Surat Hasrat (LOI) boleh menerima rujukan graduan dan pelajar.',
    card3Title: 'Rujukan Terus yang Boleh Dipantau',
    card3Desc:
      'Pantau perkembangan daripada peringkat rujukan hingga penempatan kerja dengan maklumat yang jelas untuk graduan, pelajar, pegawai pusat kerjaya dan pasukan sumber manusia.',
    footerLeft:
      'Penghubung berstruktur antara institusi pendidikan di Sabah dengan majikan yang telah disahkan.',
    footerRightDemo:
      'Portal contoh interaktif sedia diterokai dengan rekod rekaan graduan dan pelajar STEM serta TVET di Sabah.',
    footerRightLive: 'Dibangunkan untuk pusat kerjaya universiti dan kolej di seluruh Sabah.',
  },
  roles: {
    kicker: 'Tiga Portal Bersepadu',
    sectionTitle: 'Dibina untuk ekosistem kerjaya institusi di Sabah',
    sectionSubtitle:
      'SaHARA melengkapi portal kerja sedia ada dengan menyediakan cara yang tersusun untuk universiti dan kolej mengurus bakat graduan dan pelajar serta menyelaraskan rujukan yang disahkan.',
    graduateTitle: 'Graduan/Pelajar',
    graduateDesc:
      'Bina profil profesional anda, terokai peluang kerjaya dan latihan industri, hasilkan resume dan berhubung dengan majikan.',
    graduateImgAlt:
      'Graduan universiti Sabah memakai jubah akademik sambil memegang folder ijazah dan komputer riba di kampus',
    graduateBullet1: 'Profil 5 langkah berpandu dan resume sedia dicetak',
    graduateBullet2: 'Mengiktiraf kerja bebas dan kerja gig dalam kemas kini status',
    graduateCta: 'Daftar Profil Graduan/Pelajar Percuma',
    careerCentreTitle: 'Pusat Kerjaya',
    careerCentreDesc:
      'Urus rekod graduan dan pelajar, cari bakat yang sesuai dan selaraskan rujukan yang disahkan.',
    careerCentreImgAlt:
      'Pegawai Pusat Pembangunan Kerjaya berbincang bersama graduan dan majikan',
    careerCentreBullet1: 'Direktori Graduan/Pelajar STEM & TVET yang mudah dicari',
    careerCentreBullet2: 'Aliran kerja Surat Hasrat (LOI) syarikat yang disahkan & eksport CSV',
    careerCentreCtaDemo: 'Terokai Demo Pusat Kerjaya',
    careerCentreCtaLive: 'Log Masuk Pusat Kerjaya',
    employerTitle: 'Majikan Industri',
    employerDesc:
      'Terima rujukan graduan dan pelajar yang sesuai serta kongsikan keperluan pengambilan masa hadapan.',
    employerImgAlt:
      'Eksekutif industri menyemak dokumen rujukan graduan dan pelajar STEM SaHARA di bilik mesyuarat',
    employerBullet1: 'Semak rujukan calon yang ditapis dan kemas kini peringkat temu duga',
    employerBullet2: 'Kongsikan keperluan pengambilan awal bersama pusat kerjaya',
    employerCtaDemo: 'Terokai Demo Majikan',
    employerCtaLive: 'Log Masuk Majikan',
    photoNote:
      'Fotografi ilustrasi yang menggambarkan suasana kampus Sabah, bidang STEM, TVET dan khidmat nasihat kerjaya.',
  },
  steps: {
    kicker: 'Proses Rujukan yang Mudah',
    title: 'Cara SaHARA berfungsi dalam tiga langkah mudah',
    step1Title: 'Cipta Profil Graduan/Pelajar anda',
    step1Desc:
      'Bina profil boleh guna semula yang memaparkan pendidikan, kemahiran praktikal, projek tahun akhir dan latihan industri tanpa mengisi borang berulang kali.',
    step2Title: 'Berhubung dengan pusat kerjaya',
    step2Desc:
      'Pusat kerjaya universiti atau kolej menyusun rekod dengan teratur dan memadankan graduan dan pelajar yang bersedia dengan peluang tempatan.',
    step3Title: 'Terima rujukan yang relevan',
    step3Desc:
      'Pegawai pusat kerjaya merujuk graduan dan pelajar yang sesuai terus kepada syarikat yang telah melengkapkan semakan institusi dan Surat Hasrat (LOI).',
  },
  privacyCard: {
    kicker: 'Komitmen Privasi & Keselamatan Pelajar',
    title: 'Maklumat peribadi anda kekal di bawah jagaan institusi',
    body: 'SaHARA tidak pernah meminta gambar MyKad, nombor kad pengenalan atau alamat rumah. Perkongsian pratonton majikan adalah secara pilihan dan dimatikan secara lalai, manakala pusat kerjaya hanya menghantar rujukan kepada syarikat yang mempunyai rekod semakan latar belakang dan Surat Hasrat (LOI).',
    complementsTitle: 'Melengkapi platform sedia ada:',
    complementsList:
      'JobStreet · MYFutureJobs · SabahJobs · Hiredly · KPT SKPG/GREaT · MyNext',
  },
  faq: {
    kicker: 'Soalan Umum',
    title: 'Soalan Lazim',
    subtitle:
      'Jawapan ringkas tentang cara SaHARA menyokong graduan, pelajar, pusat kerjaya dan majikan yang disahkan.',
    q1: 'Apakah itu SaHARA?',
    a1: 'SaHARA (Sabah Hiring & Alignment for Ready Academics) ialah platform kerjaya percuma yang digunakan oleh pusat kerjaya universiti dan kolej di Sabah. Daripada mengisi borang berulang kali atau menghantar fail melalui WhatsApp, graduan dan pelajar hanya perlu mencipta satu profil supaya pegawai pusat kerjaya dapat memadankan mereka dengan majikan tempatan yang disahkan.',
    q2: 'Siapakah yang boleh mendaftar?',
    a2: 'Pelajar semasa, pelajar tahun akhir, graduan baharu STEM (sains, teknologi, kejuruteraan, matematik), graduan TVET (diploma dan sijil kemahiran SKM) serta alumni boleh mendaftar akaun Graduan/Pelajar percuma secara terus. Akaun pegawai pusat kerjaya dan majikan disediakan oleh pihak institusi.',
    q3: 'Adakah pendaftaran Graduan/Pelajar percuma?',
    a3: 'Ya. Mencipta, mengemas kini dan mencetak Profil Graduan/Pelajar serta resume anda di SaHARA adalah percuma sepenuhnya.',
    q4: 'Perlukah saya memuat naik MyKad?',
    a4: 'Tidak. SaHARA tidak pernah meminta nombor MyKad, gambar kad pengenalan atau alamat rumah anda. Anda juga boleh mendaftar walaupun masih menuntut, hanya mempunyai transkrip sementara atau masih menunggu konvokesyen.',
    q5: 'Bagaimanakah rujukan pusat kerjaya berfungsi?',
    a5: 'Rujukan bermaksud pusat kerjaya anda mengesyorkan profil anda secara terus kepada syarikat yang telah disahkan dan memerlukan kemahiran anda. Setiap kali rujukan dihantar untuk anda, ia akan dipaparkan di bahagian "Rujukan Saya" supaya anda boleh memantau setiap peringkat.',
    q6: 'Apakah maksud syarikat yang disahkan?',
    a6: 'Syarikat yang disahkan ialah majikan yang telah disemak oleh pusat kerjaya dan direkodkan dengan Surat Hasrat (LOI — rekod kerjasama rasmi bersama kolej atau universiti). Status disahkan menunjukkan semakan institusi telah selesai, namun tidak menjamin keadaan tempat kerja.',
    q7: 'Adakah pendaftaran menjamin pekerjaan?',
    a7: 'Tidak. Melengkapkan profil membantu pusat kerjaya mengenal pasti kemahiran anda dan mengesyorkan anda apabila peluang yang sesuai tersedia, tetapi ia tidak menjamin rujukan atau tawaran kerja. Kami menggalakkan anda menggunakan SaHARA bersama portal seperti JobStreet, MYFutureJobs, SabahJobs dan Hiredly.',
  },
  footer: {
    credit:
      'Dibangunkan oleh KiNaTECH (Kumpulan 4) · Universiti Malaysia Sabah · KT34302 Keusahawanan Teknologi',
  },
  social: {
    connectHeading: 'Hubungi Kami',
    connectSubtext: 'Saluran rasmi KiNaTECH · @sahara_kinatech',
    stayConnectedHeading: 'Kekal Berhubung dengan SaHARA',
    stayConnectedDesc:
      'Ikuti saluran rasmi kami untuk peluang kerjaya, pengumuman dan perkembangan terkini platform.',
    portalCompactDesc: 'Pengumuman rasmi dan perkembangan terkini SaHARA (@sahara_kinatech).',
    navAria: 'Saluran media sosial rasmi SaHARA',
    followTikTok: 'Ikuti SaHARA di TikTok (@sahara_kinatech)',
    followInstagram: 'Ikuti SaHARA di Instagram (@sahara_kinatech)',
    followWhatsApp: 'Ikuti Saluran WhatsApp rasmi SaHARA',
  },
  gradNav: {
    home: 'Papan Pemuka',
    homeShort: 'Utama',
    profile: 'Profil Saya',
    profileShort: 'Profil',
    status: 'Status Pekerjaan',
    statusShort: 'Status',
    referrals: 'Rujukan Saya',
    referralsShort: 'Rujukan',
    resume: 'Resume Saya',
    resumeShort: 'Resume',
    help: 'Bantuan & Tetapan',
    helpShort: 'Bantuan',
  },
  cedecNav: {
    overview: 'Ringkasan',
    overviewShort: 'Ringkasan',
    graduates: 'Graduan/Pelajar',
    graduatesShort: 'Direktori',
    companies: 'Syarikat yang Disahkan',
    companiesShort: 'Syarikat',
    referrals: 'Rujukan Kerjaya',
    referralsShort: 'Rujukan',
    requests: 'Permintaan Majikan',
    requestsShort: 'Permintaan',
    reports: 'Laporan',
    reportsShort: 'Laporan',
    help: 'Bantuan & Tetapan',
    helpShort: 'Tetapan',
    moreShort: 'Lagi',
    menuShort: 'Menu',
  },
  employerNav: {
    overview: 'Ringkasan',
    overviewShort: 'Ringkasan',
    referrals: 'Rujukan Calon',
    referralsShort: 'Rujukan',
    requests: 'Permintaan Bakat',
    requestsShort: 'Permintaan',
    phase2: 'Carian Bakat',
    phase2Short: 'Carian',
    company: 'Profil Syarikat',
    companyShort: 'Syarikat',
    help: 'Bantuan',
    helpShort: 'Bantuan',
    moreShort: 'Lagi',
    menuShort: 'Menu',
  },
  auth: {
    chooseRoleTitle: 'Bagaimana anda ingin menggunakan SaHARA?',
    chooseRoleSubtitle: 'Pilih peranan anda terlebih dahulu untuk melihat langkah seterusnya.',
    tryDemoTitle: 'Cuba SaHARA dengan Akaun Contoh',
    tryDemoSubtitle: 'Pilih mana-mana peranan di bawah untuk meneroka terus tanpa kata laluan.',
    modeTabAria: 'Pilih mod log masuk atau demo',
    tabAccount: 'Log Masuk / Daftar',
    tabDemo: 'Demo Interaktif',
    gradRoleLabel: 'Graduan/Pelajar',
    gradRoleDesc:
      'Bina profil profesional anda, terokai peluang kerjaya dan latihan industri, hasilkan resume dan berhubung dengan majikan.',
    officerRoleLabel: 'Saya Pegawai Pusat Kerjaya',
    officerRoleDesc:
      'Log masuk dengan akaun institusi untuk mengurus graduan dan pelajar, mengesahkan syarikat dan menghantar rujukan.',
    employerRoleLabel: 'Saya Majikan Industri',
    employerRoleDesc:
      'Log masuk dengan akaun rakan industri untuk menyemak rujukan dan berkongsi keperluan pengambilan masa hadapan.',
    demoBannerTitle: 'Mod Demo — Data Contoh Sahaja',
    demoBannerShort: 'Data contoh.',
    demoBannerDesc:
      'Anda sedang menerokai SaHARA menggunakan data contoh rekaan dalam memori sementara. Data mungkin ditetapkan semula dan tidak boleh digunakan untuk rekod peserta sebenar.',
    demoIntroBody:
      'Terokai dengan selamat menggunakan contoh rekaan pelajar, graduan, pegawai pusat kerjaya dan majikan di Sabah. Sebarang tindakan tidak menjejaskan rekod sebenar.',
    demoGradTitle: 'Terokai Demo Graduan/Pelajar',
    demoGradWho: 'Pelajar contoh: Aisyah (Kejuruteraan Perisian)',
    demoGradWhat:
      'Lihat cara graduan dan pelajar mengemas kini status pekerjaan, memantau rujukan dan mencetak resume.',
    demoOfficerTitle: 'Terokai Demo Pusat Kerjaya',
    demoOfficerWho: 'Pegawai contoh: Dr. Thara (UMS CEDeC)',
    demoOfficerWhat:
      'Cari dalam Direktori Graduan/Pelajar, semak syarikat menunggu pengesahan, hantar rujukan dan muat turun CSV.',
    demoEmployerTitle: 'Terokai Demo Majikan',
    demoEmployerWho: 'Rakan contoh: Kibing Solar Sabah',
    demoEmployerWhat:
      'Semak graduan dan pelajar yang dirujuk, kemas kini peringkat temu duga dan hantar permintaan bakat.',
    openingPortal: 'Membuka portal...',
    demoRegisterPrompt: 'Ingin mencuba mendaftar akaun graduan/pelajar anda sendiri dari awal?',
    step1Label: 'Langkah 1 daripada 2 · Pilih peranan anda',
    selectRoleHint: 'Klik salah satu daripada tiga kad peranan di atas untuk meneruskan.',
    step2Label: 'Langkah 2 daripada 2 · Teruskan',
    gradAccessTitle: 'Akses Graduan/Pelajar',
    officerSignInTitle: 'Log Masuk Pegawai Pusat Kerjaya',
    employerSignInTitle: 'Log Masuk Majikan Industri',
    newToSaharaTitle: 'Baharu menggunakan SaHARA?',
    newToSaharaBody:
      'Daftar Profil Graduan/Pelajar percuma anda dalam kira-kira 3 minit. Tiada muat naik MyKad atau transkrip rasmi diperlukan untuk bermula.',
    officerInfoDemo:
      'Akaun pegawai diwujudkan oleh pihak institusi bagi melindungi data graduan dan pelajar. Jika anda hanya ingin mencuba papan pemuka terlebih dahulu, tukar ke tab Demo Interaktif di atas.',
    officerInfoLive:
      'Akaun pegawai diwujudkan oleh pihak institusi bagi melindungi data graduan dan pelajar. Sila log masuk menggunakan kelayakan institusi anda di bawah.',
    employerInfoDemo:
      'Akaun majikan disediakan oleh pusat kerjaya selepas pendaftaran syarikat. Jika anda ingin meneroka cara sistem berfungsi terlebih dahulu, tukar ke tab Demo Interaktif di atas.',
    employerInfoLive:
      'Akaun majikan disediakan oleh pusat kerjaya selepas pendaftaran syarikat. Sila log masuk menggunakan kelayakan rakan industri anda di bawah.',
    alreadyRegistered: 'Sudah berdaftar? Log masuk dengan e-mel dan kata laluan anda:',
    emailLabel: 'Alamat e-mel',
    emailPlaceholder: 'nama@contoh.com',
    passwordLabel: 'Kata laluan',
    passwordPlaceholder: 'Masukkan kata laluan anda',
    showPasswordAria: 'Papar kata laluan',
    hidePasswordAria: 'Sembunyi kata laluan',
    signingIn: 'Sedang log masuk...',
    needHelpSigningIn: 'Perlukan bantuan log masuk?',
    recoveryTitle: 'Bantuan log masuk & kata laluan',
    recoveryBody:
      'Gunakan e-mel peribadi yang anda daftarkan. Jika anda seorang pegawai atau majikan dan tidak dapat mengakses akaun anda, hubungi pentadbir pusat kerjaya kampus anda.',
    justExploringPrompt: 'Sekadar meneroka? Cuba portal ini terus dengan data contoh:',
    persistentStorageNote:
      'Akaun sebenar disimpan dengan selamat dalam storan institusi kekal. Sesi demo dijalankan dalam ruang kerja terasing dengan data rekaan.',
    errInvalidEmail: 'Sila masukkan alamat e-mel yang sah.',
    errMissingPassword: 'Sila masukkan kata laluan anda untuk log masuk.',
    errSignInFailed: 'Tidak dapat log masuk buat masa ini. Sila cuba semula.',
    errDemoFailed: 'Tidak dapat membuka Mod Demo buat masa ini. Sila cuba semula.',
  },
  wizard: {
    exitShort: 'Keluar',
    exitFull: 'Keluar Pendaftaran',
    stepCounter: 'Langkah {step} daripada 5 · {label}',
    stepsAria: 'Langkah pendaftaran',
    stepAria: 'Langkah {num}: {label}',
    step1: 'Maklumat Asas',
    step2: 'Pendidikan',
    step3: 'Kemahiran & Pengalaman',
    step4: 'Pekerjaan & Keutamaan',
    step5: 'Semakan & Persetujuan',
    pageTitle: 'Pendaftaran Graduan/Pelajar',
    pageSubtitlePrefix: 'Mengambil masa kira-kira 2–3 minit. Hanya ruangan bertanda',
    pageSubtitleSuffix:
      'diperlukan sekarang—anda boleh menambah atau mengemas kini maklumat lain kemudian.',
    s1Title: '1. Maklumat Asas',
    s1Desc: 'Gunakan e-mel peribadi supaya anda kekal mempunyai akses ke SaHARA selepas bergraduat.',
    fullNameLabel: 'Nama Penuh',
    fullNamePlaceholder: 'cth., Nur Aisyah Binti Rahman',
    personalEmailLabel: 'E-mel Peribadi',
    personalEmailPlaceholder: 'cth., aisyah.kerjaya@gmail.com',
    createPasswordLabel: 'Cipta Kata Laluan',
    createPasswordPlaceholder: 'Sekurang-kurangnya 8 aksara dengan huruf dan nombor',
    createPasswordHint:
      'Gunakan sekurang-kurangnya 8 aksara dengan sekurang-kurangnya satu huruf dan satu nombor.',
    confirmPasswordLabel: 'Sahkan Kata Laluan',
    confirmPasswordPlaceholder: 'Masukkan semula kata laluan anda',
    passwordsMatch: 'Kata laluan sepadan.',
    showConfirmPasswordAria: 'Papar pengesahan kata laluan',
    hideConfirmPasswordAria: 'Sembunyikan pengesahan kata laluan',
    phoneLabel: 'Nombor Telefon',
    optionalTag: '(Pilihan)',
    phonePlaceholder: 'cth., 013-8824190',
    phoneHint:
      'Hanya digunakan oleh pusat kerjaya atau majikan yang disahkan serta dirujuk secara rasmi untuk mengatur temu duga.',
    privacyReminder:
      'Peringatan privasi: Jangan masukkan nombor MyKad atau alamat rumah anda. SaHARA tidak mengumpul gambar IC atau nombor kad pengenalan.',
    s2Title: '2. Pendidikan',
    s2Desc: 'Nyatakan kelayakan universiti, politeknik atau latihan vokasional anda.',
    stemTvetTerm: 'STEM & TVET',
    stemTvetExplain:
      'STEM merangkumi Sains, Teknologi, Kejuruteraan dan Matematik. TVET merangkumi Pendidikan dan Latihan Teknikal dan Vokasional seperti diploma dan sijil kemahiran SKM.',
    institutionLabel: 'Institusi',
    institutionPlaceholder: 'cth., Universiti Malaysia Sabah (UMS) atau Kolej Vokasional Sandakan 2',
    facultyLabel: 'Fakulti atau Jabatan',
    facultyPlaceholder: 'cth., Fakulti Komputeran dan Informatik',
    qualificationLabel: 'Tahap Kelayakan',
    selectQualification: 'Pilih tahap kelayakan',
    programmeLabel: 'Program atau Bidang Pengajian',
    programmePlaceholder: 'cth., Kejuruteraan Perisian atau Fizik Industri',
    gradYearLabel: 'Tahun Graduasi',
    selectYear: 'Pilih tahun',
    transcriptLabel: 'Status Transkrip',
    selectTranscript: 'Pilih status transkrip',
    transcriptHint:
      'Mempunyai transkrip sementara atau masih menunggu konvokesyen tidak menghalang anda daripada mendaftar di SaHARA.',
    s3Title: '3. Kemahiran & Pengalaman',
    s3Desc:
      'Tonjolkan kemahiran teknikal, teknik makmal, projek tahun akhir atau latihan industri supaya majikan memahami kebolehan anda sebagai pelajar atau graduan baharu.',
    disciplineExamplesLabel: 'Papar contoh kemahiran mengikut bidang',
    techSkillsLabel: 'Kemahiran Teknikal',
    techSkillsHelper:
      'Ketik mana-mana cadangan di bawah atau taip kemahiran anda sendiri dan tekan Enter. Hanya tambah kemahiran yang benar-benar anda gunakan.',
    fypHeading: 'Projek Tahun Akhir (Pilihan)',
    fypSkip: 'Langkau — tidak termasuk dalam program saya',
    fypTerm: 'Projek Tahun Akhir (FYP)',
    fypExplain:
      'Projek akademik atau praktikal utama yang disiapkan pada penghujung pengajian ijazah atau diploma. Ia menunjukkan cara anda menyelesaikan masalah sebenar.',
    fypTitleAria: 'Tajuk Projek Tahun Akhir',
    fypTitlePlaceholder: 'Tajuk projek (cth., Sistem Sensor Pengairan Pintar)',
    fypSummaryAria: 'Ringkasan Projek Tahun Akhir',
    fypSummaryPlaceholder: 'Dalam 1–2 ayat, terangkan apa yang anda bina, uji atau analisis.',
    internshipHeading: 'Latihan Industri (Pilihan)',
    internshipSkip: 'Langkau — belum menjalani latihan industri',
    internshipTerm: 'Latihan Industri (OJT)',
    internshipExplain:
      'Latihan praktikal di tempat kerja yang disempurnakan bersama syarikat, makmal atau bengkel semasa pengajian anda.',
    internshipOrgAria: 'Organisasi latihan industri',
    internshipOrgPlaceholder: 'Nama syarikat atau organisasi',
    internshipRoleAria: 'Peranan latihan industri',
    internshipRolePlaceholder: 'Peranan anda (cth., Pelatih Makmal)',
    internshipSummaryAria: 'Ringkasan latihan industri',
    internshipSummaryPlaceholder: 'Apakah tugasan praktikal yang anda jalankan?',
    extraSkillsToggle: 'Tambah kemahiran praktikal, kemahiran insaniah atau sijil (Pilihan)',
    addedCount: '{count} ditambah',
    practicalSkillsLabel: 'Kemahiran Praktikal',
    softSkillsLabel: 'Kemahiran Insaniah (Komunikasi, Kerja Berpasukan)',
    certsLabel: 'Sijil & Kad Keselamatan',
    certsHelper: 'Tambah kad keselamatan, tahap SKM atau sijil teknikal jika ada.',
    certsPlaceholder: 'cth., Kad Hijau CIDB, SKM Tahap 3',
    s4Title: '4. Pekerjaan & Keutamaan Kerjaya',
    s4Desc:
      'Pilih pilihan yang paling tepat menggambarkan situasi semasa anda. Biarkan kosong jika tidak pasti—anda boleh mengemas kininya pada bila-bila masa.',
    currentStatusLegend: 'Status Pekerjaan Semasa',
    preferredFieldLabel: 'Jenis Pekerjaan yang Diminati',
    preferredFieldPlaceholder: 'cth., Juruteknik Solar, Pembangun Perisian',
    preferredLocationLabel: 'Lokasi Pekerjaan Pilihan',
    selectLocation: 'Pilih lokasi',
    availabilityLabel: 'Bilakah Anda Boleh Mula?',
    selectAvailability: 'Pilih kesediaan mula bekerja',
    careerSummaryLabel: 'Ringkasan Kerjaya',
    careerSummaryGuidance:
      'Pilihan — ringkaskan fokus pengajian, kemahiran utama atau peluang kerjaya dan latihan industri yang anda sasarkan (sesuai untuk pelajar, graduan baharu dan alumni).',
    careerSummaryPlaceholder:
      'cth., Pelajar tahun akhir Kejuruteraan Perisian yang mahir dalam TypeScript dan SQL, mencari peluang latihan industri atau pembangun muda di Sabah.',
    charCount: '{count} / {max}',
    optionalPrefsToggle: 'Tambah butiran pilihan (pengalaman, jangkaan gaji, bahasa, portfolio)',
    experienceLabel: 'Pengalaman Kerja / Latihan',
    selectExperience: 'Pilih pengalaman',
    salaryLabel: 'Jangkaan Gaji Bulanan (RM)',
    salaryPlaceholder: 'cth., 2800',
    salaryHint: 'Biarkan kosong jika tidak pasti—ini tidak menjejaskan peluang anda.',
    languagesLabel: 'Bahasa yang Dikuasai',
    portfolioLabel: 'Pautan Portfolio atau LinkedIn',
    portfolioPlaceholder: 'https://linkedin.com/in/nama-anda atau https://github.com/nama-anda',
    s5Title: '5. Semakan & Persetujuan',
    s5Desc:
      'Semak maklumat anda di bawah. Anda boleh kembali ke mana-mana bahagian untuk membuat pembetulan sebelum selesai.',
    editBtn: 'Sunting',
    summaryNotSpecified: 'Tidak dinyatakan',
    summaryYearNotSet: 'Tahun belum ditetapkan',
    summaryNoneAdded: 'Belum ditambah',
    summaryMarkedNa: 'Ditanda tidak berkenaan',
    summaryNotAdded: 'Belum ditambah',
    summaryNotSelected: 'Belum dipilih',
    summaryNotSet: 'Belum ditetapkan',
    summaryTechSkills: 'Kemahiran Teknikal:',
    summaryProject: 'Projek Tahun Akhir:',
    summaryInternship: 'Latihan Industri:',
    summaryStatus: 'Status:',
    summaryLocation: 'Lokasi:',
    summaryAvailability: 'Kesediaan:',
    summaryCareerSummary: 'Ringkasan Kerjaya:',
    summaryInConnector: 'dalam',
    dataUseHeading: 'Cara maklumat anda digunakan di SaHARA',
    dataUseCollectTitle: 'Maklumat yang dikumpul:',
    dataUseCollectBody:
      'Pendidikan, kemahiran, projek, status pekerjaan dan maklumat perhubungan yang anda pilih untuk dikongsi. Tiada nombor MyKad atau gambar IC.',
    dataUseAccessTitle: 'Siapa yang boleh mengaksesnya:',
    dataUseAccessBody:
      'Pegawai pusat kerjaya yang diberi kuasa untuk mengurus rekod bakat graduan dan pelajar serta rujukan.',
    dataUseEmployerTitle: 'Apa yang diterima oleh majikan:',
    dataUseEmployerBody:
      'Hanya syarikat yang disahkan dan dirujuk secara rasmi oleh pusat kerjaya menerima maklumat perhubungan anda.',
    consent1Title: '1. Kebenaran asas untuk mencipta profil saya (Wajib):',
    consent1Body:
      'Saya bersetuju untuk menyimpan profil saya di SaHARA supaya pusat kerjaya universiti atau kolej dapat menyokong pencarian kerja saya dan mengesyorkan saya kepada syarikat yang disahkan.',
    consent2Title:
      '2. Kebenaran pilihan untuk rakan majikan melihat pratonton kemahiran saya (Dimatikan secara lalai):',
    consent2Body:
      'Benarkan syarikat yang disahkan melayari kemahiran dan kelayakan saya tanpa melihat e-mel atau nombor telefon saya. Anda boleh menukar tetapan ini pada bila-bila masa.',
    previousBtn: 'Sebelumnya',
    saveDraftBtn: 'Simpan Draf',
    continueBtn: 'Teruskan',
    creatingProfile: 'Mencipta profil...',
    completeProfileBtn: 'Lengkapkan Profil Saya',
    draftSavedMsg:
      'Draf disimpan dalam pelayar ini (kata laluan anda tidak pernah disimpan dalam storan pelayar).',
    draftSaveErr: 'Tidak dapat menyimpan draf dalam pelayar ini.',
    leaveTitle: 'Keluar daripada pendaftaran?',
    leaveDesc:
      'Anda mempunyai perubahan yang belum disimpan. Anda boleh menyimpan draf terlebih dahulu (kata laluan tidak disimpan) atau keluar tanpa menyimpan.',
    leaveConfirm: 'Keluar Tanpa Simpan',
    leaveCancel: 'Kekal di Sini',
    doneTitle: 'Profil SaHARA anda telah sedia.',
    doneBody:
      'Selamat datang, {name}. Anda boleh mengemas kini kemahiran, mengesahkan status pekerjaan, melihat rujukan daripada pusat kerjaya atau mencetak resume anda pada bila-bila masa.',
    doneCta: 'Ke Papan Pemuka Saya',
    errName: 'Sila masukkan nama penuh anda.',
    errEmailRequired: 'Sila masukkan alamat e-mel peribadi anda.',
    errEmail: 'Sila masukkan alamat e-mel peribadi yang sah.',
    errPasswordRequired: 'Sila cipta kata laluan.',
    errPassword:
      'Sila cipta kata laluan sekurang-kurangnya 8 aksara yang mengandungi huruf dan nombor.',
    errConfirmPasswordRequired: 'Sila sahkan kata laluan anda.',
    errPasswordMismatch: 'Kata laluan tidak sepadan.',
    errInstitution: 'Sila masukkan nama universiti, politeknik atau kolej anda.',
    errQualification: 'Sila pilih tahap kelayakan anda.',
    errProgramme: 'Sila masukkan program atau bidang pengajian anda.',
    errGradYear: 'Sila pilih tahun graduasi atau jangkaan tahun graduasi anda.',
    errGradYearRange: 'Sila pilih tahun graduasi yang sah antara 1980 hingga 2035.',
    errExpectedSalary:
      'Sila masukkan jangkaan gaji bulanan dalam nombor bulat antara RM 0 hingga RM 1,000,000.',
    errPortfolio: 'Sila masukkan alamat web portfolio yang sah.',
    errMaxLength: 'Sila pastikan ruangan ini tidak melebihi {max} aksara.',
    errConsent:
      'Sila semak dan bersetuju dengan cara maklumat anda digunakan sebelum melengkapkan pendaftaran.',
    errSaveProfile: 'Profil anda tidak dapat disimpan buat masa ini. Sila cuba semula.',
    errMyKad: 'Sila padam sebarang nombor MyKad atau kad pengenalan.',
  },
  gradPortal: {
    portalLabel: 'Portal Graduan/Pelajar',
    navAria: 'Navigasi Portal Graduan/Pelajar',
    mobileNavAria: 'Navigasi mudah alih Graduan/Pelajar',
    loadingLabel: 'Memuatkan Profil Graduan/Pelajar dan rujukan anda...',
    loadError: 'Tidak dapat memuatkan Papan Pemuka Graduan/Pelajar anda. Sila cuba semula.',
    dashboardKicker: 'Papan Pemuka Graduan/Pelajar',
    welcomeHeading: 'Selamat datang, {name}! Mari lengkapkan profil kerjaya anda.',
    completeProfileBtn: 'Lengkapkan Profil Saya',
    updateStatusBtn: 'Kemas Kini Status Pekerjaan',
    guideTitle: 'Baharu di sini? Cara SaHARA membantu anda dalam 3 langkah',
    guideHideAria: 'Sembunyikan panduan permulaan',
    guideStep1Title: '1. Bina profil anda',
    guideStep1Body:
      'Tambah kursus, kemahiran dan projek sekali sahaja. Ia menjana resume sedia cetak secara automatik.',
    guideStep2Title: '2. Kemas kini status pekerjaan',
    guideStep2Body:
      'Maklumkan pusat kerjaya sama ada anda sedang mencari pekerjaan, sudah bekerja atau melanjutkan pengajian.',
    guideStep3Title: '3. Terima rujukan',
    guideStep3Body:
      'Pegawai mengesyorkan anda terus kepada majikan Sabah yang disahkan dan perkembangan temu duga dipantau di sini.',
    takeTourBtn: 'Ikuti Panduan Ringkas 1 Minit',
    hideGuideBtn: 'Faham, sembunyikan panduan',
    kpiCompletion: 'Kelengkapan Profil',
    kpiEmployment: 'Status Pekerjaan',
    kpiUpdatedPrefix: 'Dikemas kini: {date}',
    kpiActiveReferrals: 'Rujukan Aktif',
    kpiViewReferrals: 'Lihat Rujukan →',
    kpiLatestUpdate: 'Kemas Kini Terkini',
    kpiResumeReady: 'Resume sedia dicetak',
    checklistTitle: 'Senarai Semak Permulaan',
    checklistSubtitle:
      'Ketik mana-mana langkah belum selesai di bawah untuk terus ke bahagian tersebut.',
    checklistReview: 'Semak',
    checklistUpdate: 'Kemas Kini →',
    nextActionKicker: 'Tindakan Seterusnya yang Disyorkan',
    nextActionDoneTitle: 'Profil anda sudah lengkap dan dikemas kini',
    nextActionTodoBody:
      'Melengkapkan setiap bahagian membantu pusat kerjaya memadankan kemahiran, projek dan kesediaan anda dengan syarikat yang disahkan.',
    nextActionDoneBody:
      'Pastikan status pekerjaan anda sentiasa dikemas kini apabila situasi kerjaya berubah, atau buka Resume Saya untuk memuat turun salinan kemas.',
    nextActionGoTo: 'Pergi ke: {label}',
    previewResumeBtn: 'Pratonton Resume Saya',
    profileKicker: 'Profil Saya',
    profileTitle: 'Profil Kerjaya Saya',
    profileSubtitle:
      'Sunting satu bahagian ringkas pada satu masa. Semua yang disimpan di sini akan mengemas kini resume anda secara automatik.',
    saving: 'Menyimpan...',
    saveProfileBtn: 'Simpan Perubahan',
    profileSectionsAria: 'Bahagian profil',
    sec1Tab: '1. Asas & Pendidikan',
    sec2Tab: '2. Kemahiran',
    sec3Tab: '3. Projek & Latihan Industri',
    sec4Tab: '4. Keutamaan',
    unsavedBannerPrefix: 'Anda mempunyai perubahan yang belum disimpan. Sila klik',
    profileSavedMsg: 'Perubahan profil anda telah disimpan.',
    profileSaveErr: 'Profil anda tidak dapat disimpan buat masa ini. Sila cuba semula.',
    sec1Heading: '1. Maklumat Asas & Pendidikan',
    phoneOptional: 'Nombor Telefon (Pilihan)',
    facultySlash: 'Fakulti / Jabatan',
    programmeSlash: 'Program / Bidang Pengajian',
    careerSummaryLabel: 'Ringkasan Kerjaya Ringkas (Dipaparkan pada resume anda)',
    careerSummaryGuidance:
      'Ringkaskan latar belakang pengajian, kekuatan praktikal serta sasaran kerjaya atau latihan industri anda (maksimum 1,000 aksara).',
    careerSummaryPlaceholder:
      'Dua atau tiga ayat yang menerangkan fokus pengajian anda dan jenis peranan atau latihan industri yang anda sasarkan.',
    legacyValueTag: 'Nilai simpanan semasa',
    legacySummaryNotice:
      'Ringkasan simpanan anda melebihi 1,000 aksara. Ia akan kekal terpelihara bagi kemas kini lain; jika anda menyuntingnya, sila ringkaskan kepada 1,000 aksara atau kurang.',
    sec2Heading: '2. Kemahiran & Sijil',
    sec2Hint: 'Ketik cadangan di bawah atau taip kemahiran dan tekan Enter.',
    disciplineExamplesAria: 'Pilih bidang untuk contoh kemahiran',
    examplesPrefix: 'Contoh: {discipline}',
    softSkillsLabel: 'Kemahiran Insaniah',
    certificationsLabel: 'Pensijilan & Sijil',
    certificationsPlaceholder: 'Tambah nama sijil',
    sec3Heading: '3. Projek & Pengalaman Latihan Industri',
    fypCapstoneTitle: 'Projek Tahun Akhir / Capstone',
    notApplicable: 'Tidak berkenaan',
    projectTitleAria: 'Tajuk projek',
    projectTitlePlaceholder: 'Tajuk projek',
    projectDescAria: 'Huraian projek',
    projectDescPlaceholder:
      'Apakah masalah yang diselesaikan oleh projek anda dan apakah alat yang digunakan?',
    internshipOjtTitle: 'Latihan Industri (OJT)',
    internshipCompanyAria: 'Syarikat latihan industri',
    internshipOrgPlaceholder: 'Nama organisasi',
    internshipRoleAria: 'Peranan latihan industri',
    internshipRolePlaceholder: 'Nama jawatan / peranan',
    internshipSummaryAria: 'Ringkasan latihan industri',
    internshipSummaryPlaceholder: 'Tugasan utama dan kemahiran praktikal yang diaplikasikan',
    sec4Heading: '4. Keutamaan Pekerjaan',
    preferredCareerField: 'Bidang Kerjaya Pilihan',
    selectPreferredLocation: 'Pilih lokasi pilihan',
    availabilityLabel: 'Kesediaan Mula Bekerja',
    experienceLabel: 'Pengalaman Kerja / Latihan',
    salaryOptionalLabel: 'Jangkaan Gaji Bulanan (RM, Pilihan)',
    salaryHint: 'Biarkan kosong jika tidak pasti—ini tidak menjejaskan peluang anda.',
    portfolioOptionalLabel: 'Pautan Portfolio atau LinkedIn (Pilihan)',
    nextSectionBtn: 'Bahagian Seterusnya →',
    previewResumeArrow: 'Pratonton Resume Saya →',
    statusKicker: 'Status Pekerjaan',
    statusTitle: 'Bagaimanakah perkembangan kerjaya anda?',
    statusSubtitle:
      'Kemas kini maklumat untuk pusat kerjaya dalam beberapa saat. Bekerja sendiri, kerja bebas, kerja gig dan perniagaan keluarga turut diiktiraf sebagai pekerjaan.',
    lastConfirmedUpdate: 'Kemas kini terakhir disahkan:',
    statusRadioAria: 'Status pekerjaan semasa',
    updatingStatus: 'Mengemas kini...',
    updateStatusSubmit: 'Simpan Perubahan',
    statusPickErr: 'Sila pilih pilihan yang paling tepat menggambarkan status pekerjaan semasa anda.',
    statusSavedMsg: 'Status pekerjaan anda telah dikemas kini.',
    statusSaveErr: 'Status pekerjaan anda tidak dapat disimpan. Sila cuba semula.',
    referralsKicker: 'Rujukan Saya',
    referralsTitle: 'Peti Masuk Rujukan Pusat Kerjaya',
    referralsSubtitle:
      'Rujukan bermaksud pusat kerjaya universiti atau kolej anda mengesyorkan anda secara terus kepada syarikat yang disahkan. Pendaftaran tidak menjamin rujukan atau tawaran kerja.',
    referralsEmptyTitle: 'Belum ada rujukan lagi.',
    referralsEmptyDesc:
      'Belum ada rujukan lagi. Lengkapkan profil anda untuk membantu pusat kerjaya memahami kemahiran anda.',
    referredOn: 'Dirujuk pada {date}',
    referredBy: 'Oleh {name}',
    careerCentreNotes: 'Nota Pusat Kerjaya',
    noNotesRecorded: 'Tiada nota tambahan direkodkan.',
    nextActionLabel: 'Tindakan Seterusnya',
    adviceReferred:
      'Profil anda telah dihantar. Pastikan telefon dan e-mel anda mudah dihubungi sekiranya majikan menjemput anda untuk temu duga.',
    adviceInterview:
      'Bersedia untuk menerangkan kemahiran teknikal, projek tahun akhir dan tarikh kesediaan anda.',
    adviceGeneral: 'Pastikan profil dan resume anda sentiasa dikemas kini.',
    resumeKicker: 'Resume Saya',
    resumeTitle: 'Resume Graduan/Pelajar Boleh Guna Semula',
    resumeTipPrefix: 'Dijana terus daripada profil simpanan anda. Tip: ketik',
    resumeTipMid: ', kemudian pilih “Save as PDF” / “Simpan sebagai PDF” sebagai pencetak anda.',
    editProfileBtn: 'Sunting Profil Saya',
    printResumeBtn: 'Cetak / Simpan sebagai PDF',
    resumeSummaryHeading: 'Ringkasan Profesional',
    resumeEducationHeading: 'Pendidikan',
    resumeInstitutionFallback: 'Institusi tidak dinyatakan',
    resumeCohort: 'Kohort {year}',
    resumeTranscriptPrefix: 'Transkrip:',
    resumeSkillsHeading: 'Kemahiran Teknikal & Praktikal',
    resumeLanguagesHeading: 'Bahasa',
    resumeTechnicalLabel: 'Kemahiran Teknikal:',
    resumePracticalLabel: 'Kemahiran Praktikal:',
    resumeSoftLabel: 'Kemahiran Insaniah:',
    resumeLanguagesLabel: 'Bahasa:',
    resumeFypHeading: 'Projek Tahun Akhir',
    resumeInternshipHeading: 'Latihan Industri',
    resumeCertsHeading: 'Kelayakan & Pensijilan Berkaitan',
    helpKicker: 'Bantuan & Tetapan',
    helpTitle: 'Tetapan Privasi & Sokongan',
    sharingEnabledMsg:
      'Pratonton majikan bertopeng diaktifkan. E-mel dan nombor telefon anda kekal tersembunyi sehingga rujukan pusat kerjaya dibuat.',
    sharingDisabledMsg:
      'Pratonton majikan bertopeng dimatikan. Hanya pusat kerjaya anda boleh melihat profil anda.',
    sharingErrMsg: 'Tidak dapat mengemas kini tetapan perkongsian anda.',
    sharingCardTitle: 'Tetapan Perkongsian Pratonton Majikan',
    sharingCardBody:
      'Pilih sama ada syarikat yang disahkan dalam Carian Bakat boleh melihat kemahiran dan kelayakan anda dengan e-mel serta nombor telefon disembunyikan. Walaupun dimatikan, pusat kerjaya anda masih boleh mengurus rekod anda dan menghantar rujukan rasmi.',
    sharingResumeDistinction:
      'Nota: Tetapan ini mengawal pratonton bertopeng Carian Bakat secara pilihan sahaja. Perkongsian resume khusus untuk rujukan atau iklan jawatan sentiasa disemak dan diluluskan secara berasingan bagi setiap peluang serta boleh ditarik balik pada bila-bila masa.',
    sharingCheckboxLabel: 'Benarkan pratonton bertopeng dalam Carian Bakat Majikan (pilihan)',
    referralsConsentTitle: 'Urus Privasi & Kebenaran Perkongsian',
    referralsConsentPreviewExplain:
      'Persetujuan pratonton majikan (di Bantuan & Tetapan): pratonton bertopeng pilihan dalam Carian Bakat Majikan, tidak pernah diaktifkan secara automatik.',
    referralsConsentResumeExplain:
      'Kebenaran berkongsi resume khusus (dalam setiap rujukan atau permohonan di bawah): anda menyemak resume tepat terlebih dahulu, meluluskan perkongsian bagi setiap peluang dan boleh menarik balik akses masa hadapan pada bila-bila masa.',
    referralsConsentBtn: 'Buka Tetapan Privasi di Bantuan & Tetapan',
    backToReferralsBtn: 'Kembali ke Rujukan Saya',
    guidedHelpTitle: 'Panduan & Bantuan',
    guidedHelpBody: 'Perlukan ulang kaji ringkas tentang cara menggunakan Portal Graduan/Pelajar?',
    replayTourBtn: 'Ulang Panduan Ringkas',
    glossaryTitle: 'Glosari Bahasa Mudah',
    glossaryLoiTerm: 'Surat Hasrat (LOI)',
    glossaryLoiExplain:
      'Rekod kerjasama rasmi institusi yang mengesahkan pusat kerjaya telah menyemak rakan majikan sebelum menghantar rujukan pelajar atau graduan.',
    glossaryFypTerm: 'Projek Tahun Akhir (FYP) & Latihan Industri (OJT)',
    glossaryFypExplain:
      'Projek Tahun Akhir (FYP) dan Latihan Industri (OJT) membuktikan kebolehan praktikal dan teknikal anda kepada majikan apabila memulakan kerjaya.',
    activeCountAria: '{count} aktif',
  },
  cedecPortal: {
    portalLabel: 'Portal Pusat Kerjaya',
    navAria: 'Navigasi pusat kerjaya',
    mobileNavAria: 'Navigasi mudah alih pusat kerjaya',
    mobileMoreAria: 'Navigasi tambahan pusat kerjaya',
    openMoreAria: 'Buka pilihan portal lain',
    loadingLabel: 'Memuatkan rekod graduan/pelajar institusi dan analitik...',
    loadError: 'Tidak dapat memuatkan rekod pusat kerjaya. Sila cuba semula.',
    overviewKickerDemo: 'Ringkasan Pusat Kerjaya · Data Contoh',
    overviewKickerLive: 'Ringkasan Pusat Kerjaya · Rekod Institusi',
    welcomeBack: 'Selamat kembali, {name}',
    btnFindGraduates: 'Cari Graduan/Pelajar yang Sesuai',
    btnReviewCompanies: 'Semak Syarikat',
    btnCreateReferral: 'Cipta Rujukan',
    btnDownloadReport: 'Muat Turun Laporan',
    guideTitle: 'Mula pantas · Cara SaHARA menggantikan hamparan data yang berselerak',
    guideHideAria: 'Sembunyikan panduan ringkas pegawai',
    guide1Title: '1. Tapis graduan & pelajar dengan mudah',
    guide1Body:
      'Buka Direktori Graduan/Pelajar untuk mencari mengikut kursus, tahun atau kemahiran dalam paparan kad atau jadual.',
    guide2Title: '2. Sahkan majikan sekali sahaja',
    guide2Body:
      'Rekodkan semakan latar belakang dan Surat Hasrat (LOI) syarikat di bawah Syarikat yang Disahkan sebelum membuat rujukan.',
    guide3Title: '3. Hantar rujukan & muat turun laporan',
    guide3Body:
      'Syorkan graduan dan pelajar yang bersedia dalam 3 langkah, atau muat turun fail CSV sedia Excel di bawah Laporan.',
    kpiTotalGrads: 'Jumlah Profil Graduan',
    kpiSeeking: 'Sedang Mencari Pekerjaan',
    kpiActiveReferrals: 'Rujukan Aktif',
    kpiAwaitingReview: 'Syarikat Menunggu Semakan',
    attentionTitle: 'Perkara yang Memerlukan Perhatian Hari Ini',
    attentionSubtitle: 'Ketik mana-mana item di bawah untuk terus ke senarai berkaitan.',
    taskPendingCompanies: 'Sahkan syarikat menunggu semakan (semakan LOI)',
    taskOutdatedProfiles: 'Semak profil graduan/pelajar yang belum lengkap atau perlu dikemas kini',
    taskEmployerRequests: 'Semak permintaan pengambilan majikan yang diterima',
    taskActiveReferrals: 'Buat susulan ke atas rujukan aktif',
    statusSummaryTitle: 'Ringkasan Status Pekerjaan & Kerja Gig',
    statusSummarySubtitle: 'Dikira daripada {count} profil graduan yang direkodkan',
    showDetailsLabel:
      'Papar pecahan terperinci status pekerjaan, kohort (2024–2027) & kelayakan',
    hideDetailsLabel: 'Sembunyikan pecahan terperinci status pekerjaan, kohort & kelayakan',
    kpiInField: 'Bekerja dalam Bidang Pengajian',
    kpiOutsideField: 'Bekerja di Luar Bidang Pengajian',
    kpiSelfEmployedGig: 'Bekerja Sendiri & Kerja Gig',
    kpiNeedsUpdate: 'Profil Perlu Dikemas Kini',
    cohortHeading: 'Pecahan Tahun Graduasi (2024–2027)',
    thYear: 'Tahun',
    thTotal: 'Jumlah',
    thEmployed: 'Bekerja',
    thSeeking: 'Mencari Kerja',
    qualHeading: 'Pecahan Tahap Kelayakan',
    gradDbKicker: 'Direktori Graduan/Pelajar',
    gradDbTitle: 'Direktori Graduan/Pelajar (Menggantikan Hamparan Data Berselerak)',
    gradDbSubtitlePrefix: 'Tapis mengikut program, tahun graduasi, status atau kemahiran—kemudian klik',
    gradDbSubtitleSuffix: 'untuk mengesyorkan graduan atau pelajar kepada syarikat yang disahkan.',
    referWord: 'Rujuk',
    searchAria: 'Cari graduan dan pelajar mengikut nama, program atau kemahiran',
    searchPlaceholder: 'Cari nama, program, kemahiran atau FYP...',
    filterYearAria: 'Tapis mengikut tahun graduasi',
    allYears: 'Semua Tahun',
    cohortYear: 'Kohort {year}',
    filterStatusAria: 'Tapis mengikut status pekerjaan',
    allStatuses: 'Semua Status Pekerjaan',
    moreFiltersBtn: 'Tapis',
    filterInstAria: 'Tapis mengikut institusi',
    filterInstPlaceholder: 'Institusi (cth., UMS)',
    filterProgAria: 'Tapis mengikut program',
    filterProgPlaceholder: 'Program (cth., Fizik)',
    filterQualAria: 'Tapis mengikut kelayakan',
    allQualifications: 'Semua Kelayakan',
    filterSkillAria: 'Tapis mengikut kemahiran teknikal',
    filterSkillPlaceholder: 'Kemahiran (cth., Python, PLC)',
    filterLocAria: 'Tapis mengikut lokasi pilihan',
    allLocations: 'Semua Lokasi',
    filterAvailAria: 'Tapis mengikut kesediaan bekerja',
    anyAvailability: 'Sebarang Kesediaan',
    showingGraduates: 'Memaparkan {shown} daripada {total} graduan/pelajar',
    displayViewAria: 'Paparan direktori',
    viewTable: 'Jadual',
    viewCards: 'Kad',
    sortAria: 'Susun graduan dan pelajar',
    sortUpdated: 'Susun: Terkini Dikemas Kini',
    sortName: 'Susun: Nama (A–Z)',
    sortCompletion: 'Susun: Kelengkapan Tertinggi',
    emptyGradsTitle: 'Tiada graduan atau pelajar yang sepadan ditemui',
    emptyGradsDesc:
      'Cuba luaskan kata carian anda atau kosongkan salah satu penapis yang aktif.',
    thGraduate: 'Graduan/Pelajar',
    thProgrammeYear: 'Program & Tahun',
    thEmploymentStatus: 'Status Pekerjaan',
    thKeySkills: 'Kemahiran Utama',
    thProfile: 'Profil',
    thActions: 'Tindakan',
    yearPrefix: 'Tahun {year}',
    tbd: 'Belum Ditetapkan',
    anyLocation: 'Mana-mana lokasi',
    noneListed: 'Tiada disenaraikan',
    noTechSkillsYet: 'Tiada kemahiran teknikal disenaraikan lagi',
    programmeNotSpecified: 'Program tidak dinyatakan',
    yearTbd: 'Tahun belum ditetapkan',
    skillsLabel: 'Kemahiran:',
    updatedPrefix: 'Dikemas kini {date}',
    btnView: 'Lihat',
    btnViewProfile: 'Lihat Profil',
    btnRefer: 'Rujuk',
    companiesKicker: 'Syarikat yang Disahkan & Daftar LOI',
    companiesTitle: 'Syarikat yang Disahkan (Diluluskan untuk Rujukan)',
    addEmployerBtn: 'Tambah Majikan untuk Semakan',
    loiTermTitle: 'Surat Hasrat (LOI) & Keselamatan Pelajar',
    loiTermExplain:
      'Surat Hasrat (LOI) ialah dokumen kerjasama rasmi antara institusi anda dengan majikan. Hanya syarikat yang mempunyai rekod semakan latar belakang dan rujukan LOI sah boleh menerima rujukan. Status disahkan merekodkan bahawa institusi telah menyelesaikan semakannya, namun tidak menjamin keselamatan tempat kerja.',
    addCompanyTitle: 'Daftar Syarikat Baharu (Bermula sebagai Menunggu Semakan)',
    phCompanyName: 'Nama syarikat *',
    phIndustrySector: 'Sektor industri *',
    phCompanyLocation: 'Lokasi (cth., Sandakan) *',
    phContactPerson: 'Pegawai HR / Orang hubungan *',
    phContactEmail: 'E-mel perhubungan *',
    phContactPhone: 'Telefon perhubungan (pilihan)',
    savePendingBtn: 'Simpan sebagai Menunggu Semakan',
    companyAddedMsg:
      'Syarikat ditambah di bawah Menunggu Semakan. Lengkapkan semakan latar belakang dan LOI sebelum membuat rujukan.',
    companyAddErr: 'Tidak dapat menambah rekod syarikat.',
    errCompanyName: 'Sila masukkan nama syarikat (sekurang-kurangnya 2 aksara).',
    errIndustrySector: 'Sila masukkan sektor industri (sekurang-kurangnya 2 aksara).',
    errCompanyLocation: 'Sila masukkan lokasi syarikat (sekurang-kurangnya 2 aksara).',
    errContactPerson: 'Sila masukkan nama pegawai HR atau orang hubungan.',
    errContactEmail: 'Sila masukkan alamat e-mel perhubungan yang sah.',
    companyTabsAria: 'Kategori pengesahan syarikat',
    tabVerified: 'Disahkan ({count})',
    tabPending: 'Menunggu Semakan ({count})',
    tabRevoked: 'Tidak Diluluskan / Dibatalkan ({count})',
    emptyCompaniesTitle: 'Tiada syarikat dalam kategori {category}',
    emptyCompaniesDesc:
      'Syarikat akan dipaparkan di sini setelah didaftarkan atau disemak oleh pegawai pusat kerjaya.',
    reviewCompanyBtn: 'Semak Syarikat',
    contactLabel: 'Perhubungan:',
    reviewedByLabel: 'Disemak oleh:',
    awaitingReview: 'Menunggu semakan pegawai',
    reviewDateLabel: 'Tarikh semakan:',
    pendingBlockedNote:
      'Rujukan disekat sehingga pegawai pusat kerjaya melengkapkan semakan latar belakang dan merekodkan rujukan Surat Hasrat (LOI) yang sah.',
    revocationReasonLabel: 'Sebab pembatalan:',
    referralsKicker: 'Rujukan Graduan/Pelajar',
    referralsTitle: 'Hantar Rujukan Graduan/Pelajar yang Disahkan',
    refStepHeading: 'Langkah {step} daripada 3: {title}',
    refStep1: 'Pilih Graduan/Pelajar',
    refStep2: 'Pilih Syarikat yang Disahkan & Jawatan',
    refStep3: 'Semak Maklumat Perkongsian & Hantar',
    refOnlyApprovedNote: 'Hanya syarikat yang disahkan boleh menerima rujukan',
    refChooseGradLabel: 'Langkah 1: Pilih graduan atau pelajar untuk disyorkan',
    refSelectGradOption: 'Pilih seorang graduan/pelajar...',
    refUnconfirmed: 'Belum disahkan',
    refPickCompanyLabel: '2A. Pilih syarikat yang disahkan untuk {name}',
    thisGraduate: 'calon ini',
    refCompanyLocked:
      'Dikunci: Sahkan syarikat ini dengan Surat Hasrat (LOI) di bawah Syarikat yang Disahkan terlebih dahulu.',
    refRoleLabel: '2B. Jawatan yang Disyorkan',
    refRolePlaceholder: 'cth., Juruteknik Kawalan Kualiti Muda',
    refNotesLabel: 'Sebab anda mengesyorkan calon ini (Pilihan)',
    refNotesPlaceholder: 'Nyatakan kemahiran relevan, projek tahun akhir atau tarikh mula.',
    refReviewHeading: 'Semak & Sahkan Rujukan',
    refReviewGrad: 'Graduan/Pelajar:',
    refReviewCompany: 'Syarikat yang Disahkan:',
    refReviewRole: 'Jawatan Disyorkan:',
    refReviewNotes: 'Nota:',
    refReviewDisclaimer:
      'Mengklik Hantar Rujukan akan berkongsi profil dan maklumat perhubungan calon ini dengan {company} serta mengemas kini kedua-dua portal serta-merta.',
    refErrChooseGrad: 'Sila pilih seorang graduan atau pelajar terlebih dahulu.',
    refErrChooseCompany: 'Sila pilih syarikat yang disahkan.',
    refErrEnterRole: 'Sila masukkan jawatan yang disyorkan.',
    refSending: 'Menghantar...',
    refSendBtn: 'Hantar Rujukan',
    refSentBanner: 'Rujukan dihantar: {graduate} telah dirujuk kepada {company} bagi jawatan {position}.',
    refSendErr: 'Tidak dapat menghantar rujukan.',
    refStatusUpdatedBanner: 'Status rujukan dikemas kini kepada {status}.',
    refStatusUpdateErr: 'Tidak dapat mengemas kini status rujukan.',
    refHistoryTitle: 'Sejarah Rujukan ({count})',
    refHistoryHint: 'Menukar mana-mana status dalam senarai di bawah akan disimpan secara automatik.',
    refEmptyTitle: 'Belum ada rujukan dihantar',
    refEmptyDesc:
      'Gunakan borang rujukan berpandu di atas untuk merujuk graduan atau pelajar bersedia kepada syarikat yang disahkan.',
    refReferredDate: 'Dirujuk {date}',
    refStatusAria: 'Kemas kini status bagi {name}',
    requestsKicker: 'Permintaan Majikan',
    requestsTitle: 'Permintaan Awal Pengambilan Tenaga Kerja',
    requestsSubtitle:
      'Majikan berkongsi keperluan pengambilan lebih awal supaya pasukan anda dapat mengenal pasti graduan dan pelajar yang sesuai sebelum tarikh akhir.',
    requestsEmptyTitle: 'Belum ada permintaan majikan',
    requestsEmptyDesc:
      'Permintaan bakat baharu yang dihantar oleh rakan majikan akan dipaparkan di sini.',
    candidateSingular: 'calon',
    candidatePlural: 'calon',
    intakeDateLabel: 'Kemasukan {date}',
    demandStatusAria: 'Kemas kini status bagi {title}',
    demandUpdatedBanner: 'Permintaan majikan dikemas kini kepada {status}.',
    demandUpdateErr: 'Tidak dapat mengemas kini status permintaan.',
    qualificationLabel: 'Kelayakan:',
    salaryRangeLabel: 'Julat Gaji:',
    languagesLabel: 'Bahasa:',
    searchMatchingGradsBtn: 'Cari Graduan/Pelajar Sepadan dalam Direktori →',
    reportsKicker: 'Laporan & Eksport',
    reportsTitle: 'Muat Turun Laporan (Hamparan CSV)',
    reportsSubtitle:
      'Tapis senarai di bawah, kemudian muat turun hamparan kemas yang dibuka terus dalam Microsoft Excel atau Google Sheets (e-mel pendua dibuang secara automatik). Nota: Fail ini mewakili rekod SaHARA—bukan penghantaran automatik KPT/SKPG.',
    allCohorts: 'Semua Kohort',
    filterProgExportPlaceholder: 'Tapis program...',
    exportReadyCount: '{count} rekod profil sedia untuk dieksport ke CSV',
    preparingCsv: 'Menyediakan CSV...',
    downloadCsvBtn: 'Muat Turun Laporan',
    csvDownloadedMsg: 'Laporan CSV institusi tanpa pendua telah dimuat turun.',
    csvExportErr: 'Tidak dapat mengeksport fail CSV.',
    thCohort: 'Kohort',
    thProgramme: 'Program',
    thQualification: 'Kelayakan',
    thStatusUpdated: 'Status Dikemas Kini',
    helpKicker: 'Bantuan & Tetapan',
    helpTitle: 'Panduan Pusat Kerjaya & Keutamaan',
    helpTourBody: 'Ulang panduan langkah demi langkah papan pemuka Pusat Kerjaya.',
    helpLanguageNote:
      'Gunakan pemilih bahasa EN | BM pada bar navigasi pada bila-bila masa untuk bertukar antara English dan Bahasa Melayu.',
    drawerCloseAria: 'Tutup profil graduan/pelajar',
    drawerTabOverview: 'Ringkasan',
    drawerTabEducation: 'Pendidikan',
    drawerTabSkills: 'Kemahiran & Projek',
    drawerTabStatus: 'Status',
    drawerTabReferrals: 'Rujukan',
    drawerEmail: 'E-mel:',
    drawerPhone: 'Telefon:',
    drawerNotProvided: 'Tidak disediakan',
    drawerPrefLoc: 'Lokasi Pilihan:',
    drawerAvail: 'Kesediaan:',
    drawerConsent: 'Persetujuan Pratonton Majikan:',
    drawerOptedIn: 'Dipilih masuk (bertopeng)',
    drawerOff: 'Dimatikan',
    drawerInst: 'Institusi:',
    drawerFaculty: 'Fakulti:',
    drawerTranscript: 'Status Transkrip:',
    drawerFypTitle: 'Projek Tahun Akhir',
    drawerInternshipTitle: 'Latihan Industri',
    drawerLastConfirmed: 'Terakhir disahkan: {date}',
    drawerPrefField: 'Bidang Kerjaya Pilihan:',
    drawerExpectedSalary: 'Jangkaan Gaji:',
    drawerNotDisclosed: 'Tidak didedahkan',
    drawerNoReferrals: 'Belum ada rujukan direkodkan untuk calon ini.',
    drawerCloseBtn: 'Tutup',
    drawerReferBtn: 'Rujuk Calon',
    modalChecklistKicker: 'Senarai Semak Pengesahan Syarikat',
    modalReviewTitle: 'Semak {company}',
    modalReviewSubtitle:
      'Lengkapkan semakan ini sebelum berkongsi profil graduan/pelajar dengan majikan ini.',
    modalCloseAria: 'Tutup dialog semakan syarikat',
    modalStep1Label: '1. Butiran syarikat:',
    modalStep2Title: '2. Semakan latar belakang disahkan:',
    modalStep2Body:
      'Saya mengesahkan pusat kerjaya kami telah melengkapkan semakan latar belakang institusi bagi majikan ini.',
    modalStep3Label: '3. Rujukan Surat Hasrat (LOI) atau Kerjasama Institusi Sah',
    modalLoiPlaceholder: 'cth., UMS-CEDeC-LOI-2026-024',
    modalLoiHint:
      'Masukkan nombor rujukan sebenar yang ditandatangani—SaHARA tidak pernah menjana kod LOI rekaan secara automatik.',
    modalOfficerLabel: 'Pegawai Pusat Kerjaya yang Menyemak',
    modalStep4Label: '4. Nota Keselamatan & Skop Institusi',
    modalNotesPlaceholder:
      'Rekodkan butiran pendaftaran yang disahkan dan skop peranan graduan/pelajar yang diluluskan.',
    modalRevokeToggle: 'Perlu menolak atau membatalkan pengesahan syarikat ini?',
    modalRevokeReasonLabel: 'Sebab penolakan atau pembatalan',
    modalRevokePlaceholder: 'cth., Surat Hasrat (LOI) tamat tempoh atau dokumen tidak lengkap',
    modalRevokeBtn: 'Tolak / Batalkan Syarikat',
    modalApproveBtn: 'Sahkan untuk Rujukan',
    revokeReasonErr: 'Sila masukkan sebab yang jelas sebelum membatalkan atau menolak pengesahan.',
    companyApprovedBanner: '{company} kini direkodkan sebagai Syarikat yang Disahkan ({loi}).',
    companyRevokedBanner:
      'Pengesahan dibatalkan bagi {company}. Rujukan kepada syarikat ini disekat.',
    companyUpdateErr: 'Tidak dapat mengemas kini status pengesahan syarikat.',
    confirmApproveTitle: 'Sahkan {company}?',
    confirmRevokeTitle: 'Batalkan pengesahan bagi {company}?',
    confirmApproveDesc:
      'Sahkan rekod pengesahan institusi di bawah rujukan LOI "{loi}". Ini membolehkan pegawai pusat kerjaya menghantar rujukan kepada majikan ini.',
    confirmRevokeDesc:
      'Pembatalan pengesahan akan menyekat rujukan baharu kepada syarikat ini serta-merta.',
    confirmApproveBtn: 'Sahkan Pengesahan',
    confirmRevokeBtn: 'Sahkan Pembatalan',
  },
  employerPortal: {
    portalLabel: 'Portal Majikan Industri',
    navAria: 'Navigasi portal majikan',
    mobileNavAria: 'Navigasi mudah alih majikan',
    mobileMoreAria: 'Navigasi tambahan majikan',
    openMenuAria: 'Buka menu dan tetapan',
    loadingLabel: 'Memuatkan rujukan rakan industri dan permintaan pengambilan...',
    loadError: 'Tidak dapat memuatkan rekod portal majikan. Sila cuba semula.',
    overviewKicker: 'Ringkasan Majikan',
    welcome: 'Selamat datang, {name}',
    btnReviewReferrals: 'Semak Rujukan',
    btnRequestTalent: 'Mohon Bakat Graduan/Pelajar',
    guideTitle: 'Cara pengambilan berfungsi di SaHARA dalam 2 langkah mudah',
    guideHideAria: 'Sembunyikan panduan majikan',
    guide1Title: '1. Semak graduan & pelajar yang dirujuk',
    guide1BodyPrefix: 'Buka',
    guide1BodySuffix:
      'untuk melihat calon yang disyorkan oleh pusat kerjaya dan kemas kini peringkat temu duga.',
    guide2Title: '2. Kongsi keperluan pengambilan lebih awal',
    guide2BodyPrefix: 'Hantar keperluan jawatan di bawah',
    guide2BodySuffix:
      'supaya pegawai dapat memadankan graduan dan pelajar STEM & TVET tempatan yang bersedia sebelum tarikh kemasukan anda.',
    kpiIncoming: 'Rujukan Bakat Diterima',
    kpiUnderReview: 'Calon Dalam Semakan',
    kpiInterviews: 'Temu Duga Dijadualkan',
    kpiActiveRequests: 'Permintaan Bakat Aktif',
    ctaBannerTitle: 'Merancang pengambilan baharu?',
    ctaBannerBody:
      'Kongsikan keperluan peranan teknikal anda lebih awal dengan pusat kerjaya supaya pegawai dapat memadankan graduan dan pelajar STEM serta TVET yang bersedia sebelum tarikh mula sasaran anda.',
    sendRequestBtn: 'Hantar Permintaan ke Pusat Kerjaya',
    referralsKicker: 'Rujukan Graduan/Pelajar',
    referralsTitle: 'Rujukan Rasmi untuk {company}',
    referralsSubtitle:
      'Hanya graduan dan pelajar yang disyorkan secara rasmi kepada syarikat anda dipaparkan di sini. Memilih status baharu dalam senarai akan disimpan secara automatik serta memaklumkan pusat kerjaya dan calon.',
    referralsEmptyTitle: 'Belum ada rujukan diterima',
    referralsEmptyDesc:
      'Hantar permintaan bakat untuk memaklumkan pusat kerjaya tentang kemahiran dan jawatan yang anda cari.',
    recommendedFor: 'Disyorkan untuk: {position}',
    cohortReferredMeta: '{qual} dalam {programme} · Kohort {year} · Dirujuk {date}',
    permittedContact: 'Maklumat Perhubungan Dibenarkan (Rujukan Rasmi)',
    recruitmentNoteLabel: 'Nota Pengambilan / Temu Duga',
    recruitmentNotePlaceholder: 'cth., Temu duga dijadualkan pada Khamis 10 pagi',
    updateProgressLabel: 'Kemas Kini Perkembangan Pengambilan',
    saveModeHint:
      'Menukar status akan disimpan serta-merta. Selepas menaip nota, klik Simpan Perubahan untuk menyimpannya.',
    noteUnsavedHint: 'Suntingan nota belum disimpan — klik Simpan Perubahan untuk menyimpan.',
    saveNoteBtn: 'Simpan Perubahan',
    savingNote: 'Menyimpan...',
    referralUpdatedMsg: 'Perkembangan calon dikemas kini kepada "{status}".',
    referralUpdateErr: 'Tidak dapat mengemas kini perkembangan rujukan.',
    requestsKicker: 'Permintaan Bakat',
    requestsTitle: 'Mohon Bakat Graduan/Pelajar',
    requestsSubtitle:
      'Kongsikan peranan teknikal akan datang lebih awal supaya pusat kerjaya dapat mengenal pasti graduan dan pelajar tempatan yang sesuai untuk pengambilan anda.',
    jobTitleLabel: 'Nama Jawatan',
    jobTitlePlaceholder: 'cth., Juruteknik Kualiti Proses Muda',
    headcountLabel: 'Bilangan Calon Diperlukan',
    requiredQualLabel: 'Kelayakan Diperlukan',
    expectedIntakeLabel: 'Tarikh Jangkaan Kemasukan',
    salaryRangeOptional: 'Julat Gaji (Pilihan)',
    salaryRangePlaceholder: 'cth., RM 2,600 – RM 3,400',
    langReqOptional: 'Keperluan Bahasa (Pilihan)',
    langReqPlaceholder: 'cth., Bahasa Melayu & English',
    techSkillsNeededLabel: 'Kemahiran Teknikal',
    additionalNotesOptional: 'Nota Tambahan (Pilihan)',
    additionalNotesPlaceholder:
      'Jadual syif, lokasi tapak atau sama ada pelajar tahun akhir boleh dipertimbangkan.',
    sendingRequest: 'Menghantar permintaan...',
    submitRequestBtn: 'Hantar',
    errJobTitle: 'Sila masukkan nama jawatan bagi permintaan anda.',
    errHeadcount: 'Sila masukkan nombor bulat antara 1 hingga 200.',
    errRequiredQual: 'Sila pilih kelayakan yang diperlukan.',
    errIntakeDate: 'Sila pilih tarikh jangkaan kemasukan anda.',
    requestSentBanner:
      'Permintaan bakat anda telah dihantar. Pusat kerjaya akan menyemaknya dan menyelaraskan rujukan yang disahkan.',
    requestSendErr: 'Tidak dapat menghantar permintaan pengambilan anda.',
    submittedRequestsTitle: 'Permintaan Bakat yang Dihantar ({count})',
    neededCount: '{count} diperlukan',
    statusPrefix: 'Status: {status}',
    requestMeta: 'Kemasukan: {intake} · Kelayakan: {qual} · Dihantar {date}',
    requestReviewNote:
      'Pusat kerjaya menyemak permintaan dan menyelaraskan rujukan yang disahkan secara terus.',
    phase2Kicker: 'Carian Bakat · Pratonton Fasa 2',
    phase2Title: 'Pratonton carian berasaskan kemahiran (maklumat perhubungan disembunyikan)',
    phase2DescPrefix: 'Untuk calon aktif yang sedia ditemu duga, buka',
    phase2DescSuffix:
      '. Di bawah ialah pratonton awal yang hanya memaparkan graduan dan pelajar yang memilih masuk untuk paparan bertopeng—e-mel dan nombor telefon kekal tersembunyi sehingga pusat kerjaya menghantar rujukan rasmi.',
    p2SkillAria: 'Tapis pratonton mengikut kemahiran',
    p2SkillPlaceholder: 'Tapis mengikut kemahiran (cth., Python, FTIR)',
    p2LangAria: 'Tapis pratonton mengikut bahasa',
    p2LangPlaceholder: 'Tapis mengikut bahasa (cth., English)',
    p2SalaryAria: 'Tapis pratonton mengikut jangkaan gaji maksimum RM',
    p2SalaryPlaceholder: 'Jangkaan gaji maksimum (RM)',
    p2EmptyTitle: 'Tiada profil pratonton bertopeng sepadan dengan penapis itu',
    p2EmptyDesc:
      'Laraskan penapis pratonton atau hantar permintaan bakat kepada pusat kerjaya.',
    p2ExpectedSalary: 'Jangkaan Gaji:',
    p2NotStated: 'Tidak dinyatakan',
    p2ContactHidden:
      'Identiti dan butiran perhubungan disembunyikan dan hanya dikongsi selepas rujukan rasmi pusat kerjaya.',
    companyKicker: 'Profil Syarikat',
    industrySectorLabel: 'Sektor Industri:',
    locationLabel: 'Lokasi:',
    primaryContactLabel: 'Pegawai Perhubungan Utama:',
    reviewedByCentreLabel: 'Disemak oleh Pusat Kerjaya:',
    pendingReviewFallback: 'Menunggu Semakan',
    companySafetyNote:
      'Pengesahan syarikat dan rekod Surat Hasrat (LOI) diurus secara ketat oleh pegawai pusat kerjaya yang diberi kuasa demi melindungi pelajar dan graduan.',
    helpKicker: 'Bantuan',
    helpTitle: 'Sokongan Rakan Majikan',
    helpTourBody: 'Ulang panduan langkah demi langkah Portal Majikan.',
    helpLanguageNote:
      'Gunakan pemilih bahasa EN | BM pada bar navigasi pada bila-bila masa untuk bertukar antara English dan Bahasa Melayu.',
  },
  tour: {
    stepHeader: 'Langkah {current} daripada {total}',
    welcomeHeader: 'Panduan Interaktif · Langkah {current} daripada {total}',
    closeAria: 'Tutup panduan interaktif',
    dialogAria: 'Panduan interaktif SaHARA',
    progressAria: 'Kemajuan panduan interaktif',
    highlightedBadge: 'Bahagian diserlahkan',
    unsavedNavPausedNote:
      'Navigasi ke tab lain dijeda supaya perubahan anda yang belum disimpan kekal selamat.',
    helpfulNote: 'Petua berguna:',
    skipTour: 'Langkau Panduan',
    previous: 'Kembali',
    next: 'Seterusnya',
    startTour: 'Mulakan Panduan',
    finishTour: 'Tamat',
    steps: {
      grad_welcome: {
        title: 'Selamat Datang ke SaHARA!',
        body: 'Selamat datang ke SaHARA! Mari terokai cara membina profil bakat anda dan meneroka peluang kerjaya.',
        tip: 'Panduan ringkas ini bersifat penerangan sahaja—tiada borang akan dihantar atau data diubah semasa anda meneroka.',
      },
      grad_dashboard: {
        title: 'Papan Pemuka Graduan/Pelajar Anda',
        body: 'Pantau peratusan kelengkapan profil, status pekerjaan semasa, rujukan pusat kerjaya yang aktif serta Senarai Semak Permulaan dalam satu paparan ringkas. Buka Peluang untuk menyimpan iklan, memohon dan menyemak temu duga.',
        tip: 'Ketik mana-mana item senarai semak yang belum lengkap untuk terus ke tab profil berkaitan.',
      },
      grad_personal_academic: {
        title: 'Profil Peribadi & Akademik',
        body: 'Pastikan maklumat perhubungan, institusi, tahap kelayakan, program pengajian dan kohort graduasi anda sentiasa dikemas kini dalam satu rekod boleh guna semula.',
        tip: 'Melengkapkan profil sekali sahaja mengelakkan anda daripada mengisi borang yang sama berulang kali.',
      },
      grad_skills_competency: {
        title: 'Profil Kemahiran & Kompetensi',
        body: 'Tambah kemahiran teknikal, kemahiran praktikal makmal atau bengkel, kemahiran insaniah dan pensijilan—serta Projek Tahun Akhir atau latihan industri di tab seterusnya—bagi memperkukuh padanan bakat.',
        tip: 'Gunakan cadangan kemahiran mengikut bidang anda atau taip sebarang alat yang pernah digunakan dan tekan Enter.',
      },
      grad_resume: {
        title: 'Resume Dijana Automatik',
        body: 'Maklumat profil yang disimpan akan menjana resume berstruktur secara automatik yang sedia untuk dicetak atau disimpan sebagai PDF.',
        tip: 'Sebarang pengemaskinian yang disimpan dalam Profil Saya akan mengemas kini susun atur resume anda serta-merta.',
      },
      grad_referrals: {
        title: 'Rujukan Kerjaya',
        body: 'Semak syor pekerjaan rasmi yang dihantar oleh pusat kerjaya kepada majikan yang disahkan dan ikuti setiap peringkat daripada Dirujuk hingga Berjaya Mendapat Pekerjaan.',
        tip: 'E-mel dan nombor telefon anda hanya dikongsi dengan syarikat yang disahkan oleh pusat kerjaya anda.',
      },
      grad_employment: {
        title: 'Status Pekerjaan',
        body: 'Pastikan status semasa anda sentiasa dikemas kini—sama ada sedang mencari pekerjaan, bekerja dalam atau di luar bidang, bekerja sendiri/kerja gig atau melanjutkan pengajian.',
        tip: 'Status yang tepat membantu pusat kerjaya mengutamakan pencari kerja aktif dan melaporkan hasil kebolehpasaran graduan dengan adil.',
      },
      grad_help: {
        title: 'Bantuan, Privasi & Ulang Panduan',
        body: 'Urus pilihan pratonton majikan bertopeng, semak glosari istilah platform atau ulang panduan interaktif ini pada bila-bila masa melalui Bantuan & Tetapan atau menu navigasi.',
        tip: 'Anda boleh bertukar antara English dan Bahasa Melayu pada bila-bila masa menggunakan pemilih EN | BM.',
      },
      cedec_welcome: {
        title: 'Selamat Datang ke SaHARA!',
        body: 'Selamat datang ke SaHARA! Mari terokai cara mengurus bakat graduan dan pelajar, rakan industri serta rujukan kerjaya.',
        tip: 'Panduan ini menyerlahkan ciri institusi sedia ada tanpa mengubah sebarang rekod sebenar atau data demo.',
      },
      cedec_overview: {
        title: 'Ringkasan Papan Pemuka',
        body: 'Pantau statistik utama institusi—jumlah profil graduan, pencari kerja aktif, rujukan aktif dan syarikat menunggu pengesahan—bersama senarai tugasan keutamaan hari ini. Buka Permintaan Majikan untuk membandingkan kemahiran dan merujuk beberapa calon serentak.',
        tip: 'Klik mana-mana item di bawah Perkara yang Memerlukan Perhatian Hari Ini untuk terus ke senarai semakan berkaitan.',
      },
      cedec_graduates: {
        title: 'Direktori Graduan/Pelajar',
        body: 'Semak graduan dan pelajar berdaftar dalam jadual hamparan yang mesra pengguna atau tukar ke paparan Kad, teliti profil kompetensi penuh dan mulakan rujukan terus daripada mana-mana baris.',
        tip: 'Klik Lihat Profil pada mana-mana graduan atau pelajar untuk menyemak pendidikan, kemahiran, projek dan sejarah rujukan dalam laci sisi.',
      },
      cedec_search_filter: {
        title: 'Carian & Penapisan',
        body: 'Cari graduan dan pelajar mengikut nama, program atau kemahiran serta gabungkan tahun kohort, status pekerjaan dan Penapis Lanjut (institusi, kelayakan, lokasi) untuk menyenarai pendek calon yang sesuai dengan pantas.',
        tip: 'Gunakan penapis Perlu Kemas Kini untuk membuat susulan dengan calon yang profilnya belum lengkap atau lama tidak dikemas kini.',
      },
      cedec_partners: {
        title: 'Rakan Industri & Pengesahan',
        body: 'Urus majikan Disahkan, Menunggu Semakan dan Dibatalkan, rekod semakan latar belakang serta rujukan Surat Hasrat (LOI) dan luluskan rakan sebelum rujukan diaktifkan.',
        tip: 'Syarikat yang belum disahkan atau dibatalkan disekat secara automatik daripada menerima rujukan.',
      },
      cedec_matching: {
        title: 'Permintaan Majikan & Padanan Bakat',
        body: 'Semak permintaan pengambilan majikan—jawatan, bilangan calon, kemahiran diperlukan dan tarikh kemasukan—serta gunakan Cari Graduan/Pelajar Sepadan untuk menapis calon yang sesuai dalam Direktori Graduan/Pelajar.',
        tip: 'Kemas kini status permintaan daripada Menunggu Semakan kepada Padanan Sedang Dijalankan dan Dipenuhi.',
      },
      cedec_referrals: {
        title: 'Aliran Kerja Rujukan Graduan/Pelajar',
        body: 'Gunakan aliran rujukan 3 langkah untuk memilih graduan atau pelajar, memilih syarikat yang disahkan, menambah nota pegawai dan memantau setiap peringkat dalam Log Rujukan di bawah.',
        tip: 'Hanya majikan yang disahkan dengan kelulusan aktif dipaparkan dalam senarai pilihan rujukan.',
      },
      cedec_employment: {
        title: 'Pemantauan Pekerjaan & Laporan',
        body: 'Pantau hasil pekerjaan dan kerja gig graduan terus melalui carta ringkasan di Ringkasan, serta buka Laporan untuk memuat turun fail CSV bersih yang sedia untuk Excel atau Google Sheets.',
        tip: 'Kerja sendiri, kerja bebas dan kerja gig dijejak secara telus bersama pekerjaan tradisional.',
      },
      cedec_help: {
        title: 'Bantuan & Ulang Panduan',
        body: 'Ulang panduan interaktif ini pada bila-bila masa melalui Bantuan & Tetapan, butang Panduan Ringkas di bar sisi atau menu mudah alih.',
        tip: 'Gunakan pemilih bahasa EN | BM pada bila-bila masa untuk menukar bahasa antara muka dengan lancar.',
      },
      emp_welcome: {
        title: 'Selamat Datang ke SaHARA!',
        body: 'Selamat datang ke SaHARA! Mari terokai cara mengurus keperluan pengambilan dan menyemak rujukan graduan dan pelajar yang sesuai.',
        tip: 'Panduan ini bersifat bacaan sahaja dan tidak akan menghantar permintaan atau mengubah status calon.',
      },
      emp_company: {
        title: 'Profil Syarikat & Pengesahan',
        body: 'Semak status pengesahan organisasi anda, rujukan Surat Hasrat (LOI) institusi, sektor industri, lokasi dan pegawai perhubungan utama yang direkodkan oleh pusat kerjaya.',
        tip: 'Pengesahan syarikat diurus oleh pusat kerjaya bagi memastikan rujukan yang selamat dan dipercayai.',
      },
      emp_requirements: {
        title: 'Keperluan Pengambilan',
        body: 'Hantar Permintaan Bakat dengan tajuk jawatan, bilangan calon, kelayakan, kemahiran teknikal diperlukan dan tarikh jangkaan kemasukan supaya pegawai kerjaya dapat memadankan graduan dan pelajar Sabah yang bersedia.',
        tip: 'Gunakan Pengambilan untuk iklan dan permohonan terus. Permintaan Bakat dihantar secara peribadi kepada pusat kerjaya.',
      },
      emp_referrals: {
        title: 'Rujukan Calon',
        body: 'Akses senarai graduan dan pelajar yang disyorkan secara rasmi kepada organisasi anda oleh pusat kerjaya. Anda juga boleh meneroka pratonton Carian Bakat bertopeng secara pilihan di bar sisi.',
        tip: 'Hanya calon yang dirujuk secara rasmi kepada syarikat anda yang disahkan akan menyertakan maklumat perhubungan yang dibenarkan.',
      },
      emp_candidate_info: {
        title: 'Maklumat Calon yang Dibenarkan',
        body: 'Semak kelayakan, kemahiran teknikal, butiran Projek Tahun Akhir, nota pusat kerjaya dan maklumat perhubungan yang dibenarkan bagi setiap calon yang dirujuk dalam satu kad tersusun.',
        tip: 'Jika belum ada rujukan diterima, calon yang disyorkan akan dipaparkan di sini secara automatik sebaik sahaja dipadankan oleh pusat kerjaya.',
      },
      emp_recruitment_status: {
        title: 'Mengurus Status Pengambilan',
        body: 'Kemas kini peringkat perkembangan setiap calon—Disenarai Pendek, Temu Duga Dijadualkan, Tawaran Pekerjaan Diberikan, Berjaya Mendapat Pekerjaan atau Ditolak—serta simpan nota pengambilan untuk memaklumkan pusat kerjaya dan calon.',
        tip: 'Elakkan memasukkan nombor pengenalan peribadi sensitif seperti MyKad dalam nota pengambilan.',
      },
      emp_help: {
        title: 'Bantuan & Ulang Panduan',
        body: 'Ulang panduan Portal Majikan ini pada bila-bila masa melalui Bantuan, butang Panduan Ringkas di bar sisi atau menu mudah alih.',
        tip: 'Tukar antara English dan Bahasa Melayu pada bila-bila masa menggunakan pemilih bahasa EN | BM.',
      },
    },
  },
  sharedUi: {
    startingApp: 'Memulakan SaHARA...',
    loadingRecords: 'Memuatkan rekod...',
    storageDemo: 'Mod Demo — Data Contoh Sahaja',
    storageLive: 'Storan Institusi Kekal',
    verifiedLabel: 'Disahkan',
    revokedLabel: 'Pengesahan Dibatalkan',
    pendingReviewLabel: 'Menunggu Semakan',
    statusUnconfirmed: 'Status belum disahkan',
    referralStagesAria: 'Peringkat perkembangan rujukan',
    declinedNoticePrefix: 'Keputusan direkodkan sebagai',
    declinedWord: 'Ditolak',
    declinedNoticeSuffix:
      '. Pusat kerjaya anda masih boleh memadankan profil anda dengan peluang lain daripada syarikat yang disahkan.',
    skillPlaceholder: 'Taip kemahiran dan tekan Enter',
    addSkillBtn: 'Tambah Kemahiran',
    selectedSkillsAria: '{label} dipilih',
    removeSkillAria: 'Buang {tag}',
    skillSuggestionsHint: 'Contoh yang boleh ditambah jika anda pernah menggunakannya (ketik untuk tambah):',
    dismissMessageAria: 'Tutup mesej',
    closeConfirmAria: 'Tutup pengesahan',
    closeDialogAria: 'Tutup dialog',
    pleaseWait: 'Sila tunggu...',
  },
  common: {
    signOut: 'Log Keluar',
    signOutShort: 'Keluar',
    register: 'Daftar',
    replayTour: 'Panduan Ringkas',
    backToHome: 'Kembali ke Utama',
    saveChanges: 'Simpan Perubahan',
    cancel: 'Batal',
    submit: 'Hantar',
    search: 'Cari',
    filter: 'Tapis',
    loading: 'Memuatkan...',
    retry: 'Cuba Semula',
    clearFilters: 'Kosongkan Penapis',
    downloadReport: 'Muat Turun Laporan',
    notRecordedYet: 'Belum direkodkan',
  },
  enums: {
    employment: {
      looking: 'Sedang Mencari Pekerjaan',
      lookingTitle: 'Sedang Mencari Pekerjaan (STEM / TVET)',
      lookingDesc:
        'Aktif mencari pekerjaan dalam bidang teknikal, kejuruteraan, sains, pengkomputeran atau vokasional.',
      inField: 'Bekerja dalam Bidang Pengajian',
      inFieldDesc:
        'Sedang bekerja dalam peranan yang berkaitan dengan kelayakan akademik atau vokasional anda.',
      outsideField: 'Bekerja di Luar Bidang Pengajian',
      outsideFieldDesc:
        'Sedang bekerja dalam sektor lain tetapi terbuka kepada peluang teknikal yang berkaitan.',
      selfEmployedGig: 'Bekerja Sendiri / Kerja Gig',
      selfEmployedGigDesc:
        'Menjalankan perniagaan kecil, kerja bebas, projek kontrak atau membantu perniagaan keluarga.',
      continuingStudies: 'Melanjutkan Pengajian',
      continuingStudiesDesc:
        'Mengikuti pengajian pascasiswazah, pensijilan TVET lanjutan atau latihan profesional.',
      unconfirmed: 'Belum Disahkan',
      needsUpdate: 'Profil Perlu Dikemas Kini',
    },
    referral: {
      referred: 'Dirujuk',
      shortlisted: 'Disenarai Pendek',
      interviewScheduled: 'Temu Duga Dijadualkan',
      offerExtended: 'Tawaran Pekerjaan Diberikan',
      placed: 'Berjaya Mendapat Pekerjaan',
      declined: 'Ditolak',
    },
    demand: {
      submitted: 'Dihantar',
      underReview: 'Menunggu Semakan',
      matchingInProgress: 'Padanan Sedang Dijalankan',
      fulfilled: 'Selesai Dipenuhi',
    },
    qualification: {
      bachelor: 'Ijazah Sarjana Muda',
      tvetDiploma: 'Diploma TVET',
      skmCert: 'Sijil SKM',
      postgraduate: 'Pascasiswazah (Sarjana / PhD)',
      bachelorOrDiploma: 'Ijazah Sarjana Muda atau Diploma TVET',
      anyStemTvet: 'Sebarang Kelayakan STEM / TVET',
      unspecified: 'Tidak Dinyatakan',
    },
    transcript: {
      official: 'Transkrip Rasmi Tersedia',
      provisional: 'Transkrip Sementara / Pengesahan Awal',
      finalYear: 'Pelajar Tahun Akhir (Sedang Mengikuti Pengajian)',
    },
    availability: {
      immediate: 'Serta-merta',
      twoWeeks: 'Notis 2 Minggu',
      oneMonth: 'Notis 1 Bulan',
      afterGrad: 'Selepas Graduasi',
    },
    experience: {
      fresh: 'Graduan Baharu (Belum ada pengalaman kerja)',
      lessThanOne: 'Kurang daripada 1 tahun (Latihan Industri / OJT)',
      oneToTwo: '1–2 tahun',
      moreThanTwo: 'Lebih daripada 2 tahun',
    },
    location: {
      anywhereSabah: 'Mana-mana di Sabah',
      relocateMalaysia: 'Sanggup Berpindah (Malaysia)',
    },
    discipline: {
      software: 'Kejuruteraan Perisian',
      dataScience: 'Sains Data',
      industrialPhysics: 'Fizik Industri',
      engineering: 'Kejuruteraan',
      biotech: 'Bioteknologi & Sains',
      tvetTrades: 'Bidang Kemahiran Teknikal TVET',
    },
  },
  profileEditor: PROFILE_EDITOR_BM,
  resumeBuilder: RESUME_BUILDER_BM,
};

export const TRANSLATIONS: Record<Locale, TranslationDictionary> = {
  en: EN_DICT,
  bm: BM_DICT,
};

/**
 * Resolves a dot-delimited translation key with automatic English fallback
 * and optional {variable} interpolation so raw keys never leak to the UI.
 */
export function translate(
  locale: Locale,
  keyPath: string,
  vars?: Record<string, string | number | null | undefined>
): string {
  const resolvePath = (dict: unknown, path: string): string | undefined => {
    let curr: unknown = dict;
    for (const seg of path.split('.')) {
      if (curr && typeof curr === 'object' && seg in (curr as Record<string, unknown>)) {
        curr = (curr as Record<string, unknown>)[seg];
      } else {
        return undefined;
      }
    }
    return typeof curr === 'string' ? curr : undefined;
  };

  const localized = resolvePath(TRANSLATIONS[locale], keyPath);
  const fallback = localized ?? resolvePath(TRANSLATIONS.en, keyPath) ?? '';
  return interpolate(fallback, vars);
}

/**
 * Display-only translators for internal DB/enum values (Section 8: never mutate stored values).
 */
export function getEmploymentStatusLabel(status: string | null | undefined, locale: Locale): string {
  const e = TRANSLATIONS[locale].enums.employment;
  switch (status) {
    case 'Looking for STEM/TVET Job':
      return e.looking;
    case 'Working in Field':
      return e.inField;
    case 'Working Outside Field':
      return e.outsideField;
    case 'Self-Employed / Freelance / Gig Work':
      return e.selfEmployedGig;
    case 'Continuing Studies':
      return e.continuingStudies;
    case 'Needs Update':
      return e.needsUpdate;
    case 'Not Confirmed Yet':
    case '':
    case null:
    case undefined:
      return e.unconfirmed;
    default:
      return status;
  }
}

export function getEmploymentStatusOptionCopy(
  value: string,
  locale: Locale
): { title: string; desc: string } {
  const e = TRANSLATIONS[locale].enums.employment;
  switch (value) {
    case 'Looking for STEM/TVET Job':
      return { title: e.lookingTitle, desc: e.lookingDesc };
    case 'Working in Field':
      return { title: e.inField, desc: e.inFieldDesc };
    case 'Working Outside Field':
      return { title: e.outsideField, desc: e.outsideFieldDesc };
    case 'Self-Employed / Freelance / Gig Work':
      return { title: e.selfEmployedGig, desc: e.selfEmployedGigDesc };
    case 'Continuing Studies':
      return { title: e.continuingStudies, desc: e.continuingStudiesDesc };
    default:
      return { title: value, desc: '' };
  }
}

export function getReferralStatusLabel(status: string, locale: Locale): string {
  const r = TRANSLATIONS[locale].enums.referral;
  switch (status) {
    case 'Referred':
      return r.referred;
    case 'Shortlisted':
      return r.shortlisted;
    case 'Interview Scheduled':
      return r.interviewScheduled;
    case 'Offer Extended':
      return r.offerExtended;
    case 'Placed':
      return r.placed;
    case 'Declined':
      return r.declined;
    default:
      return status;
  }
}

export function getDemandStatusLabel(status: string, locale: Locale): string {
  const d = TRANSLATIONS[locale].enums.demand;
  switch (status) {
    case 'Submitted':
      return d.submitted;
    case 'Under Review':
      return d.underReview;
    case 'Matching In Progress':
      return d.matchingInProgress;
    case 'Fulfilled':
      return d.fulfilled;
    default:
      return status;
  }
}

export function getCompanyCategoryLabel(
  category: 'verified' | 'pending' | 'revoked',
  locale: Locale
): string {
  const s = TRANSLATIONS[locale].sharedUi;
  if (category === 'verified') return s.verifiedLabel;
  if (category === 'revoked') return s.revokedLabel;
  return s.pendingReviewLabel;
}

export function getQualificationLabel(level: string | null | undefined, locale: Locale): string {
  if (!level) return TRANSLATIONS[locale].enums.qualification.unspecified;
  const q = TRANSLATIONS[locale].enums.qualification;
  switch (level) {
    case 'Bachelor Degree':
      return q.bachelor;
    case 'TVET Diploma':
      return q.tvetDiploma;
    case 'SKM Certificate':
      return q.skmCert;
    case 'Postgraduate (Master / PhD)':
      return q.postgraduate;
    case 'Bachelor Degree or TVET Diploma':
      return q.bachelorOrDiploma;
    case 'Any STEM / TVET Qualification':
      return q.anyStemTvet;
    case 'Unspecified':
      return q.unspecified;
    default:
      return level;
  }
}

export function getTranscriptStatusLabel(status: string | null | undefined, locale: Locale): string {
  if (!status) return '';
  const tr = TRANSLATIONS[locale].enums.transcript;
  switch (status) {
    case 'Official Transcript Available':
      return tr.official;
    case 'Temporary / Provisional Transcript':
      return tr.provisional;
    case 'Final-Year Student (In Progress)':
      return tr.finalYear;
    default:
      return status;
  }
}

export function getAvailabilityLabel(avail: string | null | undefined, locale: Locale): string {
  if (!avail) return '';
  const a = TRANSLATIONS[locale].enums.availability;
  switch (avail) {
    case 'Immediate':
      return a.immediate;
    case '2 Weeks Notice':
    case '2 Weeks':
      return a.twoWeeks;
    case '1 Month Notice':
    case '1 Month':
      return a.oneMonth;
    case 'After Graduation':
      return a.afterGrad;
    default:
      return avail;
  }
}

export function getExperienceLabel(exp: string | null | undefined, locale: Locale): string {
  if (!exp) return '';
  const ex = TRANSLATIONS[locale].enums.experience;
  switch (exp) {
    case 'Fresh Graduate (No work experience yet)':
      return ex.fresh;
    case 'Less than 1 year (Internship)':
      return ex.lessThanOne;
    case '1–2 years':
      return ex.oneToTwo;
    case 'More than 2 years':
      return ex.moreThanTwo;
    default:
      return exp;
  }
}

export function getLocationLabel(loc: string | null | undefined, locale: Locale): string {
  if (!loc) return '';
  const l = TRANSLATIONS[locale].enums.location;
  if (loc === 'Anywhere in Sabah') return l.anywhereSabah;
  if (loc === 'Willing to Relocate (Malaysia)') return l.relocateMalaysia;
  return loc;
}

export function getDisciplineLabel(disc: string, locale: Locale): string {
  const d = TRANSLATIONS[locale].enums.discipline;
  switch (disc) {
    case 'Software Engineering':
      return d.software;
    case 'Data Science':
      return d.dataScience;
    case 'Industrial Physics':
      return d.industrialPhysics;
    case 'Engineering':
      return d.engineering;
    case 'Biotechnology & Science':
      return d.biotech;
    case 'TVET Technical Trades':
      return d.tvetTrades;
    default:
      return disc;
  }
}

export function getStorageLabel(isDemoMode: boolean, locale: Locale): string {
  return isDemoMode ? TRANSLATIONS[locale].sharedUi.storageDemo : TRANSLATIONS[locale].sharedUi.storageLive;
}

export function formatLocalizedDate(
  iso: string | null | undefined,
  locale: Locale
): string {
  const fallback = TRANSLATIONS[locale].common.notRecordedYet;
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleDateString(locale === 'bm' ? 'ms-MY' : 'en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const BM_ERROR_PATTERNS: Array<[RegExp, string]> = [
  [/email or password you entered does not match our records/i, 'E-mel atau kata laluan yang anda masukkan tidak sepadan dengan rekod kami. Sila semak butiran anda dan cuba semula.'],
  [/invalid email or password/i, 'E-mel atau kata laluan tidak sah.'],
  [/company record with this name already exists/i, 'Rekod syarikat dengan nama ini sudah wujud dalam daftar.'],
  [/active hiring request with the same job title and intake date already exists/i, 'Permintaan pengambilan aktif dengan nama jawatan dan tarikh kemasukan yang sama sudah wujud untuk syarikat anda.'],
  [/candidate was already referred for this position/i, 'Calon ini telah dirujuk untuk jawatan ini.'],
  [/email is already registered|already exists/i, 'Alamat e-mel ini telah didaftarkan.'],
  [/whole-number expected monthly salary/i, 'Sila masukkan jangkaan gaji bulanan dalam nombor bulat antara RM 0 hingga RM 1,000,000.'],
  [/valid number of candidates needed/i, 'Sila masukkan bilangan calon diperlukan yang sah.'],
  [/too many login attempts|rate limit/i, 'Terlalu banyak percubaan log masuk. Sila tunggu sebentar dan cuba semula.'],
  [/unable to connect to sahara/i, 'Tidak dapat menyambung ke SaHARA buat masa ini. Sila semak sambungan internet anda dan cuba semula.'],
  [/could not complete that action/i, 'Tindakan tersebut tidak dapat dilengkapkan. Sila cuba semula.'],
  [/could not export the csv/i, 'Tidak dapat mengeksport laporan CSV buat masa ini. Sila cuba semula.'],
  [/mykad|identity card/i, 'Demi privasi anda, jangan masukkan nombor MyKad atau kad pengenalan. SaHARA tidak pernah memerlukan MyKad.'],
  [/standard web link|valid web address|valid portfolio/i, 'Sila masukkan pautan web yang sah bermula dengan https:// atau http://.'],
  [/institutional background review/i, 'Sila sahkan bahawa semakan latar belakang institusi telah dijalankan.'],
  [/genuine letter of intent/i, 'Sila rekodkan rujukan Surat Hasrat (LOI) atau kerjasama institusi yang sah.'],
  [/genuine institutional reference code/i, 'Sila masukkan kod rujukan institusi yang sah dan bukannya perkataan contoh.'],
  [/reviewing career centre officer/i, 'Sila rekodkan nama pegawai pusat kerjaya yang menyemak.'],
  [/safety or institutional scope notes/i, 'Sila tambah nota ringkas keselamatan atau skop institusi bagi semakan ini.'],
  [/only the profile owner can edit|edit another user/i, 'Hanya pemilik profil dibenarkan menyunting profil graduan/pelajar peribadi.'],
  [/valid graduation year between 1980 and 2035/i, 'Sila pilih tahun graduasi yang sah antara 1980 hingga 2035.'],
  [/cannot exceed 50 items/i, 'Senarai ini tidak boleh melebihi 50 item.'],
  [/must be 80 characters or fewer/i, 'Setiap item dalam senarai tidak boleh melebihi 80 aksara.'],
  [/must be provided as a list of text entries/i, 'Sila masukkan senarai teks yang sah.'],
  [/must be [\d,]+ characters or fewer/i, 'Teks yang dimasukkan melebihi had aksara yang dibenarkan.'],
  [/valid qualification level/i, 'Sila pilih tahap kelayakan yang sah.'],
  [/valid transcript status/i, 'Sila pilih status transkrip yang sah.'],
  [/valid availability option/i, 'Sila pilih pilihan kesediaan yang sah.'],
  [/valid experience level option/i, 'Sila pilih tahap pengalaman yang sah.'],
  [/valid employment status/i, 'Sila pilih status pekerjaan yang sah.'],
  [/valid academic stage/i, 'Sila pilih peringkat akademik yang sah.'],
  [/valid opportunity preference/i, 'Sila pilih keutamaan peluang kerjaya yang sah.'],
  [/both cgpa and its grading scale/i, 'Sila masukkan kedua-dua PNGK dan skala pemarkahan bersama (contohnya, 3.65 daripada 4.00).'],
  [/cgpa may include up to 2 decimal places|grading scale may include up to 2 decimal places/i, 'PNGK dan skala pemarkahan hanya membenarkan sehingga 2 tempat perpuluhan.'],
  [/cgpa cannot exceed/i, 'PNGK tidak boleh melebihi skala pemarkahan yang dipilih.'],
  [/cgpa cannot be negative/i, 'PNGK tidak boleh bernilai negatif.'],
  [/grading scale must be greater than 0/i, 'Skala pemarkahan mestilah melebihi 0 dan tidak melebihi 100.'],
  [/valid YYYY-MM format/i, 'Tarikh bulan/tahun mesti menggunakan format YYYY-MM yang sah (contohnya, 2026-06).'],
  [/end date cannot be earlier|expiry date cannot be earlier/i, 'Tarikh tamat atau luput tidak boleh lebih awal daripada tarikh mula.'],
  [/cannot specify an end date when marked as current/i, 'Rekod yang masih berlangsung tidak boleh mempunyai tarikh tamat.'],
  [/referee has given permission|re-confirm that this referee/i, 'Sila sahkan bahawa perujuk ini telah memberi kebenaran jelas sebelum menyimpan butirannya.'],
  [/consent attestation timestamps are/i, 'Cap masa pengesahan kebenaran diurus secara automatik oleh pelayan.'],
  [/exceeds the maximum allowed (payload |saved )?size/i, 'Data profil melebihi had saiz maksimum yang dibenarkan. Sila ringkaskan beberapa ruangan.'],
  [/duplicate entry identifier/i, 'Pengenal rekod berganda dikesan. Setiap rekod mesti unik.'],
  [/unsupported (extended profile )?fields are not permitted/i, 'Satu atau lebih ruangan yang dihantar tidak disokong.'],
  [/saved resume preferences were updated elsewhere/i, 'Pilihan reka bentuk resume tersimpan anda telah dikemas kini di tempat lain sejak ia dimuatkan. Sila muat semula pilihan tersimpan terkini sebelum menyimpan semula.'],
  [/saved resume preferences were created by a newer version/i, 'Pilihan resume tersimpan anda dicipta oleh versi SaHARA yang lebih baharu dan tidak boleh ditimpa daripada versi ini.'],
  [/invalid concurrency timestamp/i, 'Cap masa keselarasan yang dihantar untuk kemas kini pilihan resume tidak sah.'],
  [/unverified|not verified|cannot receive referrals/i, 'Syarikat yang belum disahkan atau dibatalkan tidak boleh menerima rujukan.'],
  [/unauthorized|authentication required|session expired/i, 'Sesi anda telah tamat atau memerlukan log masuk. Sila log masuk semula.'],
  [/forbidden|permission|access denied/i, 'Anda tidak mempunyai kebenaran untuk melaksanakan tindakan ini.'],
];

export function localizeErrorMessage(message: string, locale: Locale): string {
  if (!message || locale === 'en') return message;
  for (const [pattern, bmText] of BM_ERROR_PATTERNS) {
    if (pattern.test(message)) return bmText;
  }
  return message;
}
